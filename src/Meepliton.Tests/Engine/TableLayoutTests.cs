using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>How a game arranges itself on screen: <c>display</c> and the <c>table</c> block (format reference, section 18).</summary>
public class TableLayoutTests
{
    private const string Sections = """
        "zones": [
          { "id": "box", "scope": "shared" },
          { "id": "supply", "scope": "shared", "display": "count" },
          { "id": "heap", "scope": "shared", "display": "none" },
          { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "boards": [ { "id": "map", "display": "count", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
        "vars": [
          { "id": "r", "scope": "global", "initial": null },
          { "id": "round", "scope": "global", "initial": 1, "show": true, "display": "none" },
          { "id": "money", "scope": "player", "initial": 0, "show": true } ],
        "options": [ { "id": "extras", "label": "Extras", "kind": "toggle", "default": false } ]
        """;

    private static JsonObject Def(string? table = null)
    {
        var d = WithSections(Sections);
        if (table is not null) d["table"] = JsonNode.Parse(table);
        return d;
    }

    private static JsonElement View(JsonObject def, int players = 2)
    {
        var game = Compile(def);
        return GameEngine.Project(game, Start(game, players).RootElement, "p1").RootElement.Clone();
    }

    private static string[] Warnings(ValidationResult r) => r.Diagnostics.Where(d => d.Severity == "warning").Select(d => $"{d.Path}: {d.Message}").ToArray();

