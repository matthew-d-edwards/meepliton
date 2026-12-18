namespace Meepliton.Engine;

/// <summary>
/// What an <c>order</c> may be right now (format reference, 29): where it starts, and every step that can be part of some route.
/// A step is a pick that moves the walk from one position to another: a link of the start's board; with <c>next</c>, whatever
/// the game says may follow, where the value picked is the position reached; with neither (a plain order), anything in
/// <c>from</c> not yet picked. Two nearest-first searches (<see cref="Search.Nearest"/>) find the steps of a walk with a
/// <c>start</c>, so the cost grows with the number of steps looked at, never with the number of routes.
/// </summary>
internal sealed class RouteDomain
{
    /// <summary>The board whose links are walked; null when the game's own <c>next</c> gives the steps.</summary>
    public BoardDef? Board { get; private init; }
    public string Start { get; private set; } = "";
    public required EngineLimits Limits { get; init; }
    public required Action Tick { get; init; }
    public long Min { get; init; }
    public long Max { get; init; }
    public bool Revisit { get; init; }

    /// <summary>Every usable step that a walk of at most <see cref="Max"/> picks from the start can take, by its id and the position it leaves.</summary>
    private Dictionary<(string Link, string From), string> Reach { get; } = [];

    /// <summary>A plain order: what may be picked, wherever the walk stands; null for a walk with a <c>start</c>.</summary>
    public List<object?>? Anywhere { get; private set; }
    private List<Step> _anywhere = [];

    private string? After(string id, string here) => Anywhere is null ? Reach.GetValueOrDefault((id, here)) : _values.ContainsKey(id) ? id : null;
    private List<Step> OutOf(string here) => Anywhere is null ? Out.GetValueOrDefault(here) ?? [] : _anywhere;

    /// <summary>The steps that can still lead to a position a route may finish at, in the order the search found them.</summary>
    public List<(LinkDef Link, string From, string To)> Steps { get; } = [];

    /// <summary><see cref="Steps"/> by the position they leave.</summary>
    public Dictionary<string, List<Step>> Out { get; } = [];

    /// <summary>The positions reached that a route may arrive at but not leave, in the order the search reached them.</summary>
    public List<string> Stops { get; } = [];

    /// <summary>The positions reached that a route may finish at, in the order the search reached them; null when it may finish anywhere.</summary>
    public List<string>? Ends { get; private set; }

    /// <summary>The fewest further picks from a position to one a route may finish at, ignoring positions already passed.</summary>
    public IReadOnlyDictionary<string, long> ToEnd { get; private set; } = new Dictionary<string, long>();

    /// <summary>Set when listing routes stopped at <see cref="EngineLimits.MaxSearchSteps"/>: there may be routes that were not looked at.</summary>
    public bool Cut => _bound?.Cut == true;

    public bool IsStop(string position) => Stops.Contains(position);
    public bool IsEnd(string position) => Ends is null || Ends.Contains(position);

    private static readonly Dictionary<string, object?> NoProps = [];
    private SearchBound? _bound;
    private readonly Dictionary<string, object?> _values = [];

    public bool IsEmpty => Min > Max || (Steps.Count + _anywhere.Count == 0 && !(Min == 0 && IsEnd(Start)));

    /// <summary>What picking a step gives a rule: the link, or the position reached.</summary>
    public object? ValueOf(LinkDef step) => Board is null ? _values[step.To] : new LinkRef(Board.Key, step.Id);

    private object? At(string position) => Board is { } b ? b.RefOf(b.SpaceById[position]) : _values[position];

    /// <summary>A position as a view names it.</summary>
    public string KeyOf(string position) => Board is null ? position : Board.KeyOf(Board.SpaceById[position]);

    private Func<string, string> LabelOf { get; init; } = position => position;

    private string NotUsable(string label) => Board is null ? $"That is not a valid choice for '{label}'." : $"That is not a link '{label}' can use.";

    /// <summary>Whether a walk that has taken these steps may arrive at a position: once each, unless <c>revisit</c>. (No step is taken twice, so with <c>next</c> no position is picked twice either way.)</summary>
    private bool MayLand(List<Step> taken, string to) => Revisit || (to != Start && taken.All(t => t.To != to));

