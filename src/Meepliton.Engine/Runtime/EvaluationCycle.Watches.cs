namespace Meepliton.Engine;

/// <summary>
/// Watched expressions (format reference, 21.2): a rule with <c>on: "changed"</c> whose <c>of</c> is an expression such as
/// <c>count(deck)</c>. The last value of each is kept in the state (<see cref="GameState.Watched"/>). Whenever React has
/// nothing left to do and something has been done since the values were last worked out, they are worked out again, in
/// definition order; each one that differs is stored and becomes an event only its own rule reacts to. So a value that changes
/// and changes back before React is done fires nothing, and watched values settle before standing rules are looked at.
/// A game that watches nothing does none of this.
/// </summary>
internal sealed partial class EvaluationCycle
{
    /// <summary>
    /// True when something has been done since the watched values were last worked out. It starts true: every action does
    /// something before React, and whatever changed the state outside a cycle (a move taken back, a withdrawn choice) is seen
    /// by the next one. Never stored.
    /// </summary>
    private bool _watchDirty = true;

    /// <summary>Game creation: the values right after <c>setup</c> are what later values are compared with; nothing fires.</summary>
    private void PrimeWatches()
    {
        foreach (var rule in model.Changes.WatchedRules) state.Watched[rule.Id] = WatchedValue(rule);
        _watchDirty = false;
    }

    /// <summary>Works the watched values out again when something was done; true when one changed, so there is an event to react to.</summary>
    private bool CheckWatches()
    {
        var rules = model.Changes.WatchedRules;
        if (rules.Count == 0 || !_watchDirty) return false;
        _watchDirty = false;
        var changed = false;
        foreach (var rule in rules)
        {
            var value = WatchedValue(rule);
            if (!state.Watched.TryGetValue(rule.Id, out var before))
            {
                state.Watched[rule.Id] = value; // never seen before: this is what it is compared with from now on
                continue;
            }
            if (Values.Equal(before, value)) continue;
            state.Watched[rule.Id] = value;
            if (PerPlayer(rule) && before is List<object?> was && value is List<object?> now && was.Count == now.Count)
            {
                // One event for each player whose value is no longer what it was, in seat order.
                for (var i = 0; i < now.Count; i++)
                    if (!Values.Equal(was[i], now[i])) state.Events.Enqueue(new WatchChanged(rule.Id, was[i], now[i], state.Players[i].Id));
            }
            else state.Events.Enqueue(new WatchChanged(rule.Id, before, value));
            changed = true;
        }
        return changed;
    }

    private bool PerPlayer(RuleDef rule) => model.Changes.Of(rule) is WatchTarget { PerPlayer: true };

    /// <summary>
    /// The value of a rule's watched expression now, in the form values are stored in. It is worked out for the game, not for
    /// the player who moved: no <c>me</c>, no <c>random</c>, and within its own small allowance of steps. One that speaks of
    /// <c>player</c> is worked out for each player, each within that allowance, and kept as a list in seat order.
    /// </summary>
    private object? WatchedValue(RuleDef rule) =>
        PerPlayer(rule) ? state.Players.Select(p => WatchedValue(rule, p.Id)).ToList() : WatchedValue(rule, null);

    private object? WatchedValue(RuleDef rule, string? player)
    {
        var expression = ((WatchTarget)model.Changes.Of(rule)!).Expr;
        var most = budget.Limits.MaxWatchSteps;
        budget.BeginCap(most, $"The watched value of rule '{rule.Id}' took more than {most:N0} steps; watch something simpler.");
        try
        {
            var scope = new Scope(null);
            if (player is not null) scope.Declare("player", player);
            var value = Values.Wire(Evaluator(null, allowRandom: false).Evaluate(expression.Node, scope));
            if (!Values.IsStorable(value))
                throw new RuleException($"it gives {Values.TypeName(value)}, which cannot be kept; watch a number, text, true or false, a piece, a player, a place or a list of those.");
            return value;
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            throw new RuleException($"The watched value of rule '{rule.Id}' could not be worked out: {e.Message}");
        }
        finally
        {
            budget.EndCap();
        }
    }
}
