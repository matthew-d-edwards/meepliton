using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestGames;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Who played a piece (<c>mover</c>), the pass for a player who cannot move, and naming who left the turn to nobody.</summary>
public class MoverAndPassTests
{
    private static string Sections(string rules = "", string effect = "move(c, table); finishTurn();") => $$"""
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "table", "scope": "shared", "visibility": "public" },
                   { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "vars": [ { "id": "by", "scope": "shared", "type": "player", "initial": null } ],
        "phases": [ { "id": "main", "actions": ["play"] } ],
        "setup": "foreach (p in players) { move(take(box, 2), p.hand); }",
        "actions": [ { "id": "play", "label": "Play", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "{{effect}}" } ],
        "rules": [ {{rules}} ]
        """;

    private static string[] Log(JsonDocument state) => state.RootElement.GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToArray();

    private static void Play(CompiledGame game, ref JsonDocument state, string player) =>
        Assert.True(Do(game, ref state, player, "play", new { c = Zone(state, $"hand|{player}")[0] }).Accepted);

    [Fact]
    public void A_piece_in_a_shared_place_remembers_who_played_it_and_a_rule_moving_it_leaves_that()
    {
        var game = Game(Sections("""{ "id": "seen", "on": "moved", "if": "to == table", "do": "by = mover(piece); move(piece, box);" }, { "id": "back", "on": "moved", "if": "to == box", "do": "by = mover(piece);" }"""), 2, 2);
        var state = Start(game, 2);
        Play(game, ref state, "p1");
        Assert.Equal("p1", GlobalVar(state, "by").GetString());
    }

    [Fact]
    public void A_piece_no_player_has_moved_has_no_mover()
    {
        var game = Game(Sections("""{ "id": "first", "on": "moved", "if": "to == table", "do": "by = mover(first(box));" }"""), 2, 2);
        var state = Start(game, 2);
        Play(game, ref state, "p1");
        Assert.Equal(JsonValueKind.Null, GlobalVar(state, "by").ValueKind);
    }

    [Fact]
    public void A_current_player_with_no_move_is_passed_over_and_the_log_says_so()
    {
        // p2 gives their cards away without playing, so their turn comes with an empty hand.
        var game = Game(Sections(effect: "move(c, table); move(next(me).hand, box); finishTurn();"), 2, 2);
        var state = Start(game, 2);
        Play(game, ref state, "p1");
        Assert.Equal("p1", Current(state));
        Assert.Equal("Player 2 cannot move", Log(state)[^1]);
    }

    [Fact]
    public void A_rule_of_the_games_own_for_a_player_who_cannot_move_replaces_the_pass()
    {
        var game = Game(Sections("""{ "id": "draw", "on": "always", "if": "current != null and not canAct(current) and count(box) > 0", "do": "move(last(box), current.hand);" }""",
            "move(c, table); move(next(me).hand, box); finishTurn();"), 3, 3);
        var state = Start(game, 3);
        Play(game, ref state, "p1");
        Assert.Equal("p2", Current(state));
        Assert.DoesNotContain(Log(state), l => l.EndsWith("cannot move"));
    }

    [Theory]
    [InlineData("moved\", \"if\": \"to == table")]
    [InlineData("always\", \"if\": \"count(table) == 1 and by == null")]
    public void Naming_the_current_player_as_next_gives_them_another_turn(string when)
    {
        var game = Game(Sections($$"""{ "id": "again", "on": "{{when}}", "do": "by = actor; current = actor;" }"""), 2, 2);
        var state = Start(game, 2);
        Play(game, ref state, "p1");
        Assert.Equal("p1", Current(state));
    }

    [Fact]
    public void A_turn_set_to_nobody_names_the_rule_that_set_it()
    {
        var game = Game(Sections("""{ "id": "lost", "on": "moved", "if": "to == table", "do": "current = owner(piece);" }""", "move(c, table);"), 2, 2);
        var state = Start(game, 2);
        var result = Do(game, ref state, "p1", "play", new { c = Zone(state, "hand|p1")[0] });
        Assert.Contains("'current' was set to nothing by rule 'lost'", result.Rejection);
    }
}
