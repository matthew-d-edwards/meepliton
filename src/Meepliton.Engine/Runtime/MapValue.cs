namespace Meepliton.Engine;

/// <summary>
/// An immutable map from text or numbers to values (format reference, 15.6). Entries are kept in one canonical order,
/// numbers first and then text, so two maps with the same content are equal, print the same and serialize to the same bytes.
/// Players, pieces and places are keys by their id or place key.
/// </summary>
internal sealed class MapValue
{
    /// <summary>The most entries one map may hold.</summary>
    public const int MaxEntries = 1_000;

    public static MapValue Empty { get; } = new([]);

    private MapValue(List<KeyValuePair<object, object?>> entries) => Entries = entries;

    /// <summary>Entries in canonical key order.</summary>
    public IReadOnlyList<KeyValuePair<object, object?>> Entries { get; }

    public int Count => Entries.Count;

    /// <summary>The key a value stands for: text and numbers as they are, a place as its key.</summary>
    public static object KeyOf(object? v) => v switch
    {
        string or long => v,
        ZoneRef z => z.Key,
        LinkRef l => l.Key,
        _ => throw new RuleException($"A map key must be text, a number, a player, a piece or a place, not {Values.TypeName(v)}."),
    };

    private static int Compare(object a, object b) => (a, b) switch
    {
        (long x, long y) => x.CompareTo(y),
        (long, _) => -1,
        (_, long) => 1,
        _ => string.CompareOrdinal((string)a, (string)b),
    };

    private int Find(object key)
    {
        int lo = 0, hi = Entries.Count - 1;
        while (lo <= hi)
        {
            var mid = (lo + hi) / 2;
            var c = Compare(Entries[mid].Key, key);
            if (c == 0) return mid;
            if (c < 0) lo = mid + 1; else hi = mid - 1;
        }
        return ~lo;
    }

    public bool Has(object? key) => Find(KeyOf(key)) >= 0;

    public object? Get(object? key) => Find(KeyOf(key)) is var i && i >= 0 ? Entries[i].Value : null;

    /// <summary>A copy with the key set to the value.</summary>
    public MapValue Put(object? key, object? value)
    {
        var k = KeyOf(key);
        var i = Find(k);
        var entries = new List<KeyValuePair<object, object?>>(Entries);
        if (i >= 0) entries[i] = new(k, value);
        else
        {
            if (Entries.Count >= MaxEntries) throw new RuleException($"A map can hold at most {MaxEntries:N0} entries.");
            entries.Insert(~i, new(k, value));
        }
        return new MapValue(entries);
    }

    /// <summary>Builds a map from entries already known to be in canonical order with distinct keys (reading stored state).</summary>
    public static MapValue FromSorted(List<KeyValuePair<object, object?>> entries)
    {
        for (var i = 1; i < entries.Count; i++)
            if (Compare(entries[i - 1].Key, entries[i].Key) >= 0) throw new RuleException("A stored map is out of order.");
        return new MapValue(entries);
    }
}
