namespace Meepliton.Engine;

/// <summary>A compiled rule expression together with where it was written.</summary>
internal sealed record CompiledExpr(Expr Node, Slot Slot);

/// <summary>A compiled rule script together with where it was written.</summary>
internal sealed record CompiledScript(IReadOnlyList<Stmt> Statements, Slot Slot);

/// <param name="Undo">"none", "step" or "turn" (format reference, 20.2).</param>
/// <param name="Confirm">"none" or "last": ask before an action that would end the player's turn or the game (20.1).</param>
internal sealed record MetaDef(string Name, string Description, int MinPlayers, int MaxPlayers, bool SeatParityTeams, string Undo = "none", string Confirm = "none");

/// <param name="Abilities">Defaults for every piece of the type (items may replace them); see <see cref="PieceKind"/>.</param>
/// <param name="Items">Kinds of piece within the type. Empty for a plain set.</param>
internal sealed record ComponentSetDef(
    string Id,
    string Zone,
    IReadOnlyList<(string Key, IReadOnlyList<object?> Values)> Product,
    IReadOnlyList<(string Key, object? Value)> Props,
    int Count,
    bool PerPlayer,
    IReadOnlyList<AbilityDef>? Abilities = null,
    IReadOnlyList<RuleDef>? Rules = null,
    IReadOnlyList<ModifierDef>? Modifiers = null,
    IReadOnlyList<ItemDef>? Items = null)
{
    public IReadOnlyList<AbilityDef> AbilityList => Abilities ?? [];
    public IReadOnlyList<RuleDef> RuleList => Rules ?? [];
    public IReadOnlyList<ModifierDef> ModifierList => Modifiers ?? [];
    public IReadOnlyList<ItemDef> ItemList => Items ?? [];

    /// <summary>The values each piece of the type has, in declared order (format reference, 33.1). Set by the loader.</summary>
    public IReadOnlyList<VarDef> Vars { get; init; } = [];

    /// <summary>Its pieces start turned face down: nobody sees them until they are revealed or moved (33.2).</summary>
    public bool FaceDown { get; init; }

    /// <summary>What a plain piece of this type can do (null when the type declares nothing). Set by the loader.</summary>
    public PieceKind? Kind { get; init; }

    /// <summary>When the count is written as an expression over <c>playerCount</c>: it replaces <see cref="Count"/> when a table is created.</summary>
    public CompiledExpr? CountExpr { get; init; }
}

/// <summary>One component instance (<c>c1</c>, <c>c2</c>, ...). A pure function of the definition and the players.</summary>
/// <param name="Set">The id of the component set (the piece type) it was made from.</param>
/// <param name="StartZone">The zone key it starts in.</param>
/// <param name="Props">Fixed properties (including <c>owner</c> for per-player pieces and <c>item</c> for pieces made from an item). Never change.</param>
/// <param name="StateDefaults">Changeable values and their starting values, in declared order.</param>
/// <param name="Item">The id of the item it was made from, or null.</param>
/// <param name="Kind">Its abilities, rules and modifiers; null for a piece with none.</param>
/// <param name="Index">Its position within its piece type after <c>product</c> expansion, from 0 (the <c>index</c> property).</param>
internal sealed record ComponentDef(
    string Id, string Set, string StartZone, IReadOnlyDictionary<string, object?> Props, IReadOnlyDictionary<string, object?> StateDefaults,
    string? Item = null, PieceKind? Kind = null, int Index = 0);

/// <summary>A named uploaded image (the id is the platform's asset id); a sheet holds many pictures in a grid (section 19.1).</summary>
/// <param name="Width">The image's width in pixels when the manifest states it (the designer copies it from the upload), else 0.</param>
internal sealed record AssetDef(string Name, string Id, SheetDef? Sheet = null, int Width = 0, int Height = 0);

/// <param name="Fit">"contain", "cover" or (boards) "tile".</param>
/// <param name="ShowSpaces">"always", "hover" or "never".</param>
/// <param name="Shape">How each space is drawn: "filled", "outline" or "round" (format reference 41.1).</param>
/// <param name="LabelAt">Where a space's words go: "below", "above" or "center".</param>
/// <param name="Area">The part of the picture the spaces are laid in, as x, y, width and height in percent; null for all of it.</param>
/// <param name="Frame">Whether the place is drawn in a frame, and <paramref name="Title"/> whether its name is written.</param>
internal sealed record BoardStyle(
    string? Image, bool ShowGrid, string Fit = "contain", string ShowSpaces = "always", bool ShowLinks = true, bool ShowLabels = true,
    string Shape = "filled", string LabelAt = "below", IReadOnlyList<double>? Area = null, bool Frame = true, bool Title = true);

