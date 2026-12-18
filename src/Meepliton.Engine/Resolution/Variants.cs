using System.Text.Json;
using System.Text.Json.Nodes;

namespace Meepliton.Engine;

/// <summary>
/// Options and <c>when</c> (format reference, 15.4 and 16.2): gives a definition's options their values and leaves out every
/// element whose <c>when</c> is false, so what is loaded afterwards is one plain definition.
/// </summary>
internal static class Variants
{
    /// <summary>An empty game: <c>when</c> may only read the options, <c>playerCount</c> and built-in functions, so nothing else is needed.</summary>
    private static readonly Lazy<GameModel> NoGame = new(() => new GameModel
    {
        Meta = new MetaDef("", "", 1, 1, false), Assets = [], Style = new StyleDef([], null, null, []), ComponentSets = [],
        Zones = [], Boards = [], Vars = [], Functions = [], Procedures = [], Rules = [], Phases = [], Actions = [], View = ViewDef.Empty,
    });

    /// <summary>The arrays whose elements may carry a <c>when</c>, with their paths. Nested ones follow their parent.</summary>
    private static IEnumerable<(JsonArray Array, string Path, string Section)> GatedArrays(JsonObject def)
    {
        foreach (var section in DefinitionResolver.IdSections)
        {
            if (def[section] is not JsonArray top) continue;
            yield return (top, section, section);
            for (var i = 0; i < top.Count; i++)
            {
                if (top[i] is not JsonObject element) continue;
                var nested = section switch
                {
                    "components" => new[] { "items", "rules" },
                    "boards" => ["spaces", "links"],
                    _ => [],
                };
                foreach (var name in nested)
                    if (element[name] is JsonArray inner) yield return (inner, $"{section}[{i}].{name}", section);
            }
        }
        if (def["table"] is JsonObject table)
            foreach (var name in new[] { "areas", "group", "widgets" })
                if (table[name] is JsonArray inner) yield return (inner, $"table.{name}", "table");
    }

    /// <summary>The options a definition declares, as far as they can be read.</summary>
    public static List<GameOptionDef> ReadOptions(JsonObject def)
    {
        if (def["options"] is not JsonArray options) return [];
        var wrapper = new JsonObject { ["options"] = options.DeepClone() };
        return OptionReader.Read(JsonSerializer.SerializeToElement(wrapper), new DiagnosticBag());
    }

    /// <summary>
    /// Sets each option's <c>default</c> to the value the host chose (unknown names are ignored; a value that does not fit
    /// falls back to the declared default). Afterwards <c>option.x</c> in the loaded game is that value.
    /// </summary>
    public static void BakeOptions(JsonObject def, JsonElement chosen)
    {
        if (def["options"] is not JsonArray array) return;
        foreach (var option in ReadOptions(def))
        {
            var value = chosen.ValueKind == JsonValueKind.Object && chosen.TryGetProperty(option.Id, out var v) ? option.Coerce(v) : option.Default;
            if (value.Equals(option.Default)) continue;
            if (array[IndexOfId(array, option.Id)] is JsonObject entry)
                entry["default"] = value switch { bool b => b, long n => n, _ => (string)value };
        }
    }

    private static int IndexOfId(JsonArray array, string id)
    {
        for (var i = 0; i < array.Count; i++)
            if (array[i] is JsonObject o && o["id"] is JsonValue v && v.TryGetValue<string>(out var s) && s == id) return i;
        return -1;
    }

    /// <summary>True when some element carries a <c>when</c>; <paramref name="usesPlayerCount"/> when any of them reads <c>playerCount</c>.</summary>
    public static bool HasWhen(JsonObject def, out bool usesPlayerCount)
    {
        var any = false;
        usesPlayerCount = false;
        foreach (var (array, path, _) in GatedArrays(def))
            for (var i = 0; i < array.Count; i++)
            {
                if (array[i] is not JsonObject { } element || element["when"] is not { } when) continue;
                any = true;
                var expr = Reader(def, new DiagnosticBag()).ReadExprSlot(JsonSerializer.SerializeToElement(when), $"{path}[{i}].when", out _);
                if (expr is not null && AstNames.Referenced([expr]).Contains("playerCount")) usesPlayerCount = true;
            }
        return any;
    }

    /// <summary>
    /// Evaluates every <c>when</c> for a table of <paramref name="playerCount"/> players with the options as they stand in
    /// <paramref name="def"/>, takes out the elements whose <c>when</c> is false and removes the <c>when</c>s. Paths in the
    /// diagnostics are those of <paramref name="def"/> before anything was taken out.
    /// </summary>
    public static void Resolve(JsonObject def, int playerCount, DiagnosticBag bag)
    {
        var options = ReadOptions(def);
        var values = new OptionBag(options.ToDictionary(o => o.Id, o => o.Default));
        var dropped = new List<(string Section, string Id)>();
        foreach (var (array, path, section) in GatedArrays(def).ToList())
        {
            var remove = new List<int>();
            for (var i = 0; i < array.Count; i++)
            {
                if (array[i] is not JsonObject element || element["when"] is not { } when) continue;
                var keep = Evaluate(def, when, $"{path}[{i}].when", values, playerCount, bag);
                element.Remove("when");
                if (keep == false) remove.Add(i);
            }
            for (var k = remove.Count - 1; k >= 0; k--)
            {
                if (array[remove[k]] is JsonObject gone && gone["id"] is JsonValue v && v.TryGetValue<string>(out var id) && path == section)
                    dropped.Add((section, id));
                array.RemoveAt(remove[k]);
            }
        }
        foreach (var (section, id) in dropped) Forget(def, section, id);
    }

