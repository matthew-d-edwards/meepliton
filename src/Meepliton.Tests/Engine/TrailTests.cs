using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 28: a trail that a space can break, and a search with a fixed bound and a defined answer at the bound.</summary>
public class TrailTests
{
    /// <summary>A line a-b-c-d-e with a loop c-f-g-c hanging off the middle.</summary>
    private const string Line = """
        "zones": [ { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "huts", "zone": "box", "count": 2 } ],
        "boards": [ { "id": "net",
            "spaces": [ { "id": "a" }, { "id": "b" }, { "id": "c" }, { "id": "d" }, { "id": "e" }, { "id": "f" }, { "id": "g" } ],
            "links": [ { "from": "a", "to": "b" }, { "from": "b", "to": "c" }, { "from": "c", "to": "d" }, { "from": "d", "to": "e" },
                       { "from": "c", "to": "f" }, { "from": "f", "to": "g" }, { "from": "g", "to": "c" } ] } ]
        """;

    private static long Trail(string through) => EvaluateWith(Line, $"longestTrail(links(net), l => 1{through})").GetInt64();

    [Fact]
    public void Without_a_test_every_space_can_be_passed()
    {
        Assert.Equal(7, Trail(""));                       // a-b-c-f-g-c-d-e
        Assert.Equal(7, Trail(", s => true"));
    }

    [Theory]
    [InlineData("b", 6)]   // b cannot be passed, but a trail may start there: b-c-f-g-c-d-e
    [InlineData("d", 6)]   // a-b-c-f-g-c-d, ending on d
    [InlineData("c", 3)]   // the loop c-f-g-c starts and ends on c; nothing passes through it
    [InlineData("f", 4)]   // a-b-c-d-e; the loop is cut at f
    [InlineData("a", 7)]   // an end space was never passed anyway
    public void A_blocked_space_can_start_or_end_a_trail(string blocked, long expected)
    {
        Assert.Equal(expected, Trail($", s => s.id != \"{blocked}\""));
    }

