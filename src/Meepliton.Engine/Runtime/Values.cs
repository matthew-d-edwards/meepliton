using System.Globalization;

namespace Meepliton.Engine;

/// <summary>A reference to a zone. Zone references cannot be stored in variables.</summary>
internal sealed record ZoneRef(string Key);

/// <summary>A reference to a board; only meaningful as an argument to the board functions.</summary>
internal sealed record BoardRef(string Id);

/// <summary>A rule error: the action is rejected with this message and state is unchanged.</summary>
internal class RuleException(string message) : Exception(message);

/// <summary>A resource limit was exceeded while running rules.</summary>
internal sealed class RuleLimitException(string message) : RuleException(message);

/// <summary>Operations on runtime values: null, bool, long, string, list (<see cref="List{T}"/>) and <see cref="ZoneRef"/>.</summary>
internal static class Values
{
    public static bool Equal(object? a, object? b)
    {
        switch (a)
        {
            case null: return b is null;
            case bool x: return b is bool bb && x == bb;
            case long x: return b is long ll && x == ll;
            case string x: return b is string ss && string.Equals(x, ss, StringComparison.Ordinal);
            case ZoneRef x: return b is ZoneRef zz && x.Key == zz.Key;
            case BoardRef x: return b is BoardRef bd && x.Id == bd.Id;
            case List<object?> x:
                if (b is not List<object?> y || x.Count != y.Count) return false;
                for (var i = 0; i < x.Count; i++)
                    if (!Equal(x[i], y[i])) return false;
                return true;
            default: return false;
        }
    }

    /// <summary>Text form used by <c>str</c>, <c>+</c> with a string, and <c>log</c>.</summary>
    public static string Str(object? v) => v switch
    {
        null => "",
        bool b => b ? "true" : "false",
        long n => n.ToString(CultureInfo.InvariantCulture),
        string s => s,
        ZoneRef z => "zone " + z.Key,
        BoardRef b => "board " + b.Id,
        List<object?> l => "[" + string.Join(", ", l.Select(Str)) + "]",
        _ => v.ToString() ?? "",
    };

    public static string TypeName(object? v) => v switch
    {
        null => "nothing",
        bool => "a true/false value",
        long => "a number",
        string => "text",
        ZoneRef => "a zone",
        BoardRef => "a board",
        List<object?> => "a list",
        _ => "a value",
    };

    /// <summary>True for values that may be stored in a game variable (no zones or boards).</summary>
    public static bool IsStorable(object? v) => v switch
    {
        null or bool or long or string => true,
        List<object?> l => l.All(IsStorable),
        _ => false,
    };

    /// <summary>The components of a zone (bottom to top) or the items of a list.</summary>
    public static List<object?> AsList(GameState state, object? v)
    {
        switch (v)
        {
            case List<object?> l: return l;
            case ZoneRef z:
                var ids = state.Zones[z.Key];
                var list = new List<object?>(ids.Count);
                foreach (var id in ids) list.Add(id);
                return list;
            default:
                throw new RuleException($"Expected a list or zone, not {Values.TypeName(v)}.");
        }
    }
}

/// <summary>Lexical scope for local variables, lambda parameters and action parameters.</summary>
internal sealed class Scope(Scope? parent)
{
    private Dictionary<string, object?>? _vars;

    public Scope? Parent { get; } = parent;

    public void Declare(string name, object? value) => (_vars ??= new Dictionary<string, object?>())[name] = value;

    public bool TryGet(string name, out object? value)
    {
        for (var s = this; s is not null; s = s.Parent)
            if (s._vars is not null && s._vars.TryGetValue(name, out value)) return true;
        value = null;
        return false;
    }

    public bool TrySet(string name, object? value)
    {
        for (var s = this; s is not null; s = s.Parent)
            if (s._vars is not null && s._vars.ContainsKey(name))
            {
                s._vars[name] = value;
                return true;
            }
        return false;
    }
}

/// <summary>Counts interpreter steps and wall-clock time for one action.</summary>
internal sealed class Budget
{
    private readonly EngineLimits _limits;
    private readonly long _startTicks = System.Diagnostics.Stopwatch.GetTimestamp();
    private long _steps;

    public Budget(EngineLimits limits) => _limits = limits;

    public EngineLimits Limits => _limits;
    public int PhaseChanges { get; private set; }

    public void Tick(int units = 1)
    {
        var before = _steps;
        _steps += units;
        if (_steps > _limits.MaxSteps)
            throw new RuleLimitException($"Rule limit exceeded: more than {_limits.MaxSteps:N0} steps in one action.");
        if ((_steps >> 10) != (before >> 10) &&
            System.Diagnostics.Stopwatch.GetElapsedTime(_startTicks) > _limits.MaxWallClock)
            throw new RuleLimitException($"Rule limit exceeded: the action took longer than {_limits.MaxWallClock.TotalMilliseconds:N0} ms.");
    }

    public void CountPhaseChange()
    {
        if (++PhaseChanges > _limits.MaxPhaseChanges)
            throw new RuleLimitException($"Rule limit exceeded: more than {_limits.MaxPhaseChanges} phase changes without player input.");
    }
}
