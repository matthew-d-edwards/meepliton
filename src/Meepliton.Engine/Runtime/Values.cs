using System.Globalization;

namespace Meepliton.Engine;

/// <summary>A reference to a zone or board space. Zone references cannot be stored in variables.</summary>
internal sealed record ZoneRef(string Key);

/// <summary>A reference to a board link (which is a place only when the board or the link says so). <c>Board</c> is the board's key.</summary>
internal sealed record LinkRef(string Board, string Id)
{
    /// <summary>The zone key the link has when it is a place.</summary>
    public string Key => BoardDef.LinkKey(Board, Id);
}

/// <summary>A reference to a board by its key (<c>map</c>, or <c>mat|player</c>), only meaningful as an argument to the board functions.</summary>
internal sealed record BoardRef(string Key);

/// <summary>A rule error: the action is rejected with this message and state is unchanged.</summary>
internal class RuleException(string message) : Exception(message);

/// <summary>A resource limit was exceeded while running rules.</summary>
internal sealed class RuleLimitException(string message) : RuleException(message);

/// <summary>The game was left where nothing can ever happen again: nobody may act and nothing is waiting (format reference, 13.5).</summary>
internal sealed class StuckException(string message) : RuleException(message);

/// <summary>Guards the recursive evaluators: hostile or accidental nesting ends in a rule error instead of a stack overflow.</summary>
internal static class StackGuard
{
    public static void Check()
    {
        if (!System.Runtime.CompilerServices.RuntimeHelpers.TryEnsureSufficientExecutionStack())
            throw new RuleLimitException("Rule limit exceeded: the rules are nested too deeply to run.");
    }
}

/// <summary>Operations on runtime values: null, bool, long, string, list (<see cref="List{T}"/>), <see cref="MapValue"/> and <see cref="ZoneRef"/>.</summary>
internal static class Values
{
    public static bool Equal(object? a, object? b)
    {
        StackGuard.Check();
        switch (a)
        {
            case null: return b is null;
            case bool x: return b is bool bb && x == bb;
            case long x: return b is long ll && x == ll;
            case string x: return b is string ss && string.Equals(x, ss, StringComparison.Ordinal);
            case ZoneRef x: return b is ZoneRef zz && x.Key == zz.Key;
            case LinkRef x: return b is LinkRef ll2 && x == ll2;
            case BoardRef x: return b is BoardRef bb2 && x == bb2;
            case MapValue x:
                if (b is not MapValue m || x.Count != m.Count) return false;
                for (var i = 0; i < x.Count; i++)
                    if (!Equal(x.Entries[i].Key, m.Entries[i].Key) || !Equal(x.Entries[i].Value, m.Entries[i].Value)) return false;
                return true;
            case List<object?> x:
                if (b is not List<object?> y || x.Count != y.Count) return false;
                for (var i = 0; i < x.Count; i++)
                    if (!Equal(x[i], y[i])) return false;
                return true;
            default: return false;
        }
    }

    /// <summary>The value for a zone key: a board space or link when it is one, otherwise a plain zone.</summary>
    public static object FromKey(GameModel model, GameState state, string key) =>
        state.PlaceOf(model, key) is { Link: { } link } place
            ? new LinkRef(place.Board.Key, link.Id)
            : new ZoneRef(key);

    /// <summary>How a value travels in an action envelope: zones, spaces and links are written as their key.</summary>
    public static object? Wire(object? v)
    {
        StackGuard.Check();
        return v switch
        {
            ZoneRef z => z.Key,
            LinkRef l => l.Key,
            List<object?> list => list.Select(Wire).ToList(),
            _ => v,
        };
    }

    /// <summary>Text form used by <c>str</c>, <c>+</c> with a string, and <c>log</c>.</summary>
    public static string Str(object? v) => StrChecked(v);

    private static string StrChecked(object? v)
    {
        StackGuard.Check();
        return v switch
        {
        null => "",
        bool b => b ? "true" : "false",
        long n => n.ToString(CultureInfo.InvariantCulture),
        string s => s,
        ZoneRef z => "zone " + z.Key,
        LinkRef l => "link " + l.Id,
        BoardRef b => "board " + b.Key,
        List<object?> l => "[" + string.Join(", ", l.Select(Str)) + "]",
        MapValue m => "{" + string.Join(", ", m.Entries.Select(e => Str(e.Key) + ": " + Str(e.Value))) + "}",
        _ => v.ToString() ?? "",
        };
    }

    public static string TypeName(object? v) => v switch
    {
        null => "nothing",
        bool => "a true/false value",
        long => "a number",
        string => "text",
        ZoneRef => "a zone",
        LinkRef => "a link",
        BoardRef => "a board",
        List<object?> => "a list",
        MapValue => "a map",
        _ => "a value",
    };

    /// <summary>True for values that may be stored in a game variable (no zones or boards).</summary>
    public static bool IsStorable(object? v) => IsStorable(v, 0);

    /// <summary>Stored values may nest this deep, so everything that later walks state stays well inside the stack.</summary>
    public const int MaxStoredDepth = 16;

    private static bool IsStorable(object? v, int depth)
    {
        if (depth > MaxStoredDepth) throw new RuleLimitException($"Rule limit exceeded: a stored list or map is nested more than {MaxStoredDepth} deep.");
        return v switch
        {
            null or bool or long or string => true,
            List<object?> l => l.All(x => IsStorable(x, depth + 1)),
            MapValue m => m.Entries.All(e => IsStorable(e.Value, depth + 1)),
            _ => false,
        };
    }

