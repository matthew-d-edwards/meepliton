namespace Meepliton.Engine;

/// <summary>
/// Amounts (format reference, 30): maps from a kind to a whole number, as an <c>amounts</c> choice gives them, and the questions a
/// rule asks about them. Nothing here knows what the kinds are; a kind is whatever a piece's property (or its type) says.
/// </summary>
internal static partial class Functions
{
    private static List<FunctionSpec> AmountFunctions()
    {
        const string amounts = "Amounts";
        return
        [
            new("tally", amounts, "How many items of a list or place give each key: a map from key to number, like tally(me.hand, c => c.kind). Keys are text or numbers.",
                [E("list"), L("key")],
                (it, a, s) =>
                {
                    var call = it.Prepare(Lambda(a[1]), s);
                    var counts = MapValue.Empty;
                    foreach (var item in Loop(it, a, s))
                    {
                        var key = call.Invoke(item);
                        if (key is not (string or long)) throw new RuleException($"tally(): a key must be text or a number, not {Values.TypeName(key)}.");
                        counts = counts.Put(key, (counts.Get(key) as long? ?? 0) + 1);
                    }
                    return counts;
                }),
            new("hasAmounts", amounts, "True when a place holds at least the given amounts: for every kind in the map, that many pieces of the kind. A piece's kind is its type, or the property named third, like hasAmounts(me.hand, cost, \"kind\").",
                [E("place"), E("amounts"), O("property")],
                (it, a, _) =>
                {
                    var pieces = it.PiecesOf(AmountPlace(it, a[0], "hasAmounts"));
                    var wanted = AmountMap(a[1], "hasAmounts");
                    var prop = AmountProperty(a.Length > 2 ? a[2] : null, "hasAmounts");
                    it.Charge(pieces.Count + wanted.Count);
                    // The answer says something about every piece looked at, so it counts as looking (20.6).
                    if (it.State.Watch is { Read: false } watch)
                        foreach (var id in pieces) watch.Note(id);
                    var have = new Dictionary<string, long>();
                    foreach (var id in pieces)
                        if (KindOf(it.Model, it.State, id, prop) is { } kind) have[kind] = have.GetValueOrDefault(kind) + 1;
                    return wanted.Entries.All(e => (e.Value as long? ?? 0) <= have.GetValueOrDefault(AmountDomain.KeyText(e.Key)));
                }),
            new("kindsOf", amounts, "The different values the pieces of a type have for a property, in the order of the definition, like kindsOf(\"goods\", \"kind\"): a ready list of kinds for an amounts choice.",
                [E("type"), E("property")],
                (it, a, _) =>
                {
                    if (a[0] is not string type || it.Model.ComponentSets.All(s => s.Id != type))
                        throw new RuleException($"kindsOf(): there is no piece type '{Values.Str(a[0])}'.");
                    var prop = AmountProperty(a[1], "kindsOf") ?? throw new RuleException("kindsOf() needs the name of a property in quotes.");
                    var result = new List<object?>();
                    var seen = new HashSet<string>();
                    it.Charge(it.State.ComponentList.Count / 8);
                    foreach (var piece in it.State.ComponentList)
                    {
                        if (piece.Set != type) continue;
                        var value = piece.Props.TryGetValue(prop, out var fixedValue) ? fixedValue : piece.StateDefaults.GetValueOrDefault(prop);
                        if (value is string or long && seen.Add(AmountDomain.KeyText(value))) result.Add(value);
                    }
                    return result;
                }),
            new("pieces", amounts, "Every piece of a type, wherever it is, in the order of the definition, like pieces(\"card\").",
                [E("type")],
                (it, a, _) =>
                {
                    if (a[0] is not string type || it.Model.ComponentSets.All(s => s.Id != type))
                        throw new RuleException($"pieces(): there is no piece type '{Values.Str(a[0])}'.");
                    it.Charge(it.State.ComponentList.Count / 8);
                    return it.State.ComponentList.Where(p => p.Set == type).Select(p => (object?)p.Id).ToList();
                }),
        ];
    }

    /// <summary>The key of a zone, a space, a place on a piece, or a link that is a place.</summary>
    internal static string AmountPlace(Interpreter it, object? v, string fn) => v switch
    {
        ZoneRef z => z.Key,
        LinkRef l when it.State.Zones.ContainsKey(l.Key) => l.Key,
        _ => throw new RuleException($"{fn}() needs a place, not {Values.TypeName(v)}."),
    };

    internal static MapValue AmountMap(object? v, string fn)
    {
        if (v is not MapValue map) throw new RuleException($"{fn}() needs amounts (a map from kind to number), not {Values.TypeName(v)}.");
        foreach (var (key, value) in map.Entries)
            if (value is not long n || n < 0) throw new RuleException($"{fn}(): the amount of '{AmountDomain.KeyText(key)}' must be a whole number, 0 or more.");
        return map;
    }

    internal static string? AmountProperty(object? v, string fn) =>
        v is null ? null : v as string ?? throw new RuleException($"{fn}() needs the name of a property in quotes, not {Values.TypeName(v)}.");

    /// <summary>
    /// What kind a piece is, as the key an amount is given under: its type when no property is named, otherwise the value of that
    /// property (fixed or changeable) when it is text or a number. Read straight from the state: no script comes to hold the piece.
    /// </summary>
    internal static string? KindOf(GameModel model, GameState state, string id, string? prop)
    {
        var piece = state.Components[id];
        if (prop is null) return piece.Set;
        var value = piece.Props.TryGetValue(prop, out var fixedValue) ? fixedValue
            : piece.StateDefaults.ContainsKey(prop) ? state.Value(model, new Owner(Owner.Piece, id), prop) : null;
        return value is string or long ? AmountDomain.KeyText(value) : null;
    }
}
