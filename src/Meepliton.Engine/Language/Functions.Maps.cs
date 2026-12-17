namespace Meepliton.Engine;

/// <summary>Map values (format reference, 15.6). Maps are immutable: <c>put</c> gives a new map.</summary>
internal static partial class Functions
{
    private static List<FunctionSpec> MapFunctions()
    {
        const string maps = "Maps";
        return
        [
            new("put", maps, "A copy of a map with the key set to the value. Keys are text, numbers, players, pieces or places.",
                [E("map"), E("key"), E("value")],
                (it, a, _) =>
                {
                    var m = Map(a[0], "put");
                    it.Charge(m.Count / 32);
                    return m.Put(a[1], a[2]);
                }),
            new("get", maps, "The value stored under a key, or nothing when there is none. Also written map[key].", [E("map"), E("key")],
                (_, a, _) => Map(a[0], "get").Get(a[1])),
            new("has", maps, "True when the map has the key.", [E("map"), E("key")],
                (_, a, _) => Map(a[0], "has").Has(a[1])),
            new("keys", maps, "The keys of a map, numbers first and then text.", [E("map")],
                (it, a, _) =>
                {
                    var m = Map(a[0], "keys");
                    it.Charge(m.Count);
                    return m.Entries.Select(e => e.Key).ToList();
                }),
            new("values", maps, "The values of a map, in the order of its keys.", [E("map")],
                (it, a, _) =>
                {
                    var m = Map(a[0], "values");
                    it.Charge(m.Count);
                    return m.Entries.Select(e => e.Value).ToList();
                }),
        ];
    }

    private static MapValue Map(object? v, string fn) =>
        v as MapValue ?? throw new RuleException($"{fn}() needs a map, not {Values.TypeName(v)}.");
}
