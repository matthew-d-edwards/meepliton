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
            new("move", components, "Move a piece to the top of a place, or to the bottom with move(piece, place, \"bottom\"). With a list of pieces, or a place (every piece in it), each is moved in turn: move(deck, discard) moves a whole pile keeping its order, move(take(reverse(deck), 3), me.hand) deals three off the top.",
                [E("piece"), E("place"), new ParamSpec("to", Optional: true)],
                (it, a) =>
                {
                    if (a[1] is null) return; // nowhere to go: a space off the board, or one that is not there
                    var to = Zone(it, a[1], "move").Key;
                    var toBottom = a.Length > 2 && a[2] switch
                    {
                        "bottom" => true,
                        "top" or null => false,
                        _ => throw new RuleException("move(): the third value is \"top\" or \"bottom\"."),
                    };
                    if (a[0] is string) { it.State.Move(Component(it, a[0], "move"), to, toBottom); BoardGrowth.Around(it.State, it.Model, it.Limits, to); return; }
                    if (a[0] is ZoneRef or LinkRef && Zone(it, a[0], "move").Key == to) return;
                    var moving = it.AsList(a[0]).ToArray();
                    it.Charge(moving.Length);
                    foreach (var piece in moving) it.State.Move(Component(it, piece, "move"), to, toBottom);
                    if (moving.Length > 0) BoardGrowth.Around(it.State, it.Model, it.Limits, to);
                }),
            new("reveal", components, "Let the given players see a piece (or each piece of a list or place) wherever it is, until it moves to a different place. reveal(piece, \"nobody\") hides it from everyone, even in a public place; reveal(piece, \"place\") lets its place decide who sees it again.",
                [E("piece"), E("players")],
                (it, a) =>
                {
                    var pieces = a[0] is string one ? [one] : it.AsList(a[0]).Select(p => Component(it, p, "reveal")).ToList();
                    it.Charge(pieces.Count);
                    var named = pieces.Select(p => Component(it, p, "reveal")).ToList();
                    var unseen = Glimpses.Unseen(it.Model, it.State, named);
                    foreach (var piece in named)
                    {
                        if (a[1] is "place") { it.State.ClearVisibility(piece); continue; }
                        var info = it.State.EditPiece(piece);
                        if (a[1] is "nobody")
                        {
                            info.Reveal.Clear();
                            info.Hidden = true;
                            continue;
                        }
                        var players = a[1] is string single ? new List<string> { single } : it.PlayersOf(a[1], "reveal() players");
                        foreach (var p in players)
                            if (!info.Reveal.Contains(p)) info.Reveal.Add(p);
                        // A hidden piece stays hidden from the others until every player is shown it.
                        if (it.State.Players.All(p => info.Reveal.Contains(p.Id))) info.Hidden = false;
                        if (info.IsDefault) it.State.Pieces.Remove(piece);
                    }
                    Glimpses.Keep(it.Model, it.State, unseen, it.Limits);
                }),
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
                    if (n > 0) BoardGrowth.Around(it.State, it.Model, it.Limits, place);
                }),
            new("destroy", components, "Remove a piece, or each piece of a list or place, and everything stacked on it, from the game. Each one is a moved event with no 'to'; with nothing to remove, nothing happens.", [E("piece")],
                (it, a) =>
                {
                    if (a[0] is null) return;
                    var gone = a[0] is string one ? [one] : it.AsList(a[0]).ToList().Select(p => Component(it, p, "destroy")).ToList();
                    it.Charge(gone.Count);
                    foreach (var piece in gone)
                        // One that went with the piece it was lying on is gone already.
                        if (a[0] is string || it.State.Location.ContainsKey(piece)) it.State.Destroy(Component(it, piece, "destroy"));
                }),
            new("run", components, "Runs a script ability of a piece (self is the piece). Extra values are passed in as 'args'. A piece without that ability does nothing.",
                [E("piece"), E("ability"), new ParamSpec("args", Optional: true, Variadic: true)],
                (it, a) => it.RunAbility(a[0] as string ?? throw new RuleException($"run() needs a piece, not {Values.TypeName(a[0])}."),
                    a[1] as string ?? throw new RuleException("run() needs the ability's name in quotes."), [.. a.Skip(2)])),
            new("shuffle", components, "Shuffle a zone, or the pieces of a board among the spaces that hold one, using the game's seeded random generator.", [E("zone")],
                (it, a) =>
                {
                    if (a[0] is BoardRef on && it.State.BoardAt(it.Model, on.Key) is { } board)
                    {
                        it.Charge(it.State.ShuffleAmong([.. board.Spaces.Select(board.KeyOf).Concat(board.Links.Where(board.IsPlace).Select(board.KeyOf))]));
                        return;
                    }
                    var cards = it.State.Zone(Zone(it, a[0], "shuffle").Key);
                    it.Charge(cards.Count);
                    it.State.Shuffle(cards);
                }),
            new("goto", flow, "Replace the current phase with another once the running script finishes: the old phase's 'left' rules run, then the new phase's 'entered' rules.",
                [E("phase")],
                (it, a) => it.RequestPhaseChange(new PhaseChange(PhaseChangeKind.Goto, PhaseArg(it, a[0], "goto")))),
            new("enter", flow, "Start another phase on top of the current one (a response window, an auction inside a turn); leave() returns to the current one.",
                [E("phase")],
                (it, a) => it.RequestPhaseChange(new PhaseChange(PhaseChangeKind.Enter, PhaseArg(it, a[0], "enter")))),
            new("leave", flow, "End the phase started with enter and resume the one beneath it (its 'resumed' rules run, not its 'entered' rules).",
                [],
                (it, _) => it.RequestPhaseChange(new PhaseChange(PhaseChangeKind.Leave, null))),
            new("stop", flow, "Leave this ruleset now, keeping what it has already changed. A procedure that stops returns to its caller, which carries on.",
                [],
                (it, _) => it.Stop()),
            new("finishTurn", flow, "The turn ends once everything this caused has happened: the rules it set off still see the same player as current. Then current = next(current), once however often it was asked. Nothing during setup.",
                [],
                (it, _) => it.State.FinishTurn()),
            new("log", flow, "Add a line to the public game log (the last 50 are kept).", [E("text")],
                (it, a) => it.State.AddLog(Values.Str(a[0]))),
            new("endGame", flow, "End the game. The winners are a list of players; an empty list is a draw. Nothing after it runs.", [E("winners")],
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
            new("eliminate", flow, "A player is out: they leave the turn order, and a turn of theirs ends. When one player (or one team) is left, the game ends and they win. A player already out, or nothing, does nothing.",
                [E("player")],
                (it, a) =>
                {
                    if (a[0] is null) return;
                    if (a[0] is not string id || !it.State.PlayerById.ContainsKey(id)) throw new RuleException("eliminate() needs a player.");
                    if (!it.State.Order.Contains(id)) return;
                    if (it.State.Current == id) it.State.FinishTurn();
                    it.State.Order = [.. it.State.Order.Where(p => p != id)];
                    var left = it.State.Order;
                    if (left.Count <= 1 || (it.State.Teams[left[0]] is long team && left.All(p => it.State.Teams[p] == team))) it.RequestEndGame([.. left]);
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
