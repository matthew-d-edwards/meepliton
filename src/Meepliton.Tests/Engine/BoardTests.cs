using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Boards as spaces and links: generators, link places, path calculations and the row/col shorthands.</summary>
public class BoardTests
{
    private const string Grid3 = """ "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 3, "cols": 3 } } ] """;

    private const string Map = """
        "boards": [ { "id": "net", "label": "Map", "linkPlaces": true, "drawLinks": true,
          "spaces": [ { "id": "A", "label": "Amberton", "x": 10, "y": 20 }, { "id": "B", "label": "Birch", "x": 40, "y": 20 },
                      { "id": "C", "label": "Cedar", "x": 70, "y": 50 }, { "id": "D", "label": "Dune", "x": 90, "y": 80 },
                      { "id": "E", "label": "Elm", "x": 10, "y": 90 } ],
          "links": [ { "id": "ab", "from": "A", "to": "B", "kind": "rail", "props": { "length": 2 } },
                     { "id": "ab2", "from": "A", "to": "B", "kind": "rail", "props": { "length": 1 } },
                     { "id": "bc", "from": "B", "to": "C", "kind": "rail", "props": { "length": 3 } },
                     { "id": "cd", "from": "C", "to": "D", "kind": "road", "props": { "length": 4 } },
                     { "id": "ac", "from": "A", "to": "C", "kind": "rail", "props": { "length": 10 } } ] } ]
        """;

    private static string Ids(JsonElement list) => string.Join(";", list.EnumerateArray().Select(x => x.GetString()));

    // ---- generators ----

    [Fact]
    public void A_grid_generator_writes_spaces_links_and_one_zone_per_space()
    {
        var game = Compile(WithSections(Grid3));
        using var state = Start(game);
        Assert.Equal(9, state.RootElement.GetProperty("zones").EnumerateObject().Count(z => z.Name.StartsWith("g@")));
        Assert.Equal(9L, EvaluateWith(Grid3, "count(spaces(g))").GetInt64());
        Assert.Equal(24L, EvaluateWith(Grid3, "count(links(g))").GetInt64()); // one-way per direction: 12 sideways + 12 up and down
        Assert.Equal("n;e;s;w", Ids(EvaluateWith(Grid3, "map(filter(links(g), l => first(ends(l)) == space(g, \"1,1\")), l => l.kind)")));
    }

    [Fact]
    public void Grid_links_are_one_way_per_direction_and_diagonals_are_optional()
    {
        Assert.Equal(4L, EvaluateWith(Grid3, "count(linked(space(g, \"1,1\")))").GetInt64());
        Assert.Equal(2L, EvaluateWith(Grid3, "count(linked(space(g, \"0,0\")))").GetInt64());
        Assert.Equal("1,0", Ids(EvaluateWith(Grid3, "map(linked(space(g, \"1,1\"), \"w\"), s => s.id)")));
        const string diag = """ "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 3, "cols": 3, "diagonals": true } } ] """;
        Assert.Equal("0,1;1,2;2,1;1,0;0,2;2,2;2,0;0,0", Ids(EvaluateWith(diag, "map(linked(space(g, \"1,1\")), s => s.id)")));
    }

