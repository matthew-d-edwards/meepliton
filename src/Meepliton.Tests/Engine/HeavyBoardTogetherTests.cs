using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Sections 24 to 28 working together in one small made-up game, and the sizes section 27.6 promises. The game: a 3 x 3 hex map
/// with a lake in the middle (a removed cell), roads on the sides of the cells (values on links), huts on the corners, and the
/// longest road scored at the end, where another player's hut cuts a road in two.
/// </summary>
public class HeavyBoardTogetherTests
{
    private static JsonObject Crossroads()
    {
        var d = WithSections("""
            "meta": { "name": "Crossroads", "minPlayers": 2, "maxPlayers": 3 },
            "zones": [ { "id": "supply", "scope": "player", "visibility": "public" } ],
            "components": [ { "id": "hut", "zone": "supply", "scope": "player", "count": 3 } ],
            "boards": [ { "id": "b",
                "generate": { "kind": "hex", "rows": 3, "cols": 3, "corners": true, "sides": true },
                "vars": [ { "id": "owner", "on": "link", "type": "player" } ],
                "spaces": [ { "id": "1,1", "off": true } ] } ],
            "vars": [ { "id": "r", "initial": null }, { "id": "turns", "initial": 0 } ],
            "functions": [
              { "id": "open", "params": ["s", "p"], "body": "count(s) == 0 or last(s).owner == p" },
              { "id": "road", "params": ["p"], "body": "longestTrail(filter(links(b, \"side\"), l => l.owner == p), l => 1, s => open(s, p))" } ],
            "phases": [ { "id": "main", "active": "current", "actions": [ "build", "settle" ] } ],
            "actions": [
              { "id": "build", "params": [ { "name": "side", "from": "filter(links(b, \"side\"), l => l.owner == null)" } ],
                "effect": "side.owner = me; turns += 1; r = map(players, p => road(p)); current = next(me);" },
              { "id": "settle", "params": [ { "name": "corner", "from": "filter(filter(spaces(b), s => s.corner == true), c => count(c) == 0)" } ],
                "require": [ { "when": "count(me.supply) > 0", "message": "No huts left." } ],
                "effect": "move(last(me.supply), corner); turns += 1; r = map(players, p => road(p)); current = next(me);" } ],
            "rules": [ { "id": "done", "on": "always", "if": "turns >= 30",
                "do": "endGame(filter(players, p => all(players, q => road(p) >= road(q))));" } ]
            """);
        return d;
    }

    [Fact]
    public void The_map_has_its_lake_its_corners_and_its_sides()
    {
        var game = Compile(Crossroads());
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var board = view.RootElement.GetProperty("boards")[0];
        var spaces = board.GetProperty("spaces").EnumerateArray().ToList();
        Assert.Equal(8, spaces.Count(s => s.GetProperty("outline").GetString() != "point"));
        Assert.DoesNotContain(spaces, s => s.GetProperty("id").GetString() == "1,1");
        // Every corner and side of the lake is also a corner or side of a cell that is still there, so none is lost.
        var whole = Crossroads();
        whole["boards"]![0]!.AsObject().Remove("spaces");
        var full = Compile(whole);
        using var fullState = Start(full);
        using var fullView = GameEngine.Project(full, fullState.RootElement, "p1");
        var fullBoard = fullView.RootElement.GetProperty("boards")[0];
        Assert.Equal(fullBoard.GetProperty("spaces").GetArrayLength() - 1, spaces.Count);
        string[] Sides(JsonElement b) => b.GetProperty("links").EnumerateArray()
            .Where(l => l.GetProperty("kind").GetString() == "side").Select(l => l.GetProperty("id").GetString()!).ToArray();
        Assert.Equal(Sides(fullBoard), Sides(board));
    }

