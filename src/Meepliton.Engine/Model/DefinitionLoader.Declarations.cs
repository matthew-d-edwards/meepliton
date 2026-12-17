using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Loading of property declarations (format reference, 21.1): <c>type</c> and the limits that go with it.</summary>
internal sealed partial class DefinitionLoader
{
    /// <summary>The keys a declaration is written with, for <see cref="WarnUnknown"/>.</summary>
    private static readonly string[] DeclKeys = ["type", "values", "labels", "min", "max", "step", "clamp", "maxLength", "kind", "of"];

    /// <summary>Piece kinds named by declarations, checked once every piece type is loaded.</summary>
    private readonly List<(string Path, string Kind)> _declKinds = [];

    /// <summary>True when the entry is written as a declaration: an object that holds <c>type</c>.</summary>
    private static bool IsDeclaration(JsonElement el) => el.ValueKind == JsonValueKind.Object && el.TryGetProperty("type", out _);

    /// <summary>The key of each limit and the types that use it, for the "belongs to" warning.</summary>
    private static readonly (string Key, string[] Types, string Owners)[] DeclOwners =
    [
        ("values", ["choice"], "choice"),
        ("labels", ["choice"], "choice"),
        ("min", ["number"], "number"),
        ("max", ["number", "list"], "number or list"),
        ("step", ["number"], "number"),
        ("clamp", ["number"], "number"),
        ("maxLength", ["text"], "text"),
        ("kind", ["piece"], "piece"),
        ("of", ["list"], "list"),
    ];

    /// <summary>
    /// Reads a declaration from <paramref name="el"/> (an object holding <c>type</c>; a variable's own object or a state entry).
    /// Reports every problem and returns null when the declaration cannot be used.
    /// </summary>
    private PropertyDecl? LoadDecl(JsonElement el, string path, string name, bool nested = false)
    {
        var type = el.TryGetProperty("type", out var t) && t.ValueKind == JsonValueKind.String ? t.GetString()! : null;
        if (type is null || !PropertyDecl.Types.Contains(type))
        {
            _bag.Error(Join(path, "type"), "'type' must be one of number, choice, toggle, text, player, piece, place, list or any.");
            return null;
        }
        foreach (var (key, types, owners) in DeclOwners)
            if (el.TryGetProperty(key, out var kv) && kv.ValueKind != JsonValueKind.Null && !types.Contains(type))
                _bag.Warning(Join(path, key), $"'{key}' belongs to {owners} properties; it is ignored here.");

        var decl = new PropertyDecl(name, type, null, Declared: true);
        var ok = true;
        switch (type)
        {
            case "number":
                var min = Whole(el, "min", path, ref ok);
                var max = Whole(el, "max", path, ref ok);
                var step = Whole(el, "step", path, ref ok);
                if (min is not null && max is not null && min > max) { _bag.Error(Join(path, "min"), "'min' must not be more than 'max'."); ok = false; }
                if (step is < 1) { _bag.Error(Join(path, "step"), "'step' must be a whole number above 0."); ok = false; }
                var clamp = false;
                if (el.TryGetProperty("clamp", out var c) && c.ValueKind != JsonValueKind.Null)
                {
                    if (c.ValueKind is JsonValueKind.True or JsonValueKind.False) clamp = c.GetBoolean();
                    else { _bag.Error(Join(path, "clamp"), "'clamp' must be true or false."); ok = false; }
                }
                if (clamp && min is null && max is null) _bag.Warning(Join(path, "clamp"), "'clamp' needs 'min' or 'max' to pin to.");
                decl = decl with { Min = min, Max = max, Step = step, Clamp = clamp };
                break;
            case "choice":
                var values = LoadChoiceValues(el, path);
                if (values is null) ok = false;
                else decl = decl with { Values = values, Labels = LoadChoiceLabels(el, path, values) };
                break;
            case "text":
                var maxLength = PropertyDecl.DefaultMaxLength;
                if (el.TryGetProperty("maxLength", out var ml) && ml.ValueKind != JsonValueKind.Null)
                {
                    if (ml.ValueKind == JsonValueKind.Number && ml.TryGetInt32(out var len) && len is >= 1 and <= PropertyDecl.MaxTextLength) maxLength = len;
                    else { _bag.Error(Join(path, "maxLength"), $"'maxLength' must be 1 to {PropertyDecl.MaxTextLength}."); ok = false; }
                }
                decl = decl with { MaxLength = maxLength };
                break;
            case "piece":
                if (el.TryGetProperty("kind", out var k) && k.ValueKind != JsonValueKind.Null)
                {
                    if (k.ValueKind == JsonValueKind.String && k.GetString()!.Length > 0)
                    {
                        decl = decl with { Kind = k.GetString() };
                        _declKinds.Add((Join(path, "kind"), k.GetString()!));
                    }
                    else { _bag.Error(Join(path, "kind"), "'kind' must name a piece type or type/item."); ok = false; }
                }
                break;
            case "list":
                var of = LoadListOf(el, path, name);
                if (of is null) ok = false;
                else decl = decl with { Of = of };
                if (el.TryGetProperty("max", out var mx) && mx.ValueKind != JsonValueKind.Null)
                {
                    if (mx.ValueKind == JsonValueKind.Number && mx.TryGetInt32(out var items) && items is >= 1 and <= PropertyDecl.MaxListItems) decl = decl with { MaxItems = items };
                    else { _bag.Error(Join(path, "max"), $"'max' must be a whole number from 1 to {PropertyDecl.MaxListItems}."); ok = false; }
                }
                break;
        }
        if (!ok) return null;
        if (nested) return decl;

        // The starting value: the one written, or the default for the type.
        if (el.TryGetProperty("initial", out var iv) && iv.ValueKind != JsonValueKind.Null)
        {
            var initial = Initial(iv, Join(path, "initial"));
            if (InitialProblem(decl, initial) is not null)
            {
                _bag.Error(Join(path, "initial"), $"The starting value {PropertyDecl.Show(initial)} is not allowed for '{name}': it must be {decl.Expectation()}.");
                return null;
            }
            return decl with { Initial = initial };
        }
        var written = el.TryGetProperty("initial", out _);
        if (written && decl.Type is "number" or "choice" or "toggle" or "text" or "list")
        {
            _bag.Error(Join(path, "initial"), $"The starting value nothing is not allowed for '{name}': it must be {decl.Expectation()}.");
            return null;
        }
        return decl with { Initial = PropertyDecl.DefaultInitial(decl) };
    }

