using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The two bundled examples that use section 21: Checkers crowns through a change rule on <c>men.king</c> and is played by
/// dragging; Crazy Eights declares its suit as a choice, watches the draw pile and maps drags, a double click and keys.
/// </summary>
public class ProofExampleTests
{
    private static CompiledGame Checkers => Example("checkers");
    private static CompiledGame Eights => Example("crazy-eights");

    private static readonly string[] Crowns = Enumerable.Range(1, 24).Select(i => "c" + i).ToArray();

    /// <summary>A checkers position: p1's man c25 and p2's man c37 where given; every other man is off the board.</summary>
    private static JsonDocument Position(string mine, string theirs) =>
        Edit(Start(Checkers, 2), s => Arrange(s, "captured", ("crownBox", Crowns), (mine, ["c25"]), (theirs, ["c37"])));

    private static string[] Log(JsonDocument state) => state.RootElement.GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToArray();

    private static bool IsKing(JsonDocument state, string piece) =>
        state.RootElement.GetProperty("pieces").TryGetProperty(piece, out var p) && p.GetProperty("state").GetProperty("king").GetBoolean();

    private static JsonElement Legal(CompiledGame game, JsonDocument state, string player, string type)
    {
        using var view = GameEngine.Project(game, state.RootElement, player);
        return view.RootElement.GetProperty("legalActions").EnumerateArray().First(a => a.GetProperty("type").GetString() == type).Clone();
    }

    // ---- checkers ----

    [Fact]
    public void A_man_that_steps_onto_the_far_row_is_crowned_by_the_rule()
    {
        var state = Position("grid@1,2", "grid@5,4");
        var result = Do(Checkers, ref state, "p1", "step", new { piece = "c25", to = "grid@0,1" });
        Assert.True(result.Accepted, result.Rejection);
        Assert.True(IsKing(state, "c25"));
        Assert.Equal(["c24"], Zone(state, "on@c25"));                       // the top crown, put on by the rule
        Assert.Equal(23, Zone(state, "crownBox").Length);
        Assert.Equal(0, GlobalVar(state, "quiet").GetInt32());
        Assert.Equal(["Player 1 moves to row 1, column 2.", "Player 1 is crowned a king!"], Log(state)[^2..]);   // the effect, then the rule
    }

    [Fact]
    public void A_man_that_jumps_onto_the_far_row_is_crowned_and_stops_jumping()
    {
        var state = Position("grid@2,3", "grid@1,2");
        var result = Do(Checkers, ref state, "p1", "jump", new { piece = "c25", to = "grid@0,1" });
        Assert.True(result.Accepted, result.Rejection);
        Assert.True(IsKing(state, "c25"));
        Assert.Equal(["c24"], Zone(state, "on@c25"));
        Assert.Contains("c37", Zone(state, "captured"));
        Assert.Equal(JsonValueKind.Null, GlobalVar(state, "chain").ValueKind);
        Assert.Equal(["Player 1 jumps to row 1, column 2 and captures a piece.", "Player 1 is crowned a king!"], Log(state)[^2..]);
    }

    [Fact]
    public void An_ordinary_step_crowns_nobody()
    {
        var state = Position("grid@5,2", "grid@1,4");
        Assert.True(Do(Checkers, ref state, "p1", "step", new { piece = "c25", to = "grid@4,1" }).Accepted);
        Assert.False(IsKing(state, "c25"));
        Assert.Equal(24, Zone(state, "crownBox").Length);
        Assert.DoesNotContain(Log(state), l => l.Contains("crowned"));
    }

    [Fact]
    public void Taking_the_crowning_move_back_takes_the_crown_back_and_doing_it_again_crowns_once()
    {
        var state = Position("grid@1,2", "grid@5,4");
        Assert.True(Do(Checkers, ref state, "p1", "step", new { piece = "c25", to = "grid@0,1" }).Accepted);
        var back = Do(Checkers, ref state, "p1", "$undo");
        Assert.True(back.Accepted, back.Rejection);
        Assert.False(IsKing(state, "c25"));
        Assert.Equal(24, Zone(state, "crownBox").Length);
        Assert.Equal(["c25"], Zone(state, "grid@1,2"));

        Assert.True(Do(Checkers, ref state, "p1", "step", new { piece = "c25", to = "grid@0,3" }).Accepted);
        Assert.True(IsKing(state, "c25"));
        Assert.Equal(23, Zone(state, "crownBox").Length);
        Assert.Single(Log(state), l => l == "Player 1 is crowned a king!");
    }

    [Fact]
    public void Checkers_moves_can_be_dragged_from_the_piece_to_where_it_lands()
    {
        using var start = Start(Checkers, 2);
        Assert.Equal("""{"drag":{"piece":"piece","to":"to"}}""", Legal(Checkers, start, "p1", "step").GetProperty("input").GetRawText());
        var jumping = Position("grid@2,3", "grid@1,2");
        Assert.Equal("""{"drag":{"piece":"piece","to":"to"}}""", Legal(Checkers, jumping, "p1", "jump").GetProperty("input").GetRawText());
    }

