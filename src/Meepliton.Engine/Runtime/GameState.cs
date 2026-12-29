namespace Meepliton.Engine;

/// <summary>
/// A line of the game log: what an onlooker reads, and the words of the players who are told more. A view only ever carries the
/// reader's own words.
/// </summary>
/// <summary>One line of the log: what an onlooker reads, and what a seat reads instead. Null is no line for that reader.</summary>
internal sealed record LogLine(string? Text, IReadOnlyDictionary<string, string?>? Seats = null)
{
    public string? For(string viewer) => Seats is not null && Seats.TryGetValue(viewer, out var own) ? own : Text;
}

/// <summary>
/// A face a move showed someone (41.6): where the piece was then, and for each reader who could not see it before, the piece
/// as their view drew it at that moment. Kept until the next accepted move.
/// </summary>
internal sealed record Glimpse(string Piece, string At, string Card);

/// <summary>Per-piece data that differs from the defaults: changeable values and who may see the piece.</summary>
internal sealed class PieceInfo
{
    public Dictionary<string, object?> State { get; init; } = [];

    /// <summary>Players who see the piece wherever it is (<c>reveal</c>).</summary>
    public List<string> Reveal { get; init; } = [];

    /// <summary>True when the piece is hidden from everyone, even in a public place (<c>hide</c>).</summary>
    public bool Hidden { get; set; }

    public bool IsDefault => State.Count == 0 && Reveal.Count == 0 && !Hidden;

    public PieceInfo Clone() => new() { State = new Dictionary<string, object?>(State), Reveal = [.. Reveal], Hidden = Hidden };
}

/// <summary>The mutable working copy of a game's state. Serialization lives in <see cref="StateJson"/>.</summary>
internal sealed class GameState
{
    private const ulong Gamma = 0x9E3779B97F4A7C15UL;
    public const int MaxLogLines = 50;

    public required List<EnginePlayer> Players { get; init; }
    public required Dictionary<string, EnginePlayer> PlayerById { get; init; }
    public string Phase { get; set; } = "";

    /// <summary>The phases suspended beneath the current one by <c>enter</c>, outermost first.</summary>
    public List<string> Stack { get; init; } = [];

    public string? Current { get; private set; }

    /// <summary>Whose action is being processed, for the rules it sets off (<c>actor</c>). Never saved: a request names its player.</summary>
    public string? Actor { get; set; }

    /// <summary>The player whose own action or answer is running, so what it moves remembers them. Never saved.</summary>
    public string? Mover { get; set; }

    /// <summary>For each piece, the player who last moved it by their own action (<c>mover</c>). Pieces no player has moved are absent.</summary>
    public Dictionary<string, string> Movers { get; init; } = [];

    /// <summary>The players still taking part, in turn order. <c>next</c> and <c>prev</c> follow it.</summary>
    public List<string> Order { get; set; } = [];

    /// <summary>Each player's team, or null for none. Assignable by rules.</summary>
    public Dictionary<string, long?> Teams { get; init; } = [];

    /// <summary>Choices locked in during a simultaneous phase, by player.</summary>
    public Dictionary<string, Submission> Submissions { get; init; } = [];

    /// <summary>Scores recorded when the game ended (only when the definition has <c>result.score</c>).</summary>
    public Dictionary<string, long>? Scores { get; set; }

    /// <summary>Things that happened and have not yet been reacted to. Empty whenever a game is at rest.</summary>
    public Queue<GameEvent> Events { get; } = new();

    /// <summary>Component ids per zone key, bottom to top.</summary>
    public required Dictionary<string, List<string>> Zones { get; init; }

    /// <summary>Every component of this game by id (shared sets plus per-player sets).</summary>
    public required IReadOnlyDictionary<string, ComponentDef> Components { get; set; }

    /// <summary>The same components in the order used whenever state is written: definition order, then creation order.</summary>
    public required IReadOnlyList<ComponentDef> ComponentList { get; set; }

    /// <summary>How many pieces <c>create</c> has made so far; the next one is numbered one higher. Ids are never reused.</summary>
    public long Spawned { get; set; }

    /// <summary>Pieces from the definition that <c>destroy</c> has removed, in the order it happened.</summary>
    public List<string> Removed { get; init; } = [];

    /// <summary>Per-piece state and visibility, only for pieces that differ from the defaults.</summary>
    public Dictionary<string, PieceInfo> Pieces { get; init; } = [];

