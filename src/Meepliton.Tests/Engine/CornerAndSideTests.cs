using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 27: corners and sides on generated hex and square boards.</summary>
public class CornerAndSideTests
{
    private static string Board(string kind, int rows, int cols, string extra = "", bool sides = true) =>
        $$"""
        "zones": [ { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "huts", "zone": "box", "count": 4 } ],
        "boards": [ { "id": "b", "generate": { "kind": "{{kind}}", "rows": {{rows}}, "cols": {{cols}}, "corners": true, "sides": {{(sides ? "true" : "false")}} } {{extra}} } ]
        """;

    private static List<string> Ids(JsonElement list) => list.EnumerateArray().Select(x => x.GetString()!).ToList();

    private static JsonElement View(string sections, out CompiledGame game)
    {
        game = Compile(WithSections(sections));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        return view.RootElement.GetProperty("boards")[0].Clone();
    }

    [Fact]
    public void A_square_board_gets_its_lattice_points_and_the_lines_between_them()
    {
        var s = Board("grid", 2, 3);
        Assert.Equal(6, EvaluateWith(s, "count(filter(spaces(b), s => s.row != null and s.col != null))").GetInt32());
        Assert.Equal(12, EvaluateWith(s, "count(filter(spaces(b), s => s.corner == true))").GetInt32());        // 3 x 4 lattice points
        Assert.Equal(17, EvaluateWith(s, "count(links(b, \"side\"))").GetInt32()); // 3 x 3 across + 2 x 4 down
        Assert.Equal(18, EvaluateWith(s, "count(spaces(b))").GetInt32());
        // A cell's corners, clockwise from the top left; a corner's cells in board order.
        Assert.Equal(["v0,1", "v0,2", "v1,2", "v1,1"], Ids(EvaluateWith(s, "map(linked(space(b, 0, 1), \"corner\"), c => c.id)")));
        Assert.Equal(["0,0", "0,1", "1,0", "1,1"], Ids(EvaluateWith(s, "map(linked(space(b, \"v1,1\"), \"corner\"), c => c.id)")));
        Assert.Equal(["0,2"], Ids(EvaluateWith(s, "map(linked(space(b, \"v0,3\"), \"corner\"), c => c.id)")));
        // Corner to corner along the sides.
        Assert.Equal(["v0,1", "v1,0", "v1,2", "v2,1"], Ids(EvaluateWith(s, "map(linked(space(b, \"v1,1\"), \"side\"), c => c.id)")));
        // A side: its two corners, and the one or two cells it runs along.
        Assert.Equal(["v1,1", "v1,2"], Ids(EvaluateWith(s, "map(ends(link(b, \"v1,1-v1,2\")), c => c.id)")));
        Assert.Equal(["0,1", "1,1"], Ids(EvaluateWith(s, "map(beside(link(b, \"v1,1-v1,2\"), \"corner\"), c => c.id)")));
        Assert.Equal(["0,0"], Ids(EvaluateWith(s, "map(beside(link(b, \"v0,0-v0,1\"), \"corner\"), c => c.id)")));
        // A cell's sides, and the side two cells share (a wall between them).
        Assert.Equal(["v0,1-v0,2", "v0,1-v1,1", "v0,2-v1,2", "v1,1-v1,2"],
            Ids(EvaluateWith(s, "map(linksWithin(linked(space(b, 0, 1), \"corner\"), \"side\"), l => l.id)")));
        Assert.Equal(["v0,1-v1,1"],
            Ids(EvaluateWith(s, "map(linksWithin(intersect(linked(space(b, 0, 0), \"corner\"), linked(space(b, 0, 1), \"corner\")), \"side\"), l => l.id)")));
        Assert.Equal(["v0,1-v1,1", "v1,0-v1,1", "v1,1-v1,2", "v1,1-v2,1"], Ids(EvaluateWith(s, "map(linksAt(space(b, \"v1,1\"), \"side\"), l => l.id)")));
        // Corners are marked, cells are not; the row and column shorthands still see only cells.
        Assert.True(EvaluateWith(s, "space(b, \"v0,0\").corner").GetBoolean());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(s, "space(b, 0, 0).corner").ValueKind);
        Assert.Equal(2, EvaluateWith(s, "rows(b)").GetInt32());
        Assert.Equal(["0,1"], Ids(EvaluateWith(s, "map(linked(space(b, 0, 0), \"e\"), c => c.id)")));
    }

    [Theory]
    [InlineData("hex", 5, 5, 6)]
    [InlineData("hex", 1, 1, 6)]
    [InlineData("hex", 4, 3, 6)]
    [InlineData("grid", 4, 5, 4)]
    public void Every_cell_has_its_corners_where_its_outline_puts_them(string kind, int rows, int cols, int perCell)
    {
        var board = View(Board(kind, rows, cols), out var game);
        var spaces = board.GetProperty("spaces").EnumerateArray().ToList();
        var cells = spaces.Where(s => s.GetProperty("outline").GetString() != "point").ToList();
        var points = spaces.Where(s => s.GetProperty("outline").GetString() == "point").ToDictionary(s => s.GetProperty("id").GetString()!);
        var sides = board.GetProperty("links").EnumerateArray().Where(l => l.GetProperty("kind").GetString() == "side").ToList();
        Assert.Equal(rows * cols, cells.Count);
        // One connected patch of cells: corners - sides + cells = 1.
        Assert.Equal(1, points.Count - sides.Count + cells.Count);
        // No two corners share an id or a position.
        Assert.Equal(points.Count, points.Values.Select(p => (p.GetProperty("x").GetDouble(), p.GetProperty("y").GetDouble())).Distinct().Count());

        using var state = Start(game);
        foreach (var cell in cells)
        {
            double x = cell.GetProperty("x").GetDouble(), y = cell.GetProperty("y").GetDouble(), w = cell.GetProperty("w").GetDouble(), h = cell.GetProperty("h").GetDouble();
            // Worked out here from the cell's own outline, independently of the generator.
            (double X, double Y)[] expected = kind == "hex"
                ? [(x, y - h / 2), (x + w / 2, y - h / 4), (x + w / 2, y + h / 4), (x, y + h / 2), (x - w / 2, y + h / 4), (x - w / 2, y - h / 4)]
                : [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)];
            var id = cell.GetProperty("id").GetString()!;
            var own = Ids(EvaluateWith(Board(kind, rows, cols), $"map(linked(space(b, \"{id}\"), \"corner\"), c => c.id)"));
            Assert.Equal(perCell, own.Count);
            for (var i = 0; i < perCell; i++)
            {
                var p = points[own[i]];
                Assert.InRange(p.GetProperty("x").GetDouble(), expected[i].X - 0.02, expected[i].X + 0.02);
                Assert.InRange(p.GetProperty("y").GetDouble(), expected[i].Y - 0.02, expected[i].Y + 0.02);
            }
        }
        // Every side joins two corners that exist, is a place, and is drawn; cell-to-cell and cell-to-corner links are not in the view.
        Assert.All(sides, l =>
        {
            Assert.True(points.ContainsKey(l.GetProperty("from").GetString()!) && points.ContainsKey(l.GetProperty("to").GetString()!));
            Assert.True(l.GetProperty("drawn").GetBoolean());
            Assert.Equal("b@~" + l.GetProperty("id").GetString(), l.GetProperty("key").GetString());
        });
        Assert.Equal(sides.Count, board.GetProperty("links").GetArrayLength());
    }

    [Fact]
    public void A_five_by_five_hex_board_with_corners_and_sides_fits_the_limits()
    {
        var s = Board("hex", 5, 5);
        var result = Validate(WithSections(s));
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => d.Message)));
        var corners = EvaluateWith(s, "count(filter(spaces(b), s => s.corner == true))").GetInt32();
        var sides = EvaluateWith(s, "count(links(b, \"side\"))").GetInt32();
        var links = EvaluateWith(s, "count(links(b))").GetInt32();
        Assert.Equal(70, corners);
        Assert.Equal(94, sides);
        Assert.InRange(25 + corners, 1, EngineLimits.Default.MaxSpacesPerBoard);
        Assert.InRange(links, 1, EngineLimits.Default.MaxLinksPerBoard);
        // 25 cells x 6 corner links, 94 sides, and the cell-to-cell links there always were.
        Assert.Equal(150 + 94 + EvaluateWith("""
            "zones": [ { "id": "box", "scope": "shared" } ],
            "boards": [ { "id": "b", "generate": { "kind": "hex", "rows": 5, "cols": 5 } } ]
            """, "count(links(b))").GetInt32(), links);
    }

    [Fact]
    public void A_board_too_big_for_its_corners_says_so()
    {
        // 15 x 15 cells fit (225), but with 256 corners the board has 481 spaces.
        var errors = Validate(WithSections(Board("grid", 15, 15))).Diagnostics.Where(d => d.Severity == Diagnostic.Error).ToList();
        Assert.Contains(errors, d => d.Message.Contains("at most 400 spaces") && d.Message.Contains("481"));
        Assert.True(Validate(WithSections(Board("grid", 13, 13))).IsValid);
    }

    [Fact]
    public void Ids_and_positions_do_not_shift_when_cells_are_removed()
    {
        var full = View(Board("hex", 4, 4), out _);
        var holed = View(Board("hex", 4, 4, """, "spaces": [ { "id": "0,0", "off": true }, { "id": "1,1", "off": true }, { "id": "3,3", "off": true } ]"""), out _);
        var before = full.GetProperty("spaces").EnumerateArray().ToDictionary(s => s.GetProperty("id").GetString()!, s => s.GetRawText());
        var after = holed.GetProperty("spaces").EnumerateArray().ToDictionary(s => s.GetProperty("id").GetString()!, s => s.GetRawText());
        Assert.True(after.Count < before.Count);
        Assert.All(after, kv => Assert.Equal(before[kv.Key], kv.Value));
        var sidesBefore = full.GetProperty("links").EnumerateArray().Select(l => l.GetRawText()).ToHashSet();
        Assert.All(holed.GetProperty("links").EnumerateArray(), l => Assert.Contains(l.GetRawText(), sidesBefore));
        // Order is unchanged too: what is left is what was there, in the same order.
        Assert.Equal(before.Keys.Where(after.ContainsKey), after.Keys);
    }

    [Fact]
    public void Corners_and_sides_that_touch_only_removed_cells_go_with_them()
    {
        // A 1 x 2 square board: removing the right cell leaves the left cell's 4 corners and 4 sides.
        var s = Board("grid", 1, 2, """, "spaces": [ { "id": "0,1", "off": true } ]""");
        Assert.Equal(["v0,0", "v0,1", "v1,0", "v1,1"], Ids(EvaluateWith(s, "map(filter(spaces(b), s => s.corner == true), c => c.id)")));
        Assert.Equal(["v0,0-v0,1", "v0,0-v1,0", "v0,1-v1,1", "v1,0-v1,1"], Ids(EvaluateWith(s, "map(links(b, \"side\"), l => l.id)")));
        // A hole in the middle keeps the corners and sides around it: they still belong to the cells beside it.
        var ring = Board("grid", 3, 3, """, "spaces": [ { "id": "1,1", "off": true } ]""");
        Assert.Equal(16, EvaluateWith(ring, "count(filter(spaces(b), s => s.corner == true))").GetInt32());
        Assert.Equal(24, EvaluateWith(ring, "count(links(b, \"side\"))").GetInt32());
        // A corner or a side can be switched off by hand like any generated space or link.
        var cut = Board("grid", 1, 1, """, "spaces": [ { "id": "v0,0", "off": true } ]""");
        Assert.Equal(["v0,1-v1,1", "v1,0-v1,1"], Ids(EvaluateWith(cut, "map(links(b, \"side\"), l => l.id)")));
    }

    [Fact]
    public void Pieces_sit_on_corners_and_on_sides()
    {
        var d = WithSections(Board("hex", 2, 2));
        d["actions"] = JsonNode.Parse("""
            [ { "id": "build", "params": [ { "name": "at", "from": "filter(filter(spaces(b), s => s.corner == true), c => count(c) == 0 and all(linked(c, \"side\"), n => count(n) == 0))" },
                                           { "name": "road", "from": "filter(linksAt(at, \"side\"), l => count(l) == 0)" } ],
                "effect": "move(last(box), at); move(last(box), road); r = [spaceOf(last(at)).id, spaceOf(last(road)).id, count(road)];" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "build" ] } ]""");
        var game = Compile(d);
        var state = Start(game);
        var legal = GameEngine.GetLegalActions(game, state.RootElement, "p1");
        var first = legal[0];
        Assert.Equal("b@v0,1", first.Params["at"].GetString());
        Assert.StartsWith("b@~v0,1-", first.Params["road"].GetString());
        Assert.Equal("corner 1, 2", first.ParamLabels["at"]);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("build", new { at = "b@v0,1", road = "b@~v0,1-v1,2" }));
        Assert.Null(result.Rejection);
        Assert.Equal("""["v0,1","v0,1-v1,2",1]""", GlobalVar(result.NewState!, "r").GetRawText());
        // The neighbouring corner is now too close; the view shows the hut on the corner and the road on the side.
        var next = GameEngine.GetLegalActions(game, result.NewState!.RootElement, "p1");
        Assert.DoesNotContain(next, a => a.Params["at"].GetString() is "b@v1,2" or "b@v0,1");
        using var view = GameEngine.Project(game, result.NewState.RootElement, "p2");
        var board = view.RootElement.GetProperty("boards")[0];
        Assert.Equal(1, board.GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == "v0,1").GetProperty("count").GetInt32());
        Assert.Equal(1, board.GetProperty("links").EnumerateArray().Single(l => l.GetProperty("id").GetString() == "v0,1-v1,2").GetProperty("cards").GetArrayLength());
    }

    [Fact]
    public void The_normalized_form_writes_the_switches_only_when_on()
    {
        var on = Validate(WithSections(Board("hex", 2, 2))).Normalized!.RootElement.GetProperty("boards")[0].GetProperty("generate").GetRawText();
        Assert.Equal("""{"kind":"hex","rows":2,"cols":2,"corners":true,"sides":true}""", on);
        var cornersOnly = Validate(WithSections(Board("grid", 2, 2, sides: false))).Normalized!.RootElement.GetProperty("boards")[0].GetProperty("generate").GetRawText();
        Assert.Equal("""{"kind":"grid","rows":2,"cols":2,"diagonals":false,"corners":true}""", cornersOnly);
        Assert.Equal(0, EvaluateWith(Board("grid", 2, 2, sides: false), "count(links(b, \"side\"))").GetInt32());
        Assert.Equal(9, EvaluateWith(Board("grid", 2, 2, sides: false), "count(filter(spaces(b), s => s.corner == true))").GetInt32());
    }

    [Theory]
    [InlineData("""{ "kind": "grid", "rows": 2, "cols": 2, "sides": true }""", "boards[0].generate.sides", "corners")]
    [InlineData("""{ "kind": "track", "count": 5, "corners": true }""", "boards[0].generate.corners", "grid and hex")]
    [InlineData("""{ "kind": "hex", "rows": 2, "cols": 2, "corners": "yes" }""", "boards[0].generate.corners", "true or false")]
    public void Mistakes_are_errors(string generate, string path, string text)
    {
        var d = WithSections($$"""
            "zones": [ { "id": "box", "scope": "shared" } ],
            "boards": [ { "id": "b", "generate": {{generate}} } ]
            """);
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == Diagnostic.Error && x.Path == path && x.Message.Contains(text));
    }

    [Fact]
    public void A_hand_written_entry_can_dress_a_corner_or_a_side()
    {
        var s = Board("grid", 1, 1, """
            , "vars": [ { "id": "owner", "on": "link", "type": "player" } ],
              "spaces": [ { "id": "v0,0", "label": "Jetty", "props": { "jetty": "reed" } } ],
              "links": [ { "id": "v0,0-v0,1", "label": "Quay", "props": { "length": 2 } } ]
            """);
        Assert.Equal("""["Jetty","reed",true]""", EvaluateWith(s, "[space(b, \"v0,0\").label, space(b, \"v0,0\").jetty, space(b, \"v0,0\").corner]").GetRawText());
        Assert.Equal("""["side",2,null]""", EvaluateWith(s, "[link(b, \"v0,0-v0,1\").kind, link(b, \"v0,0-v0,1\").length, link(b, \"v0,0-v0,1\").owner]").GetRawText());
    }

    [Fact]
    public void Generating_twice_gives_the_same_board()
    {
        var a = View(Board("hex", 5, 5), out _).GetRawText();
        var b = View(Board("hex", 5, 5), out _).GetRawText();
        Assert.Equal(a, b);
    }
}
