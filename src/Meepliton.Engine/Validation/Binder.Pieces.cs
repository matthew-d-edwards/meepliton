namespace Meepliton.Engine;

/// <summary>Checks of what pieces carry: abilities, rules and modifiers, and the calls that use them (format reference, 15.2).</summary>
internal sealed partial class Binder
{
    private void CheckPieces()
    {
        foreach (var set in _model.ComponentSets)
        {
            CheckBehaviour(set.AbilityList, set.RuleList, set.ModifierList);
            foreach (var item in set.ItemList) CheckBehaviour(item.Abilities, item.Rules, item.Modifiers);
        }
    }

    private void CheckBehaviour(IReadOnlyList<AbilityDef> abilities, IReadOnlyList<RuleDef> rules, IReadOnlyList<ModifierDef> modifiers)
    {
        foreach (var ability in abilities)
        {
            var ctx = new RuleContext { Slot = ability.Slot, AllowRandom = ability.IsScript };
            DeclareParameter(ctx, "self", null);
            DeclareParameter(ctx, "args", null);
            if (ability.Script is { } script) CheckScript(script, ctx);
            else CheckExpr(ability.Expr!.Node, ctx);
        }
        foreach (var rule in rules) CheckRule(rule, onPiece: true);
        foreach (var modifier in modifiers)
        {
            var ctx = new RuleContext { Slot = modifier.Lambda.Slot, AllowRandom = false };
            DeclareParameter(ctx, "self", null);
            DeclareParameter(ctx, "subject", null);
            CheckLambda((LambdaExpr)modifier.Lambda.Node, ctx);
        }
    }

    private IEnumerable<AbilityDef> AllAbilities() =>
        _model.ComponentSets.SelectMany(s => s.AbilityList.Concat(s.ItemList.SelectMany(i => i.Abilities)));

    /// <summary>Named calls that refer to abilities and modifiers by text: a name that nothing declares is almost certainly a typo.</summary>
    private void CheckPieceCall(CallExpr c, RuleContext ctx)
    {
        if (c.Fn == "ask" && c.Args is [_, LiteralExpr { Value: string name }, ..] && !AllAbilities().Any(a => a.Name == name && !a.IsScript))
            _bag.Error(ctx.Slot, c, $"ask(): no piece type or item has an expression ability called '{name}'.");
        else if (c.Fn == "modified" && c.Args is [LiteralExpr { Value: string modifier }, ..] && !AllModifierNames().Contains(modifier))
            _bag.Warning(ctx.Slot, c, $"modified(): no piece type or item has a modifier called '{modifier}', so the value never changes.");
    }

    private void CheckPieceCommand(DoStmt d, RuleContext ctx)
    {
        if (d.Fn == "run" && d.Args is [_, LiteralExpr { Value: string name }, ..] && !AllAbilities().Any(a => a.Name == name && a.IsScript))
            _bag.Error(ctx.Slot, d, $"run(): no piece type or item has a script ability called '{name}'.");
    }

    private HashSet<string> AllModifierNames() =>
        _model.ComponentSets.SelectMany(s => s.ModifierList.Concat(s.ItemList.SelectMany(i => i.Modifiers))).Select(m => m.Name).ToHashSet();

    /// <summary>Checks a literal <c>create("type")</c> or <c>create("type/item")</c>.</summary>
    private void CheckCreate(DoStmt d, RuleContext ctx)
    {
        if (d.Args is not [LiteralExpr { Value: string spec }, ..]) return;
        if (_model.FindPieceType(spec) is not { } found)
        {
            _bag.Error(ctx.Slot, d, $"create(): there is no piece type '{spec}'.");
            return;
        }
        var (type, item) = found;
        if (type.PerPlayer || type.Product.Count > 0)
            _bag.Error(ctx.Slot, d, $"create(): '{type.Id}' cannot be made during play; use a piece type with no product and no perPlayer.");
        else if (item is null && type.ItemList.Count > 0)
            _bag.Error(ctx.Slot, d, $"create(): '{type.Id}' has items; say which one, for example \"{type.Id}/{type.ItemList[0].Id}\".");
    }
}
