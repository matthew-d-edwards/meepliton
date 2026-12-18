using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.1: changeable values on places (zones, and the spaces of a board).</summary>
public class PlaceValueTests
{
    private const string Sections = """
        "zones": [ { "id": "market", "scope": "shared", "vars": [ { "id": "open", "type": "toggle" }, { "id": "stock", "initial": 3 } ] },
                   { "id": "hand", "scope": "player", "vars": [ { "id": "tapped", "type": "toggle", "initial": false } ] },
                   { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "men", "zone": "box", "count": 2 } ],
        "boards": [ { "id": "map", "linkPlaces": true,
            "vars": [ { "id": "owner", "type": "player" }, { "id": "level", "type": "number", "min": 0, "max": 5, "initial": 1 } ],
            "spaces": [ { "id": "a", "initial": { "level": 4 } }, { "id": "b" } ],
            "links": [ { "id": "ab", "from": "a", "to": "b" } ] } ],
        "vars": [ { "id": "r", "initial": null } ],
        "actions": [
          { "id": "noop", "effect": "log(\"x\");" },
          { "id": "open", "effect": "market.open = true; market.state.stock = 7; r = [market.open, market.state.open, market.stock];" },
          { "id": "tap", "effect": "me.hand.tapped = true; r = [me.hand.tapped, first(players).hand.tapped];" },
          { "id": "claim", "effect": "space(map, \"b\").owner = me; space(map, \"a\").level = 5; r = [space(map, \"b\").owner, space(map, \"a\").level, space(map, \"b\").level];" },
          { "id": "grow", "effect": "addSpace(map, \"c\"); r = [space(map, \"c\").level, space(map, \"c\").owner];" },
          { "id": "bad", "effect": "var three = 3; market.open = three;" },
          { "id": "restore", "effect": "market.stock = 3; r = market.stock;" },
          { "id": "shrink", "effect": "space(map, \"b\").level = 3; removeSpace(space(map, \"b\")); addSpace(map, \"b\"); r = space(map, \"b\").level;" } ]
        """;

