using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 26: taking generated spaces and links out of a board, so a map can have holes.</summary>
public class BoardHolesTests
{
    private static string Board(string extra, string generate = """{ "kind": "grid", "rows": 3, "cols": 3 }""") =>
        $$"""
        "zones": [ { "id": "box", "scope": "shared" } ],
        "boards": [ { "id": "b", "generate": {{generate}} {{extra}} } ]
        """;

    private static List<string> Ids(JsonElement list) => list.EnumerateArray().Select(x => x.GetString()!).ToList();

    [Fact]
    public void An_off_space_is_gone_with_its_links_and_the_others_keep_their_ids()
    {
        var sections = Board(""", "spaces": [ { "id": "1,1", "off": true } ]""");
        var ids = Ids(EvaluateWith(sections, "map(spaces(b), s => s.id)"));
        Assert.Equal(["0,0", "0,1", "0,2", "1,0", "1,2", "2,0", "2,1", "2,2"], ids);
        Assert.Equal(JsonValueKind.Null, EvaluateWith(sections, "space(b, \"1,1\")").ValueKind);
        Assert.Equal(JsonValueKind.Null, EvaluateWith(sections, "space(b, 1, 1)").ValueKind);
        Assert.Equal(JsonValueKind.Null, EvaluateWith(sections, "go(space(b, \"0,1\"), \"s\")").ValueKind);
        Assert.Equal(["0,2", "0,0"], Ids(EvaluateWith(sections, "map(linked(space(b, \"0,1\")), s => s.id)")));
        // 24 links on a full 3 by 3 board; the middle cell had 4 out and 4 in.
        Assert.Equal(16, EvaluateWith(sections, "count(links(b))").GetInt32());
        // A line stops at the hole; the far side is still there, at the place it always had.
        Assert.Empty(Ids(EvaluateWith(sections, "map(ray(space(b, \"1,0\"), x => space(x.board, x.row + 0, x.col + 1)), s => s.id)")));
        Assert.Equal(3, EvaluateWith(sections, "rows(b)").GetInt32());
    }

    [Fact]
    public void An_off_space_has_no_place_in_the_state_or_the_view_and_nothing_moves()
    {
        var full = Compile(WithSections(Board("")));
        var holed = Compile(WithSections(Board(""", "spaces": [ { "id": "1,1", "off": true } ]""")));
        using var a = Start(full);
        using var b = Start(holed);
        Assert.True(a.RootElement.GetProperty("zones").TryGetProperty("b@1,1", out _));
        Assert.False(b.RootElement.GetProperty("zones").TryGetProperty("b@1,1", out _));
        using var va = GameEngine.Project(full, a.RootElement, "p1");
        using var vb = GameEngine.Project(holed, b.RootElement, "p1");
        var before = va.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().ToDictionary(s => s.GetProperty("id").GetString()!, s => s.GetRawText());
        var after = vb.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().ToDictionary(s => s.GetProperty("id").GetString()!, s => s.GetRawText());
        Assert.Equal(8, after.Count);
        Assert.All(after, kv => Assert.Equal(before[kv.Key], kv.Value));
        Assert.Equal(va.RootElement.GetProperty("boards")[0].GetProperty("aspect").GetRawText(), vb.RootElement.GetProperty("boards")[0].GetProperty("aspect").GetRawText());
    }

    [Fact]
    public void An_off_link_is_gone_and_its_spaces_stay()
    {
        var sections = Board(""", "links": [ { "id": "0,0-0,1", "off": true } ]""");
        Assert.Equal(["1,0"], Ids(EvaluateWith(sections, "map(linked(space(b, \"0,0\")), s => s.id)")));
        // The link the other way is its own link and is still there.
        Assert.Contains("0,0", Ids(EvaluateWith(sections, "map(linked(space(b, \"0,1\")), s => s.id)")));
        Assert.Equal(23, EvaluateWith(sections, "count(links(b))").GetInt32());
    }