    [Fact]
    public void A_rivals_piece_breaks_a_road()
    {
        var d = WithSections(Line);
        d["setup"] = "move(last(box), space(net, \"c\")); r = [longestTrail(links(net), l => 1), longestTrail(links(net), l => 1, s => count(s) == 0)];";
        using var state = Start(Compile(d));
        Assert.Equal("[7,3]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void Weights_one_way_links_and_empty_lists_work_as_before()
    {
        const string map = """
            "zones": [ { "id": "box", "scope": "shared" } ],
            "boards": [ { "id": "net", "spaces": [ { "id": "a" }, { "id": "b" }, { "id": "c" } ],
                "links": [ { "from": "a", "to": "b", "oneWay": true, "props": { "len": 5 } }, { "from": "c", "to": "b", "oneWay": true, "props": { "len": 2 } } ] } ]
            """;
        Assert.Equal(5, EvaluateWith(map, "longestTrail(links(net), l => l.len)").GetInt64());
        Assert.Equal(0, EvaluateWith(map, "longestTrail([], l => 1, s => false)").GetInt64());
        Assert.Equal(5, EvaluateWith(map, "longestTrail(links(net), l => l.len, s => false)").GetInt64());
    }

    // ---- looped networks ----

    private static string Lattice(string kind, int rows, int cols) => $$"""
        "zones": [ { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "huts", "zone": "box", "count": 3 } ],
        "boards": [ { "id": "b", "generate": { "kind": "{{kind}}", "rows": {{rows}}, "cols": {{cols}}, "corners": true, "sides": true } } ]
        """;

    /// <summary>The same question answered by a plain search written here, with no bound, to check the engine against.</summary>
    private static long BruteForce(List<(string From, string To)> links, HashSet<string> blocked)
    {
        var used = new bool[links.Count];
        long best = 0;
        void Walk(string at, long n, bool mayLeave)
        {
            best = Math.Max(best, n);
            if (!mayLeave) return;
            for (var i = 0; i < links.Count; i++)
            {
                if (used[i] || (links[i].From != at && links[i].To != at)) continue;
                var next = links[i].From == at ? links[i].To : links[i].From;
                used[i] = true;
                Walk(next, n + 1, !blocked.Contains(next));
                used[i] = false;
            }
        }
        foreach (var v in links.SelectMany(l => new[] { l.From, l.To }).Distinct()) Walk(v, 0, true);
        return best;
    }

    [Theory]
    [InlineData("hex", 1, 2, "")]
    [InlineData("hex", 2, 2, "")]
    [InlineData("grid", 2, 2, "")]
    [InlineData("hex", 2, 2, "v2,2 v3,3")]
    [InlineData("grid", 2, 2, "v1,1")]
    [InlineData("grid", 2, 2, "v0,0 v1,2 v2,1")]
    public void On_a_looped_network_within_the_bound_the_answer_is_exact(string kind, int rows, int cols, string blockedIds)
    {
        var d = WithSections(Lattice(kind, rows, cols));
        var blocked = blockedIds.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToHashSet();
        var test = blocked.Count == 0 ? "" : ", s => not contains([" + string.Join(", ", blocked.Select(b => $"\"{b}\"")) + "], s.id)";
        d["actions"]![0]!["effect"] = $"r = longestTrail(links(b, \"side\"), l => 1{test});";
        var game = Compile(d);
        using var state = Start(game);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"), DateTimeOffset.UnixEpoch, null, trace: true);
        Assert.Null(result.Rejection);
        Assert.DoesNotContain(result.Trace!, t => t.Kind == "searchCut");

        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var links = view.RootElement.GetProperty("boards")[0].GetProperty("links").EnumerateArray()
            .Select(l => (l.GetProperty("from").GetString()!, l.GetProperty("to").GetString()!)).ToList();
        Assert.Equal(BruteForce(links, blocked), GlobalVar(result.NewState!, "r").GetInt64());
    }

    [Fact]
    public void At_the_bound_the_search_stops_with_a_defined_answer_and_the_move_is_not_rejected()
    {
        // Every side of a 3 x 3 hex board: 38 links in a mesh of loops, far too many trails to try them all.
        var d = WithSections(Lattice("hex", 3, 3));
        d["actions"]![0]!["effect"] = "r = longestTrail(links(b, \"side\"), l => 1);";
        var game = Compile(d);
        using var state = Start(game);

        var first = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"), DateTimeOffset.UnixEpoch, null, trace: true);
        Assert.Null(first.Rejection);
        var cut = Assert.Single(first.Trace!, t => t.Kind == "searchCut");
        Assert.Equal("finish", cut.Step);
        Assert.Contains("10,000", cut.Text);
        var answer = GlobalVar(first.NewState!, "r").GetInt64();
        // A real trail: no longer than the links there are, and a long one, because the search goes deep first.
        Assert.InRange(answer, 20, 38);

        // The same state and move give the same answer, every time: the bound is a count of steps.
        for (var i = 0; i < 3; i++)
        {
            var again = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
            Assert.Equal(first.NewState!.RootElement.GetRawText(), again.NewState!.RootElement.GetRawText());
        }

        // A wider bound can only find as much or more; a narrow one still answers.
        var wide = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"), new EngineLimits { MaxSearchSteps = 60_000 });
        Assert.True(GlobalVar(wide.NewState!, "r").GetInt64() >= answer);
        var narrow = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"), new EngineLimits { MaxSearchSteps = 50 });
        Assert.Null(narrow.Rejection);
        Assert.InRange(GlobalVar(narrow.NewState!, "r").GetInt64(), 1, answer);
    }

    [Fact]
    public void Several_searches_at_the_bound_fit_in_one_move()
    {
        // Four players' worth of the worst case in one move: 4 x 10,000 search steps, well inside the 100,000 of an action.
        var d = WithSections(Lattice("hex", 3, 3));
        d["actions"]![0]!["effect"] = "r = map(players, p => longestTrail(links(b, \"side\"), l => 1)) ; r = flatten([r, r]);";
        var game = Compile(d);
        using var state = Start(game, 4);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
        Assert.Null(result.Rejection);
        Assert.Equal(8, GlobalVar(result.NewState!, "r").GetArrayLength());
    }

    [Fact]
    public void The_simulator_reports_searches_that_stopped_at_the_bound()
    {
        var d = WithSections(Lattice("hex", 3, 3));
        d["actions"]![0]!["effect"] = "r = longestTrail(links(b, \"side\"), l => 1); endGame([me]);";
        var report = GameEngine.Simulate(Compile(d), 2, 4, 9, CancellationToken.None);
        Assert.Equal(4, report.Completed);
        Assert.Equal(0, report.LimitHits);
        Assert.Equal(4, report.SearchCuts);

        var small = WithSections(Lattice("hex", 1, 2));
        small["actions"]![0]!["effect"] = "r = longestTrail(links(b, \"side\"), l => 1); endGame([me]);";
        Assert.Equal(0, GameEngine.Simulate(Compile(small), 2, 4, 9, CancellationToken.None).SearchCuts);
    }

    [Fact]
    public void A_fifteen_link_network_on_a_hex_board_is_always_searched_in_full()
    {
        // The whole 2 x 2 patch has 19 sides and is searched in full; any 15 of them are a smaller search still.
        var d = WithSections(Lattice("hex", 2, 2));
        d["actions"]![0]!["effect"] = "r = map(range(0, 4), k => longestTrail(take(drop(links(b, \"side\"), k), 15), l => 1));";
        var game = Compile(d);
        using var state = Start(game);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"), DateTimeOffset.UnixEpoch, null, trace: true);
        Assert.Null(result.Rejection);
        Assert.DoesNotContain(result.Trace!, t => t.Kind == "searchCut");
    }
}
