using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>One choice of a <c>choice</c> option.</summary>
public sealed record OptionChoiceInfo(string Value, string Label);

/// <summary>An option a game declares (format reference, 15.4), as the host sees it when setting up a table.</summary>
/// <param name="Kind">"choice", "number" or "toggle".</param>
/// <param name="Choices">choice only: what may be picked.</param>
/// <param name="Min">number only: the lowest value.</param>
/// <param name="Max">number only: the highest value.</param>
/// <param name="Default">The value used when the host does not choose: text, a whole number, or true/false.</param>
public sealed record OptionInfo(
    string Id, string Label, string Kind, IReadOnlyList<OptionChoiceInfo>? Choices, long? Min, long? Max, JsonElement Default);

/// <summary>What <see cref="GameEngine.ReadSetup"/> finds out about a definition without compiling it.</summary>
/// <param name="Extends">The id of the base game when the definition is an expansion; otherwise null.</param>
/// <param name="Options">The declared options, in order (empty when none, or when they are malformed; see the diagnostics).</param>
public sealed record DefinitionSetup(string? Extends, IReadOnlyList<OptionInfo> Options, IReadOnlyList<Diagnostic> Diagnostics);

/// <summary>The outcome of <see cref="GameEngine.Merge"/>.</summary>
public sealed class MergeResult
{
    internal MergeResult(JsonDocument? definition, IReadOnlyList<Diagnostic> diagnostics)
    {
        Definition = definition;
        Diagnostics = diagnostics;
    }

    /// <summary>
    /// The base game with the expansions merged in and the options holding the host's values (as each option's
    /// <c>default</c>). Every <c>when</c> is still in it. Null when there are errors.
    /// </summary>
    public JsonDocument? Definition { get; }

    public IReadOnlyList<Diagnostic> Diagnostics { get; }

    public bool IsValid => Definition is not null;
}

/// <summary>The outcome of <see cref="GameEngine.Resolve"/>.</summary>
public sealed class ResolveResult
{
    internal ResolveResult(IReadOnlyList<Diagnostic> diagnostics, JsonDocument? normalized, CompiledGame? game)
    {
        Diagnostics = diagnostics;
        Normalized = normalized;
        Game = game;
    }

    public IReadOnlyList<Diagnostic> Diagnostics { get; }

    /// <summary>The one complete, normalized definition the table plays (no <c>when</c>, <c>extends</c> or <c>remove</c>); null when there are errors.</summary>
    public JsonDocument? Normalized { get; }

    /// <summary>The runnable game; null when there are errors.</summary>
    public CompiledGame? Game { get; }

    public bool IsValid => Game is not null;
}