    private static JsonObject Def()
    {
        var d = WithSections(Sections);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop", "open", "tap", "claim", "grow", "bad", "restore", "shrink" ] } ]""");
        return d;
    }

    private static CompiledGame GameOf() => Compile(Def());

    private static (JsonDocument State, string? Rejection) Play(CompiledGame game, JsonDocument state, string action)
    {
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action(action));
        return (result.NewState ?? state, result.Rejection);
    }

    private static JsonElement Result(JsonDocument state) => GlobalVar(state, "r");

    [Fact]
    public void A_shared_zone_has_values_you_can_assign_and_read()
    {
        var game = GameOf();
        var (state, rejection) = Play(game, Start(game, 2), "open");
        Assert.Null(rejection);
        Assert.Equal([true, true, 7], Result(state).EnumerateArray().Select(x => x.ValueKind == JsonValueKind.True ? (object)true : x.GetInt32()));
        var market = state.RootElement.GetProperty("places").GetProperty("market");
        Assert.True(market.GetProperty("open").GetBoolean());
        Assert.Equal(7, market.GetProperty("stock").GetInt32());
    }

    [Fact]
    public void A_player_zone_has_its_values_for_each_player()
    {
        var game = GameOf();
        var (state, _) = Play(game, Start(game, 2), "tap");
        Assert.Equal([true, true], Result(state).EnumerateArray().Select(x => x.GetBoolean()));
        var places = state.RootElement.GetProperty("places");
        Assert.True(places.GetProperty("hand|p1").GetProperty("tapped").GetBoolean());
        Assert.False(places.TryGetProperty("hand|p2", out _));
    }

    [Fact]
    public void A_space_has_the_boards_values_and_its_own_starting_ones()
    {
        var game = GameOf();
        var start = Start(game, 2);
        var (state, rejection) = Play(game, start, "claim");
        Assert.Null(rejection);
        var r = Result(state);
        Assert.Equal("p1", r[0].GetString());
        Assert.Equal(5, r[1].GetInt32());
        Assert.Equal(1, r[2].GetInt32());   // b keeps the board's starting level
        var places = state.RootElement.GetProperty("places");
        Assert.Equal("p1", places.GetProperty("map@b").GetProperty("owner").GetString());
        Assert.False(places.TryGetProperty("map@b", out var b) && b.TryGetProperty("level", out _));
    }

    [Fact]
    public void A_space_added_during_play_starts_with_the_boards_values()
    {
        var game = GameOf();
        var (state, rejection) = Play(game, Start(game, 2), "grow");
        Assert.Null(rejection);
        Assert.Equal(1, Result(state)[0].GetInt32());
        Assert.Equal(JsonValueKind.Null, Result(state)[1].ValueKind);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var c = view.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == "c");
        Assert.Equal(1, c.GetProperty("state").GetProperty("level").GetInt32());
    }

    [Fact]
    public void A_space_that_is_removed_and_added_again_starts_fresh()
    {
        var game = GameOf();
        var (state, rejection) = Play(game, Start(game, 2), "shrink");
        Assert.Null(rejection);
        Assert.Equal(1, Result(state).GetInt32());
        Assert.False(state.RootElement.TryGetProperty("places", out _));
    }

    [Fact]
    public void The_places_section_is_left_out_when_nothing_differs_from_the_start()
    {
        var game = GameOf();
        var start = Start(game, 2);
        Assert.False(start.RootElement.TryGetProperty("places", out _));
        var (opened, _) = Play(game, start, "open");
        Assert.True(opened.RootElement.TryGetProperty("places", out _));
        var (back, _) = Play(game, opened, "restore");   // stock goes back to 3, but open is still true
        Assert.False(back.RootElement.GetProperty("places").GetProperty("market").TryGetProperty("stock", out _));
    }

    [Fact]
    public void The_view_carries_state_only_for_places_that_declare_it()
    {
        var game = GameOf();
        var (state, _) = Play(game, Start(game, 2), "open");
        using var view = GameEngine.Project(game, state.RootElement, "p2");
        var zones = view.RootElement.GetProperty("zones").EnumerateArray().ToList();
        var market = zones.Single(z => z.GetProperty("key").GetString() == "market");
        Assert.True(market.GetProperty("state").GetProperty("open").GetBoolean());
        Assert.Equal(7, market.GetProperty("state").GetProperty("stock").GetInt32());
        Assert.False(zones.Single(z => z.GetProperty("key").GetString() == "box").TryGetProperty("state", out _));
        Assert.False(zones.Single(z => z.GetProperty("key").GetString() == "hand|p2").GetProperty("state").GetProperty("tapped").GetBoolean());
        var a = view.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == "a");
        Assert.Equal(4, a.GetProperty("state").GetProperty("level").GetInt32());
    }

    [Fact]
    public void A_value_that_does_not_fit_or_is_not_declared_rejects_the_action()
    {
        var game = GameOf();
        var start = Start(game, 2);
        Assert.Contains("'open' must be true or false", Play(game, start, "bad").Rejection);
        var undeclared = Def();
        undeclared["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "badName", "effect": "market.colour = \"red\";" }"""));
        Assert.Contains(Validate(undeclared).Diagnostics, x => x.Severity == "error" && x.Message.Contains("'colour'"));
    }

    [Fact]
    public void Undo_and_stored_state_round_trip_place_values()
    {
        var game = GameOf();
        var (state, _) = Play(game, Start(game, 2), "claim");
        var again = GameEngine.LoadFromState(state.RootElement);
        var (next, rejection) = Play(again, state, "noop");
        Assert.Null(rejection);
        Assert.Equal(state.RootElement.GetProperty("places").GetRawText(), next.RootElement.GetProperty("places").GetRawText());
    }

    [Fact]
    public void A_value_cannot_be_both_fixed_and_changeable_on_a_board()
    {
        var d = WithSections("""
            "boards": [ { "id": "map", "vars": [ { "id": "owner", "type": "player" } ], "spaces": [ { "id": "a", "props": { "owner": 1 } } ] } ]
            """);
        var result = Validate(d);
        Assert.Contains(result.Diagnostics, x => x.Severity == "error" && x.Path == "boards[0].vars[0].id"
            && x.Message == "'owner' is also a fixed property of this board's spaces; a value is either fixed or changeable.");
    }

    [Fact]
    public void A_space_may_only_start_values_the_board_declares()
    {
        var d = WithSections("""
            "boards": [ { "id": "map", "vars": [ { "id": "owner", "type": "player" } ], "spaces": [ { "id": "a", "initial": { "mood": "grim" } } ] } ]
            """);
        var result = Validate(d);
        Assert.Contains(result.Diagnostics, x => x.Severity == "error" && x.Path == "boards[0].spaces[0].initial.mood"
            && x.Message == "'initial' on a space gives starting values for the board's values; 'mood' is not one of the board's 'vars' on a space.");
    }

    [Fact]
    public void Normalizing_a_game_with_place_values_twice_gives_the_same_output()
    {
        var first = Validate(Def());
        var once = first.Normalized!.RootElement.GetRawText();
        var second = Validate(JsonNode.Parse(once)!);
        Assert.True(second.IsValid, string.Join("; ", second.Diagnostics.Select(x => x.Message)));
        Assert.Equal(once, second.Normalized!.RootElement.GetRawText());
    }
}
