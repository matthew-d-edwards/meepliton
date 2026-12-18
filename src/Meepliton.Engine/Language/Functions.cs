namespace Meepliton.Engine;

/// <summary>The built-in expression functions: catalog entries and their implementations in one place.</summary>
internal static partial class Functions
{
    public static readonly IReadOnlyDictionary<string, FunctionSpec> ByName;

    /// <summary>Catalog order.</summary>
    public static readonly IReadOnlyList<FunctionSpec> All;

    private static ParamSpec E(string name) => new(name);
    private static ParamSpec L(string name) => new(name, true);
    private static ParamSpec O(string name) => new(name, false, true);

    static Functions()
    {
        const string lists = "Lists", queries = "Queries", zones = "Zones", players = "Players", math = "Math and text";
        List<FunctionSpec> all =
        [
            // ---- lists ----
            new("count", lists, "The number of items in a list, or cards in a zone.", [E("list")],
                (it, a, _) => (long)it.CountOf(a[0])),
            new("isEmpty", lists, "True when the list or zone has nothing in it.", [E("list")],
                (it, a, _) => it.CountOf(a[0]) == 0),
            new("first", lists, "The first item (the bottom card of a zone), or nothing when empty.", [E("list")],
                (it, a, _) => it.EndOf(a[0], last: false)),
            new("last", lists, "The last item (the top card of a zone), or nothing when empty.", [E("list")],
                (it, a, _) => it.EndOf(a[0], last: true)),
            new("at", lists, "The item at a 0-based position; an error when out of range.", [E("list"), E("index")],
                (it, a, _) =>
                {
                    var l = it.AsList(a[0]);
                    var i = Num(a[1], "at");
                    return i >= 0 && i < l.Count ? l[(int)i] : throw new RuleException($"at(): position {i} is outside a list of {l.Count}.");
                }),
            new("indexOf", lists, "The 0-based position of a value in a list, or -1.", [E("list"), E("value")],
                (it, a, _) =>
                {
                    var l = it.AsList(a[0]);
                    it.Charge(l.Count);
                    return (long)l.FindIndex(x => Values.Equal(x, a[1]));
                }),
            new("contains", lists, "True when the list holds the value.", [E("list"), E("value")],
                (it, a, _) =>
                {
                    var l = it.AsList(a[0]);
                    it.Charge(l.Count);
                    return l.Any(x => Values.Equal(x, a[1]));
                }),
            new("concat", lists, "Two lists joined end to end.", [E("a"), E("b")],
                (it, a, _) => new List<object?>(it.AsList(a[0]).Concat(it.AsList(a[1])))),
            new("flatten", lists, "A list of lists (or of zones) joined into one list, in order.", [E("lists")],
                (it, a, _) =>
                {
                    var result = new List<object?>();
                    foreach (var inner in it.AsList(a[0]))
                    {
                        var items = it.AsList(inner);
                        it.Charge(items.Count);
                        result.AddRange(items);
                    }
                    return result;
                }),
            new("reverse", lists, "The list in the opposite order.", [E("list")],
                (it, a, _) => Enumerable.Reverse(it.AsList(a[0])).ToList()),
            new("distinct", lists, "The list without repeated values, keeping the first of each.", [E("list")],
                (it, a, _) =>
                {
                    var l = it.AsList(a[0]);
                    it.Charge(l.Count);
                    return Distinct(l);
                }),
            new("take", lists, "The first n items.", [E("list"), E("n")],
                (it, a, _) => it.AsList(a[0]).Take((int)Math.Clamp(Num(a[1], "take"), 0, int.MaxValue)).ToList()),
            new("range", lists, "The whole numbers from a to b inclusive (at most 1000 of them).", [E("from"), E("to")],
                (it, a, _) =>
                {
                    long from = Num(a[0], "range"), to = Num(a[1], "range");
                    if (to < from) return new List<object?>();
                    if (to - from >= 1000) throw new RuleException("range() can hold at most 1000 numbers.");
                    it.Charge((int)(to - from + 1));
                    var result = new List<object?>();
                    for (var i = from; i <= to; i++) result.Add(i);
                    return result;
                }),

            new("drop", lists, "The list without its first n items.", [E("list"), E("n")],
                (it, a, _) => it.AsList(a[0]).Skip((int)Math.Clamp(Num(a[1], "drop"), 0, int.MaxValue)).ToList()),
            new("without", lists, "The list with the first matching value removed.", [E("list"), E("value")],
                (it, a, _) =>
                {
                    var l = new List<object?>(it.AsList(a[0]));
                    it.Charge(l.Count);
                    var i = l.FindIndex(x => Values.Equal(x, a[1]));
                    if (i >= 0) l.RemoveAt(i);
                    return l;
                }),
            new("setAt", lists, "The list with the item at a 0-based position replaced; an error when out of range.",
                [E("list"), E("index"), E("value")],
                (it, a, _) =>
                {
                    var l = new List<object?>(it.AsList(a[0]));
                    var i = Num(a[1], "setAt");
                    if (i < 0 || i >= l.Count) throw new RuleException($"setAt(): position {i} is outside a list of {l.Count}.");
                    l[(int)i] = a[2];
                    return l;
                }),
            new("intersect", lists, "The values both lists hold, without repeats, in the order of the first list.", [E("a"), E("b")],
                (it, a, _) =>
                {
                    List<object?> x = it.AsList(a[0]), y = it.AsList(a[1]);
                    it.Charge(x.Count * Math.Max(y.Count, 1));
                    return Distinct(x.Where(v => y.Any(w => Values.Equal(v, w))));
                }),
            new("union", lists, "The values either list holds, without repeats: the first list's, then the second's new ones.", [E("a"), E("b")],
                (it, a, _) =>
                {
                    List<object?> x = it.AsList(a[0]), y = it.AsList(a[1]);
                    it.Charge(x.Count + y.Count);
                    return Distinct(x.Concat(y));
                }),
            new("repeat", lists, "A list holding the value n times (at most 1000).", [E("value"), E("n")],
                (it, a, _) =>
                {
                    var n = Num(a[1], "repeat");
                    if (n < 0 || n > 1000) throw new RuleException("repeat() can make between 0 and 1000 copies.");
                    it.Charge((int)n);
                    return Enumerable.Repeat(a[0], (int)n).ToList();
                }),
            new("sumOf", lists, "The total of a list of numbers.", [E("list")],
                (it, a, _) => Numbers(it, a[0], "sumOf").Aggregate(0L, (acc, x) =>
                {
                    try { return checked(acc + x); }
                    catch (OverflowException) { throw new RuleException("Number overflow."); }
                })),
            new("minOf", lists, "The smallest number in a list, or nothing when empty.", [E("list")],
                (it, a, _) => Numbers(it, a[0], "minOf") is { Count: > 0 } n ? n.Min() : null),
            new("maxOf", lists, "The largest number in a list, or nothing when empty.", [E("list")],
                (it, a, _) => Numbers(it, a[0], "maxOf") is { Count: > 0 } n ? n.Max() : null),

            // ---- queries ----
            new("filter", queries, "The items for which the test is true.", [E("list"), L("where")],
                (it, a, s) =>
                {
                    var call = it.Prepare(Lambda(a[1]), s);
                    var kept = new List<object?>();
                    foreach (var x in Loop(it, a, s))
                        if (Test(call.Invoke(x), "filter")) kept.Add(x);
                    return kept;
                }),
            new("map", queries, "With a list and an expression: a new list with the expression applied to each item. With nothing in the brackets: an empty map (see put, get, has, keys, values).",
                [new ParamSpec("list", Optional: true), new ParamSpec("value", IsLambda: true, Optional: true)],
                (it, a, s) => a.Length switch
                {
                    0 => MapValue.Empty,
                    2 => Mapped(it, a, s),
                    _ => throw new RuleException("map() takes either nothing (an empty map) or a list and an expression."),
                }),
            new("countWhere", queries, "How many items the test is true for.", [E("list"), L("where")],
                (it, a, s) =>
                {
                    var call = it.Prepare(Lambda(a[1]), s);
                    long n = 0;
                    foreach (var x in Loop(it, a, s))
                        if (Test(call.Invoke(x), "countWhere")) n++;
                    return n;
                }),
            new("any", queries, "True when the test is true for at least one item.", [E("list"), L("where")],
                (it, a, s) =>
                {
                    var call = it.Prepare(Lambda(a[1]), s);
                    foreach (var x in Loop(it, a, s))
                        if (Test(call.Invoke(x), "any")) return true;
                    return false;
                }),
            new("all", queries, "True when the test is true for every item.", [E("list"), L("where")],
                (it, a, s) =>
                {
                    var call = it.Prepare(Lambda(a[1]), s);
                    foreach (var x in Loop(it, a, s))
                        if (!Test(call.Invoke(x), "all")) return false;
                    return true;
                }),
            new("sum", queries, "The total of a number worked out for each item.", [E("list"), L("value")],
                (it, a, s) =>
                {
                    long total = 0;
                    var call = it.Prepare(Lambda(a[1]), s);
                    foreach (var x in Loop(it, a, s))
                    {
                        try { total = checked(total + Num(call.Invoke(x), "sum")); }
                        catch (OverflowException) { throw new RuleException("Number overflow."); }
                    }
                    return total;
                }),
            new("maxBy", queries, "The first item with the biggest number, or nothing for an empty list.", [E("list"), L("value")],
                (it, a, s) => Extreme(it, a, s, wantMax: true)),
            new("minBy", queries, "The first item with the smallest number, or nothing for an empty list.", [E("list"), L("value")],
                (it, a, s) => Extreme(it, a, s, wantMax: false)),
            new("sortBy", queries, "The items sorted by a number, smallest first; ties keep their order.", [E("list"), L("value")],
                (it, a, s) =>
                {
                    var items = Loop(it, a, s);
                    var call = it.Prepare(Lambda(a[1]), s);
                    var keys = items.Select(x => Num(call.Invoke(x), "sortBy")).ToList();
                    return Enumerable.Range(0, items.Count).OrderBy(i => keys[i]).Select(i => items[i]).ToList();
                }),

            // ---- zones ----
            new("top", zones, "The top card of a zone, or nothing when empty.", [E("zone")],
                (it, a, _) => it.EndOf(a[0], last: true)),
            new("bottom", zones, "The bottom card of a zone, or nothing when empty.", [E("zone")],
                (it, a, _) => it.EndOf(a[0], last: false)),
            new("on", zones, "The place on top of a piece. Pieces moved there are carried along whenever the piece moves.", [E("piece")],
                (it, a, _) => a[0] is string id && it.State.Components.ContainsKey(id)
                    ? new ZoneRef(GameState.OnKey(id))
                    : throw new RuleException($"on() needs a piece, not {Values.TypeName(a[0])}.")),
            new("holder", zones, "The piece a piece sits on, or nothing when it is in an ordinary place.", [E("piece")],
                (it, a, _) => a[0] is string id && it.State.Location.ContainsKey(id)
                    ? it.State.Holder(id)
                    : throw new RuleException($"holder() needs a piece, not {Values.TypeName(a[0])}.")),
            new("allOn", zones, "Every piece on a piece, and every piece on those, and so on: each piece is followed by what it carries.", [E("piece")],
                (it, a, _) =>
                {
                    var result = new List<object?>();
                    if (a[0] is not string id || !it.State.Location.ContainsKey(id))
                        throw new RuleException($"allOn() needs a piece, not {Values.TypeName(a[0])}.");
                    void Collect(string piece)
                    {
                        if (!it.State.Zones.TryGetValue(GameState.OnKey(piece), out var carried)) return;
                        foreach (var child in carried)
                        {
                            result.Add(child);
                            Collect(child);
                        }
                    }
                    Collect(id);
                    it.Charge(result.Count);
                    return result;
                }),
            new("zoneOf", zones, "The id of the zone a component is in.", [E("component")],
                (it, a, _) => SplitKey(Location(it, a[0], "zoneOf")).Zone),
            new("owner", zones, "The player whose zone a component is in, or nothing for a shared zone.", [E("component")],
                (it, a, _) => SplitKey(Location(it, a[0], "owner")).Player),

            // ---- players ----
            new("next", players, "The next player in seat order, wrapping around.", [E("player")],
                (it, a, _) => Neighbour(it, a[0], +1)),
            new("prev", players, "The previous player in seat order, wrapping around.", [E("player")],
                (it, a, _) => Neighbour(it, a[0], -1)),
            new("seatColor", players, "A palette colour for the player's seat: red, blue, green, gold, dark, plain (then repeating).",
                [E("player")],
                (it, a, _) => SeatColors[Player(it, a[0], "seatColor").Seat % SeatColors.Length]),
            new("opponents", players, "The players not on the given player's team (everyone else when there are no teams).", [E("player")],
                (it, a, _) => Others(it, a[0], sameTeam: false)),
            new("teammates", players, "The other players on the given player's team (none when there are no teams).", [E("player")],
                (it, a, _) => Others(it, a[0], sameTeam: true)),

            // ---- math and text ----
            new("min", math, "The smaller of two numbers.", [E("a"), E("b")],
                (_, a, _) => Math.Min(Num(a[0], "min"), Num(a[1], "min"))),
            new("max", math, "The larger of two numbers.", [E("a"), E("b")],
                (_, a, _) => Math.Max(Num(a[0], "max"), Num(a[1], "max"))),
            new("abs", math, "A number without its sign.", [E("n")],
                (_, a, _) => Num(a[0], "abs") is var n && n != long.MinValue ? Math.Abs(n) : throw new RuleException("Number overflow.")),
            new("str", math, "A value as text (nothing becomes empty text; lists become [a, b]).", [E("value")],
                (_, a, _) => Values.Str(a[0])),

            // ---- chance ----
            new("random", "Chance", "A random whole number from min to max inclusive. Not allowed in require, from, view or functions.",
                [E("min"), E("max")],
                (it, a, _) =>
                {
                    long min = Num(a[0], "random"), max = Num(a[1], "random");
                    if (max < min) throw new RuleException("random(): max is smaller than min.");
                    var span = unchecked((ulong)(max - min)) + 1;
                    var offset = span == 0 ? it.State.NextUInt64() : it.State.NextBelow(span);
                    return unchecked(min + (long)offset);
                }, UsesRandom: true),
        ];

        all.InsertRange(all.FindIndex(f => f.Name == "next"), BoardFunctions());
        all.InsertRange(all.FindIndex(f => f.Name == "next"), PieceFunctions());
        all.InsertRange(all.FindIndex(f => f.Name == "min"), TextFunctions());
        all.InsertRange(all.FindIndex(f => f.Name == "random"), MapFunctions());
        all.InsertRange(all.FindIndex(f => f.Name == "random"), ClockFunctions());
        all.InsertRange(all.FindIndex(f => f.Name == "random"), AmountFunctions());
        All = all;
        ByName = all.ToDictionary(f => f.Name);
    }

