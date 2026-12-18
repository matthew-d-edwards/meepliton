using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 25: changeable values on links, with the same meaning as values on spaces (21.1).</summary>
public class LinkValueTests
{
    private const string Sections = """
        "zones": [ { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "men", "zone": "box", "count": 2 } ],
        "boards": [ { "id": "map", "drawLinks": true,
            "vars": [ { "id": "level", "type": "number", "min": 0, "max": 5 },
            { "id": "owner", "on": "link", "type": "player" }, { "id": "built", "on": "link", "type": "number", "min": 0, "max": 3 }, { "id": "toll", "on": "link", "initial": 2 } ],
            "spaces": [ { "id": "a" }, { "id": "b" }, { "id": "c" } ],
            "links": [ { "id": "ab", "from": "a", "to": "b", "props": { "length": 3 }, "initial": { "built": 1 } },
                       { "id": "bc", "from": "b", "to": "c", "place": true },
                       { "id": "ca", "from": "c", "to": "a", "draw": false } ] } ],
        "vars": [ { "id": "r", "initial": null }, { "id": "heard", "initial": "" } ],
        "rules": [ { "id": "hear", "on": "changed", "of": "map.owner", "do": "heard = heard + thing.id + \":\" + str(old) + \">\" + str(new) + \";\";" } ],
        "actions": [
          { "id": "noop", "effect": "log(\"x\");" },
          { "id": "dig", "effect": "var l = link(map, \"ab\"); l.built = l.built + 1; l.owner = me; r = [l.built, l.owner, l.toll, l.state.built, l.length];" },
          { "id": "hidden", "effect": "link(map, \"ca\").owner = me; r = link(map, \"ca\").owner;" },
          { "id": "over", "effect": "var nine = 9; link(map, \"ab\").built = nine;" },
          { "id": "back", "effect": "link(map, \"ab\").built = 1; link(map, \"ab\").owner = null;" },
          { "id": "cut", "effect": "link(map, \"bc\").owner = me; removeLink(link(map, \"bc\")); addLink(map, \"b\", \"c\", put(map(), \"id\", \"bc\")); r = link(map, \"bc\").owner;" },
          { "id": "grow", "effect": "addLink(map, \"a\", \"c\", put(map(), \"id\", \"x\")); link(map, \"x\").toll = 7; r = [link(map, \"x\").toll, link(map, \"x\").built];" } ]
        """;

