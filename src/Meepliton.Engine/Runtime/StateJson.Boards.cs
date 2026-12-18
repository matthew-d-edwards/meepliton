using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Writing and reading the changes made to boards during play (format reference, 15.4).</summary>
internal static partial class StateJson
{
    private static void WriteBoardEdits(Utf8JsonWriter w, GameModel model, GameState s)
    {
        if (s.BoardEdits.Values.All(e => e.IsEmpty)) return;
        w.WriteStartObject("boardEdits");
        foreach (var board in model.Boards)
        {
            if (!s.BoardEdits.TryGetValue(board.Id, out var edits) || edits.IsEmpty) continue;
            w.WriteStartObject(board.Id);
            WriteList(w, "addSpaces", edits.AddedSpaces, Normalizer.WriteSpace);
            WriteList(w, "addLinks", edits.AddedLinks, Normalizer.WriteLink);
            WriteList(w, "removeSpaces", edits.RemovedSpaces, (writer, id) => writer.WriteStringValue(id));
            WriteList(w, "removeLinks", edits.RemovedLinks, (writer, id) => writer.WriteStringValue(id));
            w.WriteEndObject();
        }
        w.WriteEndObject();
    }

    /// <summary>The changeable values of places that differ from their start, in the order the places are written.</summary>
    private static void WritePlaceState(Utf8JsonWriter w, GameModel model, GameState s)
    {
        if (s.PlaceState.Count == 0) return;
        w.WriteStartObject("places");
        foreach (var key in ValueKeys(model, s))
        {
            if (!s.PlaceState.TryGetValue(key, out var values)) continue;
            w.WriteStartObject(key);
            foreach (var decl in model.PlaceDecls(key))
                if (values.TryGetValue(decl.Name, out var value))
                {
                    w.WritePropertyName(decl.Name);
                    Normalizer.WriteValue(w, value);
                }
            w.WriteEndObject();
        }
        w.WriteEndObject();
    }

    /// <summary>
    /// Every key that can hold changeable values, in the order they are written: the zone keys (zones, then each board's spaces and
    /// its links that are places), then each board's other links in board order (a link holds values whether or not it is a place).
    /// </summary>
    private static IEnumerable<string> ValueKeys(GameModel model, GameState s)
    {
        foreach (var key in ZoneKeys(model, s.Players, s)) yield return key;
        foreach (var declared in model.Boards)
        {
            if (declared.LinkStateDecls.Count == 0) continue;
            var b = s.Board(declared);
            foreach (var l in b.Links)
                if (!b.IsPlace(l)) yield return b.KeyOf(l);
        }
    }

    /// <summary>The last value of each watched expression, in the order the rules are written. Left out by games that watch nothing.</summary>
    private static void WriteWatched(Utf8JsonWriter w, GameModel model, GameState s)
    {
        if (s.Watched.Count == 0) return;
        w.WriteStartObject("watched");
        foreach (var rule in model.Changes.WatchedRules)
            if (s.Watched.TryGetValue(rule.Id, out var value))
            {
                w.WritePropertyName(rule.Id);
                Normalizer.WriteValue(w, value);
            }
        w.WriteEndObject();
    }

    private static void ReadWatched(GameModel model, GameState state, JsonElement watched)
    {
        foreach (var rule in model.Changes.WatchedRules)
            if (watched.TryGetProperty(rule.Id, out var value)) state.Watched[rule.Id] = ReadValue(value);
    }

    private static void ReadPlaceState(GameModel model, GameState state, JsonElement places)
    {
        foreach (var place in places.EnumerateObject())
        {
            if (!state.Zones.ContainsKey(place.Name) && state.PlaceOf(model, place.Name) is not { Link: not null })
                throw new ArgumentException($"Unknown place '{place.Name}'.");
            var decls = model.PlaceDecls(place.Name);
            var values = new Dictionary<string, object?>();
            foreach (var v in place.Value.EnumerateObject())
            {
                if (!decls.Any(d => d.Name == v.Name)) throw new ArgumentException($"Unknown value '{v.Name}' of place '{place.Name}'.");
                values[v.Name] = ReadValue(v.Value);
            }
            if (values.Count > 0) state.PlaceState[place.Name] = values;
        }
    }

    private static void WriteList<T>(Utf8JsonWriter w, string name, List<T> items, Action<Utf8JsonWriter, T> write)
    {
        if (items.Count == 0) return;
        w.WriteStartArray(name);
        foreach (var item in items) write(w, item);
        w.WriteEndArray();
    }

    /// <summary>Applies stored board changes to a fresh state: the boards change shape and their places appear or go.</summary>
    private static void ReadBoardEdits(GameModel model, GameState state, JsonElement edits)
    {
        foreach (var entry in edits.EnumerateObject())
        {
            if (!model.BoardById.TryGetValue(entry.Name, out var declared)) throw new ArgumentException($"Unknown board '{entry.Name}'.");
            var changes = state.EditBoard(declared.Id);
            foreach (var s in OptionalArray(entry.Value, "addSpaces")) changes.AddedSpaces.Add(ReadSpace(s));
            foreach (var l in OptionalArray(entry.Value, "addLinks")) changes.AddedLinks.Add(ReadLink(l));
            changes.RemovedSpaces.AddRange(OptionalStrings(entry.Value, "removeSpaces"));
            changes.RemovedLinks.AddRange(OptionalStrings(entry.Value, "removeLinks"));

            var before = declared;
            var after = state.Board(declared);
            foreach (var key in before.Spaces.Select(before.KeyOf).Concat(before.Links.Where(before.IsPlace).Select(before.KeyOf)))
                state.Zones.Remove(key);
            foreach (var key in after.Spaces.Select(after.KeyOf).Concat(after.Links.Where(after.IsPlace).Select(after.KeyOf)))
                state.Zones[key] = [];
        }
    }

    private static IEnumerable<JsonElement> OptionalArray(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray() : [];

    private static Dictionary<string, object?> ReadProps(JsonElement e)
    {
        var props = new Dictionary<string, object?>();
        if (e.TryGetProperty("props", out var p) && p.ValueKind == JsonValueKind.Object)
            foreach (var prop in p.EnumerateObject()) props[prop.Name] = ReadValue(prop.Value);
        return props;
    }

    private static string? OptionalString(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static SpaceDef ReadSpace(JsonElement e) => new(
        Prop(e, "id").GetString()!, Prop(e, "label").GetString()!,
        Prop(e, "x").GetDouble(), Prop(e, "y").GetDouble(), Prop(e, "w").GetDouble(), Prop(e, "h").GetDouble(),
        Prop(e, "outline").GetString()!, ReadProps(e), OptionalString(e, "color"), OptionalString(e, "image"));

    private static LinkDef ReadLink(JsonElement e) => new(
        Prop(e, "id").GetString()!, Prop(e, "from").GetString()!, Prop(e, "to").GetString()!, Prop(e, "kind").GetString()!,
        OptionalString(e, "label"), Prop(e, "oneWay").GetBoolean(), Prop(e, "place").GetBoolean(), ReadProps(e),
        Draw: e.TryGetProperty("draw", out var draw) && draw.ValueKind is JsonValueKind.True or JsonValueKind.False ? draw.GetBoolean() : null);
}
