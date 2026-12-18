using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 31: actions a phase lets players take when it is not their turn.</summary>
public class SideMoveTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static CompiledGame Freight(string meta = "\"undo\": \"turn\"", string phaseExtra = "", string offerExtra = "") =>
        Compile(FreightGame.Definition(meta, phaseExtra, offerExtra));

    private static JsonElement View(CompiledGame g, JsonDocument s, string p) => PromptTests.View(g, s, p);

    private static readonly object OneWoodForOneClay = new { mine = new { wood = 1 }, theirs = new { clay = 1 } };

    private static bool CanUndo(CompiledGame game, JsonDocument state, string player)
    {
        var undo = View(game, state, player).GetProperty("undo");
        return undo.ValueKind == JsonValueKind.Object && undo.GetProperty("available").GetBoolean();
    }

    [Fact]
    public void A_player_whose_turn_it_is_not_is_offered_the_side_actions_and_nothing_else()
    {
        var game = Freight();
        using var state = Start(game, 3);
        Assert.Equal(["build", "pass"], PromptTests.LegalTypes(game, state, "p1").Distinct());
        Assert.Equal(["offer"], PromptTests.LegalTypes(game, state, "p2"));
        Assert.Equal(["offer"], PromptTests.LegalTypes(game, state, "p3"));
        Assert.All(GameEngine.GetLegalActions(game, state.RootElement, "p1"), a => Assert.False(a.Also));
        Assert.All(GameEngine.GetLegalActions(game, state.RootElement, "p2"), a => Assert.True(a.Also));

        var offer = View(game, state, "p2").GetProperty("legalActions")[0];
        Assert.Equal(["type", "label", "params", "paramLabels", "inputs", "also"], offer.EnumerateObject().Select(p => p.Name));
        Assert.True(offer.GetProperty("also").GetBoolean());
        Assert.All(View(game, state, "p1").GetProperty("legalActions").EnumerateArray(), a => Assert.False(a.TryGetProperty("also", out _)));
    }

    [Fact]
    public void A_side_move_runs_in_full_and_does_not_change_whose_turn_it_is()
    {
        var game = Freight();
        var state = Start(game, 3);
        var turn = state.RootElement.GetProperty("turn").GetInt64();
        Assert.Null(Do(game, ref state, "p3", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal("p1", Current(state));
        Assert.Equal("p3", GlobalVar(state, "offerBy").GetString());
        Assert.Equal(turn + 1, state.RootElement.GetProperty("turn").GetInt64());
        // the requirement of the action holds for the side player like for anybody
        Assert.Equal("There is already an offer.", Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal([], PromptTests.LegalTypes(game, state, "p2"));
        Assert.Contains("accept", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void Other_actions_stay_closed_to_a_player_whose_turn_it_is_not_and_side_actions_to_the_player_to_move()
    {
        var game = Freight();
        var state = Start(game, 3);
        Assert.Equal("It's not your turn.", Do(game, ref state, "p2", "pass").Rejection);
        Assert.Equal("That action isn't available right now.", Do(game, ref state, "p1", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal("Unknown action 'nope'.", Do(game, ref state, "p2", "nope").Rejection);
        Assert.False(CanUndo(game, state, "p2"));
        Assert.False(Do(game, ref state, "p2", "$undo").Accepted);
    }

    [Fact]
    public void Who_says_which_of_the_waiting_players_may_act_and_never_names_the_player_to_move()
    {
        var d = FreightGame.Definition();
        d["phases"]![0]!["also"] = JsonNode.Parse("""[ { "who": "[next(current), current]", "actions": ["offer"] } ]""");
        var game = Compile(d);
        var state = Start(game, 3);
        Assert.Equal(["offer"], PromptTests.LegalTypes(game, state, "p2"));
        Assert.Equal([], PromptTests.LegalTypes(game, state, "p3"));
        Assert.DoesNotContain("offer", PromptTests.LegalTypes(game, state, "p1"));
        Assert.Equal("It's not your turn.", Do(game, ref state, "p3", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal("That action isn't available right now.", Do(game, ref state, "p1", "offer", OneWoodForOneClay).Rejection);
        Assert.Null(Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
    }

    [Fact]
    public void A_side_move_ends_what_the_player_to_move_could_take_back_and_gives_the_side_player_nothing_to_take_back()
    {
        var game = Freight();
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~ab", pay = new { wood = 2 } }).Rejection);
        Assert.True(CanUndo(game, state, "p1"));

        Assert.Null(Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
        Assert.False(CanUndo(game, state, "p1"));
        Assert.False(CanUndo(game, state, "p2"));
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.False(Do(game, ref state, "p2", "$undo").Accepted);

        // what comes after can be taken back again, one step and no further
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~bc", pay = new { clay = 2 } }).Rejection);
        Assert.Equal(1, View(game, state, "p1").GetProperty("undo").GetProperty("steps").GetInt32());
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal("p2", GlobalVar(state, "offerBy").GetString());
        Assert.False(CanUndo(game, state, "p1"));
    }

    [Fact]
    public void A_side_move_made_first_does_not_stop_the_player_to_move_from_taking_back_what_they_do_next()
    {
        var game = Freight();
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p3", "offer", OneWoodForOneClay).Rejection);
        Assert.False(state.RootElement.TryGetProperty("undo", out var kept) && kept.ValueKind == JsonValueKind.Object);
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~ab", pay = new { wood = 2 } }).Rejection);
        Assert.True(CanUndo(game, state, "p1"));
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal("p3", GlobalVar(state, "offerBy").GetString());
        Assert.Empty(Zone(state, "bank"));
    }

    [Fact]
    public void Goods_swap_between_two_hidden_hands_and_a_third_player_learns_nothing_but_the_offer()
    {
        var game = Freight();
        var state = Start(game, 3);
        var p1 = Zone(state, "hand|p1");
        var p2 = Zone(state, "hand|p2");
        Assert.Null(Do(game, ref state, "p2", "offer", new { mine = new { wood = 2 }, theirs = new { clay = 1, reed = 1 } }).Rejection);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("accept"), T0, trace: true);
        Assert.Null(result.Rejection);
        state = result.NewState!;

        Assert.Equal((4, 1, 1), FreightGame.Hand(game, state, "p1"));
        Assert.Equal((0, 3, 3), FreightGame.Hand(game, state, "p2"));
        Assert.Equal((2, 2, 2), FreightGame.Hand(game, state, "p3"));
        Assert.Equal(1, GlobalVar(state, "swaps").GetInt32());
        Assert.Equal("p1", Current(state));

        // Nobody else's view names a piece of either hand, before or after, and the trace of the swap names none at all.
        var moved = p1.Concat(p2).Select(id => "\"" + id + "\"").ToArray();
        var third = View(game, state, "p3").GetRawText();
        Assert.All(moved, id => Assert.DoesNotContain(id, third));
        var giver = View(game, state, "p2").GetRawText();
        Assert.All(Zone(state, "hand|p1").Select(id => "\"" + id + "\""), id => Assert.DoesNotContain(id, giver));
        var trace = string.Join("\n", result.Trace!.Select(t => t.Text));
        Assert.All(p1.Concat(p2), id => Assert.DoesNotMatch($@"\b{id}\b", trace));

        // Taking from another player's hidden hand is not something to take back.
        Assert.False(CanUndo(game, state, "p1"));
    }

    [Fact]
    public void A_side_move_whose_pick_is_gone_says_it_came_too_late()
    {
        var d = FreightGame.Definition();
        d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "claim", "params": [ { "name": "track", "from": "filter(links(map), l => l.owner == null)" } ], "effect": "track.owner = me;" }"""));
        d["phases"]![0]!["also"] = JsonNode.Parse("""[ { "actions": ["offer"] }, { "who": "opponents(current)", "actions": ["claim", "offer"] } ]""");
        var game = Compile(d);
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p2", "claim", new { track = "map@~ab" }).Rejection);
        Assert.Equal("Too late — that is no longer available.", Do(game, ref state, "p3", "claim", new { track = "map@~ab" }).Rejection);
    }

    [Fact]
    public void A_side_move_does_not_start_the_clock_of_the_phase_again()
    {
        var game = Freight(phaseExtra: """  "timeLimit": "20", "rules": [ { "on": "timeout", "do": "turns += 1; current = next(current);" } ], """);
        var state = GameEngine.CreateInitialState(game, Players(3), 1, T0);
        Assert.Equal("2030-01-01T00:00:20.000Z", View(game, state, "p1").GetProperty("phaseDueAt").GetString());
        var result = GameEngine.Apply(game, state.RootElement, "p2", Action("offer", OneWoodForOneClay), T0.AddSeconds(8));
        Assert.Null(result.Rejection);
        Assert.Equal("2030-01-01T00:00:20.000Z", View(game, result.NewState!, "p1").GetProperty("phaseDueAt").GetString());
    }

    [Fact]
    public void With_manual_end_of_turn_the_player_to_move_keeps_it_and_nobody_moves_on_the_side_while_the_turn_waits_to_be_ended()
    {
        var game = Freight(phaseExtra: "\"endTurn\": \"manual\",");
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal("p2", GlobalVar(state, "offerBy").GetString());
        Assert.DoesNotContain("$endTurn", PromptTests.LegalTypes(game, state, "p2"));

        Assert.Null(Do(game, ref state, "p1", "pass").Rejection);
        Assert.Equal("p1", Current(state));
        Assert.Equal(["$answer:end"], PromptTests.LegalTypes(game, state, "p1"));
        Assert.Equal("Waiting for Player 1 to answer.", Do(game, ref state, "p3", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal([], PromptTests.LegalTypes(game, state, "p3"));
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "end" }).Accepted);
        Assert.Equal("p2", Current(state));
        Assert.Equal(["offer"], PromptTests.LegalTypes(game, state, "p3"));
    }

    [Fact]
    public void A_side_player_is_never_asked_whether_to_end_a_turn_that_is_not_theirs()
    {
        var game = Freight("\"confirm\": \"last\"");
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal("p2", GlobalVar(state, "offerBy").GetString());
        Assert.False(View(game, state, "p2").TryGetProperty("prompts", out var open) && open.GetArrayLength() > 0);
        // the player to move is still asked about the move that ends their turn
        Assert.Null(Do(game, ref state, "p1", "pass").Rejection);
        Assert.Equal("p1", Current(state));
        Assert.Equal("$confirm", View(game, state, "p1").GetProperty("prompts")[0].GetProperty("promptId").GetString());
    }

    [Fact]
    public void A_question_from_a_side_move_goes_to_the_player_who_made_it()
    {
        var game = Freight(offerExtra: "\"confirm\": \"\\\"Offer this?\\\"\",");
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
        Assert.Equal(JsonValueKind.Null, GlobalVar(state, "offerBy").ValueKind);
        Assert.Equal("Offer this?", View(game, state, "p2").GetProperty("prompts")[0].GetProperty("text").GetString());
        Assert.Empty(View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Empty(View(game, state, "p3").GetProperty("prompts").EnumerateArray());
        Assert.Equal("Waiting for Player 2 to answer.", Do(game, ref state, "p3", "offer", OneWoodForOneClay).Rejection);

        var id = PromptTests.OpenPromptId(game, state, "p2");
        Assert.Null(Do(game, ref state, "p2", "$answer", new { prompt = id, choice = "yes" }).Rejection);
        Assert.Equal("p2", GlobalVar(state, "offerBy").GetString());
        Assert.Equal("p1", Current(state));
    }

    [Fact]
    public void The_validator_explains_a_badly_written_side_entry()
    {
        JsonObject With(string side, string extra = "")
        {
            var d = FreightGame.Definition(phaseExtra: extra);
            d["phases"]![0]!["also"] = JsonNode.Parse(side);
            return d;
        }
        Assert.Equal("phases[0].also[0].actions: Unknown action 'nope'.", Diagnose(With("""[ { "actions": ["nope"] } ]""")));
        Assert.Contains("'also' must be a list", Diagnose(With("""{ "actions": ["offer"] }""")));
        Assert.Contains("'me' cannot be used in a side move's 'who'", Diagnose(With("""[ { "who": "[me]", "actions": ["offer"] } ]""")));
        Assert.Contains("simultaneous", Diagnose(With("""[ { "actions": ["offer"] } ]""", "\"mode\": \"simultaneous\", \"active\": \"all\",")));
        Assert.Contains("could hold the game up", Diagnose(FreightGame.Definition(offerExtra: "\"confirm\": \"\\\"Offer this?\\\"\","), "warning"));
        // an action used only on the side is not reported as unused
        Assert.Null(Diagnose(FreightGame.Definition(), "warning"));
    }

    [Fact]
    public void The_normalized_form_writes_side_as_a_list_after_endTurn_and_loads_again_to_the_same_thing()
    {
        var first = Validate(FreightGame.Definition(phaseExtra: "\"endTurn\": \"manual\","));
        Assert.True(first.IsValid);
        var phase = first.Normalized!.RootElement.GetProperty("phases")[0];
        var names = phase.EnumerateObject().Select(p => p.Name).ToList();
        Assert.Equal(names.IndexOf("endTurn") + 1, names.IndexOf("also"));
        Assert.Equal(names.IndexOf("also") + 1, names.IndexOf("actions"));
        Assert.Equal("""[{"actions":["offer"]}]""", phase.GetProperty("also").GetRawText());
        var second = Validate(first.Normalized.RootElement.GetRawText());
        Assert.Equal(first.Normalized.RootElement.GetRawText(), second.Normalized!.RootElement.GetRawText());
        Assert.Equal(first.Game!.ContentHash, second.Game!.ContentHash);

        var d = FreightGame.Definition();
        d["phases"]![0]!["also"] = JsonNode.Parse("""[ { "who": "opponents(current)", "actions": ["offer"] } ]""");
        var entry = Validate(d).Normalized!.RootElement.GetProperty("phases")[0].GetProperty("also")[0];
        Assert.Equal(["who", "actions"], entry.EnumerateObject().Select(p => p.Name));
    }

    [Fact]
    public void Explain_says_what_a_waiting_player_may_do_on_the_side()
    {
        var game = Freight();
        using var state = Start(game, 3);
        var forSide = GameEngine.Explain(game, state.RootElement, "p2");
        Assert.Contains(forSide, e => e.Action == "offer" && e.Available);
        Assert.Contains(forSide, e => e.Action == "build" && !e.Available);
    }

    // ---- the whole game ----

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void A_scripted_game_builds_trades_and_delivers_and_every_link_pays_its_owner(int players)
    {
        var game = Freight();
        var state = Start(game, players);
        // p1 builds A-B, p2 builds B-C: the way from A to the town C belongs to two players
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~ab", pay = new { wood = 2 } }).Rejection);
        Assert.Equal("'Route' cannot finish at B.", Do(game, ref state, "p1", "deliver", new { path = new[] { "map@~ab" } }).Rejection);
        Assert.DoesNotContain("deliver", PromptTests.LegalTypes(game, state, "p1"));
        Assert.Null(Do(game, ref state, "p1", "pass").Rejection);
        Assert.Null(Do(game, ref state, "p2", "build", new { track = "map@~bc", pay = new { clay = 1, reed = 1 } }).Rejection);

        // p1, waiting, offers p2 a swap; p2 takes it
        Assert.Null(Do(game, ref state, "p1", "offer", new { mine = new { clay = 1 }, theirs = new { wood = 1 } }).Rejection);
        Assert.Equal("p2", Current(state));
        Assert.Null(Do(game, ref state, "p2", "accept").Rejection);
        Assert.Equal((1, 2, 1), FreightGame.Hand(game, state, "p2"));
        Assert.Equal(5, Zone(state, "hand|p1").Length); // six, less two paid, plus one drawn; the swap is one for one
        Assert.Equal(1, GlobalVar(state, "swaps").GetInt32());

        // p2 delivers along both links: one point to each owner, two for the delivery
        Assert.Contains("deliver", PromptTests.LegalTypes(game, state, "p2"));
        Assert.Null(Do(game, ref state, "p2", "deliver", new { path = new[] { "map@~ab", "map@~bc" } }).Rejection);
        Assert.Equal("[\"ab\",\"bc\"]", GlobalVar(state, "delivered").GetRawText());
        Assert.Equal(1, PlayerVar(state, "p1", "score").GetInt32());
        Assert.Equal(3, PlayerVar(state, "p2", "score").GetInt32());
        for (var i = 3; i <= players; i++) Assert.Equal(0, PlayerVar(state, "p" + i, "score").GetInt32());

        // keep delivering to the end of the game
        var last = Do(game, ref state, "p2", "deliver", new { path = new[] { "map@~ab", "map@~bc" } });
        last = Do(game, ref state, "p2", "deliver", new { path = new[] { "map@~ab", "map@~bc" } });
        Assert.True(last.GameOver);
        Assert.Equal(["p2"], last.Winners);
        Assert.Equal("The game is over.", Do(game, ref state, "p1", "offer", OneWoodForOneClay).Rejection);
        for (var i = 1; i <= players; i++) Assert.Equal([], PromptTests.LegalTypes(game, state, "p" + i));
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void Bots_play_the_game_to_the_end_with_side_moves_and_the_same_seed_plays_the_same_games(int players)
    {
        var game = Freight();
        var report = GameEngine.Simulate(game, players, 40, 7, CancellationToken.None);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(40, report.Completed);
        Assert.Equal(0, report.DeadEnds);
        Assert.Equal(0, report.LimitHits);
        var log = string.Join("\n", report.FirstGameLog ?? []);
        var again = GameEngine.Simulate(game, players, 40, 7, CancellationToken.None);
        Assert.Equal(report.AverageActions, again.AverageActions);
        Assert.Equal(report.WinsBySeat, again.WinsBySeat);
        Assert.Equal(log, string.Join("\n", again.FirstGameLog ?? []));
        var other = GameEngine.Simulate(game, players, 40, 8, CancellationToken.None);
        Assert.Equal(40, other.Completed);
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void Bots_do_take_side_moves_but_most_moves_are_still_made_by_the_player_to_move(int players)
    {
        var game = Freight();
        int offers = 0, accepts = 0;
        double actions = 0;
        for (ulong seed = 1; seed <= 20; seed++)
        {
            var report = GameEngine.Simulate(game, players, 1, seed, CancellationToken.None);
            Assert.Equal(1, report.Completed);
            offers += report.FirstGameLog!.Count(line => line.Contains("offers a swap."));
            accepts += report.FirstGameLog!.Count(line => line.Contains("accepts."));
            actions += report.AverageActions;
        }
        Assert.True(offers > 0 && accepts > 0, $"{offers} offers, {accepts} accepted");
        Assert.True(offers <= actions / 3, $"{offers} offers in {actions} actions");
    }

    [Fact]
    public void A_game_where_only_side_moves_are_possible_still_ends_for_bots()
    {
        var d = WithSections("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "also": [ { "actions": ["poke"] } ], "actions": ["wait"] } ],
            "actions": [ { "id": "poke", "effect": "n += 1;" },
                         { "id": "wait", "require": [ { "when": "n >= 5", "message": "Not yet." } ], "effect": "endGame([me]);" } ]
            """);
        var report = GameEngine.Simulate(Compile(d), 2, 10, 1, CancellationToken.None);
        Assert.Equal(10, report.Completed);
        Assert.Equal(0, report.DeadEnds);
    }

    [Fact]
    public void A_state_saved_before_side_moves_existed_loads_and_plays_as_before()
    {
        // the state has no key of its own for side moves, routes or amounts
        var game = Freight();
        var state = Start(game, 3);
        Assert.Null(Do(game, ref state, "p2", "offer", OneWoodForOneClay).Rejection);
        var keys = state.RootElement.EnumerateObject().Select(p => p.Name).ToList();
        using var plain = Start(TestGames.Game("""
            "phases": [ { "id": "main", "actions": ["noop"] } ],
            "actions": [ { "id": "noop", "effect": "log(\"x\");" } ]
            """, 2, 3), 3);
        Assert.Equal(plain.RootElement.EnumerateObject().Select(p => p.Name).Where(k => k != "undo").Order(), keys.Where(k => k != "undo").Order());
    }
}
