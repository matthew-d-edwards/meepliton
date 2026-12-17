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
    bool PerPlayer,
    IReadOnlyList<(string Key, object? Initial)> State);

/// <summary>One component instance (<c>c1</c>, <c>c2</c>, ...). A pure function of the definition and the players.</summary>
/// <param name="StartZone">The zone key it starts in.</param>
/// <param name="Props">Fixed properties (including <c>owner</c> for per-player pieces). Never change.</param>
/// <param name="StateDefaults">Changeable values and their starting values, in declared order.</param>
internal sealed record ComponentDef(
    string Id, string StartZone, IReadOnlyDictionary<string, object?> Props, IReadOnlyDictionary<string, object?> StateDefaults);

/// <summary>A named uploaded image (the id is the platform's asset id).</summary>
internal sealed record AssetDef(string Name, string Id);

internal sealed record BoardStyle(string? Image, bool ShowGrid);

/// <summary>Presentation only: theme colours, font and art. Image fields hold asset names.</summary>
internal sealed record StyleDef(
    IReadOnlyList<(string Key, string Value)> Theme, string? BackgroundImage, string? CardBackImage,
    IReadOnlyList<(string Board, BoardStyle Style)> Boards);

internal sealed record ZoneDef(string Id, string Label, bool PerPlayer, string Visibility, string Layout);

internal sealed record VarDef(string Id, bool PerPlayer, object? Initial, string Label, bool Show);

internal sealed record FunctionDef(string Id, IReadOnlyList<string> Params, CompiledExpr Body);

internal sealed record PhaseDef(
    string Id, string Label, bool ActiveAll, string? Prompt, CompiledScript? OnEnter, IReadOnlyList<string> Actions);

internal sealed record ActionParamDef(string Name, string Label, CompiledExpr From);

internal sealed record RequireDef(CompiledExpr When, string Message);

internal sealed record ActionDef(
    string Id, string Label, IReadOnlyList<ActionParamDef> Params, IReadOnlyList<RequireDef> Require, CompiledScript Effect);

/// <summary>The look expressions: <c>card</c> ones have <c>card</c> bound, <c>link</c> ones have <c>link</c> bound.</summary>
internal sealed record ViewDef(
    CompiledExpr? CardLabel, CompiledExpr? CardColor, CompiledExpr? CardImage, CompiledExpr? CardOutline,
    CompiledExpr? CardAspect, CompiledExpr? CardRotation, CompiledExpr? CardShape,
    CompiledExpr? LinkColor, CompiledExpr? LinkLabel, CompiledExpr? Status)
{
    public static ViewDef Empty { get; } = new(null, null, null, null, null, null, null, null, null, null);

    public IEnumerable<CompiledExpr> CardExprs =>
        new[] { CardLabel, CardColor, CardImage, CardOutline, CardAspect, CardRotation, CardShape }.OfType<CompiledExpr>();

    public IEnumerable<CompiledExpr> LinkExprs => new[] { LinkColor, LinkLabel }.OfType<CompiledExpr>();
}

/// <summary>The fully loaded, immutable definition of a game.</summary>
internal sealed class GameModel
{
    public required MetaDef Meta { get; init; }
    public required IReadOnlyList<AssetDef> Assets { get; init; }
    public required StyleDef Style { get; init; }
    public required IReadOnlyList<ComponentSetDef> ComponentSets { get; init; }
    public required IReadOnlyList<ZoneDef> Zones { get; init; }
    public required IReadOnlyList<BoardDef> Boards { get; init; }
    public required IReadOnlyList<VarDef> Vars { get; init; }
    public required IReadOnlyList<FunctionDef> Functions { get; init; }
    public CompiledScript? Setup { get; init; }
    public required IReadOnlyList<PhaseDef> Phases { get; init; }
    public required IReadOnlyList<ActionDef> Actions { get; init; }
    public required ViewDef View { get; init; }

    // Lookups built once by the loader.
    /// <summary>Every component instance of the game, in id order.</summary>
    public IReadOnlyList<ComponentDef> Components { get; init; } = [];
    public IReadOnlyDictionary<string, ComponentDef> ComponentById { get; init; } = new Dictionary<string, ComponentDef>();
    public IReadOnlyDictionary<string, BoardDef> BoardById { get; init; } = new Dictionary<string, BoardDef>();

    /// <summary>Every board space, and every link, by zone key (<c>board@space</c>, <c>board@~link</c>).</summary>
    public IReadOnlyDictionary<string, Place> PlaceByKey { get; init; } = new Dictionary<string, Place>();
    public IReadOnlyDictionary<string, string> AssetIdByName { get; init; } = new Dictionary<string, string>();
    public IReadOnlyDictionary<string, ZoneDef> ZoneById { get; init; } = new Dictionary<string, ZoneDef>();
    public IReadOnlyDictionary<string, VarDef> GlobalVarById { get; init; } = new Dictionary<string, VarDef>();
    public IReadOnlyDictionary<string, VarDef> PlayerVarById { get; init; } = new Dictionary<string, VarDef>();
    public IReadOnlyDictionary<string, FunctionDef> FunctionById { get; init; } = new Dictionary<string, FunctionDef>();
    public IReadOnlyDictionary<string, PhaseDef> PhaseById { get; init; } = new Dictionary<string, PhaseDef>();
    public IReadOnlyDictionary<string, ActionDef> ActionById { get; init; } = new Dictionary<string, ActionDef>();
}
