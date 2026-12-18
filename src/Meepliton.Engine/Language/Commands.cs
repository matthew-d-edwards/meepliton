namespace Meepliton.Engine;

/// <summary>The built-in commands (statements): catalog entries and their implementations in one place.</summary>
internal static partial class Commands
{
    public static readonly IReadOnlyDictionary<string, CommandSpec> ByName;
    public static readonly IReadOnlyList<CommandSpec> All;

    private static ParamSpec E(string name) => new(name);

    static Commands()
    {
        const string components = "Components", flow = "Flow";
        List<CommandSpec> all =
        [
            new("move", components, "Move a piece to the top of a place, or to the bottom with move(piece, place, \"bottom\").",
                [E("piece"), E("place"), new ParamSpec("to", Optional: true)],
                (it, a) => it.State.Move(Component(it, a[0], "move"), Zone(it, a[1], "move").Key, toBottom: a.Length > 2 && a[2] switch
                {
                    "bottom" => true,
                    "top" or null => false,
                    _ => throw new RuleException("move(): the third value is \"top\" or \"bottom\"."),
                })),
            new("moveTop", components, "Move up to n components, one at a time, from the top of one zone to the top of another.",
                [E("from"), E("to"), E("n")],
                (it, a) =>
                {
                    var from = it.State.Zone(Zone(it, a[0], "moveTop").Key);
                    var to = Zone(it, a[1], "moveTop").Key;
                    var n = a[2] as long? ?? throw new RuleException("moveTop() needs a number of components.");
                    var moves = (int)Math.Clamp(Math.Min(n, from.Count), 0, int.MaxValue);
                    it.Charge(moves);
                    for (var i = 0; i < moves; i++) it.State.Move(from[^1], to);
                }),
            new("moveAll", components, "Move every component from one zone to the top of another, keeping their order.",
                [E("from"), E("to")],
                (it, a) =>
                {
                    var from = Zone(it, a[0], "moveAll").Key;
                    var to = Zone(it, a[1], "moveAll").Key;
                    if (from == to) return;
                    var moving = it.State.Zone(from).ToArray();
                    it.Charge(moving.Length);
                    foreach (var c in moving) it.State.Move(c, to);
                }),
            new("reveal", components, "Let the given players see a piece wherever it is, until it moves to a different place.",
                [E("piece"), E("players")],
                (it, a) =>
                {
                    var piece = Component(it, a[0], "reveal");
                    var players = a[1] is string single ? new List<string> { single } : it.PlayersOf(a[1], "reveal() players");
                    var info = it.State.EditPiece(piece);
                    info.Hidden = false;
                    foreach (var p in players)
                        if (!info.Reveal.Contains(p)) info.Reveal.Add(p);
                    if (info.IsDefault) it.State.Pieces.Remove(piece);
                }),
            new("hide", components, "Hide a piece from everyone, even in a public place, until it moves to a different place.",
                [E("piece")],
                (it, a) =>
                {
                    var info = it.State.EditPiece(Component(it, a[0], "hide"));
                    info.Reveal.Clear();
                    info.Hidden = true;
                }),
            new("unhide", components, "Remove reveal and hide from a piece, so its place decides who sees it again.",
                [E("piece")],
                (it, a) => it.State.ClearVisibility(Component(it, a[0], "unhide"))),
            new("create", components, "Make n new pieces (default 1) of a declared piece type on top of a place. A type with count 0 exists only to be made this way.",
                [E("type"), E("place"), new ParamSpec("n", Optional: true)],
                (it, a) =>
                {
                    var found = a[0] is string spec ? it.Model.FindPieceType(spec) : null;
                    if (found is not { } made) throw new RuleException($"create(): there is no piece type '{Values.Str(a[0])}'.");
                    var (type, item) = made;
                    if (type.PerPlayer || type.Product.Count > 0)
                        throw new RuleException($"create(): '{type.Id}' cannot be made during play; use a piece type with no product that is not made for each player.");
                    if (item is null && type.ItemList.Count > 0)
                        throw new RuleException($"create(): '{type.Id}' has items; say which one, for example \"{type.Id}/{type.ItemList[0].Id}\".");
                    var place = Zone(it, a[1], "create").Key;
                    var n = a.Length > 2 ? a[2] as long? ?? throw new RuleException("create() needs a number of pieces.") : 1;
                    if (n < 0) throw new RuleException("create() cannot make a negative number of pieces.");
                    if (it.State.Components.Count + n > it.Limits.MaxComponents)
                        throw new RuleException($"Rule limit exceeded: a game can hold at most {it.Limits.MaxComponents:N0} pieces.");
                    it.Charge((int)n);
                    it.State.Create(type, item, place, (int)n);
                }),
            new("destroy", components, "Remove a piece, and everything stacked on it, from the game. No moved event is fired.", [E("piece")],
                (it, a) => it.State.Destroy(Component(it, a[0], "destroy"))),
            new("run", components, "Runs a script ability of a piece (self is the piece). Extra values are passed in as 'args'. A piece without that ability does nothing.",
                [E("piece"), E("ability"), new ParamSpec("args", Optional: true, Variadic: true)],
                (it, a) => it.RunAbility(a[0] as string ?? throw new RuleException($"run() needs a piece, not {Values.TypeName(a[0])}."),
                    a[1] as string ?? throw new RuleException("run() needs the ability's name in quotes."), [.. a.Skip(2)])),
            new("shuffle", components, "Shuffle a zone using the game's seeded random generator.", [E("zone")],
                (it, a) =>
                {
                    var cards = it.State.Zone(Zone(it, a[0], "shuffle").Key);
                    it.Charge(cards.Count);
                    it.State.Shuffle(cards);
                }),
            new("goto", flow, "Replace the current phase with another once the running script finishes: the old phase's onExit runs, then the new phase's onEnter.",
                [E("phase")],
                (it, a) => it.RequestPhaseChange(new PhaseChange(PhaseChangeKind.Goto, PhaseArg(it, a[0], "goto")))),
            new("enter", flow, "Start another phase on top of the current one (a response window, an auction inside a turn); leave() returns to the current one.",
                [E("phase")],
                (it, a) => it.RequestPhaseChange(new PhaseChange(PhaseChangeKind.Enter, PhaseArg(it, a[0], "enter")))),
            new("leave", flow, "End the phase started with enter and resume the one beneath it (its onResume runs, not its onEnter).",
                [],
                (it, _) => it.RequestPhaseChange(new PhaseChange(PhaseChangeKind.Leave, null))),
            new("log", flow, "Add a line to the public game log (the last 50 are kept).", [E("text")],
                (it, a) => it.State.AddLog(Values.Str(a[0]))),
            new("endGame", flow, "End the game. The winners are a list of players; an empty list is a draw.", [E("winners")],
                (it, a) =>
                {
                    if (a[0] is not List<object?> list) throw new RuleException("endGame() needs a list of winners, such as [me].");
                    var winners = new List<string>();
                    foreach (var w in list)
                    {
                        if (w is not string id || !it.State.PlayerById.ContainsKey(id))
                            throw new RuleException("endGame(): every winner must be a player.");
                        if (!winners.Contains(id)) winners.Add(id);
                    }
                    it.RequestEndGame(winners);
                }),
            .. BoardCommands(),
            .. ClockCommands(),
            .. PromptCommands(),
            .. AmountCommands(),
        ];

        All = all;
        ByName = all.ToDictionary(c => c.Name);
    }

    private static string PhaseArg(Interpreter it, object? v, string cmd) =>
        v is string id && it.Model.PhaseById.ContainsKey(id)
            ? id
            : throw new RuleException($"{cmd}(): there is no phase '{Values.Str(v)}'.");

    private static string Component(Interpreter it, object? v, string cmd) =>
        v is string id && it.State.Location.ContainsKey(id)
            ? id
            : throw new RuleException($"{cmd}() needs a component, not {Values.TypeName(v)}.");

    /// <summary>A zone or space, or a link that is a place (so pieces can be put on connections).</summary>
    private static ZoneRef Zone(Interpreter it, object? v, string cmd) => v switch
    {
        ZoneRef z => z,
        LinkRef l when it.State.Zones.ContainsKey(l.Key) => new ZoneRef(l.Key),
        LinkRef => throw new RuleException($"{cmd}(): that link is not a place (set linkPlaces on the board, or place: true on the link)."),
        _ => throw new RuleException($"{cmd}() needs a zone, not {Values.TypeName(v)}."),
    };
}
