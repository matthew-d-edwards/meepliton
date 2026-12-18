using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Section 29: an <c>order</c> with a <c>start</c> is walked one pick at a time. With <c>next</c> the game says what may be picked
/// from each position, which is what a chained move needs: here, a draughts piece that captures several pieces in one move.
/// </summary>
public class WalkedOrderTests
{
    // 6 x 6, row 0 at the top. p1's piece W stands at 5,0; p2's pieces at 4,1 and 2,3 and 2,1.
    //   5,0 -> 3,2 (over 4,1), then either -> 1,4 (over 2,3) or -> 1,0 (over 2,1).
    private static JsonObject Draughts(string extra = "")
    {
        var d = WithSections("""
            "zones": [ { "id": "reserve", "scope": "player" }, { "id": "captured", "scope": "shared" } ],
            "components": [ { "id": "men", "zone": "reserve", "scope": "player", "count": 3 } ],
            "boards": [ { "id": "grid", "generate": { "kind": "grid", "rows": 6, "cols": 6, "diagonals": true } } ],
            "vars": [ { "id": "r", "initial": null } ],
            "functions": [
              { "id": "hops", "params": [ "s" ], "body": "map(filter([\"ne\", \"nw\", \"se\", \"sw\"], k => go(s, k) != null and not isEmpty(go(s, k)) and last(go(s, k)).owner != me and go(go(s, k), k) != null and isEmpty(go(go(s, k), k))), k => go(go(s, k), k))" },
              { "id": "between", "params": [ "a", "b" ], "body": "space(grid, (a.row + b.row) / 2, (a.col + b.col) / 2)" } ]
            """);
        d["schemaVersion"] = 4;
        d["setup"] = """
            var a = at(players, 0); var b = at(players, 1);
            move(last(a.reserve), space(grid, 5, 0));
            move(last(b.reserve), space(grid, 4, 1)); move(last(b.reserve), space(grid, 2, 3)); move(last(b.reserve), space(grid, 2, 1));
            """;
        d["actions"] = JsonNode.Parse($$"""
            [ { "id": "capture",
                "params": [ { "name": "piece", "from": "filter(map(filter(spaces(grid), s => not isEmpty(s)), s => last(s)), c => c.owner == me)" },
                            { "name": "path", "label": "Jumps", "kind": "order", "start": "spaceOf(piece)", "next": "s => hops(s)" {{extra}} } ],
                "effect": "var here = spaceOf(piece); foreach (to in path) { move(last(between(here, to)), captured); move(piece, to); here = to; } r = [count(captured), spaceOf(piece).id];" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "capture" ] } ]""");
        return d;
    }

    private static string Man(JsonDocument state) => Zone(state, "grid@5,0").Single();

