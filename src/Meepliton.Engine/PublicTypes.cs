using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>A problem found while validating or parsing a definition.</summary>
/// <param name="Severity">"error" or "warning".</param>
/// <param name="Path">JSON path of the offending slot, for example <c>actions[2].effect</c>.</param>
/// <param name="Message">Human-readable explanation.</param>
/// <param name="Line">1-based line inside the text slot, when the problem is in rule text.</param>
/// <param name="Column">1-based column inside the text slot, when the problem is in rule text.</param>
/// <param name="Setting">The option setting or player count the problem belongs to, for example "Harbour buildings on"; null when it holds for every setting.</param>
public sealed record Diagnostic(string Severity, string Path, string Message, int? Line = null, int? Column = null, string? Setting = null)
{
    public const string Error = "error";
    public const string Warning = "warning";
}

/// <summary>The outcome of <see cref="GameEngine.Validate(JsonElement)"/>.</summary>
public sealed class ValidationResult
{
    internal ValidationResult(IReadOnlyList<Diagnostic> diagnostics, JsonDocument? normalized, CompiledGame? game)
    {
        Diagnostics = diagnostics;
        Normalized = normalized;
        Game = game;
    }

    public IReadOnlyList<Diagnostic> Diagnostics { get; }

    /// <summary>True when there are no error diagnostics (warnings are allowed).</summary>
    public bool IsValid => Game is not null;

    /// <summary>The definition with every text slot replaced by AST; null when there are errors.</summary>
    public JsonDocument? Normalized { get; }

    /// <summary>The runnable game; null when there are errors.</summary>
    public CompiledGame? Game { get; }
}

/// <summary>The outcome of <see cref="GameEngine.ParseText"/>.</summary>
public sealed class ParseResult
{
    internal ParseResult(JsonDocument? node, IReadOnlyList<Diagnostic> diagnostics)
    {
        Node = node;
        Diagnostics = diagnostics;
    }

    /// <summary>The AST (an expression node, or an array of statements for kind "script"); null on error.</summary>
    public JsonDocument? Node { get; }

    public IReadOnlyList<Diagnostic> Diagnostics { get; }

    public bool IsValid => Node is not null;
}

/// <summary>Thrown by <see cref="GameEngine.Compile"/> for an invalid definition.</summary>
public sealed class DefinitionException(IReadOnlyList<Diagnostic> diagnostics)
    : Exception("The game definition is invalid: " + FirstError(diagnostics))
{
    public IReadOnlyList<Diagnostic> Diagnostics { get; } = diagnostics;

    private static string FirstError(IReadOnlyList<Diagnostic> d)
    {
        var first = d.FirstOrDefault(x => x.Severity == Diagnostic.Error);
        return first is null ? "unknown error" : $"{first.Path}: {first.Message}";
    }
}

/// <summary>A player taking part in a game.</summary>
public sealed record EnginePlayer(string Id, string Name, int Seat);

/// <summary>Resource limits applied to every action. Defaults match the format reference.</summary>
public sealed record EngineLimits
{
    /// <summary>Interpreter steps per action, including phase chains.</summary>
    public int MaxSteps { get; init; } = 100_000;

    /// <summary>Phase changes allowed without player input.</summary>
    public int MaxPhaseChanges { get; init; } = 200;

    /// <summary>Triggered-rule firings per action.</summary>
    public int MaxTriggeredFirings { get; init; } = 200;

    /// <summary>Standing-rule firings per action.</summary>
    public int MaxStandingFirings { get; init; } = 50;

    /// <summary>Phases stacked with <c>enter</c>, counting the current one.</summary>
    public int MaxPhaseDepth { get; init; } = 8;

    /// <summary>Component instances in one game.</summary>
    public int MaxComponents { get; init; } = 2_000;

    /// <summary>Definition size in bytes.</summary>
    public int MaxDefinitionBytes { get; init; } = 256 * 1024;

    /// <summary>Size in bytes of the <c>builder</c> editor data inside a definition (never played; the whole definition is still limited by <see cref="MaxDefinitionBytes"/>).</summary>
    public int MaxBuilderBytes { get; init; } = 128 * 1024;

    /// <summary>Serialized state size in bytes.</summary>
    public int MaxStateBytes { get; init; } = 512 * 1024;

    /// <summary>Legal actions enumerated per player.</summary>
    public int MaxLegalActions { get; init; } = 500;

    /// <summary>Timers and phase limits fired by one clock check (<c>$tick</c>).</summary>
    public int MaxTimerFirings { get; init; } = 50;

