using System.Globalization;

namespace Meepliton.Engine;

/// <summary>
/// What an <c>amounts</c> parameter may be right now (format reference, 30): the kinds, how many of each kind may be given, and
/// what the numbers may add up to.
/// </summary>
internal sealed class AmountDomain
{
    /// <summary>The most of one kind that may ever be asked for.</summary>
    public const long MaxOfOneKind = 1_000_000;

    public required List<object?> Keys { get; init; }
    public required long[] Min { get; init; }
    public required long[] Max { get; init; }

    /// <summary>The smallest total that can be given: the declared one, or the sum of the smallest amounts when that is more.</summary>
    public long TotalMin { get; init; }

    /// <summary>The largest total that can be given: the declared one, or the sum of the largest amounts when that is less.</summary>
    public long TotalMax { get; init; }

    public bool IsEmpty => TotalMin > TotalMax || Enumerable.Range(0, Keys.Count).Any(i => Min[i] > Max[i]);

    public static AmountDomain Build(ActionParamDef p, IRuleEvaluator evaluator, GameState state, Budget budget, Scope scope)
    {
        var keys = Values.AsList(state, evaluator.Evaluate(p.From!.Node, scope));
        budget.Tick(keys.Count);
        if (keys.Count > budget.Limits.MaxAmountKinds)
            throw new RuleException($"'{p.Label}' offers {keys.Count} kinds; the most is {budget.Limits.MaxAmountKinds}.");
        for (var i = 0; i < keys.Count; i++)
        {
            if (keys[i] is not (string or long) || (keys[i] is string id && state.Components.ContainsKey(id)))
                throw new RuleException($"The kinds of '{p.Label}' must be text or numbers (not pieces or places), but one is {Values.TypeName(keys[i])}.");
            for (var j = 0; j < i; j++)
                if (KeyText(keys[j]) == KeyText(keys[i])) throw new RuleException($"The kinds of '{p.Label}' name '{KeyText(keys[i])}' twice.");
        }

        // One amount for a kind: a lambda is asked for each kind, anything else is worked out once and holds for all of them.
        long[] Each(CompiledExpr? expr, string what, long? otherwise)
        {
            var result = new long[keys.Count];
            if (expr is null)
            {
                Array.Fill(result, otherwise ?? throw new RuleException($"'{p.Label}' needs an 'each' or a 'max'."));
                return result;
            }
            long Whole(object? v) => v as long? ?? throw new RuleException($"The {what} of '{p.Label}' must be a whole number.");
            if (expr.Node is LambdaExpr lambda)
            {
                var inner = new Scope(scope);
                for (var i = 0; i < keys.Count; i++)
                {
                    inner.Declare(lambda.Param, keys[i]);
                    result[i] = Whole(evaluator.Evaluate(lambda.Body, inner));
                }
            }
            else Array.Fill(result, Whole(evaluator.Evaluate(expr.Node, scope)));
            return result;
        }
        long? One(CompiledExpr? expr, string what) =>
            expr is null ? null : evaluator.Evaluate(expr.Node, scope) as long? ?? throw new RuleException($"The {what} of '{p.Label}' must be a whole number.");

        var totalMin = One(p.Min, "min");
        var totalMax = One(p.Max, "max");
        var min = Each(p.EachMin, "least of a kind", 0);
        var max = Each(p.EachMax, "most of a kind", totalMax);
        long least = 0, most = 0;
        for (var i = 0; i < keys.Count; i++)
        {
            min[i] = Math.Max(min[i], 0);
            if (max[i] > MaxOfOneKind) throw new RuleException($"'{p.Label}' allows more than {MaxOfOneKind:N0} of one kind.");
            least += min[i];
            most += Math.Max(max[i], 0);
        }
        return new AmountDomain
        {
            Keys = keys, Min = min, Max = max,
            TotalMin = Math.Max(totalMin ?? 0, least), TotalMax = Math.Min(totalMax ?? most, most),
        };
    }

    /// <summary>A kind as it is written as the name of a JSON property: text as it is, a number in digits.</summary>
    public static string KeyText(object? key) => key is long n ? n.ToString(CultureInfo.InvariantCulture) : (string)key!;

    // ---- checking what a player sent ----