    [Fact]
    public void Display_is_sent_only_when_it_is_not_the_default()
    {
        var view = View(Def());
        var zones = view.GetProperty("zones").EnumerateArray().GroupBy(z => z.GetProperty("id").GetString()!).ToDictionary(g => g.Key, g => g.First());
        Assert.False(zones["box"].TryGetProperty("display", out _));
        Assert.Equal("count", zones["supply"].GetProperty("display").GetString());
        Assert.Equal("none", zones["heap"].GetProperty("display").GetString());
        Assert.Equal("count", view.GetProperty("boards")[0].GetProperty("display").GetString());
        var round = view.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "round");
        Assert.Equal("none", round.GetProperty("display").GetString());
        var money = view.GetProperty("players")[0].GetProperty("vars")[0];
        Assert.False(money.TryGetProperty("display", out _));
        Assert.False(view.TryGetProperty("table", out _));
    }

    [Fact]
    public void A_bad_display_is_an_error_with_its_path()
    {
        var d = Def();
        d["zones"]![1]!["display"] = "tiny";
        d["vars"]![2]!["display"] = "count";
        var errors = Validate(d).Diagnostics.Where(x => x.Severity == "error").Select(x => x.Path).ToArray();
        Assert.Equal(["zones[1].display", "vars[2].display"], errors);
    }

    [Fact]
    public void The_table_is_projected_with_defaults_filled_in()
    {
        var view = View(Def("""
            { "areas": [ { "show": "map", "col": 1, "row": 1, "w": 8, "h": 2 }, { "show": "markets", "col": 9, "row": 1, "w": 4 },
                         { "show": "me", "col": 1, "row": 3 } ],
              "playerPanel": [ "money", "hand" ],
              "group": [ { "id": "markets", "label": "Markets", "show": [ "supply", "box" ], "tabs": true } ] }
            """));
        var table = view.GetProperty("table");
        Assert.Equal("""[{"show":"map","col":1,"row":1,"w":8,"h":2},{"show":"markets","col":9,"row":1,"w":4,"h":1},{"show":"me","col":1,"row":3,"w":12,"h":1}]""",
            table.GetProperty("areas").GetRawText());
        Assert.Equal(JsonValueKind.Null, table.GetProperty("phone").ValueKind);
        Assert.Equal("""["money","hand"]""", table.GetProperty("playerPanel").GetRawText());
        Assert.Equal("""[{"id":"markets","label":"Markets","show":["supply","box"],"tabs":true}]""", table.GetProperty("groups").GetRawText());
    }

    [Fact]
    public void Unknown_names_overlaps_and_off_grid_areas_warn_and_do_not_fail()
    {
        var result = Validate(Def("""
            { "areas": [ { "show": "map", "col": 1, "row": 1, "w": 8, "h": 2 },
                         { "show": "box", "col": 5, "row": 2, "w": 4 },
                         { "show": "supply", "col": 10, "row": 1, "w": 6 },
                         { "show": "nothing", "col": 1, "row": 9 },
                         { "show": "hand", "col": 1, "row": 9 },
                         { "show": "map", "col": 1, "row": 9 } ],
              "phone": [ "map", "ghost" ], "playerPanel": [ "money", "box" ],
              "group": [ { "id": "box", "show": [ "supply" ] }, { "id": "g", "show": [ "ghost" ] } ] }
            """));
        Assert.True(result.IsValid);
        var warnings = Warnings(result);
        Assert.Contains(warnings, w => w.StartsWith("table.areas[1]") && w.Contains("overlaps 'map'"));
        Assert.Contains(warnings, w => w.StartsWith("table.areas[2]") && w.Contains("does not fit the grid"));
        Assert.Contains(warnings, w => w.StartsWith("table.areas[3].show") && w.Contains("'nothing'"));
        Assert.Contains(warnings, w => w.StartsWith("table.areas[4].show") && w.Contains("per-player zone"));
        Assert.Contains(warnings, w => w.StartsWith("table.areas[5].show") && w.Contains("already placed"));
        Assert.Contains(warnings, w => w.StartsWith("table.phone[1]") && w.Contains("'ghost'"));
        Assert.Contains(warnings, w => w.StartsWith("table.playerPanel[1]") && w.Contains("'box'"));
        Assert.Contains(warnings, w => w.StartsWith("table.group[0].id"));
        Assert.Contains(warnings, w => w.StartsWith("table.group[1].show[0]") && w.Contains("'ghost'"));
        // What was placed is still passed on, so the renderer can recover.
        var areas = result.Game is { } game
            ? GameEngine.Project(game, Start(game).RootElement, "p1").RootElement.GetProperty("table").GetProperty("areas")
            : default;
        Assert.Equal(["map", "box", "supply"], areas.EnumerateArray().Select(a => a.GetProperty("show").GetString()));
    }

    [Fact]
    public void A_table_of_the_wrong_shape_is_an_error()
    {
        Assert.NotNull(Diagnose(Def("[]")));
        var d = Def();
        d["table"] = JsonNode.Parse("""{ "areas": "left", "group": 3 }""");
        Assert.Equal(["table.areas", "table.group"], Validate(d).Diagnostics.Where(x => x.Severity == "error").Select(x => x.Path).Order());
    }

    [Fact]
    public void Normalizing_is_stable_and_leaves_old_definitions_alone()
    {
        var plain = Validate(Def()).Normalized!.RootElement.GetRawText();
        Assert.DoesNotContain("\"table\"", plain);
        Assert.DoesNotContain("\"display\":\"pieces\"", plain);

        var d = Def("""{ "areas": [ { "show": "map", "col": 1, "row": 1 } ], "phone": [ "map" ], "group": [ { "id": "g", "show": [ "box" ] } ] }""");
        var once = Validate(d).Normalized!.RootElement.GetRawText();
        Assert.Contains("\"display\":\"count\"", once);
        Assert.Contains("\"table\":{\"areas\":[{\"show\":\"map\",\"col\":1,\"row\":1,\"w\":12,\"h\":1}],\"phone\":[\"map\"],\"group\":[{\"id\":\"g\",\"label\":\"g\",\"show\":[\"box\"],\"tabs\":false}]}", once);
        Assert.Equal(once, Validate(once).Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void When_works_on_areas_and_groups()
    {
        var def = Def("""
            { "areas": [ { "show": "map", "col": 1, "row": 1 }, { "show": "g", "col": 1, "row": 2, "when": "option.extras" } ],
              "group": [ { "id": "g", "show": [ "supply" ], "when": "option.extras" } ] }
            """);
        using var doc = JsonDocument.Parse(def.ToJsonString());
        var off = GameEngine.Resolve(doc.RootElement, [], default, 2);
        Assert.NotNull(off.Game);
        Assert.Equal(["map"], Table(off).GetProperty("areas").EnumerateArray().Select(a => a.GetProperty("show").GetString()));
        Assert.Equal(0, Table(off).GetProperty("groups").GetArrayLength());

        using var chosen = JsonDocument.Parse("""{ "extras": true }""");
        var on = GameEngine.Resolve(doc.RootElement, [], chosen.RootElement, 2);
        Assert.Equal(["map", "g"], Table(on).GetProperty("areas").EnumerateArray().Select(a => a.GetProperty("show").GetString()));
        Assert.Equal(1, Table(on).GetProperty("groups").GetArrayLength());
        Assert.True(Validate(def).IsValid);
    }

    private static JsonElement Table(ResolveResult r) =>
        GameEngine.Project(r.Game!, Start(r.Game!).RootElement, "p1").RootElement.GetProperty("table").Clone();

    [Fact]
    public void A_card_can_carry_a_detail_text_separate_from_its_label()
    {
        var d = Def();
        d["view"] = JsonNode.Parse("""{ "card": { "label": "card.n", "detail": "\"Number \" + card.n" } }""");
        var cards = View(d).GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "box").GetProperty("cards");
        Assert.True(cards.GetArrayLength() > 0);
        Assert.All(cards.EnumerateArray(), c => Assert.Equal("Number " + c.GetProperty("label").GetString(), c.GetProperty("detail").GetString()));

        var plain = View(Def()).GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "box").GetProperty("cards");
        Assert.False(plain[0].TryGetProperty("detail", out _));
    }

    [Fact]
    public void Display_and_table_are_the_same_for_every_player()
    {
        var game = Compile(Def("""{ "areas": [ { "show": "map", "col": 1, "row": 1 } ] }"""));
        var state = Start(game);
        string Of(string p) => GameEngine.Project(game, state.RootElement, p).RootElement.GetProperty("table").GetRawText();
        Assert.Equal(Of("p1"), Of("p2"));
    }
}
