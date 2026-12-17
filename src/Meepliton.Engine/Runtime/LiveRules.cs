namespace Meepliton.Engine;

/// <summary>Rules that belong to the definition and, later, to pieces in play (format reference, 15.2).</summary>
internal static class LiveRules
{
    /// <summary>
    /// The rules to run for an event kind, each with the piece it belongs to (null for the definition's own rules):
    /// the definition's rules first, in definition order.
    /// </summary>
    public static IEnumerable<(RuleDef Rule, string? Self)> RulesFor(GameModel model, GameState state, string kind)
    {
        IEnumerable<RuleDef> own = kind switch
        {
            RuleDef.Check => model.CheckRules,
            RuleDef.Always => model.StandingRules,
            _ => model.TriggeredRules.GetValueOrDefault(kind) ?? [],
        };
        return own.Select(r => (r, (string?)null));
    }
}
