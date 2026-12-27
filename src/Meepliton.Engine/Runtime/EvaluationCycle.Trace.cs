namespace Meepliton.Engine;

/// <summary>The sentences the trace is made of. Nothing here runs when no trace was asked for.</summary>
internal sealed partial class EvaluationCycle
{
    private string NameOf(string playerId) => state.PlayerById.TryGetValue(playerId, out var p) ? p.Name : playerId;

    private string ActionPath(ActionDef action) => $"actions[{IndexOf(model.Actions, action)}]";

    private string PhasePath(PhaseDef phase) => $"phases[{IndexOf(model.Phases, phase)}]";

    private static int IndexOf<T>(IReadOnlyList<T> list, T item)
    {
        for (var i = 0; i < list.Count; i++)
            if (ReferenceEquals(list[i], item)) return i;
        return 0;
    }

    /// <summary>A rejected action: the refusing requirement or check rule when there is one, otherwise the reason as it is.</summary>
    private void TraceRefusal(string rejection)
    {
        if (trace is null) return;
        if (_refusal is { } r)
            trace.Add("check", r.RuleId is null ? "require" : "denied", $"Refused: {r.Message}", r.RuleId, r.Path);
        else
            trace.Add("check", "refused", $"Refused: {rejection}");
    }

    private void TraceAdvance(PhaseChange change, PhaseDef? leaving)
    {
        if (trace is null) return;
        var from = leaving is null ? "the start" : $"'{leaving.Label}'";
        switch (change.Kind)
        {
            case PhaseChangeKind.Goto:
                trace.Add("advance", "goto", $"The game moved from {from} to phase '{LabelOfPhase(change.Target)}'.", path: PhasePathOf(change.Target));
                break;
            case PhaseChangeKind.Enter:
                trace.Add("advance", "enter", $"Phase '{LabelOfPhase(change.Target)}' started on top of {from}.", path: PhasePathOf(change.Target));
                break;
            default:
                trace.Add("advance", "leave", $"Phase {from} ended and the phase beneath it resumed.", path: leaving is null ? null : PhasePath(leaving));
                break;
        }
    }

    private string LabelOfPhase(string? id) => id is not null && model.PhaseById.TryGetValue(id, out var p) ? p.Label : id ?? "";

    private string? PhasePathOf(string? id) => id is not null && model.PhaseById.TryGetValue(id, out var p) ? PhasePath(p) : null;

    private void TraceGameOver()
    {
        if (trace is null) return;
        var winners = state.Winners!;
        trace.Add("finish", "gameOver", winners.Count == 0
            ? "The game ended in a draw."
            : $"The game ended. Winner{(winners.Count == 1 ? "" : "s")}: {string.Join(", ", winners.Select(NameOf))}.");
    }

    /// <summary>What happened, as a clause: "<c>c12</c> moved from Hand to Table".</summary>
    private string EventText(GameEvent ev) => ev switch
    {
        Moved { To: null } m => $"{PieceText(m.Piece)} was removed from {PlaceText(m.From!)}",
        Moved m => m.From is null
            ? $"{PieceText(m.Piece)} was made on {PlaceText(m.To!)}"
            : $"{PieceText(m.Piece)} moved from {PlaceText(m.From)} to {PlaceText(m.To!)}",
        Changed c => (c.Owner.Kind switch
        {
            Owner.Game => $"'{c.Name}'",
            Owner.Player => $"{NameOf(c.Owner.Id)}'s '{c.Name}'",
            Owner.Piece => $"{state.Components[c.Owner.Id].Set} {c.Owner.Id}'s {c.Name}",
            _ => $"{PlaceText(c.Owner.Id)}'s {c.Name}",
        }) + (model.Var(state, c.Owner, c.Name) is { Visibility: not "public" }
            ? " changed" // a value that is not shown to everybody is not spelt out here either
            : $" changed from {Values.Str(c.Old)} to {Values.Str(c.New)}"),
        WatchChanged w => $"the value it watches{(w.Player is null ? "" : $" for {NameOf(w.Player)}")} changed from {Values.Str(w.Old)} to {Values.Str(w.New)}",
        Acted a => $"{NameOf(a.Player)} did '{(model.ActionById.TryGetValue(a.Action, out var action) ? action.Label : a.Action)}'",
        TurnChanged t => t.Previous is null ? "the turn passed to someone" : $"the turn passed on from {NameOf(t.Previous)}",
        TimerFired f => $"timer '{f.Name}' ran out",
        _ => "something happened",
    };

    private string PlaceText(string key)
    {
        var (container, owner) = model.Where(key);
        if (container is not { CountVisibility: not "public" }) // where a piece is on a board that hides its counts is not spelt out
        {
            if (state.PlaceOf(model, key) is { Space: { } space }) return space.Label;
            if (state.PlaceOf(model, key) is { Link: { } link }) return "link " + link.Id;
        }
        var label = container?.Label ?? key;
        return owner is null ? label : $"{label} of {NameOf(owner)}";
    }

    /// <summary>A piece by its look when that can be worked out, otherwise by its id.</summary>
    private string PieceText(string id)
    {
        try
        {
            return new CardAppearance(model, state, budget, null).Of(id).Label is { Length: > 0 } label ? label : id;
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            return id;
        }
    }
}
