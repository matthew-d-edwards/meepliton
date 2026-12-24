namespace Meepliton.Engine;

/// <summary>What a <c>changed</c> rule watches (format reference, 21.2).</summary>
internal abstract record ChangeTarget;

/// <summary>A value of every thing of a kind: the game's or every player's, every piece of a type, every place of a zone or board.</summary>
/// <param name="Kind">Whose, as an <see cref="Owner"/> kind.</param>
/// <param name="On">What it is declared on: the piece type, or the zone or board; nothing for the game and players.</param>
/// <param name="OwnOnly">True for a rule written on a piece that names one of its own values: it only hears about its own piece.</param>
internal sealed record ValueTarget(char Kind, string On, string Name, bool OwnOnly = false) : ChangeTarget
{
    public bool PerPlayer => Kind == Owner.Player;
}

/// <summary>An expression that is worked out again after things happen; the rule fires when its value is no longer what it was.</summary>
/// <param name="PerPlayer">True when it speaks of <c>player</c>: it is worked out for each player, and the rule fires for each whose value changed.</param>
internal sealed record WatchTarget(CompiledExpr Expr, bool PerPlayer = false) : ChangeTarget;

/// <summary>The targets of every <c>changed</c> rule, worked out once when the definition is loaded.</summary>
internal sealed class ChangeIndex
{
    public static ChangeIndex Empty { get; } = new();

    /// <summary>By the rule's path (<c>rules[2]</c>, <c>components[0].rules[1]</c>). A rule whose target could not be worked out is absent.</summary>
    public Dictionary<string, ChangeTarget> Targets { get; } = [];

    /// <summary>The definition's rules that watch an expression, in definition order.</summary>
    public List<RuleDef> WatchedRules { get; } = [];

    /// <summary>The values some rule watches, as (whose, declared on, name). Only changes to these are reported, so games that watch nothing pay nothing.</summary>
    public HashSet<(char Kind, string On, string Name)> Heard { get; } = [];

    public ChangeTarget? Of(RuleDef rule) => Targets.GetValueOrDefault(rule.Path);
}

/// <summary>Working out what each <c>changed</c> rule watches. Runs last, because piece rules are read before zones and variables.</summary>
internal sealed partial class DefinitionLoader
{
    private ChangeIndex ResolveChangeTargets(
        IReadOnlyList<ComponentSetDef> sets, IReadOnlyList<ZoneDef> zones, IReadOnlyList<BoardDef> boards, IReadOnlyList<VarDef> vars, IReadOnlyList<RuleDef> rules)
    {
        var index = new ChangeIndex();
        void Add(RuleDef rule, ComponentSetDef? ownSet)
        {
            if (rule.On != "changed" || index.Targets.ContainsKey(rule.Path)) return;
            if (Classify(rule, ownSet, sets, zones, boards, vars) is not { } target) return;
            index.Targets[rule.Path] = target;
            if (target is ValueTarget v) index.Heard.Add((v.Kind, v.On, v.Name));
            else index.WatchedRules.Add(rule);
        }
        foreach (var rule in rules) Add(rule, null);
        foreach (var set in sets)
        {
            foreach (var rule in set.RuleList) Add(rule, set);
            foreach (var rule in set.ItemList.SelectMany(i => i.Rules)) Add(rule, set);
        }
        if (index.WatchedRules.Count > _limits.MaxWatchedExpressions)
            _bag.Error("rules", $"At most {_limits.MaxWatchedExpressions} rules may watch an expression.");
        return index;
    }

