namespace Meepliton.Engine;

/// <summary>What a nearest-first search found: the spaces in the order it settled them, what each cost, and the step that reached it.</summary>
internal sealed class Reach
{
    public List<string> Order { get; } = [];
    public Dictionary<string, long> Cost { get; } = [];
    public Dictionary<string, (LinkDef Link, string From)> By { get; } = [];
}

/// <summary>The step count of every trail search of one question, and whether it stopped at <see cref="EngineLimits.MaxSearchSteps"/>.</summary>
internal sealed class SearchBound(int max, Action tick)
{
    public long Steps { get; private set; }
    public bool Cut { get; private set; }

    /// <summary>One arrival at a space. False once the bound is reached: the search stops and its answer is what it has so far.</summary>
    public bool Step()
    {
        if (Cut || ++Steps > max) return !(Cut = true);
        tick();
        return true;
    }
}

/// <summary>
/// The two searches behind every path and group question (format reference, 28 and 29): the spaces that can be reached, nearest
/// first, each settled once; and every trail, a walk that uses no step twice. Neither knows what a board is: the caller says what
/// the steps out of a space are, and which of them count. Every step looked at is one step of the action's budget.
/// </summary>
internal static class Search
{
    /// <summary>
    /// Settles spaces in order of cost and then of discovery, so equal answers come out the same on every machine.
    /// </summary>
    /// <param name="cost">What a link costs; nothing closes it. Without it every link costs 1.</param>
    /// <param name="weighted">False when every open link costs the same, so the first way found to a space is the cheapest.</param>
    /// <param name="enter">Which spaces may be reached at all (asked of the starts too).</param>
    /// <param name="leave">Which settled spaces the search goes on from.</param>
    /// <param name="max">The search does not go on from a space this far out.</param>
    /// <param name="each">Told every open step out of a settled space, also one to a space already reached.</param>
    public static Reach Nearest(
        IEnumerable<string> starts, Func<string, IEnumerable<Step>> steps, Action tick, Func<LinkDef, long?>? cost = null, bool weighted = false,
        Func<string, bool>? enter = null, Func<string, bool>? leave = null, long max = long.MaxValue, string? goal = null, Action<string, Step>? each = null)
    {
        var r = new Reach();
        var queue = new PriorityQueue<string, (long Cost, long Order)>();
        long order = 0;
        foreach (var start in starts)
            if ((enter is null || enter(start)) && r.Cost.TryAdd(start, 0)) queue.Enqueue(start, (0, order++));
        var done = new HashSet<string>();
        while (queue.TryDequeue(out var here, out var priority))
        {
            if (!done.Add(here)) continue;
            r.Order.Add(here);
            if (here == goal) break;
            if ((leave is not null && !leave(here)) || priority.Cost >= max) continue;
            foreach (var step in steps(here))
            {
                tick();
                var known = r.Cost.TryGetValue(step.To, out var had);
                if (each is null && (weighted ? done.Contains(step.To) : known)) continue;
                if ((cost is null ? 1 : cost(step.Link)) is not { } c) continue;
                each?.Invoke(here, step);
                if (!known && enter is not null && !enter(step.To)) continue;
                long total;
                try { total = checked(priority.Cost + c); }
                catch (OverflowException) { throw new RuleException("Number overflow."); }
                if (known && (total >= had || done.Contains(step.To))) continue;
                r.Cost[step.To] = total;
                r.By[step.To] = (step.Link, here);
                queue.Enqueue(step.To, (total, order++));
            }
        }
        return r;
    }

    /// <summary>
    /// Every trail from a space, depth first, steps in the order given: each arrival is yielded (the start first) with
    /// <paramref name="taken"/> holding the steps that led there. Lazy, and it ends at the bound.
    /// </summary>
    /// <param name="steps">The steps a trail standing at a space may take next; it sees <paramref name="taken"/>, so it can leave out more than the steps already taken.</param>
    public static IEnumerable<string> Trails(string here, Func<string, IEnumerable<Step>> steps, List<Step> taken, SearchBound bound)
    {
        if (!bound.Step()) yield break;
        yield return here;
        foreach (var step in steps(here).ToList())
        {
            if (taken.Any(t => ReferenceEquals(t.Link, step.Link))) continue;
            taken.Add(step);
            foreach (var at in Trails(step.To, steps, taken, bound)) yield return at;
            taken.RemoveAt(taken.Count - 1);
            if (bound.Cut) yield break;
        }
    }
}
