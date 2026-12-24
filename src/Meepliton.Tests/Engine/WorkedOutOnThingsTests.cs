using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Worked-out values (<c>compute</c>) on pieces, places and a board's spaces, and what a viewer may be told of one.</summary>
public class WorkedOutOnThingsTests
{
    private const string Sections = """
        "zones": [ { "id": "hand", "scope": "player", "visibility": "owner",
                     "vars": [ { "id": "size", "compute": "count(self)" } ] },
                   { "id": "pile", "scope": "shared", "vars": [ { "id": "top", "compute": "sum(self, c => c.points)", "label": "Top points", "show": true } ] } ],
        "boards": [ { "id": "map", "vars": [ { "id": "held", "compute": "count(self) * 10" } ],
                      "spaces": [ { "id": "a" }, { "id": "b" } ] } ],
        "components": [ { "id": "card", "zone": "pile",
                          "vars": [ { "id": "beats", "compute": "self.points > pile.top" }, { "id": "double", "compute": "self.points * 2" } ],
                          "items": [ { "id": "i1", "props": { "points": 3 } }, { "id": "i2", "props": { "points": 5 } } ] },
                        { "id": "man", "zone": "map@a", "vars": [ { "id": "near", "compute": "spaceOf(self).held + count(placeOf(self))" } ] } ],
        "vars": [ { "id": "r", "initial": null },
                  { "id": "handTotal", "scope": "player", "show": true, "type": "number", "compute": "sum(player.hand, c => c.points)" },
                  { "id": "secret", "scope": "player", "show": true, "visibility": "owner", "compute": "7" },
                  { "id": "standing", "scope": "player", "show": true, "compute": "player.handTotal >= 3 ? \"Fair\" : \"Weak\"" } ],
        "setup": "move(first(pile), first(players).hand);",
        "actions": [ { "id": "read", "effect": "r = [first(me.hand).double, first(me.hand).beats, pile.top, me.hand.size, space(map, \"a\").held, first(space(map, \"a\")).near, me.handTotal, me.standing];" } ]
        """;