    private static List<object?> Pieces(GameState state, string key)
    {
        var ids = state.Zone(key);
        var list = new List<object?>(ids.Count);
        foreach (var id in ids) list.Add(id);
        return list;
    }

    /// <summary>The components of a zone (bottom to top) or the items of a list.</summary>
    public static List<object?> AsList(GameState state, object? v)
    {
        switch (v)
        {
            case List<object?> l: return l;
            case ZoneRef z: return Pieces(state, z.Key);
            case LinkRef l when state.Zones.ContainsKey(l.Key): return Pieces(state, l.Key);
            case LinkRef:
                throw new RuleException("That link is not a place, so nothing can be on it (set linkPlaces on the board).");
            default:
                throw new RuleException($"Expected a list or zone, not {Values.TypeName(v)}.");
        }
    }
}

/// <summary>
/// Lexical scope for local variables, lambda parameters and action parameters. The first three names are kept in fields,
/// so the usual scope (a lambda parameter, a function's parameters) never allocates a dictionary.
/// </summary>
internal sealed class Scope(Scope? parent)
{
    private string? _n0, _n1, _n2;
    private object? _v0, _v1, _v2;
    private Dictionary<string, object?>? _more;

    public Scope? Parent { get; } = parent;

    public void Declare(string name, object? value)
    {
        if (_n0 is null || _n0 == name) { _n0 = name; _v0 = value; }
        else if (_n1 is null || _n1 == name) { _n1 = name; _v1 = value; }
        else if (_n2 is null || _n2 == name) { _n2 = name; _v2 = value; }
        else (_more ??= new Dictionary<string, object?>())[name] = value;
    }

    public bool TryGet(string name, out object? value)
    {
        for (var s = this; s is not null; s = s.Parent)
        {
            if (s._n0 is null) continue;
            if (s._n0 == name) { value = s._v0; return true; }
            if (s._n1 == name) { value = s._v1; return true; }
            if (s._n2 == name) { value = s._v2; return true; }
            if (s._more is not null && s._more.TryGetValue(name, out value)) return true;
        }
        value = null;
        return false;
    }

    public bool TrySet(string name, object? value)
    {
        for (var s = this; s is not null; s = s.Parent)
        {
            if (s._n0 is null) continue;
            if (s._n0 == name) { s._v0 = value; return true; }
            if (s._n1 == name) { s._v1 = value; return true; }
            if (s._n2 == name) { s._v2 = value; return true; }
            if (s._more is not null && s._more.ContainsKey(name))
            {
                s._more[name] = value;
                return true;
            }
        }
        return false;
    }
}

/// <summary>
/// Counts interpreter steps for one action. Steps are the only measure: the engine never reads a clock to decide a rule outcome
/// (format reference, 24.2), so the same state and action end the same way on every machine.
/// </summary>
internal sealed class Budget
{
    private readonly EngineLimits _limits;
    private long _steps;

    private long _ceiling;
    private string? _capMessage;

    public Budget(EngineLimits limits)
    {
        _limits = limits;
        _ceiling = limits.MaxSteps;
    }

    /// <summary>
    /// Starts a stretch of work with a smaller allowance of its own (a watched expression): going over it ends the action with
    /// <paramref name="message"/>. The steps still count towards the action's total.
    /// </summary>
    public void BeginCap(int steps, string message)
    {
        _capMessage = message;
        _ceiling = Math.Min(_limits.MaxSteps, _steps + steps);
    }

    public void EndCap()
    {
        _capMessage = null;
        _ceiling = _limits.MaxSteps;
    }

    public EngineLimits Limits => _limits;

    /// <summary>True while <c>canAct</c> is looking for a move, so a requirement cannot ask it again.</summary>
    public bool Probing { get; set; }

    /// <summary>Steps taken so far.</summary>
    public long Steps => _steps;

    /// <summary>True once the allowance of steps is used up: whatever is asked after that fails.</summary>
    public bool Exhausted => _steps > _limits.MaxSteps;
    public int PhaseChanges { get; private set; }
    public int TriggeredFirings { get; private set; }
    public int StandingFirings { get; private set; }

    private int _callDepth;

    /// <summary>Nested function, derived-variable and procedure calls are capped so a mistake cannot exhaust the stack.</summary>
    public const int MaxCallDepth = 64;

    public void EnterCall()
    {
        if (++_callDepth > MaxCallDepth)
            throw new RuleLimitException($"Rule limit exceeded: calls are nested more than {MaxCallDepth} deep.");
    }

    public void ExitCall() => _callDepth--;

    public void CountTriggeredFiring()
    {
        if (++TriggeredFirings > _limits.MaxTriggeredFirings)
            throw new RuleLimitException($"Rule limit exceeded: more than {_limits.MaxTriggeredFirings} triggered rules fired in one action.");
    }

    public void CountStandingFiring()
    {
        if (++StandingFirings > _limits.MaxStandingFirings)
            throw new RuleLimitException(
                $"Rule limit exceeded: standing rules fired more than {_limits.MaxStandingFirings} times in one action (a standing rule must make its own condition false).");
    }

    public void Tick(int units = 1)
    {
        _steps += units;
        if (_steps > _ceiling)
            throw new RuleLimitException(_capMessage is not null && _steps <= _limits.MaxSteps
                ? _capMessage
                : $"Rule limit exceeded: more than {_limits.MaxSteps:N0} steps in one action.");
    }

    public void CountPhaseChange()
    {
        if (++PhaseChanges > _limits.MaxPhaseChanges)
            throw new RuleLimitException($"Rule limit exceeded: more than {_limits.MaxPhaseChanges} phase changes without player input.");
    }
}
