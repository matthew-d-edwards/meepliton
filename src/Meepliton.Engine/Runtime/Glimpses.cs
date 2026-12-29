using System.Text.Json.Nodes;

namespace Meepliton.Engine;

/// <summary>
/// What a <c>reveal</c> showed while a move ran (format reference, 41.6). Only a reader who could not see the piece just before
/// and can just after is kept a face, drawn by the same projection as their table, so it never holds more than they were shown.
/// Each reader's faces are kept, counted and numbered apart, so nothing a reader is given tells what another was shown.
/// </summary>
internal static class Glimpses
{
    /// <summary>The most faces one reader is kept of one move: enough to see what happened, and no more work for a move that turns up a whole deck.</summary>
    public const int Most = 12;

    /// <summary>For each of these pieces, the players who do not see it now and can still be kept a face. An onlooker is never shown anything by <c>reveal</c>.</summary>
    public static List<(string Piece, List<string> Readers)> Unseen(GameModel model, GameState state, IReadOnlyList<string> pieces)
    {
        var sight = Readers(state).Where(r => Kept(state, r) < Most).Select(r => (Reader: r, Sees: HiddenIds.VisibleTo(model, state, r))).ToList();
        if (sight.Count == 0) return [];
        // What lies on a piece comes into sight with it.
        IEnumerable<string> WithCarried(string piece) => (state.Zones.GetValueOrDefault(GameState.OnKey(piece)) ?? []).SelectMany(WithCarried).Prepend(piece);
        return pieces.SelectMany(WithCarried).Distinct().Select(p => (p, sight.Where(s => !s.Sees.Contains(p)).Select(s => s.Reader).ToList())).Where(x => x.Item2.Count > 0).ToList();
    }

    public static void Keep(GameModel model, GameState state, List<(string Piece, List<string> Readers)> unseen, EngineLimits limits)
    {
        if (unseen.Count == 0) return;
        var sight = unseen.SelectMany(u => u.Readers).Distinct().ToDictionary(r => r, r => HiddenIds.VisibleTo(model, state, r));
        var watch = state.Watch;
        state.Watch = null; // drawing a face for its reader reads nothing on the mover's behalf
        try
        {
            foreach (var (piece, readers) in unseen)
                foreach (var reader in readers.Where(r => sight[r].Contains(piece)))
                {
                    if (!state.Glimpses.TryGetValue(reader, out var kept)) kept = state.Glimpses[reader] = [];
                    if (kept.Count >= Most || kept.Any(g => g.Piece == piece)) continue;
                    // The id stays behind (the view numbers the face when it is drawn): the face was shown, not which piece to follow.
                    var card = JsonNode.Parse(Projection.Card(model, state, reader, limits, piece))!.AsObject();
                    card["id"] = "";
                    if (kept.Count == 0) state.GlimpseSeq[reader] = state.GlimpseSeq.GetValueOrDefault(reader) + 1;
                    kept.Add(new Glimpse(piece, state.OutermostPlace(piece), card.ToJsonString()));
                }
        }
        finally
        {
            state.Watch = watch;
        }
    }

    private static int Kept(GameState state, string reader) => state.Glimpses.GetValueOrDefault(reader)?.Count ?? 0;

    private static IEnumerable<string> Readers(GameState state) => state.Players.Select(p => p.Id);
}
