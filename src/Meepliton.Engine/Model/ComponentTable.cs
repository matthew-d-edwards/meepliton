namespace Meepliton.Engine;

/// <summary>Expands component sets into property combinations.</summary>
internal static class ComponentTable
{
    /// <summary>
    /// The property sets of a component set: one per product combination (last key varies fastest), plus the set's constants,
    /// then the item's own properties and its id (as <c>item</c>) laid over them.
    /// </summary>
    public static List<Dictionary<string, object?>> Combinations(ComponentSetDef set, ItemDef? item = null)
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
        {
            foreach (var (key, value) in set.Props) combo[key] = value;
            if (item is null) continue;
            foreach (var (key, value) in item.Props) combo[key] = value;
            combo[DefinitionLoader.ItemProperty] = item.Id;
        }
        return combos;
    }
}

/// <summary>Builds component instances: the shared ones when the definition loads, per-player ones when a game starts.</summary>
internal static class ComponentLayout
{
    /// <summary>Instances of every shared set, ids <c>c1</c>, <c>c2</c>, ... in definition order.</summary>
    public static List<ComponentDef> Shared(IReadOnlyList<ComponentSetDef> sets)
    {
        var list = new List<ComponentDef>();
        foreach (var set in sets.Where(s => !s.PerPlayer)) Expand(set, null, list, set.Zone);
        return list;
    }

    /// <summary>Instances of the per-player sets: after all shared ones, player by player in seat order.</summary>
    public static List<ComponentDef> PerPlayer(IReadOnlyList<ComponentSetDef> sets, IReadOnlyList<EnginePlayer> playersInSeatOrder, int firstNumber)
    {
        var list = new List<ComponentDef>();
        if (!sets.Any(s => s.PerPlayer)) return list;
        foreach (var p in playersInSeatOrder)
            foreach (var set in sets.Where(s => s.PerPlayer))
                Expand(set, p.Id, list, GameState.ZoneKey(set.Zone, p.Id), firstNumber);
        return list;
    }

    /// <summary>
    /// A piece made during play from a piece type (a set with no product), or from one of its items: its fixed properties
    /// and starting values.
    /// </summary>
    public static ComponentDef Spawn(ComponentSetDef type, ItemDef? item, string id, string startZone) =>
        new(id, type.Id, startZone, ComponentTable.Combinations(type, item)[0], type.State.ToDictionary(s => s.Key, s => s.Initial),
            item?.Id, item?.Kind ?? type.Kind);

    private static void Expand(ComponentSetDef set, string? owner, List<ComponentDef> into, string startZone, int firstNumber = 1)
    {
        var state = new Dictionary<string, object?>();
        foreach (var (key, initial) in set.State) state[key] = initial;
        if (set.ItemList.Count == 0) ExpandKind(set, null, set.Count, owner, into, startZone, firstNumber, state);
        else
            foreach (var item in set.ItemList)
                ExpandKind(set, item, item.Count ?? set.Count, owner, into, startZone, firstNumber, state);
    }

    private static void ExpandKind(
        ComponentSetDef set, ItemDef? item, int count, string? owner, List<ComponentDef> into, string startZone, int firstNumber,
        Dictionary<string, object?> state)
    {
        foreach (var combo in ComponentTable.Combinations(set, item))
        {
            if (owner is not null) combo["owner"] = owner;
            for (var c = 0; c < count; c++)
            {
                var number = firstNumber + into.Count;
                into.Add(new ComponentDef("c" + number, set.Id, startZone, combo, state, item?.Id, item?.Kind ?? set.Kind));
            }
        }
    }
}
