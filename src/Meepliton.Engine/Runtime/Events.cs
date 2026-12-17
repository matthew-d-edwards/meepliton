namespace Meepliton.Engine;

/// <summary>Something that happened while rules ran. Triggered rules react to these, in the order they happened.</summary>
internal abstract record GameEvent;

/// <summary>A piece changed place (<c>from</c> and <c>to</c> are zone keys; <c>from</c> is null for a piece that was just created).</summary>
internal sealed record Moved(string Piece, string? From, string To) : GameEvent;

/// <summary>A stored variable changed value. <c>Player</c> is set for player variables.</summary>
internal sealed record Changed(string Var, string? Player, object? Old, object? New) : GameEvent;

/// <summary>A changeable value of a piece changed (only recorded for values some rule watches).</summary>
/// <param name="Set">The piece's type.</param>
internal sealed record PieceChanged(string Set, string Piece, string Prop, object? Old, object? New) : GameEvent;

/// <summary>A changeable value of a zone or board space changed (only recorded for values some rule watches).</summary>
/// <param name="Owner">The zone's or board's id.</param>
/// <param name="Key">The place's zone key.</param>
internal sealed record PlaceChanged(string Owner, string Key, string Prop, object? Old, object? New) : GameEvent;

/// <summary>The value of a watched expression is no longer what it was when it was last worked out (format reference, 21.2).</summary>
/// <param name="RuleId">The rule that watches it; only that rule reacts.</param>
internal sealed record WatchChanged(string RuleId, object? Old, object? New) : GameEvent;

/// <summary>An action's effect finished.</summary>
internal sealed record Acted(string Player, string Action) : GameEvent;

/// <summary><c>current</c> changed.</summary>
internal sealed record TurnChanged(string? Previous) : GameEvent;

/// <summary>A phase change requested by <c>goto</c>, <c>enter</c> or <c>leave</c>, applied after the running script finishes.</summary>
/// <param name="Target">The phase to go to or enter; null for <c>leave</c>.</param>
internal sealed record PhaseChange(PhaseChangeKind Kind, string? Target);

internal enum PhaseChangeKind { Goto, Enter, Leave }

/// <summary>An action a player has locked in during a simultaneous phase.</summary>
/// <param name="Params">Parameter values as submitted (scalars; zones and links as keys).</param>
internal sealed record Submission(string Type, IReadOnlyDictionary<string, object?> Params);

/// <summary>A running timer.</summary>
/// <param name="Due">When it runs out (milliseconds since 1970).</param>
/// <param name="Label">What the table shows next to the countdown.</param>
internal sealed record TimerState(long Due, string Label);

/// <summary>A named timer ran out. Rules with <c>on: "timer"</c> react to it.</summary>
internal sealed record TimerFired(string Name) : GameEvent;
