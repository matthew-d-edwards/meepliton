namespace Meepliton.Engine;

/// <summary>
/// Clocks (format reference, 15.3). The engine never reads a clock: the host gives the current time to <c>Apply</c>, which
/// the state remembers. Timers and the phase's time limit are stored as due times; the built-in <c>$tick</c> action fires
/// whatever has run out, earliest first, and runs steps 3 to 6 after each. Every other action does the same before it is looked at
/// (see <c>FireDueFirst</c>), so nobody acts on a game whose deadline has already passed.
/// </summary>
internal sealed partial class EvaluationCycle
{
    /// <summary>The built-in action that fires what has run out. Any seated player may send it; it is refused when nothing is due.</summary>
    public const string TickAction = "$tick";

    /// <summary>Why the last check refused the action (kept so the trace can say where the refusing rule is written).</summary>
    private Refusal? _refusal;

    /// <summary>What is running now (a rule, an action, a phase script), so the game can say what ended it.</summary>
    private string _running = "setup";

    private readonly record struct Due(bool IsPhase, string Name, long At, string? Prompt = null);

    /// <summary>Processes <c>$tick</c>: fires every timer and phase limit that has run out, one at a time.</summary>
    private string? Tick(string playerId)
    {
        if (state.IsOver) return "The game is over.";
        if (!state.PlayerById.ContainsKey(playerId)) return "You are not a player in this game.";
        if (NextDue() is null)
        {
            trace?.Add("check", "refused", "Nothing has run out yet, so the clock check changed nothing.");
            return "Nothing is due yet.";
        }
        trace?.Add("check", "tick", $"{NameOf(playerId)} checked the clock: something has run out.");
        FireAllDue();
        state.Turn++;
        return null;
    }

    /// <summary>True when something has run out as of the time the game was last told.</summary>
    public bool AnythingDue => !state.IsOver && NextDue() is not null;

    /// <summary>True when this action found that something had run out and fired it before the action itself was looked at.</summary>
    public bool ClockFired => AfterClock is not null;

    /// <summary>The game as it stood once what had run out was dealt with and before the action itself was looked at; null when nothing had.</summary>
    public GameState? AfterClock { get; private set; }

    /// <summary>
    /// Before any other action of a seated player: fires what has run out by the time the action arrived, exactly as <c>$tick</c>
    /// would, so the action is judged against the game as it stands after the deadline. Without this a player whose time was up
    /// could go on moving until somebody's clock check landed. When the action is then refused, nothing is kept (the caller drops
    /// the working copy) and the next clock check or action fires the same things again.
    /// </summary>
    private void FireDueFirst(string playerId)
    {
        if (!state.PlayerById.ContainsKey(playerId) || !AnythingDue) return;
        trace?.Add("check", "tick", "Something had run out by the time this action arrived, so that was dealt with first.");
        FireAllDue();
        AfterClock = state.Clone();
    }

    /// <summary>Fires everything that has run out, earliest first, with steps 3 to 6 after each.</summary>
    private void FireAllDue()
    {
        for (var fired = 0; NextDue() is { } due; fired++)
        {
            if (fired >= budget.Limits.MaxTimerFirings)
                throw new RuleLimitException($"Rule limit exceeded: more than {budget.Limits.MaxTimerFirings} timers ran out at once.");
            Fire(due);
            Run();
            if (state.IsOver) break;
        }
    }

    /// <summary>The earliest thing that has run out as of the time the game was last told: the phase limit first on a tie, then timers by name.</summary>
    private Due? NextDue()
    {
        if (state.Now is not { } now) return null;
        Due? best = state.PhaseDue is { } pd && pd <= now ? new Due(true, "", pd) : null;
        foreach (var (name, timer) in state.Timers.OrderBy(kv => kv.Key, StringComparer.Ordinal))
            if (timer.Due <= now && (best is null || timer.Due < best.Value.At)) best = new Due(false, name, timer.Due);
        foreach (var prompt in state.Prompts)
            if (prompt.DueAt is { } at && at <= now && (best is null || at < best.Value.At)) best = new Due(false, "", at, prompt.Id);
        return best;
    }

    private void Fire(Due due)
    {
        _watchDirty = true;
        if (due.Prompt is not null)
        {
            FirePromptTimeout(due.Prompt);
            return;
        }
        if (!due.IsPhase)
        {
            state.Timers.Remove(due.Name);
            trace?.Add("do", "timer", $"Timer '{due.Name}' ran out.");
            state.Events.Enqueue(new TimerFired(due.Name));
            return;
        }
        var phase = model.PhaseById[state.Phase];
        state.PhaseDue = null; // step 6 starts the clock again unless the phase changes
        trace?.Add("do", "timeout", $"The time limit of phase '{phase.Label}' ran out.", path: PhasePath(phase) + ".timeLimit");
        if (phase.Simultaneous) ResolveSubmissions(phase);
        _running = $"time limit of phase '{phase.Id}'";
        if (state.Hold is not null)
        {
            // The player already did their move and only had to say "End turn": time running out says it for them.
            trace?.Add("do", "timeout", "The time ran out while the turn was waiting to be ended, so it ended.", path: PhasePath(phase) + ".timeLimit");
            ApplyHold();
            return;
        }
        Fire(RuleDef.Timeout, phase, timeLimit: true);
    }

    /// <summary>
    /// Step 6: a phase with a <c>timeLimit</c> gets its clock when it becomes current and again whenever the players who may
    /// act change; a phase without one has none. A limit that gives nothing means no limit.
    /// </summary>
    private void StartPhaseClock()
    {
        var phase = model.PhaseById[state.Phase];
        if (phase.TimeLimit is null)
        {
            state.PhaseDue = null;
            state.PhaseActive = [];
            return;
        }
        var active = ActivePlayers().OrderBy(id => id, StringComparer.Ordinal).ToList();
        if (state.PhaseDue is not null && state.PhaseActive.SequenceEqual(active)) return;

        var seconds = Evaluator(null, allowRandom: false).Evaluate(phase.TimeLimit.Node, new Scope(null));
        state.PhaseActive = active;
        if (seconds is null)
        {
            state.PhaseDue = null;
            return;
        }
        if (seconds is not long n || n < Commands.MinTimerSeconds || n > Commands.MaxTimerSeconds)
            throw new RuleException($"The time limit of phase '{phase.Label}' must be a whole number of seconds from {Commands.MinTimerSeconds} to {Commands.MaxTimerSeconds:N0} (or nothing for no limit).");
        if (state.Now is not { } now)
            throw new RuleException($"Phase '{phase.Label}' has a time limit, so the host must tell the engine the current time (Apply and CreateInitialState take it).");
        state.PhaseDue = now + n * 1000;
        trace?.Add("finish", "clock", $"Phase '{phase.Label}' has {n} second(s) before its time limit runs out.", path: PhasePath(phase) + ".timeLimit");
    }
}
