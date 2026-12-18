namespace Meepliton.Engine;

/// <summary>
/// What one action parameter may be right now: its candidates, counts, number range or word list, evaluated with the
/// parameters before it bound (format reference, 15.1).
/// </summary>
internal sealed class ParamDomain(ActionParamDef def)
{
    public ActionParamDef Def { get; } = def;

    /// <summary>pick, pickMany and an order without a start: the things to choose among.</summary>
    public List<object?> Candidates { get; init; } = [];

    /// <summary>pickMany and order: how many to choose. number: the lowest allowed value.</summary>
    public long Min { get; init; }

    /// <summary>pickMany and order: how many to choose. number: the highest allowed value.</summary>
    public long Max { get; init; }

    /// <summary>text: the allowed words, or null for free text.</summary>
    public IReadOnlyList<string>? Words { get; init; }

    /// <summary>A walked order: where it starts and the steps it can take; null when there is nowhere to start (or the order is not walked).</summary>
    public RouteDomain? Route { get; init; }

    /// <summary>Charges the action for work done while values are listed.</summary>
    public Action<int> Tick { get; init; } = _ => { };

    /// <summary>amounts: the kinds and how many of each may be given.</summary>
    public AmountDomain? Amounts { get; init; }

    /// <summary>True when nothing can satisfy the parameter (for example a range with min above max).</summary>
    public bool IsEmpty => Def.Kind switch
    {
        ParamKind.Order when Def.Start is not null => Route is null || Route.IsEmpty,
        ParamKind.Amounts => Amounts!.IsEmpty,
        ParamKind.Pick => Candidates.Count == 0,
        ParamKind.PickMany or ParamKind.Order or ParamKind.Number => Min > Max,
        _ => Words is { Count: 0 },
    };
}

/// <summary>
/// The parameter kinds: evaluating a parameter's domain, checking a submitted value against it, and producing values
/// for the legal-action search and for the simulator's random bots.
/// </summary>
internal static class ActionInputs
{
    /// <summary>The widest range a number parameter may span.</summary>
    public const long MaxNumberSpan = 1_000_000;

    public static ParamDomain Domain(ActionParamDef p, IRuleEvaluator evaluator, GameModel model, GameState state, Budget budget, Scope scope)
    {
        switch (p.Kind)
        {
            case ParamKind.Order when p.Start is not null:
                var route = RouteDomain.Build(p, evaluator, model, state, budget, scope);
                return new ParamDomain(p) { Route = route, Min = route?.Min ?? 1, Max = route?.Max ?? 0 };
            case ParamKind.Amounts:
                var amounts = AmountDomain.Build(p, evaluator, state, budget, scope);
                return new ParamDomain(p) { Amounts = amounts, Min = amounts.TotalMin, Max = amounts.TotalMax };
            case ParamKind.Number:
                long lo = Whole(evaluator, p.Min!, scope, p, "min"), hi = Whole(evaluator, p.Max!, scope, p, "max");
                if (hi >= lo && hi - lo > MaxNumberSpan)
                    throw new RuleException($"The range of '{p.Label}' is wider than {MaxNumberSpan:N0} numbers.");
                return new ParamDomain(p) { Min = lo, Max = hi };
            case ParamKind.Text:
                return new ParamDomain(p) { Words = p.OneOf is null ? null : Words(evaluator.Evaluate(p.OneOf.Node, scope), p, budget) };
        }
        var candidates = Values.AsList(state, evaluator.Evaluate(p.From!.Node, scope));
        budget.Tick(candidates.Count);
        if (p.Kind == ParamKind.Pick) return new ParamDomain(p) { Candidates = candidates };
        var min = p.Min is null ? 1 : Whole(evaluator, p.Min, scope, p, "min");
        var max = p.Max is null ? candidates.Count : Whole(evaluator, p.Max, scope, p, "max");
        return new ParamDomain(p) { Candidates = candidates, Min = Math.Max(min, 0), Max = Math.Min(max, candidates.Count), Tick = budget.Tick };
    }

    private static long Whole(IRuleEvaluator evaluator, CompiledExpr expr, Scope scope, ActionParamDef p, string what) =>
        evaluator.Evaluate(expr.Node, scope) as long? ?? throw new RuleException($"The {what} of '{p.Label}' must be a whole number.");

    private static List<string> Words(object? value, ActionParamDef p, Budget budget)
    {
        if (value is not List<object?> list || list.Any(x => x is not string))
            throw new RuleException($"'oneOf' of '{p.Label}' must be a list of words.");
        budget.Tick(list.Count);
        return list.Select(x => (string)x!).ToList();
    }

    // ---- checking a submitted value ----

