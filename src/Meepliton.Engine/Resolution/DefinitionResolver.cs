using System.Buffers;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Meepliton.Engine;

/// <summary>
/// Puts a game together from its base definition and the expansions a host ticked (format reference, 16.3). Works on the
/// JSON of the definitions before anything is loaded, so everything after it sees one plain definition.
/// </summary>
internal static class DefinitionResolver
{
    /// <summary>Sections whose elements have an <c>id</c>; expansions add to them, replace and remove from them.</summary>
    public static readonly string[] IdSections =
        ["components", "zones", "boards", "vars", "functions", "procedures", "phases", "rules", "actions", "prompts"];

    /// <summary>
    /// Merges the expansions onto the base, in order, and gives the result's options their chosen values. The result still
    /// holds every <c>when</c>; see <see cref="Variants"/>. Returns null (with diagnostics) when it cannot be done.
    /// </summary>
    /// <param name="baseId">The base game's id: every expansion must <c>extend</c> it. Null skips that check.</param>
    public static JsonObject? Merge(JsonElement baseDefinition, IReadOnlyList<JsonElement> expansions, JsonElement options, string? baseId, DiagnosticBag bag)
    {
        if (baseDefinition.ValueKind != JsonValueKind.Object)
        {
            bag.Error("", "A game definition must be a JSON object.");
            return null;
        }
        var merged = JsonNode.Parse(baseDefinition.GetRawText())!.AsObject();
        if (merged["extends"] is not null)
        {
            bag.Error("extends", "This game is itself an expansion, so it cannot be the base of another one.");
            return null;
        }

        merged.Remove("builder"); // editor data never reaches a table
        // The base and each expansion may be of different versions: each is brought up to date, then they merge as one.
        var baseVersion = merged["schemaVersion"]?.DeepClone();
        var oldest = Version(merged);
        SchemaUpgrade.Run(merged, bag, "");
        var baseIds = IdSections.ToDictionary(s => s, s => IdsOf(merged[s] as JsonArray));
        baseIds["options"] = IdsOf(merged["options"] as JsonArray);
        var addedBy = new Dictionary<(string Section, string Id), int>();
        for (var i = 0; i < expansions.Count; i++)
        {
            var path = $"expansions[{i}]";
            if (expansions[i].ValueKind != JsonValueKind.Object)
            {
                bag.Error(path, "An expansion must be a JSON object.");
                continue;
            }
            var node = JsonNode.Parse(expansions[i].GetRawText())!.AsObject();
            if (node["extends"] is not JsonValue ext || !ext.TryGetValue<string>(out var target) || target.Length == 0)
                bag.Error($"{path}.extends", "An expansion names the game it extends in 'extends'.");
            else if (baseId is not null && target != baseId)
                bag.Error($"{path}.extends", $"This expansion extends '{target}', not this game.");
            node.Remove("builder");
            node["schemaVersion"] ??= baseVersion?.DeepClone(); // an expansion that states no version is written like its base
            oldest = Math.Min(oldest, Version(node));
            SchemaUpgrade.Run(node, bag, path + ".");
            Remove(merged, node, path, bag);
            foreach (var section in IdSections.Append("options"))
                AddOrReplace(merged, node, section, i, path, baseIds[section], addedBy, bag);
            MergeAssets(merged, node, path, bag);
            MergeSetup(merged, node, path, bag);
            foreach (var section in new[] { "style", "view", "result", "table" })
                if (node[section] is JsonObject over)
                    merged[section] = Overlay(merged[section] as JsonObject, over);
            OverlayPlayers(merged, node);
        }
        if (bag.HasErrors) return null;

        merged.Remove("extends");
        merged.Remove("remove");
        // Every part now has the current shape, but its rules are still text in the spelling of its own version: the whole is
        // handed on as the oldest of them, so each old spelling is still read (format reference, 34).
        if (merged["schemaVersion"] is JsonValue && oldest < SchemaUpgrade.Current) merged["schemaVersion"] = oldest;
        Variants.BakeOptions(merged, options);
        return merged;
    }

    private static int Version(JsonObject definition) =>
        definition["schemaVersion"] is JsonValue v && v.TryGetValue<int>(out var n) && n >= 1 ? n : SchemaUpgrade.Current;

    private static HashSet<string> IdsOf(JsonArray? array) =>
        array is null ? [] : [.. array.OfType<JsonObject>().Select(o => o["id"]?.GetValue<string>() ?? "")];

    private static int IndexOf(JsonArray array, string id, string key = "id")
    {
        for (var i = 0; i < array.Count; i++)
            if (array[i] is JsonObject o && o[key] is JsonValue v && v.TryGetValue<string>(out var s) && s == id) return i;
        return -1;
    }

