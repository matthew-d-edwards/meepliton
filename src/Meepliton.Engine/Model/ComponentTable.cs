namespace Meepliton.Engine;

/// <summary>Expands component sets into property combinations.</summary>
internal static class ComponentTable
{
    /// <summary>The property sets of a component set: one per product combination (last key varies fastest), plus constants.</summary>
    public static List<Dictionary<string, object?>> Combinations(ComponentSetDef set)
    {
        var combos = new List<Dictionary<string, object?>>();
        if (set.Product.Count == 0) combos.Add(new Dictionary<string, object?>());
        else
        {
            var index = new int[set.Product.Count];
            while (true)
            {
                var combo = new Dictionary<string, object?>();
                for (var k = 0; k < index.Length; k++) combo[set.Product[k].Key] = set.Product[k].Values[index[k]];
                combos.Add(combo);
                var pos = index.Length - 1;
                while (pos >= 0 && ++index[pos] == set.Product[pos].Values.Count) index[pos--] = 0;
                if (pos < 0) break;
            }
        }
        foreach (var combo in combos)
            foreach (var (key, value) in set.Props) combo[key] = value;
        return combos;
    }
}