    /// <summary>A submitted value matches a candidate directly, or by key when the candidate is a zone, space or link.</summary>
    public static bool Matches(object? candidate, object? supplied) =>
        Values.Equal(candidate, supplied)
        || (candidate is ZoneRef or LinkRef && supplied is string key && Values.Wire(candidate) is string candidateKey && key == candidateKey);

    /// <summary>
    /// Checks a submitted value and gives the value rules will see (<paramref name="stale"/> gives the reason to show when a
    /// picked value is no longer among the candidates, if there is a better one than "not a valid choice"): the candidate itself for a pick, the candidates in
    /// their own order for a pickMany (order does not matter), in the chosen order for an order, a number, or cleaned text.
    /// </summary>
    public static bool TryBind(ParamDomain d, object? supplied, GameState state, Func<string?> stale, out object? bound, out string message)
    {
        var label = d.Def.Label;
        bound = null;
        message = "";
        switch (d.Def.Kind)
        {
            case ParamKind.Order when d.Def.Start is not null:
                if (d.Route is null) { message = $"There is no route to choose for '{label}'."; return false; }
                return d.Route.TryBind(label, supplied, out bound, out message);

            case ParamKind.Amounts:
                return d.Amounts!.TryBind(label, supplied, out bound, out message);

            case ParamKind.Pick:
                var at = d.Candidates.FindIndex(c => Matches(c, supplied));
                if (at < 0) { message = stale() ?? $"That is not a valid choice for '{label}'."; return false; }
                bound = d.Candidates[at];
                return true;

            case ParamKind.PickMany or ParamKind.Order:
                // Picks are told apart by where they stand among the candidates, so a candidate that comes twice may be picked twice.
                if (supplied is not List<object?> items) { message = $"Choose a list of items for '{label}'."; return false; }
                if (items.Count < d.Min || items.Count > d.Max)
                {
                    message = d.Min > d.Max ? $"There is nothing valid to choose for '{label}'."
                        : d.Min == d.Max ? $"Choose exactly {d.Min} for '{label}'." : $"Choose between {d.Min} and {d.Max} for '{label}'.";
                    return false;
                }
                var indexes = new List<int>();
                foreach (var item in items)
                {
                    var i = d.Candidates.FindIndex(c => Matches(c, item));
                    if (i < 0) { message = $"That is not a valid choice for '{label}'."; return false; }
                    while (i >= 0 && indexes.Contains(i)) i = d.Candidates.FindIndex(i + 1, c => Matches(c, item));
                    if (i < 0) { message = $"Choose each item only once for '{label}'."; return false; }
                    indexes.Add(i);
                }
                if (d.Def.Kind == ParamKind.PickMany) indexes.Sort();
                bound = indexes.Select(i => d.Candidates[i]).ToList();
                return true;

            case ParamKind.Number:
                if (supplied is not long n) { message = $"'{label}' must be a whole number."; return false; }
                if (n < d.Min || n > d.Max)
                {
                    message = d.Min > d.Max ? $"There is no number to choose for '{label}'." : $"'{label}' must be from {d.Min} to {d.Max}.";
                    return false;
                }
                bound = n;
                return true;

            default:
                return TryBindText(d, supplied, state, out bound, out message);
        }
    }

    private static bool TryBindText(ParamDomain d, object? supplied, GameState state, out object? bound, out string message)
    {
        var label = d.Def.Label;
        bound = null;
        message = "";
        if (supplied is not string raw) { message = $"'{label}' must be text."; return false; }
        var text = Clean(raw);
        if (text.Length == 0) { message = $"Type something for '{label}'."; return false; }
        if (text.EnumerateRunes().Count() > d.Def.MaxLength) { message = $"'{label}' can be at most {d.Def.MaxLength} characters."; return false; }
        if (d.Words is not null)
        {
            var word = d.Words.FirstOrDefault(w => string.Equals(w, text, StringComparison.OrdinalIgnoreCase));
            if (word is null) { message = $"'{text}' is not one of the allowed words for '{label}'."; return false; }
            bound = word;
            return true;
        }
        if (state.PlayerById.ContainsKey(text) || state.Components.ContainsKey(text))
        {
            message = $"'{label}' cannot be that text.";
            return false;
        }
        bound = text;
        return true;
    }

    /// <summary>Trims the text and removes control and line-separator characters.</summary>
    public static string Clean(string raw) =>
        new string(raw.Where(c => !char.IsControl(c) && c is not ('\u2028' or '\u2029')).ToArray()).Trim();

    // ---- producing values ----

