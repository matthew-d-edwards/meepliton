namespace Meepliton.Engine;

/// <summary>The mutable working copy of a game's state. Serialization lives in <see cref="StateJson"/>.</summary>
internal sealed class GameState
{
    private const ulong Gamma = 0x9E3779B97F4A7C15UL;
    public const int MaxLogLines = 50;

    public required List<EnginePlayer> Players { get; init; }
    public required Dictionary<string, EnginePlayer> PlayerById { get; init; }
    public string Phase { get; set; } = "";
    public string? Current { get; set; }

    /// <summary>Component ids per zone key, bottom to top.</summary>
    public required Dictionary<string, List<string>> Zones { get; init; }

    /// <summary>Every component of this game by id (shared sets plus per-player sets).</summary>
    public required IReadOnlyDictionary<string, ComponentDef> Components { get; init; }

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

    /// <summary>A phase switch requested by <c>goto</c>, applied after the current script finishes.</summary>
    public string? PendingGoto { get; set; }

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
        Zones[Location[component]].Remove(component);
        var target = Zones[toKey];
        if (toBottom) target.Insert(0, component);
        else target.Add(component);
        Location[component] = toKey;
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
        Phase = Phase,
        Current = Current,
        Zones = Zones.ToDictionary(kv => kv.Key, kv => new List<string>(kv.Value)),
        Location = new Dictionary<string, string>(Location),
        Globals = new Dictionary<string, object?>(Globals),
        PlayerVars = PlayerVars.ToDictionary(kv => kv.Key, kv => new Dictionary<string, object?>(kv.Value)),
        Seed = Seed,
        Counter = Counter,
        Log = new List<string>(Log),
        Turn = Turn,
        Winners = Winners is null ? null : new List<string>(Winners),
        PendingGoto = PendingGoto,
    };
}