    /// <summary>
    /// True when the order pieces entered their places is kept (the game has piece rules or modifiers, format reference 15.2).
    /// Games without them never fill <see cref="Entered"/>, so their state is unchanged.
    /// </summary>
    public bool TracksEntry { get; init; }

    /// <summary>When each piece last changed place: a rising number. Pieces that never moved are absent (they come first).</summary>
    public Dictionary<string, long> Entered { get; init; } = [];

    /// <summary>The last number given out in <see cref="Entered"/>.</summary>
    public long EnterSeq { get; set; }

    /// <summary>
    /// The latest time the game has been told (milliseconds since 1970). The engine never reads a clock: time is an input
    /// to <c>Apply</c> (format reference, 15.3). Null until a host has given one.
    /// </summary>
    public long? Now { get; set; }

    /// <summary>Named timers that are running, by name. Empty in most games.</summary>
    public Dictionary<string, TimerState> Timers { get; init; } = [];

    /// <summary>When the current phase's time limit runs out (milliseconds since 1970); null when it has none running.</summary>
    public long? PhaseDue { get; set; }

    /// <summary>The players the running phase limit was started for; the limit starts again when they change.</summary>
    public List<string> PhaseActive { get; set; } = [];

    /// <summary>Takes in the time a host gave; time never runs backwards, so an earlier time than one already seen is ignored.</summary>
    public void SeeTime(DateTimeOffset? now)
    {
        if (now is { } n && (Now is null || n.ToUnixTimeMilliseconds() > Now)) Now = n.ToUnixTimeMilliseconds();
    }

    /// <summary>The earliest time anything is due (the phase limit or a timer), or null when no clock is running.</summary>
    public long? NextDue
    {
        get
        {
            long? next = PhaseDue;
            foreach (var t in Timers.Values)
                if (next is null || t.Due < next) next = t.Due;
            foreach (var p in Prompts)
                if (p.DueAt is { } due && (next is null || due < next)) next = due;
            return next;
        }
    }

    /// <summary>Spaces and links added to or removed from boards during play, by board key. Empty in most games.</summary>
    public Dictionary<string, BoardEdits> BoardEdits { get; } = [];

    /// <summary>Boards that are not simply the definition's: a player's copy, or one changed in play. Made when first asked for.</summary>
    private readonly Dictionary<string, BoardDef> _boards = [];

    /// <summary>
    /// The board as it is now in this game: the definition's board, as <paramref name="owner"/>'s copy when it is a per-player
    /// one, with the changes made in play (format reference, 15.4).
    /// </summary>
    public BoardDef Board(BoardDef declared, string? owner = null)
    {
        if (owner is null && (BoardEdits.Count == 0 || !BoardEdits.ContainsKey(declared.Id))) return declared;
        var key = PlaceContainer.KeyOf(declared.Id, owner);
        if (_boards.TryGetValue(key, out var board)) return board;
        board = owner is null ? declared : declared.OwnedBy(owner);
        if (BoardEdits.TryGetValue(key, out var edits)) board = board.Edited(edits);
        return _boards[key] = board;
    }

    /// <summary>Every board on the table, in the order they are written: a shared board once, a per-player board once for each player in seat order.</summary>
    public IEnumerable<BoardDef> Boards(GameModel model)
    {
        foreach (var declared in model.Boards)
        {
            if (!declared.PerPlayer) yield return Board(declared);
            else foreach (var p in Players) yield return Board(declared, p.Id);
        }
    }

    /// <summary>The board a board key names (<c>map</c>, or <c>mat|player</c>) as it is now; null when there is none.</summary>
    public BoardDef? BoardAt(GameModel model, string key)
    {
        var bar = key.IndexOf('|');
        if (!model.BoardById.TryGetValue(bar < 0 ? key : key[..bar], out var declared) || declared.PerPlayer != (bar >= 0)) return null;
        return bar < 0 ? Board(declared) : PlayerById.ContainsKey(key[(bar + 1)..]) ? Board(declared, key[(bar + 1)..]) : null;
    }

    /// <summary>The changes to a board, started when there are none yet. Forgets the remembered board so the next read sees the change.</summary>
    public BoardEdits EditBoard(string board)
    {
        _boards.Remove(board);
        if (!BoardEdits.TryGetValue(board, out var edits)) BoardEdits[board] = edits = new BoardEdits();
        return edits;
    }

