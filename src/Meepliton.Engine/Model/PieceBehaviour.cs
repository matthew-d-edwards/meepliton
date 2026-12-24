namespace Meepliton.Engine;

/// <summary>
/// A named piece ability (format reference, 15.2): either a script (<c>run(piece, "name")</c>) or an expression
/// (<c>ask(piece, "name")</c>). Exactly one of the two is set.
/// </summary>
internal sealed record AbilityDef(string Name, CompiledScript? Script, CompiledExpr? Expr)
{
    public bool IsScript => Script is not null;

    public Slot Slot => Script?.Slot ?? Expr!.Slot;
}

/// <summary>A modifier: a lambda <c>v =&gt; ...</c> that a live piece applies to a value when a rule asks <c>modified("name", v)</c>.</summary>
/// <param name="OwnerOnly">True when the modifier only applies where <c>holderPlayer(self)</c> is the <c>subject</c>.</param>
internal sealed record ModifierDef(string Name, CompiledExpr Lambda, bool OwnerOnly = false);

/// <summary>One kind of piece inside a piece type (<c>items</c> in a component set): its own properties, count and behaviour.</summary>
/// <param name="Count">How many copies; null means the set's own count.</param>
internal sealed record ItemDef(
    string Id, int? Count, IReadOnlyList<(string Key, object? Value)> Props,
    IReadOnlyList<AbilityDef> Abilities, IReadOnlyList<RuleDef> Rules, IReadOnlyList<ModifierDef> Modifiers)
{
    /// <summary>What a piece of this item can do: the set's behaviour with the item's laid over it. Set by the loader.</summary>
    public PieceKind? Kind { get; init; }

    /// <summary>The board spaces these pieces start on (<c>at</c>), by seat for a player's own pieces; null for the set's zone.</summary>
    public IReadOnlyList<string>? At { get; init; }

    /// <summary>When the count is written as an expression over <c>playerCount</c>.</summary>
    public CompiledExpr? CountExpr { get; init; }
}

/// <summary>
/// The behaviour of one kind of piece, merged from its set and its item: abilities and modifiers of the item replace
/// those of the set with the same name; rules add up (the set's first).
/// </summary>
internal sealed class PieceKind
{
    private PieceKind(
        IReadOnlyDictionary<string, AbilityDef> abilities, IReadOnlyList<RuleDef> rules, IReadOnlyDictionary<string, ModifierDef> modifiers)
    {
        Abilities = abilities;
        Rules = rules;
        Modifiers = modifiers;
        RulesByEvent = rules.GroupBy(r => r.On).ToDictionary(g => g.Key, g => (IReadOnlyList<RuleDef>)g.ToList());
    }

    public IReadOnlyDictionary<string, AbilityDef> Abilities { get; }
    public IReadOnlyList<RuleDef> Rules { get; }
    public IReadOnlyDictionary<string, ModifierDef> Modifiers { get; }

    /// <summary>The rules by event name (<c>moved</c>, <c>always</c>, <c>check</c>, ...), in order.</summary>
    public IReadOnlyDictionary<string, IReadOnlyList<RuleDef>> RulesByEvent { get; }

    /// <summary>The kind for a set (<paramref name="inherited"/> null) or for one of its items; null when nothing is declared at all.</summary>
    public static PieceKind? Merge(
        PieceKind? inherited, IReadOnlyList<AbilityDef> abilities, IReadOnlyList<RuleDef> rules, IReadOnlyList<ModifierDef> modifiers)
    {
        if (inherited is null && abilities.Count == 0 && rules.Count == 0 && modifiers.Count == 0) return null;
        if (inherited is not null && abilities.Count == 0 && rules.Count == 0 && modifiers.Count == 0) return inherited;
        var a = new Dictionary<string, AbilityDef>(inherited?.Abilities ?? new Dictionary<string, AbilityDef>());
        foreach (var x in abilities) a[x.Name] = x;
        var m = new Dictionary<string, ModifierDef>(inherited?.Modifiers ?? new Dictionary<string, ModifierDef>());
        foreach (var x in modifiers) m[x.Name] = x;
        return new PieceKind(a, [.. inherited?.Rules ?? [], .. rules], m);
    }
}
