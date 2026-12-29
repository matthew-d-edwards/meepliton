namespace Meepliton.Engine;

/// <summary>
/// Functions on boards: spaces, links, directions and the path calculations built on them. Nothing here knows what a grid
/// is: a direction is the kind of a link, and a board says in which order its directions turn (format reference, 35.2).
/// </summary>
internal static partial class Functions
{
    public const int MaxRay = 400;

    private static List<FunctionSpec> BoardFunctions()
    {
        const string boards = "Boards";
        return
        [
            new("spaces", boards, "Every space on a board, in the order they were defined.", [E("board")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "spaces");
                    return b.Spaces.Select(s => (object?)Ref(b, s)).ToList();
                }),
            new("links", boards, "Every link on a board, optionally only those of one kind, like links(board, \"side\").", [E("board"), O("kind")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "links");
                    it.Charge(b.Links.Count / 32);
                    return b.Links.Where(l => OfKind(l, a)).Select(l => (object?)Ref(b, l)).ToList();
                }),
            new("space", boards, "A space by id, or nothing. With three arguments, space(board, row, col) finds a space by its row and col properties.",
                [E("board"), E("id"), O("col")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "space");
                    var found = a.Length == 3 ? b.Cell(Num(a[1], "space"), Num(a[2], "space")) : a[1] is string id ? b.SpaceById.GetValueOrDefault(id) : null;
                    return found is null ? null : Ref(b, found);
                }),
            new("link", boards, "A link by id, or nothing.", [E("board"), E("id")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "link");
                    return a[1] is string id && b.LinkById.TryGetValue(id, out var l) ? Ref(b, l) : null;
                }),
            new("linked", boards, "The spaces one link away, optionally only along links of one kind.", [E("space"), O("kind")],
                (it, a, _) => Linked(it, a[0], a.Length > 1 ? a[1] : null, "linked")),
            new("go", boards, "The space reached along a link of the given kind, or nothing.", [E("space"), E("kind")],
                (it, a, _) => SpaceArg(it, a[0], "go") is var (b, s) && StepOfKind(b, s, a[1]) is { } next ? Ref(b, next) : null),
            new("ray", boards, "The spaces reached by repeating go(kind) until it runs out or comes back to a space already passed (at most 400). With a step of your own, like ray(s, x => space(x.board, x.row + 2, x.col + 1)), the spaces reached by repeating that step until it gives nothing or a space it gave before.",
                [E("space"), new ParamSpec("kind", IsLambda: true, OrValue: true)],
                (it, a, s) =>
                {
                    var (b, start) = SpaceArg(it, a[0], "ray");
                    var own = a[1] as LambdaExpr;
                    var seen = own is not null ? [] : a[1] is string kind && b.IsCircular(kind) ? new HashSet<string> { start.Id } : null;
                    var result = new List<object?>();
                    object? current = Ref(b, start);
                    while (result.Count < MaxRay)
                    {
                        it.Charge(1);
                        var next = own is not null ? it.CallLambda(own, s, current) : StepOfKind(b, SpaceArg(it, current, "ray").Space, a[1]) is { } to ? Ref(b, to) : null;
                        if (next is null || (seen is not null && !seen.Add(SpaceArg(it, next, "ray").Space.Id))) break;
                        result.Add(next);
                        current = next;
                    }
                    return result;
                }),
            new("directions", boards, "The directions of a board in the order they turn, clockwise: n, e, s, w on a grid (eight with diagonals), ne, e, se, sw, w, nw on a hex board, next and prev on a track, or the board's own 'directions'. A direction is the kind of the links that lead that way.",
                [E("board")],
                (it, a, _) => Board(it, a[0], "directions").Directions.Select(d => (object?)d).ToList()),
            new("turn", boards, "The direction that many steps on round the board's directions, like turn(grid, piece.facing, 1) for a turn to the right and -1 to the left.",
                [E("board"), E("direction"), E("steps")],
                (it, a, _) =>
                {
                    var ring = Board(it, a[0], "turn").Directions;
                    var at = Array.IndexOf(ring, a[1] as string);
                    if (at < 0) throw new RuleException($"turn(): {Values.Str(a[1])} is not one of the board's directions ({string.Join(", ", ring)}).");
                    return ring[(int)(((at + Num(a[2], "turn")) % ring.Length + ring.Length) % ring.Length)];
                }),
            new("linksAt", boards, "The links touching a space, whichever way they point, optionally only those of one kind, like linksAt(corner, \"side\").", [E("space"), O("kind")],
                (it, a, _) =>
                {
                    var (b, s) = SpaceArg(it, a[0], "linksAt");
                    return b.Incident(s.Id).Where(l => OfKind(l, a)).Select(l => (object?)Ref(b, l)).ToList();
                }),
            new("beside", boards, "The spaces linked to both ends of a link, optionally only along links of one kind. For a side of a board with corners, beside(side, \"corner\") is the one or two cells it runs along.",
                [E("link"), O("kind")],
                (it, a, _) => Beside(it, a[0], a.Length > 1 ? a[1] : null)),
            new("linksWithin", boards, "The links whose two ends are both among the given spaces, optionally only those of one kind. With a cell's corners, linksWithin(linked(cell, \"corner\"), \"side\") is the cell's sides.",
                [E("spaces"), O("kind")],
                (it, a, _) => LinksWithin(it, a[0], a.Length > 1 ? a[1] : null)),
            new("ends", boards, "The two spaces a link joins: where it starts, then where it ends.", [E("link")],
                (it, a, _) =>
                {
                    var (b, l) = LinkArg(it, a[0], "ends");
                    return new List<object?> { Ref(b, b.SpaceById[l.From]), Ref(b, b.SpaceById[l.To]) };
                }),
            new("linksBetween", boards, "The links joining two spaces (in either direction).", [E("a"), E("b")],
                (it, a, _) =>
                {
                    var (b, from) = SpaceArg(it, a[0], "linksBetween");
                    var (_, to) = SpaceArg(it, a[1], "linksBetween");
                    return b.Incident(from.Id)
                        .Where(l => (l.From == from.Id && l.To == to.Id) || (l.From == to.Id && l.To == from.Id))
                        .Select(l => (object?)Ref(b, l)).ToList();
                }),
            new("distance", boards, "The fewest links between two spaces, or nothing when they are not connected. With a cost, like distance(a, b, l => l.toll), the cheapest total: costs may not be negative, and a link whose cost is nothing cannot be used.",
                [E("from"), E("to"), new ParamSpec("cost", IsLambda: true, Optional: true)],
                (it, a, s) => Cheapest(it, a, s, "distance") is { } way ? way.Cost[way.Order[^1]] : null),
            new("route", boards, "The links of the cheapest route between two spaces, in the order they are walked, or nothing when there is none. Costs work as in distance(), like route(a, b, l => l.owner == me ? 1 : null); without one every link costs 1. From a space to itself the route is empty.",
                [E("from"), E("to"), new ParamSpec("cost", IsLambda: true, Optional: true)],
                (it, a, s) =>
                {
                    if (Cheapest(it, a, s, "route") is not { } way) return null;
                    var (b, _) = SpaceArg(it, a[0], "route");
                    var links = new List<object?>();
                    for (var at = way.Order[^1]; way.By.TryGetValue(at, out var by); at = by.From) links.Add(Ref(b, by.Link));
                    links.Reverse();
                    return links;
                }),
            new("reachable", boards, "The spaces that can be reached from a start space (included), nearest first. The first test says which links may be used, like reachable(s, l => l.built); the second which spaces may be entered, like reachable(s, null, x => isEmpty(x)), and gives nothing at all when the start fails it.",
                [E("start"), new ParamSpec("via", IsLambda: true, Optional: true), new ParamSpec("where", IsLambda: true, Optional: true)],
                (it, a, s) =>
                {
                    var (b, start) = SpaceArg(it, a[0], "reachable");
                    var via = a.Length > 1 ? a[1] : null;
                    var found = Search.Nearest([start.Id], b.Out, () => it.Charge(1),
                        via is null ? null : Memo<LinkDef>(l => Test(it.CallLambda(Lambda(via), s, Ref(b, l)), "reachable") ? 0 : null),
                        enter: a.Length > 2 && a[2] is { } where ? Inside(it, b, where, s, "reachable") : null);
                    return found.Order.Select(id => (object?)Ref(b, b.SpaceById[id])).ToList();
                }),
            new("groups", boards, "Splits the given spaces into connected groups: only spaces that pass the test count, and two are in one group when a chain of links through passing spaces joins them. The second test says which links join, like groups(s, x => isEmpty(x), l => l.kind == \"n\" || l.kind == \"e\"); without it every link does. Each group lists its spaces in the order given; the groups are ordered by their first space.",
                [E("spaces"), L("where"), new ParamSpec("via", IsLambda: true, Optional: true)],
                (it, a, s) => Groups(it, a, s)),
            new("trail", boards, "The spaces a list of links passes when walked one after the other from a start space: the start first, then the far end of each link. Nothing when a link does not go on from where the one before it ended.",
                [E("start"), E("links")],
                (it, a, _) => Trail(it, a[0], a[1])),
            new("longestTrail", boards, "The greatest total weight of a continuous route through the given links that uses none twice. With a third argument, like longestTrail(links, l => 1, s => isEmpty(s)), a space that fails the test can start or end the route but cannot be passed through. On a network with very many loops the search stops at a fixed number of steps and gives the best route it found.",
                [E("links"), L("weight"), new ParamSpec("through", IsLambda: true, Optional: true)],
                (it, a, s) => LongestTrail(it, a, s)),
            new("spaceOf", boards, "The space or link a piece is on, or nothing when it is in an ordinary zone.", [E("piece")],
                (it, a, _) => a[0] is null ? null : it.State.PlaceOf(it.Model, Location(it, a[0], "spaceOf")) switch
                {
                    { Space: { } space } place => Ref(place.Board, space),
                    { } place => Ref(place.Board, place.Link!),
                    null => null,
                }),
            new("spaceBefore", boards, "The space or link a piece was on before what is happening now moved it off; if it has not moved, the one it is on. For putting something where a piece was taken from.", [E("piece")],
                (it, a, _) =>
                {
                    if (a[0] is null) return null;
                    var piece = Location(it, a[0], "spaceBefore");
                    var key = a[0] is string id && it.State.LeftFrom.TryGetValue(id, out var left) ? left : piece;
                    return it.State.PlaceOf(it.Model, key) switch { { Space: { } space } place => Ref(place.Board, space), { Link: { } link } place => Ref(place.Board, link), _ => null };
                }),
            new("rows", boards, "How many rows the board's spaces cover, from the smallest row property to the largest.", [E("board")],
                (it, a, _) => Board(it, a[0], "rows").Extent(rows: true)),
            new("cols", boards, "How many columns the board's spaces cover, from the smallest col property to the largest.", [E("board")],
                (it, a, _) => Board(it, a[0], "cols").Extent(rows: false)),
        ];
    }

    // ---- values ----

    private static ZoneRef Ref(BoardDef b, SpaceDef s) => b.RefOf(s);
    private static LinkRef Ref(BoardDef b, LinkDef l) => new(b.Key, l.Id);

    private static BoardDef Board(Interpreter it, object? v, string fn) =>
        v is BoardRef b && it.State.BoardAt(it.Model, b.Key) is { } board ? board : throw new RuleException($"{fn}() needs a board, not {Values.TypeName(v)}.");

    private static (BoardDef Board, SpaceDef Space) SpaceArg(Interpreter it, object? v, string fn) =>
        v is ZoneRef z && it.State.PlaceOf(it.Model, z.Key) is { Space: { } s } p
            ? (p.Board, s)
            : throw new RuleException($"{fn}() needs a board space, not {Values.TypeName(v)}.");

    private static (BoardDef Board, LinkDef Link) LinkArg(Interpreter it, object? v, string fn) =>
        v is LinkRef l && it.State.BoardAt(it.Model, l.Board) is { } b && b.LinkById.TryGetValue(l.Id, out var link)
            ? (b, link)
            : throw new RuleException($"{fn}() needs a link, not {Values.TypeName(v)}.");

    /// <summary>True when a link is of the kind given as the optional second argument (or none was given).</summary>
    private static bool OfKind(LinkDef link, object?[] a) => a.Length < 2 || a[1] is null || Values.Equal(link.Kind, a[1]);

    // ---- links ----

    private static SpaceDef? StepOfKind(BoardDef b, SpaceDef from, object? kind) => kind is string name ? b.Next(from.Id, name) : null;

    private static List<object?> Linked(Interpreter it, object? space, object? kind, string fn)
    {
        var (b, s) = SpaceArg(it, space, fn);
        return b.Out(s.Id).Where(step => kind is null || Values.Equal(step.Link.Kind, kind)).Select(step => step.To).Distinct()
            .Select(to => (object?)Ref(b, b.SpaceById[to])).ToList();
    }

    /// <summary>Spaces one link away from both ends of a link (not the ends themselves), in the order the first end lists them.</summary>
    private static List<object?> Beside(Interpreter it, object? link, object? kind)
    {
        var (b, l) = LinkArg(it, link, "beside");
        IEnumerable<string> Near(string end) => b.Out(end).Where(step =>
        {
            it.Charge(1);
            return kind is null || Values.Equal(step.Link.Kind, kind);
        }).Select(step => step.To);
        var far = Near(l.To).ToHashSet();
        return Near(l.From).Where(to => to != l.From && to != l.To && far.Contains(to)).Distinct().Select(to => (object?)Ref(b, b.SpaceById[to])).ToList();
    }

    /// <summary>Links with both ends among the given spaces of one board, in board order.</summary>
    private static List<object?> LinksWithin(Interpreter it, object? spaces, object? kind)
    {
        var inside = new HashSet<string>();
        var board = OneBoard(it.AsList(spaces), item => SpaceArg(it, item, "linksWithin"), (_, s) => inside.Add(s.Id), "linksWithin", "spaces");
        var found = new HashSet<string>();
        if (board is null) return [];
        foreach (var id in inside)
            foreach (var l in board.Incident(id))
            {
                it.Charge(1);
                if (inside.Contains(l.From) && inside.Contains(l.To) && (kind is null || Values.Equal(l.Kind, kind))) found.Add(l.Id);
            }
        return board.Links.Where(l => found.Contains(l.Id)).Select(l => (object?)Ref(board, l)).ToList();
    }

    /// <summary>Goes through things that must all be on one board (spaces or links), and gives that board; null when there are none.</summary>
    private static BoardDef? OneBoard<T>(IEnumerable<object?> items, Func<object?, (BoardDef Board, T Thing)> read, Action<object?, T> each, string fn, string what)
    {
        BoardDef? board = null;
        foreach (var item in items)
        {
            var (b, thing) = read(item);
            if (board is not null && board != b) throw new RuleException($"{fn}() needs {what} from a single board.");
            board = b;
            each(item, thing);
        }
        return board;
    }

    // ---- path and group questions: every one is a use of Search (every step is charged to the budget) ----

    /// <summary>Asks a question of each thing once, however often the search comes back to it.</summary>
    private static Func<T, long?> Memo<T>(Func<T, long?> ask) where T : notnull
    {
        var asked = new Dictionary<T, long?>();
        return x => asked.TryGetValue(x, out var answer) ? answer : asked[x] = ask(x);
    }

    private static Func<string, bool> Inside(Interpreter it, BoardDef b, object test, Scope scope, string fn)
    {
        var asked = Memo<string>(id => Test(it.CallLambda(Lambda(test), scope, Ref(b, b.SpaceById[id])), fn) ? 1 : null);
        return id => asked(id) is not null;
    }

    /// <summary>The search from one space until another is settled; null when it cannot be reached.</summary>
    private static Reach? Cheapest(Interpreter it, object?[] a, Scope scope, string fn)
    {
        var (b, start) = SpaceArg(it, a[0], fn);
        var (_, goal) = SpaceArg(it, a[1], fn);
        var cost = a.Length > 2 ? a[2] : null;
        var way = Search.Nearest([start.Id], b.Out, () => it.Charge(1), cost is null ? null : Memo<LinkDef>(link =>
        {
            var value = it.CallLambda(Lambda(cost), scope, Ref(b, link));
            if (value is null) return null;
            return Num(value, fn) is var c && c < 0 ? throw new RuleException($"{fn}(): costs must not be negative.") : c;
        }), weighted: cost is not null, goal: goal.Id);
        return way.Order[^1] == goal.Id ? way : null;
    }

    private static List<object?> Groups(Interpreter it, object?[] a, Scope scope)
    {
        var passing = new List<object?>();
        var index = new Dictionary<string, int>();
        var board = OneBoard(Loop(it, a, scope), item => SpaceArg(it, item, "groups"), (item, space) =>
        {
            if (Test(it.CallLambda(Lambda(a[1]), scope, item), "groups") && index.TryAdd(space.Id, passing.Count)) passing.Add(item);
        }, "groups", "spaces");

        var via = a.Length > 2 && a[2] is { } test
            ? Memo<LinkDef>(l => Test(it.CallLambda(Lambda(test), scope, Ref(board!, l)), "groups") ? 0 : null) : null;
        // One search from each space not yet in a group, along links whichever way they point, so one-way links still join.
        var result = new List<object?>();
        var grouped = new HashSet<string>();
        foreach (var id in index.Keys)
        {
            if (grouped.Contains(id)) continue;
            var group = Search.Nearest([id], s => board!.Incident(s).Select(l => new Step(l, l.From == s ? l.To : l.From)), () => it.Charge(1), via, enter: index.ContainsKey);
            grouped.UnionWith(group.Order);
            result.Add(group.Order.Select(s => index[s]).Order().Select(i => passing[i]).ToList());
        }
        return result;
    }

    /// <summary>The spaces a list of links passes when walked in order from a start, or nothing when they do not chain.</summary>
    private static object? Trail(Interpreter it, object? start, object? links)
    {
        var (b, here) = SpaceArg(it, start, "trail");
        var list = it.AsList(links);
        it.Charge(list.Count);
        var passed = new List<object?> { Ref(b, here) };
        var at = here.Id;
        foreach (var item in list)
        {
            var (board, link) = LinkArg(it, item, "trail");
            if (board != b) return null;
            if (link.From == at) at = link.To;
            else if (!link.OneWay && link.To == at) at = link.From;
            else return null;
            passed.Add(Ref(b, b.SpaceById[at]));
        }
        return passed;
    }

    /// <summary>
    /// The heaviest trail through the given links: a walk that uses no link twice (format reference, 28). With a third argument, a
    /// space that fails the test can start or end a trail but cannot be passed through. Every trail is tried in a fixed order
    /// (starting spaces in the order the links first name them, links in the order given) up to
    /// <see cref="EngineLimits.MaxSearchSteps"/>: at the bound the search stops and gives the best it has found, which is always the
    /// weight of a real trail. The bound is a count of steps, so the answer is the same on every machine.
    /// </summary>
    private static object? LongestTrail(Interpreter it, object?[] a, Scope scope)
    {
        var weights = new Dictionary<LinkDef, long>(ReferenceEqualityComparer.Instance);
        var at = new Dictionary<string, List<Step>>();
        var board = OneBoard(it.AsList(a[0]), item => LinkArg(it, item, "longestTrail"), (_, l) =>
        {
            if (!weights.TryAdd(l, 0)) return; // a link named twice is still one link
            foreach (var (from, to) in new[] { (l.From, l.To), (l.To, l.From) }.Distinct())
            {
                if (!at.TryGetValue(from, out var here)) at[from] = here = [];
                if (from == l.From || !l.OneWay) here.Add(new Step(l, to));
            }
        }, "longestTrail", "links");
        if (board is null) return 0L;
        foreach (var l in weights.Keys.ToList()) weights[l] = Num(it.CallLambda(Lambda(a[1]), scope, Ref(board, l)), "longestTrail");

        // Which spaces a trail may pass through; asked once for each space, in the order the links first name them.
        var open = a.Length > 2 && a[2] is { } through
            ? at.Keys.ToDictionary(v => v, v => Test(it.CallLambda(Lambda(through), scope, Ref(board, board.SpaceById[v])), "longestTrail"))
            : null;
        var bound = new SearchBound(it.Limits.MaxSearchSteps, () => it.Charge(1));
        var taken = new List<Step>();
        long best = 0;
        try
        {
            foreach (var start in at.Keys) // a trail may start anywhere, also at a space it could not pass through
                foreach (var _ in Search.Trails(start, v => open is null || taken.Count == 0 || open[v] ? at[v] : [], taken, bound))
                    best = Math.Max(best, taken.Aggregate(0L, (sum, step) => checked(sum + weights[step.Link])));
        }
        catch (OverflowException)
        {
            throw new RuleException("Number overflow.");
        }
        if (bound.Cut) it.State.SearchCuts++;
        return best;
    }
}