    [Fact]
    public void Another_players_hut_cuts_a_road_and_your_own_does_not()
    {
        var game = Compile(Crossroads());
        var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var sides = view.RootElement.GetProperty("boards")[0].GetProperty("links").EnumerateArray()
            .Where(l => l.GetProperty("kind").GetString() == "side")
            .Select(l => (Id: l.GetProperty("id").GetString()!, From: l.GetProperty("from").GetString()!, To: l.GetProperty("to").GetString()!))
            .ToList();
        static string Other((string Id, string From, string To) s, string end) => s.From == end ? s.To : s.From;
        static bool Touches((string Id, string From, string To) s, string v) => s.From == v || s.To == v;

        // A chain of three sides A-B-C-D.
        var s1 = sides[0];
        var (a, b) = (s1.From, s1.To);
        var s2 = sides.First(s => s.Id != s1.Id && Touches(s, b));
        var c = Other(s2, b);
        var s3 = sides.First(s => s.Id != s2.Id && Touches(s, c) && Other(s, c) != a);
        var d = Other(s3, c);
        var far = sides.Where(s => !new[] { a, b, c, d }.Any(v => Touches(s, v))).Take(2).ToList();

        Assert.Null(Do(game, ref state, "p1", "build", new { side = "b@~" + s1.Id }).Rejection);
        Assert.Null(Do(game, ref state, "p2", "build", new { side = "b@~" + far[0].Id }).Rejection);
        Assert.True(Do(game, ref state, "p1", "build", new { side = "b@~" + s2.Id }).Accepted);
        Assert.True(Do(game, ref state, "p2", "build", new { side = "b@~" + far[1].Id }).Accepted);
        Assert.True(Do(game, ref state, "p1", "build", new { side = "b@~" + s3.Id }).Accepted);
        Assert.Equal(3, GlobalVar(state, "r")[0].GetInt32());

        // A side already taken is not offered again; the value on the link is what says so.
        Assert.False(Do(game, ref state, "p2", "build", new { side = "b@~" + s1.Id }).Accepted);
        Assert.Equal("p1", state.RootElement.GetProperty("places").GetProperty("b@~" + s1.Id).GetProperty("owner").GetString());

        // p2 settles on B: the road is now A-B and B-C-D.
        Assert.True(Do(game, ref state, "p2", "settle", new { corner = "b@" + b }).Accepted);
        Assert.Equal(2, GlobalVar(state, "r")[0].GetInt32());
        // p1's own hut on C blocks nothing.
        Assert.True(Do(game, ref state, "p1", "settle", new { corner = "b@" + c }).Accepted);
        Assert.Equal(2, GlobalVar(state, "r")[0].GetInt32());

        // What each player sees: the owner on the side, the hut on the corner.
        using var seen = GameEngine.Project(game, state.RootElement, "p2");
        var seenBoard = seen.RootElement.GetProperty("boards")[0];
        var link = seenBoard.GetProperty("links").EnumerateArray().Single(l => l.GetProperty("id").GetString() == s1.Id);
        Assert.Equal("p1", link.GetProperty("state").GetProperty("owner").GetString());
        Assert.True(link.GetProperty("drawn").GetBoolean());
        Assert.Equal(1, seenBoard.GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == b).GetProperty("count").GetInt32());
        state.Dispose();
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    public void The_simulator_plays_it_to_the_end_the_same_way_every_time(int players)
    {
        var game = Compile(Crossroads());
        var first = GameEngine.Simulate(game, players, 25, 11, CancellationToken.None);
        Assert.Equal(25, first.Completed);
        Assert.Equal(0, first.DeadEnds);
        Assert.Equal(0, first.LimitHits);
        Assert.Empty(first.RuleErrors);
        Assert.True(first.AverageActions == 30, JsonSerializer.Serialize(first));
        Assert.Equal(0, first.ListingCuts);
        Assert.Equal(0, first.SearchCuts);

        var second = GameEngine.Simulate(Compile(Crossroads()), players, 25, 11, CancellationToken.None);
        Assert.Equal(JsonSerializer.Serialize(first), JsonSerializer.Serialize(second));
        var other = GameEngine.Simulate(game, players, 25, 12, CancellationToken.None);
        Assert.NotEqual(JsonSerializer.Serialize(first), JsonSerializer.Serialize(other));
    }

    // ---- sizes (27.6) ----

    private static JsonObject Sized(string kind, int rows, int cols) => WithSections($$"""
        "zones": [ { "id": "box", "scope": "shared" } ],
        "boards": [ { "id": "b", "generate": { "kind": "{{kind}}", "rows": {{rows}}, "cols": {{cols}}, "corners": true, "sides": true } } ]
        """);

