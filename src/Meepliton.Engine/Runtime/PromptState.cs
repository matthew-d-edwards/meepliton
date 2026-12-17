namespace Meepliton.Engine;

/// <summary>An action held until its question is answered (format reference, 20.5): which action and the parameters as they were chosen.</summary>
internal sealed record HeldAction(string Action, IReadOnlyDictionary<string, object?> Params);

/// <summary>
/// A question that is open for one player. <see cref="Text"/> was worked out when it was asked. <see cref="Args"/> are the values
/// <c>prompt(...)</c> handed over, by the prompt's parameter names, as they are stored (places as keys).
/// </summary>
internal sealed record PromptInstance(
    string Id, string PromptId, string Player, IReadOnlyDictionary<string, object?> Args, string Text, bool Blocks, bool Public,
    long? DueAt = null, HeldAction? Held = null)
{
    /// <summary>The built-in yes/no question that holds an action (<c>confirm</c>).</summary>
    public const string Confirm = "$confirm";

    /// <summary>The built-in "End turn" / "Take back" question while a change of turn is held.</summary>
    public const string EndTurn = "$endTurn";

    public bool IsBuiltIn => PromptId.StartsWith('$');
}

/// <summary>
/// The change of turn a manual-end phase is holding (format reference, 20.3): who becomes the current player, the phase change, or
/// the end of the game, applied in that order when the player says "End turn".
/// </summary>
internal sealed class TurnHold
{
    /// <summary>The player whose turn is being finished (the one who may say "End turn").</summary>
    public required string Player { get; init; }

    /// <summary>The open question that waits for "End turn"; null before it is asked.</summary>
    public string? PromptId { get; set; }

    public bool HasCurrent { get; set; }
    public string? Current { get; set; }
    public PhaseChange? Phase { get; set; }
    public List<string>? Winners { get; set; }

    public TurnHold Clone() => new() { Player = Player, PromptId = PromptId, HasCurrent = HasCurrent, Current = Current, Phase = Phase, Winners = Winners is null ? null : [.. Winners] };
}

/// <summary>A saved state a player can go back to (format reference, 20.2): the state as JSON without the definition and without undo marks.</summary>
/// <param name="Label">What the actor was doing, in the words the actor sees ("Play 7♠").</param>
/// <param name="PublicLabel">The same without anything only the actor may know ("Play card"); used in the shared log.</param>
internal sealed record Checkpoint(string Label, string PublicLabel, byte[] Snapshot);

/// <summary>The marks of one player's turn, oldest first.</summary>
internal sealed class UndoLog(string player, List<Checkpoint> marks)
{
    public string Player { get; } = player;
    public List<Checkpoint> Marks { get; } = marks;
}
