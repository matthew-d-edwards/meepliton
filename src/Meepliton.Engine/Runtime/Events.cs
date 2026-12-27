namespace Meepliton.Engine;

/// <summary>Something that happened while rules ran. Triggered rules react to these, in the order they happened.</summary>
internal abstract record GameEvent;

/// <summary>A piece changed place (<c>from</c> and <c>to</c> are zone keys; <c>from</c> is null for a piece that was just created).</summary>
internal sealed record Moved(string Piece, string? From, string? To) : GameEvent;

/// <summary>Whose a value is: the game, a player, a piece or a place (a zone, a space or a link, by its key).</summary>
internal readonly record struct Owner(char Kind, string Id)
{
    public const char Game = 'g', Player = 'p', Piece = 'c', Place = 'z';
    public static readonly Owner TheGame = new(Game, "");
}

/// <summary>A value changed (format reference, 33.1). Only recorded for values some rule watches.</summary>
/// <param name="Old">The value before and <c>New</c> the value after, as stored (a place is its key).</param>
internal sealed record Changed(Owner Owner, string Name, object? Old, object? New) : GameEvent;

/// <summary>The value of a watched expression is no longer what it was when it was last worked out (format reference, 21.2).</summary>
/// <param name="RuleId">The rule that watches it; only that rule reacts.</param>
/// <param name="Player">The player it changed for, when the expression is worked out for each player.</param>
internal sealed record WatchChanged(string RuleId, object? Old, object? New, string? Player = null) : GameEvent;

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
