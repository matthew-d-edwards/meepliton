using System.Text.Json.Nodes;

namespace Meepliton.Engine;

/// <summary>
/// What a <c>reveal</c> showed while a move ran (format reference, 41.6). Only a reader who could not see the piece just before
/// and can just after is kept a face, drawn by the same projection as their table, so it never holds more than they were shown.
/// </summary>
internal static class Glimpses
{
    /// <summary>The most faces kept of one move: enough to see what happened, and no more work for a move that turns up a whole deck.</summary>
    private const int Most = 12;

    /// <summary>For each of these pieces, the players who do not see it now. An onlooker is never shown anything by <c>reveal</c>.</summary>
    public static List<(string Piece, List<string> Readers)> Unseen(GameModel model, GameState state, IReadOnlyList<string> pieces)
    {
        if (state.Glimpses.Count >= Most) return [];
        var sight = Readers(state).Select(r => (Reader: r, Sees: HiddenIds.VisibleTo(model, state, r))).ToList();
        return pieces.Distinct().Select(p => (p, sight.Where(s => !s.Sees.Contains(p)).Select(s => s.Reader).ToList())).Where(x => x.Item2.Count > 0).ToList();
    }

    public static void Keep(GameModel model, GameState state, List<(string Piece, List<string> Readers)> unseen, EngineLimits limits)
    {
        if (unseen.Count == 0) return;
        var sight = Readers(state).ToDictionary(r => r, r => HiddenIds.VisibleTo(model, state, r));
        var watch = state.Watch;
        state.Watch = null; // drawing a face for its reader reads nothing on the mover's behalf
        try
        {
            foreach (var (piece, readers) in unseen)
            {
                var i = state.Glimpses.FindIndex(g => g.Piece == piece);
                var cards = i < 0 ? [] : new Dictionary<string, string>(state.Glimpses[i].Cards);
                foreach (var reader in readers.Where(r => sight[r].Contains(piece) && !cards.ContainsKey(r)))
                {
                    var card = JsonNode.Parse(Projection.Card(model, state, reader, limits, piece))!.AsObject();
                    // The id stays behind: the face was shown, not which piece to follow once it is out of sight.
                    card["id"] = $"glimpsed-{(i < 0 ? state.Glimpses.Count : i)}";
                    card.Remove("on");
                    cards[reader] = card.ToJsonString();
                }
                if (cards.Count == 0 || (i < 0 && state.Glimpses.Count >= Most)) continue;
                if (state.Glimpses.Count == 0) state.GlimpseSeq++;
                var kept = new Glimpse(piece, state.Location[piece], cards);
                if (i < 0) state.Glimpses.Add(kept);
                else state.Glimpses[i] = state.Glimpses[i] with { Cards = cards };
            }
        }
        finally
        {
            state.Watch = watch;
        }
    }

    private static IEnumerable<string> Readers(GameState state) => state.Players.Select(p => p.Id);
}
