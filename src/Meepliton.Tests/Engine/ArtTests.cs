using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Art-led games: sheets, full-art faces, icons and pictures for boards and zones (format reference, section 19).</summary>
public class ArtTests
{
    private const string Art = """
        "assets": [
          { "name": "deck", "id": "a-deck", "sheet": { "cols": 4, "rows": 2, "gap": 2, "margin": 8, "names": ["ace", "king"] } },
          { "name": "icons", "id": "a-icons", "sheet": { "cols": 3, "rows": 1, "names": ["coin", "wood", "ore"] } },
          { "name": "map", "id": "a-map" }, { "name": "mat", "id": "a-mat" }, { "name": "back", "id": "a-back" } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" },
                   { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "pile", "scope": "shared", "visibility": "hidden" } ],
        "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 1, "cols": 2 },
                      "spaces": [ { "id": "0,0", "image": "deck#king" } ] } ],
        "components": [
          { "id": "cards", "zone": "box", "count": 2, "items": [ { "id": "ace" }, { "id": "king" }, { "id": "joker", "count": 1 } ] },
          { "id": "grid", "zone": "pile", "product": { "a": [1, 2], "b": ["x", "y"] } },
          { "id": "mine", "zone": "hand", "perPlayer": true, "count": 2 } ],
        "vars": [ { "id": "gold", "scope": "player", "initial": 0, "show": true, "icon": "icons#coin" },
                  { "id": "round", "scope": "global", "initial": 1, "show": true } ],
        "style": {
          "backgroundImage": "map", "cardBackImage": "back",
          "icons": { "coin": "icons#coin", "wood": "icons#1" },
          "boards": { "g": { "image": "map", "fit": "cover", "showSpaces": "hover", "showLinks": false, "showLabels": false } },
          "zones": { "hand": { "image": "mat", "fit": "cover" } } },
        "view": { "card": {
          "image": "\"deck#\" + card.index", "face": "card.index == 0 ? \"art\" : \"framed\"", "size": "\"l\"",
          "back": "\"back\"" } }
        """;

    private static JsonElement Project(JsonObject def, string viewer = "p1")
    {
        var game = Compile(def);
        using var state = Start(game);
        return GameEngine.Project(game, state.RootElement, viewer).RootElement.Clone();
    }

    private static JsonElement Zone(JsonElement view, string id, int which = 0) =>
        view.GetProperty("zones").EnumerateArray().Where(z => z.GetProperty("id").GetString() == id).ElementAt(which);

    private static string? Error(Action<JsonObject> edit)
    {
        var d = WithSections(Art);
        edit(d);
        return Diagnose(d);
    }

    [Fact]
    public void The_example_definition_is_valid()
    {
        Assert.Null(Diagnose(WithSections(Art)));
    }

    [Fact]
    public void A_card_image_is_an_object_with_the_sheet_cell_and_index_picks_the_cell()
    {
        var cards = Zone(Project(WithSections(Art)), "box").GetProperty("cards");
        var first = cards[0].GetProperty("image");
        Assert.Equal("a-deck", first.GetProperty("id").GetString());
        var cell = first.GetProperty("cell");
        Assert.Equal((0, 0, 4, 2, 2, 8), (cell.GetProperty("col").GetInt32(), cell.GetProperty("row").GetInt32(), cell.GetProperty("cols").GetInt32(),
            cell.GetProperty("rows").GetInt32(), cell.GetProperty("gap").GetInt32(), cell.GetProperty("margin").GetInt32()));
        // ace x2, king x2, joker x1: index runs on across items.
        var cols = cards.EnumerateArray().Select(c => (c.GetProperty("image").GetProperty("cell").GetProperty("col").GetInt32(),
            c.GetProperty("image").GetProperty("cell").GetProperty("row").GetInt32())).ToArray();
        Assert.Equal([(0, 0), (1, 0), (2, 0), (3, 0), (0, 1)], cols);
    }

