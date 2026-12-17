namespace Meepliton.Engine;

/// <summary>
/// One thing the evaluation cycle did while processing an action (format reference, 17: insight). Entries come in the
/// order things happened.
/// </summary>
/// <param name="Step">Which step of the cycle: "check", "do", "react", "settle", "advance" or "finish".</param>
/// <param name="Kind">What happened within the step, for example "accepted", "refused", "denied", "effect", "submission", "rule", "goto", "gameOver".</param>
/// <param name="Text">A plain sentence for the designer.</param>
/// <param name="RuleId">The rule involved, when there is one.</param>
/// <param name="Path">JSON path in the definition of the rule, action or phase involved, for example <c>rules[2]</c> or <c>actions[0].effect</c>.</param>
public sealed record TraceEntry(string Step, string Kind, string Text, string? RuleId = null, string? Path = null);

/// <summary>
/// Whether one action can be done by one player right now, and if not, the first thing that stops it (<see cref="GameEngine.Explain"/>).
/// </summary>
/// <param name="Action">The action's id.</param>
/// <param name="Label">The action's label.</param>
/// <param name="Available">True when the player has at least one legal way to do it.</param>
/// <param name="Kind">When unavailable: "over", "notInPhase", "notActive", "noCandidates", "require", "denied" or "error". Null when available.</param>
/// <param name="Reason">When unavailable: a plain sentence, usually the failing rule's own message.</param>
/// <param name="Path">JSON path of the failing requirement or check rule, when there is one.</param>
/// <param name="RuleId">The id of the check rule that denied it, when there is one.</param>
/// <param name="Param">For "noCandidates": the label of the parameter that has nothing to choose from.</param>
public sealed record ActionExplanation(
    string Action, string Label, bool Available, string? Kind = null, string? Reason = null, string? Path = null, string? RuleId = null,
    string? Param = null);

/// <summary>Collects <see cref="TraceEntry"/> values while an action is processed. Absent (null) when no trace was asked for.</summary>
internal sealed class TraceSink
{
    private readonly List<TraceEntry> _entries = [];

    public int Count => _entries.Count;

    public IReadOnlyList<TraceEntry> Entries => _entries;

    public void Add(string step, string kind, string text, string? ruleId = null, string? path = null) =>
        _entries.Add(new TraceEntry(step, kind, text, ruleId, path));
}
