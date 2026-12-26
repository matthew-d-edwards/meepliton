using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Boards that grow and shrink during play: addSpace, addLink, removeSpace, removeLink (format reference, 15.4).</summary>
public class BoardGrowthTests
{
    private const string Sections = """
        "zones": [ { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "men", "zone": "box", "count": 2 } ],
        "boards": [ { "id": "map", "drawLinks": true, "linkPlaces": true,
            "spaces": [ { "id": "a", "label": "Alder" }, { "id": "b", "label": "Birch" } ],
            "links": [ { "id": "ab", "from": "a", "to": "b", "kind": "road", "props": { "len": 4 } } ] } ],
        "vars": [ { "id": "r", "initial": null } ],
        "actions": [
          { "id": "noop", "effect": "log(\"x\");" },
          { "id": "grow", "effect": "addSpace(map, \"c\", put(put(put(put(put(map(), \"label\", \"Cedar\"), \"x\", 90), \"y\", 10), \"row\", 7), \"color\", \"gold\")); addLink(map, \"b\", \"c\", put(put(map(), \"kind\", \"road\"), \"len\", 5));" },
          { "id": "shrink", "effect": "removeSpace(space(map, \"b\"));" },
          { "id": "cut", "effect": "removeLink(link(map, \"ab\"));" },
          { "id": "park", "effect": "move(first(box), space(map, \"c\"));" } ]
        """;

