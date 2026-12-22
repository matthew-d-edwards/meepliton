using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// What a viewer is sent for a worked-out value comes only from what that viewer sees (format reference, 33.2): in a look a
/// place holds the pieces its viewer is shown and no others, whatever its counts say, and a piece they are not shown says
/// nothing about itself. Rules that run on the server read everything.
/// </summary>
public class LookLeakTests
{
    // Cards c1..c6 are worth 1..6. p1 holds c1 c2 (3), p2 holds c3 c4 (7); the dealer has c5 face down under c6.
    private const string Game = """
        {
          "schemaVersion": 5,
          "meta": { "name": "Totals", "minPlayers": 2, "maxPlayers": 2 },
          "components": [ { "id": "cards", "zone": "deck", "product": { "points": [1, 2, 3, 4, 5, 6, 7] } } ],
          "zones": [ { "id": "deck", "visibility": "hidden" },
                     { "id": "hand", "scope": "player", "visibility": "owner" },
                     { "id": "dealer" } ],
          "vars": [ { "id": "total", "scope": "player", "compute": "sum(player.hand, c => c.points)", "label": "Total", "show": true },
                    { "id": "held", "scope": "player", "compute": "count(player.hand)", "label": "Held", "show": true },
                    { "id": "dealerTotal", "compute": "sum(dealer, c => c.points)", "label": "Dealer", "show": true },
                    { "id": "nextUp", "compute": "last(deck).points", "label": "Next", "show": true },
                    { "id": "hole", "initial": null },
                    { "id": "holeWorth", "compute": "hole.points", "label": "Hole", "show": true },
                    { "id": "seen", "initial": 0 } ],
          "setup": "foreach (p in players) { move(first(deck), p.hand); move(first(deck), p.hand); } hole = first(deck); move(hole, dealer); reveal(hole, \"nobody\"); move(first(deck), dealer);",
          "phases": [ { "id": "main", "actions": ["look", "show"] } ],
          "actions": [ { "id": "look", "effect": "seen = sum(opponents(me), p => p.total) * 100 + dealerTotal;" },
                       { "id": "show", "effect": "reveal(hole, \"place\");" } ],
          "view": { "status": "\"Dealer \" + str(dealerTotal) + \" / \" + str(sum(players, p => p.total))" }
        }
        """;

    private static JsonElement View(CompiledGame game, JsonDocument state, string player) => GameEngine.Project(game, state.RootElement, player).RootElement;

    private static JsonElement? Value(JsonElement vars, string id) =>
        vars.EnumerateArray().Where(v => v.GetProperty("id").GetString() == id).Select(v => (JsonElement?)v.GetProperty("value")).SingleOrDefault();

    private static JsonElement PlayerVars(JsonElement view, string player) =>
        view.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == player).GetProperty("vars");

    [Fact]
    public void Another_players_view_of_a_hidden_hands_total_counts_only_what_they_see()
    {
        var game = Compile(Game);
        var state = Start(game);
        var view = View(game, state, "p2");
        Assert.Equal(0, Value(PlayerVars(view, "p1"), "total")!.Value.GetInt32()); // not 3
        Assert.Equal(2, Value(PlayerVars(view, "p1"), "held")!.Value.GetInt32());  // the count is public, and still told
        Assert.Equal(7, Value(PlayerVars(view, "p2"), "total")!.Value.GetInt32());
    }

    [Fact]
    public void The_owners_view_of_their_own_total_is_the_whole_total()
    {
        var game = Compile(Game);
        var state = Start(game);
        Assert.Equal(3, Value(PlayerVars(View(game, state, "p1"), "p1"), "total")!.Value.GetInt32());
    }

    [Fact]
    public void A_face_down_piece_in_a_public_place_is_left_out_of_every_viewers_total_until_it_is_turned_up()
    {
        var game = Compile(Game);
        var state = Start(game);
        foreach (var viewer in new[] { "p1", "p2" })
        {
            var view = View(game, state, viewer);
            Assert.Equal(6, Value(view.GetProperty("globals"), "dealerTotal")!.Value.GetInt32()); // the card that shows; not 11
            Assert.Equal(JsonValueKind.Null, Value(view.GetProperty("globals"), "holeWorth")!.Value.ValueKind); // a piece held in a variable
            Assert.Equal(JsonValueKind.Null, Value(view.GetProperty("globals"), "nextUp")!.Value.ValueKind);    // the top of a hidden deck
            Assert.StartsWith("Dealer 6 / ", view.GetProperty("status").GetString());
        }
        Assert.Equal("Dealer 6 / 3", View(game, state, "p1").GetProperty("status").GetString());
        Assert.Equal("Dealer 6 / 7", View(game, state, "p2").GetProperty("status").GetString());

        Assert.Null(Do(game, ref state, "p1", "show").Rejection);
        var after = View(game, state, "p2");
        Assert.Equal(11, Value(after.GetProperty("globals"), "dealerTotal")!.Value.GetInt32());
        Assert.Equal(5, Value(after.GetProperty("globals"), "holeWorth")!.Value.GetInt32());
    }

    [Fact]
    public void Nothing_in_another_players_view_tells_the_hidden_cards()
    {
        var game = Compile(Game);
        var state = Start(game);
        var whole = View(game, state, "p2").GetRawText();
        foreach (var id in new[] { "\"c1\"", "\"c2\"", "\"c5\"", "\"c7\"" }) Assert.DoesNotContain(id, whole);
    }

    [Fact]
    public void A_rule_that_runs_reads_the_true_totals()
    {
        var game = Compile(Game);
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "look").Rejection);
        Assert.Equal(7 * 100 + 11, GlobalVar(state, "seen").GetInt32());
    }
}