/// <summary>A picture laid under the pieces of a zone (a player mat, a market board).</summary>
/// <param name="Frame">Whether a tray is drawn round the place, and <paramref name="Title"/> whether its name is written.</param>
internal sealed record ZoneStyle(string? Image, string Fit = "contain", bool Frame = false, bool Title = true);

/// <summary>Presentation only: theme colours, font and art. Image fields hold asset names, or sheet cells written <c>sheet#cell</c>.</summary>
/// <param name="Icons">Words that <c>:word:</c> stands for in text, with the image each is drawn as.</param>
internal sealed record StyleDef(
    IReadOnlyList<(string Key, string Value)> Theme, string? BackgroundImage, string? CardBackImage,
    IReadOnlyList<(string Board, BoardStyle Style)> Boards,
    IReadOnlyList<(string Word, string Image)>? Icons = null, IReadOnlyList<(string Zone, ZoneStyle Style)>? Zones = null,
    string? Cover = null)
{
    public IReadOnlyList<(string Word, string Image)> IconList => Icons ?? [];
    public IReadOnlyList<(string Zone, ZoneStyle Style)> ZoneList => Zones ?? [];
}

/// <summary>A zone: a container with one place (a deck, a hand, a discard pile).</summary>
/// <param name="layout">"pile", "row" or "fan": how the client lays its pieces out.</param>
internal sealed class ZoneDef(
    string id, string label, bool perPlayer, string visibility, string layout, bool live = false, string display = "pieces",
    IReadOnlyList<VarDef>? vars = null, string countVisibility = "public") : PlaceContainer(id, label, perPlayer, visibility, live, display, vars, countVisibility)
{
    public string Layout { get; } = layout;
}

/// <summary>
/// A value some thing has (format reference, 33.1). Every owner declares its values this way: the game and each player under the
/// definition's <c>vars</c>, each piece of a type, a zone, and each space or link of a board under their own <c>vars</c>.
/// </summary>
/// <param name="On">Whose it is: <see cref="Game"/>, <see cref="Player"/>, <see cref="Piece"/>, <see cref="Zone"/>, <see cref="Space"/> or <see cref="Link"/>.</param>
/// <param name="Compute">When set, the value is worked out when read: never stored, never assigned (not on links).</param>
/// <param name="Visibility">"public", "owner" or "hidden": who is shown the value, by the rule every container uses (<see cref="Sight"/>).</param>
/// <param name="Display">"value" or "none" (section 18.1); a value that is sent but not drawn.</param>
/// <param name="Icon">An image (an asset name or <c>sheet#cell</c>) drawn beside the value; null for none.</param>
internal sealed record VarDef(
    string Id, string On, object? Initial, string Label, bool Show, CompiledExpr? Compute = null, string Visibility = "public", string Display = "value",
    string? Icon = null, PropertyDecl? Decl = null)
{
    public const string Game = "game", Player = "player", Piece = "piece", Zone = "zone", Space = "space", Link = "link";

    public bool PerPlayer => On == Player;

    /// <summary>What the value may hold; one with only a starting value is <c>any</c>.</summary>
    public PropertyDecl Declaration => Decl ?? PropertyDecl.Plain(Id, Initial);
}

internal sealed record FunctionDef(string Id, IReadOnlyList<string> Params, CompiledExpr Body);

/// <param name="Active">Expression giving the player or players who may act (the shorthands are already expanded).</param>
/// <param name="Simultaneous">True when players secretly submit and the submissions resolve together.</param>
/// <param name="ResolveOrder">Simultaneous only: the order submissions resolve in; null means <c>order</c>.</param>
/// <param name="TimeLimit">Seconds the active players have, as an expression (format reference, 15.3); null for no limit.</param>
/// <param name="Rules">The rules written on the phase (35.3): each hears one of this phase's own events.</param>
internal sealed record PhaseDef(
    string Id, string Label, CompiledExpr Active, bool Simultaneous, string? Prompt, IReadOnlyList<RuleDef> Rules,
    CompiledExpr? ResolveOrder, IReadOnlyList<string> Actions, CompiledExpr? TimeLimit = null,
    string? Confirm = null, EndTurnDef? EndTurn = null, IReadOnlyList<SideDef>? Side = null)
{
    /// <summary>The phase's own rules for one of its events, in the order written.</summary>
    public IEnumerable<RuleDef> On(string happened) => Rules.Where(r => r.On == happened);

    /// <summary>The side moves of the phase (format reference, 31), in the order written; empty for most phases.</summary>
    public IReadOnlyList<SideDef> SideList => Side ?? [];
}