    [Fact]
    public void One_action_takes_a_whole_chain_of_jumps()
    {
        var game = Compile(Draughts());
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "capture", new { piece = Man(state), path = new[] { "grid@3,2", "grid@1,4" } }).Rejection);
        Assert.Equal("[2,\"1,4\"]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void The_player_is_shown_every_jump_of_every_chain_and_each_pick_is_the_square_landed_on()
    {
        var game = Compile(Draughts());
        using var state = Start(game);
        var inputs = GameEngine.GetLegalActions(game, state.RootElement, "p1").Single(a => a.Type == "capture" && a.Inputs is not null).Inputs!;
        var path = inputs.Single(i => i.Name == "path");
        Assert.Equal("order", path.Kind);
        Assert.Equal("grid@5,0", path.Route!.From);
        Assert.Equal([("grid@3,2", "grid@5,0", "grid@3,2"), ("grid@1,4", "grid@3,2", "grid@1,4"), ("grid@1,0", "grid@3,2", "grid@1,0"),
             ("grid@3,2", "grid@1,4", "grid@3,2"), ("grid@3,2", "grid@1,0", "grid@3,2")], // the walk forks: either far square leads back to the fork
            path.Route.Steps.Select(s => (s.Link, s.From, s.To)));
    }

    [Theory]
    [InlineData(new[] { "grid@1,4" }, "That is not a valid choice for 'Jumps'.")] // not a jump from where the piece stands
    [InlineData(new[] { "grid@3,2", "grid@1,4", "grid@3,2" }, "Choose each item only once for 'Jumps'.")]
    [InlineData(new string[0], "'Jumps' must be from 1 to 60 links long.")]
    public void A_chain_that_is_not_one_is_refused(string[] path, string message)
    {
        var game = Compile(Draughts());
        var state = Start(game);
        Assert.Equal(message, Do(game, ref state, "p1", "capture", new { piece = Man(state), path }).Rejection);
    }

    [Fact]
    public void End_makes_the_piece_jump_on_while_it_can()
    {
        // a chain may finish only where no jump is left other than back the way it came
        var game = Compile(Draughts(""", "end": "s => count(hops(s)) <= (s == spaceOf(piece) ? 0 : 1)" """));
        var state = Start(game);
        Assert.Equal("'Jumps' cannot finish at row 4, column 3.", Do(game, ref state, "p1", "capture", new { piece = Man(state), path = new[] { "grid@3,2" } }).Rejection);
        Assert.Null(Do(game, ref state, "p1", "capture", new { piece = Man(state), path = new[] { "grid@3,2", "grid@1,0" } }).Rejection);
        Assert.Equal("[2,\"1,0\"]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void Bots_play_chains_that_are_accepted()
    {
        var d = Draughts();
        d["rules"] = JsonNode.Parse("""[ { "id": "end", "on": "always", "if": "count(captured) > 0", "do": "endGame([current]);" } ]""");
        var report = GameEngine.Simulate(Compile(d), 2, 20, 5, CancellationToken.None);
        Assert.Equal(20, report.Completed);
        Assert.Empty(report.RuleErrors);
    }

    [Fact]
    public void The_validator_explains_a_badly_written_walk()
    {
        Assert.Equal("actions[0].params[1].next: A walked order follows the board's links ('via') or the game's own 'next', not both.",
            Diagnose(Draughts(""", "via": "l => true" """)));
        Assert.Equal("actions[0].params[1].next: 'next' is written as a lambda that gives what may be picked from a position, like s => linked(s).",
            Diagnose(With("next", "hops(spaceOf(piece))")));
        var old = With("kind", "route");
        Assert.Equal("actions[0].params[1].kind: \"kind\": \"route\" is how schemaVersion 3 wrote this. Write \"kind\": \"order\" with \"start\" in place of \"from\", or set schemaVersion back to 3.",
            Diagnose(old));
    }

    private static JsonObject With(string slot, string value)
    {
        var d = Draughts();
        d["actions"]![0]!["params"]![1]![slot] = value;
        return d;
    }

    /// <summary>
    /// An order without a start is a pickMany whose order matters (35.1): it is listed, checked and drawn by the code that serves
    /// pickMany. Its legal answers are every arrangement of every subset of the allowed sizes, and nothing else.
    /// </summary>
    [Fact]
    public void A_plain_order_accepts_exactly_every_arrangement_of_every_subset()
    {
        var game = Compile(WithSections(InputGames.Program));
        string[] words = ["step", "jump", "back", "wait"];
        var all = new List<string[]> { Array.Empty<string>() };
        for (var size = 1; size <= 4; size++)
            all.AddRange(all.Where(a => a.Length == size - 1).SelectMany(a => words.Select(w => a.Append(w).ToArray())).ToList());
        var accepted = 0;
        foreach (var steps in all)
        {
            var state = Start(game);
            var legal = steps.Length is 2 or 3 && steps.Distinct().Count() == steps.Length;
            Assert.Equal(legal, Do(game, ref state, "p1", "program", new { steps }).Rejection is null);
            if (legal) accepted++;
        }
        Assert.Equal(12 + 24, accepted);
        using var start = Start(game);
        var input = GameEngine.GetLegalActions(game, start.RootElement, "p1").Single().Inputs!.Single();
        Assert.Null(input.Route); // told as candidates and counts, as before
        Assert.Equal(words, input.Candidates!.Select(c => c.Value!.ToString()));
        Assert.Equal((2L, 3L), (input.Min, input.Max));
    }

    private static CompiledGame Picking(string kind, string from, string counts = "")
    {
        var d = WithSections($$"""
            "actions": [ { "id": "take", "params": [ { "name": "xs", "label": "Things", "kind": "{{kind}}", "from": {{JsonSerializer.Serialize(from)}} {{counts}} } ],
                           "effect": "r = xs;" } ],
            "phases": [ { "id": "main", "actions": [ "take" ] } ],
            "rules": [ { "id": "end", "on": "always", "if": "r != null", "do": "endGame([]);" } ]
            """);
        return Compile(d);
    }

    /// <summary>Picks are told apart by where they stand among the candidates, not by their value.</summary>
    [Theory]
    [InlineData("order", "[3, 3, 5]", "[3,5,3]", "[3,5,3]", null)]
    [InlineData("pickMany", "[3, 3, 5]", "[5,3,3]", "[3,3,5]", null)] // a pickMany comes in the candidates' order
    [InlineData("order", "[3, 3, 5]", "[3,3,3]", null, "Choose each item only once for 'Things'.")]
    [InlineData("order", "[1, \"1\"]", "[\"1\",1]", "[\"1\",1]", null)] // the number and the text are two candidates
    [InlineData("order", "[1, \"1\"]", "[1,1]", null, "Choose each item only once for 'Things'.")]
    [InlineData("order", "[1, 2]", "[1,2,1]", null, "Choose between 1 and 2 for 'Things'.")] // the count is checked first
    public void A_candidate_that_comes_twice_may_be_picked_twice(string kind, string from, string sent, string? bound, string? message)
    {
        var game = Picking(kind, from);
        var state = Start(game);
        Assert.Equal(message, Do(game, ref state, "p1", "take", new { xs = JsonNode.Parse(sent) }).Rejection);
        if (bound is not null) Assert.Equal(bound, GlobalVar(state, "r").GetRawText());
    }

    /// <summary>However many are picked, listing nests no calls and every candidate looked at is charged to the action.</summary>
    [Theory]
    [InlineData("order")]
    [InlineData("pickMany")]
    public void A_very_long_pick_is_listed_and_drawn_without_deep_recursion(string kind)
    {
        var game = Picking(kind, "flatten([range(1, 1000), range(1, 1000), range(1, 1000)])", """, "min": 3000 """);
        using var state = Start(game);
        var listed = GameEngine.ListLegalActions(game, state.RootElement, "p1");
        var input = listed.Actions.Single().Inputs!.Single();
        Assert.Equal((3000L, 3000L, 500), (input.Min, input.Max, input.Candidates!.Count));
        var report = GameEngine.Simulate(game, 1, 1, 3, CancellationToken.None);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(0, report.DeadEnds);
    }

    [Fact]
    public void Listing_a_pick_that_nothing_satisfies_is_charged_and_stops_at_the_step_limit()
    {
        var d = WithSections("""
            "actions": [ { "id": "take", "params": [ { "name": "xs", "kind": "order", "from": "range(1, 9)", "min": 9 } ],
                           "require": [ { "when": "false", "message": "Never." } ], "effect": "r = xs;" } ],
            "phases": [ { "id": "main", "actions": [ "take" ] } ]
            """);
        var game = Compile(d);
        using var state = Start(game);
        // 362,880 arrangements: the search of 2,000 completions ends first and lists the action unproven, as for any input
        Assert.Single(GameEngine.ListLegalActions(game, state.RootElement, "p1").Actions);
        var tight = GameEngine.ListLegalActions(game, state.RootElement, "p1", new EngineLimits { MaxSteps = 500 });
        Assert.Equal(("steps", 0), (tight.Cut, tight.Actions.Count));
    }
}
