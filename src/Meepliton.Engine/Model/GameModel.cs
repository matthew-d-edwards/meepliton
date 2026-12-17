namespace Meepliton.Engine;

/// <summary>A compiled rule expression together with where it was written.</summary>
internal sealed record CompiledExpr(Expr Node, Slot Slot);

/// <summary>A compiled rule script together with where it was written.</summary>
internal sealed record CompiledScript(IReadOnlyList<Stmt> Statements, Slot Slot);

internal sealed record MetaDef(string Name, string Description, int MinPlayers, int MaxPlayers, bool SeatParityTeams);

internal sealed record ComponentSetDef(
    string Id,
    string Zone,
    IReadOnlyList<(string Key, IReadOnlyList<object?> Values)> Product,
    IReadOnlyList<(string Key, object? Value)> Props,
    int Count,
    bool PerPlayer);

/// <summary>One component instance (<c>c1</c>, <c>c2</c>, ...). A pure function of the definition and the players.</summary>
/// <param name="StartZone">The zone key it starts in.</param>
internal sealed record ComponentDef(string Id, string StartZone, IReadOnlyDictionary<string, object?> Props);

internal sealed record BoardDef(string Id, string Label, int Rows, int Cols);

internal sealed record ZoneDef(string Id, string Label, bool PerPlayer, string Visibility, string Layout);

internal sealed record VarDef(string Id, bool PerPlayer, object? Initial, string Label, bool Show);

internal sealed record FunctionDef(string Id, IReadOnlyList<string> Params, CompiledExpr Body);

internal sealed record PhaseDef(
    string Id, string Label, bool ActiveAll, string? Prompt, CompiledScript? OnEnter, IReadOnlyList<string> Actions);

internal sealed record ActionParamDef(string Name, string Label, CompiledExpr From);

internal sealed record RequireDef(CompiledExpr When, string Message);

internal sealed record ActionDef(
    string Id, string Label, IReadOnlyList<ActionParamDef> Params, IReadOnlyList<RequireDef> Require, CompiledScript Effect);

internal sealed record ViewDef(CompiledExpr? CardLabel, CompiledExpr? CardColor, CompiledExpr? CardShape, CompiledExpr? Status);

/// <summary>The fully loaded, immutable definition of a game.</summary>
internal sealed class GameModel
{
    public required MetaDef Meta { get; init; }
    public required IReadOnlyList<ComponentSetDef> ComponentSets { get; init; }
    public required IReadOnlyList<BoardDef> Boards { get; init; }
    public required IReadOnlyList<ZoneDef> Zones { get; init; }
    public required IReadOnlyList<VarDef> Vars { get; init; }
    public required IReadOnlyList<FunctionDef> Functions { get; init; }
    public CompiledScript? Setup { get; init; }
    public required IReadOnlyList<PhaseDef> Phases { get; init; }
    public required IReadOnlyList<ActionDef> Actions { get; init; }
    public required ViewDef View { get; init; }

    // Lookups built once by the loader.
    /// <summary>Components of shared sets; per-player sets are added per game by <see cref="ComponentTable"/>.</summary>
    public IReadOnlyList<ComponentDef> SharedComponents { get; init; } = [];
    public IReadOnlyDictionary<string, BoardDef> BoardById { get; init; } = new Dictionary<string, BoardDef>();
    public IReadOnlyDictionary<string, ZoneDef> ZoneById { get; init; } = new Dictionary<string, ZoneDef>();
    public IReadOnlyDictionary<string, VarDef> GlobalVarById { get; init; } = new Dictionary<string, VarDef>();
    public IReadOnlyDictionary<string, VarDef> PlayerVarById { get; init; } = new Dictionary<string, VarDef>();
    public IReadOnlyDictionary<string, FunctionDef> FunctionById { get; init; } = new Dictionary<string, FunctionDef>();
    public IReadOnlyDictionary<string, PhaseDef> PhaseById { get; init; } = new Dictionary<string, PhaseDef>();
    public IReadOnlyDictionary<string, ActionDef> ActionById { get; init; } = new Dictionary<string, ActionDef>();
}
