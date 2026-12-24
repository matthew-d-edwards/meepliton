namespace Meepliton.Engine;

/// <summary>What the interpreter does when a manual end of turn is waiting to hold a change (format reference, 20.3).</summary>
internal sealed partial class Interpreter
{
    internal Budget Budget => _budget;

    /// <summary>
    /// <c>goto</c>, <c>enter</c> and <c>leave</c>. In a manual-end phase the first one that would change who is active is held, and
    /// every phase change after it, so the turn is handed on in the order the rules asked for it.
    /// </summary>
    internal void RequestPhaseChange(PhaseChange change)
    {
        if (State.HoldingFor is null || (State.Hold is null && !ChangesWhoIsActive(change)))
        {
            State.PendingChange = change;
            return;
        }
        State.Hold ??= new TurnHold { Player = State.HoldingFor };
        State.Hold.Phase = change;
    }

    /// <summary><c>endGame</c>: the end of the game is held like any other handing on of the turn.</summary>
    internal void RequestEndGame(List<string> winners)
    {
        if (State.HoldingFor is null)
        {
            State.Winners = winners;
            State.PendingChange = null;
            return;
        }
        State.Hold ??= new TurnHold { Player = State.HoldingFor };
        State.Hold.Winners ??= winners;
        State.Hold.Phase = null;
    }

    private bool ChangesWhoIsActive(PhaseChange change)
    {
        var target = change.Kind == PhaseChangeKind.Leave ? (State.Stack.Count > 0 ? State.Stack[^1] : null) : change.Target;
        if (target is null || !Model.PhaseById.TryGetValue(target, out var phase)) return false;
        var who = Pure.Evaluate(phase.Active.Node, new Scope(null));
        var ids = who switch { string id => [id], List<object?> list => list.OfType<string>().Distinct().ToList(), _ => [] };
        return !(ids.Count == 1 && ids[0] == State.HoldingFor);
    }
}