/// <summary>
/// Actions that players who are not active may take in a phase without the turn changing hands (format reference, 31).
/// </summary>
/// <param name="Who">The player or players it is for; null means everybody. A player who is active is never a side player.</param>
internal sealed record SideDef(CompiledExpr? Who, IReadOnlyList<string> Actions);

internal sealed record ProcedureDef(string Id, IReadOnlyList<string> Params, CompiledScript Body);

/// <summary>
/// A rule: something that runs <c>on</c> an event (format reference, 35.3). The event is a thing that happened (a piece moved, a
/// value changed, an action was taken, the turn passed, a timer or a phase's time ran out, a phase was entered, left, resumed or
/// resolved), or <c>always</c> (a standing rule) or <c>check</c> (it denies an action instead of doing something).
/// </summary>
/// <param name="Of">changed only: what is watched: a variable, a property of a kind of thing, or an expression (21.2).</param>
/// <param name="Phase">A phase's event: the phase it is about (the phase the rule is written on), or null for every phase.</param>
/// <param name="Action">acted and check: the action watched, or null for every action.</param>
/// <param name="Timer">timer only: the name of the timer watched.</param>
/// <param name="Do">What the rule does; null for a check rule.</param>
/// <param name="Deny">check only: the message shown when the rule denies an action.</param>
/// <param name="Path">Where the rule is written in the definition, for example <c>rules[2]</c> or <c>components[0].items[1].rules[0]</c>.</param>
internal sealed record RuleDef(
    string Id, string On, string? Action, CompiledExpr? If, CompiledScript? Do, string? Deny = null, string? Timer = null,
    string Path = "", bool TurnEnd = false, CompiledExpr? Of = null, string? Phase = null)
{
    public const string Always = "always";
    public const string Check = "check";
    public const string Entered = "entered", Left = "left", Resumed = "resumed", Resolved = "resolved", Timeout = "timeout";

    /// <summary>The events of a phase. Rules for them run where they happen, not from the queue of things that happened.</summary>
    public static readonly string[] PhaseEvents = [Entered, Left, Resumed, Resolved, Timeout];

    public bool IsStanding => On == Always;
    public bool IsCheck => On == Check;
}

/// <summary>What a player gives for one action parameter (format reference, 15.1).</summary>
internal enum ParamKind { Pick, PickMany, Order, Number, Text, Amounts }

/// <summary>
/// One action parameter. <c>pick</c>, <c>pickMany</c> and <c>order</c> choose among the candidates of <see cref="From"/>;
/// <c>number</c> has <see cref="Min"/> and <see cref="Max"/>; <c>text</c> has <see cref="MaxLength"/> and an optional
/// <see cref="OneOf"/> word list. <see cref="Min"/> and <see cref="Max"/> are also the counts of a <c>pickMany</c> or <c>order</c>.
/// An <c>order</c> with a <see cref="Start"/> is walked (a route, format reference, 29): each pick follows from the one before, along
/// the links of the start's board that pass <see cref="Via"/> or to what <see cref="Next"/> gives, and is <see cref="Min"/> to
/// <see cref="Max"/> picks long; <see cref="Stop"/> and <see cref="End"/> are lambdas too. <c>amounts</c> (30) gives a number for each kind
/// in <see cref="From"/>; there <see cref="Min"/> and <see cref="Max"/> are for the sum, as they count the items of a
/// <c>pickMany</c>, and <see cref="EachMin"/> and <see cref="EachMax"/> for one kind (a lambda over the kind, or one value for all).
/// </summary>
internal sealed record ActionParamDef(
    string Name, string Label, ParamKind Kind, CompiledExpr? From = null, CompiledExpr? Min = null, CompiledExpr? Max = null,
    int MaxLength = ActionParamDef.DefaultMaxLength, CompiledExpr? OneOf = null,
    CompiledExpr? Via = null, CompiledExpr? Stop = null, CompiledExpr? End = null, bool Revisit = false,
    CompiledExpr? EachMin = null, CompiledExpr? EachMax = null, CompiledExpr? Start = null, CompiledExpr? Next = null)
{
    public const int DefaultMaxLength = 40;

    /// <summary>The most parameters one action may take.</summary>
    public const int MaxPerAction = 6;

    /// <summary>The kinds as a definition and a view name them, in the order of <see cref="ParamKind"/>.</summary>
    public static readonly string[] Kinds = ["pick", "pickMany", "order", "number", "text", "amounts"];

    public static string KindName(ParamKind kind) => Kinds[(int)kind];

    /// <summary>Every expression slot of the parameter, in the order they are written.</summary>
    public IEnumerable<CompiledExpr> Expressions => new[] { From, Start, Min, Max, OneOf, Via, Next, Stop, End, EachMin, EachMax }.OfType<CompiledExpr>();
}