    /// <summary>A starting value is checked as if the property already started with it (so it may not be empty unless it is allowed to be).</summary>
    private static string? InitialProblem(PropertyDecl decl, object? initial)
    {
        if (decl.Type is "player" or "piece" or "place") return initial is null ? null : "x";
        return (decl with { Initial = initial }).Problem(initial);
    }

    private long? Whole(JsonElement el, string key, string path, ref bool ok)
    {
        if (!el.TryGetProperty(key, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n)) return n;
        _bag.Error(Join(path, key), $"'{key}' must be a whole number.");
        ok = false;
        return null;
    }

    private List<object?>? LoadChoiceValues(JsonElement el, string path)
    {
        const string Message = "A choice needs 'values': the values it may take (1 to 50 texts, whole numbers or true/false, no repeats).";
        var vpath = Join(path, "values");
        if (!el.TryGetProperty("values", out var arr) || arr.ValueKind != JsonValueKind.Array || arr.GetArrayLength() is 0 or > PropertyDecl.MaxChoices)
        {
            _bag.Error(vpath, Message);
            return null;
        }
        var values = new List<object?>();
        foreach (var item in arr.EnumerateArray())
        {
            object? v = item.ValueKind switch
            {
                JsonValueKind.String => item.GetString(),
                JsonValueKind.Number when item.TryGetInt64(out var n) => n,
                JsonValueKind.True => true,
                JsonValueKind.False => false,
                _ => null,
            };
            if (v is null || values.Any(x => PropertyDecl.Values_Equal(x, v)))
            {
                _bag.Error(vpath, Message);
                return null;
            }
            values.Add(v);
        }
        return values;
    }

    private List<(object? Value, string Label)>? LoadChoiceLabels(JsonElement el, string path, List<object?> values)
    {
        if (!el.TryGetProperty("labels", out var l) || l.ValueKind == JsonValueKind.Null) return null;
        var lpath = Join(path, "labels");
        if (l.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(lpath, "'labels' must be an object: each value names its label.");
            return null;
        }
        var labels = new List<(object? Value, string Label)>();
        foreach (var p in l.EnumerateObject())
        {
            var match = values.FirstOrDefault(v => ValueKey(v) == p.Name);
            if (match is null)
            {
                _bag.Warning(Join(lpath, p.Name), $"'labels' names '{p.Name}', which is not one of the values.");
                continue;
            }
            if (p.Value.ValueKind != JsonValueKind.String) { _bag.Error(Join(lpath, p.Name), "Each label must be text."); continue; }
            labels.Add((match, p.Value.GetString()!));
        }
        return labels;
    }

    /// <summary>How a choice value is written as the name of a label.</summary>
    internal static string ValueKey(object? v) => v switch
    {
        string s => s,
        bool b => b ? "true" : "false",
        _ => Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture) ?? "",
    };

    private PropertyDecl? LoadListOf(JsonElement el, string path, string name)
    {
        const string Message = "A list needs 'of': the type of its values (not another list).";
        var opath = Join(path, "of");
        if (!el.TryGetProperty("of", out var of) || of.ValueKind == JsonValueKind.Null)
        {
            _bag.Error(opath, Message);
            return null;
        }
        JsonElement decl = of;
        if (of.ValueKind == JsonValueKind.String)
        {
            using var doc = JsonDocument.Parse(JsonSerializer.Serialize(new Dictionary<string, string> { ["type"] = of.GetString()! }));
            decl = doc.RootElement.Clone();
        }
        else if (of.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(opath, Message);
            return null;
        }
        if (decl.TryGetProperty("type", out var ty) && ty.ValueKind == JsonValueKind.String && ty.GetString() == "list")
        {
            _bag.Error(opath, Message);
            return null;
        }
        if (of.ValueKind == JsonValueKind.Object) WarnUnknown(of, opath, DeclKeys);
        if (!decl.TryGetProperty("type", out _))
        {
            _bag.Error(opath, Message);
            return null;
        }
        var inner = LoadDecl(decl, opath, name, nested: true);
        if (inner is not null) inner = inner with { Initial = PropertyDecl.DefaultInitial(inner) };
        return inner;
    }

    /// <summary>Checks the piece types named by declarations; called once every piece type is loaded.</summary>
    private void CheckDeclKinds(IReadOnlyList<ComponentSetDef> sets)
    {
        foreach (var (path, kind) in _declKinds)
        {
            var slash = kind.IndexOf('/');
            var set = sets.FirstOrDefault(s => s.Id == (slash < 0 ? kind : kind[..slash]));
            var ok = set is not null && (slash < 0 || set.ItemList.Any(i => i.Id == kind[(slash + 1)..]));
            if (!ok) _bag.Error(path, $"'kind' must name a piece type or type/item: there is no '{kind}'.");
        }
    }
}