    /// <summary><c>"remove": ["zones/discard", "components/cards/joker"]</c>: whole elements, or one item of a piece type.</summary>
    private static void Remove(JsonObject merged, JsonObject expansion, string path, DiagnosticBag bag)
    {
        if (expansion["remove"] is null) return;
        if (expansion["remove"] is not JsonArray list)
        {
            bag.Error($"{path}.remove", "'remove' must be a list of texts like \"zones/discard\".");
            return;
        }
        for (var j = 0; j < list.Count; j++)
        {
            var rpath = $"{path}.remove[{j}]";
            var parts = (list[j] is JsonValue v && v.TryGetValue<string>(out var text) ? text : "").Split('/');
            var section = parts[0];
            if (parts.Length is < 2 or > 3 || parts.Any(p => p.Length == 0) || !IdSections.Append("options").Contains(section) || (parts.Length == 3 && section != "components"))
            {
                bag.Error(rpath, "Write what to remove as section/id, for example \"zones/discard\" (or components/type/item for one kind of piece).");
                continue;
            }
            var array = merged[section] as JsonArray;
            var index = array is null ? -1 : IndexOf(array, parts[1]);
            if (index < 0)
            {
                bag.Error(rpath, $"Nothing to remove: the game has no {section} entry called '{parts[1]}'.");
                continue;
            }
            if (parts.Length == 2)
            {
                array!.RemoveAt(index);
                Variants.Forget(merged, section, parts[1]);
                continue;
            }
            var items = array![index]!["items"] as JsonArray;
            var itemIndex = items is null ? -1 : IndexOf(items, parts[2]);
            if (itemIndex < 0) bag.Error(rpath, $"Nothing to remove: '{parts[1]}' has no item called '{parts[2]}'.");
            else items!.RemoveAt(itemIndex);
        }
    }

    private static void AddOrReplace(
        JsonObject merged, JsonObject expansion, string section, int index, string path, HashSet<string> baseIds,
        Dictionary<(string, string), int> addedBy, DiagnosticBag bag)
    {
        if (expansion[section] is not JsonArray incoming) return;
        var target = merged[section] as JsonArray ?? (JsonArray)(merged[section] = new JsonArray());
        for (var j = 0; j < incoming.Count; j++)
        {
            var epath = $"{path}.{section}[{j}]";
            if (incoming[j] is not JsonObject element || element["id"] is not JsonValue idValue || !idValue.TryGetValue<string>(out var id))
            {
                bag.Error(epath, "Each entry needs an id.");
                continue;
            }
            var existing = IndexOf(target, id);
            if (existing >= 0 && !baseIds.Contains(id))
            {
                // Added by an earlier expansion: a second one adding the same id is a clash.
                var by = addedBy.GetValueOrDefault((section, id), -1);
                bag.Error($"{epath}.id", by >= 0
                    ? $"'{id}' is added by expansion {by + 1} and again by expansion {index + 1}."
                    : $"'{id}' already exists in the game.");
                continue;
            }
            if (existing >= 0) target[existing] = element.DeepClone();
            else
            {
                addedBy[(section, id)] = index;
                target.Add(element.DeepClone());
            }
        }
    }

    private static void MergeAssets(JsonObject merged, JsonObject expansion, string path, DiagnosticBag bag)
    {
        if (expansion["assets"] is not JsonArray incoming) return;
        var target = merged["assets"] as JsonArray ?? (JsonArray)(merged["assets"] = new JsonArray());
        foreach (var asset in incoming.OfType<JsonObject>())
        {
            var name = asset["name"] is JsonValue v && v.TryGetValue<string>(out var n) ? n : null;
            if (name is null)
            {
                bag.Error($"{path}.assets", "Each asset needs a name.");
                continue;
            }
            var existing = IndexOf(target, name, "name");
            if (existing >= 0) target[existing] = asset.DeepClone();
            else target.Add(asset.DeepClone());
        }
    }

    /// <summary>An expansion's <c>setup</c> runs after the game's own.</summary>
    private static void MergeSetup(JsonObject merged, JsonObject expansion, string path, DiagnosticBag bag)
    {
        if (expansion["setup"] is not { } extra) return;
        if (merged["setup"] is not { } own)
        {
            merged["setup"] = extra.DeepClone();
            return;
        }
        if (own is JsonValue a && extra is JsonValue b && a.TryGetValue<string>(out var first) && b.TryGetValue<string>(out var second))
        {
            merged["setup"] = first + "\n" + second;
            return;
        }
        var left = AsStatements(own, "setup", bag);
        var right = AsStatements(extra, $"{path}.setup", bag);
        if (left is null || right is null) return;
        foreach (var s in right) left.Add(s!.DeepClone());
        merged["setup"] = left;
    }

    private static JsonArray? AsStatements(JsonNode node, string path, DiagnosticBag bag)
    {
        if (node is JsonArray array) return (JsonArray)array.DeepClone();
        if (node is JsonValue v && v.TryGetValue<string>(out var text))
        {
            var parsed = TextParser.ParseScript(text);
            if (parsed.Error is { } e)
            {
                bag.Error(path, e.Message, e.Line, e.Column);
                return null;
            }
            var buffer = new ArrayBufferWriter<byte>();
            using (var w = new Utf8JsonWriter(buffer)) AstWriter.WriteScript(w, parsed.Value!);
            return JsonNode.Parse(buffer.WrittenSpan)!.AsArray();
        }
        bag.Error(path, "A script must be text or an array of statements.");
        return null;
    }

    /// <summary>Objects merge key by key, anything else (text, numbers, lists) is replaced.</summary>
    private static JsonObject Overlay(JsonObject? under, JsonObject over)
    {
        var result = under is null ? new JsonObject() : (JsonObject)under.DeepClone();
        foreach (var (key, value) in over)
            result[key] = value is JsonObject o && result[key] is JsonObject u ? Overlay(u, o) : value?.DeepClone();
        return result;
    }

    /// <summary>An expansion may widen the player range (a "5-6 players" expansion); its other <c>meta</c> is only for its own listing.</summary>
    private static void OverlayPlayers(JsonObject merged, JsonObject expansion)
    {
        if (expansion["meta"] is not JsonObject over || merged["meta"] is not JsonObject meta) return;
        foreach (var key in new[] { "minPlayers", "maxPlayers" })
            if (over[key] is JsonValue v && v.TryGetValue<int>(out _)) meta[key] = over[key]!.DeepClone();
    }
}