internal sealed record RequireDef(CompiledExpr When, string Message);

/// <summary>Dragging the piece named by one parameter onto another parameter's choice (<see cref="ToParam"/>) or onto a fixed place (<see cref="ToPlace"/>).</summary>
internal sealed record DragDef(string Piece, string? ToParam, string? ToPlace)
{
    /// <summary>The target as written: the parameter's name, or the place.</summary>
    public string To => ToParam ?? ToPlace ?? "";
}

/// <summary>How players may take an action other than pressing its button (format reference, 21.3).</summary>
/// <param name="Key">One key: a lower-case letter or digit, Enter, Space or an arrow.</param>
/// <param name="Gesture">"doubleClick" or "longPress", on the piece chosen by the first parameter.</param>
internal sealed record InputDef(DragDef? Drag, string? Key, string? Gesture, bool Button = false);

internal sealed record ActionDef(
    string Id, string Label, IReadOnlyList<ActionParamDef> Params, IReadOnlyList<RequireDef> Require, CompiledScript Effect,
    string? Stale = null, bool ConfirmAlways = false, CompiledExpr? ConfirmText = null, bool NoUndo = false, InputDef? Input = null, bool NoConfirm = false)
{
    /// <summary>True when taking the action first asks the player to confirm (20.5).</summary>
    public bool HasConfirm => ConfirmAlways || ConfirmText is not null;

    /// <summary>True when the effect starts with <c>hold(...)</c>: the action asks its own question before it does anything.</summary>
    public bool StartsWithHold => Effect.Statements.Count > 0 && Effect.Statements[0] is DoStmt { Fn: "hold" };
}

/// <summary>
/// One thing drawn on a piece's face (format reference, 40.1): where (<c>At</c>), how (<c>As</c>) and the value it shows.
/// <c>Image</c> is the picture each symbol of a <c>symbols</c> entry is drawn as.
/// </summary>
internal sealed record ShowDef(string At, string As, CompiledExpr Value, CompiledExpr? Image);

/// <summary>The look expressions: <c>card</c> ones have <c>card</c> bound, <c>link</c> ones have <c>link</c> bound.</summary>
internal sealed record ViewDef(
    CompiledExpr? CardLabel, CompiledExpr? CardColor, CompiledExpr? CardImage, CompiledExpr? CardOutline,
    CompiledExpr? CardAspect, CompiledExpr? CardRotation, CompiledExpr? CardShape,
    CompiledExpr? CardParts, CompiledExpr? CardPartLabel, CompiledExpr? CardPartImage,
    CompiledExpr? LinkColor, CompiledExpr? LinkLabel, CompiledExpr? Status, CompiledExpr? CardDetail = null,
    CompiledExpr? CardFace = null, CompiledExpr? CardBack = null, CompiledExpr? CardSize = null, CompiledExpr? CardMark = null,
    CompiledExpr? CardBackLabel = null, IReadOnlyList<ShowDef>? CardShows = null)
{
    public IReadOnlyList<ShowDef> Shows => CardShows ?? [];

    public static ViewDef Empty { get; } = new(null, null, null, null, null, null, null, null, null, null, null, null, null);

    public IEnumerable<CompiledExpr> CardExprs =>
        new[] { CardLabel, CardColor, CardImage, CardOutline, CardAspect, CardRotation, CardShape, CardParts, CardDetail, CardFace, CardBack, CardSize, CardMark, CardBackLabel }
            .Concat(Shows.SelectMany(s => new[] { s.Value, s.Image }))
            .OfType<CompiledExpr>();

    /// <summary>The <c>partLabel</c> and <c>partImage</c> lambdas (<c>s =&gt; ...</c>), which see <c>card</c> and their own parameter.</summary>
    public IEnumerable<CompiledExpr> PartLambdas => new[] { CardPartLabel, CardPartImage }.OfType<CompiledExpr>();

    public IEnumerable<CompiledExpr> LinkExprs => new[] { LinkColor, LinkLabel }.OfType<CompiledExpr>();
}

