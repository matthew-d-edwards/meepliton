using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

public class RuntimeTests
{
    private static JsonDocument NewGame(string example, int players, ulong seed) =>
        GameEngine.CreateInitialState(Example(example), Players(players), seed);

    // ---- determinism ----

    [Fact]
    public void Same_seed_and_actions_give_byte_identical_state()
    {
        var game = Example("euchre");
        var runs = new List<List<string>>();
        for (var run = 0; run < 2; run++)
        {
            var state = NewGame("euchre", 4, 42);
            var trace = new List<string> { state.RootElement.GetRawText() };
            for (var step = 0; step < 60; step++)
            {
                var actor = Actor(game, state);
                var legal = GameEngine.GetLegalActions(game, state.RootElement, actor);
                var pick = legal[step % legal.Count];
                var result = GameEngine.Apply(game, state.RootElement, actor, Action(pick.Type, pick.Params));
                Assert.NotNull(result.NewState);
                state = result.NewState!;
                trace.Add(state.RootElement.GetRawText());
            }
            runs.Add(trace);
        }
        Assert.Equal(runs[0], runs[1]);
    }

    [Fact]
    public void Different_seeds_deal_differently()
    {
        using var a = NewGame("euchre", 4, 1);
        using var b = NewGame("euchre", 4, 2);
        Assert.NotEqual(Zone(a, "hand|p1"), Zone(b, "hand|p1"));
    }

    [Fact]
    public void Golden_deal_for_a_fixed_seed()
    {
        // Pins SplitMix64 + Fisher-Yates + dealing order. The expected hand was computed by an independent
        // Python implementation of the same algorithm (see the format reference, section 2).
        using var s = NewGame("crazy-eights", 2, 20240601);
        Assert.Equal("c21,c28,c38,c40,c12,c9,c31", string.Join(",", Zone(s, "hand|p1")));
    }

    [Fact]
    public void State_has_the_documented_shape_and_stable_key_order()
    {
        using var s = NewGame("crazy-eights", 2, 5);
        var keys = s.RootElement.EnumerateObject().Select(p => p.Name).ToArray();
        Assert.Equal(new[] { "engine", "definition", "players", "phase", "stack", "current", "order", "teams", "zones", "vars", "pieces", "watched", "submissions", "rng", "log", "turn", "result" }, keys);
        Assert.Equal("5", s.RootElement.GetProperty("rng").GetProperty("seed").GetString());
        Assert.Equal(JsonValueKind.Null, s.RootElement.GetProperty("result").ValueKind);
    }

    [Fact]
    public void LoadFromState_returns_the_pinned_definition_and_is_cached()
    {
        using var s = NewGame("euchre", 4, 3);
        var a = GameEngine.LoadFromState(s.RootElement);
        var b = GameEngine.LoadFromState(s.RootElement);
        Assert.Same(a, b);
        Assert.Equal("Euchre", a.Name);
        Assert.Equal(Example("euchre").ContentHash, a.ContentHash);
    }

    [Fact]
    public void Normalizing_twice_changes_nothing()
    {
        foreach (var (id, json) in ExampleDefinitions.Games)
        {
            var first = Validate(json).Normalized!.RootElement.GetRawText();
            var second = Validate(first).Normalized!.RootElement.GetRawText();
            Assert.Equal(first, second);
        }
    }

    // ---- limits ----