    /// <summary>Spaces on one board.</summary>
    public int MaxSpacesPerBoard { get; init; } = 400;

    /// <summary>Links on one board.</summary>
    public int MaxLinksPerBoard { get; init; } = 3_000;

    /// <summary>Entries in any one top-level list of a definition (zones, vars, actions, phases, functions and so on).</summary>
    public int MaxItemsPerSection { get; init; } = 300;

    /// <summary>Boards in one game.</summary>
    public int MaxBoards { get; init; } = 20;

    /// <summary>Spaces on all boards together, including those added during play.</summary>
    public int MaxSpacesTotal { get; init; } = 2_000;

    /// <summary>Links on all boards together, including those added during play.</summary>
    public int MaxLinksTotal { get; init; } = 12_000;

    /// <summary>Rules that may watch an expression (<c>on: "changed"</c> with an expression in <c>of</c>).</summary>
    public int MaxWatchedExpressions { get; init; } = 40;

    /// <summary>Interpreter steps one watched expression may take each time it is worked out.</summary>
    public int MaxWatchSteps { get; init; } = 2_000;

    /// <summary>
    /// Search steps one trail search may take: one <c>longestTrail</c> call (format reference, 28.3), or looking for one route that
    /// passes an action's requirements (29.4). At the bound the search stops with what it has (the best trail found; the action
    /// listed without proof); nothing is rejected. Each step also counts as one step of the action.
    /// </summary>
    public int MaxSearchSteps { get; init; } = 10_000;

    /// <summary>The most picks one walked <c>order</c> (a route) may have (format reference, 29.2).</summary>
    public int MaxRouteLinks { get; init; } = 60;

    /// <summary>The most kinds one <c>amounts</c> choice may offer (format reference, 30.1).</summary>
    public int MaxAmountKinds { get; init; } = 40;

    /// <summary>Widgets on the free table (section 23).</summary>
    public int MaxWidgets { get; init; } = 150;

    /// <summary>Characters in one <c>text</c> widget; longer text is cut with a warning.</summary>
    public int MaxWidgetTextLength { get; init; } = 1_000;

    public static EngineLimits Default { get; } = new();
}

/// <summary>The outcome of applying one action.</summary>
/// <param name="NewState">The new state; null when the action was rejected.</param>
/// <param name="Rejection">Why the action was rejected; null on success.</param>
/// <param name="Trace">What the evaluation cycle did, in order, when a trace was asked for (also for a rejected action, up to the refusal); null otherwise.</param>
public sealed record ApplyResult(
    JsonDocument? NewState, string? Rejection, bool GameOver, IReadOnlyList<string> Winners, IReadOnlyList<TraceEntry>? Trace = null)
{
    public bool Accepted => NewState is not null;
}

/// <summary>An action a player may take right now.</summary>
/// <param name="Params">Every parameter's value for a plain action; only the picks made so far when <paramref name="Inputs"/> is set.</param>
/// <param name="ParamLabels">Display text per parameter: card label, player name, or the value as text.</param>
/// <param name="Inputs">What is left to fill in for an action with a pickMany, order, number, text or amounts parameter; null otherwise.</param>
/// <param name="Also">True for a side move: an action the phase lets this player take although it is not their turn (format reference, 31).</param>
public sealed record LegalAction(
    string Type,
    string Label,
    IReadOnlyDictionary<string, JsonElement> Params,
    IReadOnlyDictionary<string, string> ParamLabels,
    IReadOnlyList<LegalInput>? Inputs = null,
    LegalInputMap? Input = null,
    bool Also = false);

/// <summary>The moves a player may make, and whether the list is complete (format reference, 24.1).</summary>
/// <param name="Cut">Null when the list is complete. <c>"count"</c>: it stopped at <see cref="EngineLimits.MaxLegalActions"/> with combinations
/// left unexamined. <c>"steps"</c>: working it out used up the step budget. Moves that are missing can still be played.</param>
/// <param name="Message">A sentence saying what was cut, for people; null when <paramref name="Cut"/> is null.</param>
public sealed record LegalActionList(IReadOnlyList<LegalAction> Actions, string? Cut, string? Message);

/// <summary>How an action may be taken other than by its button: dragging, a key, a gesture (format reference, 21.3).</summary>
/// <param name="Drag">Drag the piece chosen for one parameter onto a target.</param>
/// <param name="Key">One key: a lower-case letter or digit, Enter, Space or an arrow, such as "ArrowUp".</param>
/// <param name="Gesture">A double click or long press on a piece.</param>
public sealed record LegalInputMap(LegalDrag? Drag, string? Key, LegalGesture? Gesture);