    /// <summary>Works the domain out. Null when <c>start</c> gives nothing: there is nowhere to start.</summary>
    public static RouteDomain? Build(ActionParamDef p, IRuleEvaluator evaluator, GameModel model, GameState state, Budget budget, Scope scope)
    {
        var from = p.Start is null ? null : evaluator.Evaluate(p.Start.Node, scope);
        if (p.Start is not null && from is null) return null;
        var place = from is ZoneRef zone ? state.PlaceOf(model, zone.Key) : null;
        if (p.Start is not null && p.Next is null && place?.Space is null)
            throw new RuleException($"The 'start' of '{p.Label}' must give a board space, not {Values.TypeName(from)}.");
        var anywhere = p.Start is null ? Values.AsList(state, evaluator.Evaluate(p.From!.Node, scope)) : null;
        budget.Tick(anywhere?.Count ?? 0);

        long Whole(CompiledExpr expr, string what) =>
            evaluator.Evaluate(expr.Node, scope) as long? ?? throw new RuleException($"The {what} of '{p.Label}' must be a whole number.");
        var min = Math.Max(p.Min is null ? 1 : Whole(p.Min, "min"), 0);
        var longest = anywhere?.Count ?? budget.Limits.MaxRouteLinks;
        var max = Math.Min(p.Max is null ? longest : Whole(p.Max, "max"), longest);
        RouteDomain? d = null;
        d = new RouteDomain
        {
            Board = place is not null && p.Next is null ? place.Board : null, Limits = budget.Limits, Tick = () => budget.Tick(), Min = min, Max = max, Revisit = p.Revisit,
            LabelOf = position => d!.At(position) is ZoneRef at && state.PlaceOf(model, at.Key)?.Space is { } space ? space.Label : Values.Str(d.At(position)),
        };
        string Position(object? value)
        {
            var key = Values.Wire(value) as string ?? Values.Str(value);
            d._values.TryAdd(key, value);
            return key;
        }
        if (anywhere is not null)
        {
            // A plain order: no search, every candidate may follow anything, each once. The start is a position nothing is picked at.
            d.Anywhere = anywhere;
            d._anywhere = [.. anywhere.Select(Position).Distinct().Select(to => new Step(new LinkDef(to, "", to, "", null, true, false, NoProps), to))];
            d.ToEnd = d._anywhere.ToDictionary(step => step.To, _ => 0L);
            return d;
        }
        d.Start = d.Board is null ? Position(from) : place!.Space!.Id;
        if (min > max) return d;

        object? Ask(CompiledExpr? asked, object? arg)
        {
            var lambda = (LambdaExpr)asked!.Node;
            var inner = new Scope(scope);
            inner.Declare(lambda.Param, arg);
            return evaluator.Evaluate(lambda.Body, inner);
        }
        bool Test(CompiledExpr? test, object? arg, string what) =>
            Ask(test, arg) as bool? ?? throw new RuleException($"The '{what}' of '{p.Label}' must give true or false.");

        // The steps out of a position: the board's links, or one made for each thing 'next' says may be picked there.
        IEnumerable<Step> StepsFrom(string here) => d.Board is { } b
            ? b.Out(here)
            : Values.AsList(state, Ask(p.Next, d.At(here))).Select(Position).Distinct().Select(to => new Step(new LinkDef(to, here, to, "", null, true, false, NoProps), to)).ToList();

        // Forward: the positions a walk can reach, with the fewest picks it takes. A stop is reached but not left (the start always is).
        var usable = new Dictionary<LinkDef, bool>(ReferenceEqualityComparer.Instance);
        var ordered = new List<(LinkDef Link, string From, string To)>();
        var forward = Search.Nearest([d.Start], StepsFrom, d.Tick, max: max,
            cost: p.Via is null || d.Board is null ? null : link =>
            {
                if (!usable.TryGetValue(link, out var ok)) usable[link] = ok = Test(p.Via, new LinkRef(d.Board.Key, link.Id), "via");
                return ok ? 1 : null;
            },
            leave: here =>
            {
                if (p.Stop is null || !Test(p.Stop, d.At(here), "stop")) return true;
                d.Stops.Add(here);
                return here == d.Start;
            },
            each: (here, step) => { if (d.Reach.TryAdd((step.Link.Id, here), step.To)) ordered.Add((step.Link, here, step.To)); });

        // Backward: the fewest picks from each position to one a route may finish at.
        if (p.End is null) d.ToEnd = forward.Order.ToDictionary(position => position, _ => 0L);
        else
        {
            d.Ends = [.. forward.Order.Where(position => Test(p.End, d.At(position), "end"))];
            var into = ordered.ToLookup(step => step.To, step => new Step(step.Link, step.From));
            d.ToEnd = Search.Nearest(d.Ends, to => into[to], d.Tick).Cost;
        }

        foreach (var step in ordered)
        {
            if (!d.ToEnd.TryGetValue(step.To, out var rest) || forward.Cost[step.From] + 1 + rest > max) continue;
            if (!p.Revisit && step.To == d.Start) continue; // back to the start: never part of a route that passes a position once
            d.Steps.Add(step);
            if (!d.Out.TryGetValue(step.From, out var list)) d.Out[step.From] = list = [];
            list.Add(new Step(step.Link, step.To));
        }
        return d;
    }

