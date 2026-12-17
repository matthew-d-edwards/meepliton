using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>How spaces look (colour, image, per-board expressions) and hand-written spaces and links merging into generated ones.</summary>
public class SpaceLookAndMergeTests
{
    private const string Assets = """ "assets": [ { "name": "pic", "id": "asset-pic" } ], """;

    private static JsonElement Space(JsonDocument state, CompiledGame game, string id)
    {
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        return view.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray()
            .Single(s => s.GetProperty("id").GetString() == id).Clone();
    }

    private static CompiledGame Game(string board) => Compile(WithSections(Assets + $$""" "boards": [ {{board}} ] """));

    [Fact]
    public void A_space_can_have_a_colour_and_an_image_and_unset_ones_project_as_null()
    {
        var game = Game("""
            { "id": "b", "generate": { "kind": "grid", "rows": 1, "cols": 2 },
              "spaces": [ { "id": "0,0", "color": "gold", "image": "pic" } ] }
            """);
        var state = Start(game);
        var painted = Space(state, game, "0,0");
        Assert.Equal("gold", painted.GetProperty("color").GetString());
        Assert.Equal("asset-pic", painted.GetProperty("image").GetProperty("id").GetString());
        var plain = Space(state, game, "0,1");
        Assert.Equal(JsonValueKind.Null, plain.GetProperty("color").ValueKind);
        Assert.Equal(JsonValueKind.Null, plain.GetProperty("image").ValueKind);
    }

    [Fact]
    public void Colours_and_images_are_checked_with_paths()
    {
        string Err(string space) => Diagnose(WithSections(Assets + $$""" "boards": [ { "id": "b", "spaces": [ {{space}} ] } ] """))!;
        Assert.StartsWith("boards[0].spaces[0].color:", Err("""{ "id": "a", "color": "pinkish" }"""));
        Assert.StartsWith("boards[0].spaces[0].image:", Err("""{ "id": "a", "image": "missing" }"""));
    }

    [Fact]
    public void A_board_can_decide_how_its_spaces_look_with_expressions()
    {
        var game = Game("""
            { "id": "b", "generate": { "kind": "grid", "rows": 2, "cols": 2 },
              "spaces": [ { "id": "1,1", "color": "red" } ],
              "view": { "space": { "color": "space.row == 0 ? \"#336699\" : null", "label": "\"R\" + str(space.row)", "image": "space.col == 1 ? \"pic\" : null" } } }
            """);
        var state = Start(game);
        var top = Space(state, game, "0,1");
        Assert.Equal("#336699", top.GetProperty("color").GetString());
        Assert.Equal("R0", top.GetProperty("label").GetString());
        Assert.Equal("asset-pic", top.GetProperty("image").GetProperty("id").GetString());
        var bottom = Space(state, game, "1,1");
        Assert.Equal("red", bottom.GetProperty("color").GetString());     // the expression gave nothing: the space's own colour stays
        Assert.Equal(JsonValueKind.Null, Space(state, game, "1,0").GetProperty("image").ValueKind);
        Assert.Contains("Unknown name", Diagnose(WithSections(
            """ "boards": [ { "id": "b", "generate": { "kind": "track", "count": 3 }, "view": { "space": { "color": "card.x" } } } ] """))!);
    }

    [Fact]
    public void A_hand_written_space_with_a_generated_id_merges_into_it()
    {
        var game = Game("""
            { "id": "b", "generate": { "kind": "grid", "rows": 2, "cols": 2 },
              "spaces": [ { "id": "0,0", "label": "Start", "color": "red", "props": { "start": true } } ] }
            """);
        var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var spaces = view.RootElement.GetProperty("boards")[0].GetProperty("spaces");
        Assert.Equal(4, spaces.GetArrayLength());
        var start = Space(state, game, "0,0");
        Assert.Equal("Start", start.GetProperty("label").GetString());
        Assert.Equal(25.0, start.GetProperty("x").GetDouble());           // position kept from the generator
        Assert.Equal("red", start.GetProperty("color").GetString());
        Assert.True(EvaluateWith(Assets + """ "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 2, "cols": 2 }, "spaces": [ { "id": "0,0", "props": { "start": true } } ] } ] """,
            "space(b, \"0,0\").start").GetBoolean());
        Assert.Equal(0, EvaluateWith(""" "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 2, "cols": 2 }, "spaces": [ { "id": "0,0", "props": { "start": true } } ] } ] """,
            "space(b, \"0,0\").row").GetInt32());                          // generated props stay
    }

    [Fact]
    public void A_hand_written_link_with_a_generated_id_merges_into_it_and_the_result_loads_again()
    {
        const string board = """
            { "id": "b", "generate": { "kind": "grid", "rows": 1, "cols": 3 },
              "links": [ { "id": "0,0-0,1", "kind": "gate", "props": { "cost": 3 } } ] }
            """;
        var sections = $$""" "boards": [ {{board}} ] """;
        Assert.Equal("gate", EvaluateWith(sections, "link(b, \"0,0-0,1\").kind").GetString());
        Assert.Equal(3, EvaluateWith(sections, "link(b, \"0,0-0,1\").cost").GetInt32());
        Assert.Equal(4, EvaluateWith(sections, "count(links(b))").GetInt32());   // still the four generated links
        var normalized = Validate(WithSections(sections)).Normalized!.RootElement.GetRawText();
        Assert.True(Validate(normalized).IsValid);
        var again = JsonNode.Parse(normalized)!.AsObject();
        again["setup"] = "r = link(b, \"0,0-0,1\").kind;";
        Assert.Equal("gate", GlobalVar(Start(Compile(again)), "r").GetString());
    }

    [Fact]
    public void Two_hand_written_entries_with_one_id_are_still_an_error()
    {
        Assert.Contains("Duplicate space id", Diagnose(WithSections(
            """ "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 1, "cols": 2 }, "spaces": [ { "id": "0,0" }, { "id": "0,0" } ] } ] """))!);
        Assert.Contains("Duplicate link id", Diagnose(WithSections(
            """ "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 1, "cols": 2 }, "links": [ { "id": "0,0-0,1" }, { "id": "0,0-0,1" } ] } ] """))!);
    }
}
