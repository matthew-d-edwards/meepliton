using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary><c>finishTurn()</c> (format reference 13.5): the turn ends once everything the move caused has happened.</summary>
public class FinishTurnTests
{
    private static CompiledGame Game(string effect, string onArrive = "current.seen += 1;", string setup = "", string extraRules = "") =>
        TestKit.Compile($$"""
        {
          "schemaVersion": 5,
          "meta": { "name": "Turns", "minPlayers": 3, "maxPlayers": 3 },
          "components": [ { "id": "token", "zone": "bag", "count": 9 } ],
          "zones": [ { "id": "bag", "scope": "shared", "visibility": "public" }, { "id": "row", "scope": "shared", "visibility": "public" } ],
          "vars": [ { "id": "seen", "scope": "player", "initial": 0 }, { "id": "turns", "scope": "shared", "initial": 0 } ],
          "procedures": [ { "id": "done", "params": [], "body": "finishTurn();" } ],
          "setup": "{{setup}}",
          "phases": [ { "id": "play", "active": "current", "actions": ["go"] } ],
          "actions": [ { "id": "go", "label": "Go", "effect": "{{effect}}" } ],
          "rules": [
            { "id": "arrive", "on": "moved", "if": "to == row", "do": "{{onArrive}}" },
            { "id": "turn", "on": "turn", "do": "turns += 1;" }{{extraRules}}
          ]
        }
        """);

    private const string Move = "move(last(bag), row);";

    private static (string Current, int[] Seen, int Turns, JsonDocument State) Go(CompiledGame game)
    {
        var state = TestKit.Start(game, 3, 1);
        Assert.Equal("p1", TestKit.Current(state));
        Assert.Null(TestKit.Do(game, ref state, "p1", "go").Rejection);
        return (TestKit.Current(state), [.. new[] { "p1", "p2", "p3" }.Select(p => TestKit.PlayerVar(state, p, "seen").GetInt32())],
            TestKit.GlobalVar(state, "turns").GetInt32(), state);
    }

    [Fact]
    public void The_events_of_the_move_see_the_player_who_moved()
    {
        var now = Go(Game(Move + " finishTurn();"));
        Assert.Equal(("p2", 1, 0, 1), (now.Current, now.Seen[0], now.Seen[1], now.Turns));
        // The plain assignment is applied at once, so the same event sees the next player.
        var at_once = Go(Game(Move + " current = next(current);"));
        Assert.Equal((0, 1), (at_once.Seen[0], at_once.Seen[1]));
    }

    [Theory]
    [InlineData("finishTurn(); " + Move, "finishTurn();")]
    [InlineData(Move + " finishTurn(); finishTurn();", "done();")]
    [InlineData("done(); " + Move, "current.seen += 1;")]
    [InlineData(Move, "finishTurn();")]
    public void It_passes_once_from_an_action_a_rule_or_a_procedure(string effect, string onArrive)
    {
        var now = Go(Game(effect, onArrive));
        Assert.Equal(("p2", 1), (now.Current, now.Turns));
    }

    [Fact]
    public void Ending_the_game_wins_over_passing()
    {
        var now = Go(Game(Move + " finishTurn();", "endGame([current]);"));
        Assert.Equal(("p1", 0), (now.Current, now.Turns));
        Assert.Equal("p1", now.State.RootElement.GetProperty("result").GetProperty("winners")[0].GetString());
    }

    [Fact]
    public void A_turn_already_handed_on_is_not_passed_again()
    {
        var now = Go(Game(Move + " finishTurn();", "current = next(current);"));
        Assert.Equal(("p2", 1), (now.Current, now.Turns));
    }

    [Fact]
    public void It_does_nothing_while_the_game_is_being_created()
    {
        var state = TestKit.Start(Game(Move, setup: "finishTurn(); move(last(bag), row);", onArrive: "finishTurn();"), 3, 1);
        Assert.Equal("p1", TestKit.Current(state));
    }

    [Fact]
    public void It_is_in_the_catalog() =>
        Assert.Contains("\"finishTurn\"", JsonSerializer.Serialize(GameEngine.Catalog(), new JsonSerializerOptions(JsonSerializerDefaults.Web)));
}