/// <summary>The fully loaded, immutable definition of a game.</summary>
internal sealed class GameModel
{
    public required MetaDef Meta { get; init; }
    public required IReadOnlyList<AssetDef> Assets { get; init; }

    /// <summary>The settings the host makes for a table (<c>option.x</c>); each default is the value this table uses.</summary>
    public IReadOnlyList<GameOptionDef> Options { get; init; } = [];

    /// <summary>The values of <see cref="Options"/> as rules read them.</summary>
    public OptionBag OptionValues { get; init; } = OptionBag.Empty;
    public required StyleDef Style { get; init; }
    public required IReadOnlyList<ComponentSetDef> ComponentSets { get; init; }
    public required IReadOnlyList<ZoneDef> Zones { get; init; }
    public required IReadOnlyList<BoardDef> Boards { get; init; }
    public required IReadOnlyList<VarDef> Vars { get; init; }
    public required IReadOnlyList<FunctionDef> Functions { get; init; }
    public required IReadOnlyList<ProcedureDef> Procedures { get; init; }
    public required IReadOnlyList<RuleDef> Rules { get; init; }

    /// <summary><c>result.score</c>: an expression with <c>player</c> bound, evaluated for each player when the game ends.</summary>
    public CompiledExpr? Score { get; init; }
    public CompiledScript? Setup { get; init; }
    public required IReadOnlyList<PhaseDef> Phases { get; init; }
    public required IReadOnlyList<ActionDef> Actions { get; init; }
    public required ViewDef View { get; init; }

    /// <summary>The designer's arrangement of the table (section 18), or null for the automatic layout.</summary>
    public TableDef? Table { get; init; }

    // Lookups built once by the loader.
    /// <summary>Every component instance of the game, in id order.</summary>
    public IReadOnlyList<ComponentDef> Components { get; init; } = [];
    public IReadOnlyDictionary<string, ComponentDef> ComponentById { get; init; } = new Dictionary<string, ComponentDef>();
    public IReadOnlyDictionary<string, BoardDef> BoardById { get; init; } = new Dictionary<string, BoardDef>();

    /// <summary>Every space and every link of the shared boards, by zone key (<c>board@space</c>, <c>board@~link</c>).</summary>
    public IReadOnlyDictionary<string, Place> PlaceByKey { get; init; } = new Dictionary<string, Place>();

    /// <summary>Every zone and board by id: they share one namespace, and one pair of settings.</summary>
    public IReadOnlyDictionary<string, PlaceContainer> ContainerById { get; init; } = new Dictionary<string, PlaceContainer>();

    /// <summary>Zones, then boards: the order their places are written in.</summary>
    public IEnumerable<PlaceContainer> Containers => Zones.Cast<PlaceContainer>().Concat(Boards);

    /// <summary>True when some board has a copy for each player, so a board cannot be found from the definition alone.</summary>
    public bool HasPlayerBoards { get; init; }

    private bool? _hasGrowingBoards;

    /// <summary>True when some board grows as pieces are put on it (format reference, 39.2).</summary>
    public bool HasGrowingBoards => _hasGrowingBoards ??= Boards.Any(b => b.Generator is { Grows: true });

    private HashSet<string>? _playerBoardIds;

    /// <summary>The ids of the boards each player has a copy of.</summary>
    public IReadOnlySet<string> PlayerBoardIds => _playerBoardIds ??= Boards.Where(b => b.PerPlayer).Select(b => b.Id).ToHashSet();