    [Theory]
    [InlineData("hex", 10, 10)]
    [InlineData("grid", 13, 13)]
    [InlineData("hex", 5, 5)]
    public void A_board_this_size_with_corners_and_sides_fits(string kind, int rows, int cols)
    {
        var game = Compile(Sized(kind, rows, cols));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.InRange(view.RootElement.GetProperty("boards")[0].GetProperty("spaces").GetArrayLength(), rows * cols + 1, 400);
        Assert.Null(GameEngine.Apply(game, state.RootElement, "p1", Action("noop")).Rejection);
    }

    [Theory]
    [InlineData("hex", 11, 11)]
    [InlineData("grid", 14, 14)]
    public void A_bigger_one_says_which_limit_it_passed(string kind, int rows, int cols)
    {
        Assert.Contains("at most 400 spaces", Diagnose(Sized(kind, rows, cols)));
    }

    [Fact]
    public void A_map_of_36_towns_and_80_routes_with_values_on_every_route_fits()
    {
        var towns = string.Join(", ", Enumerable.Range(0, 36).Select(i => $$"""{ "id": "t{{i}}" }"""));
        // A ring, chords two apart and some three apart: 80 routes, full of loops.
        var pairs = Enumerable.Range(0, 36).Select(i => (i, (i + 1) % 36))
            .Concat(Enumerable.Range(0, 36).Select(i => (i, (i + 2) % 36)))
            .Concat(Enumerable.Range(0, 8).Select(i => (i * 4, (i * 4 + 3) % 36))).ToList();
        Assert.Equal(80, pairs.Count);
        var routes = string.Join(", ", pairs.Select(p => $$"""{ "from": "t{{p.Item1}}", "to": "t{{p.Item2}}", "place": true, "props": { "length": {{1 + (p.Item1 % 4)}} } }"""));
        var d = WithSections($$"""
            "meta": { "name": "Rails", "minPlayers": 2, "maxPlayers": 4 },
            "zones": [ { "id": "box", "scope": "shared" } ],
            "boards": [ { "id": "map", "vars": [ { "id": "owner", "on": "link", "type": "player" }, { "id": "track", "on": "link", "type": "number", "min": 0, "max": 4 } ],
                "spaces": [ {{towns}} ], "links": [ {{routes}} ] } ],
            "vars": [ { "id": "r", "initial": null }, { "id": "turns", "initial": 0 } ],
            "phases": [ { "id": "main", "active": "current", "actions": [ "lay" ] } ],
            "actions": [ { "id": "lay", "params": [ { "name": "route", "from": "filter(links(map), l => l.owner == null)" } ],
                "effect": "route.owner = me; route.track = route.length; turns += 1; r = map(players, p => longestTrail(filter(links(map), l => l.owner == p), l => l.length)); current = next(me);" } ],
            "rules": [ { "id": "done", "on": "always", "if": "turns >= 80", "do": "endGame(filter(players, p => all(players, q => at(r, indexOf(players, p)) >= at(r, indexOf(players, q)))));" } ]
            """);
        var result = Validate(d);
        Assert.Null(Diagnose(d));
        // Every route taken, by 2 and by 4 players, every game to the end with no step limit met. With two players each
        // holds 40 routes of a mesh, so the road search does stop at its bound, and the games still finish, identically.
        foreach (var players in new[] { 2, 4 })
        {
            var report = GameEngine.Simulate(Compile(d), players, 6, 3, CancellationToken.None);
            Assert.True(report.Completed == 6, JsonSerializer.Serialize(report with { FirstGameLog = [], SampleLog = [] }));
            Assert.Equal(0, report.LimitHits);
            Assert.Empty(report.RuleErrors);
            Assert.Equal(80, report.AverageActions);
            if (players == 2) Assert.True(report.SearchCuts > 0);
            var again = GameEngine.Simulate(Compile(d), players, 6, 3, CancellationToken.None);
            Assert.Equal(JsonSerializer.Serialize(report), JsonSerializer.Serialize(again));
        }
    }
}
