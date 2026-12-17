namespace Meepliton.Engine;

/// <summary>Builds the component instances of a game: shared sets first, then per-player sets in seat order.</summary>
internal static class ComponentTable
{
    public static List<ComponentDef> Build(GameModel model, IReadOnlyList<EnginePlayer> playersInSeatOrder)
    {
        var list = new List<ComponentDef>(model.SharedComponents);
        var n = list.Count;
        foreach (var player in playersInSeatOrder)
            foreach (var set in model.ComponentSets.Where(s => s.PerPlayer))
                foreach (var combo in Combinations(set))
                {
                    var props = new Dictionary<string, object?>(combo) { ["owner"] = player.Id };
                    for (var c = 0; c < set.Count; c++)
                        list.Add(new ComponentDef("c" + ++n, GameState.ZoneKey(set.Zone, player.Id), props));
                }
        return list;
    }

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
