namespace Meepliton.Engine;

/// <summary>The built-in expression functions: catalog entries and their implementations in one place.</summary>
internal static class Functions
{
    public static readonly IReadOnlyDictionary<string, FunctionSpec> ByName;

    /// <summary>Catalog order.</summary>
    public static readonly IReadOnlyList<FunctionSpec> All;

    private static ParamSpec E(string name) => new(name);
    private static ParamSpec L(string name) => new(name, true);

    static Functions()
    {
        const string boards = "Boards";
        const string lists = "Lists", queries = "Queries", zones = "Zones", players = "Players", math = "Math and text";
        List<FunctionSpec> all =
        [
            // ---- lists ----
            new("count", lists, "The number of items in a list, or cards in a zone.", [E("list")],
                (it, a, _) => (long)it.AsList(a[0]).Count),
            new("isEmpty", lists, "True when the list or zone has nothing in it.", [E("list")],
                (it, a, _) => it.AsList(a[0]).Count == 0),
            new("first", lists, "The first item (the bottom card of a zone), or nothing when empty.", [E("list")],
                (it, a, _) => it.AsList(a[0]).FirstOrDefault()),
            new("last", lists, "The last item (the top card of a zone), or nothing when empty.", [E("list")],
                (it, a, _) => it.AsList(a[0]).LastOrDefault()),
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
            new("reverse", lists, "The list in the opposite order.", [E("list")],
                (it, a, _) => Enumerable.Reverse(it.AsList(a[0])).ToList()),
            new("distinct", lists, "The list without repeated values, keeping the first of each.", [E("list")],
                (it, a, _) =>
                {
                    var l = it.AsList(a[0]);
                    it.Charge(l.Count);
                    var result = new List<object?>();
                    foreach (var x in l)
                        if (!result.Any(y => Values.Equal(x, y))) result.Add(x);
                    return result;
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

            // ---- queries ----
            new("filter", queries, "The items for which the test is true.", [E("list"), L("where")],
                (it, a, s) => Loop(it, a, s).Where(x => Test(it.CallLambda(Lambda(a[1]), s, x), "filter")).ToList()),
            new("map", queries, "A new list with the expression applied to each item.", [E("list"), L("value")],
                (it, a, s) => Loop(it, a, s).Select(x => it.CallLambda(Lambda(a[1]), s, x)).ToList()),
            new("any", queries, "True when the test is true for at least one item.", [E("list"), L("where")],
                (it, a, s) => Loop(it, a, s).Any(x => Test(it.CallLambda(Lambda(a[1]), s, x), "any"))),
            new("all", queries, "True when the test is true for every item.", [E("list"), L("where")],
                (it, a, s) => Loop(it, a, s).All(x => Test(it.CallLambda(Lambda(a[1]), s, x), "all"))),
            new("sum", queries, "The total of a number worked out for each item.", [E("list"), L("value")],
                (it, a, s) =>
                {
                    long total = 0;
                    foreach (var x in Loop(it, a, s))
                    {
                        try { total = checked(total + Num(it.CallLambda(Lambda(a[1]), s, x), "sum")); }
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
                    var keys = items.Select(x => Num(it.CallLambda(Lambda(a[1]), s, x), "sortBy")).ToList();
                    return Enumerable.Range(0, items.Count).OrderBy(i => keys[i]).Select(i => items[i]).ToList();
                }),

            // ---- zones ----
            new("top", zones, "The top card of a zone, or nothing when empty.", [E("zone")],
                (it, a, _) => it.AsList(a[0]).LastOrDefault()),
            new("bottom", zones, "The bottom card of a zone, or nothing when empty.", [E("zone")],
                (it, a, _) => it.AsList(a[0]).FirstOrDefault()),
            new("zoneOf", zones, "The id of the zone a component is in.", [E("component")],
                (it, a, _) => SplitKey(Location(it, a[0], "zoneOf")).Zone),
            new("owner", zones, "The player whose zone a component is in, or nothing for a shared zone.", [E("component")],
                (it, a, _) => SplitKey(Location(it, a[0], "owner")).Player),

            // ---- players ----
            new("next", players, "The next player in seat order, wrapping around.", [E("player")],
                (it, a, _) => Neighbour(it, a[0], +1)),
            new("prev", players, "The previous player in seat order, wrapping around.", [E("player")],
                (it, a, _) => Neighbour(it, a[0], -1)),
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

            // ---- boards ----
            new("space", boards, "The space at a row and column (counting from 0, top-left), or nothing when off the board.",
                [E("board"), E("row"), E("col")],
                (it, a, _) => SpaceAt(Board(it, a[0], "space"), Num(a[1], "space"), Num(a[2], "space"))),
            new("spaces", boards, "Every space of a board, row by row.", [E("board")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "spaces");
                    it.Charge(b.Rows * b.Cols);
                    var result = new List<object?>(b.Rows * b.Cols);
                    for (var r = 0; r < b.Rows; r++)
                        for (var c = 0; c < b.Cols; c++) result.Add(SpaceAt(b, r, c));
                    return result;
                }),
            new("rows", boards, "The number of rows of a board.", [E("board")], (it, a, _) => (long)Board(it, a[0], "rows").Rows),
            new("cols", boards, "The number of columns of a board.", [E("board")], (it, a, _) => (long)Board(it, a[0], "cols").Cols),
            new("row", boards, "The row of a space (0 is the top).", [E("space")], (it, a, _) => (long)Locate(it, a[0], "row").Row),
            new("col", boards, "The column of a space (0 is the left).", [E("space")], (it, a, _) => (long)Locate(it, a[0], "col").Col),
            new("step", boards, "The space that many rows and columns away, or nothing when that is off the board.",
                [E("space"), E("dRow"), E("dCol")],
                (it, a, _) =>
                {
                    var (b, r, c) = Locate(it, a[0], "step");
                    return SpaceAt(b, Add(r, Num(a[1], "step")), Add(c, Num(a[2], "step")));
                }),
            new("line", boards, "The spaces from the next one outward in a direction, up to the edge of the board.",
                [E("space"), E("dRow"), E("dCol")],
                (it, a, _) =>
                {
                    var (b, r, c) = Locate(it, a[0], "line");
                    long dr = Num(a[1], "line"), dc = Num(a[2], "line");
                    var result = new List<object?>();
                    if (dr == 0 && dc == 0) return result;
                    for (long y = r + dr, x = c + dc; y >= 0 && y < b.Rows && x >= 0 && x < b.Cols; y += dr, x += dc)
                        result.Add(SpaceAt(b, y, x));
                    it.Charge(result.Count);
                    return result;
                }),
            new("neighbors", boards, "The orthogonal neighbours in the order up, right, down, left (off-board ones are left out).",
                [E("space")], (it, a, _) => Around(it, a[0], "neighbors", diagonals: false)),
            new("around", boards, "All eight surrounding spaces, clockwise from up (off-board ones are left out).",
                [E("space")], (it, a, _) => Around(it, a[0], "around", diagonals: true)),
            new("spaceOf", boards, "The board space a component is on, or nothing.", [E("component")],
                (it, a, scope) =>
                {
                    var key = Location(it, a[0], "spaceOf");
                    return SpaceInfo.TryParse(it.Model, key, out _, out _, out _) ? new ZoneRef(key) : null;
                }),
            new("seatColor", boards, "A palette colour for a player's seat: red, blue, green, gold, dark, plain (repeating).",
                [E("player")], (it, a, _) => SeatColors[Player(it, a[0], "seatColor").Seat % SeatColors.Length]),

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

        All = all;
        ByName = all.ToDictionary(f => f.Name);
    }

    private static readonly string[] SeatColors = ["red", "blue", "green", "gold", "dark", "plain"];

    private static BoardDef Board(Interpreter it, object? v, string fn) =>
        v is BoardRef b ? it.Model.BoardById[b.Id] : throw new RuleException($"{fn}() needs a board, not {Values.TypeName(v)}.");

    private static (BoardDef Board, int Row, int Col) Locate(Interpreter it, object? v, string fn) =>
        v is ZoneRef z && SpaceInfo.TryParse(it.Model, z.Key, out var b, out var r, out var c)
            ? (b!, r, c)
            : throw new RuleException($"{fn}() needs a board space, not {Values.TypeName(v)}.");

    private static object? SpaceAt(BoardDef b, long row, long col) =>
        row >= 0 && row < b.Rows && col >= 0 && col < b.Cols ? new ZoneRef(SpaceInfo.Key(b.Id, (int)row, (int)col)) : null;

    private static long Add(long a, long b)
    {
        try { return checked(a + b); }
        catch (OverflowException) { throw new RuleException("Number overflow."); }
    }

    private static readonly (int Row, int Col)[] EightWays = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)];

    private static List<object?> Around(Interpreter it, object? v, string fn, bool diagonals)
    {
        var (b, r, c) = Locate(it, v, fn);
        var result = new List<object?>();
        foreach (var (dr, dc) in EightWays)
        {
            if (!diagonals && dr != 0 && dc != 0) continue;
            if (SpaceAt(b, r + dr, c + dc) is { } space) result.Add(space);
        }
        return result;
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

    private static object? Extreme(Interpreter it, object?[] a, Scope s, bool wantMax)
    {
        var items = Loop(it, a, s);
        object? best = null;
        long bestKey = 0;
        var first = true;
        foreach (var x in items)
        {
            var key = Num(it.CallLambda(Lambda(a[1]), s, x), wantMax ? "maxBy" : "minBy");
            if (first || (wantMax ? key > bestKey : key < bestKey))
            {
                best = x;
                bestKey = key;
                first = false;
            }
        }
        return best;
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

    private static object? Neighbour(Interpreter it, object? v, int step)
    {
        var p = Player(it, v, step > 0 ? "next" : "prev");
        var n = it.State.Players.Count;
        var index = it.State.Players.FindIndex(x => x.Id == p.Id);
        return it.State.Players[((index + step) % n + n) % n].Id;
    }

    private static List<object?> Others(Interpreter it, object? v, bool sameTeam)
    {
        var p = Player(it, v, sameTeam ? "teammates" : "opponents");
        var teams = it.Model.Meta.SeatParityTeams;
        return it.State.Players
            .Where(x => x.Id != p.Id && (!teams ? !sameTeam : (x.Seat % 2 == p.Seat % 2) == sameTeam))
            .Select(x => (object?)x.Id)
            .ToList();
    }
}
