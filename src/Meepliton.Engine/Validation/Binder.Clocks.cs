namespace Meepliton.Engine;

/// <summary>Checks of timers and phase time limits (format reference, 15.3).</summary>
internal sealed partial class Binder
{
    private readonly HashSet<string> _startedTimers = [];

    /// <summary>True when some startTimer gives its name as something other than fixed text, so any timer rule might be served.</summary>
    private bool _timerNameUnknown;

    private void CheckPhaseClock(PhaseDef phase)
    {
        if (phase.TimeLimit is { } limit)
        {
            CheckExpr(limit.Node, new RuleContext { Slot = limit.Slot, AllowRandom = false });
            CheckSeconds(limit.Node, limit.Slot, "A time limit");
        }
        if (phase.OnTimeout is { } script) CheckScript(script, new RuleContext { Slot = script.Slot, AllowRandom = true });
    }

    private void CheckSeconds(Expr seconds, Slot slot, string what)
    {
        if (seconds is LiteralExpr { Value: long n } && (n < Commands.MinTimerSeconds || n > Commands.MaxTimerSeconds))
            _bag.Error(slot, seconds, $"{what} must be between {Commands.MinTimerSeconds} second and {Commands.MaxTimerSeconds:N0} seconds (a day), not {n:N0}.");
    }

    private void CheckClockCommand(DoStmt d, RuleContext ctx)
    {
        if (d.Fn is not ("startTimer" or "cancelTimer") || d.Args.Count == 0) return;
        if (d.Args[0] is LiteralExpr { Value: string name })
        {
            if (name.Length is 0 or > Commands.MaxTimerText)
                _bag.Error(ctx.Slot, d, $"{d.Fn}(): a timer's name is text of 1 to {Commands.MaxTimerText} characters.");
            else if (d.Fn == "startTimer") _startedTimers.Add(name);
        }
        else if (d.Fn == "startTimer") _timerNameUnknown = true;
        if (d.Fn == "startTimer" && d.Args.Count > 1) CheckSeconds(d.Args[1], ctx.Slot, "startTimer(): the seconds");
    }

    /// <summary>A rule that waits for a timer nothing starts will never run.</summary>
    private void CheckTimerRules()
    {
        if (_timerNameUnknown) return;
        foreach (var rule in _model.Rules.Concat(_model.PieceRules))
            if (rule.On == "timer" && rule.Timer is not null && !_startedTimers.Contains(rule.Timer))
                _bag.Warning(rule.Path + ".timer", $"No script starts a timer called '{rule.Timer}' (use startTimer(\"{rule.Timer}\", seconds)), so this rule never runs.");
    }
}
