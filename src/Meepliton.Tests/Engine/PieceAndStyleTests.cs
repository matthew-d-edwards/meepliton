using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Per-player pieces, changeable piece state, piece looks and the style section.</summary>
public class PieceAndStyleTests
{
    private static JsonElement Card(JsonDocument view, string zone, int index) =>
        view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == zone)
            .GetProperty("cards")[index];

    // ---- per-player pieces ----

    private const string Discs = """
        "components": [ { "id": "shared", "zone": "box", "count": 2 },
                        { "id": "discs", "zone": "supply", "scope": "player", "count": 2, "props": { "kind": "disc" } },
                        { "id": "cubes", "zone": "supply", "scope": "player", "product": { "size": [1, 2] } } ],
        "zones": [ { "id": "box", "scope": "shared" }, { "id": "supply", "scope": "player", "visibility": "public" } ]
        """;

    [Fact]
    public void Per_player_pieces_get_ids_after_shared_ones_player_by_player_and_an_owner()
    {
        var game = Compile(WithSections(Discs));
        using var state = Start(game, 3);
        Assert.Equal("c1,c2", string.Join(",", Zone(state, "box")));
        Assert.Equal("c3,c4,c5,c6", string.Join(",", Zone(state, "supply|p1")));
        Assert.Equal("c7,c8,c9,c10", string.Join(",", Zone(state, "supply|p2")));
        Assert.Equal("c11,c12,c13,c14", string.Join(",", Zone(state, "supply|p3")));
    }

    [Fact]
    public void Per_player_pieces_are_owned_by_their_player()
    {
        var d = WithSections(Discs);
        d["setup"] = "r = [count(filter(players, p => all(p.supply, c => c.owner == p))), owner(first(first(players).supply)), first(at(players, 1).supply).owner];";
        using var state = Start(Compile(d), 2);
        Assert.Equal("[2,\"p1\",\"p2\"]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void Per_player_sets_need_a_player_zone_and_may_not_define_owner()
    {
        var d = WithSections(Discs);
        d["components"]![1]!["zone"] = "box";
        Assert.Contains("Per-player pieces must start in a player zone", Diagnose(d));
        d = WithSections(Discs);
        d["components"]![1]!["props"] = JsonNode.Parse("""{ "owner": "x" }""");
        Assert.Contains("read-only 'owner'", Diagnose(d));
        d = WithSections(Discs);
        d["components"]![0]!["zone"] = "supply";
        Assert.Contains("must start in a shared zone", Diagnose(d));
    }

    [Fact]
    public void The_component_limit_counts_pieces_for_every_player()
    {
        var d = WithSections("""
            "components": [ { "id": "discs", "zone": "supply", "scope": "player", "count": 300 } ],
            "zones": [ { "id": "supply", "scope": "player" } ]
            """);
        d["meta"]!["maxPlayers"] = 8;
        Assert.Contains("2000", Diagnose(d));
    }

    [Fact]
    public void Seat_colour_repeats_the_palette()
    {
        var all = EvaluateWith("", "map(players, p => seatColor(p))", players: 4);
        Assert.Equal("red,blue,green,gold", string.Join(",", all.EnumerateArray().Select(x => x.GetString())));
    }

    // ---- piece state ----

    private const string Tiles = """
        "components": [ { "id": "tiles", "zone": "bag", "product": { "n": ["road", "field"] },
                          "vars": [ { "id": "rotation", "initial": 0 }, { "id": "claimedBy", "initial": null } ] } ],
        "zones": [ { "id": "bag", "scope": "shared", "visibility": "public" } ],
        "phases": [ { "id": "main", "actions": ["rotate", "claim"] } ],
        "actions": [ { "id": "rotate", "params": [ { "name": "t", "from": "bag" } ], "effect": "t.rotation = (t.rotation + 1) % 4;" },
                     { "id": "claim", "params": [ { "name": "t", "from": "bag" } ], "effect": "t.claimedBy = me;" } ],
        "view": { "card": { "label": "card.n", "rotation": "card.rotation" } }
        """;

    [Fact]
    public void Piece_state_is_assignable_stored_canonically_and_projected()
    {
        var game = Compile(WithSections(Tiles));
        var state = Start(game, 1);
        Assert.Equal(JsonValueKind.Object, state.RootElement.GetProperty("pieces").ValueKind);
        Assert.Empty(state.RootElement.GetProperty("pieces").EnumerateObject());

        Assert.True(Do(game, ref state, "p1", "rotate", new { t = "c1" }).Accepted);
        Assert.Equal(1, state.RootElement.GetProperty("pieces").GetProperty("c1").GetProperty("state").GetProperty("rotation").GetInt32());
        using (var view = GameEngine.Project(game, state.RootElement, "p1"))
        {
            var card = Card(view, "bag", 0);
            Assert.Equal(1, card.GetProperty("rotation").GetInt32());
            Assert.Equal(1, card.GetProperty("props").GetProperty("rotation").GetInt32());
            Assert.Equal(JsonValueKind.Null, card.GetProperty("props").GetProperty("claimedBy").ValueKind);
            Assert.Equal("road", card.GetProperty("props").GetProperty("n").GetString());
        }

        for (var i = 0; i < 3; i++) Do(game, ref state, "p1", "rotate", new { t = "c1" });
        Assert.Empty(state.RootElement.GetProperty("pieces").EnumerateObject()); // back to the default: nothing stored

        Do(game, ref state, "p1", "claim", new { t = "c2" });
        Assert.Equal("p1", state.RootElement.GetProperty("pieces").GetProperty("c2").GetProperty("state").GetProperty("claimedBy").GetString());
        Assert.False(state.RootElement.GetProperty("pieces").GetProperty("c2").GetProperty("state").TryGetProperty("rotation", out _));
    }

    [Fact]
    public void Piece_state_round_trips_through_stored_state()
    {
        var game = Compile(WithSections(Tiles));
        var state = Start(game, 1);
        Do(game, ref state, "p1", "rotate", new { t = "c2" });
        var reloaded = GameEngine.LoadFromState(state.RootElement);
        var more = GameEngine.Apply(reloaded, state.RootElement, "p1", Action("rotate", new { t = "c2" }));
        Assert.Equal(2, more.NewState!.RootElement.GetProperty("pieces").GetProperty("c2").GetProperty("state").GetProperty("rotation").GetInt32());
    }

    [Fact]
    public void Only_declared_state_can_be_assigned()
    {
        var d = WithSections(Tiles);
        d["actions"]![0]!["effect"] = "t.n = \"field\";";
        Assert.Contains("fixed property", Diagnose(d));
        d["actions"]![0]!["effect"] = "t.colour = 1;";
        Assert.Contains("cannot be assigned", Diagnose(d));
        d["actions"]![0]!["effect"] = "t.rotation = 1;";
        Assert.Null(Diagnose(d));
    }

    [Fact]
    public void State_names_may_not_repeat_a_fixed_property()
    {
        var d = WithSections(Tiles);
        d["components"]![0]!["vars"] = JsonNode.Parse("""[ { "id": "n", "initial": 1 } ]""");
        Assert.Contains("also a fixed property", Diagnose(d));
    }

    // ---- looks ----

    private const string Looks = """
        "assets": [ { "name": "token", "id": "asset-1" } ],
        "components": [ { "id": "things", "zone": "box", "product": { "n": [1, 2, 3] } } ],
        "view": { "card": {
          "label": "\"L\" + str(card.n)",
          "color": "card.n == 1 ? \"#ff0000\" : card.n == 2 ? \"teal\" : \"gray\"",
          "image": "card.n == 1 ? \"token\" : \"missing\"",
          "shape": "card.n == 1 ? \"disc\" : card.n == 2 ? \"tile\" : \"square\"",
          "outline": "card.n == 3 ? \"round\" : null",
          "aspect": "card.n == 1 ? 40 : null",
          "rotation": "card.n + 3" },
          "link": { "color": "link.kind == \"x\" ? \"red\" : \"gold\"", "label": "\"road \" + link.id" } }
        """;

    [Fact]
    public void Piece_looks_are_expressions_with_presets_for_outline_and_aspect()
    {
        var game = Compile(WithSections(Looks));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var (c1, c2, c3) = (Card(view, "box", 0), Card(view, "box", 1), Card(view, "box", 2));

        Assert.Equal("L1", c1.GetProperty("label").GetString());
        Assert.Equal("#ff0000", c1.GetProperty("color").GetString());
        Assert.Equal("asset-1", c1.GetProperty("image").GetProperty("id").GetString());
        Assert.Equal("round", c1.GetProperty("outline").GetString());
        Assert.Equal(40, c1.GetProperty("aspect").GetInt32()); // explicit aspect beats the disc preset
        Assert.Equal(0, c1.GetProperty("rotation").GetInt32()); // 4 quarter turns

        Assert.Equal("plain", c2.GetProperty("color").GetString()); // unknown colour name
        Assert.Equal(JsonValueKind.Null, c2.GetProperty("image").ValueKind); // unknown asset name
        Assert.Equal("rect", c2.GetProperty("outline").GetString());
        Assert.Equal(200, c2.GetProperty("aspect").GetInt32()); // tile preset
        Assert.Equal(1, c2.GetProperty("rotation").GetInt32());

        Assert.Equal("gray", c3.GetProperty("color").GetString());
        Assert.Equal("round", c3.GetProperty("outline").GetString()); // explicit outline beats the square preset
        Assert.Equal(100, c3.GetProperty("aspect").GetInt32());
        Assert.Equal(2, c3.GetProperty("rotation").GetInt32());
    }

    [Fact]
    public void Pieces_without_looks_are_plain_cards()
    {
        var game = Compile(MinimalDefinition());
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var card = Card(view, "box", 0);
        Assert.Equal("1", card.GetProperty("label").GetString());
        Assert.Equal("plain", card.GetProperty("color").GetString());
        Assert.Equal("rect", card.GetProperty("outline").GetString());
        Assert.Equal(70, card.GetProperty("aspect").GetInt32());
        Assert.Equal(0, card.GetProperty("rotation").GetInt32());
    }

    [Fact]
    public void Link_looks_colour_and_label_drawn_links()
    {
        const string board = """
            "boards": [ { "id": "b", "drawLinks": true, "spaces": [ { "id": "x" }, { "id": "y" } ],
                          "links": [ { "id": "r1", "from": "x", "to": "y", "kind": "x" }, { "id": "r2", "from": "x", "to": "y" } ] } ]
            """;
        var d = WithSections(Looks);
        foreach (var (k, v) in JsonNode.Parse("{" + board + "}")!.AsObject().ToList()) d[k] = v!.DeepClone();
        var game = Compile(d);
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var links = view.RootElement.GetProperty("boards")[0].GetProperty("links");
        Assert.Equal("red", links[0].GetProperty("color").GetString());
        Assert.Equal("gold", links[1].GetProperty("color").GetString());
        Assert.Equal("road r1", links[0].GetProperty("label").GetString());
        Assert.True(links[0].GetProperty("drawn").GetBoolean());
        Assert.Equal(JsonValueKind.Null, links[0].GetProperty("key").ValueKind);
    }

    [Fact]
    public void Look_expressions_may_not_use_random_or_unknown_names()
    {
        var d = WithSections(Looks);
        d["view"]!["card"]!["rotation"] = "random(0, 3)";
        Assert.Contains("random()", Diagnose(d));
        d["view"]!["card"]!["rotation"] = "link.id";
        Assert.Contains("'link' is a function", Diagnose(d)); // `link` is only bound inside view.link
    }

    // ---- style ----

    private const string Styled = """
        "assets": [ { "name": "felt", "id": "a-felt" }, { "name": "board-art", "id": "a-board" }, { "name": "back", "id": "a-back" } ],
        "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 2, "cols": 2 } }, { "id": "h", "generate": { "kind": "grid", "rows": 1, "cols": 2 } } ],
        "style": { "theme": { "background": "#0B3D2E", "surface": "#124c3a", "text": "#f5f0e1", "accent": "#e0b040",
                              "cardFace": "#fdfaf0", "cardText": "#1a1a1a", "cardBack": "#7a1f2b", "font": "serif" },
                   "backgroundImage": "felt", "cardBackImage": "back",
                   "boards": { "g": { "image": "board-art", "showGrid": false } } }
        """;

    [Fact]
    public void Style_is_projected_with_asset_names_resolved_to_ids()
    {
        var game = Compile(WithSections(Styled));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var style = view.RootElement.GetProperty("style");
        var theme = style.GetProperty("theme");
        Assert.Equal("#0b3d2e", theme.GetProperty("background").GetString());
        Assert.Equal("serif", theme.GetProperty("font").GetString());
        Assert.Equal("a-felt", style.GetProperty("backgroundImage").GetProperty("id").GetString());
        Assert.Equal("a-back", style.GetProperty("cardBackImage").GetProperty("id").GetString());
        Assert.Equal("a-board", style.GetProperty("boards").GetProperty("g").GetProperty("image").GetProperty("id").GetString());
        Assert.False(style.GetProperty("boards").GetProperty("g").GetProperty("showGrid").GetBoolean());
        Assert.Equal(JsonValueKind.Null, style.GetProperty("boards").GetProperty("h").GetProperty("image").ValueKind);
        Assert.True(style.GetProperty("boards").GetProperty("h").GetProperty("showGrid").GetBoolean());
    }

    [Fact]
    public void A_game_without_style_projects_an_empty_style()
    {
        var game = Compile(MinimalDefinition());
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var style = view.RootElement.GetProperty("style");
        Assert.Empty(style.GetProperty("theme").EnumerateObject());
        Assert.Equal(JsonValueKind.Null, style.GetProperty("backgroundImage").ValueKind);
    }

    [Fact]
    public void Style_and_assets_are_validated_with_paths()
    {
        string? Err(Action<JsonObject> edit)
        {
            var d = WithSections(Styled);
            edit(d);
            return Diagnose(d);
        }

        Assert.Null(Diagnose(WithSections(Styled)));
        Assert.Contains("style.theme.background: Colours are written #rgb or #rrggbb.", Err(d => d["style"]!["theme"]!["background"] = "red"));
        Assert.Contains("style.theme.accent", Err(d => d["style"]!["theme"]!["accent"] = "url(x)"));
        Assert.Contains("style.theme.font", Err(d => d["style"]!["theme"]!["font"] = "comic"));
        Assert.Contains("style.backgroundImage: There is no asset named 'nope'", Err(d => d["style"]!["backgroundImage"] = "nope"));
        Assert.Contains("style.boards.g.image", Err(d => d["style"]!["boards"]!["g"]!["image"] = "nope"));
        Assert.Contains("style.boards.zz: There is no board 'zz'", Err(d => d["style"]!["boards"]!["zz"] = new JsonObject()));
        Assert.Contains("assets[0].name", Err(d => d["assets"]![0]!["name"] = "Bad Name"));
        Assert.Contains("Duplicate asset name", Err(d => d["assets"]![1]!["name"] = "felt"));
        Assert.Contains("assets[0].name", Err(d => d["assets"]![0]!["name"] = new string('a', 41)));
        Assert.Contains("style.theme.text", Err(d => d["style"]!["theme"]!["text"] = "#12345"));
        Assert.Null(Err(d => d["style"]!["theme"]!["text"] = "#fff"));
    }

    [Fact]
    public void Low_contrast_pairs_get_a_warning_with_the_ratio()
    {
        var d = WithSections(Styled);
        Assert.Empty(Validate(d).Diagnostics.Where(x => x.Severity == "warning"));

        d["style"]!["theme"]!["text"] = "#777777";
        d["style"]!["theme"]!["background"] = "#888888";
        d["style"]!["theme"]!["cardText"] = "#ffffff";
        var warnings = Validate(d).Diagnostics.Where(x => x.Severity == "warning").ToList();
        Assert.Contains(warnings, w => w.Path == "style.theme.text" && w.Message.Contains("'background'") && w.Message.Contains("1.3:1"));
        Assert.Contains(warnings, w => w.Path == "style.theme.cardText" && w.Message.Contains("'cardFace'"));
        Assert.True(Validate(d).IsValid);
    }

    [Fact]
    public void Contrast_is_only_checked_when_both_colours_are_set()
    {
        var d = WithSections("""
            "style": { "theme": { "text": "#ffffff" } }
            """);
        Assert.Empty(Validate(d).Diagnostics.Where(x => x.Severity == "warning"));
    }

    [Fact]
    public void Style_survives_normalization()
    {
        var first = Validate(WithSections(Styled));
        var again = GameEngine.Validate(first.Normalized!.RootElement);
        Assert.True(again.IsValid);
        Assert.Equal(first.Game!.ContentHash, again.Game!.ContentHash);
    }
}