    [Fact]
    public void Grid_spaces_have_documented_ids_props_labels_and_kind()
    {
        Assert.Equal("1,2", EvaluateWith(Grid3, "space(g, \"1,2\").id").GetString());
        Assert.Equal(1L, EvaluateWith(Grid3, "space(g, \"1,2\").row").GetInt64());
        Assert.Equal(2L, EvaluateWith(Grid3, "space(g, \"1,2\").col").GetInt64());
        Assert.Equal("row 2, column 3", EvaluateWith(Grid3, "space(g, \"1,2\").label").GetString());
        Assert.Equal("space", EvaluateWith(Grid3, "space(g, \"1,2\").kind").GetString());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Grid3, "space(g, \"9,9\")").ValueKind);
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Grid3, "space(g, \"1,2\").nothing").ValueKind);
    }

    [Fact]
    public void Rays_and_go_follow_links_by_kind()
    {
        Assert.Equal("0,1;0,2", Ids(EvaluateWith(Grid3, "map(ray(space(g, \"0,0\"), \"e\"), s => s.id)")));
        Assert.Equal("1,0", EvaluateWith(Grid3, "go(space(g, \"0,0\"), \"s\").id").GetString());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Grid3, "go(space(g, \"0,0\"), \"n\")").ValueKind);
        Assert.Equal(0L, EvaluateWith(Grid3, "count(ray(space(g, \"0,0\"), \"w\"))").GetInt64());
    }

    [Fact]
    public void Hex_generator_links_follow_the_odd_rows_shifted_right_layout()
    {
        const string hex = """ "boards": [ { "id": "h", "generate": { "kind": "hex", "rows": 3, "cols": 3 } } ] """;
        Assert.Equal(6L, EvaluateWith(hex, "count(linked(space(h, \"1,1\")))").GetInt64());
        Assert.Equal(2L, EvaluateWith(hex, "count(linked(space(h, \"0,0\")))").GetInt64());
        Assert.Equal("1,2", EvaluateWith(hex, "go(space(h, \"1,1\"), \"e\").id").GetString());
        Assert.Equal("0,2", EvaluateWith(hex, "go(space(h, \"1,1\"), \"ne\").id").GetString());
        Assert.Equal("0,1", EvaluateWith(hex, "go(space(h, \"1,1\"), \"nw\").id").GetString());
        Assert.Equal("0,0", EvaluateWith(hex, "go(space(h, \"1,0\"), \"nw\").id").GetString());
        Assert.Equal("1,0", EvaluateWith(hex, "go(space(h, \"2,0\"), \"ne\").id").GetString());
        Assert.Equal(3L, EvaluateWith(hex, "distance(space(h, \"0,0\"), space(h, \"2,2\"))").GetInt64());
        Assert.Equal(0L, EvaluateWith(hex, "distance(space(h, \"0,0\"), space(h, \"0,0\"))").GetInt64());
    }

    [Fact]
    public void Spread_finds_the_connected_group_around_a_space()
    {
        const string hex = """ "boards": [ { "id": "h", "generate": { "kind": "hex", "rows": 3, "cols": 3 } } ] """;
        var d = WithSections(hex);
        d["setup"] = """
            foreach (id in ["0,0", "0,1", "2,2"]) { move(last(box), space(h, id)); }
            r = [count(reachable(space(h, "0,0"), null, s => count(s) > 0)),
                 count(reachable(space(h, "2,2"), null, s => count(s) > 0)),
                 count(reachable(space(h, "1,1"), null, s => count(s) > 0))];
            """;
        using var state = Start(Compile(d));
        Assert.Equal("[2,1,0]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void A_looping_track_wraps_and_a_plain_track_stops()
    {
        const string sections = """
            "boards": [ { "id": "t", "generate": { "kind": "track", "count": 8, "loop": true } } ],
            "vars": [ { "id": "pawn", "scope": "shared", "initial": null } ],
            "setup": "pawn = first(box); move(pawn, space(t, \"0\"));",
            "phases": [ { "id": "main", "actions": ["advance"] } ],
            "actions": [ { "id": "advance", "params": [ { "name": "n", "from": "[1, 2, 3]" } ],
              "effect": "move(pawn, at(ray(spaceOf(pawn), \"next\"), n - 1));" } ]
            """;
        var game = Compile(WithSections(sections));
        var state = Start(game, 1);
        Assert.Contains("c1", Zone(state, "t@0"));
        foreach (var expected in new[] { "3", "6", "1" })
        {
            Assert.True(Do(game, ref state, "p1", "advance", new { n = 3 }).Accepted);
            Assert.Contains("c1", Zone(state, $"t@{expected}"));
        }
        Assert.Equal(8L, EvaluateWith("""  "boards": [ { "id": "t", "generate": { "kind": "track", "count": 8 } } ] """, "count(spaces(t))").GetInt64());
        Assert.Equal(0L, EvaluateWith("""  "boards": [ { "id": "t", "generate": { "kind": "track", "count": 8 } } ] """, "count(ray(space(t, \"7\"), \"next\"))").GetInt64());
        Assert.Equal(7L, EvaluateWith("""  "boards": [ { "id": "t", "generate": { "kind": "track", "count": 8, "loop": true } } ] """, "count(ray(space(t, \"7\"), \"next\"))").GetInt64());
    }

    // ---- hand-written maps, link places and paths ----

    [Fact]
    public void Link_properties_ends_and_between()
    {
        Assert.Equal("rail", EvaluateWith(Map, "link(net, \"ab\").kind").GetString());
        Assert.Equal(2L, EvaluateWith(Map, "link(net, \"ab\").length").GetInt64());
        Assert.Equal("A;B", Ids(EvaluateWith(Map, "map(ends(link(net, \"ab\")), s => s.id)")));
        Assert.Equal("ab;ab2", Ids(EvaluateWith(Map, "map(linksBetween(space(net, \"A\"), space(net, \"B\")), l => l.id)")));
        Assert.Equal("ab;ab2;ac", Ids(EvaluateWith(Map, "map(linksAt(space(net, \"A\")), l => l.id)")));
        Assert.Equal("B;C", Ids(EvaluateWith(Map, "map(linked(space(net, \"A\")), s => s.id)")));
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Map, "link(net, \"zz\")").ValueKind);
    }

    [Fact]
    public void Path_calculations_use_the_cheapest_route_and_report_unreachable()
    {
        Assert.Equal(8L, EvaluateWith(Map, "distance(space(net, \"A\"), space(net, \"D\"), l => l.length)").GetInt64());
        Assert.Equal(0L, EvaluateWith(Map, "distance(space(net, \"A\"), space(net, \"A\"), l => l.length)").GetInt64());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Map, "distance(space(net, \"A\"), space(net, \"E\"), l => l.length)").ValueKind);
        Assert.Equal(2L, EvaluateWith(Map, "distance(space(net, \"A\"), space(net, \"D\"))").GetInt64());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Map, "distance(space(net, \"A\"), space(net, \"E\"))").ValueKind);
        Assert.Equal(3L, EvaluateWith(Map, "count(reachable(space(net, \"A\"), l => l.length <= 3))").GetInt64());
        Assert.Equal(4L, EvaluateWith(Map, "count(reachable(space(net, \"A\"), l => true))").GetInt64());
        Assert.Equal(1L, EvaluateWith(Map, "count(reachable(space(net, \"E\"), l => true))").GetInt64());
    }

    [Fact]
    public void Longest_trail_uses_no_link_twice()
    {
        Assert.Equal(19L, EvaluateWith(Map, "longestTrail(links(net), l => l.length)").GetInt64());
        Assert.Equal(0L, EvaluateWith(Map, "longestTrail([], l => l.length)").GetInt64());
        Assert.Equal(3L, EvaluateWith(Map, "longestTrail([link(net, \"ab\"), link(net, \"ab2\")], l => l.length)").GetInt64());
        // A link named many times is still one link, and there is no cap on how many links may be given (format reference, 28).
        Assert.Equal(1L, EvaluateWith(Map, "longestTrail(map(range(1, 61), i => link(net, \"ab\")), l => 1)").GetInt64());
    }

    [Fact]
    public void Pathfinding_rejects_negative_costs()
    {
        Assert.Contains("negative", EvaluationErrorWith(Map, "distance(space(net, \"A\"), space(net, \"D\"), l => 0 - 1)"));
    }

    [Fact]
    public void One_way_links_are_only_followed_forward()
    {
        const string oneWay = """
            "boards": [ { "id": "b", "spaces": [ { "id": "x" }, { "id": "y" } ],
              "links": [ { "from": "x", "to": "y", "oneWay": true } ] } ]
            """;
        Assert.Equal(1L, EvaluateWith(oneWay, "distance(space(b, \"x\"), space(b, \"y\"))").GetInt64());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(oneWay, "distance(space(b, \"y\"), space(b, \"x\"))").ValueKind);
        Assert.Equal(1L, EvaluateWith(oneWay, "count(linksBetween(space(b, \"y\"), space(b, \"x\")))").GetInt64());
        Assert.Equal("x-y", EvaluateWith(oneWay, "first(links(b)).id").GetString());
    }

    private static string EvaluationErrorWith(string sections, string expr)
    {
        var d = WithSections(sections);
        d["setup"] = $"r = {expr};";
        try
        {
            Start(Compile(d)).Dispose();
        }
        catch (InvalidOperationException e)
        {
            return e.Message;
        }
        return "";
    }

    private const string RouteGame = """
        "components": [ { "id": "wagon", "zone": "box", "count": 4 } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
        "boards": [ { "id": "net", "linkPlaces": true, "spaces": [ { "id": "A", "label": "Amberton" }, { "id": "B", "label": "Birch" }, { "id": "C", "label": "Cedar" } ],
                      "links": [ { "id": "ab", "from": "A", "to": "B" }, { "id": "bc", "from": "B", "to": "C" } ] } ],
        "phases": [ { "id": "main", "actions": ["claim"] } ],
        "actions": [ { "id": "claim", "params": [ { "name": "route", "label": "Route", "from": "filter(links(net), l => count(l) == 0)" } ],
          "effect": "move(last(box), route);" } ]
        """;

    [Fact]
    public void Claiming_a_link_places_a_piece_on_it()
    {
        var game = Compile(WithSections(RouteGame));
        var state = Start(game, 1);
        var legal = GameEngine.GetLegalActions(game, state.RootElement, "p1");
        Assert.Equal(2, legal.Count);
        Assert.Equal("net@~ab", legal[0].Params["route"].GetString());
        Assert.Equal("Amberton – Birch", legal[0].ParamLabels["route"]);

        Assert.True(Do(game, ref state, "p1", "claim", new { route = "net@~ab" }).Accepted);
        Assert.Single(Zone(state, "net@~ab"));
        Assert.Single(GameEngine.GetLegalActions(game, state.RootElement, "p1"));
        Assert.False(Do(game, ref state, "p1", "claim", new { route = "net@~ab" }).Accepted);

        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var links = view.RootElement.GetProperty("boards")[0].GetProperty("links");
        Assert.Equal(2, links.GetArrayLength());
        Assert.Equal("net@~ab", links[0].GetProperty("key").GetString());
        Assert.Equal(1, links[0].GetProperty("cards").GetArrayLength());
        Assert.Equal(1, links[0].GetProperty("count").GetInt32());
    }

    [Fact]
    public void Links_that_are_not_places_cannot_hold_pieces_and_are_hidden_unless_drawn()
    {
        const string sections = """
            "boards": [ { "id": "b", "spaces": [ { "id": "x" }, { "id": "y" }, { "id": "z" } ],
                          "links": [ { "id": "xy", "from": "x", "to": "y" }, { "id": "yz", "from": "y", "to": "z", "place": true } ] } ]
            """;
        var d = WithSections(sections);
        Assert.Contains("not a place", EvaluationErrorWith(sections, "count(link(b, \"xy\"))"));
        Assert.Equal(0L, EvaluateWith(sections, "count(link(b, \"yz\"))").GetInt64());

        var game = Compile(d);
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var links = view.RootElement.GetProperty("boards")[0].GetProperty("links");
        Assert.Equal(1, links.GetArrayLength());
        Assert.Equal("yz", links[0].GetProperty("id").GetString());
        Assert.False(links[0].GetProperty("drawn").GetBoolean());
    }

    // ---- shorthands ----

    [Fact]
    public void Row_and_column_shorthands_are_defined_by_props()
    {
        Assert.Equal("1,2", EvaluateWith(Grid3, "space(g, 1, 2).id").GetString());
        Assert.Equal("1,1", EvaluateWith(Grid3, "space(g, 1, 1).id").GetString());
        Assert.Equal("0,1", EvaluateWith(Grid3, "space(space(g, \"1,1\").board, space(g, \"1,1\").row + -1, space(g, \"1,1\").col + 0).id").GetString());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Grid3, "space(space(g, \"0,0\").board, space(g, \"0,0\").row + -1, space(g, \"0,0\").col + 0)").ValueKind);
        Assert.Equal("1,1;2,2", Ids(EvaluateWith(Grid3, "map(ray(space(g, \"0,0\"), x => space(x.board, x.row + 1, x.col + 1)), s => s.id)")));
        Assert.Equal(2L, EvaluateWith(Grid3, "count(ray(space(g, \"0,0\"), x => space(x.board, x.row + 1, x.col + 1)))").GetInt64());
        Assert.Equal(3L, EvaluateWith(Grid3, "rows(g)").GetInt64());
        Assert.Equal(3L, EvaluateWith(Grid3, "cols(g)").GetInt64());
        Assert.Equal(2L, EvaluateWith(Grid3, "space(g, \"0,2\").col").GetInt64());
        Assert.Equal(4L, EvaluateWith(Grid3, "count(linked(space(g, \"1,1\")))").GetInt64());
    }

    [Fact]
    public void Row_and_col_shorthands_work_on_any_board_whose_spaces_carry_those_props()
    {
        const string sections = """
            "boards": [ { "id": "b", "spaces": [ { "id": "p", "props": { "row": 0, "col": 0 } }, { "id": "q", "props": { "row": 0, "col": 1 } }, { "id": "z" } ] } ]
            """;
        Assert.Equal("q", EvaluateWith(sections, "space(space(b, \"p\").board, space(b, \"p\").row + 0, space(b, \"p\").col + 1).id").GetString());
        Assert.Equal(1L, EvaluateWith(sections, "rows(b)").GetInt64());
        Assert.Contains("'+' needs", EvaluationErrorWith(sections, "space(space(b, \"z\").board, space(b, \"z\").row + 0, space(b, \"z\").col + 1)"));
        Assert.Equal(0L, EvaluateWith("""  "boards": [ { "id": "b", "spaces": [ { "id": "z" } ] } ] """, "rows(b)").GetInt64());
    }

    // ---- a whole small game ----

    private const string ThreeInARow = """
        {
          "schemaVersion": 5,
          "meta": { "name": "Three", "minPlayers": 2, "maxPlayers": 2 },
          "components": [ { "id": "mark", "zone": "supply", "scope": "player", "count": 5, "props": { "kind": "disc" } } ],
          "zones": [ { "id": "supply", "scope": "player", "visibility": "hidden" } ],
          "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 3, "cols": 3, "diagonals": true } } ],
          "functions": [
            { "id": "mine", "params": ["s"], "body": "count(s) > 0 and last(s).owner == me" },
            { "id": "run", "params": ["s", "k"],
              "body": "count(filter(range(1, 2), i => count(ray(s, k)) >= i and all(take(ray(s, k), i), c => mine(c))))" },
            { "id": "wins", "params": ["s"],
              "body": "any([[\"n\", \"s\"], [\"e\", \"w\"], [\"ne\", \"sw\"], [\"nw\", \"se\"]], pr => run(s, at(pr, 0)) + run(s, at(pr, 1)) >= 2)" }
          ],
          "phases": [ { "id": "play", "actions": ["place"] } ],
          "actions": [ { "id": "place", "label": "Place",
            "params": [ { "name": "target", "label": "Space", "from": "filter(spaces(g), s => count(s) == 0)" } ],
            "effect": "move(last(me.supply), target); if (wins(target)) { endGame([me]); } else if (count(filter(spaces(g), s => count(s) == 0)) == 0) { endGame([]); } else { current = next(me); }" } ],
          "view": { "card": { "label": "str(card.owner)", "color": "seatColor(card.owner)", "shape": "\"disc\"" } }
        }
        """;

    [Fact]
    public void Three_in_a_row_on_a_generated_grid_is_playable_to_a_win()
    {
        var game = Compile(ThreeInARow);
        var state = Start(game);
        Assert.Equal("c1,c2,c3,c4,c5", string.Join(",", Zone(state, "supply|p1")));
        Assert.Equal("c6,c7,c8,c9,c10", string.Join(",", Zone(state, "supply|p2")));
        Assert.Equal(9, GameEngine.GetLegalActions(game, state.RootElement, "p1").Count);
        Assert.Empty(GameEngine.GetLegalActions(game, state.RootElement, "p2"));

        foreach (var (player, space) in new[] { ("p1", "0,0"), ("p2", "1,0"), ("p1", "0,1"), ("p2", "1,1") })
            Assert.True(Do(game, ref state, player, "place", new { target = "g@" + space }).Accepted);
        Assert.False(Do(game, ref state, "p1", "place", new { target = "g@1,1" }).Accepted);
        var win = Do(game, ref state, "p1", "place", new { target = "g@0,2" });
        Assert.True(win.GameOver);
        Assert.Equal(["p1"], win.Winners);
        Assert.Equal("c9", string.Join(",", Zone(state, "g@1,1")));
    }

    [Fact]
    public void Three_in_a_row_wins_on_the_diagonal_and_through_the_middle()
    {
        var game = Compile(ThreeInARow);
        var state = Start(game);
        // p1 takes the anti-diagonal, finishing in the middle: ends are 0,2 and 2,0.
        foreach (var (player, space) in new[] { ("p1", "0,2"), ("p2", "0,0"), ("p1", "2,0"), ("p2", "0,1") })
            Assert.True(Do(game, ref state, player, "place", new { target = "g@" + space }).Accepted);
        Assert.True(Do(game, ref state, "p1", "place", new { target = "g@1,1" }).GameOver);
    }

    [Fact]
    public void Three_in_a_row_can_be_drawn()
    {
        var game = Compile(ThreeInARow);
        var state = Start(game);
        // X O X / X O O / O X X  -> p1 = X (5 marks), no lines.
        var order = new[] { "0,0", "0,1", "0,2", "1,1", "1,0", "1,2", "2,1", "2,0", "2,2" };
        ApplyResult last = null!;
        for (var i = 0; i < order.Length; i++) last = Do(game, ref state, i % 2 == 0 ? "p1" : "p2", "place", new { target = "g@" + order[i] });
        Assert.True(last.GameOver);
        Assert.Empty(last.Winners);
    }

    [Fact]
    public void Board_projection_carries_layout_labels_and_piece_looks()
    {
        var game = Compile(ThreeInARow);
        var state = Start(game);
        Do(game, ref state, "p1", "place", new { target = "g@1,1" });
        using var view = GameEngine.Project(game, state.RootElement, "p2");
        var board = view.RootElement.GetProperty("boards")[0];
        Assert.Equal(1.0, board.GetProperty("aspect").GetDouble());
        var spaces = board.GetProperty("spaces");
        Assert.Equal(9, spaces.GetArrayLength());
        var centre = spaces[4];
        Assert.Equal("g@1,1", centre.GetProperty("key").GetString());
        Assert.Equal("row 2, column 2", centre.GetProperty("label").GetString());
        Assert.Equal(50.0, centre.GetProperty("x").GetDouble());
        Assert.Equal(33.33, spaces[0].GetProperty("w").GetDouble());
        Assert.Equal("rect", centre.GetProperty("outline").GetString());
        var piece = centre.GetProperty("cards")[0];
        Assert.Equal("c5", piece.GetProperty("id").GetString());
        Assert.Equal("red", piece.GetProperty("color").GetString());
        Assert.Equal("round", piece.GetProperty("outline").GetString());
        Assert.Equal(100, piece.GetProperty("aspect").GetInt32());
        Assert.Equal("p1", piece.GetProperty("props").GetProperty("owner").GetString());
        Assert.Equal(0, board.GetProperty("links").GetArrayLength());
        // Spaces are not repeated among the zones; the opponent's supply stays hidden.
        Assert.DoesNotContain(view.RootElement.GetProperty("zones").EnumerateArray(), z => z.GetProperty("key").GetString()!.StartsWith("g@"));
        var supplies = view.RootElement.GetProperty("zones").EnumerateArray().Where(z => z.GetProperty("id").GetString() == "supply").ToList();
        Assert.All(supplies, z => Assert.Equal(JsonValueKind.Null, z.GetProperty("cards").ValueKind));
        Assert.Equal(4, supplies[0].GetProperty("count").GetInt32());
    }

    // ---- validation ----

    [Fact]
    public void Board_definitions_are_validated_with_paths()
    {
        string? Err(string board)
        {
            var d = WithSections($"\"boards\": [ {board} ]");
            return Diagnose(d);
        }

        Assert.Contains("boards[0].links[0].to: Unknown space 'nope'", Err("""{ "id": "b", "spaces": [ { "id": "x" } ], "links": [ { "from": "x", "to": "nope" } ] }"""));
        Assert.Contains("boards[0].spaces[1].id: Duplicate space id 'x'", Err("""{ "id": "b", "spaces": [ { "id": "x" }, { "id": "x" } ] }"""));
        Assert.Contains("Duplicate link id", Err("""{ "id": "b", "spaces": [ { "id": "x" }, { "id": "y" } ], "links": [ { "from": "x", "to": "y" }, { "from": "x", "to": "y" } ] }"""));
        Assert.Contains("at most 400 spaces", Err("""{ "id": "b", "generate": { "kind": "grid", "rows": 21, "cols": 21 } }"""));
        Assert.Null(Err("""{ "id": "b", "generate": { "kind": "grid", "rows": 19, "cols": 19, "diagonals": true } }"""));
        var extra = string.Join(",", Enumerable.Range(0, 40).Select(i => "{ \"id\": \"x" + i + "\", \"from\": \"0,0\", \"to\": \"1,1\" }"));
        Assert.Contains("at most 3000 links", Err("{ \"id\": \"b\", \"generate\": { \"kind\": \"grid\", \"rows\": 20, \"cols\": 20, \"diagonals\": true }, \"links\": [ " + extra + " ] }"));
        Assert.Contains("'rows' and 'cols' must be at least 1", Err("""{ "id": "b", "generate": { "kind": "grid", "rows": 0, "cols": 3 } }"""));
        Assert.Contains("boards[0].generate.kind", Err("""{ "id": "b", "generate": { "kind": "spiral" } }"""));
        Assert.Contains("props.id", Err("""{ "id": "b", "spaces": [ { "id": "x", "props": { "id": 1 } } ] }"""));
        Assert.Contains("not a valid space id", Err("""{ "id": "b", "spaces": [ { "id": "a|b" } ] }"""));
        Assert.Contains("looping track", Err("""{ "id": "b", "generate": { "kind": "track", "count": 2, "loop": true } }"""));
        Assert.Contains("from 0 to 100", Err("""{ "id": "b", "spaces": [ { "id": "x", "x": 400 } ] }"""));
    }

    [Fact]
    public void Generated_spaces_and_hand_written_ones_combine()
    {
        const string sections = """
            "boards": [ { "id": "b", "generate": { "kind": "track", "count": 3 },
              "spaces": [ { "id": "start", "label": "Start" } ], "links": [ { "from": "start", "to": "0", "kind": "enter" } ] } ]
            """;
        Assert.Equal(4L, EvaluateWith(sections, "count(spaces(b))").GetInt64());
        Assert.Equal("0", EvaluateWith(sections, "go(space(b, \"start\"), \"enter\").id").GetString());
        Assert.Equal("Start", EvaluateWith(sections, "last(spaces(b)).label").GetString());
    }

    [Fact]
    public void A_board_name_shares_the_namespace_and_is_only_a_board()
    {
        var d = WithSections(Grid3);
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "g", "scope": "shared" }"""));
        Assert.Contains("already used", Diagnose(d));
        Assert.Contains("needs a board", EvaluationErrorWith(Grid3, "count(spaces(box))"));
    }

    [Fact]
    public void Normalizing_keeps_the_generator_not_the_expansion()
    {
        var game = Compile(WithSections(Grid3));
        var json = Validate(WithSections(Grid3)).Normalized!.RootElement.GetRawText();
        Assert.Contains("\"generate\"", json);
        Assert.DoesNotContain("\"0,1-0,2\"", json);
        using var doc = JsonDocument.Parse(json);
        Assert.Equal(game.ContentHash, GameEngine.Compile(doc.RootElement).ContentHash);
    }
}

public class BoardCapTests
{
    private static string Boards(int count, int rows, int cols) => "\"boards\": [" + string.Join(",", Enumerable.Range(0, count)
        .Select(i => $"{{ \"id\": \"b{i}\", \"generate\": {{ \"kind\": \"grid\", \"rows\": {rows}, \"cols\": {cols} }} }}")) + "]";

    private static IReadOnlyList<Diagnostic> Errors(string boards) =>
        TestKit.Validate(TestKit.WithSections(boards)).Diagnostics.Where(d => d.Severity == Diagnostic.Error).ToList();

    [Fact]
    public void Too_many_boards_are_refused_before_any_is_generated()
    {
        var errors = Errors(Boards(21, 1, 2));
        Assert.Contains(errors, d => d.Message.Contains("at most 20 boards"));
    }

    [Fact]
    public void Thousands_of_tiny_boards_are_refused_quickly()
    {
        var watch = System.Diagnostics.Stopwatch.StartNew();
        Assert.Contains(Errors(Boards(3_000, 1, 2)), d => d.Message.Contains("at most"));
        Assert.True(watch.ElapsedMilliseconds < 2_000);
    }

    [Fact]
    public void Total_spaces_across_boards_are_capped()
    {
        // 6 boards of 399 spaces each: every board is legal, together they are 2,394.
        Assert.Contains(Errors(Boards(6, 19, 21)), d => d.Message.Contains("together can have at most 2000 spaces"));
    }

    [Fact]
    public void A_few_boards_still_load()
    {
        Assert.Empty(Errors(Boards(5, 10, 10)));
    }
}

public class SectionCapTests
{
    [Fact]
    public void A_list_of_thousands_of_zones_is_refused()
    {
        var zones = string.Join(",", Enumerable.Range(0, 5_000).Select(i => $"{{ \"id\": \"z{i}\", \"scope\": \"shared\" }}"));
        var result = TestKit.Validate(TestKit.WithSections($"\"zones\": [{zones}]"));
        Assert.Contains(result.Diagnostics, d => d.Severity == Diagnostic.Error && d.Message.Contains("at most 300 entries"));
    }
}

public class WrittenOutSizeTests
{
    [Fact]
    public void A_valid_game_always_fits_the_size_limit_in_its_written_out_form()
    {
        var boards = string.Join(",", Enumerable.Range(0, 5).Select(i =>
            $"{{ \"id\": \"b{i}\", \"generate\": {{ \"kind\": \"grid\", \"rows\": 19, \"cols\": 20 }} }}"));
        var result = TestKit.Validate(TestKit.WithSections($"\"boards\": [{boards}]"));
        if (result.IsValid)
        {
            Assert.True(result.Normalized!.RootElement.GetRawText().Length <= EngineLimits.Default.MaxDefinitionBytes);
            using var state = TestKit.Start(result.Game!);
            Assert.True(state.RootElement.GetRawText().Length <= EngineLimits.Default.MaxStateBytes);
        }
        else Assert.Contains(result.Diagnostics, d => d.Message.Contains("Written out in full") || d.Message.Contains("together can have"));
    }
}