    /// <summary>
    /// The one reader of place keys. A key is <c>zone</c>, <c>zone|player</c>, <c>board@space</c>, <c>board@~link</c>, and for a
    /// per-player board <c>board|player@space</c> and <c>board|player@~link</c>. Gives the container the key belongs to and the player whose copy it is (null for a shared one).
    /// The place on a piece (<c>on@piece</c>) and a key of nothing give no container.
    /// </summary>
    public (PlaceContainer? Container, string? Owner) Where(string key)
    {
        if (GameState.IsOnKey(key)) return (null, null);
        var end = key.AsSpan().IndexOfAny('|', '@');
        if (!ContainerById.TryGetValue(end < 0 ? key : key[..end], out var container)) return (null, null);
        if (!container.PerPlayer || end < 0 || key[end] != '|') return (container, null);
        var rest = key[(end + 1)..];
        var at = container is BoardDef ? rest.LastIndexOf('@') : -1; // a space or link id never holds '@'; a player id might
        return (container, at < 0 ? rest : rest[..at]);
    }
    public IReadOnlyDictionary<string, AssetDef> AssetByName { get; init; } = new Dictionary<string, AssetDef>();
    public IReadOnlyDictionary<string, ZoneDef> ZoneById { get; init; } = new Dictionary<string, ZoneDef>();
    public IReadOnlyDictionary<string, VarDef> GlobalVarById { get; init; } = new Dictionary<string, VarDef>();
    public IReadOnlyDictionary<string, VarDef> PlayerVarById { get; init; } = new Dictionary<string, VarDef>();
    public IReadOnlyDictionary<string, FunctionDef> FunctionById { get; init; } = new Dictionary<string, FunctionDef>();
    public IReadOnlyDictionary<string, ProcedureDef> ProcedureById { get; init; } = new Dictionary<string, ProcedureDef>();
    public IReadOnlyList<RuleDef> StandingRules { get; init; } = [];

    /// <summary>The rules that deny actions (<c>on: "check"</c>), in definition order.</summary>
    public IReadOnlyList<RuleDef> CheckRules { get; init; } = [];

    /// <summary>Triggered rules by event name (<c>moved</c>, <c>entered</c> …): those written on phases first, then the definition's own, in definition order.</summary>
    public IReadOnlyDictionary<string, IReadOnlyList<RuleDef>> TriggeredRules { get; init; } = new Dictionary<string, IReadOnlyList<RuleDef>>();
    public IReadOnlyDictionary<string, PhaseDef> PhaseById { get; init; } = new Dictionary<string, PhaseDef>();
    public IReadOnlyDictionary<string, ActionDef> ActionById { get; init; } = new Dictionary<string, ActionDef>();

    /// <summary>Every rule written on a piece type or item (not the definition's own <see cref="Rules"/>), in definition order.</summary>
    public IReadOnlyList<RuleDef> PieceRules { get; init; } = [];

    /// <summary>What each <c>changed</c> rule watches, and which properties anything watches (format reference, 21.2).</summary>
    public ChangeIndex Changes { get; init; } = ChangeIndex.Empty;

    /// <summary>Every declaration of a property name, across variables and piece types (more than one when two kinds use the same name).</summary>
    public IReadOnlyDictionary<string, IReadOnlyList<PropertyDecl>> DeclsByName { get; init; } = new Dictionary<string, IReadOnlyList<PropertyDecl>>();

    /// <summary>True when some declared property holds places (stored as keys), so reads must convert them.</summary>
    public bool HasPlaceDecls { get; init; }

    /// <summary>True when some zone or board has values of its own.</summary>
    public bool HasPlaceState { get; init; }

    /// <summary>True when some value or count is not shown to everybody, so who is looking matters when one is read.</summary>
    public bool HasHidden { get; init; }

    /// <summary>True when a rule of the game writes in the log itself; such a game's log is left to it (format reference 41.4). Set when the rules are checked.</summary>
    public bool WritesLog { get; internal set; }

    /// <summary>
    /// The values of the place a key stands for: a zone (every copy of a per-player one), a board space, or a board link
    /// (<c>board@~link</c>, whether or not the link takes pieces). None for a piece's own place.
    /// </summary>
    public IReadOnlyList<VarDef> PlaceVars(string key) => Where(key).Container switch
    {
        BoardDef board => BoardDef.IsLinkKey(key) ? board.LinkVars : board.SpaceVars,
        { } zone => zone.Vars,
        null => [],
    };