    /// <summary>Takes out what only existed for an element that is gone: a phase's mention of an action, a board's art.</summary>
    public static void Forget(JsonObject def, string section, string id)
    {
        if (section == "actions" && def["phases"] is JsonArray phases)
            foreach (var phase in phases.OfType<JsonObject>())
            {
                // the phase's own list, and the lists of its side moves (31)
                var lists = new List<JsonNode?> { phase["actions"] };
                if (phase["also"] is JsonArray several) lists.AddRange(several.OfType<JsonObject>().Select(e => e["actions"]));
                foreach (var list in lists.OfType<JsonArray>())
                    for (var i = list.Count - 1; i >= 0; i--)
                        if (list[i] is JsonValue v && v.TryGetValue<string>(out var a) && a == id) list.RemoveAt(i);
            }
        if (section == "boards" && def["style"]?["boards"] is JsonObject boards) boards.Remove(id);
        if (section == "zones" && def["style"]?["zones"] is JsonObject zones) zones.Remove(id);
    }

    /// <summary>A <c>when</c> is rule text like any other: it is read in the spelling of the version its definition states (format reference, 34).</summary>
    private static AstReader Reader(JsonObject def, DiagnosticBag bag) => new(bag, RuleSpelling.For(SchemaUpgrade.Written(def),
        from section in new[] { "functions", "procedures" }
        from entry in (def[section] as JsonArray ?? []).OfType<JsonObject>()
        where entry["id"] is JsonValue id && id.TryGetValue<string>(out _)
        select entry["id"]!.GetValue<string>()));

    private static bool? Evaluate(JsonObject def, JsonNode when, string path, OptionBag options, int playerCount, DiagnosticBag bag)
    {
        var local = new DiagnosticBag();
        var expr = Reader(def, local).ReadExprSlot(JsonSerializer.SerializeToElement(when), path, out _);
        if (expr is null)
        {
            bag.AddRange(local.Items);
            return null;
        }
        var scope = new Scope(null);
        scope.Declare("playerCount", (long)playerCount);
        scope.Declare("option", options);
        try
        {
            var evaluator = RuleEvaluators.Create(NoGame.Value, GameState.Scratch(), new Budget(EngineLimits.Default), null, allowRandom: false);
            if (evaluator.Evaluate(expr, scope) is bool keep) return keep;
            bag.Error(path, "A 'when' must give true or false.");
        }
        catch (RuleException e)
        {
            bag.Error(path, "This 'when' could not be worked out: " + e.Message + " Only option.* values, playerCount and the built-in functions can be used here.");
        }
        return null;
    }

    // ---- the settings to check ----

    /// <summary>One way of setting up a table that the validator checks.</summary>
    /// <param name="Label">What to tell the designer, for example <c>Harbour buildings on</c>.</param>
    /// <param name="Options">The chosen values, by option id (empty: every default).</param>
    /// <param name="Players">The number of players, or null for the smallest the game allows.</param>
    internal sealed record Setting(string Label, JsonObject Options, int? Players);

    /// <summary>
    /// The settings worth checking (format reference, 16.2): every toggle off, every toggle on, each choice value once, each
    /// number at its lowest and highest, and, when a <c>when</c> reads <c>playerCount</c>, every other number of players.
    /// </summary>
    public static List<Setting> Matrix(IReadOnlyList<GameOptionDef> options, bool usesPlayerCount, int minPlayers, int maxPlayers)
    {
        var settings = new List<Setting>();
        var toggles = options.Where(o => o.Kind == GameOptionDef.Toggle).ToList();
        if (toggles.Count == 1)
        {
            settings.Add(new Setting(toggles[0].Describe(false), Chosen([(toggles[0].Id, false)]), null));
            settings.Add(new Setting(toggles[0].Describe(true), Chosen([(toggles[0].Id, true)]), null));
        }
        else if (toggles.Count > 1)
        {
            settings.Add(new Setting("every toggle off", Chosen(toggles.Select(t => (t.Id, (object)false))), null));
            settings.Add(new Setting("every toggle on", Chosen(toggles.Select(t => (t.Id, (object)true))), null));
        }
        foreach (var o in options)
        {
            var others = o.Kind switch
            {
                GameOptionDef.Choice => o.Choices.Select(c => (object)c.Value),
                GameOptionDef.Number => new object[] { o.Min!.Value, o.Max!.Value },
                _ => [],
            };
            foreach (var value in others.Where(v => !v.Equals(o.Default)))
                settings.Add(new Setting(o.Describe(value), Chosen([(o.Id, value)]), null));
        }
        if (usesPlayerCount)
            for (var n = minPlayers + 1; n <= maxPlayers; n++)
                settings.Add(new Setting($"{n} players", new JsonObject(), n));
        return settings;
    }

    private static JsonObject Chosen(IEnumerable<(string Id, object Value)> pairs)
    {
        var o = new JsonObject();
        foreach (var (id, value) in pairs) o[id] = value switch { bool b => b, long n => n, _ => (string)value };
        return o;
    }
}
