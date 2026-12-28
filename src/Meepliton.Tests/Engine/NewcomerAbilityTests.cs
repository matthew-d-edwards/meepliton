using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Shuffling a board's pieces, and values a locked-in choice is about to write over.</summary>
public class NewcomerAbilityTests
{
    private static JsonElement View(CompiledGame game, JsonDocument state, string viewer) => GameEngine.Project(game, state.RootElement, viewer).RootElement;

    [Theory]
    [InlineData(1UL)]
    [InlineData(2UL)]
    public void Shuffling_a_board_moves_its_pieces_among_the_occupied_spaces_and_keeps_them_face_down(ulong seed)
    {
        var game = Compile("""
            {
              "schemaVersion": 5,
              "meta": { "name": "Shuffled grid", "minPlayers": 2, "maxPlayers": 2 }, "zones": [],
              "boards": [ { "id": "grid", "label": "Grid", "generate": { "kind": "grid", "rows": 3, "cols": 4 } } ],
              "components": [ { "id": "c", "zone": "grid@0,0", "faceDown": true, "items": [
                { "id": "c1", "at": "grid@0,0", "props": { "n": 1 } }, { "id": "c2", "at": "grid@0,1", "props": { "n": 2 } },
                { "id": "c3", "at": "grid@0,2", "props": { "n": 3 } }, { "id": "c4", "at": "grid@1,0", "props": { "n": 4 } },
                { "id": "c5", "at": "grid@1,1", "props": { "n": 5 } }, { "id": "c6", "at": "grid@2,3", "props": { "n": 6 } } ] } ],
              "setup": "shuffle(grid);",
              "actions": [ { "id": "wait", "label": "Wait", "effect": "" } ],
              "phases": [ { "id": "play", "actions": ["wait"] } ]
            }
            """);
        using var state = Start(game, 2, seed);
        var spaces = View(game, state, "p1").GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().ToList();
        var held = spaces.Where(s => s.GetProperty("count").GetInt32() > 0).ToList();
        Assert.Equal(["0,0", "0,1", "0,2", "1,0", "1,1", "2,3"], held.Select(s => s.GetProperty("id").GetString()).Order());
        // One each still, and none of them shown.
        Assert.All(held, s => Assert.Equal(1, s.GetProperty("count").GetInt32()));
        Assert.All(held, s => Assert.Empty(s.GetProperty("cards").EnumerateArray()));
        // The pieces have changed places: what stands on the spaces, in order, is not what was written there.
        var zones = state.RootElement.GetProperty("zones");
        var now = held.Select(s => zones.GetProperty(s.GetProperty("key").GetString()!)[0].GetString()!).ToList();
        Assert.Equal(6, now.Distinct().Count());
        Assert.NotEqual(now.Order().ToList(), now);
    }

    [Fact]
    public void A_value_a_locked_in_choice_will_write_over_is_marked_for_those_who_have_chosen()
    {
        var game = Compile("""
            {
              "schemaVersion": 5,
              "meta": { "name": "Bids", "minPlayers": 2, "maxPlayers": 2 }, "zones": [],
              "vars": [ { "id": "bid", "type": "number", "scope": "player", "initial": 3, "show": true },
                        { "id": "coins", "type": "number", "scope": "player", "initial": 9, "show": true } ],
              "actions": [
                { "id": "bid", "label": "Bid", "effect": "if (true) { me.bid = 5; }" },
                { "id": "pass", "label": "Pass", "effect": "" } ],
              "phases": [ { "id": "play", "mode": "simultaneous", "active": "all", "actions": ["bid", "pass"], "rules": [ { "on": "resolved", "do": "log(\"done\");" } ] } ]
            }
            """);
        var state = Start(game);
        static bool Pending(JsonElement view, int player, int value) => view.GetProperty("players")[player].GetProperty("vars")[value].TryGetProperty("pending", out _);
        Assert.False(Pending(View(game, state, "p2"), 0, 0));
        // Passing is marked like bidding: which was chosen is not told.
        var after = GameEngine.Apply(game, state.RootElement, "p1", Action("pass"));
        Assert.True(after.Accepted, after.Rejection);
        var seen = View(game, after.NewState!, "p2");
        Assert.True(Pending(seen, 0, 0));
        Assert.False(Pending(seen, 0, 1));
        Assert.False(Pending(seen, 1, 0));
        var done = GameEngine.Apply(game, after.NewState!.RootElement, "p2", Action("bid"));
        Assert.False(Pending(View(game, done.NewState!, "p2"), 0, 0));
    }

