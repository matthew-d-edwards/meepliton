namespace Meepliton.Engine;

/// <summary>One thing a player may answer to a prompt. <paramref name="Do"/> runs with the prompt's arguments, <c>answer</c> and <c>me</c> bound.</summary>
internal sealed record PromptChoiceDef(string Id, string Label, string? Image, CompiledScript? Do);

/// <summary>
/// A question the game puts to a player (format reference, 20.5). It either offers <see cref="Choices"/> or takes one
/// <see cref="Input"/> (a pick of pieces, a number, text; the same kinds as an action parameter, named <c>picked</c>) and then runs <see cref="Do"/>.
/// </summary>
/// <param name="Params">The names of the values <c>prompt(...)</c> hands over, in order; bound in the text, the choices and the scripts.</param>
/// <param name="Blocks">True when nobody else may act until this is answered.</param>
/// <param name="Public">True when the other players are shown what is being asked.</param>
/// <param name="OnTimeoutChoice">A choice id to take for the player when the time limit runs out; or <paramref name="OnTimeout"/> as a script.</param>
internal sealed record PromptDef(
    string Id, IReadOnlyList<string> Params, CompiledExpr Text, CompiledExpr? Show, IReadOnlyList<PromptChoiceDef> Choices, ActionParamDef? Input,
    CompiledScript? Do, bool Blocks, bool Public, CompiledExpr? TimeLimit, string? OnTimeoutChoice, CompiledScript? OnTimeout, CompiledScript? OnEmpty,
    string Path)
{
    public const string InputName = "picked";
}

/// <summary>How a phase lets a player end their own turn (format reference, 20.3).</summary>
/// <param name="Manual">True when a change of turn is held until the player says so.</param>
/// <param name="Anytime">True when "End turn" is offered at any point of the turn, running <paramref name="Do"/>.</param>
/// <param name="Prompt">A designer's prompt used in place of the built-in "End turn" / "Take back" question.</param>
internal sealed record EndTurnDef(bool Manual, bool Anytime, CompiledScript? Do, string? Prompt);