    private static JsonObject Def(string undo = "none")
    {
        var d = WithSections(Sections);
        d["meta"]!["undo"] = undo;
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop", "dig", "hidden", "over", "back", "cut", "grow" ] } ]""");
        return d;
    }

    [Fact]
    public void A_link_has_values_you_can_read_and_assign()
    {
        var game = Compile(Def());
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "dig").Rejection);
        Assert.Equal("[2,\"p1\",2,2,3]", GlobalVar(state, "r").GetRawText());
        var stored = state.RootElement.GetProperty("places").GetProperty("map@~ab");
        Assert.Equal("{\"owner\":\"p1\",\"built\":2}", stored.GetRawText());
    }

    [Fact]
    public void Only_values_that_differ_from_their_start_are_stored()
    {
        var game = Compile(Def());
        var state = Start(game);
        Assert.False(state.RootElement.TryGetProperty("places", out _));
        Do(game, ref state, "p1", "dig");
        Assert.Null(Do(game, ref state, "p1", "back").Rejection);
        Assert.False(state.RootElement.TryGetProperty("places", out _));
    }

    [Fact]
    public void A_link_that_is_not_a_place_and_not_drawn_still_keeps_its_values()
    {
        var game = Compile(Def());
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "hidden").Rejection);
        Assert.Equal("p1", GlobalVar(state, "r").GetString());
        Assert.Equal("p1", state.RootElement.GetProperty("places").GetProperty("map@~ca").GetProperty("owner").GetString());
        // Stored values are written in board order whatever order they were set in.
        Do(game, ref state, "p1", "dig");
        Assert.Equal(["map@~ab", "map@~ca"], state.RootElement.GetProperty("places").EnumerateObject().Select(p => p.Name));
        // The state loads again and gives the same bytes.
        var again = GameEngine.Apply(game, state.RootElement, "p1", Action("noop")).NewState!;
        Assert.Equal(state.RootElement.GetProperty("places").GetRawText(), again.RootElement.GetProperty("places").GetRawText());
    }

    [Fact]
    public void A_value_outside_its_declaration_or_not_declared_is_refused()
    {
        var game = Compile(Def());
        var state = Start(game);
        Assert.Contains("built", Do(game, ref state, "p1", "over").Rejection);
        Assert.False(state.RootElement.TryGetProperty("places", out _));

        var d = Def();
        d["actions"]![0]!["effect"] = "link(map, \"ab\").colour = 1;";
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == Diagnostic.Error && x.Path == "actions[0].effect" && x.Message.Contains("colour"));
        d["actions"]![0]!["effect"] = "link(map, \"ab\").built = 9;";
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == Diagnostic.Error && x.Message.Contains("can never be a value of 'built'"));
    }

    [Fact]
    public void A_change_rule_hears_about_link_values_and_binds_the_link()
    {
        var game = Compile(Def());
        var state = Start(game);
        Do(game, ref state, "p1", "dig");
        Assert.Equal("ab:>p1;", GlobalVar(state, "heard").GetString());
    }

    [Fact]
    public void Removing_a_link_forgets_its_values_and_a_new_link_starts_fresh()
    {
        var game = Compile(Def());
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "cut").Rejection);
        Assert.Equal(JsonValueKind.Null, GlobalVar(state, "r").ValueKind);
        Assert.False(state.RootElement.TryGetProperty("places", out _));
        Assert.Null(Do(game, ref state, "p1", "grow").Rejection);
        Assert.Equal("[7,0]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void Taking_a_move_back_restores_link_values()
    {
        var game = Compile(Def("turn"));
        var state = Start(game, 1);
        Do(game, ref state, "p1", "dig");
        Do(game, ref state, "p1", "dig");
        Assert.Equal(3, state.RootElement.GetProperty("places").GetProperty("map@~ab").GetProperty("built").GetInt32());
        Assert.Null(Do(game, ref state, "p1", "$undo").Rejection);
        Assert.Equal(2, state.RootElement.GetProperty("places").GetProperty("map@~ab").GetProperty("built").GetInt32());
        Assert.Null(Do(game, ref state, "p1", "$undo").Rejection);
        Assert.False(state.RootElement.TryGetProperty("places", out _));
    }

    [Fact]
    public void The_view_shows_link_values_on_links_that_are_shown_and_per_link_drawing()
    {
        var game = Compile(Def());
        var state = Start(game);
        Do(game, ref state, "p1", "dig");
        Do(game, ref state, "p1", "hidden");
        using var view = GameEngine.Project(game, state.RootElement, "p2");
        var links = view.RootElement.GetProperty("boards")[0].GetProperty("links").EnumerateArray().ToDictionary(l => l.GetProperty("id").GetString()!);
        Assert.Equal("{\"owner\":\"p1\",\"built\":2,\"toll\":2}", links["ab"].GetProperty("state").GetRawText());
        Assert.True(links["ab"].GetProperty("drawn").GetBoolean());
        Assert.Equal("{\"owner\":null,\"built\":0,\"toll\":2}", links["bc"].GetProperty("state").GetRawText());
        // 'ca' is neither drawn nor a place: it is not in the view at all, so its values are not either.
        Assert.False(links.ContainsKey("ca"));
        // Spaces keep their own values, untouched by the link ones.
        Assert.Equal("{\"level\":0}", view.RootElement.GetProperty("boards")[0].GetProperty("spaces")[0].GetProperty("state").GetRawText());
    }

    [Fact]
    public void A_board_without_link_values_shows_no_state_on_links()
    {
        var d = WithoutLinkValues();
        d["rules"] = new JsonArray();
        d["actions"] = JsonNode.Parse("""[ { "id": "noop", "effect": "log(\"x\");" } ]""");
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop" ] } ]""");
        var game = Compile(d);
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.All(view.RootElement.GetProperty("boards")[0].GetProperty("links").EnumerateArray(), l => Assert.False(l.TryGetProperty("state", out _)));
    }

    [Fact]
    public void The_normalized_form_keeps_link_values_and_is_a_fixed_point()
    {
        var first = Validate(Def());
        Assert.True(first.IsValid);
        var board = first.Normalized!.RootElement.GetProperty("boards")[0];
        // One list for the board: the values of its spaces as written, then those of its links, each saying "on": "link".
        Assert.Equal(["level", "owner", "built", "toll"], board.GetProperty("vars").EnumerateArray().Select(v => v.GetProperty("id").GetString()).ToArray());
        Assert.Equal([false, true, true, true], board.GetProperty("vars").EnumerateArray().Select(v => v.TryGetProperty("on", out var on) && on.GetString() == "link").ToArray());
        Assert.Equal("{\"built\":1}", board.GetProperty("links")[0].GetProperty("initial").GetRawText());
        Assert.False(board.GetProperty("links")[1].TryGetProperty("initial", out _));
        Assert.False(board.GetProperty("links")[0].TryGetProperty("draw", out _));
        Assert.False(board.GetProperty("links")[2].GetProperty("draw").GetBoolean());
        var second = Validate(first.Normalized.RootElement.GetRawText());
        Assert.Equal(first.Normalized.RootElement.GetRawText(), second.Normalized!.RootElement.GetRawText());
    }

    [Theory]
    [InlineData("level", "Duplicate id 'level'")]
    [InlineData("length", "fixed property")]
    [InlineData("kind", "built-in")]
    public void A_link_value_name_must_be_free(string name, string expected)
    {
        var d = WithoutLinkValues();
        d["boards"]![0]!["vars"]!.AsArray().Add(new JsonObject { ["id"] = name, ["on"] = "link", ["initial"] = 1 });
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == Diagnostic.Error && x.Message.Contains(expected));
    }

    /// <summary>The board with its values on spaces only, and no link starting with any.</summary>
    private static JsonObject WithoutLinkValues()
    {
        var d = Def();
        var board = d["boards"]![0]!.AsObject();
        board["vars"] = new JsonArray(board["vars"]!.AsArray().Where(v => v!["on"] is null).Select(v => v!.DeepClone()).ToArray());
        foreach (var l in board["links"]!.AsArray()) l!.AsObject().Remove("initial");
        return d;
    }

    [Fact]
    public void A_starting_value_must_be_declared_and_fit()
    {
        var d = Def();
        d["boards"]![0]!["links"]![0]!["initial"] = JsonNode.Parse("""{ "built": 9, "speed": 1 }""");
        var errors = Validate(d).Diagnostics.Where(x => x.Severity == Diagnostic.Error).Select(x => x.Path).ToList();
        Assert.Contains("boards[0].links[0].initial.built", errors);
        Assert.Contains("boards[0].links[0].initial.speed", errors);
    }

    [Fact]
    public void A_state_saved_before_links_had_values_still_loads()
    {
        // The same board without link values, as an older definition would have had it: its saved state has no link keys.
        var old = WithoutLinkValues();
        foreach (var l in old["boards"]![0]!["links"]!.AsArray()) l!.AsObject().Remove("draw");
        old["rules"] = new JsonArray();
        old["actions"] = JsonNode.Parse("""[ { "id": "noop", "effect": "space(map, \"a\").level = 2;" } ]""");
        old["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop" ] } ]""");
        var oldGame = Compile(old);
        var saved = Start(oldGame);
        Do(oldGame, ref saved, "p1", "noop");
        Assert.Equal("{\"map@a\":{\"level\":2}}", saved.RootElement.GetProperty("places").GetRawText());

        // The room keeps its own definition: it loads and plays on exactly as before.
        var room = GameEngine.LoadFromState(saved.RootElement);
        var next = GameEngine.Apply(room, saved.RootElement, "p1", Action("noop"));
        Assert.Null(next.Rejection);

        // And the saved values read into the newer definition of the same board: nothing about links is needed.
        var validated = Validate(Def());
        var newer = validated.Game!;
        var moved = Edit(saved, s => s["definition"] = JsonNode.Parse(validated.Normalized!.RootElement.GetRawText()));
        var result = GameEngine.Apply(newer, moved.RootElement, "p1", Action("dig"));
        Assert.Null(result.Rejection);
        Assert.Equal(["map@a", "map@~ab"], result.NewState!.RootElement.GetProperty("places").EnumerateObject().Select(p => p.Name));
    }
}