    internal static readonly string[] SeatColors = ["red", "blue", "green", "gold", "dark", "plain"];

    private static List<long> Numbers(Interpreter it, object? list, string fn)
    {
        var l = it.AsList(list);
        it.Charge(l.Count);
        return l.Select(x => Num(x, fn)).ToList();
    }

    private static long Num(object? v, string fn) =>
        v as long? ?? throw new RuleException($"{fn}() needs a number, not {Values.TypeName(v)}.");

    private static LambdaExpr Lambda(object? v) => (LambdaExpr)v!;

    private static bool Test(object? v, string fn) =>
        v as bool? ?? throw new RuleException($"The test in {fn}() must be true or false, not {Values.TypeName(v)}.");

    private static List<object?> Loop(Interpreter it, object?[] a, Scope _)
    {
        var l = it.AsList(a[0]);
        it.Charge(l.Count);
        return l;
    }

    private static List<object?> Mapped(Interpreter it, object?[] a, Scope s)
    {
        var call = it.Prepare(Lambda(a[1]), s);
        var items = Loop(it, a, s);
        var mapped = new List<object?>(items.Count);
        foreach (var x in items) mapped.Add(call.Invoke(x));
        return mapped;
    }

    private static object? Extreme(Interpreter it, object?[] a, Scope s, bool wantMax)
    {
        var items = Loop(it, a, s);
        var call = it.Prepare(Lambda(a[1]), s);
        object? best = null;
        long bestKey = 0;
        var first = true;
        foreach (var x in items)
        {
            var key = Num(call.Invoke(x), wantMax ? "maxBy" : "minBy");
            if (first || (wantMax ? key > bestKey : key < bestKey))
            {
                best = x;
                bestKey = key;
                first = false;
            }
        }
        return best;
    }

