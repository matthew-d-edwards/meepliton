using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 29: the cheapest route as a list of links, and a route a player builds link by link.</summary>
public class RouteTests
{
    // a - b - c - d      every link two-way; "built" says whether it can be used
    //     |       |
    //     e ----- f
    private const string Sections = """
        "zones": [ { "id": "box", "scope": "shared" } ],
        "components": [ { "id": "men", "zone": "box", "count": 1 } ],
        "boards": [ { "id": "map", "drawLinks": true,
            "vars": [ { "id": "built", "on": "link", "type": "toggle", "initial": true }, { "id": "owner", "on": "link", "type": "player" } ],
            "spaces": [ { "id": "a", "label": "A" }, { "id": "b", "label": "B" }, { "id": "c", "label": "C", "props": { "town": true } },
                        { "id": "d", "label": "D", "props": { "town": true } }, { "id": "e", "label": "E" }, { "id": "f", "label": "F" } ],
            "links": [ { "id": "ab", "from": "a", "to": "b" }, { "id": "bc", "from": "b", "to": "c" }, { "id": "cd", "from": "c", "to": "d" },
                       { "id": "be", "from": "b", "to": "e" }, { "id": "ef", "from": "e", "to": "f" }, { "id": "fd", "from": "f", "to": "d" },
                       { "id": "one", "from": "d", "to": "a", "oneWay": true, "initial": { "built": false } } ] } ],
        "vars": [ { "id": "r", "initial": null }, { "id": "limit", "initial": 3 }, { "id": "score", "scope": "player", "initial": 0 } ]
        """;

    private static JsonObject Def(string param, string require = "true", string effect = "r = map(path, l => l.id);")
    {
        var d = WithSections(Sections);
        d["actions"] = JsonNode.Parse($$"""
            [ { "id": "noop", "effect": "log(\"x\");" },
              { "id": "close", "effect": "link(map, \"bc\").built = false;" },
              { "id": "go", "params": [ {{param}} ], "require": [ { "when": {{JsonSerializer.Serialize(require)}}, "message": "Not that way." } ],
                "effect": {{JsonSerializer.Serialize(effect)}} } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop", "close", "go" ] } ]""");
        return d;
    }

    private const string Plain = """{ "name": "path", "kind": "order", "start": "space(map, \"a\")", "via": "l => l.built", "max": "limit" }""";

    private const string ToTown = """
        { "name": "path", "label": "Route", "kind": "order", "start": "space(map, \"a\")", "via": "l => l.built", "max": 4,
          "stop": "s => s.town == true", "end": "s => s.town == true" }
        """;

    private static string[] Keys(params string[] ids) => ids.Select(id => "map@~" + id).ToArray();

    // ---- functions ----

    [Fact]
    public void Route_gives_the_links_of_the_cheapest_way_in_walking_order()
    {
        Assert.Equal("[\"ab\",\"bc\",\"cd\"]", EvaluateWith(Sections, "map(route(space(map, \"a\"), space(map, \"d\"), l => 1), l => l.id)").GetRawText());
        // the same cost as pathCost gives
        Assert.Equal(3, EvaluateWith(Sections, "distance(space(map, \"a\"), space(map, \"d\"), l => 1)").GetInt64());
    }

    [Fact]
    public void A_link_whose_cost_is_nothing_cannot_be_used()
    {
        const string cost = "l => l.id == \"bc\" ? null : 1";
        Assert.Equal("[\"ab\",\"be\",\"ef\",\"fd\"]", EvaluateWith(Sections, $"map(route(space(map, \"a\"), space(map, \"d\"), {cost}), l => l.id)").GetRawText());
        Assert.Equal(4, EvaluateWith(Sections, $"distance(space(map, \"a\"), space(map, \"d\"), {cost})").GetInt64());
    }

