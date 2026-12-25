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
    public static List<ComponentDef> Shared(IReadOnlyList<ComponentSetDef> sets, Func<ComponentSetDef, ItemDef?, int>? countOf = null)
    {
        var list = new List<ComponentDef>();
        foreach (var set in sets.Where(s => !s.PerPlayer)) Expand(set, null, list, set.Zone, countOf: countOf);
        return list;
    }

    /// <summary>
    /// Instances of the per-player sets: after all shared ones, player by player in seat order. A space of a board each
    /// player has (<paramref name="playerBoards"/>) is that space on the owner's own copy (format reference, 39.1).
    /// </summary>
    public static List<ComponentDef> PerPlayer(
        IReadOnlyList<ComponentSetDef> sets, IReadOnlyList<EnginePlayer> playersInSeatOrder, int firstNumber,
        Func<ComponentSetDef, ItemDef?, int>? countOf = null, IReadOnlySet<string>? playerBoards = null)
    {
        var list = new List<ComponentDef>();
        if (!sets.Any(s => s.PerPlayer)) return list;
        foreach (var p in playersInSeatOrder)
            foreach (var set in sets.Where(s => s.PerPlayer))
                Expand(set, p.Id, list, IsSpace(set.Zone) ? OwnSpace(set.Zone, p.Id, playerBoards) : PlaceContainer.KeyOf(set.Zone, p.Id), firstNumber, countOf, p.Seat, playerBoards);
        return list;
    }

    /// <summary>The key of a space as one player has it: unchanged on a shared board, <c>mat|player@space</c> on a board of their own.</summary>
    private static string OwnSpace(string key, string? owner, IReadOnlySet<string>? playerBoards)
    {
        var at = key.IndexOf('@');
        return owner is not null && at > 0 && playerBoards is not null && playerBoards.Contains(key[..at]) ? PlaceContainer.KeyOf(key[..at], owner) + key[at..] : key;
    }

    /// <summary>
    /// A piece made during play from a piece type (a set with no product), or from one of its items: its fixed properties
    /// and starting values.
    /// </summary>
    public static ComponentDef Spawn(ComponentSetDef type, ItemDef? item, string id, string startZone) =>
        new(id, type.Id, startZone, ComponentTable.Combinations(type, item)[0], type.Vars.Where(v => v.Compute is null).ToDictionary(v => v.Id, v => v.Initial),
            item?.Id, item?.Kind ?? type.Kind, item is null ? 0 : type.ItemList.ToList().IndexOf(item));

    /// <summary>A board space's key ("board@space"): a zone's id has no '@'.</summary>
    public static bool IsSpace(string key) => key.Contains('@');

    private static void Expand(
        ComponentSetDef set, string? owner, List<ComponentDef> into, string startZone, int firstNumber = 1, Func<ComponentSetDef, ItemDef?, int>? countOf = null, int seat = 0,
        IReadOnlySet<string>? playerBoards = null)
    {
        var state = new Dictionary<string, object?>();
        foreach (var v in set.Vars.Where(v => v.Compute is null)) state[v.Id] = v.Initial;
        countOf ??= (s, i) => i?.Count ?? s.Count;
        var index = 0;   // position within the set, across its items
        if (set.ItemList.Count == 0) ExpandKind(set, null, countOf(set, null), owner, into, startZone, firstNumber, state, ref index);
        else
            foreach (var item in set.ItemList)
                ExpandKind(set, item, countOf(set, item), owner, into, item.At is { } at && seat < at.Count ? OwnSpace(at[seat], owner, playerBoards) : startZone, firstNumber, state, ref index);
    }

    private static void ExpandKind(
        ComponentSetDef set, ItemDef? item, int count, string? owner, List<ComponentDef> into, string startZone, int firstNumber,
        Dictionary<string, object?> state, ref int index)
    {
        foreach (var combo in ComponentTable.Combinations(set, item))
        {
            if (owner is not null) combo["owner"] = owner;
            for (var c = 0; c < count; c++)
            {
                var number = firstNumber + into.Count;
                into.Add(new ComponentDef("c" + number, set.Id, startZone, combo, state, item?.Id, item?.Kind ?? set.Kind, index++));
            }
        }
    }
}

/// <summary>
/// Works out how many pieces each set and item makes for a table of a given size: the written number, or its expression
/// over <c>playerCount</c> (format reference, 15.2 and 16.2).
/// </summary>
internal sealed class CountResolver(GameModel model, int playerCount, EngineLimits limits)
{
    private readonly GameState _scratch = GameState.Scratch();

    public int Of(ComponentSetDef set, ItemDef? item)
    {
        var expr = item?.CountExpr ?? (item?.Count is null ? set.CountExpr : null);
        if (expr is null) return item?.Count ?? set.Count;
        var scope = new Scope(null);
        scope.Declare("playerCount", (long)playerCount);
        if (model.Options.Count > 0) scope.Declare("option", model.OptionValues);
        var value = RuleEvaluators.Create(model, _scratch, new Budget(limits), null, allowRandom: false).Evaluate(expr.Node, scope);
        if (value is not long n || n < 0 || n > limits.MaxComponents)
            throw new RuleException($"A count must be a whole number from 0 to {limits.MaxComponents}, not {Values.Str(value)} (with {playerCount} players).");
        return (int)n;
    }
}