    private static JsonObject Def(string? setup = null)
    {
        var d = WithSections(Sections);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop", "grow", "shrink", "cut", "park" ] } ]""");
        if (setup is not null) d["setup"] = setup;
        return d;
    }

    /// <summary>Plays an action as the first player; the state is unchanged (and the reason is given) when it is rejected.</summary>
    private static (JsonDocument State, string? Rejection) Play(CompiledGame game, JsonDocument state, string action)
    {
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action(action));
        return (result.NewState ?? state, result.Rejection);
    }

    [Fact]
    public void Spaces_and_links_added_in_play_are_part_of_the_board_and_path_functions_see_them()
    {
        var game = Compile(Def("r = distance(space(map, \"a\"), space(map, \"b\"), l => l.len);"));
        var state = Start(game, 1);
        Assert.Equal(4, GlobalVar(state, "r").GetInt32());
        Assert.False(state.RootElement.TryGetProperty("boardEdits", out _));

        var (grown, rejection) = Play(game, state, "grow");
        Assert.Null(rejection);
        var edits = grown.RootElement.GetProperty("boardEdits").GetProperty("map");
        Assert.Equal(["c"], edits.GetProperty("addSpaces").EnumerateArray().Select(s => s.GetProperty("id").GetString()));
        Assert.Equal(["b-c"], edits.GetProperty("addLinks").EnumerateArray().Select(s => s.GetProperty("id").GetString()));

        var view = GameEngine.Project(game, grown.RootElement, "p1").RootElement;
        var board = view.GetProperty("boards")[0];
        var cedar = board.GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == "c");
        Assert.Equal("Cedar", cedar.GetProperty("label").GetString());
        Assert.Equal(90, cedar.GetProperty("x").GetDouble());
        Assert.Equal("gold", cedar.GetProperty("color").GetString());
        Assert.Equal("map@c", cedar.GetProperty("key").GetString());
        Assert.Contains(board.GetProperty("links").EnumerateArray(), l => l.GetProperty("id").GetString() == "b-c" && l.GetProperty("kind").GetString() == "road");
    }

    [Fact]
    public void A_growing_board_costs_routes_over_the_new_links()
    {
        var withCost = Compile(Def().AsObject().Also(d => d["actions"]!.AsArray().Add(JsonNode.Parse(
            """{ "id": "cost", "effect": "r = distance(space(map, \"a\"), space(map, \"c\"), l => l.len);" }"""))).Also(d => d["phases"]![0]!["actions"]!.AsArray().Add("cost")));
        var state = Start(withCost, 1);

        var (before, _) = Play(withCost, state, "cost");
        Assert.Equal(JsonValueKind.Null, GlobalVar(before, "r").ValueKind);        // no route yet
        var (grown, _) = Play(withCost, before, "grow");
        var (after, _) = Play(withCost, grown, "cost");
        Assert.Equal(9, GlobalVar(after, "r").GetInt32());                         // 4 + 5 over the new link
    }

    [Fact]
    public void Pieces_can_be_put_on_a_new_space_and_it_cannot_be_removed_while_they_are_there()
    {
        var game = Compile(Def());
        var state = Start(game, 1);
        var (grown, _) = Play(game, state, "grow");
        var (parked, rejection) = Play(game, grown, "park");
        Assert.Null(rejection);
        Assert.Single(Zone(parked, "map@c"));

        var gone = Compile(Def().Also(d => d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "dropC", "effect": "removeSpace(space(map, \"c\"));" }"""))).Also(d => d["phases"]![0]!["actions"]!.AsArray().Add("dropC")));
        var blocked = GameEngine.Apply(gone, parked.RootElement, "p1", Action("dropC"));
        Assert.False(blocked.Accepted);
        Assert.Contains("still has pieces", blocked.Rejection);
    }

    [Fact]
    public void Removing_a_space_removes_its_links_and_its_place_and_state_keeps_the_change()
    {
        var game = Compile(Def());
        var state = Start(game, 1);
        Assert.True(state.RootElement.GetProperty("zones").TryGetProperty("map@b", out _));
        Assert.True(state.RootElement.GetProperty("zones").TryGetProperty("map@~ab", out _));

        var (shrunk, rejection) = Play(game, state, "shrink");
        Assert.Null(rejection);
        var edits = shrunk.RootElement.GetProperty("boardEdits").GetProperty("map");
        Assert.Equal(["b"], edits.GetProperty("removeSpaces").EnumerateArray().Select(s => s.GetString()));
        Assert.Equal(["ab"], edits.GetProperty("removeLinks").EnumerateArray().Select(s => s.GetString()));
        Assert.False(shrunk.RootElement.GetProperty("zones").TryGetProperty("map@b", out _));
        Assert.False(shrunk.RootElement.GetProperty("zones").TryGetProperty("map@~ab", out _));

        var board = GameEngine.Project(game, shrunk.RootElement, "p1").RootElement.GetProperty("boards")[0];
        Assert.Equal(["a"], board.GetProperty("spaces").EnumerateArray().Select(s => s.GetProperty("id").GetString()));
        Assert.Equal(0, board.GetProperty("links").GetArrayLength());

        // The stored state loads again and gives the same result.
        var again = GameEngine.Apply(game, shrunk.RootElement, "p1", Action("noop"));
        Assert.True(again.Accepted);
        Assert.Equal(edits.GetRawText(), again.NewState!.RootElement.GetProperty("boardEdits").GetProperty("map").GetRawText());
    }

    [Fact]
    public void Removing_a_link_keeps_its_spaces_and_a_second_removal_is_a_rule_error()
    {
        var game = Compile(Def());
        var state = Start(game, 1);
        var (cut, rejection) = Play(game, state, "cut");
        Assert.Null(rejection);
        Assert.Equal(2, GameEngine.Project(game, cut.RootElement, "p1").RootElement.GetProperty("boards")[0].GetProperty("spaces").GetArrayLength());
        var twice = GameEngine.Apply(game, cut.RootElement, "p1", Action("cut"));
        Assert.False(twice.Accepted);
    }

    [Fact]
    public void Growing_is_repeatable_only_with_fresh_ids_and_respects_the_limits()
    {
        var game = Compile(Def());
        var (grown, _) = Play(game, Start(game, 1), "grow");
        var again = GameEngine.Apply(game, grown.RootElement, "p1", Action("grow"));
        Assert.False(again.Accepted);
        Assert.Contains("already has a space 'c'", again.Rejection);

        var bad = Compile(Def().Also(d => d["actions"]!.AsArray().Add(JsonNode.Parse(
            """{ "id": "oops", "effect": "addSpace(map, \"z\", put(map(), \"x\", 400));" }""")))
            .Also(d => d["phases"]![0]!["actions"]!.AsArray().Add("oops")));
        Assert.Contains("'x' must be from 0 to 100", GameEngine.Apply(bad, Start(bad, 1).RootElement, "p1", Action("oops")).Rejection);

        var many = Compile(Def().Also(d => d["actions"]!.AsArray().Add(JsonNode.Parse(
            """{ "id": "flood", "effect": "foreach (i in range(1, 450)) { addSpace(map, \"s\" + str(i)); }" }""")))
            .Also(d => d["phases"]![0]!["actions"]!.AsArray().Add("flood")));
        Assert.Contains("at most 400 spaces", GameEngine.Apply(many, Start(many, 1).RootElement, "p1", Action("flood")).Rejection);
    }

    [Fact]
    public void A_board_that_grew_is_identical_for_a_given_seed_and_unchanged_games_write_no_edits()
    {
        var game = Compile(Def());
        var a = Play(game, Start(game, 1, 9), "grow").State.RootElement.GetRawText();
        var b = Play(game, Start(game, 1, 9), "grow").State.RootElement.GetRawText();
        Assert.Equal(a, b);
        Assert.DoesNotContain("boardEdits", Start(Example("reversi"), 2).RootElement.GetRawText());
    }

    [Fact]
    public void A_large_grid_with_diagonals_fits_and_plays()
    {
        var d = MinimalDefinition();
        d["boards"] = JsonNode.Parse("""[ { "id": "go", "generate": { "kind": "grid", "rows": 19, "cols": 19, "diagonals": true } } ]""");
        d["setup"] = "r = count(links(go));";
        var game = Compile(d);
        using var state = Start(game, 1);
        Assert.Equal(2 * 2 * 19 * 18 + 4 * 18 * 18, GlobalVar(state, "r").GetInt32());
    }

    [Fact]
    public void A_stored_place_naming_a_space_that_was_removed_reads_as_nothing()
    {
        var d = Def();
        d["vars"] = JsonNode.Parse("""
            [ { "id": "spot", "scope": "shared", "type": "place" }, { "id": "spots", "scope": "shared", "type": "list", "of": "place" },
              { "id": "r", "initial": null } ]
            """);
        d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "mark", "effect": "spot = space(map, \"b\"); spots = [space(map, \"a\"), space(map, \"b\")];" }"""));
        d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "look", "effect": "r = [spot == null, count(spots), at(spots, 1) == null];" }"""));
        d["phases"]![0]!["actions"]!.AsArray().Add("mark");
        d["phases"]![0]!["actions"]!.AsArray().Add("look");
        var game = Compile(d);
        var state = Start(game);
        (state, var rejection) = Play(game, state, "mark");
        Assert.Null(rejection);
        (state, rejection) = Play(game, state, "shrink");
        Assert.Null(rejection);
        (state, rejection) = Play(game, state, "look");
        Assert.Null(rejection);
        var seen = GlobalVar(state, "r");
        Assert.True(seen[0].GetBoolean());
        Assert.Equal(2, seen[1].GetInt32());
        Assert.True(seen[2].GetBoolean());
    }

    [Fact]
    public void A_space_added_with_a_picture_the_game_does_not_have_is_made_without_one()
    {
        var d = Def();
        d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "paint", "effect": "addSpace(map, \"p\", put(map(), \"image\", \"gone#3\"));" }"""));
        d["phases"]![0]!["actions"]!.AsArray().Add("paint");
        var game = Compile(d);
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "paint").Rejection); // a picture taken out of the game never stops play
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var space = view.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().Single(x => x.GetProperty("id").GetString() == "p");
        Assert.Equal(JsonValueKind.Null, space.GetProperty("image").ValueKind);
    }
}

internal static class JsonNodeExtensions
{
    public static T Also<T>(this T node, Action<T> action)
    {
        action(node);
        return node;
    }
}