    [Fact]
    public void Route_is_nothing_when_there_is_no_way_and_empty_from_a_space_to_itself()
    {
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Sections, "route(space(map, \"a\"), space(map, \"d\"), l => l.id == \"ab\" ? null : 1)").ValueKind);
        Assert.Equal("[]", EvaluateWith(Sections, "route(space(map, \"a\"), space(map, \"a\"), l => 1)").GetRawText());
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Sections, "distance(space(map, \"a\"), space(map, \"d\"), l => l.id == \"ab\" ? null : 1)").ValueKind);
    }

    [Fact]
    public void Route_follows_a_one_way_link_only_forwards()
    {
        Assert.Equal("[\"one\"]", EvaluateWith(Sections, "map(route(space(map, \"d\"), space(map, \"a\"), l => l.id == \"one\" ? 0 : 5), l => l.id)").GetRawText());
        Assert.Equal(3, EvaluateWith(Sections, "count(route(space(map, \"a\"), space(map, \"d\"), l => l.id == \"one\" ? 0 : 5))").GetInt64());
    }

    [Fact]
    public void Trail_gives_the_spaces_a_list_of_links_passes()
    {
        Assert.Equal("[\"a\",\"b\",\"e\"]", EvaluateWith(Sections, "map(trail(space(map, \"a\"), [link(map, \"ab\"), link(map, \"be\")]), s => s.id)").GetRawText());
        Assert.Equal("[\"a\"]", EvaluateWith(Sections, "map(trail(space(map, \"a\"), []), s => s.id)").GetRawText());
        // links that do not chain, and a one-way link walked backwards
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Sections, "trail(space(map, \"a\"), [link(map, \"ab\"), link(map, \"cd\")])").ValueKind);
        Assert.Equal(JsonValueKind.Null, EvaluateWith(Sections, "trail(space(map, \"a\"), [link(map, \"one\")])").ValueKind);
    }

    // ---- the route a player chooses ----

    [Fact]
    public void A_player_sends_a_route_as_a_list_of_links_and_rules_see_links()
    {
        var game = Compile(Def(Plain, effect: "r = [map(path, l => l.id), map(trail(space(map, \"a\"), path), s => s.id)]; foreach (l in path) { l.owner = me; me.score += 1; }"));
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "go", new { path = Keys("ab", "be", "ef") }).Rejection);
        Assert.Equal("[[\"ab\",\"be\",\"ef\"],[\"a\",\"b\",\"e\",\"f\"]]", GlobalVar(state, "r").GetRawText());
        Assert.Equal(3, PlayerVar(state, "p1", "score").GetInt64());
        Assert.Equal("p1", state.RootElement.GetProperty("places").GetProperty("map@~be").GetProperty("owner").GetString());
    }

    [Theory]
    [InlineData(new[] { "ab", "cd" }, "'path' must go on from B.")]
    [InlineData(new[] { "bc" }, "'path' must go on from A.")]
    [InlineData(new[] { "ab", "bc", "cd", "fd" }, "'path' must be from 1 to 3 links long.")]
    [InlineData(new string[0], "'path' must be from 1 to 3 links long.")]
    [InlineData(new[] { "ab", "ab" }, "'path' cannot use the same link twice.")]
    [InlineData(new[] { "ab", "be", "nope" }, "That is not a link 'path' can use.")]
    public void A_route_that_breaks_a_rule_is_refused_with_the_reason(string[] links, string reason)
    {
        var game = Compile(Def(Plain));
        var state = Start(game);
        Assert.Equal(reason, Do(game, ref state, "p1", "go", new { path = Keys(links) }).Rejection);
    }

    [Fact]
    public void A_route_cannot_pass_a_space_twice_unless_revisit_says_so()
    {
        var loop = Keys("ab", "bc", "cd", "fd", "ef", "be");
        var game = Compile(Def("""{ "name": "path", "kind": "order", "start": "space(map, \"a\")", "max": 6 }"""));
        var state = Start(game);
        Assert.Equal("'path' cannot pass B twice.", Do(game, ref state, "p1", "go", new { path = loop }).Rejection);

        game = Compile(Def("""{ "name": "path", "kind": "order", "start": "space(map, \"a\")", "max": 6, "revisit": true }"""));
        state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "go", new { path = loop }).Rejection);
    }

    [Fact]
    public void A_link_that_fails_via_cannot_be_used_and_one_way_links_only_forwards()
    {
        var game = Compile(Def(Plain));
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "close").Rejection);
        Assert.Equal("That is not a link 'path' can use.", Do(game, ref state, "p1", "go", new { path = Keys("ab", "bc") }).Rejection);
        Assert.Null(Do(game, ref state, "p1", "go", new { path = Keys("ab", "be") }).Rejection);

        game = Compile(Def("""{ "name": "path", "kind": "order", "start": "space(map, \"a\")", "max": 2 }"""));
        state = Start(game);
        Assert.Equal("'path' must go on from A.", Do(game, ref state, "p1", "go", new { path = Keys("one") }).Rejection);
    }

    [Fact]
    public void A_stop_ends_a_route_and_end_says_where_it_may_finish()
    {
        var game = Compile(Def(ToTown));
        var state = Start(game);
        Assert.Equal("'Route' cannot finish at B.", Do(game, ref state, "p1", "go", new { path = Keys("ab") }).Rejection);
        Assert.Equal("'Route' cannot go on past C.", Do(game, ref state, "p1", "go", new { path = Keys("ab", "bc", "cd") }).Rejection);
        Assert.Null(Do(game, ref state, "p1", "go", new { path = Keys("ab", "bc") }).Rejection);
        Assert.Null(Do(game, ref state, "p1", "go", new { path = Keys("ab", "be", "ef", "fd") }).Rejection);
    }

    [Fact]
    public void The_view_gives_the_steps_the_stops_and_the_ends_so_a_client_can_offer_the_next_link()
    {
        var game = Compile(Def(ToTown));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var go = view.RootElement.GetProperty("legalActions").EnumerateArray().Single(a => a.GetProperty("type").GetString() == "go");
        Assert.Equal("""
            [{"name":"path","label":"Route","kind":"order","min":1,"max":4,"from":"map@a","steps":[{"link":"map@~ab","from":"map@a","to":"map@b","label":"A \u2013 B"},{"link":"map@~bc","from":"map@b","to":"map@c","label":"B \u2013 C"},{"link":"map@~be","from":"map@b","to":"map@e","label":"B \u2013 E"},{"link":"map@~be","from":"map@e","to":"map@b","label":"B \u2013 E"},{"link":"map@~ef","from":"map@e","to":"map@f","label":"E \u2013 F"},{"link":"map@~fd","from":"map@f","to":"map@d","label":"F \u2013 D"}],"stops":["map@c","map@d"],"ends":["map@c","map@d"]}]
            """.Trim(), go.GetProperty("inputs").GetRawText());
    }

    [Fact]
    public void Steps_that_cannot_reach_an_end_in_time_are_left_out()
    {
        // only two links long: D is out of reach, so E and F lead nowhere
        var game = Compile(Def(ToTown.Replace("\"max\": 4", "\"max\": 2")));
        using var state = Start(game);
        var input = GameEngine.GetLegalActions(game, state.RootElement, "p1").Single(a => a.Type == "go").Inputs!.Single();
        Assert.Equal(["map@~ab", "map@~bc"], input.Route!.Steps.Select(s => s.Link));
        Assert.Equal(["map@c"], input.Route.Ends);
        Assert.Equal("map@a", input.Route.From);
        Assert.Equal(2, input.Max);
    }

    [Fact]
    public void An_action_is_listed_only_when_some_route_passes_its_requirements()
    {
        var game = Compile(Def(Plain, require: "last(trail(space(map, \"a\"), path)).id == \"f\""));
        using var state = Start(game);
        Assert.Contains(GameEngine.GetLegalActions(game, state.RootElement, "p1"), a => a.Type == "go");

        game = Compile(Def(Plain, require: "count(path) > 3"));
        using var none = Start(game);
        Assert.DoesNotContain(GameEngine.GetLegalActions(game, none.RootElement, "p1"), a => a.Type == "go");

        // no usable link at all from the start
        game = Compile(Def(Plain.Replace("l => l.built", "l => false")));
        using var cut = Start(game);
        Assert.DoesNotContain(GameEngine.GetLegalActions(game, cut.RootElement, "p1"), a => a.Type == "go");
    }

    [Fact]
    public void At_the_search_bound_the_action_is_still_listed_and_a_sent_route_is_still_judged_exactly()
    {
        var game = Compile(Def(Plain, require: "last(trail(space(map, \"a\"), path)).id == \"f\""));
        using var state = Start(game);
        var tight = EngineLimits.Default with { MaxSearchSteps = 2 };
        // two search steps cannot reach F: it is not proven that no route passes, so the action stays on offer
        var listed = GameEngine.ListLegalActions(game, state.RootElement, "p1", tight);
        Assert.Contains(listed.Actions, a => a.Type == "go");
        // and the route itself is checked by walking it, not by searching
        Assert.Null(GameEngine.Apply(game, state.RootElement, "p1", Action("go", new { path = Keys("ab", "be", "ef") }), tight).Rejection);
        Assert.Equal("Not that way.", GameEngine.Apply(game, state.RootElement, "p1", Action("go", new { path = Keys("ab", "be") }), tight).Rejection);
    }

    [Fact]
    public void The_same_state_gives_the_same_steps_every_time()
    {
        var game = Compile(Def(ToTown));
        using var state = Start(game);
        using var first = GameEngine.Project(game, state.RootElement, "p1");
        using var second = GameEngine.Project(game, state.RootElement, "p1");
        Assert.Equal(first.RootElement.GetRawText(), second.RootElement.GetRawText());
    }

    [Fact]
    public void Bots_build_routes_that_are_accepted()
    {
        var d = Def(ToTown, effect: "r = count(path); me.score += 1;");
        d["rules"] = JsonNode.Parse("""[ { "id": "end", "on": "always", "if": "any(players, p => p.score >= 5)", "do": "endGame(filter(players, p => p.score >= 5));" } ]""");
        var game = Compile(d);
        var report = GameEngine.Simulate(game, 2, 30, 11, CancellationToken.None);
        Assert.Equal(30, report.Completed);
        Assert.Empty(report.RuleErrors);
        var again = GameEngine.Simulate(game, 2, 30, 11, CancellationToken.None);
        Assert.Equal(report.AverageActions, again.AverageActions);
        Assert.Equal(report.FirstGameLog, again.FirstGameLog);
    }

    [Fact]
    public void A_route_with_nowhere_to_start_offers_nothing()
    {
        var game = Compile(Def(Plain.Replace("space(map, \\\"a\\\")", "spaceOf(first(box))")));
        var state = Start(game);
        Assert.DoesNotContain(GameEngine.GetLegalActions(game, state.RootElement, "p1"), a => a.Type == "go");
        Assert.Equal("There is no route to choose for 'path'.", Do(game, ref state, "p1", "go", new { path = Keys("ab") }).Rejection);
    }

    // ---- definition ----

    [Fact]
    public void The_normalized_form_keeps_the_route_slots_in_a_fixed_order_and_loads_again_to_the_same_thing()
    {
        var first = Validate(Def(ToTown.Replace("\"max\": 4,", "\"max\": 4, \"revisit\": true, \"min\": 2,")));
        Assert.True(first.IsValid);
        var param = first.Normalized!.RootElement.GetProperty("actions")[2].GetProperty("params")[0];
        Assert.Equal("order", param.GetProperty("kind").GetString());
        Assert.Equal(["name", "label", "kind", "start", "min", "max", "via", "stop", "end", "revisit"], param.EnumerateObject().Select(p => p.Name));
        var second = Validate(first.Normalized.RootElement.GetRawText());
        Assert.Equal(first.Normalized.RootElement.GetRawText(), second.Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void The_validator_explains_a_badly_written_route()
    {
        Assert.Equal("actions[2].params[0].from: 'from' is required.",
            Diagnose(Def("""{ "name": "path", "kind": "order" }""")));
        Assert.Equal("actions[2].params[0].via: 'via' is a test written as a lambda, like l => l.built.",
            Diagnose(Def("""{ "name": "path", "kind": "order", "start": "space(map, \"a\")", "via": "true" }""")));
        Assert.Equal("actions[2].params[0].stop: 'stop' only applies to an order with a 'start' and is ignored.",
            Diagnose(Def("""{ "name": "path", "from": "spaces(map)", "stop": "s => true" }""", effect: "r = path;"), "warning"));
        Assert.Contains("Unknown name 'nope'", Diagnose(Def("""{ "name": "path", "kind": "order", "start": "space(map, \"a\")", "end": "s => nope" }""")));
    }

    [Fact]
    public void A_question_can_ask_for_a_route()
    {
        var d = Def(Plain);
        d["prompts"] = JsonNode.Parse("""
            [ { "id": "where", "text": "\"Which way?\"", "order": { "start": "space(map, \"a\")", "max": 2 }, "do": "r = map(picked, l => l.id);" } ]
            """);
        d["actions"]![0]!["effect"] = "prompt(me, \"where\");";
        var game = Compile(d);
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "noop").Rejection);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var asked = view.RootElement.GetProperty("prompts")[0];
        Assert.Equal("order", asked.GetProperty("inputs")[0].GetProperty("kind").GetString());
        Assert.Equal("map@a", asked.GetProperty("inputs")[0].GetProperty("from").GetString());
        var id = asked.GetProperty("id").GetString();
        Assert.Null(Do(game, ref state, "p1", "$answer", new { prompt = id, picked = Keys("ab", "bc") }).Rejection);
        Assert.Equal("[\"ab\",\"bc\"]", GlobalVar(state, "r").GetRawText());
    }
}