    [Fact]
    public void A_heavy_loop_is_rejected_with_a_limit_message_and_state_is_unchanged()
    {
        var d = MinimalDefinition();
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "x", "scope": "shared", "initial": 0 }"""));
        d["actions"]![0]!["effect"] = "x = 1; foreach (i in range(1, 1000)) { foreach (j in range(1, 1000)) { x += 1; } }";
        var game = Validate(d).Game!;
        using var state = GameEngine.CreateInitialState(game, Players(1), 1);
        var before = state.RootElement.GetRawText();
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
        Assert.Null(result.NewState);
        Assert.Contains("limit", result.Rejection!, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(before, state.RootElement.GetRawText());
    }

    [Fact]
    public void Limits_can_be_tightened_by_the_caller()
    {
        var game = Example("crazy-eights");
        using var state = NewGame("crazy-eights", 2, 9);
        var actor = Current(state);
        var legal = GameEngine.GetLegalActions(game, state.RootElement, actor)[0];
        var result = GameEngine.Apply(game, state.RootElement, actor, Action(legal.Type, legal.Params), new EngineLimits { MaxSteps = 5 });
        Assert.Contains("limit", result.Rejection!, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void State_size_limit_rejects_the_action()
    {
        var game = Example("crazy-eights");
        using var state = NewGame("crazy-eights", 2, 9);
        var actor = Current(state);
        var legal = GameEngine.GetLegalActions(game, state.RootElement, actor)[0];
        var result = GameEngine.Apply(game, state.RootElement, actor, Action(legal.Type, legal.Params), new EngineLimits { MaxStateBytes = 100 });
        Assert.Contains("larger", result.Rejection!);
    }

    [Fact]
    public void A_phase_goto_cycle_hits_the_phase_chain_limit()
    {
        var d = MinimalDefinition();
        d["phases"] = JsonNode.Parse("""
            [ { "id": "a", "rules": [ { "on": "entered", "do": "goto(\"b\");" } ] },
              { "id": "b", "rules": [ { "on": "entered", "do": "goto(\"a\");" } ] } ]
            """);
        d["actions"] = new JsonArray();
        var v = Validate(d);
        Assert.True(v.IsValid, string.Join("; ", v.Diagnostics.Select(x => x.Message)));
        var e = Assert.Throws<InvalidOperationException>(() => GameEngine.CreateInitialState(v.Game!, Players(1), 1));
        Assert.Contains("phase changes", e.Message);
        var report = GameEngine.Simulate(v.Game!, 1, 3, 1, CancellationToken.None);
        Assert.Equal(3, report.LimitHits);
    }

    [Fact]
    public void A_rule_error_rejects_and_leaves_state_unchanged()
    {
        var d = MinimalDefinition();
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "x", "scope": "shared", "initial": 0 }"""));
        d["actions"]![0]!["effect"] = "x = 5; x = 1 / 0;";
        var game = Validate(d).Game!;
        using var state = GameEngine.CreateInitialState(game, Players(1), 1);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
        Assert.Null(result.NewState);
        Assert.Contains("Division by zero", result.Rejection);
    }

    // ---- apply envelope ----

    [Fact]
    public void Bad_envelopes_and_actors_are_rejected_not_thrown()
    {
        var game = Example("crazy-eights");
        using var state = NewGame("crazy-eights", 2, 9);
        foreach (var bad in new[] { "[]", "\"x\"", "{}", "{\"type\":5}", "{\"type\":\"playCard\",\"params\":[1]}", "{\"type\":\"playCard\",\"params\":{\"card\":{\"a\":1}}}" })
        {
            using var doc = JsonDocument.Parse(bad);
            Assert.NotNull(GameEngine.Apply(game, state.RootElement, "p1", doc.RootElement).Rejection);
        }
        Assert.Contains("Unknown action", Apply(game, state, "p1", "nope").Rejection);
        Assert.Contains("not a player", Apply(game, state, "ghost", "pass").Rejection);
        Assert.Contains("turn", Apply(game, state, "p2", "pass").Rejection);
        Assert.Contains("Choose", Apply(game, state, "p1", "playCard").Rejection);
        Assert.Contains("not a valid choice", Apply(game, state, "p1", "playCard", new { card = "c9999" }).Rejection);
    }

    private static ApplyResult Apply(CompiledGame g, JsonDocument s, string p, string type, object? args = null) =>
        GameEngine.Apply(g, s.RootElement, p, Action(type, args));

    [Fact]
    public void Malformed_state_is_rejected_not_thrown()
    {
        var game = Example("crazy-eights");
        using var doc = JsonDocument.Parse("{\"engine\":1}");
        Assert.NotNull(GameEngine.Apply(game, doc.RootElement, "p1", Action("pass")).Rejection);
    }

    [Fact]
    public void Wrong_player_counts_are_rejected()
    {
        Assert.Throws<ArgumentException>(() => GameEngine.CreateInitialState(Example("euchre"), Players(3), 1));
        Assert.Throws<ArgumentException>(() => GameEngine.CreateInitialState(Example("crazy-eights"), Players(6), 1));
        Assert.Throws<ArgumentException>(() => GameEngine.CreateInitialState(Example("crazy-eights"), [new EnginePlayer("c3", "X", 0), new EnginePlayer("b", "Y", 1)], 1));
    }

    // ---- visibility ----

    [Fact]
    public void Projection_never_leaks_other_hands_the_deck_the_definition_or_the_rng()
    {
        foreach (var example in new[] { ("euchre", 4), ("crazy-eights", 3) })
        {
            var game = Example(example.Item1);
            using var state = NewGame(example.Item1, example.Item2, 11);
            using var view = GameEngine.Project(game, state.RootElement, "p1");
            var json = view.RootElement.GetRawText();

            Assert.DoesNotContain("definition", json);
            Assert.DoesNotContain("rng", json);
            Assert.DoesNotContain("seed", json);
            Assert.DoesNotContain("counter", json);

            var hidden = new List<string>();
            foreach (var p in Players(example.Item2).Skip(1)) hidden.AddRange(Zone(state, $"hand|{p.Id}"));
            hidden.AddRange(Zone(state, "deck"));
            foreach (var id in hidden) Assert.DoesNotContain($"\"{id}\"", json);

            var zones = view.RootElement.GetProperty("zones").EnumerateArray().ToList();
            var mine = zones.Single(z => z.GetProperty("key").GetString() == "hand|p1");
            Assert.Equal(Zone(state, "hand|p1").Length, mine.GetProperty("cards").GetArrayLength());
            var theirs = zones.Single(z => z.GetProperty("key").GetString() == "hand|p2");
            Assert.Equal(JsonValueKind.Null, theirs.GetProperty("cards").ValueKind);
            Assert.Equal(Zone(state, "hand|p2").Length, theirs.GetProperty("count").GetInt32());
            var deck = zones.Single(z => z.GetProperty("key").GetString() == "deck");
            Assert.Equal(JsonValueKind.Null, deck.GetProperty("cards").ValueKind);
            Assert.Equal(Zone(state, "deck").Length, deck.GetProperty("count").GetInt32());
        }
    }

    [Fact]
    public void Top_visibility_shows_only_the_top_card_and_spectators_see_no_hands()
    {
        var game = Example("crazy-eights");
        using var state = NewGame("crazy-eights", 2, 11);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var discard = view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "discard");
        Assert.Equal(1, discard.GetProperty("cards").GetArrayLength());

        using var spectator = GameEngine.Project(game, state.RootElement, "nobody");
        Assert.All(spectator.RootElement.GetProperty("zones").EnumerateArray().Where(z => z.GetProperty("id").GetString() == "hand"),
            z => Assert.Equal(JsonValueKind.Null, z.GetProperty("cards").ValueKind));
        Assert.Equal(0, spectator.RootElement.GetProperty("legalActions").GetArrayLength());
    }

    [Fact]
    public void Projection_has_the_documented_shape()
    {
        var game = Example("euchre");
        using var state = NewGame("euchre", 4, 11);
        var me = Current(state);
        using var view = GameEngine.Project(game, state.RootElement, me);
        var root = view.RootElement;
        Assert.Equal(new[] { "engine", "name", "phase", "phaseLabel", "prompt", "currentPlayerId", "activePlayerIds", "mode", "submittedPlayerIds", "status", "players", "globals", "zones", "boards", "style", "table", "legalActions", "prompts", "waitingOn", "mySubmission", "log", "result" },
            root.EnumerateObject().Select(p => p.Name).ToArray());
        Assert.Equal("bid1", root.GetProperty("phase").GetString());
        Assert.Equal(me, root.GetProperty("currentPlayerId").GetString());
        Assert.Contains("Trump:", root.GetProperty("status").GetString());
        var player = root.GetProperty("players")[1];
        Assert.Equal(1, player.GetProperty("team").GetInt32());
        Assert.Equal(new[] { "score", "tricks" }, player.GetProperty("vars").EnumerateArray().Select(v => v.GetProperty("id").GetString()).ToArray());
        Assert.Equal(0, root.GetProperty("globals").GetArrayLength());
        var card = root.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("key").GetString() == $"hand|{me}").GetProperty("cards")[0];
        Assert.Equal(new[] { "id", "label", "color", "image", "outline", "aspect", "rotation", "props" }, card.EnumerateObject().Select(p => p.Name).ToArray());
        var legal = root.GetProperty("legalActions")[0];
        Assert.Equal(new[] { "type", "label", "params", "paramLabels" }, legal.EnumerateObject().Select(p => p.Name).ToArray());
    }

    // ---- legal actions agree with Apply ----

    [Theory]
    [InlineData("crazy-eights", 3, 52)]
    [InlineData("euchre", 4, 24)]
    public void Legal_actions_are_exactly_what_Apply_accepts(string example, int players, int components)
    {
        var game = Example(example);
        var state = NewGame(example, players, 77);
        for (var step = 0; step < 120 && !state.RootElement.GetProperty("result").ValueKind.Equals(JsonValueKind.Object); step++)
        {
            var actor = Actor(game, state);
            var legal = GameEngine.GetLegalActions(game, state.RootElement, actor);
            Assert.NotEmpty(legal);
            foreach (var a in legal)
                Assert.NotNull(GameEngine.Apply(game, state.RootElement, actor, Action(a.Type, a.Params)).NewState);

            // Every single-card action not listed must be rejected.
            foreach (var type in new[] { "playCard" })
            {
                var listed = legal.Where(a => a.Type == type).Select(a => a.Params["card"].GetString()).ToHashSet();
                for (var i = 1; i <= components; i++)
                {
                    var id = $"c{i}";
                    if (listed.Contains(id)) continue;
                    var r = GameEngine.Apply(game, state.RootElement, actor, Action(type, new { card = id }));
                    Assert.Null(r.NewState);
                }
            }

            // Nobody else may act in a single-active-player phase.
            var other = Players(players).First(p => p.Id != actor).Id;
            Assert.Empty(GameEngine.GetLegalActions(game, state.RootElement, other));

            var pick = legal[(step * 7) % legal.Count];
            state = GameEngine.Apply(game, state.RootElement, actor, Action(pick.Type, pick.Params)).NewState!;
        }
    }

    [Fact]
    public void Illegal_actions_are_rejected_with_the_rule_message()
    {
        var game = Example("euchre");
        var state = NewGame("euchre", 4, 3);
        state = Edit(state, s =>
        {
            Arrange(s, "deck", ("hand|p1", ["c12", "c13"]), ("hand|p2", ["c15", "c19"]), ("hand|p3", ["c1", "c2"]), ("hand|p4", ["c20", "c21"]));
            s["phase"] = "play";
            s["current"] = "p1";
            SetGlobal(s, "trump", "hearts");
            SetGlobal(s, "maker", "p1");
            SetGlobal(s, "dealer", "p4");
            SetGlobal(s, "led", "");
        });
        Assert.Contains("turn", Apply(game, state, "p2", "playCard", new { card = "c15" }).Rejection);
        Assert.Contains("not a valid choice", Apply(game, state, "p1", "playCard", new { card = "c15" }).Rejection);
        Assert.Contains("isn't available", Apply(game, state, "p1", "orderUp").Rejection);
    }
}