    /// <summary>The one lookup of a value's declaration, whoever owns it; null when the owner has no value of that name.</summary>
    public VarDef? Var(GameState state, Owner owner, string name) => owner.Kind switch
    {
        Owner.Game => GlobalVarById.GetValueOrDefault(name),
        Owner.Player => PlayerVarById.GetValueOrDefault(name),
        Owner.Piece => state.Components.TryGetValue(owner.Id, out var piece) ? Find(SetById[piece.Set].Vars, name) : null,
        _ => HasPlaceState ? Find(PlaceVars(owner.Id), name) : null,
    };

    private static VarDef? Find(IReadOnlyList<VarDef> vars, string name)
    {
        foreach (var v in vars) if (v.Id == name) return v;
        return null;
    }

    /// <summary>What a value is declared on: the piece type or the zone or board (nothing for the game and players). Rules watch values by this.</summary>
    public string DeclaredOn(GameState state, Owner owner) => owner.Kind switch
    {
        Owner.Piece => state.Components[owner.Id].Set,
        Owner.Place => Where(owner.Id).Container?.Id ?? owner.Id,
        _ => "",
    };

    /// <summary>
    /// The player a thing belongs to, for <c>"visibility": "owner"</c>: the player; a piece's <c>owner</c>, else whoever's place it
    /// is in (looking through what it is stacked on); the player whose copy of a zone or board a place is in. Null for the game
    /// and for shared things.
    /// </summary>
    public string? PlayerOf(GameState state, Owner owner)
    {
        if (owner.Kind is Owner.Game or Owner.Player) return owner.Kind == Owner.Player ? owner.Id : null;
        var key = owner.Id;
        if (owner.Kind == Owner.Piece)
        {
            if (state.Components[key].Props.GetValueOrDefault("owner") is string whose) return whose;
            key = state.Location[key];
        }
        while (GameState.IsOnKey(key)) key = state.Location[key[GameState.OnPrefix.Length..]];
        return Where(key).Owner;
    }

    public IReadOnlyDictionary<string, ComponentSetDef> SetById { get; init; } = new Dictionary<string, ComponentSetDef>();

    /// <summary>True when some set or item has a count that depends on the number of players, so pieces are made per table.</summary>
    public bool HasCountExpressions { get; init; }

    /// <summary>The questions the game can ask a player (format reference, 20.5).</summary>
    public IReadOnlyList<PromptDef> Prompts { get; init; } = [];
    public IReadOnlyDictionary<string, PromptDef> PromptById { get; init; } = new Dictionary<string, PromptDef>();

    /// <summary>True when the game can ask players things: declared prompts, confirmations or a manual end of turn. Only then does a view carry <c>prompts</c>.</summary>
    public bool UsesPrompts =>
        Prompts.Count > 0 || Meta.Confirm != "none" || Actions.Any(a => a.HasConfirm || a.StartsWithHold)
        || Phases.Any(p => p.Confirm is not null || p.EndTurn is { Manual: true });

    /// <summary>True when some standing rule waits for the end of the turn (<c>settle: "turnEnd"</c>).</summary>
    public bool HasTurnEndRules => StandingRules.Any(r => r.TurnEnd) || PieceRules.Any(r => r.TurnEnd);

    /// <summary>True when any piece type or item has rules or modifiers, so the order pieces entered their places matters.</summary>
    public bool HasLivePieces { get; init; }

    /// <summary>A piece type by name (<c>cards</c>) or one of its items (<c>cards/thief</c>); null when there is none.</summary>
    public (ComponentSetDef Set, ItemDef? Item)? FindPieceType(string spec)
    {
        var slash = spec.IndexOf('/');
        var set = ComponentSets.FirstOrDefault(s => s.Id == (slash < 0 ? spec : spec[..slash]));
        if (set is null) return null;
        if (slash < 0) return (set, null);
        var item = set.ItemList.FirstOrDefault(i => i.Id == spec[(slash + 1)..]);
        return item is null ? null : (set, item);
    }

    /// <summary>Variables that are stored in game state (derived ones are not).</summary>
    public IEnumerable<VarDef> StoredGlobals => Vars.Where(v => !v.PerPlayer && v.Compute is null);
    public IEnumerable<VarDef> StoredPlayerVars => Vars.Where(v => v.PerPlayer && v.Compute is null);
}
