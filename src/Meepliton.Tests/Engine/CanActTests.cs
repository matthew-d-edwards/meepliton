using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary><c>canAct(player)</c> (format reference, 13.5): skip whoever has no move, end when nobody has one.</summary>
public class CanActTests
{
    /// <summary>Each player spends coins one turn at a time; seat one has three, the others one.</summary>
    private static CompiledGame Coins(string require = "me.coins > 0") => Compile(WithSections($$"""
        "vars": [ { "id": "coins", "scope": "player", "initial": 1 }, { "id": "r", "scope": "shared", "initial": null } ],
        "setup": "first(players).coins = 3;",
        "actions": [ { "id": "noop", "require": [ { "when": "{{require}}", "message": "No coins." } ], "effect": "me.coins -= 1; current = next(me);" } ],
        "rules": [
          { "id": "nobody", "on": "always", "if": "not any(order, p => canAct(p))", "do": "r = \"blocked\"; endGame([]);" },
          { "id": "skip", "on": "always", "if": "current != null and not canAct(current)", "do": "log(current.name + \" cannot move.\"); current = next(current);" }
        ]
        """));

    [Fact]
    public void A_player_with_no_move_is_skipped_and_the_game_ends_when_nobody_has_one()
    {
        var game = Coins();
        var state = Start(game);
        var moved = new List<string>();
        while (state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object)
        {
            var who = state.RootElement.GetProperty("current").GetString()!;
            moved.Add(who);
            state = GameEngine.Apply(game, state.RootElement, who, JsonSerializer.SerializeToElement(new { type = "noop" })).NewState!;
        }
        Assert.Equal(["p1", "p2", "p1", "p1"], moved);
        Assert.Equal("blocked", state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r").GetString());
    }

    [Fact]
    public void A_requirement_may_not_ask_it()
    {
        var game = Compile(WithSections("""
            "actions": [ { "id": "noop", "require": [ { "when": "canAct(me)", "message": "x" } ], "effect": "log(\"x\");" } ]
            """));
        using var state = Start(game);
        var result = GameEngine.Apply(game, state.RootElement, "p1", JsonSerializer.SerializeToElement(new { type = "noop" }));
        Assert.Contains("canAct()", result.Rejection);
    }
}
