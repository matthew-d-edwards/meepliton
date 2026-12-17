namespace Meepliton.Engine;

/// <summary>Abilities and modifiers of pieces (format reference, 15.2).</summary>
internal sealed partial class Interpreter
{
    /// <summary>
    /// Runs a script ability of a piece with <c>self</c> and <c>args</c> bound. A piece without that ability does nothing.
    /// The ability sees nothing of the caller's local names, like a procedure.
    /// </summary>
    public void RunAbility(string piece, string name, List<object?> args)
    {
        if (FindAbility(piece, name) is not { } ability) return;
        if (ability.Script is not { } script)
            throw new RuleException($"'{name}' is an expression ability; read it with ask(), not run().");
        _budget.EnterCall();
        try
        {
            Execute(script.Statements, AbilityScope(piece, args));
        }
        finally
        {
            _budget.ExitCall();
        }
    }

    /// <summary>Evaluates an expression ability of a piece. A piece without that ability gives nothing (null).</summary>
    public object? AskAbility(string piece, string name, List<object?> args)
    {
        if (FindAbility(piece, name) is not { } ability) return null;
        if (ability.Expr is not { } expression)
            throw new RuleException($"'{name}' is a script ability; run it with run(), not ask().");
        return EvaluateIsolated(expression.Node, AbilityScope(piece, args));
    }

    /// <summary>
    /// Passes a value through the modifier called <paramref name="name"/> of every piece in play, in the order the pieces
    /// entered their places. <c>subject</c> is bound inside the modifier (nothing when not given).
    /// </summary>
    public object? Modify(string name, object? value, object? subject)
    {
        foreach (var piece in LiveRules.LivePieces(Model, State, k => k.Modifiers.ContainsKey(name)))
        {
            var modifier = State.Components[piece].Kind!.Modifiers[name];
            if (modifier.OwnerOnly && !Values.Equal(HolderPlayer(piece), subject)) continue;
            var lambda = (LambdaExpr)modifier.Lambda.Node;
            var scope = new Scope(null);
            scope.Declare("self", piece);
            scope.Declare("subject", subject);
            scope.Declare(lambda.Param, value);
            value = EvaluateIsolated(lambda.Body, scope);
        }
        return value;
    }

    /// <summary>The player whose place the piece is in, looking through whatever it is stacked on; null for a shared place.</summary>
    public string? HolderPlayer(string piece)
    {
        var key = State.Location[piece];
        while (GameState.IsOnKey(key)) key = State.Location[key[GameState.OnPrefix.Length..]];
        var bar = key.IndexOf('|');
        return bar < 0 ? null : key[(bar + 1)..];
    }

    private AbilityDef? FindAbility(string piece, string name)
    {
        if (!State.Components.TryGetValue(piece, out var component))
            throw new RuleException($"{(piece.Length == 0 ? "A piece" : $"'{piece}'")} is not a piece.");
        State.Watch?.Note(piece); // what a piece can do says which piece it is
        return component.Kind?.Abilities.GetValueOrDefault(name);
    }

    private static Scope AbilityScope(string piece, List<object?> args)
    {
        var scope = new Scope(null);
        scope.Declare("self", piece);
        scope.Declare("args", args);
        return scope;
    }
}
