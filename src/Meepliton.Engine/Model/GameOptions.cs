using System.Text.Json;
using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>One choice of a <c>choice</c> option.</summary>
internal sealed record OptionChoice(string Value, string Label);

/// <summary>
/// A setting the host makes when a table is created (format reference, 15.4). <see cref="Default"/> is a string for
/// <c>choice</c>, a whole number for <c>number</c> and true/false for <c>toggle</c>.
/// </summary>
internal sealed record GameOptionDef(
    string Id, string Label, string Kind, IReadOnlyList<OptionChoice> Choices, long? Min, long? Max, object Default)
{
    public const string Choice = "choice", Number = "number", Toggle = "toggle";

    /// <summary>The most options one game may declare.</summary>
    public const int MaxOptions = 20;

    /// <summary>The most choices one option may offer.</summary>
    public const int MaxChoices = 30;

    /// <summary>
    /// What a host's value stands for: the value itself when it fits this option, otherwise the default. A toggle takes
    /// true/false (or the text "true"/"false"), a number must be whole and in range, a choice must be one of the values.
    /// </summary>
    public object Coerce(JsonElement value) => Kind switch
    {
        Toggle when value.ValueKind is JsonValueKind.True or JsonValueKind.False => value.GetBoolean(),
        Toggle when value.ValueKind == JsonValueKind.String && bool.TryParse(value.GetString(), out var b) => b,
        Number when value.ValueKind == JsonValueKind.Number && value.TryGetInt64(out var n) && n >= Min && n <= Max => n,
        Choice when value.ValueKind == JsonValueKind.String && Choices.Any(c => c.Value == value.GetString()) => value.GetString()!,
        _ => Default,
    };

    /// <summary>A short phrase for diagnostics: <c>Harbour buildings on</c>, <c>Game length set to long</c>.</summary>
    public string Describe(object value) => value switch
    {
        bool b => $"{Label} {(b ? "on" : "off")}",
        _ => $"{Label} set to {Values.Str(value)}",
    };
}

/// <summary>The values the options have at one table. <c>option.length</c> reads one of them.</summary>
internal sealed class OptionBag(IReadOnlyDictionary<string, object> values)
{
    public static OptionBag Empty { get; } = new(new Dictionary<string, object>());

    public object? Get(string name) =>
        values.TryGetValue(name, out var v) ? v : throw new RuleException($"There is no option called '{name}'.");
}

/// <summary>Reads the <c>options</c> section of a definition (shared by the loader and the resolver).</summary>
internal static partial class OptionReader
{
    [GeneratedRegex("^[A-Za-z_][A-Za-z0-9_]*\\z")]
    private static partial Regex IdentifierPattern();

    /// <summary>Reads and checks the options; reports problems into the bag. Returns what could be read.</summary>
    public static List<GameOptionDef> Read(JsonElement root, DiagnosticBag bag)
    {
        var result = new List<GameOptionDef>();
        if (!root.TryGetProperty("options", out var arr) || arr.ValueKind == JsonValueKind.Null) return result;
        if (arr.ValueKind != JsonValueKind.Array)
        {
            bag.Error("options", "'options' must be an array.");
            return result;
        }
        if (arr.GetArrayLength() > GameOptionDef.MaxOptions)
            bag.Error("options", $"A game can have at most {GameOptionDef.MaxOptions} options.");
        var seen = new HashSet<string>();
        var i = 0;
        foreach (var el in arr.EnumerateArray())
        {
            var path = $"options[{i++}]";
            if (el.ValueKind != JsonValueKind.Object)
            {
                bag.Error(path, "Each option must be an object.");
                continue;
            }
            if (ReadOne(el, path, bag, seen) is { } option) result.Add(option);
        }
        return result;
    }

