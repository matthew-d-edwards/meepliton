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
            new("count", lists, "The number of items in a list, or pieces in a place or on a board. With a test, like count(hand, c => c.suit == \"hearts\"), how many items the test is true for.",
                [E("list"), new ParamSpec("where", IsLambda: true, Optional: true)],
                (it, a, s) => (long)(a.Length < 2 || a[1] is null ? it.CountOf(a[0]) : Passing(it, a, s, "count").Count())),
            new("first", lists, "The first item (the bottom piece of a place), or nothing when empty.", [E("list")],
                (it, a, _) => it.EndOf(a[0], last: false)),
            new("last", lists, "The last item (the top piece of a place), or nothing when empty.", [E("list")],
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
            new("flatten", lists, "A list of lists (or of places) joined into one list, in order, like flatten([hand, [extra]]).", [E("lists")],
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

            // ---- queries ----
            new("filter", queries, "The items for which the test is true.", [E("list"), L("where")],
                (it, a, s) => Passing(it, a, s, "filter").ToList()),
            new("map", queries, "With a list and an expression: a new list with the expression applied to each item. With nothing in the brackets: an empty map (see put, get, has, keys, values).",
                [new ParamSpec("list", Optional: true), new ParamSpec("value", IsLambda: true, Optional: true)],
                (it, a, s) => a.Length switch
                {
                    0 => MapValue.Empty,
                    2 => Mapped(it, a, s),
                    _ => throw new RuleException("map() takes either nothing (an empty map) or a list and an expression."),
                }),
            new("any", queries, "True when the test is true for at least one item.", [E("list"), L("where")],
                (it, a, s) => Passing(it, a, s, "any").Any()),
            new("all", queries, "True when the test is true for every item.", [E("list"), L("where")],
                (it, a, s) => it.Prepare(Lambda(a[1]), s) is var call && Loop(it, a, s).All(x => Test(call.Invoke(x), "all"))),
            new("sum", queries, "The total of a list of numbers, or with an expression, like sum(hand, c => c.points), of a number worked out for each item. "
                + "With a limit, an item may count as one of several numbers, like sum(hand, c => c.rank == \"A\" ? [1, 11] : c.points, 21): the total is the largest that does not pass the limit, or the smallest there is when every choice passes it.",
                [E("list"), new ParamSpec("value", IsLambda: true, Optional: true), O("limit")],
                (it, a, s) =>
                {
                    long total = 0;
                    var call = a.Length > 1 && a[1] is not null ? it.Prepare(Lambda(a[1]), s) : null;
                    var limit = a.Length > 2 && a[2] is not null ? Num(a[2], "sum") : (long?)null;
                    List<List<long>>? choices = null; // the items that may count as one of several numbers
                    try
                    {
                        foreach (var x in Loop(it, a, s))
                        {
                            var worth = call is null ? x : call.Invoke(x);
                            if (worth is null) continue; // a blank number adds nothing
                            if (limit is null || worth is not List<object?> several) total = checked(total + Num(worth, "sum"));
                            else if (several.Count == 0) throw new RuleException("sum(): an item that may count as one of several numbers needs at least one.");
                            else (choices ??= []).Add(several.Select(n => Num(n, "sum")).Distinct().ToList());
                        }
                        return choices is null ? total : BestTotal(it, total, choices, limit!.Value);
                    }
                    catch (OverflowException) { throw new RuleException("Number overflow."); }
                }),
            new("maxBy", queries, "The first item with the biggest number, or nothing when none has a number.", [E("list"), L("value")],
                (it, a, s) => Extreme(it, a, s, wantMax: true)),
            new("minBy", queries, "The first item with the smallest number, or nothing when none has a number.", [E("list"), L("value")],
                (it, a, s) => Extreme(it, a, s, wantMax: false)),
            new("sortBy", queries, "The items sorted by a number, smallest first; ties keep their order.", [E("list"), L("value")],
                (it, a, s) =>
                {
                    var items = Loop(it, a, s);
                    var call = it.Prepare(Lambda(a[1]), s);
                    var keys = items.Select(x => call.Invoke(x) is { } k ? Num(k, "sortBy") : (long?)null).ToList();
                    return Enumerable.Range(0, items.Count).OrderBy(i => keys[i] is null).ThenBy(i => keys[i]).Select(i => items[i]).ToList();
                }),

            // ---- zones ----
            new("on", zones, "The place on top of a piece. Pieces moved there are carried along whenever the piece moves.", [E("piece")],
                (it, a, _) => a[0] is string id && it.State.Components.ContainsKey(id)
                    ? new ZoneRef(GameState.OnKey(id))
                    : throw new RuleException($"on() needs a piece, not {Values.TypeName(a[0])}.")),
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
                            if (it.Unseen(child)) continue;
                            result.Add(child);
                            Collect(child);
                        }
                    }
                    Collect(id);
                    it.Charge(result.Count);
                    return result;
                }),
            new("holder", zones, "The piece a piece sits on, or nothing when it is in an ordinary place.", [E("piece")],
                (it, a, _) => Location(it, a[0], "holder") is var key && GameState.IsOnKey(key) ? key[GameState.OnPrefix.Length..] : null),
            new("placeOf", zones, "The place a piece is in (a zone, a space or the place on a piece), to count or look through.", [E("piece")],
                (it, a, _) => a[0] is null ? null : Values.FromKey(it.Model, it.State, Location(it, a[0], "placeOf"))),
            new("zoneOf", zones, "The id of the zone a piece is in.", [E("piece")],
                (it, a, _) => Location(it, a[0], "zoneOf") is var key && it.Model.Where(key).Owner is { } whose ? key.Replace("|" + whose, "") : key),
            new("owner", zones, "The player a place belongs to: whose copy of a per-player zone or board it is, or nothing for a shared one. For a piece, the player whose place it is in. A piece on another piece is where that piece is.",
                [E("thing")],
                (it, a, _) => a[0] is null ? null : it.Model.PlayerOf(it.State, new Owner(Owner.Place, a[0] switch
                {
                    ZoneRef z => z.Key,
                    LinkRef l => l.Key,
                    _ => Location(it, a[0], "owner"),
                }))),

            // ---- players ----
            new("next", players, "The next player in seat order, wrapping around. With a test, the first one after them that passes it (which may be the same player), or nothing.",
                [E("player"), new ParamSpec("where", IsLambda: true, Optional: true)],
                (it, a, s) => Neighbour(it, a, s, +1)),
            new("prev", players, "The previous player in seat order, wrapping around. With a test, the first one before them that passes it (which may be the same player), or nothing.",
                [E("player"), new ParamSpec("where", IsLambda: true, Optional: true)],
                (it, a, s) => Neighbour(it, a, s, -1)),
            new("mover", players, "The player who last moved a piece by their own action or answer: who played it. Nothing when no player has; a move by a rule leaves it as it was.", [E("piece")],
                (it, a, _) => a[0] is null ? null : Location(it, a[0], "mover") is not null && it.State.Movers.TryGetValue((string)a[0]!, out var by) ? by : null),
            new("canAct", players, "Whether the player would have a move right now if it were theirs to act.", [E("player")],
                (it, a, _) => it.CanAct(Player(it, a[0], "canAct").Id)),
            new("seatColor", players, "A palette colour for the player's seat: red, blue, green, gold, dark, plain (then repeating).",
                [E("player")],
                (it, a, _) => SeatColors[Player(it, a[0], "seatColor").Seat % SeatColors.Length]),
            new("opponents", players, "The players not on the given player's team (everyone else when there are no teams).", [E("player")],
                (it, a, _) => Others(it, a[0], sameTeam: false)),
            new("teammates", players, "The other players on the given player's team (none when there are no teams).", [E("player")],
                (it, a, _) => Others(it, a[0], sameTeam: true)),

            // ---- math and text ----
            new("min", math, "The smaller of two numbers, or the smallest number in a list (nothing when there is none).", [E("a"), O("b")],
                (it, a, _) => a.Length > 1 ? Math.Min(Num(a[0], "min"), Num(a[1], "min")) : Numbers(it, a[0], "min") is { Count: > 0 } n ? n.Min() : null),
            new("max", math, "The larger of two numbers, or the largest number in a list (nothing when there is none).", [E("a"), O("b")],
                (it, a, _) => a.Length > 1 ? Math.Max(Num(a[0], "max"), Num(a[1], "max")) : Numbers(it, a[0], "max") is { Count: > 0 } n ? n.Max() : null),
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

    /// <summary>
    /// The largest total that does not pass the limit when each item counts as one of its numbers, or the smallest total there is
    /// when every choice passes it. Every total looked at is one interpreter step; totals already over the limit are dropped as
    /// soon as nothing can bring them back under (no number left is negative), so a long list costs at most its length times the limit.
    /// </summary>
    private static long BestTotal(Interpreter it, long fixedTotal, List<List<long>> choices, long limit)
    {
        var least = checked(fixedTotal + choices.Sum(c => c.Min()));
        if (least > limit) return least;
        var prune = choices.All(c => c.Min() >= 0);
        var totals = new HashSet<long> { fixedTotal };
        foreach (var numbers in choices)
        {
            it.Charge(totals.Count * numbers.Count);
            var next = new HashSet<long>();
            foreach (var t in totals)
                foreach (var n in numbers)
                    if (checked(t + n) is var sum && (!prune || sum <= limit)) next.Add(sum);
            totals = next;
        }
        return totals.Where(t => t <= limit).Max();
    }

    internal static readonly string[] SeatColors = ["red", "blue", "green", "gold", "dark", "plain"];

    private static List<long> Numbers(Interpreter it, object? list, string fn)
    {
        var l = it.AsList(list);
        it.Charge(l.Count);
        return l.Where(x => x is not null).Select(x => Num(x, fn)).ToList(); // a blank number is not one of them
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

    /// <summary>The items the test of a query is true for, asked one at a time as they are taken.</summary>
    private static IEnumerable<object?> Passing(Interpreter it, object?[] a, Scope s, string fn)
    {
        var call = it.Prepare(Lambda(a[1]), s);
        foreach (var x in Loop(it, a, s))
            if (Test(call.Invoke(x), fn)) yield return x;
    }

    private static List<object?> Mapped(Interpreter it, object?[] a, Scope s)
    {
        var call = it.Prepare(Lambda(a[1]), s);
        return Loop(it, a, s).ConvertAll(call.Invoke);
    }

    private static object? Extreme(Interpreter it, object?[] a, Scope s, bool wantMax)
    {
        var items = Loop(it, a, s);
        var call = it.Prepare(Lambda(a[1]), s);
        object? best = null;
        long? bestKey = null;
        foreach (var x in items)
        {
            if (call.Invoke(x) is not { } value) continue;
            var key = Num(value, wantMax ? "maxBy" : "minBy");
            if (bestKey is not { } had || (wantMax ? key > had : key < had)) (best, bestKey) = (x, key);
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
            ? it.Unseen(id) ? throw new RuleException($"{fn}(): that piece is not shown to this viewer.") : key
            : throw new RuleException($"{fn}() needs a piece, not {Values.TypeName(component)}.");

    private static EnginePlayer Player(Interpreter it, object? v, string fn) =>
        v is string id && it.State.PlayerById.TryGetValue(id, out var p)
            ? p
            : throw new RuleException($"{fn}() needs a player, not {Values.TypeName(v)}.");

    /// <summary>
    /// The next (or previous) player in <c>order</c>, wrapping around. A player who is not in <c>order</c> (for example
    /// one just eliminated) is placed by seat, so <c>next</c> gives the first player in <c>order</c> seated after them.
    /// </summary>
    private static object? Neighbour(Interpreter it, object?[] a, Scope s, int step)
    {
        var fn = step > 0 ? "next" : "prev";
        var p = Player(it, a[0], fn);
        var order = it.State.Order;
        if (order.Count == 0) return null;
        // Where the player stands in the order; one no longer in it stands just ahead of the next seat that is.
        var index = order.IndexOf(p.Id);
        if (index < 0)
        {
            var seats = order.Select(id => it.State.PlayerById[id].Seat).ToList();
            var after = step > 0 ? seats.FindIndex(seat => seat > p.Seat) : seats.FindLastIndex(seat => seat < p.Seat);
            index = (after >= 0 ? after : step > 0 ? 0 : order.Count - 1) - step;
        }
        var call = a.Length > 1 && a[1] is not null ? it.Prepare(Lambda(a[1]), s) : null;
        for (var n = 1; n <= order.Count; n++)
        {
            var id = order[(((index + step * n) % order.Count) + order.Count) % order.Count];
            if (call is null || Test(call.Invoke(id), fn)) return id;
        }
        return null;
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
