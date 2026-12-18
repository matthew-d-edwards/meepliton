using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Clocks (section 15.3): timers, phase time limits, the $tick action and time as an input.</summary>
public class ClockTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>A fuse that goes off after 30 seconds. Two bangs end the game.</summary>
    private const string Fuse = """
        "vars": [ { "id": "bangs", "initial": 0 }, { "id": "left", "initial": null } ],
        "setup": "startTimer(\"fuse\", 30, \"Fuse\");",
        "phases": [ { "id": "play", "actions": ["wait", "stop", "again", "peek"] } ],
        "actions": [
          { "id": "wait", "effect": "current = next(me);" },
          { "id": "stop", "effect": "cancelTimer(\"fuse\");" },
          { "id": "again", "effect": "startTimer(\"fuse\", 30, \"Fuse\");" },
          { "id": "peek", "effect": "left = timeLeft(\"fuse\");" } ],
        "rules": [
          { "id": "bang", "on": "timer", "timer": "fuse", "do": "bangs += 1; log(\"Bang \" + str(bangs)); if (bangs < 2) { startTimer(\"fuse\", 30, \"Fuse\"); }" },
          { "id": "end", "on": "always", "if": "bangs >= 2", "do": "endGame(players);" } ]
        """;

    private static CompiledGame FuseGame() => Game(Fuse, 1, 4);

    private static JsonDocument StartAt(CompiledGame game, DateTimeOffset now, int players = 2, ulong seed = 1) =>
        GameEngine.CreateInitialState(game, Players(players), seed, now);

    private static ApplyResult At(CompiledGame game, ref JsonDocument state, string player, string type, DateTimeOffset now, object? args = null)
    {
        var result = GameEngine.Apply(game, state.RootElement, player, Action(type, args), now);
        if (result.NewState is not null) state = result.NewState;
        return result;
    }

    private static JsonElement View(CompiledGame game, JsonDocument state, string player = "p1") => GameEngine.Project(game, state.RootElement, player).RootElement;

    // ---- timers ----

    [Fact]
    public void A_timer_runs_out_when_the_clock_check_comes_after_its_time_and_not_before()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        var early = At(game, ref state, "p2", "$tick", T0.AddSeconds(29.9));
        Assert.Equal("Nothing is due yet.", early.Rejection);
        Assert.Equal(0, GlobalVar(state, "bangs").GetInt32());

        var due = At(game, ref state, "p2", "$tick", T0.AddSeconds(30));
        Assert.True(due.Accepted, due.Rejection);
        Assert.Equal(1, GlobalVar(state, "bangs").GetInt32());
        Assert.Contains("Bang 1", state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()));
    }

    [Fact]
    public void The_view_lists_running_timers_with_their_due_time_and_label()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        var timers = View(game, state).GetProperty("timers");
        Assert.Equal(1, timers.GetArrayLength());
        Assert.Equal("fuse", timers[0].GetProperty("name").GetString());
        Assert.Equal("Fuse", timers[0].GetProperty("label").GetString());
        Assert.Equal("2030-01-01T00:00:30.000Z", timers[0].GetProperty("dueAt").GetString());
        Assert.False(View(game, state).TryGetProperty("phaseDueAt", out _));
        // every seat sees the same clocks
        Assert.Equal(timers.GetRawText(), View(game, state, "p2").GetProperty("timers").GetRawText());
    }

    [Fact]
    public void A_game_without_clocks_has_no_clock_in_its_state_or_view()
    {
        var game = Game(Race, 1, 2);
        var state = Start(game);
        Assert.False(state.RootElement.TryGetProperty("clock", out _));
        var view = GameEngine.Project(game, state.RootElement, "p1").RootElement;
        Assert.False(view.TryGetProperty("timers", out _));
        Assert.False(view.TryGetProperty("phaseDueAt", out _));
    }

    [Fact]
    public void Clocks_survive_in_the_stored_state()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        var clock = state.RootElement.GetProperty("clock");
        Assert.Equal(T0.ToUnixTimeMilliseconds(), clock.GetProperty("now").GetInt64());
        Assert.Equal("fuse", clock.GetProperty("timers")[0].GetProperty("name").GetString());
        Assert.Equal(T0.AddSeconds(30).ToUnixTimeMilliseconds(), clock.GetProperty("timers")[0].GetProperty("due").GetInt64());
        // read back and written again, the state is byte for byte the same
        var again = At(game, ref state, "p1", "$tick", T0.AddSeconds(5));
        Assert.False(again.Accepted);
        var peek = At(game, ref state, "p1", "peek", T0.AddSeconds(5));
        Assert.True(peek.Accepted, peek.Rejection);
        Assert.Equal(25, GlobalVar(state, "left").GetInt32());
    }

    [Fact]
    public void Time_is_an_input_so_the_same_state_action_and_time_give_the_same_result()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        var a = GameEngine.Apply(game, state.RootElement, "p1", Action("$tick"), T0.AddSeconds(40));
        var b = GameEngine.Apply(game, state.RootElement, "p1", Action("$tick"), T0.AddSeconds(40));
        Assert.Equal(a.NewState!.RootElement.GetRawText(), b.NewState!.RootElement.GetRawText());
        // a different time is a different result: the restarted fuse is measured from the time of the check
        var c = GameEngine.Apply(game, state.RootElement, "p1", Action("$tick"), T0.AddSeconds(50));
        Assert.NotEqual(a.NewState.RootElement.GetRawText(), c.NewState!.RootElement.GetRawText());
        Assert.Equal(T0.AddSeconds(80).ToUnixTimeMilliseconds(), c.NewState.RootElement.GetProperty("clock").GetProperty("timers")[0].GetProperty("due").GetInt64());
    }

    [Fact]
    public void The_same_seed_and_time_give_the_same_starting_state()
    {
        var game = FuseGame();
        Assert.Equal(StartAt(game, T0, seed: 9).RootElement.GetRawText(), StartAt(game, T0, seed: 9).RootElement.GetRawText());
    }

    [Fact]
    public void A_game_that_uses_clocks_cannot_start_without_a_time()
    {
        var game = FuseGame();
        var e = Assert.Throws<InvalidOperationException>(() => Start(game));
        Assert.Contains("current time", e.Message);
    }

    [Fact]
    public void The_old_apply_without_a_time_still_works_for_games_without_clocks()
    {
        var game = Game(Race, 1, 2);
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "roll", new { n = 1 }).Accepted);
    }

    [Fact]
    public void A_clock_check_cannot_make_time_go_backwards_or_carry_a_time_of_its_own()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        // the action has no time in it: extra params are ignored, and an earlier time than the game knows changes nothing
        var forged = GameEngine.Apply(game, state.RootElement, "p1", Action("$tick", new { now = "2031-01-01T00:00:00Z", at = 99999999999 }), T0.AddSeconds(1));
        Assert.Equal("Nothing is due yet.", forged.Rejection);
        var peek = At(game, ref state, "p1", "peek", T0.AddSeconds(10));
        Assert.True(peek.Accepted);
        var back = At(game, ref state, "p1", "peek", T0.AddSeconds(2));
        Assert.True(back.Accepted);
        Assert.Equal(20, GlobalVar(state, "left").GetInt32()); // still measured at +10, not +2
    }

    [Fact]
    public void Only_seated_players_may_send_a_clock_check_and_not_after_the_game_is_over()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        Assert.Contains("not a player", GameEngine.Apply(game, state.RootElement, "stranger", Action("$tick"), T0.AddSeconds(31)).Rejection);
        Assert.True(At(game, ref state, "p2", "$tick", T0.AddSeconds(31)).Accepted);
        var over = At(game, ref state, "p2", "$tick", T0.AddSeconds(100));
        Assert.True(over.Accepted && over.GameOver);
        Assert.Equal("The game is over.", At(game, ref state, "p1", "$tick", T0.AddSeconds(200)).Rejection);
        Assert.False(View(game, state).TryGetProperty("timers", out _));
    }

    [Fact]
    public void Cancelling_stops_a_timer_and_starting_again_restarts_it_from_now()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "stop", T0.AddSeconds(10)).Accepted);
        Assert.Equal("Nothing is due yet.", At(game, ref state, "p1", "$tick", T0.AddSeconds(600)).Rejection);
        Assert.False(View(game, state).TryGetProperty("timers", out _));

        Assert.True(At(game, ref state, "p1", "again", T0.AddSeconds(700)).Accepted);
        Assert.Equal("Nothing is due yet.", At(game, ref state, "p1", "$tick", T0.AddSeconds(729)).Rejection);
        Assert.True(At(game, ref state, "p1", "$tick", T0.AddSeconds(730)).Accepted);
    }

    [Fact]
    public void Several_timers_run_out_in_due_order_one_at_a_time_and_ties_go_by_name()
    {
        var game = Game("""
            "vars": [ { "id": "fired", "initial": "" } ],
            "setup": "startTimer(\"c\", 20); startTimer(\"b\", 10); startTimer(\"a\", 20);",
            "rules": [
              { "id": "ra", "on": "timer", "timer": "a", "do": "fired += \"a\";" },
              { "id": "rb", "on": "timer", "timer": "b", "do": "fired += \"b\";" },
              { "id": "rc", "on": "timer", "timer": "c", "do": "fired += \"c\";" } ]
            """, 1, 2);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "$tick", T0.AddSeconds(25)).Accepted);
        Assert.Equal("bac", GlobalVar(state, "fired").GetString());
        Assert.False(View(game, state).TryGetProperty("timers", out _));
    }

    [Fact]
    public void A_rule_that_restarts_its_timer_does_not_loop_however_late_the_check_is()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "setup": "startTimer(\"beat\", 1);",
            "rules": [ { "id": "beat", "on": "timer", "timer": "beat", "do": "n += 1; startTimer(\"beat\", 1);" } ]
            """, 1, 2);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "$tick", T0.AddHours(5)).Accepted);
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
        Assert.Equal("Nothing is due yet.", At(game, ref state, "p1", "$tick", T0.AddHours(5)).Rejection);
    }

    [Fact]
    public void A_bad_timer_is_a_rule_error_and_changes_nothing()
    {
        var game = Game("""
            "setup": "startTimer(\"ok\", 5);",
            "phases": [ { "id": "main", "actions": ["bad", "long", "many"] } ],
            "actions": [
              { "id": "bad", "params": [ { "name": "s", "from": "[0, 100000]" } ], "effect": "startTimer(\"x\", s);" },
              { "id": "long", "effect": "startTimer(\"this name is far too long \" + \"to be useful as a timer name\", 5);" },
              { "id": "many", "effect": "foreach (i in range(1, 25)) { startTimer(\"t\" + str(i), 5); }" } ]
            """, 1, 2);
        var state = StartAt(game, T0);
        Assert.Contains("between 1 and 86,400", At(game, ref state, "p1", "bad", T0, new { s = 0 }).Rejection);
        Assert.Contains("between 1 and 86,400", At(game, ref state, "p1", "bad", T0, new { s = 100000 }).Rejection);
        Assert.Contains("1 to 40 characters", At(game, ref state, "p1", "long", T0).Rejection);
        Assert.Contains("at most 20 timers", At(game, ref state, "p1", "many", T0).Rejection);
        Assert.Equal(1, View(game, state).GetProperty("timers").GetArrayLength());
    }

    [Fact]
    public void timeLeft_counts_whole_seconds_upwards_and_is_nothing_when_not_running()
    {
        var game = FuseGame();
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "peek", T0.AddSeconds(10.2)).Accepted);
        Assert.Equal(20, GlobalVar(state, "left").GetInt32()); // 19.8 seconds left, counted as 20
        Assert.True(At(game, ref state, "p1", "stop", T0.AddSeconds(11)).Accepted);
        Assert.True(At(game, ref state, "p1", "peek", T0.AddSeconds(12)).Accepted);
        Assert.Equal(JsonValueKind.Null, GlobalVar(state, "left").ValueKind);
    }

    // ---- phase time limits ----

    private const string TurnClock = """
        "vars": [ { "id": "late", "initial": 0 }, { "id": "moves", "initial": 0 } ],
        "phases": [ { "id": "turn", "active": "current", "timeLimit": "20", "actions": ["move"],
                      "rules": [ { "on": "timeout", "do": "late += 1; current = next(current);" } ] } ],
        "actions": [ { "id": "move", "effect": "moves += 1; current = next(me);" } ]
        """;

    [Fact]
    public void A_phase_time_limit_starts_on_entry_and_runs_onTimeout_when_it_runs_out()
    {
        var game = Game(TurnClock, 2, 2);
        var state = StartAt(game, T0);
        Assert.Equal("2030-01-01T00:00:20.000Z", View(game, state).GetProperty("phaseDueAt").GetString());
        Assert.Equal("Nothing is due yet.", At(game, ref state, "p2", "$tick", T0.AddSeconds(19)).Rejection);

        Assert.True(At(game, ref state, "p2", "$tick", T0.AddSeconds(21)).Accepted);
        Assert.Equal(1, GlobalVar(state, "late").GetInt32());
        Assert.Equal("p2", Current(state));
        // the clock starts again for the next player, from the time of the check
        Assert.Equal("2030-01-01T00:00:41.000Z", View(game, state).GetProperty("phaseDueAt").GetString());
    }

    [Fact]
    public void The_phase_clock_starts_again_when_the_active_players_change_and_not_otherwise()
    {
        var game = Game(TurnClock, 2, 2);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "move", T0.AddSeconds(8)).Accepted);
        Assert.Equal("2030-01-01T00:00:28.000Z", View(game, state).GetProperty("phaseDueAt").GetString()); // p2's turn: 20 s from the move

        var everyone = Game("""
            "vars": [ { "id": "moves", "initial": 0 } ],
            "phases": [ { "id": "free", "active": "all", "timeLimit": "20", "rules": [ { "on": "timeout", "do": "moves = 100;" } ], "actions": ["act"] } ],
            "actions": [ { "id": "act", "effect": "moves += 1;" } ]
            """, 2, 2);
        var s2 = StartAt(everyone, T0);
        Assert.True(At(everyone, ref s2, "p1", "act", T0.AddSeconds(8)).Accepted);
        Assert.Equal("2030-01-01T00:00:20.000Z", View(everyone, s2).GetProperty("phaseDueAt").GetString()); // the same players: no restart
    }

    [Fact]
    public void A_phase_without_a_limit_shows_no_phase_clock_and_a_limit_that_gives_nothing_means_no_limit()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "timeLimit": "n > 0 ? 30 : null", "rules": [ { "on": "timeout", "do": "n = 0;" } ], "actions": ["bump"] } ],
            "actions": [ { "id": "bump", "effect": "n = 1; current = next(me);" } ]
            """, 2, 2);
        var state = StartAt(game, T0);
        Assert.False(View(game, state).TryGetProperty("phaseDueAt", out _));
        Assert.True(At(game, ref state, "p1", "bump", T0.AddSeconds(3)).Accepted);
        Assert.Equal("2030-01-01T00:00:33.000Z", View(game, state).GetProperty("phaseDueAt").GetString());
    }

    [Fact]
    public void A_simultaneous_phase_that_times_out_resolves_the_choices_that_are_in()
    {
        var game = Game("""
            "vars": [ { "id": "best", "initial": -1 }, { "id": "leader", "initial": null }, { "id": "rounds", "initial": 0 } ],
            "phases": [ { "id": "bid", "mode": "simultaneous", "active": "all", "timeLimit": "30", "actions": ["bid"],
                          "rules": [ { "on": "resolved", "do": "rounds += 1; if (rounds >= 2) { endGame([leader]); }" },
                          { "on": "timeout", "do": "log(\"Time!\");" } ] } ],
            "actions": [ { "id": "bid", "params": [ { "name": "amount", "from": "[3, 5]" } ],
                           "effect": "if (amount > best) { best = amount; leader = me; }" } ]
            """, 3, 3);
        var state = StartAt(game, T0, players: 3);
        Assert.True(At(game, ref state, "p2", "bid", T0.AddSeconds(5), new { amount = 5 }).Accepted);
        Assert.Equal("[\"p2\"]", View(game, state).GetProperty("submittedPlayerIds").GetRawText());

        Assert.True(At(game, ref state, "p3", "$tick", T0.AddSeconds(31)).Accepted);
        Assert.Equal(5, GlobalVar(state, "best").GetInt32());
        Assert.Equal("p2", GlobalVar(state, "leader").GetString());
        Assert.Equal(1, GlobalVar(state, "rounds").GetInt32());
        Assert.Contains("Time!", state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()));
        // a new round of submissions began, with a fresh clock
        Assert.Equal(0, View(game, state).GetProperty("submittedPlayerIds").GetArrayLength());
        Assert.Equal("2030-01-01T00:01:01.000Z", View(game, state).GetProperty("phaseDueAt").GetString());
    }

    [Fact]
    public void Leaving_a_phase_drops_its_clock_and_returning_starts_a_new_one()
    {
        var game = Game("""
            "phases": [
              { "id": "a", "timeLimit": "10", "rules": [ { "on": "timeout", "do": "goto(\"b\");" } ], "actions": ["noop"] },
              { "id": "b", "actions": ["back"] } ],
            "actions": [ { "id": "noop", "effect": "log(\"x\");" }, { "id": "back", "effect": "goto(\"a\");" } ]
            """, 1, 2);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "$tick", T0.AddSeconds(11)).Accepted);
        Assert.Equal("b", Phase(state));
        Assert.False(View(game, state).TryGetProperty("phaseDueAt", out _));
        Assert.True(At(game, ref state, "p1", "back", T0.AddSeconds(100)).Accepted);
        Assert.Equal("2030-01-01T00:01:50.000Z", View(game, state).GetProperty("phaseDueAt").GetString());
    }

    // ---- validation ----

    private static string? Problem(string sections, string severity = "error")
    {
        var d = WithSections(sections);
        return Diagnose(d, severity);
    }

    [Fact]
    public void Time_limits_and_timers_are_checked_with_paths()
    {
        Assert.Contains("phases[0].timeLimit", Problem(""" "phases": [ { "id": "main", "timeLimit": "0", "rules": [ { "on": "timeout", "do": "log(\"x\");" } ], "actions": ["noop"] } ] """)!);
        Assert.Contains("phases[0].timeLimit", Problem(""" "phases": [ { "id": "main", "timeLimit": "99999", "rules": [ { "on": "timeout", "do": "log(\"x\");" } ], "actions": ["noop"] } ] """)!);
        Assert.Contains("phases[0].rules[0]: A 'timeout' rule needs the phase to have a 'timeLimit'", Problem(""" "phases": [ { "id": "main", "rules": [ { "on": "timeout", "do": "log(\"x\");" } ], "actions": ["noop"] } ] """)!);
        Assert.Contains("startTimer", Problem(""" "setup": "startTimer(\"a\", 0);" """)!);
        Assert.Contains("startTimer", Problem(""" "setup": "startTimer(\"\", 5);" """)!);
        Assert.Contains("takes 2-3 argument", Problem(""" "setup": "startTimer(\"a\");" """)!);
        Assert.Contains("rules[0].timer", Problem(""" "rules": [ { "id": "r", "on": "timer", "timer": "ghost", "do": "log(\"x\");" } ] """, "warning")!);
        Assert.Contains("rules[0].timer", Problem(""" "rules": [ { "id": "r", "on": "timer", "do": "log(\"x\");" } ] """)!);
        Assert.Contains("timeLimit", Problem(""" "phases": [ { "id": "main", "timeLimit": "30", "actions": ["noop"] } ] """, "warning")!);
    }

    [Fact]
    public void A_timer_started_with_a_computed_name_does_not_draw_the_never_started_warning()
    {
        Assert.Null(Problem(""" "setup": "startTimer(\"t\" + str(1), 5);", "rules": [ { "id": "r", "on": "timer", "timer": "t1", "do": "log(\"x\");" } ] """, "warning"));
    }

    [Fact]
    public void The_new_names_are_in_the_catalog_and_the_event_list_has_check_and_timer()
    {
        using var catalog = GameEngine.Catalog();
        var root = catalog.RootElement;
        var events = root.GetProperty("events").EnumerateArray().Select(e => e.GetProperty("on").GetString()).ToList();
        Assert.Contains("timer", events);
        Assert.Contains("check", events);
        Assert.All(root.GetProperty("events").EnumerateArray(), e => Assert.False(string.IsNullOrWhiteSpace(e.GetProperty("doc").GetString())));
        Assert.Contains("timeLeft", root.GetProperty("functions").EnumerateArray().Select(f => f.GetProperty("name").GetString()));
        var timer = root.GetProperty("events").EnumerateArray().Single(e => e.GetProperty("on").GetString() == "timer");
        Assert.Equal("timer", Assert.Single(timer.GetProperty("names").EnumerateArray()).GetString());
    }

    [Fact]
    public void The_normalized_definition_keeps_the_time_limit_and_loads_again()
    {
        var d = WithSections(TurnClock.Replace("\"vars\":", "\"vars\":"));
        var result = Validate(d);
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(x => x.Message)));
        var again = Validate(result.Normalized!.RootElement.GetRawText());
        Assert.True(again.IsValid);
        Assert.Equal(result.Normalized.RootElement.GetRawText(), again.Normalized!.RootElement.GetRawText());
        Assert.Contains("timeLimit", result.Normalized.RootElement.GetRawText());
    }

    // ---- simulation ----

    [Fact]
    public void The_simulator_runs_a_virtual_clock_so_games_that_only_end_by_time_finish()
    {
        var game = Game("""
            "phases": [ { "id": "main", "timeLimit": "60", "rules": [ { "on": "timeout", "do": "endGame(players);" } ], "actions": ["never"] } ],
            "actions": [ { "id": "never", "require": [ { "when": "false", "message": "No." } ], "effect": "log(\"x\");" } ]
            """, 1, 3);
        foreach (var players in new[] { 1, 2, 3 })
        {
            var report = GameEngine.Simulate(game, players, 20, 5, CancellationToken.None);
            Assert.Equal(20, report.Completed);
            Assert.Equal(0, report.DeadEnds);
            Assert.Empty(report.RuleErrors);
            Assert.Equal(20, report.EndReasons!["time limit of phase 'main'"]);
        }
    }

    [Fact]
    public void The_simulator_lets_time_pass_while_players_act_and_is_reproducible()
    {
        var game = FuseGame();
        var a = GameEngine.Simulate(game, 2, 30, 3, CancellationToken.None);
        var b = GameEngine.Simulate(game, 2, 30, 3, CancellationToken.None);
        Assert.Equal(30, a.Completed);
        Assert.Equal(0, a.DeadEnds);
        Assert.Equal(a.AverageActions, b.AverageActions);
        Assert.Equal(a.FirstGameLog, b.FirstGameLog);
        Assert.Contains("Bang 2", a.FirstGameLog!);
    }

    [Fact]
    public void Simulating_a_game_without_clocks_is_unchanged_by_the_virtual_clock()
    {
        var game = Game(Race, 1, 2);
        var a = GameEngine.Simulate(game, 2, 25, 7, CancellationToken.None);
        Assert.Equal(25, a.Completed);
        Assert.Equal(new[] { "rule 'finish'" }, a.EndReasons!.Keys.ToArray());
    }

    // ---- acting after time has run out (15.3: what is due fires first, whoever's action arrives) ----

    /// <summary>Thirty seconds a turn; running out passes the turn. A fuse from setup goes off after 100 seconds.</summary>
    private const string Timed = """
        "meta": { "name": "Timed", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "vars": [ { "id": "n", "initial": 0 }, { "id": "bangs", "initial": 0 }, { "id": "late", "initial": 0 } ],
        "setup": "startTimer(\"fuse\", 100, \"Fuse\");",
        "phases": [ { "id": "turn", "active": "current", "timeLimit": "30", "rules": [ { "on": "timeout", "do": "late += 1; current = next(current);" } ],
                      "endTurn": { "mode": "auto", "anytime": true, "do": "current = next(me);" }, "actions": ["bump", "ask"] } ],
        "actions": [ { "id": "bump", "label": "Bump", "effect": "n += 1;" },
                     { "id": "ask", "label": "Ask", "effect": "prompt(me, \"q\");" } ],
        "prompts": [ { "id": "q", "text": "\"Well?\"", "timeLimit": "10", "onTimeout": "skip",
                       "choices": [ { "id": "yes", "label": "Yes", "do": "n += 10;" }, { "id": "skip", "label": "Skip" } ] } ],
        "rules": [ { "id": "bang", "on": "timer", "timer": "fuse", "do": "bangs += 1;" } ]
        """;

    [Fact]
    public void A_player_whose_time_has_run_out_cannot_still_move_before_a_clock_check_lands()
    {
        var game = Game(Timed, 2, 2);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "bump", T0.AddSeconds(29)).Accepted);

        var late = At(game, ref state, "p1", "bump", T0.AddSeconds(30.5)); // no $tick has been sent yet
        Assert.Equal("It's not your turn.", late.Rejection);
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
        Assert.Equal("It's not your turn.", At(game, ref state, "p1", "$endTurn", T0.AddSeconds(30.6)).Rejection);
    }

    [Fact]
    public void What_has_run_out_fires_first_and_the_action_is_then_judged_against_the_game_as_it_stands()
    {
        var game = Game(Timed, 2, 2);
        var state = StartAt(game, T0);
        // The other player's move arrives after p1's time: the turn passes to them first, then their move counts.
        var move = At(game, ref state, "p2", "bump", T0.AddSeconds(31));
        Assert.True(move.Accepted, move.Rejection);
        Assert.Equal(1, GlobalVar(state, "late").GetInt32());
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
        Assert.Equal("p2", Current(state));
        // Their own 30 seconds started when the turn passed (at the time of the action), not at the old deadline.
        Assert.Equal("Nothing is due yet.", At(game, ref state, "p1", "$tick", T0.AddSeconds(60)).Rejection);
        Assert.True(At(game, ref state, "p1", "$tick", T0.AddSeconds(61)).Accepted);
    }

    [Fact]
    public void A_timer_that_has_run_out_fires_before_an_ordinary_action_and_that_action_cannot_be_taken_back()
    {
        var d = Definition(Timed);
        d["phases"]![0]!.AsObject().Remove("timeLimit");
        d["phases"]![0]!.AsObject().Remove("rules");
        var game = Compile(d);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "bump", T0.AddSeconds(1)).Accepted);
        Assert.True(View(game, state).GetProperty("undo").GetProperty("available").GetBoolean());

        var after = At(game, ref state, "p1", "bump", T0.AddSeconds(101));
        Assert.True(after.Accepted, after.Rejection);
        Assert.Equal(1, GlobalVar(state, "bangs").GetInt32());
        Assert.Equal(2, GlobalVar(state, "n").GetInt32());
        Assert.False(View(game, state).GetProperty("undo").GetProperty("available").GetBoolean()); // a timer fired: nothing before it comes back
        Assert.Equal("There is nothing to take back.", At(game, ref state, "p1", "$undo", T0.AddSeconds(101)).Rejection);
        Assert.Equal("Nothing is due yet.", At(game, ref state, "p2", "$tick", T0.AddSeconds(102)).Rejection);
    }

    [Fact]
    public void An_answer_that_arrives_after_the_question_ran_out_is_too_late()
    {
        var d = Definition(Timed);
        d["phases"]![0]!.AsObject().Remove("timeLimit");
        d["phases"]![0]!.AsObject().Remove("rules");
        var game = Compile(d);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "ask", T0).Accepted);
        var id = View(game, state).GetProperty("prompts")[0].GetProperty("id").GetString();

        var late = At(game, ref state, "p1", "$answer", T0.AddSeconds(10.5), new { prompt = id, choice = "yes" });
        Assert.Equal("That question is no longer open.", late.Rejection);
        Assert.Equal(0, GlobalVar(state, "n").GetInt32());
        // In time, it counts.
        Assert.True(At(game, ref state, "p1", "$answer", T0.AddSeconds(9.5), new { prompt = id, choice = "yes" }).Accepted);
        Assert.Equal(10, GlobalVar(state, "n").GetInt32());
    }

    [Fact]
    public void A_move_cannot_be_taken_back_once_time_has_run_out()
    {
        var game = Game(Timed, 2, 2);
        var state = StartAt(game, T0);
        Assert.True(At(game, ref state, "p1", "bump", T0.AddSeconds(29)).Accepted);
        Assert.True(At(game, ref state, "p1", "$undo", T0.AddSeconds(29.5)).Accepted);
        Assert.True(At(game, ref state, "p1", "bump", T0.AddSeconds(29.8)).Accepted);
        var late = At(game, ref state, "p1", "$undo", T0.AddSeconds(30.5));
        Assert.Equal("Time has run out, so that can no longer be taken back.", late.Rejection);
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
    }
}