    private static GameOptionDef? ReadOne(JsonElement el, string path, DiagnosticBag bag, HashSet<string> seen)
    {
        foreach (var p in el.EnumerateObject())
            if (p.Name is not ("id" or "label" or "kind" or "choices" or "min" or "max" or "default"))
                bag.Warning($"{path}.{p.Name}", $"Unknown property '{p.Name}' is ignored.");

        var id = Text(el, "id", path, bag);
        if (id is not null && (!IdentifierPattern().IsMatch(id) || TextParser.Reserved.Contains(id)))
        {
            bag.Error($"{path}.id", $"'{id}' is not a valid option name: use letters, digits and underscores, starting with a letter.");
            id = null;
        }
        if (id is not null && !seen.Add(id)) bag.Error($"{path}.id", $"Duplicate option '{id}'.");
        var label = el.TryGetProperty("label", out var l) && l.ValueKind == JsonValueKind.String ? l.GetString()! : id ?? "";
        var kind = Text(el, "kind", path, bag);
        if (kind is not null && kind is not (GameOptionDef.Choice or GameOptionDef.Number or GameOptionDef.Toggle))
        {
            bag.Error($"{path}.kind", "'kind' must be one of: choice, number, toggle.");
            kind = null;
        }
        if (id is null || kind is null) return null;

        var hasDefault = el.TryGetProperty("default", out var def) && def.ValueKind != JsonValueKind.Null;
        switch (kind)
        {
            case GameOptionDef.Toggle:
                if (hasDefault && def.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                    bag.Error($"{path}.default", "A toggle's default must be true or false.");
                return new GameOptionDef(id, label, kind, [], null, null, hasDefault && def.ValueKind == JsonValueKind.True);
            case GameOptionDef.Number:
                var min = Whole(el, "min", path, bag);
                var max = Whole(el, "max", path, bag);
                if (min is not null && max is not null && min > max) bag.Error(path, "'min' cannot be larger than 'max'.");
                long value = min ?? 0;
                if (!hasDefault) bag.Error($"{path}.default", "'default' is required.");
                else if (def.ValueKind != JsonValueKind.Number || !def.TryGetInt64(out value))
                    bag.Error($"{path}.default", "A number option's default must be a whole number.");
                else if (value < min || value > max)
                    bag.Error($"{path}.default", $"The default must be between {min} and {max}.");
                return min is null || max is null ? null : new GameOptionDef(id, label, kind, [], min, max, value);
            default:
                var choices = ReadChoices(el, path, bag);
                var chosen = hasDefault && def.ValueKind == JsonValueKind.String ? def.GetString()! : null;
                if (!hasDefault) bag.Error($"{path}.default", "'default' is required.");
                else if (chosen is null || choices.All(c => c.Value != chosen))
                    bag.Error($"{path}.default", "The default must be one of the choices' values.");
                return chosen is null ? null : new GameOptionDef(id, label, kind, choices, null, null, chosen);
        }
    }

    private static List<OptionChoice> ReadChoices(JsonElement el, string path, DiagnosticBag bag)
    {
        var choices = new List<OptionChoice>();
        if (!el.TryGetProperty("choices", out var arr) || arr.ValueKind != JsonValueKind.Array || arr.GetArrayLength() == 0)
        {
            bag.Error($"{path}.choices", "A choice option needs a list of choices, each like { \"value\": \"short\", \"label\": \"Short\" }.");
            return choices;
        }
        if (arr.GetArrayLength() > GameOptionDef.MaxChoices)
            bag.Error($"{path}.choices", $"An option can offer at most {GameOptionDef.MaxChoices} choices.");
        var seen = new HashSet<string>();
        var i = 0;
        foreach (var c in arr.EnumerateArray())
        {
            var cpath = $"{path}.choices[{i++}]";
            if (c.ValueKind != JsonValueKind.Object || Text(c, "value", cpath, bag) is not { } value) continue;
            if (!seen.Add(value)) bag.Error($"{cpath}.value", $"Duplicate choice '{value}'.");
            var label = c.TryGetProperty("label", out var l) && l.ValueKind == JsonValueKind.String ? l.GetString()! : value;
            choices.Add(new OptionChoice(value, label));
        }
        return choices;
    }

    private static string? Text(JsonElement el, string prop, string path, DiagnosticBag bag)
    {
        if (el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String && v.GetString()!.Length > 0) return v.GetString();
        bag.Error($"{path}.{prop}", $"'{prop}' is required and must be text.");
        return null;
    }

    private static long? Whole(JsonElement el, string prop, string path, DiagnosticBag bag)
    {
        if (el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n)) return n;
        bag.Error($"{path}.{prop}", $"'{prop}' is required and must be a whole number.");
        return null;
    }
}