    [Fact]
    public void Last_rounds_choices_are_marked_for_everyone_once_the_next_round_of_choosing_begins()
    {
        var game = Compile("""
            {
              "schemaVersion": 5,
              "meta": { "name": "Bids", "minPlayers": 2, "maxPlayers": 2 }, "zones": [],
              "vars": [ { "id": "bid", "type": "number", "scope": "player", "initial": 0, "show": true },
                        { "id": "coins", "type": "number", "scope": "player", "initial": 9, "show": true } ],
              "actions": [ { "id": "bid", "label": "Bid", "params": [ { "name": "n", "kind": "number", "min": 0, "max": 9 } ], "effect": "me.bid = n; me.coins -= n;" } ],
              "phases": [ { "id": "play", "mode": "simultaneous", "active": "all", "actions": ["bid"] } ]
            }
            """);
        var state = Start(game);
        static bool Pending(JsonElement view, int player, int value) => view.GetProperty("players")[player].GetProperty("vars")[value].TryGetProperty("pending", out _);
        Do(game, ref state, "p1", "bid", new { n = 4 });
        Do(game, ref state, "p2", "bid", new { n = 2 });
        // All chose: what each bid is there to read.
        Assert.False(Pending(View(game, state, "p1"), 1, 0));
        Do(game, ref state, "p1", "bid", new { n = 1 });
        var seen = View(game, state, "p1");
        Assert.True(Pending(seen, 0, 0));
        Assert.True(Pending(seen, 1, 0)); // p2's 2 was last round's
        Assert.False(Pending(seen, 1, 1)); // what is counted down is not replaced
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(10)]
    public void A_chosen_number_outside_its_limits_is_refused_by_the_engine_and_changes_nothing(int n)
    {
        var game = Compile("""
            {
              "schemaVersion": 5,
              "meta": { "name": "Bids", "minPlayers": 2, "maxPlayers": 2 }, "zones": [],
              "vars": [ { "id": "coins", "type": "number", "scope": "player", "initial": 9 }, { "id": "bid", "type": "number", "scope": "player", "initial": 0 } ],
              "actions": [ { "id": "bid", "label": "Bid", "params": [ { "name": "n", "label": "Number", "kind": "number", "min": 0, "max": "me.coins" } ], "effect": "me.bid = n;" } ],
              "phases": [ { "id": "play", "mode": "simultaneous", "active": "all", "actions": ["bid"] } ]
            }
            """);
        using var state = Start(game);
        var refused = GameEngine.Apply(game, state.RootElement, "p1", Action("bid", new { n }));
        Assert.Equal("'Number' must be from 0 to 9.", refused.Rejection);
        Assert.Null(refused.NewState);
    }

    [Fact]
    public void A_growing_board_that_renumbers_its_names_logs_only_what_moved()
    {
        var game = Compile("""
            {
              "schemaVersion": 5,
              "meta": { "name": "Growing", "minPlayers": 2, "maxPlayers": 2 }, "zones": [ { "id": "bag", "label": "Bag" } ],
              "boards": [ { "id": "field", "label": "Field", "generate": { "kind": "grid", "rows": 1, "cols": 1, "grows": true } } ],
              "components": [ { "id": "c", "zone": "field@0,0", "items": [ { "id": "c1" } ] }, { "id": "d", "zone": "bag", "items": [ { "id": "d1" } ] } ],
              "actions": [ { "id": "lay", "label": "Lay", "effect": "move(bag, space(field, \"0,-1\"));" } ],
              "phases": [ { "id": "play", "actions": ["lay"] } ]
            }
            """);
        var state = Start(game);
        var after = GameEngine.Apply(game, state.RootElement, "p1", Action("lay"));
        Assert.True(after.Accepted, after.Rejection);
        // The piece already there has a new name for its space (the board grew to its left) and is not said to have moved.
        var line = GameEngine.Project(game, after.NewState!.RootElement, "p2").RootElement.GetProperty("log")[0].GetString()!;
        Assert.Equal("Player 1: d1, Bag \u2192 row 2, column 2", line);
    }
}