    private static JsonObject Def()
    {
        var d = WithSections(Sections);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "read" ] } ]""");
        return d;
    }

    private static List<object?> Plain(JsonElement list) => list.EnumerateArray().Select(x => x.ValueKind switch
    {
        JsonValueKind.Number => (object?)x.GetInt32(),
        JsonValueKind.String => x.GetString(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    }).ToList();

    [Fact]
    public void A_rule_reads_one_on_a_piece_a_place_and_a_space_and_nothing_is_stored()
    {
        var game = Compile(Def());
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "read").Rejection);
        // Player 1 holds the 3; the 5 is left in the pile.
        Assert.Equal([6, false, 5, 1, 10, 11, 3, "Fair"], Plain(GlobalVar(state, "r")));
        // Nothing is stored: no piece, place or player holds a value of these names.
        var stored = string.Concat(new[] { "components", "places", "vars" }.Select(k => state.RootElement.TryGetProperty(k, out var v) ? v.GetRawText() : ""));
        foreach (var name in new[] { "beats", "double", "near", "size", "top", "held", "handTotal", "standing" })
            Assert.DoesNotContain($"\"{name}\"", stored);
    }

    private static JsonElement Player(JsonDocument view, string id) =>
        view.RootElement.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == id);

    private static Dictionary<string, string> Vars(JsonElement player) =>
        player.GetProperty("vars").EnumerateArray().ToDictionary(v => v.GetProperty("id").GetString()!, v => v.GetProperty("value").ToString());

    [Fact]
    public void A_viewer_is_told_only_what_they_see_of_a_total_and_nothing_of_a_value_that_is_its_players()
    {
        var game = Compile(Def());
        var state = Start(game, 2);
        var mine = GameEngine.Project(game, state.RootElement, "p1");
        var theirs = GameEngine.Project(game, state.RootElement, "p2");
        Assert.Equal(("3", "7", "Fair"), (Vars(Player(mine, "p1"))["handTotal"], Vars(Player(mine, "p1"))["secret"], Vars(Player(mine, "p1"))["standing"]));
        // Player 2 sees none of player 1's hand, so they are told "?" and never a total of the part they do see, nor what
        // follows from it. A value that is for its player alone is not in the view at all.
        Assert.Equal(("?", "?", false), (Vars(Player(theirs, "p1"))["handTotal"], Vars(Player(theirs, "p1"))["standing"], Vars(Player(theirs, "p1")).ContainsKey("secret")));
    }

    [Fact]
    public void A_total_only_its_player_sees_is_in_nobody_elses_view()
    {
        var d = Def();
        d["vars"]![1]!["visibility"] = "owner";
        var game = Compile(d);
        var state = Start(game, 2);
        Assert.Equal("3", Vars(Player(GameEngine.Project(game, state.RootElement, "p1"), "p1"))["handTotal"]);
        Assert.False(Vars(Player(GameEngine.Project(game, state.RootElement, "p2"), "p1")).ContainsKey("handTotal"));
    }

    [Fact]
    public void A_view_carries_them_on_pieces_places_and_spaces_as_the_viewer_sees_the_table()
    {
        var game = Compile(Def());
        var view = GameEngine.Project(game, Start(game, 2).RootElement, "p2").RootElement;
        var pile = view.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "pile");
        Assert.Equal(5, pile.GetProperty("state").GetProperty("top").GetInt32());
        Assert.Equal("Top points", pile.GetProperty("stateLabels").GetProperty("top").GetString());
        var card = pile.GetProperty("cards")[0];
        Assert.Equal(10, card.GetProperty("props").GetProperty("double").GetInt32());
        var space = view.GetProperty("boards")[0].GetProperty("spaces")[0];
        Assert.Equal(10, space.GetProperty("state").GetProperty("held").GetInt32());
        // How many pieces a closed hand holds is public, so that is what counting it gives.
        var hand = view.GetProperty("zones").EnumerateArray().First(z => z.GetProperty("id").GetString() == "hand" && z.GetProperty("owner").GetString() == "p1");
        Assert.Equal(1, hand.GetProperty("state").GetProperty("size").GetInt32());
    }

    [Theory]
    [InlineData("first(me.hand).double = 1;", "'double' is a worked-out value")]
    [InlineData("pile.top = 1;", "'top' is a worked-out value")]
    [InlineData("space(map, \"a\").held = 1;", "'held' is a worked-out value")]
    public void It_cannot_be_assigned(string effect, string problem)
    {
        var d = Def();
        d["actions"]![0]!["effect"] = effect;
        Assert.Contains(problem, Diagnose(d));
    }

    [Theory]
    [InlineData("self.double + 1", "'card.double' calls itself")]
    [InlineData("self.beats ? 1 : 0", "'card.double' calls itself")]
    public void One_that_is_worked_out_from_itself_is_refused(string compute, string problem)
    {
        var d = Def();
        d["components"]![0]!["vars"]![1]!["compute"] = compute;
        d["components"]![0]!["vars"]![0]!["compute"] = "self.double > pile.top";
        if (compute == "self.double + 1") Assert.Contains(problem, Diagnose(d));
        else Assert.Contains("calls itself", Diagnose(d));
    }

    // Kinds 'card' and 'coin' say what they are with a 'kind' prop, so a lambda over them is known.
    private static JsonObject Named(string compute)
    {
        var d = Def();
        d["components"]![0]!["props"] = JsonNode.Parse("""{ "kind": "card" }""");
        d["components"]!.AsArray().Add(JsonNode.Parse("""
            { "id": "coin", "zone": "pile", "props": { "kind": "coin" }, "vars": [ { "id": "double", "compute": "1" } ], "items": [ { "id": "c1" } ] }
            """));
        d["components"]![0]!["vars"]![1]!["compute"] = compute;
        return d;
    }

    [Theory]
    // Same names on other things are not the value itself.
    [InlineData("sum(filter(pile, x => x.kind == \"coin\"), x => x.double)")]
    [InlineData("sum(pieces(\"coin\"), x => x.double)")]
    // What the set holds is not said, so only play can tell.
    [InlineData("sum(pile, x => x.double)")]
    public void The_same_name_on_another_thing_is_not_a_cycle(string compute) => Compile(Named(compute));

    [Theory]
    [InlineData("sum(filter(pile, x => x.kind == \"card\"), x => x.double)")]
    [InlineData("sum(pieces(\"card\"), x => x.double)")]
    [InlineData("sum(filter(filter(pile, x => x.kind == \"card\" && x != self), y => true), x => x.double)")]
    public void A_loop_through_each_piece_of_a_known_kind_is_refused(string compute) =>
        Assert.Contains("'card.double' calls itself", Diagnose(Named(compute)));

    [Fact]
    public void A_places_total_of_a_name_the_pieces_type_in_is_not_a_cycle()
    {
        var d = Def();
        d["zones"]![1]!["vars"]![0] = JsonNode.Parse("""{ "id": "points", "compute": "sum(self, x => x.points)" }""");
        d["components"]![0]!["vars"]![0]!["compute"] = "self.points > pile.points";
        d["actions"]![0]!["effect"] = "r = [pile.points];";
        var game = Compile(d);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "read").Rejection);
        Assert.Equal([5], Plain(GlobalVar(state, "r")));
    }

    [Fact]
    public void A_loop_only_play_can_find_fails_clearly_within_the_limit_on_nested_calls()
    {
        var d = Def();
        d["components"]![0]!["vars"]![1]!["compute"] = "sum(pile, x => x.double)";
        d["actions"]![0]!["effect"] = "r = [first(pile).double];";
        var game = Compile(d);
        var state = Start(game, 2);
        Assert.Contains("nested more than", Do(game, ref state, "p1", "read").Rejection);
    }

    [Theory]
    [InlineData("card.double")]
    [InlineData("pile.top")]
    public void A_rule_cannot_hear_it_change(string of)
    {
        var d = Def();
        d["rules"] = JsonNode.Parse($$"""[ { "id": "h", "on": "changed", "of": "{{of}}", "do": "log(\"x\");" } ]""");
        Assert.Contains("worked-out value of a piece or place", Diagnose(d));
    }

    [Fact]
    public void One_that_met_something_the_viewer_cannot_see_is_unknown_to_them_wherever_it_is_used()
    {
        var d = Def();
        // Anything anywhere: the pieces in the other hand are among them, and nothing is compared with a number.
        d["components"]![0]!["vars"]![1]!["compute"] = "count(pieces(\"card\"), c => c.points > self.points)";
        var game = Compile(d);
        var view = GameEngine.Project(game, Start(game, 2).RootElement, "p2").RootElement;
        var pile = view.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "pile");
        Assert.Equal("?", pile.GetProperty("cards")[0].GetProperty("props").GetProperty("double").GetString());
        // What met nothing hidden is still told, and so is how many pieces a place holds.
        Assert.Equal(5, pile.GetProperty("state").GetProperty("top").GetInt32());
        var hand = view.GetProperty("zones").EnumerateArray().First(z => z.GetProperty("id").GetString() == "hand" && z.GetProperty("owner").GetString() == "p1");
        Assert.Equal(1, hand.GetProperty("state").GetProperty("size").GetInt32());
    }

    [Fact]
    public void A_view_says_when_there_was_too_much_to_work_out()
    {
        var d = Def();
        d["components"]![0]!["vars"]![1]!["compute"] = "count(pile, x => x.points > self.points)";
        d["components"]![0]!["items"] = JsonNode.Parse("""[ { "id": "i1", "count": 200, "props": { "points": 3 } } ]""");
        var game = Compile(d);
        var view = GameEngine.Project(game, Start(game, 2).RootElement, "p1").RootElement;
        Assert.True(view.GetProperty("valuesCut").GetBoolean());
        var small = Compile(Def());
        Assert.False(GameEngine.Project(small, Start(small, 2).RootElement, "p1").RootElement.TryGetProperty("valuesCut", out _));
    }

    [Fact]
    public void Two_hundred_pieces_stay_within_the_step_budget()
    {
        var d = Def();
        d["components"]![0]!["items"] = JsonNode.Parse("""[ { "id": "i1", "count": 200, "props": { "points": 3 } } ]""");
        var game = Compile(d);
        var state = Start(game, 4);
        Assert.Null(Do(game, ref state, "p1", "read").Rejection);
        var view = GameEngine.Project(game, state.RootElement, "p1").RootElement;
        var cards = view.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "pile").GetProperty("cards");
        Assert.Equal(199, cards.GetArrayLength());
        Assert.All(cards.EnumerateArray(), c => Assert.False(c.GetProperty("props").GetProperty("beats").GetBoolean()));
    }
}