    /// <summary>Checks the amounts and gives the map rules will see: every kind, with 0 for those left out.</summary>
    public bool TryBind(string label, object? supplied, out object? bound, out string message)
    {
        bound = null;
        message = "";
        if (supplied is not MapValue given) { message = $"Give an amount for each kind of '{label}', like {{ \"wood\": 2 }}."; return false; }
        var amounts = new long[Keys.Count];
        foreach (var (key, value) in given.Entries)
        {
            var at = Keys.FindIndex(k => KeyText(k) == KeyText(key));
            if (at < 0) { message = $"'{KeyText(key)}' is not one of the kinds of '{label}'."; return false; }
            if (value is not long n) { message = $"The amount of '{KeyText(key)}' must be a whole number."; return false; }
            amounts[at] = n;
        }
        if (TotalMin > TotalMax) { message = $"There is nothing to choose for '{label}'."; return false; }
        long total = 0;
        for (var i = 0; i < Keys.Count; i++)
        {
            if (amounts[i] < Min[i] || amounts[i] > Max[i])
            {
                message = Min[i] > Max[i] ? $"There is no amount of '{KeyText(Keys[i])}' to choose for '{label}'."
                    : $"'{label}' takes from {Min[i]} to {Max[i]} of '{KeyText(Keys[i])}'.";
                return false;
            }
            total += amounts[i];
        }
        if (total < TotalMin || total > TotalMax)
        {
            message = TotalMin == TotalMax ? $"'{label}' must add up to exactly {TotalMin}." : $"'{label}' must add up to between {TotalMin} and {TotalMax}.";
            return false;
        }
        bound = ToMap(amounts);
        return true;
    }

    private MapValue ToMap(long[] amounts)
    {
        var map = MapValue.Empty;
        for (var i = 0; i < Keys.Count; i++) map = map.Put(Keys[i], amounts[i]);
        return map;
    }

    // ---- producing amounts ----

    /// <summary>Every allowed set of amounts, the smallest amounts of the first kinds first. Lazy.</summary>
    public IEnumerable<object?> All()
    {
        if (IsEmpty) yield break;
        var amounts = new long[Keys.Count];
        // what the kinds after position i can still add at least and at most
        var restMin = new long[Keys.Count + 1];
        var restMax = new long[Keys.Count + 1];
        for (var i = Keys.Count - 1; i >= 0; i--)
        {
            restMin[i] = restMin[i + 1] + Min[i];
            restMax[i] = restMax[i + 1] + Max[i];
        }
        foreach (var done in Fill(0, 0)) yield return done;

        IEnumerable<object?> Fill(int at, long sum)
        {
            if (at == Keys.Count)
            {
                yield return ToMap(amounts);
                yield break;
            }
            var lo = Math.Max(Min[at], TotalMin - sum - restMax[at + 1]);
            var hi = Math.Min(Max[at], TotalMax - sum - restMin[at + 1]);
            for (var n = lo; n <= hi; n++)
            {
                amounts[at] = n;
                foreach (var done in Fill(at + 1, sum + n)) yield return done;
            }
        }
    }

    /// <summary>
    /// Amounts for a bot: a total drawn evenly from the totals that are possible, then handed out one unit at a time to a kind
    /// drawn evenly from those that can still take one. Every kind is treated alike, whatever its position.
    /// </summary>
    public bool TryRandom(Func<ulong, ulong> below, out object? value)
    {
        value = null;
        if (IsEmpty) return false;
        var amounts = (long[])Min.Clone();
        var left = TotalMin + (long)below((ulong)(TotalMax - TotalMin + 1)) - amounts.Sum();
        var unit = Math.Max(1, left / 1_000); // very large totals are handed out in lumps, so the work stays bounded
        while (left > 0)
        {
            var open = new List<int>();
            for (var i = 0; i < Keys.Count; i++)
                if (amounts[i] < Max[i]) open.Add(i);
            if (open.Count == 0) return false;
            var at = open[(int)below((ulong)open.Count)];
            var add = Math.Min(Math.Min(unit, left), Max[at] - amounts[at]);
            amounts[at] += add;
            left -= add;
        }
        value = ToMap(amounts);
        return true;
    }
}
