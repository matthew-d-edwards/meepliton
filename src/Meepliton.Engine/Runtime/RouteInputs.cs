namespace Meepliton.Engine;

/// <summary>One step a route may take: along a link, from one space to another.</summary>
internal readonly record struct RouteStep(LinkDef Link, string From, string To);

/// <summary>
/// What a <c>route</c> parameter may be right now (format reference, 29): the starting space, and every step that can be part of
/// some route. It is worked out by two breadth-first passes over the links that pass <c>via</c>, so its cost grows with the number
/// of links looked at, never with the number of routes.
/// </summary>
internal sealed class RouteDomain
{
    public required BoardDef Board { get; init; }
    public required string Start { get; init; }
    public required Budget Budget { get; init; }
    public long Min { get; init; }
    public long Max { get; init; }
    public bool Revisit { get; init; }

    /// <summary>Every usable step that a walk of at most <see cref="Max"/> links from the start can take, by link and the space it leaves.</summary>
    public Dictionary<(string Link, string From), string> Reach { get; } = [];

    /// <summary>The steps that can still lead to a space a route may finish at, in the order the search found them.</summary>
    public List<RouteStep> Steps { get; } = [];

    /// <summary><see cref="Steps"/> by the space they leave.</summary>
    public Dictionary<string, List<RouteStep>> Out { get; } = [];

    /// <summary>The spaces reached that a route may arrive at but not leave, in the order the search reached them.</summary>
    public List<string> Stops { get; } = [];

    /// <summary>The spaces reached that a route may finish at, in the order the search reached them; null when it may finish anywhere.</summary>
    public List<string>? Ends { get; set; }

    /// <summary>The fewest further links from a space to one a route may finish at, ignoring spaces already passed.</summary>
    public Dictionary<string, long> ToEnd { get; } = [];

    /// <summary>Set when listing routes stopped at <see cref="EngineLimits.MaxRouteSteps"/>: there may be routes that were not looked at.</summary>
    public bool Cut { get; set; }

    public bool IsStop(string space) => _stops.Contains(space);
    public bool IsEnd(string space) => _ends is null || _ends.Contains(space);

    private readonly HashSet<string> _stops = [];
    private HashSet<string>? _ends;

    public bool IsEmpty => Min > Max || (Steps.Count == 0 && !(Min == 0 && IsEnd(Start)));

