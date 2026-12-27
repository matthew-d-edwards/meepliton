using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Removal counts as leaving (format reference, 13.4 and 14.2), and <c>endGame</c> ends the game from any rule.</summary>
public class RemovalTests
{
    /// <summary>Each player has one piece of their own on the board; <c>take</c> destroys the other player's.</summary>
    private static CompiledGame Frogs(string rules) => Game("""
        "boards": [ { "id": "pond", "spaces": [ { "id": "a" }, { "id": "b" } ] } ],
        "components": [ { "id": "frog", "zone": "pond@a", "scope": "player", "props": { "kind": "frog" }, "count": 1 } ],
        "vars": [ { "id": "seen", "initial": "" }, { "id": "taken", "scope": "player", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["take"] } ],
        "actions": [ { "id": "take", "effect": "var f = first(filter(pieces(\"frog\"), x => x.owner != me)); destroy(f); me.taken += 1; finishTurn();" } ],
        """ + rules, 2, 2);

    private static (ApplyResult Result, JsonDocument State) Take(CompiledGame game)
    {
        var state = Start(game);
        var result = Do(game, ref state, "p1", "take");
        Assert.True(result.Accepted, result.Rejection);
        return (result, state);
    }

    [Fact]
    public void A_destroyed_piece_has_left_its_place_and_can_still_be_read_by_what_reacts()
    {
        var game = Frogs("""
            "rules": [ { "id": "gone", "on": "moved", "if": "contains(spaces(pond), from) and piece.kind == \"frog\"",
                         "do": "seen = str(to == null) + \",\" + piece.owner + \",\" + str(count(filter(pieces(\"frog\"), x => x.owner == piece.owner)));" } ]
            """);
        var (result, state) = Take(game);
        Assert.False(result.GameOver);
        Assert.Equal("true,p2,0", GlobalVar(state, "seen").GetString());
    }

    [Fact]
    public void A_rule_on_removal_ends_the_game_with_the_counts_as_the_whole_effect_left_them()
    {
        var game = Frogs("""
            "rules": [ { "id": "last", "on": "moved", "if": "contains(spaces(pond), from)",
                         "do": "if (count(filter(pieces(\"frog\"), x => x.owner == piece.owner)) == 0) { endGame(filter(players, p => p.taken > 0)); }" } ]
            """);
        Assert.Equal(["p1"], Take(game).Result.Winners);
    }

    [Theory]
    [InlineData("""{ "id": "e", "on": "moved", "do": "endGame([current]);" }""")]
    [InlineData("""{ "id": "e", "on": "changed", "of": "player.taken", "do": "endGame([player]);" }""")]
    [InlineData("""{ "id": "e", "on": "acted", "do": "endGame([me]);" }""")]
    [InlineData("""{ "id": "e", "on": "turn", "do": "endGame([current]);" }""")]
    [InlineData("""{ "id": "e", "on": "always", "if": "count(pieces(\"frog\")) == 1", "do": "endGame([current]);" }""")]
    public void Ending_the_game_works_from_any_rule(string rule)
    {
        var (result, _) = Take(Frogs($"\"rules\": [ {rule} ]"));
        Assert.True(result.GameOver);
        Assert.Single(result.Winners);
    }

    [Fact]
    public void Nothing_of_a_destroyed_piece_is_left_once_the_move_is_over()
    {
        var game = Frogs("""
            "rules": [ { "id": "keep", "on": "moved", "do": "seen = piece;" } ]
            """);
        var (_, state) = Take(game);
        using var again = JsonDocument.Parse(state.RootElement.GetRawText());
        var reloaded = GameEngine.LoadFromState(again.RootElement);
        using var view = GameEngine.Project(reloaded, again.RootElement, "p1");
        Assert.DoesNotContain("frog#2", view.RootElement.GetRawText());
    }

    [Theory]
    [InlineData(2, true)]
    [InlineData(3, false)]
    public void Eliminating_a_player_ends_the_game_only_when_one_is_left(int players, bool over)
    {
        var game = Game("""
            "phases": [ { "id": "main", "actions": ["out", "wait"] } ],
            "actions": [ { "id": "out", "effect": "var p = next(me); eliminate(p); eliminate(p); finishTurn();" }, { "id": "wait", "effect": "finishTurn();" } ]
            """, 2, 3);
        var state = Start(game, players);
        var result = Do(game, ref state, "p1", "out");
        Assert.True(result.Accepted, result.Rejection);
        Assert.Equal(over, result.GameOver);
        if (over) Assert.Equal(["p1"], result.Winners);
        else Assert.Equal("p3", Current(state));
    }

    [Fact]
    public void A_player_who_eliminates_themselves_hands_the_turn_on()
    {
        var game = Game("""
            "phases": [ { "id": "main", "actions": ["quit"] } ],
            "actions": [ { "id": "quit", "effect": "eliminate(me);" } ]
            """, 3, 3);
        var state = Start(game, 3);
        Assert.True(Do(game, ref state, "p1", "quit").Accepted);
        Assert.Equal("p2", Current(state));
    }
}