/// <summary>Dragging the piece named by <paramref name="Piece"/> (a parameter) onto <paramref name="To"/> (another parameter) or onto <paramref name="Place"/> (a fixed place).</summary>
public sealed record LegalDrag(string Piece, string? To, string? Place);

/// <summary>A "doubleClick" or "longPress" on the piece chosen for the parameter <paramref name="Piece"/>.</summary>
public sealed record LegalGesture(string Kind, string Piece);

/// <summary>One parameter a player still has to fill in.</summary>
/// <param name="Kind">"pick", "pickMany", "order", "number", "text" or "amounts". An order that is walked (format reference, 29) has a <paramref name="Route"/>.</param>
/// <param name="Candidates">What may be chosen (for amounts: the kinds), or null for numbers, text and routes and when the choice depends on other inputs.</param>
/// <param name="Min">number: the lowest value; pickMany and order: the fewest items; route: the fewest links; amounts: the smallest total.</param>
/// <param name="Max">number: the highest value; pickMany and order: the most items; route: the most links; amounts: the largest total.</param>
/// <param name="MaxLength">text: the most characters.</param>
/// <param name="Route">a walked order: where it starts and the steps it can be built from; null for every other kind.</param>
public sealed record LegalInput(
    string Name, string Label, string Kind, IReadOnlyList<LegalCandidate>? Candidates = null,
    long? Min = null, long? Max = null, int? MaxLength = null, LegalRoute? Route = null);

/// <summary>One thing that may be chosen for a <see cref="LegalInput"/>: the value to send and the text to show.</summary>
/// <param name="Min">amounts: the least of this kind; null for every other input.</param>
/// <param name="Max">amounts: the most of this kind.</param>
public sealed record LegalCandidate(JsonElement Value, string Label, long? Min = null, long? Max = null);

/// <summary>What a client needs to let a player build a route one link at a time (format reference, 29.5).</summary>
/// <param name="From">The key of the space the route starts at (with <c>next</c>: the value it starts at, as it is sent).</param>
/// <param name="Steps">Every step some route may take, in search order.</param>
/// <param name="Stops">Keys of the spaces a route may arrive at but not leave.</param>
/// <param name="Ends">Keys of the spaces a route may finish at; null when it may finish anywhere.</param>
/// <param name="Revisit">True when a route may pass a space more than once.</param>
public sealed record LegalRoute(string From, IReadOnlyList<LegalRouteStep> Steps, IReadOnlyList<string> Stops, IReadOnlyList<string>? Ends, bool Revisit);

/// <summary>One step of a route: <paramref name="Link"/> is the value to send (a link, or with <c>next</c> the position reached), taking the walk from one position to another (keys).</summary>
public sealed record LegalRouteStep(string Link, string From, string To, string Label);

/// <summary>A definition rewritten in the current <c>schemaVersion</c> as its author would write it (format reference, 34.4).</summary>
/// <param name="Definition">The rewritten definition; null when it could not be read (see <paramref name="Diagnostics"/>).</param>
/// <param name="From">The version it was written in (0 when it states none the engine reads).</param>
/// <param name="To">The version it is written in now.</param>
public sealed record UpgradeResult(JsonDocument? Definition, int From, int To, IReadOnlyList<Diagnostic> Diagnostics);

/// <summary>Statistics from <see cref="GameEngine.Simulate(CompiledGame, int, int, ulong, CancellationToken)"/>.</summary>
/// <param name="SampleLog">The game log as it stood when the first game ended (the engine keeps the last 50 lines).</param>
/// <param name="FirstGameLog">Every line the first game logged, from setup to the end (at most 5,000).</param>
/// <param name="EndReasons">How many finished games each thing ended, for example <c>rule 'win'</c> or <c>action 'call'</c>.</param>
/// <param name="ListingCuts">How many times a player's list of moves was cut short (format reference, 24.1). Not a failure: the games went on.</param>
/// <param name="SearchCuts">How many times a bounded search (<c>longestTrail</c>) stopped at its bound and gave the best it had found (28.3).</param>
public sealed record SimulationReport(
    int Games,
    int Completed,
    int DeadEnds,
    int LimitHits,
    IReadOnlyList<string> RuleErrors,
    double AverageActions,
    int[] WinsBySeat,
    int Draws,
    IReadOnlyList<string> SampleLog,
    IReadOnlyList<string>? FirstGameLog = null,
    IReadOnlyDictionary<string, int>? EndReasons = null,
    int ListingCuts = 0,
    int SearchCuts = 0);