    private static List<object?> Distinct(IEnumerable<object?> items)
    {
        var result = new List<object?>();
        foreach (var x in items)
            if (!result.Any(y => Values.Equal(x, y))) result.Add(x);
        return result;
    }

    private static string Location(Interpreter it, object? component, string fn) =>
        component is string id && it.State.Location.TryGetValue(id, out var key)
            ? key
            : throw new RuleException($"{fn}() needs a component, not {Values.TypeName(component)}.");

    private static (string Zone, string? Player) SplitKey(string key)
    {
        var bar = key.IndexOf('|');
        return bar < 0 ? (key, null) : (key[..bar], key[(bar + 1)..]);
    }

    private static EnginePlayer Player(Interpreter it, object? v, string fn) =>
        v is string id && it.State.PlayerById.TryGetValue(id, out var p)
            ? p
            : throw new RuleException($"{fn}() needs a player, not {Values.TypeName(v)}.");

    /// <summary>
    /// The next (or previous) player in <c>order</c>, wrapping around. A player who is not in <c>order</c> (for example
    /// one just eliminated) is placed by seat, so <c>next</c> gives the first player in <c>order</c> seated after them.
    /// </summary>
    private static object? Neighbour(Interpreter it, object? v, int step)
    {
        var p = Player(it, v, step > 0 ? "next" : "prev");
        var order = it.State.Order;
        if (order.Count == 0) return null;
        var index = order.IndexOf(p.Id);
        if (index >= 0) return order[((index + step) % order.Count + order.Count) % order.Count];

        var seats = order.Select(id => it.State.PlayerById[id].Seat).ToList();
        var after = step > 0 ? seats.FindIndex(seat => seat > p.Seat) : seats.FindLastIndex(seat => seat < p.Seat);
        return order[after >= 0 ? after : step > 0 ? 0 : order.Count - 1];
    }

    /// <summary>Opponents are everyone not on the player's team; teammates share their non-null team.</summary>
    private static List<object?> Others(Interpreter it, object? v, bool sameTeam)
    {
        var p = Player(it, v, sameTeam ? "teammates" : "opponents");
        var team = it.State.Teams[p.Id];
        return it.State.Players
            .Where(x => x.Id != p.Id && (sameTeam ? team is not null && it.State.Teams[x.Id] == team : team is null || it.State.Teams[x.Id] != team))
            .Select(x => (object?)x.Id)
            .ToList();
    }
}
