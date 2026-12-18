namespace Meepliton.Engine;

/// <summary>
/// Functions on boards: spaces, links and the path calculations built on them. Nothing here knows what a grid
/// is except the row/col shorthands, which read the <c>row</c> and <c>col</c> properties of spaces.
/// </summary>
internal static partial class Functions
{
    public const int MaxRay = 400;

    private static readonly (long DRow, long DCol)[] AroundOffsets =
        [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)];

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
                    return b.Links.Where(l => a.Length < 2 || a[1] is null || Values.Equal(l.Kind, a[1])).Select(l => (object?)Ref(b, l)).ToList();
                }),
            new("cells", boards, "The spaces of a board that have row and col properties: the cells of a grid or hex board, without its corners.", [E("board")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "cells");
                    it.Charge(b.Spaces.Count / 32);
                    return b.Spaces.Where(s => s.Props.GetValueOrDefault("row") is long && s.Props.GetValueOrDefault("col") is long).Select(s => (object?)Ref(b, s)).ToList();
                }),
            new("corners", boards, "The spaces of a board whose corner property is true: the corners a grid or hex board was generated with, or spaces marked that way by hand.", [E("board")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "corners");
                    it.Charge(b.Spaces.Count / 32);
                    return b.Spaces.Where(s => s.Props.GetValueOrDefault(BoardGenerators.CornerProp) is true).Select(s => (object?)Ref(b, s)).ToList();
                }),
            new("space", boards, "A space by id, or nothing. With three arguments, space(board, row, col) finds a space by its row and col properties.",
                [E("board"), E("id"), O("col")],
                (it, a, _) => a.Length == 3 ? CellAt(it, a[0], a[1], a[2], "space") : SpaceById(it, a[0], a[1], "space")),
            new("cell", boards, "The space whose row and col properties are these, or nothing.", [E("board"), E("row"), E("col")],
                (it, a, _) => CellAt(it, a[0], a[1], a[2], "cell")),
            new("link", boards, "A link by id, or nothing.", [E("board"), E("id")],
                (it, a, _) =>
                {
                    var b = Board(it, a[0], "link");
                    return a[1] is string id && b.LinkById.TryGetValue(id, out var l) ? Ref(b, l) : null;
                }),
            new("linked", boards, "The spaces one link away, optionally only along links of one kind.", [E("space"), O("kind")],
                (it, a, _) => Linked(it, a[0], a.Length > 1 ? a[1] : null, "linked")),
            new("neighbors", boards, "The spaces one link away (the same as linked).", [E("space")],
                (it, a, _) => Linked(it, a[0], null, "neighbors")),
            new("go", boards, "The space reached along a link of the given kind, or nothing.", [E("space"), E("kind")],
                (it, a, _) => Go(it, a[0], a[1], "go") is { } r ? Ref(r.Board, r.Space) : null),
            new("ray", boards, "The spaces reached by repeating go(kind) until it runs out or comes back to a space already passed (at most 400).",
                [E("space"), E("kind")],
                (it, a, _) =>
                {
                    var (b, start) = SpaceArg(it, a[0], "ray");
                    var seen = a[1] is string kind && b.IsCircular(kind) ? new HashSet<string> { start.Id } : null;
                    var result = new List<object?>();
                    var current = start;
                    while (result.Count < MaxRay)
                    {
                        it.Charge(1);
                        var next = StepOfKind(b, current, a[1]);
                        if (next is null || (seen is not null && !seen.Add(next.Id))) break;
                        result.Add(Ref(b, next));
                        current = next;
                    }
                    return result;
                }),
            new("linksAt", boards, "The links touching a space, whichever way they point, optionally only those of one kind, like linksAt(corner, \"side\").", [E("space"), O("kind")],
                (it, a, _) =>
                {
                    var (b, s) = SpaceArg(it, a[0], "linksAt");
                    return b.Incident(s.Id).Where(l => a.Length < 2 || a[1] is null || Values.Equal(l.Kind, a[1])).Select(l => (object?)Ref(b, l)).ToList();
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
            new("distance", boards, "The fewest links between two spaces, or nothing when they are not connected.", [E("from"), E("to")],
                (it, a, _) => Distance(it, a[0], a[1])),
            new("reachable", boards, "The spaces reachable from a start space (included) using only links that pass the test.",
                [E("start"), L("where")],
                (it, a, s) => Reachable(it, a, s)),
            new("spread", boards, "The start space and the linked spaces around it that pass the test, growing outward; empty when the start fails.",
                [E("start"), L("where")],
                (it, a, s) => Spread(it, a, s)),
            new("groups", boards, "Splits the given spaces into connected groups: only spaces that pass the test count, and two are in one group when a chain of links through passing spaces joins them. Each group lists its spaces in the order given; the groups are ordered by their first space.",
                [E("spaces"), L("where")],
                (it, a, s) => Groups(it, a, s)),
            new("pathCost", boards, "The cheapest total cost of a route between two spaces, or nothing when there is none. Costs may not be negative; a link whose cost is nothing cannot be used.",
                [E("from"), E("to"), L("cost")],
                (it, a, s) => Cheapest(it, a, s, "pathCost").Cost),
            new("route", boards, "The links of the cheapest route between two spaces, in the order they are walked, or nothing when there is none. Costs may not be negative; a link whose cost is nothing cannot be used, like route(a, b, l => l.owner == me ? 1 : null). From a space to itself the route is empty.",
                [E("from"), E("to"), L("cost")],
                (it, a, s) => Cheapest(it, a, s, "route").Links),
            new("trail", boards, "The spaces a list of links passes when walked one after the other from a start space: the start first, then the far end of each link. Nothing when a link does not go on from where the one before it ended.",
                [E("start"), E("links")],
                (it, a, _) => Trail(it, a[0], a[1])),
            new("longestTrail", boards, "The greatest total weight of a continuous route through the given links that uses none twice. With a third argument, like longestTrail(links, l => 1, s => isEmpty(s)), a space that fails the test can start or end the route but cannot be passed through. On a network with very many loops the search stops at a fixed number of steps and gives the best route it found.",
                [E("links"), L("weight"), new ParamSpec("through", IsLambda: true, Optional: true)],
                (it, a, s) => LongestTrail(it, a, s)),
            new("spaceOf", boards, "The space or link a piece is on, or nothing when it is in an ordinary zone.", [E("piece")],
                (it, a, _) =>
                {
                    var key = a[0] is string id && it.State.Location.TryGetValue(id, out var k)
                        ? k
                        : throw new RuleException($"spaceOf() needs a piece, not {Values.TypeName(a[0])}.");
                    return it.State.PlaceOf(it.Model, key) is { } place ? PlaceValue(place) : null;
                }),
            new("row", boards, "The row property of a space.", [E("space")], (it, a, _) => Coordinate(it, a[0], "row")),
            new("col", boards, "The col property of a space.", [E("space")], (it, a, _) => Coordinate(it, a[0], "col")),
            new("rows", boards, "One more than the largest row property of the board's spaces.", [E("board")],
                (it, a, _) => Board(it, a[0], "rows").Extent(rows: true)),
            new("cols", boards, "One more than the largest col property of the board's spaces.", [E("board")],
                (it, a, _) => Board(it, a[0], "cols").Extent(rows: false)),
            new("step", boards, "The space that many rows and columns away (by row and col properties), or nothing.",
                [E("space"), E("dRow"), E("dCol")],
                (it, a, _) => Offset(it, a[0], Num(a[1], "step"), Num(a[2], "step"), "step")),
            new("line", boards, "The spaces from the next one outward in a row/column direction, up to the edge.",
                [E("space"), E("dRow"), E("dCol")],
                (it, a, _) =>
                {
                    long dr = Num(a[1], "line"), dc = Num(a[2], "line");
                    var result = new List<object?>();
                    var current = a[0];
                    while (result.Count < MaxRay && Offset(it, current, dr, dc, "line") is { } next)
                    {
                        it.Charge(1);
                        result.Add(next);
                        current = next;
                        if (dr == 0 && dc == 0) break;
                    }
                    return result;
                }),
            new("around", boards, "The up to eight spaces one row/column away, clockwise from up.", [E("space")],
                (it, a, _) => AroundOffsets.Select(o => Offset(it, a[0], o.DRow, o.DCol, "around")).Where(x => x is not null).ToList()),
        ];
    }

    // ---- values ----

    private static ZoneRef Ref(BoardDef b, SpaceDef s) => b.RefOf(s);
    private static LinkRef Ref(BoardDef b, LinkDef l) => new(b.Id, l.Id);

    private static object PlaceValue(Place p) => p.Space is { } s ? Ref(p.Board, s) : Ref(p.Board, p.Link!);

    private static BoardDef Board(Interpreter it, object? v, string fn) =>
        v is BoardRef b ? it.State.Board(it.Model.BoardById[b.Id]) : throw new RuleException($"{fn}() needs a board, not {Values.TypeName(v)}.");

    private static (BoardDef Board, SpaceDef Space) SpaceArg(Interpreter it, object? v, string fn) =>
        v is ZoneRef z && it.State.PlaceOf(it.Model, z.Key) is { Space: { } s } p
            ? (p.Board, s)
            : throw new RuleException($"{fn}() needs a board space, not {Values.TypeName(v)}.");

    private static (BoardDef Board, LinkDef Link) LinkArg(Interpreter it, object? v, string fn) =>
        v is LinkRef l && it.Model.BoardById.TryGetValue(l.Board, out var declared) && it.State.Board(declared) is var b && b.LinkById.TryGetValue(l.Id, out var link)
            ? (b, link)
            : throw new RuleException($"{fn}() needs a link, not {Values.TypeName(v)}.");

    private static object? SpaceById(Interpreter it, object? board, object? id, string fn)
    {
        var b = Board(it, board, fn);
        return id is string s && b.SpaceById.TryGetValue(s, out var space) ? Ref(b, space) : null;
    }

    private static object? CellAt(Interpreter it, object? board, object? row, object? col, string fn)
    {
        var b = Board(it, board, fn);
        return b.Cell(Num(row, fn), Num(col, fn)) is { } s ? Ref(b, s) : null;
    }

    // ---- row and column shorthands ----

    private static long Coordinate(Interpreter it, object? space, string prop)
    {
        var (_, s) = SpaceArg(it, space, prop);
        return s.Props.GetValueOrDefault(prop) as long? ?? throw new RuleException($"{prop}() needs a space with a numeric '{prop}' property.");
    }

    private static object? Offset(Interpreter it, object? space, long dRow, long dCol, string fn)
    {
        var (b, s) = SpaceArg(it, space, fn);
        if (s.Props.GetValueOrDefault("row") is not long row || s.Props.GetValueOrDefault("col") is not long col)
            throw new RuleException($"{fn}() needs a space with numeric 'row' and 'col' properties.");
        return b.Cell(row + dRow, col + dCol) is { } target ? Ref(b, target) : null;
    }

    // ---- links ----

    private static SpaceDef? StepOfKind(BoardDef b, SpaceDef from, object? kind) => kind is string name ? b.Next(from.Id, name) : null;

    private static (BoardDef Board, SpaceDef Space)? Go(Interpreter it, object? space, object? kind, string fn)
    {
        var (b, s) = SpaceArg(it, space, fn);
        return StepOfKind(b, s, kind) is { } next ? (b, next) : null;
    }

    private static List<object?> Linked(Interpreter it, object? space, object? kind, string fn)
    {
        var (b, s) = SpaceArg(it, space, fn);
        var seen = new HashSet<string>();
        var result = new List<object?>();
        foreach (var step in b.Out(s.Id))
        {
            if (kind is not null && !Values.Equal(step.Link.Kind, kind)) continue;
            if (seen.Add(step.To)) result.Add(Ref(b, b.SpaceById[step.To]));
        }
        return result;
    }

    /// <summary>Spaces one link away from both ends of a link (not the ends themselves), in the order the first end lists them.</summary>
    private static List<object?> Beside(Interpreter it, object? link, object? kind)
    {
        var (b, l) = LinkArg(it, link, "beside");
        var far = new HashSet<string>();
        foreach (var step in b.Out(l.To))
        {
            it.Charge(1);
            if (kind is null || Values.Equal(step.Link.Kind, kind)) far.Add(step.To);
        }
        var seen = new HashSet<string> { l.From, l.To };
        var result = new List<object?>();
        foreach (var step in b.Out(l.From))
        {
            it.Charge(1);
            if (kind is not null && !Values.Equal(step.Link.Kind, kind)) continue;
            if (far.Contains(step.To) && seen.Add(step.To)) result.Add(Ref(b, b.SpaceById[step.To]));
        }
        return result;
    }

    /// <summary>Links with both ends among the given spaces of one board, in board order.</summary>
    private static List<object?> LinksWithin(Interpreter it, object? spaces, object? kind)
    {
        var inside = new HashSet<string>();
        BoardDef? board = null;
        foreach (var item in it.AsList(spaces))
        {
            var (b, s) = SpaceArg(it, item, "linksWithin");
            if (board is not null && board != b) throw new RuleException("linksWithin() needs spaces from a single board.");
            board = b;
            inside.Add(s.Id);
        }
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

    // ---- path calculations (every step is charged to the budget) ----

    private static object? Distance(Interpreter it, object? from, object? to)
    {
        var (b, start) = SpaceArg(it, from, "distance");
        var (_, goal) = SpaceArg(it, to, "distance");
        var dist = new Dictionary<string, long> { [start.Id] = 0 };
        var queue = new Queue<string>([start.Id]);
        while (queue.Count > 0)
        {
            var current = queue.Dequeue();
            if (current == goal.Id) return dist[current];
            foreach (var step in b.Out(current))
            {
                it.Charge(1);
                if (dist.TryAdd(step.To, dist[current] + 1)) queue.Enqueue(step.To);
            }
        }
        return null;
    }

    private static List<object?> Reachable(Interpreter it, object?[] a, Scope scope)
    {
        var (b, start) = SpaceArg(it, a[0], "reachable");
        var allowed = new Dictionary<string, bool>();
        var seen = new HashSet<string> { start.Id };
        var order = new List<string> { start.Id };
        for (var i = 0; i < order.Count; i++)
            foreach (var step in b.Out(order[i]))
            {
                it.Charge(1);
                if (seen.Contains(step.To)) continue;
                if (!allowed.TryGetValue(step.Link.Id, out var ok))
                    allowed[step.Link.Id] = ok = Test(it.CallLambda(Lambda(a[1]), scope, Ref(b, step.Link)), "reachable");
                if (ok && seen.Add(step.To)) order.Add(step.To);
            }
        return order.Select(id => (object?)Ref(b, b.SpaceById[id])).ToList();
    }

    private static List<object?> Spread(Interpreter it, object?[] a, Scope scope)
    {
        var (b, start) = SpaceArg(it, a[0], "spread");
        var passes = new Dictionary<string, bool>();
        bool Passes(string id)
        {
            if (!passes.TryGetValue(id, out var ok))
                passes[id] = ok = Test(it.CallLambda(Lambda(a[1]), scope, Ref(b, b.SpaceById[id])), "spread");
            return ok;
        }
        if (!Passes(start.Id)) return [];
        var seen = new HashSet<string> { start.Id };
        var order = new List<string> { start.Id };
        for (var i = 0; i < order.Count; i++)
            foreach (var step in b.Out(order[i]))
            {
                it.Charge(1);
                if (!seen.Contains(step.To) && Passes(step.To) && seen.Add(step.To)) order.Add(step.To);
            }
        return order.Select(id => (object?)Ref(b, b.SpaceById[id])).ToList();
    }

    private static List<object?> Groups(Interpreter it, object?[] a, Scope scope)
    {
        var items = Loop(it, a, scope);
        var passing = new List<(BoardDef Board, SpaceDef Space, object? Item)>();
        var index = new Dictionary<string, int>();
        BoardDef? board = null;
        foreach (var item in items)
        {
            var (b, space) = SpaceArg(it, item, "groups");
            if (board is not null && board != b) throw new RuleException("groups() needs spaces from a single board.");
            board = b;
            if (!Test(it.CallLambda(Lambda(a[1]), scope, item), "groups") || index.ContainsKey(space.Id)) continue;
            index[space.Id] = passing.Count;
            passing.Add((b, space, item));
        }

        // Union-find over the links between passing spaces, so one-way links still join (weak connectivity).
        var parent = Enumerable.Range(0, passing.Count).ToArray();
        int Root(int i) => parent[i] == i ? i : parent[i] = Root(parent[i]);
        for (var i = 0; i < passing.Count; i++)
            foreach (var step in passing[i].Board.Out(passing[i].Space.Id))
            {
                it.Charge(1);
                if (!index.TryGetValue(step.To, out var j)) continue;
                int ri = Root(i), rj = Root(j);
                if (ri != rj) parent[Math.Max(ri, rj)] = Math.Min(ri, rj);
            }

        var groups = new Dictionary<int, List<object?>>();
        var result = new List<object?>();
        for (var i = 0; i < passing.Count; i++)
        {
            var root = Root(i);
            if (!groups.TryGetValue(root, out var group))
            {
                groups[root] = group = [];
                result.Add(group);
            }
            group.Add(passing[i].Item);
        }
        return result;
    }

    /// <summary>
    /// The cheapest way between two spaces (Dijkstra): its cost, and its links in walking order. Of two ways that cost the same,
    /// the one found first is kept, and spaces are tried in the order they were reached, so the answer is the same on every machine.
    /// A link whose cost is nothing cannot be used.
    /// </summary>
    private static (object? Cost, object? Links) Cheapest(Interpreter it, object?[] a, Scope scope, string fn)
    {
        var (b, start) = SpaceArg(it, a[0], fn);
        var (_, goal) = SpaceArg(it, a[1], fn);
        var costs = new Dictionary<string, long?>();
        long? Cost(LinkDef link)
        {
            if (costs.TryGetValue(link.Id, out var c)) return c;
            var value = it.CallLambda(Lambda(a[2]), scope, Ref(b, link));
            c = value is null ? null : Num(value, fn);
            if (c < 0) throw new RuleException($"{fn}(): costs must not be negative.");
            return costs[link.Id] = c;
        }

        var best = new Dictionary<string, long> { [start.Id] = 0 };
        var cameBy = new Dictionary<string, Step>();
        var cameFrom = new Dictionary<string, string>();
        var done = new HashSet<string>();
        var queue = new PriorityQueue<string, (long Cost, long Order)>();
        long order = 0;
        queue.Enqueue(start.Id, (0, order++));
        while (queue.TryDequeue(out var current, out var priority))
        {
            if (!done.Add(current)) continue;
            if (current == goal.Id)
            {
                var links = new List<object?>();
                for (var at = current; cameBy.TryGetValue(at, out var step); at = cameFrom[at]) links.Add(Ref(b, step.Link));
                links.Reverse();
                return (priority.Cost, links);
            }
            foreach (var step in b.Out(current))
            {
                it.Charge(1);
                if (done.Contains(step.To) || Cost(step.Link) is not { } cost) continue;
                long total;
                try { total = checked(priority.Cost + cost); }
                catch (OverflowException) { throw new RuleException("Number overflow."); }
                if (!best.TryGetValue(step.To, out var known) || total < known)
                {
                    best[step.To] = total;
                    cameBy[step.To] = step;
                    cameFrom[step.To] = current;
                    queue.Enqueue(step.To, (total, order++));
                }
            }
        }
        return (null, null);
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
    /// space that fails the test can start or end a trail but cannot be passed through. The search tries every trail in a fixed
    /// order (starting spaces in the order the links first name them, links in the order given) and is bounded by
    /// <see cref="EngineLimits.MaxTrailSteps"/>: at the bound it stops and gives the best it has found, which is always the weight
    /// of a real trail. The bound is a count of steps, so the answer is the same on every machine.
    /// </summary>
    private static object? LongestTrail(Interpreter it, object?[] a, Scope scope)
    {
        var list = it.AsList(a[0]);
        if (list.Count == 0) return 0L;

        var links = new List<LinkDef>();
        var listed = new HashSet<string>();
        BoardDef? board = null;
        foreach (var item in list)
        {
            var (b, l) = LinkArg(it, item, "longestTrail");
            if (board is not null && board != b) throw new RuleException("longestTrail() needs links from a single board.");
            board = b;
            if (listed.Add(l.Id)) links.Add(l); // a link named twice is still one link
        }
        var weights = links.Select(l => Num(it.CallLambda(Lambda(a[1]), scope, Ref(board!, l)), "longestTrail")).ToArray();
        var at = new Dictionary<string, List<int>>();
        var order = new List<string>();
        void Touch(string vertex, int link)
        {
            if (!at.TryGetValue(vertex, out var here))
            {
                at[vertex] = here = [];
                order.Add(vertex);
            }
            here.Add(link);
        }
        for (var i = 0; i < links.Count; i++)
        {
            Touch(links[i].From, i);
            if (links[i].To != links[i].From) Touch(links[i].To, i);
        }

        // Which spaces a trail may pass through; asked once for each space, in the order the links first name them.
        var open = new Dictionary<string, bool>();
        if (a.Length > 2 && a[2] is not null)
            foreach (var vertex in order)
                open[vertex] = Test(it.CallLambda(Lambda(a[2]), scope, Ref(board!, board!.SpaceById[vertex])), "longestTrail");

        var used = new bool[links.Count];
        long best = long.MinValue;
        long steps = 0, bound = it.Limits.MaxTrailSteps;
        var cut = false;

        void Walk(string vertex, long total, bool mayLeave)
        {
            if (cut) return;
            if (++steps > bound)
            {
                cut = true;
                return;
            }
            it.Charge(1);
            if (total > best) best = total;
            if (!mayLeave) return; // a trail may end here, but not go on through
            foreach (var i in at[vertex])
            {
                if (used[i]) continue;
                var l = links[i];
                string? next = l.From == vertex ? l.To : l.OneWay ? null : l.From;
                if (next is null) continue;
                used[i] = true;
                Walk(next, checked(total + weights[i]), open.Count == 0 || open[next]);
                used[i] = false;
                if (cut) return;
            }
        }

        try
        {
            foreach (var vertex in order)
            {
                Walk(vertex, 0, mayLeave: true); // a trail may start anywhere, also at a space it could not pass through
                if (cut) break;
            }
        }
        catch (OverflowException)
        {
            throw new RuleException("Number overflow.");
        }
        if (cut) it.State.SearchCuts++;
        return best;
    }
}
