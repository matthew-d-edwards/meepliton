namespace Meepliton.Engine;

/// <summary>
/// Which rules and modifiers count right now (format reference, 15.2): the definition's own, and those of pieces that are
/// in play, meaning in a place whose zone or board is marked <c>live</c>.
/// </summary>
internal static class LiveRules
{
    /// <summary>
    /// The rules to run for an event kind, each with the piece it belongs to (null for the definition's own rules):
    /// the definition's rules first, in definition order, then pieces' rules in the order the pieces entered their places.
    /// </summary>
    public static IEnumerable<(RuleDef Rule, string? Self)> RulesFor(GameModel model, GameState state, string kind)
    {
        IEnumerable<RuleDef> own = kind switch
        {
            RuleDef.Check => model.CheckRules,
            RuleDef.Always => model.StandingRules,
            _ => model.TriggeredRules.GetValueOrDefault(kind) ?? [],
        };
        var definitionRules = own.Select(r => (r, (string?)null));
        if (!model.HasLivePieces) return definitionRules;
        return definitionRules.Concat(LivePieces(model, state, k => k.RulesByEvent.ContainsKey(kind))
            .SelectMany(piece => state.Components[piece].Kind!.RulesByEvent[kind].Select(r => (r, (string?)piece))));
    }

    /// <summary>The pieces in play whose kind passes the filter, in the order they entered their places (ties in definition order).</summary>
    public static IEnumerable<string> LivePieces(GameModel model, GameState state, Func<PieceKind, bool> wanted) =>
        state.ComponentList
            .Where(c => c.Kind is { } k && wanted(k) && IsLive(model, state, c.Id))
            .OrderBy(c => state.Entered.GetValueOrDefault(c.Id))
            .Select(c => c.Id);

    /// <summary>True when the piece is in a live place; a piece on another piece counts where the outermost piece is.</summary>
    public static bool IsLive(GameModel model, GameState state, string piece)
    {
        var key = state.Location[piece];
        while (GameState.IsOnKey(key)) key = state.Location[key[GameState.OnPrefix.Length..]];
        if (model.PlaceByKey.TryGetValue(key, out var place)) return place.Board.Live;
        var bar = key.IndexOf('|');
        return model.ZoneById.TryGetValue(bar < 0 ? key : key[..bar], out var zone) && zone.Live;
    }
}