    /// <summary>Works the domain out. Null when <c>from</c> gives nothing: there is no space to start at.</summary>
    public static RouteDomain? Build(ActionParamDef p, IRuleEvaluator evaluator, GameModel model, GameState state, Budget budget, Scope scope)
    {
        var from = evaluator.Evaluate(p.From!.Node, scope);
        if (from is null) return null;
        if (from is not ZoneRef zone || state.PlaceOf(model, zone.Key) is not { Space: { } start } place)
            throw new RuleException($"The 'from' of '{p.Label}' must give a board space, not {Values.TypeName(from)}.");
        var board = place.Board;

        long Whole(CompiledExpr expr, string what) =>
            evaluator.Evaluate(expr.Node, scope) as long? ?? throw new RuleException($"The {what} of '{p.Label}' must be a whole number.");
        var min = Math.Max(p.Min is null ? 1 : Whole(p.Min, "min"), 0);
        var max = Math.Min(p.Max is null ? budget.Limits.MaxRouteLinks : Whole(p.Max, "max"), budget.Limits.MaxRouteLinks);
        var d = new RouteDomain { Board = board, Start = start.Id, Budget = budget, Min = min, Max = max, Revisit = p.Revisit };
        if (min > max) return d;

        bool Test(CompiledExpr? test, object arg, string what)
        {
            var lambda = (LambdaExpr)test!.Node;
            var inner = new Scope(scope);
            inner.Declare(lambda.Param, arg);
            return evaluator.Evaluate(lambda.Body, inner) as bool?
                ?? throw new RuleException($"The '{what}' of '{p.Label}' must give true or false.");
        }

        // Forward: the spaces a walk can reach, with the fewest links it takes. A stop is reached but not left (the start always is).
        var depth = new Dictionary<string, long> { [start.Id] = 0 };
        var reached = new List<string> { start.Id };
        var usable = new Dictionary<string, bool>();
        var ordered = new List<RouteStep>();
        for (var i = 0; i < reached.Count; i++)
        {
            var here = reached[i];
            if (p.Stop is not null && Test(p.Stop, board.RefOf(board.SpaceById[here]), "stop"))
            {
                d._stops.Add(here);
                d.Stops.Add(here);
                if (i > 0) continue;
            }
            if (depth[here] >= max) continue;
            foreach (var step in board.Out(here))
            {
                budget.Tick();
                if (!usable.TryGetValue(step.Link.Id, out var ok))
                    usable[step.Link.Id] = ok = p.Via is null || Test(p.Via, new LinkRef(board.Key, step.Link.Id), "via");
                if (!ok || !d.Reach.TryAdd((step.Link.Id, here), step.To)) continue;
                ordered.Add(new RouteStep(step.Link, here, step.To));
                if (depth.TryAdd(step.To, depth[here] + 1)) reached.Add(step.To);
            }
        }

        // Backward: the fewest links from each space to one a route may finish at.
        if (p.End is null)
        {
            foreach (var space in reached) d.ToEnd[space] = 0;
        }
        else
        {
            d._ends = [];
            d.Ends = [];
            foreach (var space in reached)
                if (Test(p.End, board.RefOf(board.SpaceById[space]), "end"))
                {
                    d._ends.Add(space);
                    d.Ends.Add(space);
                    d.ToEnd[space] = 0;
                }
            var into = new Dictionary<string, List<string>>();
            foreach (var step in ordered)
            {
                if (!into.TryGetValue(step.To, out var list)) into[step.To] = list = [];
                list.Add(step.From);
            }
            var queue = new Queue<string>(d.Ends);
            while (queue.Count > 0)
            {
                var to = queue.Dequeue();
                foreach (var before in into.GetValueOrDefault(to) ?? [])
                {
                    budget.Tick();
                    if (d.ToEnd.TryAdd(before, d.ToEnd[to] + 1)) queue.Enqueue(before);
                }
            }
        }

        foreach (var step in ordered)
        {
            if (!d.ToEnd.TryGetValue(step.To, out var rest) || depth[step.From] + 1 + rest > max) continue;
            if (!p.Revisit && step.To == start.Id) continue; // back to the start: never part of a route that passes a space once
            d.Steps.Add(step);
            if (!d.Out.TryGetValue(step.From, out var list)) d.Out[step.From] = list = [];
            list.Add(step);
        }
        return d;
    }

    // ---- checking a route a player sent ----

    /// <summary>
    /// Walks the links a player sent, one at a time, from the start. Nothing is searched for: every rule of a route is checked on
    /// the route itself, so the answer never depends on a bound.
    /// </summary>
    public bool TryBind(string label, object? supplied, out object? bound, out string message)
    {
        bound = null;
        message = "";
        if (supplied is not List<object?> items) { message = $"Choose a list of links for '{label}'."; return false; }
        if (items.Count < Min || items.Count > Max)
        {
            message = Min > Max ? $"There is no route to choose for '{label}'."
                : Min == Max ? $"'{label}' must be exactly {Min} link(s) long." : $"'{label}' must be from {Min} to {Max} links long.";
            return false;
        }
        var here = Start;
        var used = new HashSet<string>();
        var passed = new HashSet<string> { Start };
        var route = new List<object?>();
        for (var i = 0; i < items.Count; i++)
        {
            var id = items[i] switch
            {
                LinkRef l when l.Board == Board.Id => l.Id,
                string key when key.StartsWith(Board.Id + "@~", StringComparison.Ordinal) => key[(Board.Id.Length + 2)..],
                _ => null,
            };
            if (id is null || !Board.LinkById.TryGetValue(id, out var link)) { message = $"That is not a link '{label}' can use."; return false; }
            if (i > 0 && IsStop(here)) { message = $"'{label}' cannot go on past {Board.SpaceById[here].Label}."; return false; }
            if (!Reach.TryGetValue((id, here), out var next))
            {
                message = link.From == here || (!link.OneWay && link.To == here)
                    ? $"That is not a link '{label}' can use."
                    : $"'{label}' must go on from {Board.SpaceById[here].Label}.";
                return false;
            }
            if (!used.Add(id)) { message = $"'{label}' cannot use the same link twice."; return false; }
            if (!Revisit && !passed.Add(next)) { message = $"'{label}' cannot pass {Board.SpaceById[next].Label} twice."; return false; }
            route.Add(new LinkRef(Board.Key, id));
            here = next;
        }
        if (!IsEnd(here)) { message = $"'{label}' cannot finish at {Board.SpaceById[here].Label}."; return false; }
        bound = route;
        return true;
    }

