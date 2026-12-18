using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Ending your own turn (format reference, 20.3): a change of turn is held until the player says so.</summary>
public class EndTurnTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private const string Tabletop = """
        "meta": { "name": "Tabletop", "minPlayers": 2, "maxPlayers": 3, "undo": "turn" },
        "vars": [ { "id": "tiles", "initial": 0 }, { "id": "wardens", "initial": 0 }, { "id": "laps", "initial": 0 }, { "id": "scored", "initial": 0 } ],
        "phases": [ { "id": "play", "endTurn": "manual", "actions": ["lay", "warden"] } ],
        "actions": [
          { "id": "lay", "label": "Lay a tile", "effect": "tiles += 1; current = next(me);" },
          { "id": "warden", "label": "Place a warden", "effect": "wardens += 1;" } ],
        "rules": [
          { "id": "lap", "on": "turn", "do": "laps += 1;" },
          { "id": "tally", "on": "always", "settle": "turnEnd", "if": "scored < tiles", "do": "scored = tiles;" },
          { "id": "win", "on": "always", "if": "tiles >= 3", "do": "endGame(players);" } ]
        """;

    private static CompiledGame TabletopGame() => Game(Tabletop, 2, 3);

    private static JsonElement View(CompiledGame g, JsonDocument s, string p) => PromptTests.View(g, s, p);

    private static ApplyResult End(CompiledGame game, ref JsonDocument state, string player = "p1") =>
        Do(game, ref state, player, "$answer", new { prompt = PromptTests.OpenPromptId(game, state, player), choice = "end" });

    [Fact]
    public void A_move_that_would_hand_on_the_turn_is_held_until_the_player_ends_their_turn()
    {
        var game = TabletopGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "lay").Accepted);

        Assert.Equal("p1", Current(state));
        Assert.Equal(1, GlobalVar(state, "tiles").GetInt32());
        Assert.Equal(0, GlobalVar(state, "laps").GetInt32());
        Assert.Equal(["$answer:end", "$answer:back"], PromptTests.LegalTypes(game, state, "p1"));
        var prompt = View(game, state, "p1").GetProperty("prompts")[0];
        Assert.Equal("Your turn is done.", prompt.GetProperty("text").GetString());
        Assert.Equal(["end", "back"], prompt.GetProperty("choices").EnumerateArray().Select(c => c.GetProperty("id").GetString()).ToArray());
        Assert.Equal("Player 1 is finishing their turn", View(game, state, "p2").GetProperty("waitingOn")[0].GetProperty("text").GetString());
        Assert.Equal("Answer the open question first.", Do(game, ref state, "p1", "warden").Rejection);

        Assert.True(End(game, ref state).Accepted);
        Assert.Equal("p2", Current(state));
        Assert.Equal(1, GlobalVar(state, "laps").GetInt32()); // on: "turn" rules run when the turn is handed on
        Assert.Empty(View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void A_move_that_keeps_the_turn_is_not_held_and_the_player_may_still_act_after_laying_a_tile_is_taken_back()
    {
        var game = TabletopGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "warden").Accepted);
        Assert.Empty(View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Do(game, ref state, "p1", "lay");
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "back" }).Accepted);
        Assert.Equal(0, GlobalVar(state, "tiles").GetInt32());
        Assert.Equal(1, GlobalVar(state, "wardens").GetInt32()); // only the held move was taken back
        Assert.Equal("p1", Current(state));
        Assert.Empty(View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Contains("warden", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void Undo_while_a_turn_is_waiting_to_end_is_offered_as_taking_back_the_move_and_a_second_take_back_goes_further()
    {
        var game = TabletopGame();
        var state = Start(game);
        Do(game, ref state, "p1", "warden");
        Do(game, ref state, "p1", "lay");
        Assert.Equal(2, View(game, state, "p1").GetProperty("undo").GetProperty("steps").GetInt32());
        Do(game, ref state, "p1", "$undo");
        Assert.Equal(1, GlobalVar(state, "wardens").GetInt32());
        Do(game, ref state, "p1", "$undo");
        Assert.Equal(0, GlobalVar(state, "wardens").GetInt32());
    }

    [Fact]
    public void Standing_rules_marked_turn_end_wait_until_the_turn_is_handed_on_but_others_keep_the_table_truthful()
    {
        var game = TabletopGame();
        var state = Start(game);
        Do(game, ref state, "p1", "lay");
        Assert.Equal(0, GlobalVar(state, "scored").GetInt32());
        End(game, ref state);
        Assert.Equal(1, GlobalVar(state, "scored").GetInt32());
    }

    [Fact]
    public void The_end_of_the_game_is_held_too_and_nothing_is_half_applied_until_end_turn()
    {
        var game = TabletopGame();
        var state = Start(game);
        state = Edit(state, s => SetGlobal(s, "tiles", 2));
        Do(game, ref state, "p1", "lay");
        Assert.Equal(3, GlobalVar(state, "tiles").GetInt32());
        Assert.False(View(game, state, "p1").GetProperty("result").ValueKind == JsonValueKind.Object);
        Assert.Equal("p1", Current(state));
        End(game, ref state);
        Assert.Equal(JsonValueKind.Object, View(game, state, "p1").GetProperty("result").ValueKind);
        Assert.Equal(2, View(game, state, "p1").GetProperty("result").GetProperty("winners").GetArrayLength());
    }

    [Fact]
    public void A_pending_end_survives_being_stored_and_a_time_limit_applies_it_without_the_on_timeout_script()
    {
        var game = Game("""
            "meta": { "name": "Timed", "minPlayers": 2, "maxPlayers": 2 },
            "vars": [ { "id": "timeouts", "initial": 0 } ],
            "phases": [ { "id": "play", "endTurn": "manual", "timeLimit": "30", "rules": [ { "on": "timeout", "do": "timeouts += 1; current = next(me);" } ], "actions": ["lay"] } ],
            "actions": [ { "id": "lay", "effect": "current = next(me);" } ]
            """, 2, 2);
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        state = GameEngine.Apply(game, state.RootElement, "p1", Action("lay"), T0.AddSeconds(5)).NewState!;
        Assert.Equal("p1", Current(state));
        var reloaded = JsonDocument.Parse(state.RootElement.GetRawText());
        var ticked = GameEngine.Apply(game, reloaded.RootElement, "p2", Action("$tick"), T0.AddSeconds(31));
        Assert.True(ticked.Accepted, ticked.Rejection);
        Assert.Equal("p2", Current(ticked.NewState!));
        Assert.Equal(0, GlobalVar(ticked.NewState!, "timeouts").GetInt32()); // the move was done; the time only said "End turn"
        Assert.Empty(View(game, ticked.NewState!, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void End_turn_anytime_adds_a_choice_that_runs_its_script_and_the_phase_change_of_the_same_player_is_not_held()
    {
        var game = Game("""
            "meta": { "name": "Anytime", "minPlayers": 2, "maxPlayers": 2 },
            "vars": [ { "id": "steps", "initial": 0 }, { "id": "ended", "initial": 0 } ],
            "phases": [ { "id": "build", "endTurn": { "mode": "manual", "anytime": true, "do": "ended += 1; current = next(me);" }, "actions": ["step", "toWarden"] },
                        { "id": "warden", "endTurn": "manual", "actions": ["finish"] } ],
            "actions": [ { "id": "step", "effect": "steps += 1;" },
                         { "id": "toWarden", "effect": "goto(\"warden\");" },
                         { "id": "finish", "effect": "current = next(me); goto(\"build\");" } ]
            """, 2, 2);
        var state = Start(game);
        Assert.Contains("$endTurn", PromptTests.LegalTypes(game, state, "p1"));
        Do(game, ref state, "p1", "toWarden");
        Assert.Equal("warden", Phase(state)); // the same player stays active: nothing to hold
        Do(game, ref state, "p1", "finish");
        Assert.Equal("warden", Phase(state)); // handing on is held, and so is the phase change after it
        Assert.Equal("p1", Current(state));
        End(game, ref state);
        Assert.Equal("build", Phase(state));
        Assert.Equal("p2", Current(state));

        Do(game, ref state, "p2", "$endTurn");
        Assert.Equal("p1", Current(state));
        Assert.Equal(1, GlobalVar(state, "ended").GetInt32());
        Assert.False(Do(game, ref state, "p2", "$endTurn").Accepted);
    }

    [Fact]
    public void A_designers_own_prompt_can_replace_the_built_in_end_of_turn_question()
    {
        var game = Game("""
            "meta": { "name": "Own", "minPlayers": 2, "maxPlayers": 2 },
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "play", "endTurn": { "mode": "manual", "prompt": "done" }, "actions": ["lay"] } ],
            "actions": [ { "id": "lay", "effect": "n += 1; current = next(me);" } ],
            "prompts": [ { "id": "done", "text": "\"All finished?\"",
                           "choices": [ { "id": "yes", "label": "Pass the dice", "do": "endTurnNow();" } ] } ]
            """, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "lay");
        var prompt = View(game, state, "p1").GetProperty("prompts")[0];
        Assert.Equal("All finished?", prompt.GetProperty("text").GetString());
        Do(game, ref state, "p1", "$answer", new { prompt = prompt.GetProperty("id").GetString(), choice = "yes" });
        Assert.Equal("p2", Current(state));
    }

    [Fact]
    public void Manual_end_of_turn_is_checked_when_the_game_is_validated()
    {
        var d = Definition(Tabletop);
        d["phases"]![0]!["mode"] = "simultaneous";
        Assert.Contains("simultaneous phase has no turn to end", Diagnose(d)!);
        d = Definition(Tabletop);
        d["phases"]![0]!["endTurn"] = new System.Text.Json.Nodes.JsonObject { ["anytime"] = true };
        Assert.Contains("'anytime' needs a 'do'", Diagnose(d)!);
        d = Definition(Tabletop);
        d["phases"]![0]!["endTurn"] = new System.Text.Json.Nodes.JsonObject { ["prompt"] = "ghost" };
        Assert.Contains("There is no prompt 'ghost'", Diagnose(d)!);
        d = Definition(Tabletop);
        d["rules"]![0]!["settle"] = "turnEnd";
        Assert.Contains("'settle' belongs to standing rules", Diagnose(d)!);
    }

    [Fact]
    public void Random_bots_press_end_turn_when_it_is_the_only_choice_and_games_finish()
    {
        var report = GameEngine.Simulate(TabletopGame(), 2, 40, 11, CancellationToken.None);
        Assert.Equal(40, report.Completed);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(0, report.DeadEnds);
    }

    [Fact]
    public void Settings_survive_the_normalizer_and_every_new_setting_round_trips()
    {
        var d = Definition(Tabletop);
        d["meta"]!["confirm"] = "last";
        d["phases"]![0]!["confirm"] = "none";
        d["actions"]![0]!["confirm"] = "\"Lay it?\"";
        d["actions"]![1]!["undo"] = false;
        var first = Validate(d).Normalized!.RootElement.GetRawText();
        var second = Validate(first).Normalized!.RootElement.GetRawText();
        Assert.Equal(first, second);
        Assert.Contains("\"endTurn\"", first);
        Assert.Contains("\"settle\":\"turnEnd\"", first);
        Assert.Contains("\"undo\":false", first);
    }
}
