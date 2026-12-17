namespace Meepliton.Engine;

/// <summary>
/// The single seam between game flow (zones, phases, projection, simulation) and rule evaluation.
/// Everything outside <c>Runtime/Interpreter.cs</c> and <c>Language/</c> calls rules through this.
/// </summary>
internal interface IRuleEvaluator
{
    object? Evaluate(Expr expression, Scope scope);

    void Execute(IReadOnlyList<Stmt> script, Scope scope);
}

internal static class RuleEvaluators
{
    /// <summary>Creates the evaluator for one context.</summary>
    /// <param name="me">The acting or viewing player; null in setup and phase entry.</param>
    /// <param name="allowRandom">False in require, from, view and functions.</param>
    public static IRuleEvaluator Create(GameModel model, GameState state, Budget budget, string? me, bool allowRandom) =>
        new Interpreter(model, state, budget, me, allowRandom);
}