    // ---- producing routes ----

    /// <summary>
    /// Every route, shortest first along each branch, in a fixed order (the steps of a space in the order the search found them).
    /// Lazy. One arrival at a space is one search step; at <see cref="EngineLimits.MaxRouteSteps"/> the listing stops and
    /// <see cref="Cut"/> is set. Each search step is one step of the action too.
    /// </summary>
    public IEnumerable<object?> Routes() => Min > Max ? [] : new Walk(this).From(Start);

    private sealed class Walk(RouteDomain d)
    {
        private long _steps;
        private readonly HashSet<string> _used = [];
        private readonly HashSet<string> _passed = [d.Start];
        private readonly List<object?> _route = [];

        public IEnumerable<object?> From(string here)
        {
            if (d.Cut) yield break;
            if (++_steps > d.Budget.Limits.MaxRouteSteps)
            {
                d.Cut = true;
                yield break;
            }
            d.Budget.Tick();
            if (_route.Count >= d.Min && d.IsEnd(here)) yield return new List<object?>(_route);
            if (_route.Count >= d.Max || (_route.Count > 0 && d.IsStop(here))) yield break;
            foreach (var step in d.Out.GetValueOrDefault(here) ?? [])
            {
                if (_used.Contains(step.Link.Id) || (!d.Revisit && _passed.Contains(step.To))) continue;
                if (_route.Count + 1 + d.ToEnd[step.To] > d.Max) continue;
                _used.Add(step.Link.Id);
                if (!d.Revisit) _passed.Add(step.To);
                _route.Add(new LinkRef(d.Board.Key, step.Link.Id));
                foreach (var route in From(step.To)) yield return route;
                _route.RemoveAt(_route.Count - 1);
                _used.Remove(step.Link.Id);
                if (!d.Revisit) _passed.Remove(step.To);
                if (d.Cut) yield break;
            }
        }
    }

    /// <summary>
    /// A route for a bot: a walk that at every space chooses evenly among going on along each step still open and (when the route
    /// may finish there) stopping. False when the walk ran into a dead end; the caller tries again.
    /// </summary>
    public bool TryRandom(Func<ulong, ulong> below, out object? value)
    {
        value = null;
        if (IsEmpty) return false;
        var here = Start;
        var used = new HashSet<string>();
        var passed = new HashSet<string> { Start };
        var route = new List<object?>();
        while (true)
        {
            var canFinish = route.Count >= Min && IsEnd(here);
            var open = new List<RouteStep>();
            if (route.Count < Max && (route.Count == 0 || !IsStop(here)))
                foreach (var step in Out.GetValueOrDefault(here) ?? [])
                    if (!used.Contains(step.Link.Id) && (Revisit || !passed.Contains(step.To)) && route.Count + 1 + ToEnd[step.To] <= Max)
                        open.Add(step);
            var choices = open.Count + (canFinish ? 1 : 0);
            if (choices == 0) return false;
            var pick = (int)below((ulong)choices);
            if (pick == open.Count)
            {
                value = route;
                return true;
            }
            used.Add(open[pick].Link.Id);
            passed.Add(open[pick].To);
            route.Add(new LinkRef(Board.Key, open[pick].Link.Id));
            here = open[pick].To;
        }
    }
}