    /// <summary>The space or link a zone key stands for, as the board is now; null when it is an ordinary zone.</summary>
    public Place? PlaceOf(GameModel model, string key)
    {
        if (BoardEdits.Count == 0 && !model.HasPlayerBoards) return model.PlaceByKey.GetValueOrDefault(key);
        var at = key.LastIndexOf('@');
        if (at <= 0 || BoardAt(model, key[..at]) is not { } board) return null;
        if (ReferenceEquals(board, model.BoardById[board.Id])) return model.PlaceByKey.GetValueOrDefault(key);
        var rest = key[(at + 1)..];
        if (rest.StartsWith('~')) return board.LinkById.TryGetValue(rest[1..], out var link) ? new Place(board, null, link) : null;
        return board.SpaceById.TryGetValue(rest, out var space) ? new Place(board, space, null) : null;
    }

    /// <summary>Where each component currently is (zone key).</summary>
    public required Dictionary<string, string> Location { get; init; }

    public required Dictionary<string, object?> Globals { get; init; }
    public required Dictionary<string, Dictionary<string, object?>> PlayerVars { get; init; }

    public ulong Seed { get; init; }
    public long Counter { get; set; }
    public List<LogLine> Log { get; init; } = [];
    public long Turn { get; set; }

    /// <summary>Non-null once the game is over; empty means a draw.</summary>
    public List<string>? Winners { get; set; }

    /// <summary>Questions that are open, oldest first (format reference, 20.5). Empty in most games.</summary>
    public List<PromptInstance> Prompts { get; init; } = [];

    /// <summary>How many questions have ever been asked; the next is numbered one higher.</summary>
    public long PromptSeq { get; set; }

    /// <summary>The change of turn waiting for "End turn" (20.3); null when nothing is held.</summary>
    public TurnHold? Hold { get; set; }

    /// <summary>The marks the acting player can go back to (20.2); null when there are none.</summary>
    public UndoLog? Undo { get; set; }

    /// <summary>While a player's action runs in a phase with a manual end of turn: that player. Handing the turn on is then held. Never stored.</summary>
    public string? HoldingFor { get; set; }

    /// <summary>While a player's move runs: notes whether its scripts looked at something that player cannot see (20.2). Never stored, never copied.</summary>
    public HiddenWatch? Watch { get; set; }

    /// <summary>Set by <c>resume()</c> / <c>cancel()</c> / <c>endTurnNow()</c> in a prompt's choice; read by the cycle when the choice's script is done. Never stored.</summary>
    public string? PromptRequest { get; set; }

    /// <summary>A phase change requested by a script, applied after the script finishes.</summary>
    public PhaseChange? PendingChange { get; set; }

    public bool IsOver => Winners is not null;

    /// <summary>A state with nothing in it, for evaluating expressions that may not look at the game (counts of pieces).</summary>
    public static GameState Scratch() => new()
    {
        Players = [], PlayerById = [], Zones = [], Components = new Dictionary<string, ComponentDef>(), ComponentList = [],
        Location = [], Globals = [], PlayerVars = [],
    };

    /// <summary>Key prefix of the place "on a piece" (<c>on@c17</c>).</summary>
    public const string OnPrefix = "on@";

    /// <summary>The most pieces that may be stacked on one another, counting the outermost.</summary>
    public const int MaxNesting = 8;

    public static string OnKey(string piece) => OnPrefix + piece;

    public static bool IsOnKey(string key) => key.StartsWith(OnPrefix, StringComparison.Ordinal);

    /// <summary>The pieces in a place, bottom to top. A piece's own place is made the first time it is needed.</summary>
    public List<string> Zone(string key)
    {
        if (Zones.TryGetValue(key, out var list)) return list;
        if (IsOnKey(key) && Components.ContainsKey(key[OnPrefix.Length..])) return Zones[key] = [];
        throw new KeyNotFoundException($"Unknown place '{key}'.");
    }

    /// <summary>The place a piece is in, looking through what it lies on.</summary>
    public string OutermostPlace(string piece)
    {
        var key = Location[piece];
        while (IsOnKey(key)) key = Location[key[OnPrefix.Length..]];
        return key;
    }