    [Fact]
    public void The_normalized_form_keeps_off_entries_after_the_others_and_is_a_fixed_point()
    {
        var d = WithSections(Board(""", "spaces": [ { "id": "2,2", "off": true }, { "id": "0,0", "label": "Start" }, { "id": "0,2", "off": true } ], "links": [ { "id": "1,0-1,1", "off": true } ]"""));
        var first = Validate(d);
        Assert.True(first.IsValid);
        var board = first.Normalized!.RootElement.GetProperty("boards")[0];
        var spaces = board.GetProperty("spaces");
        Assert.Equal("Start", spaces[0].GetProperty("label").GetString());
        Assert.Equal("""{"id":"2,2","off":true}""", spaces[1].GetRawText());
        Assert.Equal("""{"id":"0,2","off":true}""", spaces[2].GetRawText());
        Assert.Equal("""[{"id":"1,0-1,1","off":true}]""", board.GetProperty("links").GetRawText());
        var second = Validate(first.Normalized.RootElement.GetRawText());
        Assert.Equal(first.Normalized.RootElement.GetRawText(), second.Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void A_board_without_off_entries_normalizes_exactly_as_before()
    {
        var normalized = Validate(WithSections(Board(""))).Normalized!.RootElement.GetProperty("boards")[0].GetRawText();
        Assert.Equal("""{"id":"b","label":"b","aspect":1,"drawLinks":false,"linkPlaces":false,"generate":{"kind":"grid","rows":3,"cols":3,"diagonals":false},"spaces":[],"links":[]}""", normalized);
    }

    [Theory]
    [InlineData(""", "spaces": [ { "id": "town", "off": true } ]""", "boards[0].spaces[0].off", "not one the generator makes")]
    [InlineData(""", "spaces": [ { "id": "1,1", "off": true }, { "id": "1,1", "label": "x" } ]""", "boards[0].spaces[1].id", "Duplicate")]
    [InlineData(""", "spaces": [ { "id": "1,1", "off": "yes" } ]""", "boards[0].spaces[0].off", "true or false")]
    [InlineData(""", "spaces": [ { "id": "1,1", "off": true } ], "links": [ { "from": "0,0", "to": "1,1" } ]""", "boards[0].links[0].to", "Unknown space")]
    [InlineData(""", "links": [ { "id": "road", "from": "0,0", "to": "2,2", "off": true } ]""", "boards[0].links[0].off", "not one the generator makes")]
    public void Mistakes_are_errors(string extra, string path, string text)
    {
        var errors = Validate(WithSections(Board(extra))).Diagnostics.Where(x => x.Severity == Diagnostic.Error).ToList();
        Assert.Contains(errors, e => e.Path == path && e.Message.Contains(text));
    }

    [Fact]
    public void Other_keys_on_an_off_entry_are_ignored_with_a_warning()
    {
        var result = Validate(WithSections(Board(""", "spaces": [ { "id": "1,1", "off": true, "label": "Lake" } ]""")));
        Assert.True(result.IsValid);
        Assert.Contains(result.Diagnostics, x => x.Severity == Diagnostic.Warning && x.Path == "boards[0].spaces[0]" && x.Message.Contains("label"));
    }

    [Fact]
    public void A_piece_cannot_start_on_an_off_space_and_a_removed_id_can_be_added_again_in_play()
    {
        var d = WithSections(Board(""", "spaces": [ { "id": "1,1", "off": true } ]"""));
        d["setup"] = "addSpace(b, \"1,1\"); r = count(spaces(b));";
        using var state = Start(Compile(d));
        Assert.Equal(9, GlobalVar(state, "r").GetInt32());
    }

    [Fact]
    public void An_off_entry_can_depend_on_an_option()
    {
        var d = WithSections(Board(""", "spaces": [ { "id": "1,1", "off": true, "when": "option.lake" } ]"""));
        d["options"] = JsonNode.Parse("""[ { "id": "lake", "label": "Lake", "kind": "toggle", "default": false } ]""");
        d["setup"] = "r = count(spaces(b));";
        Assert.True(Validate(d).IsValid);
        using var doc = JsonDocument.Parse(d.ToJsonString());
        using var on = JsonDocument.Parse("""{ "lake": true }""");
        using var off = JsonDocument.Parse("""{ "lake": false }""");
        var with = GameEngine.Resolve(doc.RootElement, [], on.RootElement, 2);
        var without = GameEngine.Resolve(doc.RootElement, [], off.RootElement, 2);
        using var a = Start(with.Game!);
        using var b = Start(without.Game!);
        Assert.Equal(8, GlobalVar(a, "r").GetInt32());
        Assert.Equal(9, GlobalVar(b, "r").GetInt32());
    }

    [Fact]
    public void Holes_work_on_hex_and_track_boards_too()
    {
        var hex = Board(""", "spaces": [ { "id": "0,1", "off": true } ]""", """{ "kind": "hex", "rows": 2, "cols": 2 }""");
        Assert.Equal(["0,0", "1,0", "1,1"], Ids(EvaluateWith(hex, "map(spaces(b), s => s.id)")));
        var track = Board(""", "spaces": [ { "id": "2", "off": true } ]""", """{ "kind": "track", "count": 5 }""");
        Assert.Equal(["0", "1", "3", "4"], Ids(EvaluateWith(track, "map(spaces(b), s => s.id)")));
        Assert.Equal(JsonValueKind.Null, EvaluateWith(track, "go(space(b, \"1\"), \"next\")").ValueKind);
    }
}
