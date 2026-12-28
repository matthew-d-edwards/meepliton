using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Format reference, section 41.6: what a move showed and hid again. A face is kept for exactly the readers it was shown to,
/// until the next move.
/// </summary>
public class GlimpseTests
{
    private const string Cards = """
        "zones": [ { "id": "grid", "scope": "shared", "visibility": "hidden" } ],
        "components": [ { "id": "star", "zone": "grid", "count": 2, "props": { "face": "Sun" } } ],
        "view": { "card": { "label": "card.face" } },
        "phases": [ { "id": "main", "actions": ["flip", "peek", "wait"] } ],
        "actions": [
          { "id": "flip", "label": "Flip", "effect": "reveal(grid, players); reveal(grid, \"nobody\");" },
          { "id": "peek", "label": "Peek", "effect": "reveal(grid, me); reveal(grid, \"nobody\");" },
          { "id": "wait", "label": "Wait", "effect": "" } ]
        """;

    private static readonly string[] Readers = ["p1", "p2"];

    private static (CompiledGame Game, JsonDocument State) Table(ulong seed = 1)
    {
        var game = Compile(WithSections(Cards));
        return (game, Start(game, 2, seed));
    }

    private static JsonElement View(CompiledGame game, JsonDocument state, string viewer) => AutoLogTests.View(game, state, viewer);

    private static string[] Shown(JsonElement view) => view.TryGetProperty("glimpsed", out var glimpsed)
        ? glimpsed.GetProperty("pieces").EnumerateArray().Select(p => p.GetProperty("card").GetProperty("label").GetString()!).ToArray() : [];

    private static string LastLine(JsonElement view) => view.GetProperty("log").EnumerateArray().Last().GetString()!;

    [Fact]
    public void A_face_shown_to_all_and_turned_down_again_is_shown_and_said_to_everyone()
    {
        var (game, state) = Table();
        AutoLogTests.Move(game, ref state, "p1", "flip");
        // Someone watching from outside is shown nothing by reveal.
        Assert.False(View(game, state, "onlooker").TryGetProperty("glimpsed", out _));
        foreach (var reader in Readers)
        {
            var view = View(game, state, reader);
            Assert.Equal(["Sun", "Sun"], Shown(view));
            Assert.All(view.GetProperty("glimpsed").GetProperty("pieces").EnumerateArray(), p =>
            {
                Assert.True(p.GetProperty("down").GetBoolean());
                Assert.Equal("grid", p.GetProperty("at").GetString());
                Assert.DoesNotContain(p.GetProperty("card").GetProperty("id").GetString(), new[] { "c1", "c2" });
            });
            Assert.Contains("turned Sun, Sun face up, then face down", LastLine(view));
        }
    }

    [Fact]
    public void A_face_shown_to_one_player_is_not_given_to_anyone_else()
    {
        var (game, state) = Table();
        var before = new[] { "p2", "onlooker" }.ToDictionary(r => r, r => View(game, state, r).GetRawText());
        AutoLogTests.Move(game, ref state, "p1", "peek");

        Assert.Equal(["Sun", "Sun"], Shown(View(game, state, "p1")));
        Assert.Contains("Sun", LastLine(View(game, state, "p1")));
        foreach (var reader in before.Keys)
        {
            var view = View(game, state, reader);
            Assert.False(view.TryGetProperty("glimpsed", out _));
            Assert.DoesNotContain("Sun", view.GetRawText());
            Assert.Equal("Player 1 acted", LastLine(view));
        }
    }

    [Fact]
    public void A_face_already_in_sight_is_not_shown_again_and_the_next_move_forgets_the_last()
    {
        var (game, state) = Table();
        Do(game, ref state, "p1", "flip");
        Assert.NotEmpty(Shown(View(game, state, "p2")));
        Do(game, ref state, "p1", "wait");
        foreach (var reader in Readers.Append("onlooker")) Assert.False(View(game, state, reader).TryGetProperty("glimpsed", out _));
        Assert.DoesNotContain("Sun", state.RootElement.GetProperty("log").EnumerateArray().Last().GetString());
    }

    [Fact]
    public void Each_move_that_shows_something_counts_one_on()
    {
        var (game, state) = Table();
        Do(game, ref state, "p1", "flip");
        var first = View(game, state, "p2").GetProperty("glimpsed").GetProperty("seq").GetInt64();
        Do(game, ref state, "p1", "flip");
        Assert.Equal(first + 1, View(game, state, "p2").GetProperty("glimpsed").GetProperty("seq").GetInt64());
    }
}