    [Fact]
    public void Index_runs_over_the_product_and_restarts_for_each_players_set()
    {
        var def = WithSections(Art);
        def["view"]!["card"]!["label"] = "str(card.index)";
        var view = Project(def);
        var pile = Zone(view, "pile");   // hidden for p1: use p1's own hand and a shared check through a rule instead
        Assert.Equal(JsonValueKind.Null, pile.GetProperty("cards").ValueKind);
        var mine = Zone(view, "hand", 0).GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("label").GetString()).ToArray();
        Assert.Equal(["0", "1"], mine);
        var def2 = WithSections(Art);
        def2["zones"]![2]!["visibility"] = "public";
        def2["view"]!["card"]!["label"] = "str(card.index)";
        var grid = Zone(Project(def2), "pile").GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("label").GetString()).ToArray();
        Assert.Equal(["0", "1", "2", "3"], grid);
    }

    [Fact]
    public void A_property_the_designer_declares_wins_over_the_built_in_index()
    {
        var def = WithSections(Art);
        def["components"]![0]!["props"] = JsonNode.Parse("""{ "index": 99 }""");
        def["view"]!["card"]!["label"] = "str(card.index)";
        Assert.Equal("99", Zone(Project(def), "box").GetProperty("cards")[0].GetProperty("label").GetString());
    }

    [Fact]
    public void Cells_can_be_named_and_a_missing_cell_shows_no_image()
    {
        var def = WithSections(Art);
        def["view"]!["card"]!["image"] = "card.index == 0 ? \"deck#king\" : card.index == 1 ? \"deck#99\" : card.index == 2 ? \"deck#nope\" : \"back#1\"";
        var cards = Zone(Project(def), "box").GetProperty("cards");
        Assert.Equal(1, cards[0].GetProperty("image").GetProperty("cell").GetProperty("col").GetInt32());
        Assert.Equal(JsonValueKind.Null, cards[1].GetProperty("image").ValueKind);   // out of range
        Assert.Equal(JsonValueKind.Null, cards[2].GetProperty("image").ValueKind);   // unknown cell name
        Assert.Equal(JsonValueKind.Null, cards[3].GetProperty("image").ValueKind);   // 'back' is not a sheet
    }

    [Fact]
    public void A_plain_image_has_an_id_and_no_cell()
    {
        var def = WithSections(Art);
        def["view"]!["card"]!["image"] = "\"back\"";
        var image = Zone(Project(def), "box").GetProperty("cards")[0].GetProperty("image");
        Assert.Equal("a-back", image.GetProperty("id").GetString());
        Assert.False(image.TryGetProperty("cell", out _));
    }

    [Fact]
    public void Face_size_and_back_are_projected_only_when_they_differ_from_the_default()
    {
        var cards = Zone(Project(WithSections(Art)), "box").GetProperty("cards");
        Assert.Equal("art", cards[0].GetProperty("face").GetString());
        Assert.Equal("framed", cards[2].GetProperty("face").GetString());
        Assert.Equal("l", cards[0].GetProperty("size").GetString());
        Assert.Equal("a-back", cards[0].GetProperty("back").GetProperty("id").GetString());

        var plain = WithSections(Art);
        plain["view"]!["card"] = JsonNode.Parse("""{ "label": "\"x\"", "face": "card.index > 50 ? \"art\" : \"bogus\"" }""");
        var card = Zone(Project(plain), "box").GetProperty("cards")[0];
        Assert.False(card.TryGetProperty("face", out _));   // an unusable answer is the default
        Assert.False(card.TryGetProperty("size", out _));
        Assert.False(card.TryGetProperty("back", out _));
    }

    [Fact]
    public void A_zone_whose_pieces_are_hidden_still_tells_the_viewer_what_their_backs_look_like()
    {
        var view = Project(WithSections(Art));
        var pile = Zone(view, "pile");
        Assert.Equal(JsonValueKind.Null, pile.GetProperty("cards").ValueKind);
        Assert.Equal(4, pile.GetProperty("count").GetInt32());
        Assert.Equal("a-back", pile.GetProperty("back").GetProperty("id").GetString());
        var theirs = Zone(view, "hand", 1);   // p2's hand, hidden from p1
        Assert.Equal(JsonValueKind.Null, theirs.GetProperty("cards").ValueKind);
        Assert.Equal("a-back", theirs.GetProperty("back").GetProperty("id").GetString());
    }

    [Fact]
    public void A_variable_icon_and_the_style_icons_are_projected()
    {
        var view = Project(WithSections(Art));
        var gold = view.GetProperty("players")[0].GetProperty("vars").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "gold");
        Assert.Equal(0, gold.GetProperty("icon").GetProperty("cell").GetProperty("col").GetInt32());
        var round = view.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "round");
        Assert.False(round.TryGetProperty("icon", out _));
        var icons = view.GetProperty("style").GetProperty("icons");
        Assert.Equal("a-icons", icons.GetProperty("coin").GetProperty("id").GetString());
        Assert.Equal(1, icons.GetProperty("wood").GetProperty("cell").GetProperty("col").GetInt32());
    }

    [Fact]
    public void Board_and_zone_pictures_carry_their_options()
    {
        var style = Project(WithSections(Art)).GetProperty("style");
        var board = style.GetProperty("boards").GetProperty("g");
        Assert.Equal("a-map", board.GetProperty("image").GetProperty("id").GetString());
        Assert.Equal("cover", board.GetProperty("fit").GetString());
        Assert.Equal("hover", board.GetProperty("showSpaces").GetString());
        Assert.False(board.GetProperty("showLinks").GetBoolean());
        Assert.False(board.GetProperty("showLabels").GetBoolean());
        var mat = style.GetProperty("zones").GetProperty("hand");
        Assert.Equal("a-mat", mat.GetProperty("image").GetProperty("id").GetString());
        Assert.Equal("cover", mat.GetProperty("fit").GetString());
        Assert.Equal("a-map", style.GetProperty("backgroundImage").GetProperty("id").GetString());
    }

    [Fact]
    public void Boards_without_options_get_the_defaults_and_a_space_image_can_be_a_cell()
    {
        var def = WithSections(Art);
        def["style"]!["boards"] = new JsonObject();
        var view = Project(def);
        var board = view.GetProperty("style").GetProperty("boards").GetProperty("g");
        foreach (var field in new[] { "fit", "showSpaces", "showLinks", "showLabels" }) Assert.False(board.TryGetProperty(field, out _), field);
        var space = view.GetProperty("boards")[0].GetProperty("spaces")[0].GetProperty("image");
        Assert.Equal(1, space.GetProperty("cell").GetProperty("col").GetInt32());
    }

    [Fact]
    public void Art_is_validated_with_paths()
    {
        Assert.Contains("assets[0].sheet.cols", Error(d => d["assets"]![0]!["sheet"]!["cols"] = 41));
        Assert.Contains("at most 400 cells", Error(d => { d["assets"]![0]!["sheet"]!["cols"] = 40; d["assets"]![0]!["sheet"]!["rows"] = 11; }));
        Assert.Contains("assets[0].sheet.rows", Error(d => d["assets"]![0]!["sheet"]!["rows"] = 0));
        Assert.Contains("assets[0].sheet.gap", Error(d => d["assets"]![0]!["sheet"]!["gap"] = -1));
        Assert.Contains("assets[0].sheet.names[0]", Error(d => d["assets"]![0]!["sheet"]!["names"]![0] = "Bad Name"));
        Assert.Contains("assets[0].sheet.names[0]", Error(d => d["assets"]![0]!["sheet"]!["names"]![0] = "7"));
        Assert.Contains("Duplicate cell name", Error(d => d["assets"]![0]!["sheet"]!["names"]![1] = "ace"));
        Assert.Contains("only 8 cells", Error(d => d["assets"]![0]!["sheet"]!["names"] = JsonNode.Parse("""["a","b","c","d","e","f","g","h","i"]""")));
        Assert.Contains("style.cardBackImage: The sheet 'deck' has no cell '8'", Error(d => d["style"]!["cardBackImage"] = "deck#8"));
        Assert.Contains("style.cardBackImage: 'back' is not a sheet", Error(d => d["style"]!["cardBackImage"] = "back#1"));
        Assert.Null(Error(d => d["style"]!["cardBackImage"] = "deck#7"));
        Assert.Contains("style.icons.coin: The sheet 'icons' has no cell 'gold'", Error(d => d["style"]!["icons"]!["coin"] = "icons#gold"));
        Assert.Contains("style.icons.Bad", Error(d => d["style"]!["icons"]!["Bad"] = "icons#coin"));
        Assert.Contains("style.zones.nowhere: There is no zone", Error(d => d["style"]!["zones"]!["nowhere"] = new JsonObject()));
        Assert.Contains("style.zones.hand.image", Error(d => d["style"]!["zones"]!["hand"]!["image"] = "nope"));
        Assert.Contains("style.boards.g.fit", Error(d => d["style"]!["boards"]!["g"]!["fit"] = "stretch"));
        Assert.Contains("style.boards.g.showSpaces", Error(d => d["style"]!["boards"]!["g"]!["showSpaces"] = "sometimes"));
        Assert.Contains("vars[0].icon: There is no asset named 'gone'", Error(d => d["vars"]![0]!["icon"] = "gone"));
        Assert.Contains("boards[0].spaces[0].image", Error(d => d["boards"]![0]!["spaces"]![0]!["image"] = "deck#40"));
        Assert.Contains("view.card.face: 'face' must be plain, framed or art", Error(d => d["view"]!["card"]!["face"] = "\"big\""));
        Assert.Contains("view.card.size", Error(d => d["view"]!["card"]!["size"] = "\"huge\""));
    }

    [Fact]
    public void The_normalized_definition_keeps_all_of_it_and_loads_again_unchanged()
    {
        var first = Validate(WithSections(Art)).Normalized!.RootElement.GetRawText();
        var second = Validate(first).Normalized!.RootElement.GetRawText();
        Assert.Equal(first, second);
        Assert.Contains("\"sheet\":{\"cols\":4,\"rows\":2,\"gap\":2,\"margin\":8,\"names\":[\"ace\",\"king\"]}", first);
        Assert.Contains("\"icons\":{\"coin\":\"icons#coin\"", first);
        Assert.Contains("\"zones\":{\"hand\":{\"image\":\"mat\",\"fit\":\"cover\"}}", first);
        Assert.Contains("\"icon\":\"icons#coin\"", first);
        Assert.Contains("\"showSpaces\":\"hover\"", first);
        Assert.Contains("\"face\"", first);
    }

    [Fact]
    public void A_game_without_art_writes_none_of_the_new_fields()
    {
        var text = Validate(MinimalDefinition()).Normalized!.RootElement.GetRawText();
        foreach (var word in new[] { "sheet", "icons", "\"icon\"", "showSpaces", "fit", "\"face\"" }) Assert.DoesNotContain(word, text);
    }

    [Fact]
    public void An_expansion_brings_its_own_sheet_and_art()
    {
        const string baseGame = """
            { "schemaVersion": 1, "meta": { "name": "Base", "minPlayers": 1, "maxPlayers": 2 },
              "assets": [ { "name": "deck", "id": "a-deck", "sheet": { "cols": 2, "rows": 1 } } ],
              "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
              "components": [ { "id": "cards", "zone": "box", "count": 2 } ],
              "phases": [ { "id": "play", "actions": [ "pass" ] } ],
              "actions": [ { "id": "pass", "label": "Pass", "effect": "current = next(me);" } ],
              "view": { "card": { "image": "\"deck#\" + card.index" } } }
            """;
        const string expansion = """
            { "extends": "base",
              "assets": [ { "name": "extra", "id": "a-extra", "sheet": { "cols": 3, "rows": 1 } } ],
              "components": [ { "id": "more", "zone": "box", "count": 3 } ],
              "style": { "icons": { "star": "extra#2" } },
              "view": { "card": { "image": "card.kind == null ? \"extra#\" + card.index : \"deck#\" + card.index" } } }
            """;
        using var b = JsonDocument.Parse(baseGame);
        using var e = JsonDocument.Parse(expansion);
        using var none = JsonDocument.Parse("{}");
        var r = GameEngine.Resolve(b.RootElement, [e.RootElement], none.RootElement, 2, "base");
        Assert.True(r.IsValid, string.Join("; ", r.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
        using var state = GameEngine.CreateInitialState(r.Game!, Players(2), 1);
        using var view = GameEngine.Project(r.Game!, state.RootElement, "p1");
        Assert.Equal("a-extra", view.RootElement.GetProperty("style").GetProperty("icons").GetProperty("star").GetProperty("id").GetString());
        var cards = Zone(view.RootElement, "box").GetProperty("cards");
        Assert.Equal(5, cards.GetArrayLength());
        Assert.Equal("a-extra", cards[0].GetProperty("image").GetProperty("id").GetString());
    }

    [Fact]
    public void A_board_with_a_picture_takes_its_shape_and_a_padded_sheet_carries_its_pixel_size()
    {
        var def = WithSections(Art);
        def["assets"]![2]!["width"] = 1680;   // map
        def["assets"]![2]!["height"] = 1200;
        def["assets"]![0]!["width"] = 900;    // deck, which has a gap and margin
        def["assets"]![0]!["height"] = 500;
        var view = Project(def);
        Assert.Equal(1.4, view.GetProperty("boards")[0].GetProperty("aspect").GetDouble(), 3);
        var cell = Zone(view, "box").GetProperty("cards")[0].GetProperty("image").GetProperty("cell");
        Assert.Equal((900, 500), (cell.GetProperty("width").GetInt32(), cell.GetProperty("height").GetInt32()));
        // no gap or margin: no pixel size is sent
        var plainCell = view.GetProperty("style").GetProperty("icons").GetProperty("coin").GetProperty("cell");
        Assert.False(plainCell.TryGetProperty("width", out _));
        // unknown size: the board keeps its own aspect
        Assert.NotEqual(1.4, Project(WithSections(Art)).GetProperty("boards")[0].GetProperty("aspect").GetDouble());
        Assert.Contains("give both or neither", Error(d => d["assets"]![2]!["width"] = 10));
        var again = Validate(Validate(def).Normalized!.RootElement.GetRawText()).Normalized!.RootElement.GetRawText();
        Assert.Contains("\"width\":1680,\"height\":1200", again);
    }

    [Fact]
    public void A_zones_back_is_sent_only_when_all_its_pieces_agree()
    {
        var def = WithSections(Art);
        def["view"]!["card"]!["back"] = "card.index == 0 ? \"back\" : \"deck#1\"";
        def["zones"]![2]!["visibility"] = "hidden";
        var pile = Zone(Project(def), "pile");   // four pieces with indexes 0..3: they disagree
        Assert.False(pile.TryGetProperty("back", out _));
    }
}
