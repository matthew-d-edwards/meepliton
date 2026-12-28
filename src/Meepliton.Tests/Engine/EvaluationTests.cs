using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>The evaluation model: phases, modes, triggered and standing rules, the phase stack and order.</summary>
public class EvaluationTests
{
    private static List<string> Log(JsonDocument state) =>
        state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()!).ToList();

    private static JsonDocument View(CompiledGame game, JsonDocument state, string player) =>
        GameEngine.Project(game, state.RootElement, player);

    private static string[] Strings(JsonElement list) => list.EnumerateArray().Select(x => x.GetString()!).ToArray();

    // ---- triggered rules, standing rules, procedures ----

    [Fact]
    public void A_moved_trigger_jumps_a_piece_and_a_standing_rule_ends_the_game()
    {
        var game = Game(Race);
        var state = Start(game, 1);
        Assert.Contains("c1", Zone(state, "t@0"));

        Assert.False(Do(game, ref state, "p1", "roll", new { n = 3 }).GameOver);
        Assert.Empty(Zone(state, "t@3"));
        Assert.Contains("c1", Zone(state, "t@7")); // landed on 3, jumped to 7
        Assert.Equal(1, GlobalVar(state, "jumps").GetInt32());
        Assert.Equal(2, GameEngine.GetLegalActions(game, state.RootElement, "p1").Count); // 8 and 9 are in reach

        var tooFar = Do(game, ref state, "p1", "roll", new { n = 3 });
        Assert.Equal("Too far.", tooFar.Rejection);

        var win = Do(game, ref state, "p1", "roll", new { n = 2 });
        Assert.True(win.GameOver);
        Assert.Equal(["p1"], win.Winners);
    }

    [Fact]
    public void A_trigger_that_lands_on_another_jump_chains()
    {
        var game = Game(Race);
        var state = Start(game, 1);
        Do(game, ref state, "p1", "roll", new { n = 3 });     // 3 -> 7
        Do(game, ref state, "p1", "roll", new { n = 1 });     // 8 -> 2
        Assert.Contains("c1", Zone(state, "t@2"));
        Assert.Equal(2, GlobalVar(state, "jumps").GetInt32());
    }

    private const string Order = """
        "components": [ { "id": "t", "zone": "box", "product": { "n": [1, 2, 3] } } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "out", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "flag", "initial": false } ],
        "phases": [ { "id": "a", "actions": ["go"], "rules": [ { "on": "left", "do": "log(\"exit a\");" } ] },
                    { "id": "b", "actions": ["go"], "rules": [ { "on": "entered", "do": "log(\"enter b\"); move(last(box), out);" } ] } ],
        "actions": [ { "id": "go", "effect": "move(take(reverse(box), 2), out); log(\"effect\"); if (phase == \"a\") { goto(\"b\"); }" } ],
        "rules": [
          { "id": "r1", "on": "moved", "do": "log(\"r1 \" + piece);" },
          { "id": "r2", "on": "moved", "do": "log(\"r2 \" + piece);" },
          { "id": "r3", "on": "acted", "do": "log(\"acted \" + action);" },
          { "id": "r4", "on": "changed", "of": "flag", "do": "log(\"flag changed\");" },
          { "id": "s", "on": "always", "if": "not flag and count(out) >= 2", "do": "flag = true; log(\"standing\");" } ]
        """;

    [Fact]
    public void The_cycle_runs_effect_then_triggers_then_standing_rules_then_the_phase_change_then_triggers_again()
    {
        var game = Game(Order);
        var state = Start(game, 1);
        Assert.True(Do(game, ref state, "p1", "go").Accepted);
        Assert.Equal(
            ["effect",
             "r1 c3", "r2 c3", "r1 c2", "r2 c2",   // events in the order they happened; rules in definition order within one
             "acted go",                              // the action's own event comes after what its effect did
             "standing", "flag changed",              // standing rules settle, and what they change is reacted to
             "exit a", "enter b",                     // then the phase change
             "r1 c1", "r2 c1"],                       // and what the new phase's onEnter did is reacted to
            Log(state));
        Assert.Equal("b", Phase(state));
    }

    [Fact]
    public void Setup_and_the_first_phase_enter_run_through_the_same_cycle()
    {
        var d = WithSections(Order);
        d["setup"] = "move(last(box), out);";
        d["phases"]![0]!["rules"] = JsonNode.Parse("""[ { "on": "entered", "do": "log(\"enter a\");" } ]""");
        using var state = Start(Compile(d), 1);
        Assert.Equal(["r1 c3", "r2 c3", "enter a"], Log(state));
    }

    [Fact]
    public void Changed_triggers_chain_and_bind_old_new_and_player()
    {
        var game = Game(Chain);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "bump").Accepted);
        Assert.Equal([2, 4], [GlobalVar(state, "b").GetInt32(), GlobalVar(state, "c").GetInt32()]); // a=1, b=a+1, c=b*2
        Assert.Equal(["c is 4 (was 0)"], Log(state));

        Do(game, ref state, "p1", "score");
        Assert.Equal("Player 1 scores 2", Log(state)[^1]);
        Assert.Equal(2, PlayerVar(state, "p1", "score").GetInt32());
    }

    [Fact]
    public void Assigning_the_same_value_is_not_a_change()
    {
        const string sections = """
            "vars": [ { "id": "x", "initial": 1 } ],
            "phases": [ { "id": "main", "actions": ["same"] } ],
            "actions": [ { "id": "same", "effect": "x = 1;" } ],
            "rules": [ { "id": "r", "on": "changed", "of": "x", "do": "log(\"changed\");" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 1);
        Do(game, ref state, "p1", "same");
        Assert.Empty(Log(state));
    }

    [Fact]
    public void Turn_triggers_fire_when_current_changes()
    {
        const string sections = """
            "phases": [ { "id": "main", "actions": ["pass"] } ],
            "actions": [ { "id": "pass", "effect": "current = next(me);" } ],
            "rules": [ { "id": "t", "on": "turn", "do": "log(previous.name + \" -> \" + current.name);" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "pass");
        Do(game, ref state, "p2", "pass");
        Assert.Equal(["Player 1 -> Player 2", "Player 2 -> Player 1"], Log(state));
    }

    [Fact]
    public void Acted_rules_can_watch_one_action_and_see_who_acted()
    {
        const string sections = """
            "phases": [ { "id": "main", "actions": ["a", "b"] } ],
            "actions": [ { "id": "a", "effect": "current = next(me);" }, { "id": "b", "effect": "current = next(me);" } ],
            "rules": [ { "id": "t", "on": "acted", "action": "b", "do": "log(me.name + \" did \" + action);" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "a");
        Do(game, ref state, "p2", "b");
        Assert.Equal(["Player 2 did b"], Log(state));
    }

    [Fact]
    public void A_standing_rule_that_never_settles_rejects_the_action_and_leaves_state_unchanged()
    {
        var game = Game(NeverSettles);
        var state = Start(game, 1);
        var before = state.RootElement.GetRawText();
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("arm"));
        Assert.Null(result.NewState);
        Assert.Contains("more than 50 times", result.Rejection);
        Assert.Equal(before, state.RootElement.GetRawText());
        Assert.True(Do(game, ref state, "p1", "noop").Accepted);
    }

    [Fact]
    public void A_triggered_rule_loop_hits_its_own_limit()
    {
        const string sections = """
            "vars": [ { "id": "x", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["go"] } ],
            "actions": [ { "id": "go", "effect": "x += 1;" } ],
            "rules": [ { "id": "loop", "on": "changed", "of": "x", "do": "x += 1;" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 1);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("go"));
        Assert.Contains("200 triggered rules", result.Rejection);
    }

    [Fact]
    public void Limits_can_be_tightened_per_call()
    {
        var game = Game(Chain);
        var state = Start(game, 1);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("bump"), new EngineLimits { MaxTriggeredFirings = 2 });
        Assert.Contains("2 triggered rules", result.Rejection);
    }

    [Fact]
    public void Procedures_group_statements_and_take_parameters()
    {
        const string sections = """
            "zones": [ { "id": "box", "scope": "shared" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
            "procedures": [ { "id": "give", "params": ["p", "n"], "body": "move(take(reverse(box), n), p.hand); log(p.name + \" gets \" + str(n));" } ],
            "setup": "foreach (p in players) { give(p, 1); }"
            """;
        using var state = Start(Game(sections), 2);
        Assert.Equal(["c3"], Zone(state, "hand|p1"));
        Assert.Equal(["c2"], Zone(state, "hand|p2"));
        Assert.Equal(["Player 1 gets 1", "Player 2 gets 1"], Log(state));
    }

    // ---- phases: stack, modes, order ----

    [Fact]
    public void Enter_and_leave_open_a_response_window_over_the_turn()
    {
        var game = Game(Window);
        var state = Start(game, 2);
        Assert.Equal(1, GlobalVar(state, "entered").GetInt32());

        Do(game, ref state, "p1", "play");
        Assert.Equal("respond", Phase(state));
        Assert.Equal(["main"], Strings(state.RootElement.GetProperty("stack")));
        Assert.Equal("It's not your turn.", Do(game, ref state, "p1", "allow").Rejection);
        Assert.Empty(GameEngine.GetLegalActions(game, state.RootElement, "p1"));
        using (var view = View(game, state, "p2"))
            Assert.Equal(["p2"], Strings(view.RootElement.GetProperty("activePlayerIds")));

        Assert.True(Do(game, ref state, "p2", "block").Accepted);
        Assert.Equal("main", Phase(state));
        Assert.Empty(state.RootElement.GetProperty("stack").EnumerateArray());
        Assert.Equal(1, GlobalVar(state, "entered").GetInt32());   // resumed, not re-entered
        Assert.Equal(1, GlobalVar(state, "resumed").GetInt32());
        Assert.Equal(1, GlobalVar(state, "blocked").GetInt32());
        Assert.Equal("p2", Current(state));
        Assert.Equal(["played", "window opens", "window closes"], Log(state)); // entering does not exit the covered phase
    }

    [Fact]
    public void Phases_can_be_stacked_at_most_eight_deep_and_leave_needs_something_beneath()
    {
        const string deep = """
            "phases": [ { "id": "nest", "actions": ["noop"], "rules": [ { "on": "entered", "do": "enter(\"nest\");" } ] } ]
            """;
        var e = Assert.Throws<InvalidOperationException>(() => Start(Game(deep), 1));
        Assert.Contains("more than 8 deep", e.Message);

        const string leave = """
            "phases": [ { "id": "main", "actions": ["bye"] } ],
            "actions": [ { "id": "bye", "effect": "leave();" } ]
            """;
        var game = Game(leave);
        var state = Start(game, 1);
        Assert.Contains("no phase beneath", Do(game, ref state, "p1", "bye").Rejection);
    }

    [Fact]
    public void Active_is_an_expression_that_may_name_one_player_or_several()
    {
        const string sections = """
            "vars": [ { "id": "passed", "scope": "player", "initial": false } ],
            "phases": [ { "id": "main", "active": "filter(order, p => not p.passed)", "actions": ["pass"] } ],
            "actions": [ { "id": "pass", "effect": "me.passed = true;" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 3);
        Assert.Empty(GameEngine.GetLegalActions(game, state.RootElement, "p4")); // not a player at all
        Do(game, ref state, "p2", "pass");
        Assert.Empty(GameEngine.GetLegalActions(game, state.RootElement, "p2"));
        Assert.Equal("It's not your turn.", Do(game, ref state, "p2", "pass").Rejection);
        Assert.True(Do(game, ref state, "p3", "pass").Accepted);
        // The last pass would leave nobody to act and nothing waiting: it is refused, and says why (13.5).
        Assert.Contains("nobody is left to act in phase 'main' (its 'active' names no player)", Do(game, ref state, "p1", "pass").Rejection);
        using var view = View(game, state, "p1");
        Assert.Equal("p1", Assert.Single(view.RootElement.GetProperty("activePlayerIds").EnumerateArray()).GetString());
    }

    private const string Leaving = """
        "vars": [ { "id": "said", "initial": "" } ],
        "phases": [ { "id": "main", "actions": ["leave"] } ],
        "actions": [ { "id": "leave", "effect": "order = filter(order, p => p != me); current = next(me);" } ]
        """;

    [Fact]
    public void A_move_that_empties_the_turn_order_and_leaves_nobody_to_act_is_refused_with_its_cause()
    {
        var game = Game(Leaving, 2, 2);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "leave").Accepted);
        Assert.Equal("p2", Current(state));
        var refused = Do(game, ref state, "p2", "leave").Rejection;
        Assert.Equal("Rule error: The game is stuck: nobody is left to act in phase 'main' (it is nobody's turn: every player has left the turn order, so next() gave nobody), "
            + "and nothing is waiting. Add a rule for when that happens (on \"turn\" with current == null, or a standing rule), or end the game.", refused);
        Assert.Equal("p2", Current(state)); // nothing changed
    }

    [Fact]
    public void A_turn_rule_hears_the_turn_passing_to_nobody_and_can_carry_the_game_on()
    {
        var d = Definition(Leaving);
        d["rules"] = JsonNode.Parse("""[ { "id": "nobody", "on": "turn", "if": "current == null", "do": "said = \"after \" + previous.name; endGame([]);" } ]""");
        var game = Compile(d);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "leave").Accepted);
        Assert.True(Do(game, ref state, "p2", "leave").Accepted);
        Assert.Equal("after Player 2", GlobalVar(state, "said").GetString());
        Assert.Equal(JsonValueKind.Object, state.RootElement.GetProperty("result").ValueKind);
    }

    [Fact]
    public void The_checker_counts_a_game_left_with_nobody_to_act_as_a_dead_end_and_names_the_cause()
    {
        var report = GameEngine.Simulate(Game(Leaving, 2, 2), 2, 5, 1, CancellationToken.None);
        Assert.Equal(5, report.DeadEnds);
        Assert.Equal(0, report.Completed);
        Assert.StartsWith("Dead end after 'leave': The game is stuck: nobody is left to act in phase 'main' (it is nobody's turn: every player has left the turn order", Assert.Single(report.RuleErrors));
    }

    [Fact]
    public void The_all_and_current_shorthands_still_work_and_normalize_to_expressions()
    {
        var all = Validate(WithSections("""
            "phases": [ { "id": "main", "active": "all", "actions": ["noop"] } ]
            """));
        Assert.True(all.IsValid);
        var active = all.Normalized!.RootElement.GetProperty("phases")[0].GetProperty("active");
        Assert.Equal("players", active.GetProperty("name").GetString());
        Assert.Equal("current", Validate(MinimalDefinition()).Normalized!.RootElement.GetProperty("phases")[0].GetProperty("active").GetProperty("name").GetString());
    }

    [Fact]
    public void In_a_turns_phase_with_several_active_players_anyone_may_act_in_any_order()
    {
        var game = Game(Race2);
        var state = Start(game, 3);
        Assert.Equal(1, GameEngine.GetLegalActions(game, state.RootElement, "p3").Count);
        var first = Do(game, ref state, "p3", "claim");
        Assert.True(first.GameOver);
        Assert.Equal(["p3"], first.Winners);
    }

    [Fact]
    public void A_race_lets_the_first_arrival_win_and_the_second_fails_its_own_require()
    {
        const string sections = """
            "vars": [ { "id": "claimed", "initial": "" } ],
            "phases": [ { "id": "race", "active": "all", "actions": ["claim", "noop"] } ],
            "actions": [ { "id": "claim", "require": [ { "when": "claimed == \"\"", "message": "Too late." } ], "effect": "claimed = me.name;" },
                         { "id": "noop", "effect": "log(\"x\");" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 2);
        var stale = state;                                                // both players saw the same state
        Assert.True(Do(game, ref state, "p2", "claim").Accepted);
        var late = GameEngine.Apply(game, state.RootElement, "p1", Action("claim"));
        Assert.Equal("Too late.", late.Rejection);
        Assert.Null(late.NewState);
        Assert.Equal("Player 2", GlobalVar(state, "claimed").GetString());
        Assert.Equal("", GlobalVar(stale, "claimed").GetString());       // and the earlier state was never touched
    }

    // ---- simultaneous ----

    [Fact]
    public void Simultaneous_bids_are_hidden_replaceable_and_resolve_together()
    {
        var game = Game(SealedBid);
        var state = Start(game, 3);

        using var before = View(game, state, "p2");
        Assert.Equal("simultaneous", before.RootElement.GetProperty("mode").GetString());
        Assert.Equal(["p1", "p2", "p3"], Strings(before.RootElement.GetProperty("activePlayerIds")));
        Assert.Equal(11, before.RootElement.GetProperty("legalActions").GetArrayLength());

        Assert.True(Do(game, ref state, "p1", "bid", new { amount = 3 }).Accepted);
        Assert.Equal(10, PlayerVar(state, "p1", "gold").GetInt32());         // nothing resolved yet
        Assert.Equal(-1, GlobalVar(state, "best").GetInt32());
        Assert.Equal(1, state.RootElement.GetProperty("submissions").EnumerateObject().Count());

        using (var p1 = View(game, state, "p1"))
        {
            Assert.Equal(["p1"], Strings(p1.RootElement.GetProperty("submittedPlayerIds")));
            var mine = p1.RootElement.GetProperty("mySubmission");
            Assert.Equal("bid", mine.GetProperty("type").GetString());
            Assert.Equal(3, mine.GetProperty("params").GetProperty("amount").GetInt32());
            Assert.Equal(11, p1.RootElement.GetProperty("legalActions").GetArrayLength()); // may still change their mind
        }

        Assert.True(Do(game, ref state, "p1", "bid", new { amount = 5 }).Accepted); // replaced
        Assert.Equal(1, state.RootElement.GetProperty("submissions").EnumerateObject().Count());
        Assert.Contains("not a valid choice", Do(game, ref state, "p2", "bid", new { amount = 11 }).Rejection);
        Do(game, ref state, "p2", "bid", new { amount = 5 });
        Assert.Equal("bid", Phase(state));

        var last = Do(game, ref state, "p3", "bid", new { amount = 2 });
        Assert.True(last.GameOver);
        Assert.Equal(["p1"], last.Winners); // tie on 5: p1 resolved first (order)
        Assert.Equal([5, 5, 8], new[] { "p1", "p2", "p3" }.Select(p => PlayerVar(state, p, "gold").GetInt32()));
        Assert.Contains("Player 1 wins", Log(state)); // written by afterAll
    }

    [Fact]
    public void Submissions_resolve_in_resolve_order()
    {
        var game = Game(SealedBidReversed);
        var state = Start(game, 3);
        Do(game, ref state, "p1", "bid", new { amount = 5 });
        Do(game, ref state, "p2", "bid", new { amount = 5 });
        var done = Do(game, ref state, "p3", "bid", new { amount = 2 });
        Assert.Equal(["p2"], done.Winners); // reverse(order) = p3, p2, p1: p2 reaches 5 before p1
    }

    [Fact]
    public void A_submission_that_is_no_longer_allowed_when_it_resolves_is_skipped_and_logged()
    {
        var game = Game(Skip);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.True(Do(game, ref state, "p2", "take").Accepted); // fine at the time: nothing has resolved yet
        Assert.Equal(1, PlayerVar(state, "p1", "took").GetInt32());
        Assert.Equal(0, PlayerVar(state, "p2", "took").GetInt32());
        // That it was skipped, and why, is for the one who chose it: to anyone else the skip could say what the choice was.
        Assert.Contains("Player 2's 'take' was skipped: Gone.", View(game, state, "p2").RootElement.GetProperty("log").EnumerateArray().Select(l => l.GetString()));
        Assert.DoesNotContain(View(game, state, "p1").RootElement.GetProperty("log").EnumerateArray(), l => l.GetString()!.Contains("skipped"));
        Assert.DoesNotContain(Log(state), l => l?.Contains("skipped") == true);
    }

    [Fact]
    public void Other_players_see_that_a_choice_was_locked_in_and_nothing_more()
    {
        var game = Game(SealedBid);
        var state = Start(game, 3);
        using var before = View(game, state, "p2");
        Do(game, ref state, "p1", "bid", new { amount = 7 });
        using var after = View(game, state, "p2");

        var a = JsonNode.Parse(before.RootElement.GetRawText())!.AsObject();
        var b = JsonNode.Parse(after.RootElement.GetRawText())!.AsObject();
        Assert.Equal(["p1"], b["submittedPlayerIds"]!.AsArray().Select(x => x!.GetValue<string>()));
        // A value the choice may write over is marked for the one who chose (13.2); it says nothing of the choice.
        foreach (var value in b["players"]!.AsArray().SelectMany(p => p!["vars"]!.AsArray())) value!.AsObject().Remove("pending");
        a.Remove("submittedPlayerIds");
        b.Remove("submittedPlayerIds");
        Assert.Equal(a.ToJsonString(), b.ToJsonString());
        Assert.Null(b["mySubmission"]);
    }

    [Fact]
    public void Resolving_clears_submissions_and_a_phase_that_stays_starts_a_new_round()
    {
        const string sections = """
            "vars": [ { "id": "rounds", "initial": 0 } ],
            "phases": [ { "id": "round", "mode": "simultaneous", "active": "all", "actions": ["pick"], "rules": [ { "on": "resolved", "do": "rounds += 1;" } ] } ],
            "actions": [ { "id": "pick", "effect": "log(\"pick\");" } ],
            "rules": [ { "id": "end", "on": "always", "if": "rounds >= 2", "do": "endGame([]);" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "pick");
        Do(game, ref state, "p2", "pick");
        Assert.Equal(1, GlobalVar(state, "rounds").GetInt32());
        Assert.Empty(state.RootElement.GetProperty("submissions").EnumerateObject());
        Do(game, ref state, "p2", "pick");
        Assert.True(Do(game, ref state, "p1", "pick").GameOver);
    }

    [Fact]
    public void A_simultaneous_phase_with_no_rules_of_its_own_just_starts_the_next_round()
    {
        const string sections = """
            "phases": [ { "id": "round", "mode": "simultaneous", "active": "all", "actions": ["pick"] } ],
            "actions": [ { "id": "pick", "effect": "log(\"pick\");" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 2);
        for (var round = 0; round < 2; round++)
        {
            Do(game, ref state, "p1", "pick");
            Assert.False(Do(game, ref state, "p2", "pick").GameOver);
        }
        Assert.Empty(state.RootElement.GetProperty("submissions").EnumerateObject());
    }

    // ---- order and teams ----

    [Fact]
    public void Eliminating_a_player_through_order_removes_them_from_next_and_a_standing_rule_ends_the_game()
    {
        var game = Game(Elimination);
        var state = Start(game, 3);
        Do(game, ref state, "p1", "out");
        Assert.Equal("p2", Current(state));
        Assert.Equal(["p2", "p3"], Strings(state.RootElement.GetProperty("order")));
        Do(game, ref state, "p2", "stay");
        Assert.Equal("p3", Current(state));
        Do(game, ref state, "p3", "stay");
        Assert.Equal("p2", Current(state)); // wraps past the eliminated p1
        var end = Do(game, ref state, "p2", "out");
        Assert.True(end.GameOver);
        Assert.Equal(["p3"], end.Winners);
    }

    [Fact]
    public void Order_can_be_reassigned_and_next_and_prev_follow_it()
    {
        var d = WithSections("");
        d["setup"] = "order = reverse(order); r = [next(at(players, 2)), next(at(players, 0)), prev(at(players, 2)), count(players)];";
        using (var s = Start(Compile(d), 3))
            Assert.Equal("[\"p2\",\"p3\",\"p1\",3]", GlobalVar(s, "r").GetRawText());

        d["setup"] = "order = without(order, at(players, 1)); r = [next(at(players, 0)), prev(at(players, 0)), next(at(players, 1)), prev(at(players, 1))];";
        using var t = Start(Compile(d), 3);
        Assert.Equal("[\"p3\",\"p3\",\"p3\",\"p1\"]", GlobalVar(t, "r").GetRawText()); // an eliminated player is placed by seat
    }

    [Fact]
    public void Order_must_be_a_list_of_distinct_players()
    {
        Assert.Contains("only players", EvaluationErrorFor("order = [1];"));
        Assert.Contains("twice", EvaluationErrorFor("order = [first(players), first(players)];"));
        Assert.Contains("list of players", EvaluationErrorFor("order = 3;"));
    }

    private static string EvaluationErrorFor(string setup)
    {
        var d = MinimalDefinition();
        d["setup"] = setup;
        var e = Assert.Throws<InvalidOperationException>(() => Start(Compile(d), 2));
        return e.Message;
    }

    [Fact]
    public void Teams_start_from_the_preset_and_are_assignable()
    {
        var d = WithSections(""" "meta": { "name": "T", "minPlayers": 1, "maxPlayers": 4, "teams": "seatParity" } """);
        d["setup"] = "r = [at(players, 0).team, at(players, 1).team, count(teammates(at(players, 0)))]; at(players, 1).team = 0; "
            + "r = flatten([r, [count(teammates(at(players, 0))), count(opponents(at(players, 0)))]]);";
        using var s = Start(Compile(d), 4);
        Assert.Equal("[0,1,1,2,1]", GlobalVar(s, "r").GetRawText());

        d = WithSections("");
        d["setup"] = "at(players, 0).team = 7; at(players, 2).team = 7; r = [count(teammates(at(players, 0))), count(opponents(at(players, 0))), count(teammates(at(players, 1))), count(opponents(at(players, 1))), at(players, 1).team];";
        using var t = Start(Compile(d), 4);
        Assert.Equal("[1,2,0,3,null]", GlobalVar(t, "r").GetRawText());

        d["setup"] = "at(players, 0).team = \"x\";";
        Assert.Contains("team must be a number", EvaluationErrorFor2(d));
    }

    private static string EvaluationErrorFor2(JsonObject d) => Assert.Throws<InvalidOperationException>(() => Start(Compile(d), 2)).Message;

    // ---- derived, hidden, owner-only variables ----

    [Fact]
    public void Derived_variables_are_recalculated_and_never_stored()
    {
        var game = Game(Vars);
        var state = Start(game, 2);
        Assert.False(state.RootElement.GetProperty("vars").GetProperty("g").TryGetProperty("total", out _));
        Assert.False(state.RootElement.GetProperty("vars").GetProperty("p").GetProperty("p1").TryGetProperty("rich", out _));

        // A derived value is worked out for its viewer (33.2). Gold is the owner's alone, so player 1 is told whether they are
        // rich themselves, and neither whether player 2 is nor the total, from which player 2's gold could be worked out.
        static string Value(JsonElement vars, string id) => vars.EnumerateArray().Single(v => v.GetProperty("id").GetString() == id).GetProperty("value").GetRawText();
        using (var view = View(game, state, "p1"))
            Assert.Equal("false", Value(view.RootElement.GetProperty("players")[0].GetProperty("vars"), "rich"));
        Do(game, ref state, "p1", "earn");
        Do(game, ref state, "p2", "earn");
        using var after = View(game, state, "p1");
        Assert.Equal("true", Value(after.RootElement.GetProperty("players")[0].GetProperty("vars"), "rich"));
        Assert.Equal("\"?\"", Value(after.RootElement.GetProperty("players")[1].GetProperty("vars"), "rich"));
        Assert.Equal("\"?\"", Value(after.RootElement.GetProperty("globals"), "total"));
    }

    [Fact]
    public void Owner_only_and_hidden_variables_are_not_sent_to_other_players()
    {
        var game = Game(Vars);
        var state = Start(game, 2);
        using var p1 = View(game, state, "p1");
        using var p2 = View(game, state, "p2");

        string[] VarIds(JsonDocument view, int player) =>
            view.RootElement.GetProperty("players")[player].GetProperty("vars").EnumerateArray().Select(v => v.GetProperty("id").GetString()!).ToArray();

        Assert.Equal(["gold", "rich"], VarIds(p1, 0));   // own owner-only variable
        Assert.Equal(["rich"], VarIds(p1, 1));           // not the other player's
        Assert.Equal(["rich"], VarIds(p2, 0));
        Assert.Equal(["total"], p1.RootElement.GetProperty("globals").EnumerateArray().Select(g => g.GetProperty("id").GetString()!));
        Assert.DoesNotContain("TOPSECRET", p1.RootElement.GetRawText());
        Assert.DoesNotContain("TOPSECRET", p2.RootElement.GetRawText());
        Assert.Contains("TOPSECRET", state.RootElement.GetRawText()); // it is stored, just never projected
    }

    [Fact]
    public void Variables_cannot_be_derived_and_assigned_and_visibility_is_checked()
    {
        var d = WithSections(Vars);
        d["actions"]![0]!["effect"] = "total = 3;";
        Assert.Contains("derived variable", Diagnose(d));
        d["actions"]![0]!["effect"] = "me.rich = true;";
        Assert.Contains("derived variable", Diagnose(d));
        d = WithSections(Vars);
        d["vars"]![3]!["visibility"] = "owner";
        Assert.Contains("Only player variables", Diagnose(d));
        d = WithSections(Vars);
        d["vars"]![2]!["compute"] = "total + 1";
        Assert.Contains("recursion", Diagnose(d));
    }

    // ---- per-piece visibility ----

    [Fact]
    public void Reveal_and_hide_change_who_sees_a_piece_and_clear_when_it_moves()
    {
        var game = Game(PeekGame);
        var state = Start(game, 2);
        using (var p1 = View(game, state, "p1"))
        using (var p2 = View(game, state, "p2"))
        {
            var d1 = p1.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "deck");
            var d2 = p2.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "deck");
            Assert.Equal(JsonValueKind.Null, d1.GetProperty("cards").ValueKind);                  // hidden zone, nothing revealed to p1
            Assert.Equal(["c1"], d2.GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("id").GetString()!)); // revealed to p2
            Assert.Equal(3, d2.GetProperty("count").GetInt32());
        }

        Do(game, ref state, "p1", "draw"); // moves c3 (hidden) onto the public box
        Assert.False(state.RootElement.GetProperty("pieces").TryGetProperty("c3", out _)); // hide is gone after the move
        using var after = View(game, state, "p1");
        var box = after.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "box");
        Assert.Equal(["c3"], box.GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("id").GetString()!));
    }

    [Fact]
    public void A_hidden_piece_is_hidden_even_in_a_public_place_and_unhide_restores_it()
    {
        const string sections = """
            "setup": "reveal(first(box), \"nobody\");",
            "phases": [ { "id": "main", "actions": ["show"] } ],
            "actions": [ { "id": "show", "effect": "reveal(first(box), \"place\");" } ]
            """;
        var game = Game(sections);
        var state = Start(game, 2);
        string[] Box(JsonDocument s, string who)
        {
            using var v = View(game, s, who);
            var box = v.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "box");
            return box.GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("id").GetString()!).ToArray();
        }
        Assert.Equal(["c2", "c3"], Box(state, "p1"));
        Assert.Equal(["c2", "c3"], Box(state, "p2"));
        Do(game, ref state, "p1", "show");
        Assert.Equal(["c1", "c2", "c3"], Box(state, "p2"));
    }

    // ---- results ----

    [Fact]
    public void Scores_are_recorded_when_the_game_ends_and_projected()
    {
        var game = Game(Scored);
        var state = Start(game, 3);
        Do(game, ref state, "p1", "earn");
        Do(game, ref state, "p2", "earn");
        var end = Do(game, ref state, "p3", "finish");
        Assert.True(end.GameOver);
        var scores = state.RootElement.GetProperty("result").GetProperty("scores");
        Assert.Equal([3 * 10 + 0, 3 * 10 + 1, 0 * 10 + 2], new[] { "p1", "p2", "p3" }.Select(p => scores.GetProperty(p).GetInt32()));
        using var view = View(game, state, "p1");
        Assert.Equal(2, view.RootElement.GetProperty("result").GetProperty("scores").GetProperty("p3").GetInt32());
        Assert.Equal(["p3"], Strings(view.RootElement.GetProperty("result").GetProperty("winners")));
    }

    [Fact]
    public void Without_result_score_the_scores_are_null_and_a_non_number_is_a_rule_error()
    {
        var game = Game(Race2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "claim");
        using var view = View(game, state, "p1");
        Assert.Equal(JsonValueKind.Null, view.RootElement.GetProperty("result").GetProperty("scores").ValueKind);

        var d = WithSections(Scored);
        d["result"]!["score"] = "player.name";
        var bad = Compile(d);
        var s = Start(bad, 2);
        Assert.Contains("score must give a whole number", Do(bad, ref s, "p1", "finish").Rejection);
    }

    // ---- guarantees ----

    [Fact]
    public void Events_and_rules_keep_state_byte_identical_for_the_same_seed_and_actions()
    {
        foreach (var (name, sections, players) in Finishable.Where(g => g.Name is "race" or "chain" or "window" or "sealed-bid"))
        {
            var game = Game(sections);
            var traces = new List<List<string>>();
            for (var run = 0; run < 2; run++)
            {
                var state = Start(game, players, 99);
                var trace = new List<string> { state.RootElement.GetRawText() };
                for (var step = 0; step < 40 && state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; step++)
                {
                    var moves = AllMoves(game, state, players);
                    var (player, action) = moves[step * 7 % moves.Count];
                    var result = GameEngine.Apply(game, state.RootElement, player, Action(action.Type, action.Params));
                    Assert.True(result.Accepted, $"{name}: {result.Rejection}");
                    state = result.NewState!;
                    trace.Add(state.RootElement.GetRawText());
                }
                traces.Add(trace);
            }
            Assert.Equal(traces[0], traces[1]);
        }
    }

    private static List<(string Player, LegalAction Action)> AllMoves(CompiledGame game, JsonDocument state, int players) =>
        Enumerable.Range(1, players).Select(i => $"p{i}")
            .SelectMany(p => GameEngine.GetLegalActions(game, state.RootElement, p).Select(a => (p, a))).ToList();

    [Fact]
    public void Projection_never_contains_the_definition_the_generator_or_submissions()
    {
        foreach (var (name, sections, players) in Finishable)
        {
            var game = Game(sections);
            using var state = Start(game, players, 5);
            using var view = View(game, state, "p1");
            var text = view.RootElement.GetRawText();
            Assert.DoesNotContain("\"definition\"", text);
            Assert.DoesNotContain("\"rng\"", text);
            Assert.DoesNotContain("\"seed\"", text);
            Assert.DoesNotContain("\"submissions\"", text);
            Assert.False(view.RootElement.TryGetProperty("pieces", out _), name);
        }
    }

    [Theory]
    [InlineData("race", 2)]
    [InlineData("sealed-bid", 3)]
    [InlineData("window", 2)]
    [InlineData("chain", 2)]
    [InlineData("elimination", 3)]
    [InlineData("skip", 2)]
    public void Legal_actions_and_apply_agree_in_every_state_of_a_game(string name, int players)
    {
        var (_, sections, _) = Finishable.Single(g => g.Name == name);
        var game = Game(sections);
        var state = Start(game, players, 3);
        var pick = 0;
        for (var step = 0; step < 60 && state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; step++)
        {
            var moves = new List<(string Player, LegalAction Action)>();
            using (var view = View(game, state, "p1"))
            {
                var active = Strings(view.RootElement.GetProperty("activePlayerIds"));
                for (var i = 1; i <= players; i++)
                {
                    var id = $"p{i}";
                    var legal = GameEngine.GetLegalActions(game, state.RootElement, id);
                    if (!active.Contains(id))
                    {
                        Assert.Empty(legal);
                        Assert.False(GameEngine.Apply(game, state.RootElement, id, Action(AnyActionType(sections))).Accepted);
                        continue;
                    }
                    foreach (var a in legal)
                    {
                        var result = GameEngine.Apply(game, state.RootElement, id, Action(a.Type, a.Params));
                        Assert.True(result.Accepted, $"{name} step {step}: {id} {a.Type} was legal but rejected: {result.Rejection}");
                        moves.Add((id, a));
                    }
                }
            }
            Assert.NotEmpty(moves);
            var chosen = moves[pick++ * 5 % moves.Count];
            state = GameEngine.Apply(game, state.RootElement, chosen.Player, Action(chosen.Action.Type, chosen.Action.Params)).NewState!;
        }
    }

    private static string AnyActionType(string sections) =>
        JsonNode.Parse("{" + sections + "}")!["actions"]!.AsArray()[0]!["id"]!.GetValue<string>();

    [Fact]
    public void Simulating_every_test_definition_finds_no_dead_ends_limit_hits_or_rule_errors()
    {
        foreach (var (name, sections, players) in Finishable)
        {
            var report = GameEngine.Simulate(Game(sections), players, 60, 77, CancellationToken.None);
            Assert.True(report is { Completed: 60, DeadEnds: 0, LimitHits: 0 } && report.RuleErrors.Count == 0,
                $"{name}: completed {report.Completed}, dead ends {report.DeadEnds}, limit hits {report.LimitHits}, errors [{string.Join("; ", report.RuleErrors)}]");
        }
    }

    [Fact]
    public void Simulation_reports_the_limit_hit_of_a_rule_that_never_settles()
    {
        var report = GameEngine.Simulate(Game(NeverSettles), 1, 40, 3, CancellationToken.None);
        Assert.True(report.LimitHits > 0);
        Assert.Contains(report.RuleErrors, e => e.Contains("more than 50 times"));
    }

    [Fact]
    public void Stored_state_round_trips_with_every_new_field()
    {
        foreach (var (name, sections, players) in Finishable)
        {
            var game = Game(sections);
            using var state = Start(game, players, 8);
            var reloaded = GameEngine.LoadFromState(state.RootElement);
            var plain = AllMoves(reloaded, state, players).Where(m => m.Action.Inputs is null).ToList();
            if (plain.Count == 0) continue; // every move of this game takes typed input; the input tests cover them
            var (player, action) = plain[0];
            var result = GameEngine.Apply(reloaded, state.RootElement, player, Action(action.Type, action.Params));
            Assert.True(result.Accepted, name);
            // The new state must itself be loadable: read, write, read.
            using var again = GameEngine.Project(reloaded, result.NewState!.RootElement, "p1");
        }
    }
}