    /// <summary>The piece this piece sits on, or null when it is in an ordinary place.</summary>
    public string? Holder(string piece) => IsOnKey(Location[piece]) ? Location[piece][OnPrefix.Length..] : null;

    /// <summary>How many pieces deep a piece and everything it carries go (a lone piece is 1).</summary>
    private int Height(string piece)
    {
        var tallest = 0;
        if (Zones.TryGetValue(OnKey(piece), out var carried))
            foreach (var child in carried) tallest = Math.Max(tallest, Height(child));
        return tallest + 1;
    }

    /// <summary>Throws when putting <paramref name="piece"/> (null for a piece about to be made) in <paramref name="toKey"/> would make a piece carry itself or nest too deep.</summary>
    private void CheckNesting(string? piece, string toKey)
    {
        var ancestors = 0;
        for (var p = toKey[OnPrefix.Length..]; p is not null; p = Holder(p))
        {
            if (p == piece) throw new RuleException("A piece cannot be put on itself or on something it carries.");
            if (++ancestors > MaxNesting) break;
        }
        if (ancestors + (piece is null ? 1 : Height(piece)) > MaxNesting)
            throw new RuleException($"Pieces can be stacked at most {MaxNesting} deep.");
    }

    /// <summary>SplitMix64, counter based: output n is the mix of <c>seed + n * gamma</c>.</summary>
    public ulong NextUInt64()
    {
        Counter++;
        var z = unchecked(Seed + (ulong)Counter * Gamma);
        z = unchecked((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL);
        z = unchecked((z ^ (z >> 27)) * 0x94D049BB133111EBUL);
        return z ^ (z >> 31);
    }

    /// <summary>An unbiased integer in [0, bound) using rejection sampling.</summary>
    public ulong NextBelow(ulong bound)
    {
        var threshold = unchecked(0UL - bound) % bound; // 2^64 mod bound
        while (true)
        {
            var r = NextUInt64();
            if (r >= threshold) return r % bound;
        }
    }

    /// <summary>Fisher-Yates shuffle with the game's generator.</summary>
    public void Shuffle(List<string> items)
    {
        for (var i = items.Count - 1; i > 0; i--)
        {
            var j = (int)NextBelow((ulong)(i + 1));
            (items[i], items[j]) = (items[j], items[i]);
        }
    }

    /// <summary>
    /// Shuffles the pieces of several places among them: each keeps as many as it had. Nothing is moved as far as rules
    /// and visibility are concerned. Returns how many pieces there are.
    /// </summary>
    public int ShuffleAmong(IReadOnlyList<string> keys)
    {
        var places = keys.Select(k => (Key: k, Pieces: Zone(k))).Where(p => p.Pieces.Count > 0).ToList();
        var all = places.SelectMany(p => p.Pieces).ToList();
        Shuffle(all);
        var next = 0;
        foreach (var (key, pieces) in places)
            for (var i = 0; i < pieces.Count; i++) Location[pieces[i] = all[next++]] = key;
        return all.Count;
    }

    /// <summary>Moves a component to the top (or bottom) of a zone.</summary>
    public void Move(string component, string toKey, bool toBottom = false)
    {
        if (IsOnKey(toKey)) CheckNesting(component, toKey);
        var fromKey = Location[component];
        if (fromKey != toKey)
        {
            if (fromKey.Contains('@')) LeftFrom.TryAdd(component, fromKey);
            ClearVisibility(component);
            if (TracksEntry) Entered[component] = ++EnterSeq;
            if (Mover is not null) Movers[component] = Mover;
            Events.Enqueue(new Moved(component, fromKey, toKey));
        }
        Zone(fromKey).Remove(component);
        var target = Zone(toKey);
        if (toBottom) target.Insert(0, component);
        else target.Add(component);
        Location[component] = toKey;
    }

    /// <summary>The first board space each piece was moved off during the action being processed. Emptied when it is over. Never stored.</summary>
    public Dictionary<string, string> LeftFrom { get; private init; } = [];

    /// <summary>True for the id of a piece the game once had: a declared one that was destroyed, or one made in play.</summary>
    public bool WasPiece(GameModel model, string id) =>
        Removed.Contains(id) || id.LastIndexOf('#') is > 0 and var at && model.SetById.ContainsKey(id[..at]) && long.TryParse(id[(at + 1)..], out var n) && n <= Spawned;

    /// <summary>
    /// Makes <paramref name="count"/> new pieces of a declared type (or of one of its items) on top of a place. Each one is
    /// a <c>Moved</c> from nowhere.
    /// </summary>
    public void Create(ComponentSetDef type, ItemDef? item, string toKey, int count)
    {
        if (IsOnKey(toKey)) CheckNesting(null, toKey);
        var made = new List<ComponentDef>(count);
        for (var i = 0; i < count; i++) made.Add(ComponentLayout.Spawn(type, item, $"{type.Id}#{++Spawned}", toKey));
        Components = Components.Concat(made.Select(c => KeyValuePair.Create(c.Id, c))).ToDictionary(kv => kv.Key, kv => kv.Value);
        ComponentList = [.. ComponentList, .. made];
        var place = Zone(toKey);
        foreach (var c in made)
        {
            place.Add(c.Id);
            Location[c.Id] = toKey;
            if (type.FaceDown) EditPiece(c.Id).Hidden = true;
            if (TracksEntry) Entered[c.Id] = ++EnterSeq;
            if (Mover is not null) Movers[c.Id] = Mover;
            Events.Enqueue(new Moved(c.Id, null, toKey));
        }
    }

    /// <summary>
    /// Pieces destroyed during the action being processed. They are in no place and no list, but rules that react to their
    /// going can still read what they were (kind, owner, values). Emptied when the action is over. Never stored.
    /// </summary>
    public Dictionary<string, ComponentDef> Gone { get; } = [];

    /// <summary>Forgets what <see cref="Destroy"/> kept readable.</summary>
    public void Purge()
    {
        foreach (var id in Gone.Keys) Pieces.Remove(id);
        Gone.Clear();
        LeftFrom.Clear();
    }

    /// <summary>
    /// Removes a piece and everything stacked on it from the game. Each one is a <c>Moved</c> to nowhere.
    /// </summary>
    public void Destroy(string piece)
    {
        var doomed = new List<string>();
        Collect(piece);
        void Collect(string p)
        {
            doomed.Add(p);
            if (Zones.TryGetValue(OnKey(p), out var carried))
                foreach (var child in carried) Collect(child);
        }

        Zone(Location[piece]).Remove(piece);
        var gone = doomed.ToHashSet();
        var left = doomed.Select(id => (Id: id, From: Location[id])).ToList();
        foreach (var id in doomed)
        {
            Gone[id] = Components[id];
            Location.Remove(id);
            Zones.Remove(OnKey(id));
            Entered.Remove(id);
            Movers.Remove(id);
            if (!id.Contains('#')) Removed.Add(id);
        }
        Components = Components.Where(kv => !gone.Contains(kv.Key)).ToDictionary(kv => kv.Key, kv => kv.Value);
        ComponentList = ComponentList.Where(c => !gone.Contains(c.Id)).ToList();
        var pending = Events.Where(e => e switch { Moved m => !gone.Contains(m.Piece), Changed { Owner.Kind: Owner.Piece } c => !gone.Contains(c.Owner.Id), _ => true }).ToList();
        Events.Clear();
        foreach (var e in pending) Events.Enqueue(e);
        foreach (var (id, from) in left) Events.Enqueue(new Moved(id, from, null));
    }

    /// <summary>
    /// True while the <c>setup</c> script runs: changes of values are then not reported to <c>changed</c> rules (format
    /// reference, 21.2); pieces changing place still are. Never stored.
    /// </summary>
    public bool Quiet { get; set; }

    public void SetCurrent(string? player)
    {
        if (HoldingFor is not null)
        {
            // A manual end of turn: the change waits for "End turn". Reading current meanwhile still gives the player finishing their turn.
            if (player != (Hold is { HasCurrent: true } ? Hold.Current : Current))
            {
                Hold ??= new TurnHold { Player = HoldingFor };
                Hold.HasCurrent = true;
                Hold.Current = player;
            }
            return;
        }
        var previous = Current;
        Current = player;
        if (previous != player) Events.Enqueue(new TurnChanged(previous));
    }

    /// <summary>The player whose turn <c>finishTurn()</c> asked to end; the cycle hands it on once everything has settled. Never stored.</summary>
    public string? Finishing { get; set; }

    /// <summary>Set when a rule says who is current, so that a standing rule's choice is not undone by a pending end of turn. Never stored.</summary>
    public bool TurnGiven { get; set; }

    /// <summary>True while a game is being created: there is no turn to end yet. Never stored.</summary>
    public bool Starting { get; set; }

    public void FinishTurn()
    {
        if (!Starting) Finishing = Current;
    }

    /// <summary>Sets <c>current</c> without recording an event (game creation and stored state).</summary>
    public void InitCurrent(string? player) => Current = player;

    /// <summary>
    /// Values of places (format reference, 33.1), by place key then name: only those that differ from their starting value, so
    /// state stays canonical. Empty in most games.
    /// </summary>
    public Dictionary<string, Dictionary<string, object?>> PlaceState { get; init; } = [];

    /// <summary>
    /// Where an owner's values are kept. The game's and the players' are all kept; a piece's and a place's only where they differ
    /// from the start, so there may be nothing kept yet (it is made when <paramref name="make"/> is set).
    /// </summary>
    private Dictionary<string, object?>? Held(Owner owner, bool make = false) => owner.Kind switch
    {
        Owner.Game => Globals,
        Owner.Player => PlayerVars[owner.Id],
        Owner.Piece => Pieces.TryGetValue(owner.Id, out var info) ? info.State : make ? EditPiece(owner.Id).State : null,
        _ => PlaceState.TryGetValue(owner.Id, out var values) ? values : make ? PlaceState[owner.Id] = [] : null,
    };

    /// <summary>The value a piece's or a place's value has until a rule changes it: the space's or link's own start, else the declared one.</summary>
    private object? Start(GameModel model, Owner owner, string name)
    {
        if (owner.Kind == Owner.Piece) return Components[owner.Id].StateDefaults.GetValueOrDefault(name);
        var place = PlaceOf(model, owner.Id);
        if ((place?.Space?.StateInitial ?? place?.Link?.StateInitial) is { } starts && starts.TryGetValue(name, out var own)) return own;
        return model.PlaceVars(owner.Id).FirstOrDefault(v => v.Id == name)?.Initial;
    }

    /// <summary>The one read of a stored value, whoever owns it (as stored: a place is its key).</summary>
    public object? Value(GameModel model, Owner owner, string name) =>
        Held(owner) is { } held && held.TryGetValue(name, out var value) ? value
        : owner.Kind is Owner.Piece or Owner.Place ? Start(model, owner, name) : null;

    /// <summary>
    /// The one write of a stored value. A change is reported when some rule watches that value (and not during setup). A piece's
    /// or place's value that is back at its start is dropped again, so state stays canonical.
    /// </summary>
    public void SetValue(GameModel model, Owner owner, string name, object? value)
    {
        if (!Quiet && model.Changes.Heard.Contains((owner.Kind, model.DeclaredOn(this, owner), name)))
        {
            var old = Value(model, owner, name);
            if (!Values.Equal(old, value)) Events.Enqueue(new Changed(owner, name, old, value));
        }
        if (owner.Kind is Owner.Game or Owner.Player || !Values.Equal(Start(model, owner, name), value))
        {
            Held(owner, make: true)![name] = value;
            return;
        }
        if (Held(owner) is not { } held) return;
        held.Remove(name);
        if (owner.Kind == Owner.Place ? held.Count == 0 : Pieces[owner.Id].IsDefault)
            _ = owner.Kind == Owner.Place ? PlaceState.Remove(owner.Id) : Pieces.Remove(owner.Id);
    }

    /// <summary>
    /// The last value each watched expression had (format reference, 21.2), by the id of the rule that watches it, in the form
    /// values travel in (a place is its key). Kept with the state so a rule fires for a change whenever it happened, and so
    /// taking a move back restores it. Never shown to players. Empty in most games.
    /// </summary>
    public Dictionary<string, object?> Watched { get; init; } = [];

    public PieceInfo EditPiece(string component)
    {
        if (!Pieces.TryGetValue(component, out var info)) Pieces[component] = info = new PieceInfo();
        return info;
    }

    /// <summary>Forgets <c>reveal</c> and <c>hide</c> (a piece that changes place starts fresh).</summary>
    public void ClearVisibility(string component)
    {
        if (!Pieces.TryGetValue(component, out var info)) return;
        info.Reveal.Clear();
        info.Hidden = false;
        if (info.IsDefault) Pieces.Remove(component);
    }

    /// <summary>What the last move showed each reader (41.6); <see cref="GlimpseSeq"/> tells one move's from the next, for each reader apart.</summary>
    public Dictionary<string, List<Glimpse>> Glimpses { get; init; } = [];

    public Dictionary<string, long> GlimpseSeq { get; init; } = [];

    /// <summary>How many lines have ever been added to the log (the log keeps only the last 50). Not stored; for the simulator.</summary>
    public long LogTotal { get; set; }

    /// <summary>How many times a bounded search stopped at its bound (format reference, 28.3). Not stored; for the trace and the simulator.</summary>
    public long SearchCuts { get; set; }

    /// <summary>What was running when the game ended, for example <c>rule 'win'</c>. Not stored; for the simulator.</summary>
    public string? EndedBy { get; set; }

    public void AddLog(string line) => AddLog(new LogLine(line));

    /// <summary>How many of those lines each seat was not given ("" for an onlooker), so each reader's own count stays exact.</summary>
    public Dictionary<string, long> LogUnread { get; init; } = [];

    /// <summary>How many lines this reader has ever been given.</summary>
    public long LogTotalFor(string viewer) => LogTotal - LogUnread.GetValueOrDefault(PlayerById.ContainsKey(viewer) ? viewer : "");

    public void AddLog(LogLine line)
    {
        LogTotal++;
        foreach (var reader in Players.Select(p => p.Id).Append(""))
            if (line.For(reader) is null) LogUnread[reader] = LogUnread.GetValueOrDefault(reader) + 1;
        Log.Add(line);
        if (Log.Count > MaxLogLines) Log.RemoveRange(0, Log.Count - MaxLogLines);
    }

    public GameState Clone()
    {
        var copy = new GameState
        {
            Players = Players,
            PlayerById = PlayerById,
            Components = Components,
            ComponentList = ComponentList,
            Spawned = Spawned,
            Removed = [.. Removed],
            Pieces = Pieces.ToDictionary(kv => kv.Key, kv => kv.Value.Clone()),
            PlaceState = PlaceState.ToDictionary(kv => kv.Key, kv => new Dictionary<string, object?>(kv.Value)),
            Watched = new Dictionary<string, object?>(Watched),
            TracksEntry = TracksEntry,
            Entered = new Dictionary<string, long>(Entered),
            Movers = new Dictionary<string, string>(Movers),
            LeftFrom = new Dictionary<string, string>(LeftFrom),
            EnterSeq = EnterSeq,
            Phase = Phase,
            Stack = [.. Stack],
            Current = Current,
            Order = [.. Order],
            Teams = new Dictionary<string, long?>(Teams),
            Submissions = new Dictionary<string, Submission>(Submissions),
            Scores = Scores is null ? null : new Dictionary<string, long>(Scores),
            Zones = Zones.ToDictionary(kv => kv.Key, kv => new List<string>(kv.Value)),
            Location = new Dictionary<string, string>(Location),
            Globals = new Dictionary<string, object?>(Globals),
            PlayerVars = PlayerVars.ToDictionary(kv => kv.Key, kv => new Dictionary<string, object?>(kv.Value)),
            Now = Now,
            Timers = new Dictionary<string, TimerState>(Timers),
            PhaseDue = PhaseDue,
            PhaseActive = [.. PhaseActive],
            Seed = Seed,
            Counter = Counter,
            Log = [.. Log],
            Glimpses = Glimpses.ToDictionary(kv => kv.Key, kv => kv.Value.ToList()),
            GlimpseSeq = new Dictionary<string, long>(GlimpseSeq),
            Turn = Turn,
            LogTotal = LogTotal,
            LogUnread = new Dictionary<string, long>(LogUnread),
            EndedBy = EndedBy,
            SearchCuts = SearchCuts,
            Winners = Winners is null ? null : new List<string>(Winners),
            PendingChange = PendingChange,
            Prompts = [.. Prompts],
            PromptSeq = PromptSeq,
            Hold = Hold?.Clone(),
            Undo = Undo is null ? null : new UndoLog(Undo.Player, [.. Undo.Marks]),
            HoldingFor = HoldingFor,
        };
        foreach (var (board, edits) in BoardEdits) copy.BoardEdits[board] = edits.Clone();
        foreach (var (key, board) in _boards) copy._boards[key] = board; // boards never change once made; an edit drops its entry
        return copy;
    }
}