    /// <summary>
    /// Values to try when looking for a completion, already in bound form. Lazy, so a huge domain costs only what is used.
    /// Free text cannot be enumerated, so one probe is offered (see <see cref="IsExhaustive"/>).
    /// </summary>
    public static IEnumerable<object?> Samples(ParamDomain d)
    {
        if (d.IsEmpty) return [];
        return d.Def.Kind switch
        {
            ParamKind.Pick => d.Candidates,
            ParamKind.Order when d.Route is not null => d.Route.Routes(),
            ParamKind.PickMany or ParamKind.Order => Picks(d),
            ParamKind.Number => Range(d.Min, d.Max).Select(n => (object?)n),
            ParamKind.Amounts => d.Amounts!.All(),
            _ => d.Words is null ? ["a"] : d.Words.Select(w => (object?)w),
        };
    }

    /// <summary>
    /// False when <see cref="Samples"/> cannot list every value: free text, or a listing of routes that stopped at its bound
    /// (known only once the samples have been gone through).
    /// </summary>
    public static bool IsExhaustive(ParamDomain d) => d.Def.Kind switch
    {
        ParamKind.Text => d.Words is not null,
        ParamKind.Order => d.Route?.Cut != true,
        _ => true,
    };

    private static IEnumerable<long> Range(long min, long max)
    {
        yield return min;
        if (max == min) yield break;
        yield return max;
        for (var n = min + 1; n < max; n++) yield return n;
    }

    /// <summary>
    /// Every way to pick <c>min</c> to <c>max</c> of the candidates, the smallest picks first, each as a list: for a pickMany in the
    /// candidates' order (a subset), for an order in every sequence. Picks are told apart by where they stand among the candidates.
    /// Lazy, and no call is nested however long the pick; a candidate looked at or given is one step of the action.
    /// </summary>
    private static IEnumerable<object?> Picks(ParamDomain d)
    {
        var (items, ordered) = (d.Candidates, d.Def.Kind == ParamKind.Order);
        var picked = new List<int>();
        var used = new bool[items.Count];
        var low = 0; // every candidate before this one is picked
        for (var size = (int)d.Min; size <= d.Max; size++)
        {
            if (size == 0) yield return new List<object?>();
            for (var next = 0; size > 0;)
            {
                for (next = Math.Max(next, low); next < items.Count && used[next]; next++)
                {
                    d.Tick(1);
                    if (next == low) low++;
                }
                // a subset is only taken further while enough candidates are left to fill it
                if (picked.Count < size && next < items.Count && (ordered || items.Count - next >= size - picked.Count))
                {
                    d.Tick(1);
                    picked.Add(next);
                    used[next] = true;
                    if (picked.Count == size)
                    {
                        d.Tick(size);
                        yield return picked.Select(i => items[i]).ToList();
                    }
                    next = ordered ? 0 : next + 1;
                }
                else if (picked.Count == 0) break;
                else
                {
                    next = picked[^1] + 1;
                    used[next - 1] = false;
                    low = Math.Min(low, next - 1);
                    picked.RemoveAt(picked.Count - 1);
                }
            }
        }
    }

    /// <summary>A random value for a bot, in bound form; false when the domain is empty.</summary>
    public static bool TryRandom(ParamDomain d, Func<ulong, ulong> below, GameState state, out object? value)
    {
        value = null;
        if (d.IsEmpty) return false;
        switch (d.Def.Kind)
        {
            case ParamKind.Order when d.Route is not null:
                return d.Route.TryRandom(below, out value);
            case ParamKind.Amounts:
                return d.Amounts!.TryRandom(below, out value);
            case ParamKind.Pick:
                value = d.Candidates[(int)below((ulong)d.Candidates.Count)];
                return true;
            case ParamKind.PickMany or ParamKind.Order:
                var pool = Enumerable.Range(0, d.Candidates.Count).ToArray();
                var size = (int)(d.Min + (long)below((ulong)(d.Max - d.Min + 1)));
                for (var i = 0; i < size; i++)
                {
                    var j = i + (int)below((ulong)(pool.Length - i));
                    (pool[i], pool[j]) = (pool[j], pool[i]);
                }
                var drawn = pool.Take(size);
                value = (d.Def.Kind == ParamKind.PickMany ? drawn.Order() : drawn).Select(i => d.Candidates[i]).ToList();
                return true;
            case ParamKind.Number:
                value = d.Min + (long)below((ulong)(d.Max - d.Min + 1));
                return true;
            default:
                if (d.Words is { } words) { value = words[(int)below((ulong)words.Count)]; return true; }
                var cap = Math.Max(1, d.Def.MaxLength);
                var length = Math.Min(3 + (int)below(6), cap);
                var letters = new char[length];
                for (var i = 0; i < length; i++) letters[i] = (char)('a' + below(26));
                // a word that names a player or component is refused; step the last letter on until it does not
                for (var tries = 0; tries < 26 && (state.PlayerById.ContainsKey(new string(letters)) || state.Components.ContainsKey(new string(letters))); tries++)
                    letters[^1] = (char)('a' + (letters[^1] - 'a' + 1) % 26);
                value = new string(letters);
                return true;
        }
    }
}