    // ---- crazy eights ----

    /// <summary>A game where p1 can only draw and one card is left to draw: everything else is in p2's hand.</summary>
    private static JsonDocument LastCardToDraw()
    {
        var state = Start(Eights, 2, seed: 4);
        var playable = GameEngine.GetLegalActions(Eights, state.RootElement, "p1")
            .Where(a => a.Params.ContainsKey("card")).Select(a => a.Params["card"].GetString()!).ToHashSet();
        return Edit(state, s =>
        {
            var zones = s["zones"]!.AsObject();
            var mine = zones["hand|p1"]!.AsArray().Select(c => c!.GetValue<string>()).ToList();
            var deck = zones["deck"]!.AsArray().Select(c => c!.GetValue<string>()).ToList();
            var theirs = zones["hand|p2"]!.AsArray().Select(c => c!.GetValue<string>()).ToList();
            theirs.AddRange(mine.Where(playable.Contains));
            theirs.AddRange(deck.Take(deck.Count - 1));
            zones["hand|p1"] = Json(mine.Where(c => !playable.Contains(c)));
            zones["deck"] = Json(deck.Skip(deck.Count - 1));
            zones["hand|p2"] = Json(theirs);
        });
    }

    [Fact]
    public void Drawing_the_last_card_says_the_draw_pile_is_empty()
    {
        var state = LastCardToDraw();
        Assert.Equal(37, state.RootElement.GetProperty("watched").GetProperty("deckOut").GetInt32());   // what it was after setup
        var result = Do(Eights, ref state, "p1", "draw");
        Assert.True(result.Accepted, result.Rejection);
        Assert.Empty(Zone(state, "deck"));
        Assert.Equal(["Player 1 draws a card.", "The draw pile is empty."], Log(state)[^2..]);
        Assert.Equal(0, state.RootElement.GetProperty("watched").GetProperty("deckOut").GetInt32());

        // p2 plays on: the pile is still empty, and the rule does not say so again.
        var next = GameEngine.GetLegalActions(Eights, state.RootElement, "p2")[0];
        var played = GameEngine.Apply(Eights, state.RootElement, "p2", JsonSerializer.SerializeToElement(new { type = next.Type, @params = next.Params }));
        Assert.True(played.Accepted, played.Rejection);
        Assert.Single(played.NewState!.RootElement.GetProperty("log").EnumerateArray(), l => l.GetString() == "The draw pile is empty.");
    }

    [Fact]
    public void Crazy_eights_maps_drags_a_double_click_and_keys()
    {
        // The first deal in which p1 holds both an eight and another card that can be played.
        using var start = Enumerable.Range(1, 200).Select(seed => Start(Eights, 2, (ulong)seed)).First(s =>
        {
            var types = GameEngine.GetLegalActions(Eights, s.RootElement, "p1").Select(a => a.Type).ToHashSet();
            return types.Contains("playEight") && types.Contains("playCard");
        });
        Assert.Equal("""{"drag":{"piece":"card","place":"discard"}}""", Legal(Eights, start, "p1", "playEight").GetProperty("input").GetRawText());
        Assert.Equal("""{"drag":{"piece":"card","place":"discard"},"gesture":{"kind":"doubleClick","piece":"card"}}""",
            Legal(Eights, start, "p1", "playCard").GetProperty("input").GetRawText());
        var drawing = LastCardToDraw();
        Assert.Equal("""{"key":"d"}""", Legal(Eights, drawing, "p1", "draw").GetProperty("input").GetRawText());
    }

    [Fact]
    public void The_suit_to_match_is_a_choice_and_only_takes_a_suit()
    {
        using var start = Start(Eights, 2, seed: 7);
        var action = GameEngine.GetLegalActions(Eights, start.RootElement, "p1").First(a => a.Type == "playEight");
        // The rules can only set a real suit; a hand-made request for another is refused before the effect runs.
        var result = GameEngine.Apply(Eights, start.RootElement, "p1",
            JsonSerializer.SerializeToElement(new { type = "playEight", @params = new { card = action.Params["card"].GetString(), suit = "stars" } }));
        Assert.False(result.Accepted);
        var normalized = JsonNode.Parse(Validate(ExampleJson("crazy-eights")).Normalized!.RootElement.GetRawText())!;
        Assert.Equal("choice", normalized["vars"]![0]!["type"]!.GetValue<string>());
        Assert.Equal("Hearts", normalized["vars"]![0]!["labels"]!["hearts"]!.GetValue<string>());
    }

    [Fact]
    public void No_view_of_crazy_eights_shows_the_watched_value()
    {
        using var start = Start(Eights, 3, seed: 7);
        foreach (var player in new[] { "p1", "p2", "p3" })
        {
            using var view = GameEngine.Project(Eights, start.RootElement, player);
            Assert.DoesNotContain("watched", view.RootElement.GetRawText());
            Assert.DoesNotContain("deckOut", view.RootElement.GetRawText());
        }
    }
}
