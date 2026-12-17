namespace Meepliton.Engine;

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
    public required IReadOnlyDictionary<string, ComponentDef> Components { get; init; }

    /// <summary>The same components in id order (the order used whenever state is written).</summary>
    public required IReadOnlyList<ComponentDef> ComponentList { get; init; }

    /// <summary>Per-piece state and visibility, only for pieces that differ from the defaults.</summary>
    public Dictionary<string, PieceInfo> Pieces { get; init; } = [];

    /// <summary>Where each component currently is (zone key).</summary>
    public required Dictionary<string, string> Location { get; init; }

    public required Dictionary<string, object?> Globals { get; init; }
    public required Dictionary<string, Dictionary<string, object?>> PlayerVars { get; init; }

    public ulong Seed { get; init; }
    public long Counter { get; set; }
    public List<string> Log { get; init; } = [];
    public long Turn { get; set; }

    /// <summary>Non-null once the game is over; empty means a draw.</summary>
    public List<string>? Winners { get; set; }

    /// <summary>A phase change requested by a script, applied after the script finishes.</summary>
    public PhaseChange? PendingChange { get; set; }

    public bool IsOver => Winners is not null;

    public static string ZoneKey(string zoneId, string? playerId) => playerId is null ? zoneId : zoneId + "|" + playerId;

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

    /// <summary>Moves a component to the top (or bottom) of a zone.</summary>
    public void Move(string component, string toKey, bool toBottom = false)
    {
        var fromKey = Location[component];
        if (fromKey != toKey)
        {
            ClearVisibility(component);
            Events.Enqueue(new Moved(component, fromKey, toKey));
        }
        Zones[fromKey].Remove(component);
        var target = Zones[toKey];
        if (toBottom) target.Insert(0, component);
        else target.Add(component);
        Location[component] = toKey;
    }

    public void SetGlobal(string name, object? value)
    {
        var old = Globals[name];
        Globals[name] = value;
        if (!Values.Equal(old, value)) Events.Enqueue(new Changed(name, null, old, value));
    }

    public void SetPlayerVar(string player, string name, object? value)
    {
        var vars = PlayerVars[player];
        var old = vars[name];
        vars[name] = value;
        if (!Values.Equal(old, value)) Events.Enqueue(new Changed(name, player, old, value));
    }

    public void SetCurrent(string? player)
    {
        var previous = Current;
        Current = player;
        if (previous != player) Events.Enqueue(new TurnChanged(previous));
    }

    /// <summary>Sets <c>current</c> without recording an event (game creation and stored state).</summary>
    public void InitCurrent(string? player) => Current = player;

    /// <summary>A changeable value of a piece (its declared default until a rule changes it).</summary>
    public object? PieceValue(string component, string key) =>
        Pieces.TryGetValue(component, out var info) && info.State.TryGetValue(key, out var v) ? v : Components[component].StateDefaults.GetValueOrDefault(key);

    /// <summary>Sets a changeable value, dropping the entry again when it equals the default so state stays canonical.</summary>
    public void SetPieceValue(string component, string key, object? value)
    {
        var isDefault = Values.Equal(Components[component].StateDefaults.GetValueOrDefault(key), value);
        if (isDefault)
        {
            if (!Pieces.TryGetValue(component, out var existing)) return;
            existing.State.Remove(key);
            if (existing.IsDefault) Pieces.Remove(component);
            return;
        }
        if (!Pieces.TryGetValue(component, out var info)) Pieces[component] = info = new PieceInfo();
        info.State[key] = value;
    }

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

    public void AddLog(string line)
    {
        Log.Add(line);
        if (Log.Count > MaxLogLines) Log.RemoveRange(0, Log.Count - MaxLogLines);
    }

    public GameState Clone() => new()
    {
        Players = Players,
        PlayerById = PlayerById,
        Components = Components,
        ComponentList = ComponentList,
        Pieces = Pieces.ToDictionary(kv => kv.Key, kv => kv.Value.Clone()),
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
        Seed = Seed,
        Counter = Counter,
        Log = new List<string>(Log),
        Turn = Turn,
        Winners = Winners is null ? null : new List<string>(Winners),
        PendingChange = PendingChange,
    };
}