    /// <summary>
    /// 1. On a piece rule, a bare name is one of the piece's own values. 2. Otherwise a bare name is a variable; <c>player.x</c> and
    /// <c>game.x</c> are variables; <c>set.x</c>, <c>zone.x</c> and <c>board.x</c> (also written <c>.state.x</c>) are values of every
    /// thing of that kind. 3. Anything else is a watched expression.
    /// </summary>
    private ChangeTarget? Classify(
        RuleDef rule, ComponentSetDef? ownSet, IReadOnlyList<ComponentSetDef> sets, IReadOnlyList<ZoneDef> zones, IReadOnlyList<BoardDef> boards,
        IReadOnlyList<VarDef> vars)
    {
        var path = rule.Path + ".of";
        if (rule.Of is not { } of) return null;

        ChangeTarget? Variable(VarDef v)
        {
            if (v.Compute is null) return new ValueTarget(v.PerPlayer ? Owner.Player : Owner.Game, "", v.Id);
            // A worked-out value is stored nowhere, so nothing reports its changes: it is watched like any other expression.
            // ('game.x' is only a way of naming it here, so what is worked out is the plain name.)
            if (ownSet is null)
                return new WatchTarget(of with { Node = v.PerPlayer ? new GetExpr(new RefExpr("player"), v.Id) : new RefExpr(v.Id) }, v.PerPlayer);
            _bag.Error(path, $"'{v.Id}' is a worked-out value; a rule on a piece cannot watch it. Put the rule in the game's rules.");
            return null;
        }

        // A worked-out value of a thing is stored nowhere and heard by nothing: listen to what it is worked out from.
        bool WorkedOut(IEnumerable<VarDef> declared, string name)
        {
            if (!declared.Any(d => d.Id == name && d.Compute is not null)) return false;
            _bag.Error(path, $"'{name}' is a worked-out value of a piece or place; a rule cannot hear it change. Listen to what it is worked out from.");
            return true;
        }

        switch (of.Node)
        {
            case RefExpr r:
                if (ownSet is not null && WorkedOut(ownSet.Vars, r.Name)) return null;
                if (ownSet is not null && ownSet.Vars.Any(s => s.Id == r.Name)) return new ValueTarget(Owner.Piece, ownSet.Id, r.Name, OwnOnly: true);
                if (vars.FirstOrDefault(x => x.Id == r.Name) is { } variable) return Variable(variable);
                break;

            case GetExpr g when OwnerName(g) is { } owner:
                var prop = g.Prop;
                var isKind = false;
                if (owner is "player" or "game")
                {
                    isKind = true;
                    if (vars.FirstOrDefault(x => x.Id == prop && x.PerPlayer == (owner == "player")) is { } v) return Variable(v);
                }
                if (sets.FirstOrDefault(s => s.Id == owner) is { } set)
                {
                    isKind = true;
                    if (WorkedOut(set.Vars, prop)) return null;
                    if (set.Vars.Any(s => s.Id == prop)) return new ValueTarget(Owner.Piece, set.Id, prop);
                }
                if (zones.Cast<PlaceContainer>().Concat(boards).FirstOrDefault(c => c.Id == owner) is { } container)
                {
                    isKind = true;
                    if (WorkedOut(container.Vars, prop)) return null;
                    if (container.Vars.Any(d => d.Id == prop)) return new ValueTarget(Owner.Place, container.Id, prop);
                }
                // A variable of that name is a value like any other (leader.score): the expression is watched.
                if (!isKind || vars.Any(x => x.Id == owner && !x.PerPlayer)) break;
                _bag.Error(path, owner is "player" or "game" && !sets.Any(s => s.Id == owner) && !zones.Any(z => z.Id == owner) && !boards.Any(b => b.Id == owner)
                    ? $"There is no {(owner == "player" ? "player" : "shared")} variable '{prop}'."
                    : $"'{owner}' has no changeable property '{prop}'; add it under its 'vars'.");
                return null;
        }

        if (ownSet is not null)
        {
            _bag.Error(path, "A rule on a piece can watch its own properties or a named property, not an expression; put watched expressions in the game's rules.");
            return null;
        }
        return new WatchTarget(of, Binder.Mentions(of.Node, "player"));
    }

    /// <summary>The kind word of <c>units.wounded</c> or <c>market.state.open</c>; null when the property is read from anything else.</summary>
    private static string? OwnerName(GetExpr g) => g.Target switch
    {
        RefExpr r => r.Name,
        GetExpr { Prop: "state", Target: RefExpr r } => r.Name,
        _ => null,
    };
}