    // ---- checking a route a player sent ----

    /// <summary>
    /// Walks the picks a player sent, one at a time, from the start. Nothing is searched for: every rule of a route is checked on
    /// the route itself, so the answer never depends on a bound.
    /// </summary>
    public bool TryBind(string label, object? supplied, out object? bound, out string message)
    {
        bound = null;
        message = "";
        if (supplied is not List<object?> items) { message = $"Choose a list of {(Anywhere is null ? "links" : "items")} for '{label}'."; return false; }
        if (items.Count < Min || items.Count > Max)
        {
            message = Anywhere is not null
                ? Min > Max ? $"There is nothing valid to choose for '{label}'." : Min == Max ? $"Choose exactly {Min} for '{label}'." : $"Choose between {Min} and {Max} for '{label}'."
                : Min > Max ? $"There is no route to choose for '{label}'."
                : Min == Max ? $"'{label}' must be exactly {Min} link(s) long." : $"'{label}' must be from {Min} to {Max} links long.";
            return false;
        }
        var here = Start;
        var taken = new List<Step>();
        foreach (var item in items)
        {
            var key = item as string ?? Values.Wire(item) as string ?? Values.Str(item);
            var id = Board is null ? key : key.StartsWith(Board.Key + "@~", StringComparison.Ordinal) ? key[(Board.Key.Length + 2)..] : null;
            var link = id is null ? null : Board?.LinkById.GetValueOrDefault(id);
            if (id is null || (Board is not null && link is null)) { message = NotUsable(label); return false; }
            if (taken.Count > 0 && IsStop(here)) { message = $"'{label}' cannot go on past {LabelOf(here)}."; return false; }
            if (After(id, here) is not { } next)
            {
                message = link is null || link.From == here || (!link.OneWay && link.To == here) ? NotUsable(label) : $"'{label}' must go on from {LabelOf(here)}.";
                return false;
            }
            if (taken.Any(t => t.Link.Id == id)) { message = Board is null ? $"Choose each item only once for '{label}'." : $"'{label}' cannot use the same link twice."; return false; }
            if (!MayLand(taken, next)) { message = $"'{label}' cannot pass {LabelOf(next)} twice."; return false; }
            taken.Add(new Step(link ?? new LinkDef(id, here, next, "", null, true, false, NoProps), next));
            here = next;
        }
        if (!IsEnd(here)) { message = $"'{label}' cannot finish at {LabelOf(here)}."; return false; }
        bound = taken.Select(t => ValueOf(t.Link)).ToList();
        return true;
    }

    // ---- producing routes ----

    /// <summary>The steps a walk that has taken these may take next from where it stands.</summary>
    private IEnumerable<Step> Open(List<Step> taken, string here) =>
        taken.Count >= Max || (taken.Count > 0 && IsStop(here)) ? [] : OutOf(here).Where(step =>
            taken.All(t => t.Link.Id != step.Link.Id) && MayLand(taken, step.To) && taken.Count + 1 + ToEnd[step.To] <= Max);

    /// <summary>
    /// Every route, shortest first along each branch, in a fixed order (the steps of a position in the order the search found them).
    /// Lazy. One arrival at a position is one search step; at <see cref="EngineLimits.MaxSearchSteps"/> the listing stops and
    /// <see cref="Cut"/> is set. Each search step is one step of the action too.
    /// </summary>
    public IEnumerable<object?> Routes()
    {
        if (Min > Max) yield break;
        var taken = new List<Step>();
        _bound = new SearchBound(Limits.MaxSearchSteps, Tick);
        foreach (var here in Search.Trails(Start, at => Open(taken, at), taken, _bound))
            if (taken.Count >= Min && IsEnd(here)) yield return taken.Select(t => ValueOf(t.Link)).ToList();
    }

    /// <summary>
    /// A route for a bot: a walk that at every position chooses evenly among going on along each step still open and (when the route
    /// may finish there) stopping. False when the walk ran into a dead end; the caller tries again.
    /// </summary>
    public bool TryRandom(Func<ulong, ulong> below, out object? value)
    {
        value = null;
        if (IsEmpty) return false;
        var here = Start;
        var taken = new List<Step>();
        while (true)
        {
            var open = Open(taken, here).ToList();
            var choices = open.Count + (taken.Count >= Min && IsEnd(here) ? 1 : 0);
            if (choices == 0) return false;
            var pick = (int)below((ulong)choices);
            if (pick == open.Count)
            {
                value = taken.Select(t => ValueOf(t.Link)).ToList();
                return true;
            }
            taken.Add(open[pick]);
            here = open[pick].To;
        }
    }
}
