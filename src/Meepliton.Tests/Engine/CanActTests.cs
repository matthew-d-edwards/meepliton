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
    public void A_move_with_nothing_to_move_is_not_offered_so_nobody_being_able_to_is_noticed()
    {
        var game = Compile(WithSections("""
            "zones": [ { "id": "deck", "layout": "pile" }, { "id": "hand", "scope": "player", "layout": "fan" } ],
            "components": [ { "id": "card", "zone": "deck", "count": 3 } ],
            "vars": [ { "id": "r", "scope": "shared", "initial": null } ],
            "actions": [ { "id": "noop", "effect": "move(take(reverse(deck), 1), me.hand); move(take(reverse(deck), 1), me.hand); finishTurn();" } ],
            "rules": [ { "id": "nobody", "on": "always", "if": "not any(players, p => canAct(p))", "do": "r = \"out\"; endGame([]);" } ]
            """));
        var state = Start(game);
        foreach (var who in new[] { "p1", "p2" })
            state = GameEngine.Apply(game, state.RootElement, who, Action("noop")).NewState!;
        // The third card went to p1's turn alone; with none left there is no draw to offer.
        Assert.Equal("out", GlobalVar(state, "r").GetString());
    }

    [Fact]
    public void A_stage_everyone_takes_together_is_entered_again_for_each_round()
    {
        var game = Compile(WithSections("""
            "vars": [ { "id": "rounds", "scope": "shared", "initial": 0 } ],
            "phases": [ { "id": "bid", "mode": "simultaneous", "active": "all", "actions": ["noop"],
                          "rules": [ { "on": "entered", "do": "rounds += 1;" }, { "on": "resolved", "do": "if (rounds == 3) { endGame([]); }" } ] } ],
            "actions": [ { "id": "noop", "effect": "log(\"x\");" } ]
            """));
        var state = Start(game);
        for (var round = 1; round <= 3; round++)
        {
            Assert.Equal(round, GlobalVar(state, "rounds").GetInt32());
            foreach (var who in new[] { "p1", "p2" })
                state = GameEngine.Apply(game, state.RootElement, who, Action("noop")).NewState!;
        }
        Assert.Equal(JsonValueKind.Object, state.RootElement.GetProperty("result").ValueKind);
        Assert.Equal(3, GlobalVar(state, "rounds").GetInt32());
    }

    [Fact]
    public void A_standing_rule_may_end_the_turn_of_whoever_cannot_act()
    {
        var game = Compile(WithSections("""
            "vars": [ { "id": "coins", "scope": "player", "initial": 0 } ],
            "setup": "first(players).coins = 2;",
            "actions": [ { "id": "noop", "require": [ { "when": "me.coins > 0", "message": "No coins." } ], "effect": "me.coins -= 1; finishTurn();" } ],
            "rules": [ { "id": "skip", "on": "always", "if": "current != null and not canAct(current) and any(order, p => canAct(p))", "do": "finishTurn();" } ]
            """));
        using var state = Start(game);
        var after = GameEngine.Apply(game, state.RootElement, "p1", JsonSerializer.SerializeToElement(new { type = "noop" }));
        Assert.Null(after.Rejection);
        // p2 has nothing to do, so the turn comes straight back.
        Assert.Equal("p1", after.NewState!.RootElement.GetProperty("current").GetString());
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
