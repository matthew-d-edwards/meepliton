namespace Meepliton.Engine;

/// <summary>Warns about an action whose choices multiply past what a list of moves can hold (format reference, 24.1).</summary>
internal sealed partial class Binder
{
    private static readonly string[] SameSizeOrSmaller = ["filter", "sortBy", "reverse", "distinct", "without", "take"];

    /// <summary>
    /// The leading <c>pick</c> parameters of an action are listed one move per combination. When the sizes that can be read off
    /// the definition (a whole board's spaces or links, the players, a written-out list or range) multiply to more than the cap,
    /// the list will be cut short. Sizes that cannot be read off count as one, so the warning is never given on a guess.
    /// </summary>
    private void CheckListingSize()
    {
        var cap = EngineLimits.Default.MaxLegalActions;
        for (var i = 0; i < _model.Actions.Count; i++)
        {
            var action = _model.Actions[i];
            long combinations = 1;
            var counted = 0;
            foreach (var p in action.Params.TakeWhile(p => p.Kind == ParamKind.Pick))
            {
                if (p.From is null || MostCandidates(p.From.Node) is not { } size || size <= 1) continue;
                combinations = Math.Min(combinations * size, int.MaxValue);
                counted++;
            }
            if (counted >= 2 && combinations > cap)
                _bag.Warning($"actions[{i}].params",
                    $"'{action.Id}' can have up to {combinations:N0} combinations of its choices, and only the first {cap:N0} moves are listed for a player. " +
                    "The others can still be played but are not offered; make a later choice depend on an earlier one so fewer are possible, or split the action in two.");
        }
    }

    /// <summary>The most candidates an expression can give, when that can be read off the definition; null otherwise.</summary>
    private long? MostCandidates(Expr e) => e switch
    {
        CallExpr { Fn: "cells", Args: [RefExpr b] } when _model.BoardById.TryGetValue(b.Name, out var board) =>
            board.Spaces.Count(s => s.Props.ContainsKey("row") && s.Props.ContainsKey("col")),
        CallExpr { Fn: "corners", Args: [RefExpr b] } when _model.BoardById.TryGetValue(b.Name, out var board) =>
            board.Spaces.Count(s => s.Props.GetValueOrDefault(BoardGenerators.CornerProp) is true),
        CallExpr { Fn: "spaces", Args: [RefExpr b] } when _model.BoardById.TryGetValue(b.Name, out var board) => board.Spaces.Count,
        CallExpr { Fn: "links", Args: [RefExpr b, ..] } when _model.BoardById.TryGetValue(b.Name, out var board) => board.Links.Count,
        CallExpr { Fn: "range", Args: [LiteralExpr { Value: long from }, LiteralExpr { Value: long to }] } => Math.Max(0, to - from + 1),
        CallExpr c when SameSizeOrSmaller.Contains(c.Fn) && c.Args.Count > 0 && !_model.FunctionById.ContainsKey(c.Fn) => MostCandidates(c.Args[0]),
        RefExpr { Name: "players" or "order" } => _model.Meta.MaxPlayers,
        ListExpr l => l.Items.Count,
        _ => null,
    };
}
