using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>The card look the Workshop gives a deck must leave pieces without a suit and rank (pawns, tokens) with their own look.</summary>
public class CardLookScopeTests
{
    [Fact]
    public void A_look_scoped_to_pieces_with_a_suit_and_rank_leaves_pawns_alone()
    {
        var game = Game("""
            "components": [ { "id": "cards", "zone": "pile", "product": { "suit": ["hearts", "spades"], "rank": ["A", "K"] } },
                            { "id": "pawns", "zone": "pile", "count": 1, "props": { "kind": "pawn" } } ],
            "zones": [ { "id": "pile", "scope": "shared", "visibility": "public" } ],
            "view": { "card": {
              "label": "card.suit == null or card.rank == null ? null : card.rank + (card.suit == \"hearts\" ? \"H\" : \"S\")",
              "color": "card.suit == null ? null : (card.suit == \"hearts\" ? \"red\" : \"dark\")" } }
            """, 1, 2);
        using var view = GameEngine.Project(game, Start(game).RootElement, "p1");
        var labels = view.RootElement.GetProperty("zones").EnumerateArray().First(z => z.GetProperty("id").GetString() == "pile").GetProperty("cards").EnumerateArray()
            .Select(c => c.GetProperty("label").GetString()).ToArray();
        Assert.Contains("AH", labels);
        Assert.Contains("KS", labels);
        Assert.Contains("pawn", labels);
        Assert.Equal(5, labels.Length);
    }
}
