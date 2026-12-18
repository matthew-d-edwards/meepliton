namespace Meepliton.Engine;

/// <summary>Checks of what pieces carry: abilities, rules and modifiers, and the calls that use them (format reference, 15.2).</summary>
internal sealed partial class Binder
{
    private void CheckPieces()
    {
        foreach (var set in _model.ComponentSets)
        {
            CheckCount(set.CountExpr);
            foreach (var item in set.ItemList) CheckCount(item.CountExpr);
            CheckBehaviour(set.AbilityList, set.RuleList, set.ModifierList);
            foreach (var item in set.ItemList) CheckBehaviour(item.Abilities, item.Rules, item.Modifiers);
        }
    }

    private void CheckCount(CompiledExpr? count)
    {
        if (count is null) return;
        var ctx = new RuleContext { Slot = count.Slot, AllowRandom = false, Isolated = true };
        ctx.Scopes[0]["playerCount"] = LocalKind.Parameter;
        if (_model.Options.Count > 0) ctx.Scopes[0]["option"] = LocalKind.Parameter;
        CheckExpr(count.Node, ctx);
    }

    /// <summary>
    /// A count that depends on <c>playerCount</c> is worked out for every number of players the game allows, so a count that
    /// fails or gives too many pieces is found now and not when a table is created.
    /// </summary>
    private void CheckCountsPerPlayerCount()
    {
        if (!_model.HasCountExpressions || _bag.HasErrors) return;
        for (var n = _model.Meta.MinPlayers; n <= _model.Meta.MaxPlayers; n++)
        {
            try
            {
                var resolver = new CountResolver(_model, n, EngineLimits.Default);
                var players = Enumerable.Range(1, n).Select(i => new EnginePlayer("p" + i, "P" + i, i - 1)).ToList();
                var shared = ComponentLayout.Shared(_model.ComponentSets, resolver.Of);
                var owned = ComponentLayout.PerPlayer(_model.ComponentSets, players, shared.Count + 1, resolver.Of);
                if (shared.Count + owned.Count > EngineLimits.Default.MaxComponents)
                    _bag.Error("components", $"With {n} players the game has more than {EngineLimits.Default.MaxComponents} component instances.");
            }
            catch (RuleException e)
            {
                _bag.Error("components", e.Message);
                return;
            }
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

    /// <summary>True when some piece type or item declares a fixed or changeable property with this name.</summary>
    private bool PieceHasProperty(string name) =>
        _model.ComponentSets.Any(set =>
            set.Props.Any(p => p.Key == name) || set.Product.Any(p => p.Key == name) || set.State.Any(st => st.Key == name)
            || set.ItemList.Any(i => i.Props.Any(p => p.Key == name)));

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
            _bag.Error(ctx.Slot, d, $"create(): '{type.Id}' cannot be made during play; use a piece type with no product that is not made for each player.");
        else if (item is null && type.ItemList.Count > 0)
            _bag.Error(ctx.Slot, d, $"create(): '{type.Id}' has items; say which one, for example \"{type.Id}/{type.ItemList[0].Id}\".");
    }
}
