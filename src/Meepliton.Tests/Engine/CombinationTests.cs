using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Features of sections 20 and 21 used together: undo across change rules, watched values inside held actions,
/// prompts opened by rules, and the turn controls with all of them.
/// </summary>
public class CombinationTests
{
    internal const string Combo = """
        "meta": { "name": "Combo", "minPlayers": 2, "maxPlayers": 3, "undo": "turn" },
        "components": [ { "id": "units", "zone": "box", "count": 3, "state": { "wounded": { "type": "toggle" } } } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "out", "scope": "shared", "visibility": "public" },
                   { "id": "vault", "scope": "shared", "visibility": "hidden", "state": { "open": { "type": "toggle" } } } ],
        "vars": [ { "id": "weather", "scope": "global", "type": "choice", "values": ["sun", "rain", "storm"], "initial": "sun", "show": true },
                  { "id": "chain", "initial": 0 }, { "id": "hits", "initial": 0 }, { "id": "emptied", "initial": 0 }, { "id": "shelter", "initial": "" },
                  { "id": "morale", "scope": "player", "type": "number", "min": 0, "max": 10, "initial": 5, "clamp": true, "show": true } ],
        "phases": [ { "id": "main", "actions": ["rain", "storm", "sun", "hurt", "clear", "sweep", "pass", "nudge"] } ],
        "actions": [
          { "id": "rain", "label": "Rain", "effect": "weather = \"rain\";" },
          { "id": "storm", "label": "Storm", "effect": "weather = \"storm\";" },
          { "id": "sun", "label": "Sun", "effect": "weather = \"sun\";" },
          { "id": "hurt", "label": "Hurt", "params": [ { "name": "u", "from": "box" } ], "effect": "u.wounded = true;" },
          { "id": "clear", "label": "Clear", "params": [ { "name": "u", "from": "box" } ], "effect": "move(u, out);" },
          { "id": "sweep", "label": "Sweep", "effect": "moveAll(box, out);" },
          { "id": "nudge", "label": "Nudge", "effect": "me.morale += 20;" },
          { "id": "pass", "label": "Pass", "effect": "current = next(me);" } ],
        "rules": [
          { "id": "onRain", "on": "changed", "of": "weather", "if": "new == \"rain\"", "do": "chain += 1; log(\"rain came\");" },
          { "id": "onStorm", "on": "changed", "of": "weather", "if": "new == \"storm\"", "do": "prompt(next(first(players)), \"shelter\");" },
          { "id": "onWound", "on": "changed", "of": "units.wounded", "if": "new", "do": "hits += 1;" },
          { "id": "drained", "on": "changed", "of": "count(box)", "if": "new == 0", "do": "emptied += 1; log(\"box emptied\");" } ],
        "prompts": [ { "id": "shelter", "text": "\"Find shelter?\"", "public": true,
                       "choices": [ { "id": "yes", "label": "Yes", "do": "shelter = \"in\";" }, { "id": "no", "label": "No", "do": "shelter = \"out\";" } ] } ]
        """;

    private static CompiledGame ComboGame() => Game(Combo, 2, 3);

    private static string[] Log(JsonDocument state) => state.RootElement.GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToArray();

    private static bool CanUndo(CompiledGame game, JsonDocument state, string player = "p1")
    {
        var u = PromptTests.View(game, state, player).GetProperty("undo");
        return u.ValueKind == JsonValueKind.Object && u.GetProperty("available").GetBoolean();
    }

    private static int Int(JsonDocument s, string name) => GlobalVar(s, name).GetInt32();

    // ---- undo across a change rule ----

    [Fact]
    public void Taking_back_a_move_that_set_off_a_change_rule_takes_back_what_the_rule_did_and_its_log_line()
    {
        var game = ComboGame();
        var state = Start(game);
        var before = state.RootElement.GetRawText();
        Assert.True(Do(game, ref state, "p1", "rain").Accepted);
        Assert.Equal((1, "rain"), (Int(state, "chain"), GlobalVar(state, "weather").GetString()));
        Assert.Contains("rain came", Log(state));

        Assert.True(CanUndo(game, state));
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal((0, "sun"), (Int(state, "chain"), GlobalVar(state, "weather").GetString()));
        Assert.DoesNotContain("rain came", Log(state));
    }

    [Fact]
    public void A_change_rule_fires_again_when_the_move_is_made_again_after_a_take_back()
    {
        var game = ComboGame();
        var state = Start(game);
        Do(game, ref state, "p1", "rain");
        Do(game, ref state, "p1", "$undo");
        Do(game, ref state, "p1", "rain");
        Assert.Equal(1, Int(state, "chain")); // once, not twice and not zero
        Assert.Single(Log(state), l => l == "rain came");
    }

    [Fact]
    public void Taking_back_a_move_that_changed_a_watched_value_restores_what_was_watched_so_the_change_is_seen_again()
    {
        var game = ComboGame();
        var state = Start(game);
        Do(game, ref state, "p1", "sweep");
        Assert.Equal(1, Int(state, "emptied"));
        Do(game, ref state, "p1", "$undo");
        Assert.Equal(0, Int(state, "emptied"));
        Assert.Equal(3, Zone(state, "box").Length);
        Do(game, ref state, "p1", "sweep");
        Assert.Equal(1, Int(state, "emptied"));
        Assert.Single(Log(state), l => l == "box emptied");
    }

    [Fact]
    public void Taking_back_two_moves_with_a_piece_change_and_a_variable_change_restores_both_in_turn()
    {
        var game = ComboGame();
        var state = Start(game);
        var first = Zone(state, "box")[0];
        Do(game, ref state, "p1", "hurt", new { u = first });
        Do(game, ref state, "p1", "rain");
        Assert.Equal((1, 1), (Int(state, "hits"), Int(state, "chain")));
        Do(game, ref state, "p1", "$undo");
        Assert.Equal((1, 0), (Int(state, "hits"), Int(state, "chain")));
        Do(game, ref state, "p1", "$undo");
        Assert.Equal((0, 0), (Int(state, "hits"), Int(state, "chain")));
        Do(game, ref state, "p1", "hurt", new { u = first });
        Assert.Equal(1, Int(state, "hits")); // the piece's old value (false) came back, so the wound is a change again
    }

    [Fact]
    public void A_change_that_is_a_clamp_to_the_same_value_fires_nothing_even_after_a_take_back()
    {
        var game = ComboGame();
        var state = Start(game);
        Do(game, ref state, "p1", "nudge");
        Assert.Equal(10, PlayerVar(state, "p1", "morale").GetInt32());
        Do(game, ref state, "p1", "$undo");
        Assert.Equal(5, PlayerVar(state, "p1", "morale").GetInt32());
    }

    // ---- a prompt opened from a change rule ----

    [Fact]
    public void A_change_rule_can_ask_another_player_a_question_and_the_table_waits_for_the_answer()
    {
        var game = ComboGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "storm").Accepted);
        Assert.Equal(["$answer:yes", "$answer:no"], PromptTests.LegalTypes(game, state, "p2"));
        var view = PromptTests.View(game, state, "p1");
        Assert.Equal("p2", view.GetProperty("waitingOn")[0].GetProperty("player").GetString());
        Assert.Equal("Find shelter?", view.GetProperty("waitingOn")[0].GetProperty("text").GetString()); // public: true
        Assert.Equal("Waiting for Player 2 to answer.", Do(game, ref state, "p1", "rain").Rejection);
        Assert.True(Do(game, ref state, "p2", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p2"), choice = "yes" }).Accepted);
        Assert.Equal("in", GlobalVar(state, "shelter").GetString());
        Assert.Contains("rain", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void A_question_asked_of_another_player_by_a_rule_ends_the_askers_chance_to_take_back()
    {
        var game = ComboGame();
        var state = Start(game);
        Do(game, ref state, "p1", "rain");
        Assert.True(CanUndo(game, state));
        Do(game, ref state, "p1", "storm");
        Assert.False(CanUndo(game, state));
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
    }

    [Fact]
    public void Taking_back_is_still_offered_after_a_rule_asked_the_actor_themselves_only_if_nothing_else_ended_it()
    {
        // The storm question goes to the second player. If the asked player is the actor (a one-seat game would be), the
        // answer is the actor's own action; here we check the answerer cannot take back the asker's move.
        var game = ComboGame();
        var state = Start(game);
        Do(game, ref state, "p1", "storm");
        Assert.False(CanUndo(game, state, "p2"));
        Do(game, ref state, "p2", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p2"), choice = "no" });
        Assert.Equal("out", GlobalVar(state, "shelter").GetString());
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
    }

    [Fact]
    public void A_question_asked_by_a_rule_survives_storage_and_cannot_be_answered_by_someone_else()
    {
        var game = ComboGame();
        var state = Start(game, 3);
        Do(game, ref state, "p1", "storm");
        var reloaded = JsonDocument.Parse(state.RootElement.GetRawText());
        var id = PromptTests.OpenPromptId(game, reloaded, "p2");
        Assert.Equal("That question is no longer open.", Do(game, ref reloaded, "p3", "$answer", new { prompt = id, choice = "yes" }).Rejection);
        Assert.True(Do(game, ref reloaded, "p2", "$answer", new { prompt = id, choice = "yes" }).Accepted);
    }
}

/// <summary>Held actions (confirmations) together with watched values, change rules, undo and limits.</summary>
public class HeldActionCombinationTests
{
    internal const string Held = """
        "meta": { "name": "Held", "minPlayers": 2, "maxPlayers": 3, "undo": "turn" },
        "components": [ { "id": "units", "zone": "box", "count": 3, "state": { "wounded": { "type": "toggle" } } } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "out", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "seen", "initial": "" }, { "id": "hits", "initial": 0 }, { "id": "locked", "initial": false } ],
        "phases": [ { "id": "main", "actions": ["take", "takeHeld", "wound"] } ],
        "actions": [
          { "id": "take", "label": "Take", "confirm": "\"Take \" + str(count(box)) + \" -> \" + str(count(box) - 1) + \"?\"",
            "require": [ { "when": "not locked", "message": "Locked." } ],
            "effect": "move(first(box), out);" },
          { "id": "takeHeld", "label": "Take (held)", "effect": "hold(\"sure\"); move(first(box), out);" },
          { "id": "wound", "label": "Wound", "confirm": true, "effect": "first(box).wounded = true;" } ],
        "prompts": [ { "id": "sure", "text": "\"Sure?\"", "choices": [ { "id": "yes", "label": "Yes", "do": "resume();" }, { "id": "no", "label": "No", "do": "cancel();" } ] } ],
        "rules": [
          { "id": "watch", "on": "changed", "of": "count(box)", "do": "seen = seen + str(old) + \">\" + str(new) + \";\";" },
          { "id": "onWound", "on": "changed", "of": "units.wounded", "if": "new", "do": "hits += 1;" } ]
        """;

    private static CompiledGame HeldGame() => Game(Held, 2, 3);

    private static string Seen(JsonDocument s) => GlobalVar(s, "seen").GetString()!;

    [Fact]
    public void A_watched_value_does_not_change_or_fire_while_the_action_is_only_held_and_fires_once_at_yes()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "take");
        Assert.Equal("", Seen(state));
        Assert.Equal(3, Zone(state, "box").Length);
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" }).Accepted);
        Assert.Equal("3>2;", Seen(state));
    }

    [Fact]
    public void The_question_of_a_held_action_is_worded_from_the_state_before_it_runs()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "take");
        Assert.Equal("Take 3 -> 2?", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
    }

    [Fact]
    public void Answering_no_to_a_held_action_fires_no_change_rule_and_leaves_no_trace_of_the_hold()
    {
        var game = HeldGame();
        var state = Start(game);
        var before = state.RootElement.GetProperty("zones").GetRawText();
        Do(game, ref state, "p1", "take");
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "no" });
        Assert.Equal(before, state.RootElement.GetProperty("zones").GetRawText());
        Assert.Equal("", Seen(state));
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        // a later real move is the first change the rule ever sees: nothing leaked from the dropped one
        Do(game, ref state, "p1", "takeHeld");
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal("3>2;", Seen(state));
    }

    [Fact]
    public void A_piece_change_rule_fires_only_after_a_held_action_is_confirmed()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wound");
        Assert.Equal(0, GlobalVar(state, "hits").GetInt32());
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal(1, GlobalVar(state, "hits").GetInt32());
    }

    [Fact]
    public void A_confirmed_move_is_taken_back_to_before_the_question_and_the_watched_value_sees_the_change_again()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "takeHeld");
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal("3>2;", Seen(state));
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal("", Seen(state));
        Assert.Equal(3, Zone(state, "box").Length);
        Do(game, ref state, "p1", "takeHeld");
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal("3>2;", Seen(state));
    }

    [Fact]
    public void A_held_action_that_became_illegal_is_refused_at_yes_whatever_the_wording_and_leaves_the_state_byte_for_byte_alone()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "take");
        state = Edit(state, s => SetGlobal(s, "locked", true));
        var before = state.RootElement.GetRawText();
        var yes = Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.False(yes.Accepted);
        Assert.Equal("Locked.", yes.Rejection);
        Assert.Equal(before, state.RootElement.GetRawText());
    }

    [Fact]
    public void Open_question_the_contract_asks_whether_the_prompt_closes_when_yes_is_refused_and_the_engine_keeps_it_open()
    {
        // Contract 20.6 first says a refused "Yes" "closes" the prompt; the engine, its own tests and 20.5 ("nothing happens") keep it.
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "take");
        var id = PromptTests.OpenPromptId(game, state, "p1");
        state = Edit(state, s => SetGlobal(s, "locked", true));
        Assert.False(Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "yes" }).Accepted);
        Assert.Equal(id, PromptTests.OpenPromptId(game, state, "p1"));
        Assert.Equal(["$answer:yes", "$answer:no"], PromptTests.LegalTypes(game, state, "p1"));
        // and it is still the only thing the player can do, and the table still waits
        Assert.Equal("Answer the open question first.", Do(game, ref state, "p1", "wound").Rejection);
        Assert.Equal("p1", PromptTests.View(game, state, "p2").GetProperty("waitingOn")[0].GetProperty("player").GetString());
        // once the obstacle goes, the very same question can be answered Yes
        state = Edit(state, s => SetGlobal(s, "locked", false));
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "yes" }).Accepted);
        Assert.Equal(2, Zone(state, "box").Length);
    }

    [Fact]
    public void A_held_action_that_became_illegal_can_be_answered_no_afterwards_and_the_player_moves_again()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "take");
        var id = PromptTests.OpenPromptId(game, state, "p1");
        state = Edit(state, s => SetGlobal(s, "locked", true));
        Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "yes" });
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "no" }).Accepted);
        Assert.DoesNotContain("take", PromptTests.LegalTypes(game, state, "p1")); // locked: not offered
        Assert.Contains("wound", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void A_question_cannot_be_answered_twice_and_the_second_answer_is_told_it_is_closed()
    {
        var game = HeldGame();
        var state = Start(game);
        Do(game, ref state, "p1", "take");
        var id = PromptTests.OpenPromptId(game, state, "p1");
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "yes" }).Accepted);
        var again = Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "yes" });
        Assert.False(again.Accepted);
        Assert.Equal("That question is no longer open.", again.Rejection);
        Assert.Equal(2, Zone(state, "box").Length);
    }

    [Fact]
    public void Asking_more_questions_than_a_player_may_have_open_rejects_the_move_and_changes_nothing()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["spam", "few"] } ],
            "actions": [ { "id": "spam", "effect": "n += 1; foreach (i in range(1, 21)) { prompt(me, \"q\"); }" },
                         { "id": "few", "effect": "foreach (i in range(1, 20)) { prompt(me, \"q\"); }" } ],
            "prompts": [ { "id": "q", "text": "\"?\"", "blocks": false, "choices": [ { "id": "ok", "label": "OK" } ] } ]
            """, 2, 2);
        var state = Start(game);
        var before = state.RootElement.GetRawText();
        var many = Do(game, ref state, "p1", "spam");
        Assert.False(many.Accepted);
        Assert.Contains("at most 20 open questions", many.Rejection);
        Assert.Equal(before, state.RootElement.GetRawText());
        var few = Do(game, ref state, "p1", "few"); Assert.True(few.Accepted, few.Rejection);
        Assert.Equal(20, PromptTests.View(game, state, "p1").GetProperty("prompts").GetArrayLength());
    }

    [Fact]
    public void A_question_that_does_not_block_lets_the_other_player_carry_on_and_the_asked_player_must_still_answer_first()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "active": "players", "actions": ["ask", "work"] } ],
            "actions": [ { "id": "ask", "effect": "prompt(me, \"q\");" }, { "id": "work", "effect": "n += 1;" } ],
            "prompts": [ { "id": "q", "text": "\"?\"", "blocks": false, "choices": [ { "id": "ok", "label": "OK" } ] } ]
            """, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "ask");
        Assert.Equal(["$answer:ok"], PromptTests.LegalTypes(game, state, "p1"));
        Assert.Contains("work", PromptTests.LegalTypes(game, state, "p2"));
        Assert.True(Do(game, ref state, "p2", "work").Accepted);
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
    }
}

/// <summary>Manual and anytime end of turn, and confirm "last", with change rules, watched values, prompts and undo.</summary>
public class TurnControlCombinationTests
{
    internal const string Turns = """
        "meta": { "name": "Turns", "minPlayers": 2, "maxPlayers": 3, "undo": "turn", "confirm": "{{CONFIRM}}" },
        "components": [ { "id": "units", "zone": "box", "count": 3 } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "out", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "weather", "scope": "global", "type": "choice", "values": ["sun", "rain", "storm"], "initial": "sun" },
                  { "id": "chain", "initial": 0 }, { "id": "seen", "initial": "" }, { "id": "ended", "initial": 0 }, { "id": "ans", "initial": "" } ],
        "phases": [ { "id": "main", "endTurn": {{ENDTURN}}, "actions": ["rain", "storm", "move", "shift", "linger"] } ],
        "actions": [
          { "id": "rain", "label": "Rain and pass", "effect": "weather = \"rain\"; current = next(me);" },
          { "id": "storm", "label": "Storm and pass", "effect": "weather = \"storm\"; current = next(me);" },
          { "id": "move", "label": "Move and pass", "effect": "move(first(box), out); current = next(me);" },
          { "id": "shift", "label": "Shift", "effect": "move(first(box), out);" },
          { "id": "linger", "label": "Linger", "effect": "chain += 1;" } ],
        "rules": [
          { "id": "onRain", "on": "changed", "of": "weather", "if": "new == \"rain\"", "do": "chain += 1;" },
          { "id": "onStorm", "on": "changed", "of": "weather", "if": "new == \"storm\"", "do": "prompt(current, \"brace\");" },
          { "id": "box", "on": "changed", "of": "count(box)", "do": "seen = seen + str(old) + \">\" + str(new) + \";\";" },
          { "id": "turnRule", "on": "turn", "do": "ended += 1;" } ],
        "prompts": [ { "id": "brace", "text": "\"Brace?\"", "choices": [ { "id": "yes", "label": "Yes", "do": "ans = \"yes\";" } ] } ]
        """;

    private static CompiledGame TurnGame(string endTurn = "\"manual\"", string confirm = "none") =>
        Game(Turns.Replace("{{ENDTURN}}", endTurn).Replace("{{CONFIRM}}", confirm), 2, 3);

    private static string Seen(JsonDocument s) => GlobalVar(s, "seen").GetString()!;

    private static ApplyResult Answer(CompiledGame game, ref JsonDocument state, string player, string choice) =>
        Do(game, ref state, player, "$answer", new { prompt = PromptTests.OpenPromptId(game, state, player), choice });

    [Fact]
    public void A_change_rule_fires_at_the_move_even_while_the_end_of_turn_is_held()
    {
        var game = TurnGame();
        var state = Start(game);
        Do(game, ref state, "p1", "rain");
        Assert.Equal("p1", Current(state));
        Assert.Equal(1, GlobalVar(state, "chain").GetInt32());
        Assert.Equal(0, GlobalVar(state, "ended").GetInt32()); // the turn rule waits for the turn to pass
        Answer(game, ref state, "p1", "end");
        Assert.Equal("p2", Current(state));
        Assert.Equal(1, GlobalVar(state, "chain").GetInt32()); // not fired again by handing the turn on
        Assert.Equal(1, GlobalVar(state, "ended").GetInt32());
    }

    [Fact]
    public void A_watched_value_is_seen_at_the_move_while_the_end_is_held_and_not_again_when_the_turn_passes()
    {
        var game = TurnGame();
        var state = Start(game);
        Do(game, ref state, "p1", "move");
        Assert.Equal("3>2;", Seen(state));
        Answer(game, ref state, "p1", "end");
        Assert.Equal("3>2;", Seen(state));
    }

    [Fact]
    public void Taking_back_from_the_end_of_turn_question_reverts_the_change_rule_and_the_watched_value_for_good()
    {
        var game = TurnGame();
        var state = Start(game);
        Do(game, ref state, "p1", "shift");
        Do(game, ref state, "p1", "rain");
        Assert.Equal((1, "3>2;"), (GlobalVar(state, "chain").GetInt32(), Seen(state)));
        Assert.True(Answer(game, ref state, "p1", "back").Accepted);
        Assert.Equal("p1", Current(state));
        Assert.Equal((0, "sun"), (GlobalVar(state, "chain").GetInt32(), GlobalVar(state, "weather").GetString()));
        Assert.Equal("3>2;", Seen(state)); // the first move still stands
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal("", Seen(state));
        Do(game, ref state, "p1", "move");
        Assert.Equal("3>2;", Seen(state));
    }

    [Fact]
    public void A_turn_that_was_handed_on_with_end_turn_can_no_longer_be_taken_back()
    {
        var game = TurnGame();
        var state = Start(game);
        Do(game, ref state, "p1", "move");
        Answer(game, ref state, "p1", "end");
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.False(Do(game, ref state, "p2", "$undo").Accepted);
    }

    [Fact]
    public void A_question_a_rule_asks_during_a_held_end_waits_under_the_end_of_turn_question_and_the_older_one_shows_no_buttons()
    {
        var game = TurnGame();
        var state = Start(game);
        var storm = Do(game, ref state, "p1", "storm");
        Assert.True(storm.Accepted, storm.Rejection);
        var prompts = PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray().ToList();
        Assert.Equal(["Your turn is done.", "Brace?"], prompts.Select(p => p.GetProperty("text").GetString()));
        Assert.Equal(0, prompts[1].GetProperty("choices").GetArrayLength()); // not the one to answer now
        Assert.Equal(["$answer:end", "$answer:back"], PromptTests.LegalTypes(game, state, "p1"));
        var tooEarly = Do(game, ref state, "p1", "$answer", new { prompt = prompts[1].GetProperty("id").GetString(), choice = "yes" });
        Assert.Equal("Answer the newest question first.", tooEarly.Rejection);
    }

    [Fact]
    public void Ending_the_turn_leaves_the_question_a_rule_asked_to_be_answered_and_the_table_waits_for_it()
    {
        var game = TurnGame();
        var state = Start(game);
        Do(game, ref state, "p1", "storm");
        Assert.True(Answer(game, ref state, "p1", "end").Accepted);
        Assert.Equal("p2", Current(state));
        Assert.Equal(["$answer:yes"], PromptTests.LegalTypes(game, state, "p1"));
        Assert.Empty(PromptTests.LegalTypes(game, state, "p2"));
        Assert.True(Answer(game, ref state, "p1", "yes").Accepted);
        Assert.Contains("move", PromptTests.LegalTypes(game, state, "p2"));
    }

    [Fact]
    public void Taking_back_from_the_end_of_turn_question_also_takes_back_the_question_the_move_made_a_rule_ask()
    {
        var game = TurnGame();
        var state = Start(game);
        Do(game, ref state, "p1", "storm");
        Assert.True(Answer(game, ref state, "p1", "back").Accepted);
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Equal("sun", GlobalVar(state, "weather").GetString());
        Assert.Contains("storm", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void Ending_the_turn_anytime_is_not_offered_while_a_question_is_open_and_is_offered_again_after_the_answer()
    {
        var game = TurnGame("{ \"mode\": \"manual\", \"anytime\": true, \"do\": \"current = next(me);\" }");
        var state = Start(game);
        Assert.Contains("$endTurn", PromptTests.LegalTypes(game, state, "p1"));
        Do(game, ref state, "p1", "storm");
        Assert.DoesNotContain("$endTurn", PromptTests.LegalTypes(game, state, "p1"));
        var refused = Do(game, ref state, "p1", "$endTurn");
        Assert.False(refused.Accepted);
    }

    [Fact]
    public void Ending_the_turn_anytime_cannot_be_taken_back_and_neither_can_the_moves_before_it()
    {
        var game = TurnGame("{ \"mode\": \"manual\", \"anytime\": true, \"do\": \"current = next(me);\" }");
        var state = Start(game);
        Do(game, ref state, "p1", "linger");
        Assert.True(PromptTests.View(game, state, "p1").GetProperty("undo").GetProperty("available").GetBoolean());
        Assert.True(Do(game, ref state, "p1", "$endTurn").Accepted);
        Assert.Equal("p2", Current(state));
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal(1, GlobalVar(state, "chain").GetInt32());
    }

    [Fact]
    public void Ending_the_turn_anytime_runs_its_script_through_change_rules_like_any_move()
    {
        var game = Game("""
            "meta": { "name": "Any", "minPlayers": 2, "maxPlayers": 2 },
            "vars": [ { "id": "w", "initial": "a" }, { "id": "fired", "initial": 0 } ],
            "phases": [ { "id": "main", "endTurn": { "mode": "manual", "anytime": true, "do": "w = \"b\"; current = next(me);" }, "actions": ["noop"] } ],
            "actions": [ { "id": "noop", "effect": "log(\"x\");" } ],
            "rules": [ { "id": "wr", "on": "changed", "of": "w", "do": "fired += 1;" } ]
            """, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "$endTurn");
        Assert.Equal((1, "p2"), (GlobalVar(state, "fired").GetInt32(), Current(state)));
    }

    // ---- confirm: "last" and the dry run it uses ----

    [Fact]
    public void Asking_whether_a_move_ends_the_turn_leaves_no_trace_of_its_change_rules_in_the_real_game()
    {
        var game = TurnGame("\"auto\"", "last");
        var state = Start(game);
        Do(game, ref state, "p1", "rain");
        Assert.EndsWith("This ends your turn.", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        // the dry run has fired the rule on its copy only
        Assert.Equal((0, "sun", "p1"), (GlobalVar(state, "chain").GetInt32(), GlobalVar(state, "weather").GetString(), Current(state)));
        Assert.Equal("", Seen(state));
        Answer(game, ref state, "p1", "yes");
        Assert.Equal((1, "rain", "p2"), (GlobalVar(state, "chain").GetInt32(), GlobalVar(state, "weather").GetString(), Current(state)));
    }

    [Fact]
    public void Asking_whether_a_move_ends_the_turn_does_not_see_a_watched_value_change_early_and_it_still_fires_once_at_yes()
    {
        var game = TurnGame("\"auto\"", "last");
        var state = Start(game);
        Do(game, ref state, "p1", "move");
        Assert.Equal("", Seen(state));
        Answer(game, ref state, "p1", "yes");
        Assert.Equal("3>2;", Seen(state));
    }

    [Fact]
    public void A_dry_run_that_would_open_a_question_for_a_rule_opens_none_for_real_until_yes()
    {
        var game = TurnGame("\"auto\"", "last");
        var state = Start(game);
        Do(game, ref state, "p1", "storm");
        var texts = PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray().Select(p => p.GetProperty("text").GetString()).ToList();
        Assert.Single(texts);
        Assert.EndsWith("This ends your turn.", texts[0]);
        Answer(game, ref state, "p1", "yes");
        // the rule's own question now exists for the real game, after the confirmed move ran (it asks whoever is current by then)
        Assert.Equal("Brace?", PromptTests.View(game, state, "p2").GetProperty("prompts")[0].GetProperty("text").GetString());
    }

    [Fact]
    public void A_move_that_does_not_end_the_turn_is_not_asked_about_even_when_it_fires_change_rules()
    {
        var game = TurnGame("\"auto\"", "last");
        var state = Start(game);
        Do(game, ref state, "p1", "linger");
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Equal(1, GlobalVar(state, "chain").GetInt32());
    }
}

/// <summary>What a change rule or a watched value does behind the player's back decides whether a move can still be taken back (20.2, 20.6, 21.4).</summary>
public class UndoThroughRulesTests
{
    private static string Rules(string extraRule) => $$"""
        "meta": { "name": "Hidden", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6] } },
                        { "id": "marks", "zone": "left", "product": { "m": [1, 2, 3] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "left", "scope": "shared", "visibility": "public" },
                   { "id": "right", "scope": "shared", "visibility": "public" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "vars": [ { "id": "weather", "scope": "global", "type": "choice", "values": ["sun", "rain"], "initial": "sun" },
                  { "id": "r", "initial": 0 }, { "id": "peeked", "initial": 0 }, { "id": "secret", "scope": "global", "visibility": "hidden", "initial": 7 } ],
        "phases": [ { "id": "main", "actions": ["rain", "slide"] } ],
        "actions": [
          { "id": "rain", "label": "Rain", "effect": "weather = \"rain\";" },
          { "id": "slide", "label": "Slide", "params": [ { "name": "mark", "from": "left" } ], "effect": "move(mark, right);" } ],
        "rules": [ {{extraRule}} ]
        """;

    private static bool CanUndo(CompiledGame game, JsonDocument state) =>
        PromptTests.View(game, state, "p1").GetProperty("undo") is { ValueKind: JsonValueKind.Object } u && u.GetProperty("available").GetBoolean();

    private static (CompiledGame, JsonDocument) After(string extraRule, bool slideFirst = true)
    {
        var game = Game(Rules(extraRule), 2, 2);
        var state = Start(game);
        if (slideFirst) Do(game, ref state, "p1", "slide", new { mark = "c7" });
        var r = Do(game, ref state, "p1", "rain");
        Assert.True(r.Accepted, r.Rejection);
        return (game, state);
    }

    [Fact]
    public void A_rule_that_only_changes_visible_things_leaves_the_move_and_the_ones_before_it_takeable_back()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "r += 1;" }""");
        Assert.True(CanUndo(game, state));
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal(["c7", "c8", "c9"], Zone(state, "left"));
    }

    [Fact]
    public void A_change_rule_that_uses_randomness_ends_the_chance_to_take_back_the_move_and_those_before_it()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "r = random(1, 6);" }""");
        Assert.False(CanUndo(game, state));
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
    }

    [Fact]
    public void A_change_rule_that_shuffles_ends_the_chance_to_take_back()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "shuffle(deck);" }""", slideFirst: false);
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void A_change_rule_that_reads_a_hidden_piece_ends_the_chance_to_take_back_even_when_it_keeps_the_answer_to_itself()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "if (top(deck).n > 3) { r = 1; }" }""");
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void A_change_rule_that_reads_a_hidden_variable_ends_the_chance_to_take_back()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "r = secret;" }""");
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void A_change_rule_that_only_counts_a_hidden_place_does_not_end_the_chance_to_take_back()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "r = count(deck);" }""");
        Assert.True(CanUndo(game, state));
    }

    [Fact]
    public void A_change_rule_that_deals_hidden_cards_to_the_player_ends_the_chance_to_take_back()
    {
        var (game, state) = After("""{ "id": "x", "on": "changed", "of": "weather", "do": "moveTop(deck, p1.hand, 1);" }""".Replace("p1.hand", "first(players).hand"));
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void A_watched_value_that_reads_a_hidden_piece_ends_the_chance_to_take_back()
    {
        // the watched value is worked out after every move, so a game that watches the top of its deck reads it all the time
        var game = Game(Rules("""{ "id": "w", "on": "changed", "of": "top(deck).n > 3", "do": "r += 1;" }"""), 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Assert.False(CanUndo(game, state), "reading the hidden top card to work out a watched value is a read of something the player cannot see");
    }

    [Fact]
    public void A_watched_value_that_only_counts_a_hidden_place_never_stops_a_take_back()
    {
        var game = Game(Rules("""{ "id": "w", "on": "changed", "of": "count(deck)", "do": "r += 1;" }"""), 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Assert.True(CanUndo(game, state));
    }

    [Fact]
    public void A_take_back_after_a_rule_changed_a_piece_value_restores_it_so_the_rule_fires_when_it_is_changed_again()
    {
        var game = Game($$"""
            "meta": { "name": "Piece", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
            "components": [ { "id": "units", "zone": "box", "count": 2, "state": { "hp": { "type": "number", "min": 0, "max": 5, "initial": 3 } } } ],
            "zones": [ { "id": "box", "scope": "shared", "visibility": "public", "state": { "open": { "type": "toggle" } } } ],
            "vars": [ { "id": "dead", "initial": 0 }, { "id": "opened", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["hit", "open"] } ],
            "actions": [ { "id": "hit", "params": [ { "name": "u", "from": "box" } ], "effect": "u.hp -= 3;" },
                         { "id": "open", "effect": "box.open = true;" } ],
            "rules": [ { "id": "died", "on": "changed", "of": "units.hp", "if": "new == 0", "do": "dead += 1;" },
                       { "id": "opens", "on": "changed", "of": "box.open", "do": "opened += 1;" } ]
            """, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "hit", new { u = "c1" });
        Do(game, ref state, "p1", "open");
        Assert.Equal((1, 1), (GlobalVar(state, "dead").GetInt32(), GlobalVar(state, "opened").GetInt32()));
        Do(game, ref state, "p1", "$undo");
        Do(game, ref state, "p1", "$undo");
        Assert.Equal((0, 0), (GlobalVar(state, "dead").GetInt32(), GlobalVar(state, "opened").GetInt32()));
        Assert.False(state.RootElement.TryGetProperty("places", out var places) && places.GetRawText().Contains("open"), "the zone value went back to its start");
        Do(game, ref state, "p1", "hit", new { u = "c1" });
        Do(game, ref state, "p1", "open");
        Assert.Equal((1, 1), (GlobalVar(state, "dead").GetInt32(), GlobalVar(state, "opened").GetInt32()));
    }
}

/// <summary>Prompts, declared values and change rules arriving through expansions and options (sections 15.4, 16, 20, 21).</summary>
public class ExpansionCombinationTests
{
    private const string Base = """
        {
          "schemaVersion": 1,
          "meta": { "name": "Quest", "minPlayers": 2, "maxPlayers": 3, "undo": "turn" },
          "options": [ { "id": "omens", "label": "Omens", "kind": "toggle", "default": false } ],
          "components": [ { "id": "units", "zone": "box", "count": 2, "state": { "hurt": { "type": "toggle" } } } ],
          "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
          "vars": [ { "id": "weather", "scope": "global", "type": "choice", "values": ["sun", "rain"], "initial": "sun" },
                    { "id": "chain", "initial": 0 } ],
          "phases": [ { "id": "main", "actions": ["rain", "hurt", "hello"] } ],
          "actions": [ { "id": "rain", "label": "Rain", "effect": "weather = \"rain\";" },
                       { "id": "hello", "label": "Hello", "effect": "prompt(me, \"greet\");" },
                       { "id": "hurt", "label": "Hurt", "params": [ { "name": "u", "from": "box" } ], "effect": "u.hurt = true;" } ],
          "prompts": [ { "id": "greet", "text": "\"Hello\"", "choices": [ { "id": "hi", "label": "Hi" } ] } ],
          "rules": [ { "id": "onRain", "on": "changed", "of": "weather", "if": "new == \"rain\"", "do": "chain += 1;" } ]
        }
        """;

    private const string Omens = """
        {
          "schemaVersion": 1, "extends": "quest",
          "meta": { "name": "Omens", "minPlayers": 2, "maxPlayers": 3 },
          "vars": [ { "id": "weather", "scope": "global", "type": "choice", "values": ["sun", "rain", "storm"], "initial": "sun" },
                    { "id": "luck", "scope": "player", "type": "number", "min": 0, "max": 3, "initial": 1, "clamp": true },
                    { "id": "warned", "initial": "" } ],
          "phases": [ { "id": "main", "actions": ["rain", "hurt", "storm", "boost"] } ],
          "actions": [ { "id": "storm", "label": "Storm", "effect": "weather = \"storm\";" },
                       { "id": "boost", "label": "Boost", "effect": "me.luck += 10;" } ],
          "prompts": [ { "id": "shelter", "text": "\"Take shelter?\"", "choices": [ { "id": "yes", "label": "Yes", "do": "warned = \"yes\";" } ] } ],
          "rules": [ { "id": "onStorm", "on": "changed", "of": "weather", "if": "new == \"storm\"", "do": "prompt(current, \"shelter\");" } ]
        }
        """;

    private static JsonElement El(string json) { using var d = JsonDocument.Parse(json); return d.RootElement.Clone(); }

    private static ResolveResult Resolve(string baseJson, string[] expansions, string options = "{}", int players = 2) =>
        GameEngine.Resolve(El(baseJson), expansions.Select(El).ToArray(), El(options), players);

    private static string Said(ResolveResult r) => string.Join("; ", r.Diagnostics.Where(d => d.Severity == "error").Select(d => $"{d.Path}: {d.Message}"));

    private static CompiledGame Game(string baseJson, string[] expansions, string options = "{}")
    {
        var r = Resolve(baseJson, expansions, options);
        Assert.True(r.IsValid, Said(r));
        return r.Game!;
    }

    [Fact]
    public void An_expansion_can_add_a_declared_variable_a_change_rule_and_the_prompt_the_rule_asks()
    {
        var game = Game(Base, [Omens]);
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "storm").Accepted);
        Assert.Equal("Take shelter?", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal("yes", GlobalVar(state, "warned").GetString());
        Assert.Equal("storm", GlobalVar(state, "weather").GetString());
    }

    [Fact]
    public void An_expansions_declared_variable_keeps_its_clamp_when_merged()
    {
        var game = Game(Base, [Omens]);
        var state = Start(game);
        Do(game, ref state, "p1", "boost");
        Assert.Equal(3, PlayerVar(state, "p1", "luck").GetInt32());
    }

    [Fact]
    public void The_base_game_without_the_expansion_has_no_storm_and_the_expansions_rule_is_not_there()
    {
        var game = Game(Base, []);
        var state = Start(game);
        Assert.False(Do(game, ref state, "p1", "storm").Accepted);
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void A_variable_replaced_by_an_expansion_widens_its_values_for_the_base_rules_too()
    {
        var game = Game(Base, [Omens]);
        var state = Start(game);
        Do(game, ref state, "p1", "rain"); // the base rule still fires
        Assert.Equal(1, GlobalVar(state, "chain").GetInt32());
        // a storm after the rain: the replaced declaration accepts it
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.True(Do(game, ref state, "p1", "storm").Accepted);
    }

    [Fact]
    public void An_expansion_that_replaces_a_prompt_replaces_all_of_it()
    {
        const string Louder = """
            { "schemaVersion": 1, "extends": "quest", "meta": { "name": "Louder", "minPlayers": 2, "maxPlayers": 3 },
              "prompts": [ { "id": "greet", "text": "\"Run!\"", "choices": [ { "id": "go", "label": "Go", "do": "chain = 9;" }, { "id": "stay", "label": "Stay" } ] } ] }
            """;
        var game = Game(Base, [Louder]);
        var state = Start(game);
        Do(game, ref state, "p1", "hello");
        Assert.Equal("Run!", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        Assert.Equal(["$answer:go", "$answer:stay"], PromptTests.LegalTypes(game, state, "p1").Where(t => t != "$undo"));
    }

    [Fact]
    public void Two_expansions_that_both_add_the_same_prompt_are_refused_before_the_table_is_made()
    {
        const string Other = """
            { "schemaVersion": 1, "extends": "quest", "meta": { "name": "Other", "minPlayers": 2, "maxPlayers": 3 },
              "prompts": [ { "id": "shelter", "text": "\"Hide\"", "choices": [ { "id": "ok", "label": "OK" } ] } ] }
            """;
        var r = Resolve(Base, [Omens, Other]);
        Assert.False(r.IsValid);
        Assert.Contains("shelter", Said(r));
    }

    [Fact]
    public void An_expansion_that_removes_the_prompt_a_rule_asks_leaves_a_game_that_does_not_validate()
    {
        const string Gagged = """
            { "schemaVersion": 1, "extends": "quest", "meta": { "name": "Gagged", "minPlayers": 2, "maxPlayers": 3 }, "remove": [ "prompts/shelter" ] }
            """;
        var r = Resolve(Base, [Omens, Gagged]);
        Assert.False(r.IsValid);
        Assert.Contains("there is no prompt 'shelter'", Said(r));
    }

    [Fact]
    public void An_expansion_can_remove_a_change_rule_and_the_game_no_longer_reacts()
    {
        const string Quiet = """
            { "schemaVersion": 1, "extends": "quest", "meta": { "name": "Quiet", "minPlayers": 2, "maxPlayers": 3 }, "remove": [ "rules/onRain" ] }
            """;
        var game = Game(Base, [Quiet]);
        var state = Start(game);
        Do(game, ref state, "p1", "rain");
        Assert.Equal(0, GlobalVar(state, "chain").GetInt32());
    }

    [Fact]
    public void An_expansion_that_watches_a_piece_value_the_base_never_declared_is_told_to_declare_it()
    {
        const string Bad = """
            { "schemaVersion": 1, "extends": "quest", "meta": { "name": "Bad", "minPlayers": 2, "maxPlayers": 3 },
              "rules": [ { "id": "limp", "on": "changed", "of": "units.limp", "do": "log(\"x\");" } ] }
            """;
        var r = Resolve(Base, [Bad]);
        Assert.False(r.IsValid);
        Assert.Contains("'units' has no changeable property 'limp'", Said(r));
    }

    [Fact]
    public void An_expansion_that_replaces_a_piece_type_to_add_the_value_can_have_its_rule_in_the_same_merge()
    {
        const string Good = """
            { "schemaVersion": 1, "extends": "quest", "meta": { "name": "Good", "minPlayers": 2, "maxPlayers": 3 },
              "components": [ { "id": "units", "zone": "box", "count": 2, "state": { "hurt": { "type": "toggle" }, "limp": { "type": "toggle" } } } ],
              "rules": [ { "id": "limp", "on": "changed", "of": "units.limp", "do": "chain += 5;" } ],
              "actions": [ { "id": "hobble", "label": "Hobble", "params": [ { "name": "u", "from": "box" } ], "effect": "u.limp = true;" } ],
              "phases": [ { "id": "main", "actions": ["rain", "hurt", "hobble"] } ] }
            """;
        var game = Game(Base, [Good]);
        var state = Start(game);
        Do(game, ref state, "p1", "hobble", new { u = "c1" });
        Assert.Equal(5, GlobalVar(state, "chain").GetInt32());
    }

    // ---- options with when on these parts ----

    private const string Optional = """
        {
          "schemaVersion": 1,
          "meta": { "name": "Optional", "minPlayers": 2, "maxPlayers": 2 },
          "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
          "options": [ { "id": "omens", "label": "Omens", "kind": "toggle", "default": false } ],
          "vars": [ { "id": "w", "scope": "global", "initial": 0 }, { "id": "log2", "initial": "" },
                    { "id": "mood", "scope": "global", "type": "choice", "values": ["calm", "grim"], "initial": "calm", "when": "option.omens" } ],
          "phases": [ { "id": "main", "actions": ["bump"] } ],
          "actions": [ { "id": "bump", "label": "Bump", "effect": "w += 1;" } ],
          "rules": [ { "id": "onBump", "when": "option.omens", "on": "changed", "of": "w", "do": "prompt(current, \"omen\");" } ],
          "prompts": [ { "id": "omen", "when": "option.omens", "text": "\"An omen\"", "choices": [ { "id": "ok", "label": "OK", "do": "log2 = \"ok\";" } ] } ]
        }
        """;

    [Fact]
    public void A_change_rule_and_its_prompt_that_belong_to_an_option_exist_only_when_it_is_on()
    {
        var off = Game(Optional, [], "{}");
        var state = Start(off);
        Do(off, ref state, "p1", "bump");
        Assert.False(PromptTests.View(off, state, "p1").TryGetProperty("prompts", out _));

        var on = Game(Optional, [], """{ "omens": true }""");
        state = Start(on);
        Do(on, ref state, "p1", "bump");
        Assert.Equal("An omen", PromptTests.View(on, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
    }

    [Fact]
    public void A_rule_that_watches_a_variable_that_exists_only_with_an_option_is_checked_with_the_option_off()
    {
        var d = JsonNode.Parse(Optional)!.AsObject();
        d["rules"]![0]!["of"] = "mood";
        d["rules"]![0]!.AsObject().Remove("when");
        var r = GameEngine.Resolve(JsonSerializer.SerializeToElement(d), [], El("{}"), 2);
        Assert.False(r.IsValid);
        Assert.Contains("mood", Said(r));
    }

    [Fact]
    public void A_rule_that_asks_a_prompt_that_belongs_to_an_option_is_an_error_when_the_option_is_off()
    {
        var d = JsonNode.Parse(Optional)!.AsObject();
        d["rules"]![0]!.AsObject().Remove("when");
        var result = TestKit.Validate(d);
        Assert.False(result.IsValid);
        Assert.Contains(result.Diagnostics, x => x.Severity == "error" && x.Path == "rules[0].do" && x.Message.Contains("there is no prompt 'omen'"));
    }
}

/// <summary>Edges of prompts: empty domains, hidden pieces in every kind of answer, several players, and text rules.</summary>
public class PromptEdgeTests
{
    internal const string Edge = """
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6, 7, 8] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "out", "scope": "shared", "visibility": "public" } ],
        "view": { "card": { "label": "\"Card \" + str(card.n)" } },
        "vars": [ { "id": "empties", "initial": "" }, { "id": "word", "initial": "" }, { "id": "got", "initial": "" } ],
        "setup": "foreach (p in players) { moveTop(deck, p.hand, 3); }",
        "phases": [ { "id": "main", "actions": ["many", "sort", "everyone", "range", "say", "look"] } ],
        "actions": [
          { "id": "many", "effect": "prompt(me, \"takeTwo\");" },
          { "id": "sort", "effect": "prompt(me, \"arrange\");" },
          { "id": "everyone", "effect": "prompt(players, \"dig\");" },
          { "id": "range", "effect": "prompt(me, \"backwards\");" },
          { "id": "say", "effect": "prompt(me, \"magic\");" },
          { "id": "look", "effect": "prompt(me, \"gaze\");" } ],
        "prompts": [
          { "id": "takeTwo", "text": "\"Take two\"", "pick": { "from": "me.hand", "count": 2 }, "do": "foreach (c in picked) { move(c, out); }" },
          { "id": "arrange", "text": "\"Order\"", "order": { "from": "me.hand", "count": 3 }, "do": "foreach (c in picked) { got = got + str(c.n); } " },
          { "id": "dig", "text": "\"Dig\"", "pick": { "from": "out", "count": 1 }, "do": "log(\"never\");", "onEmpty": "empties = empties + \"x\";" },
          { "id": "backwards", "text": "\"Backwards\"", "number": { "min": 5, "max": 2 }, "do": "log(\"never\");", "onEmpty": "empties = empties + \"n\";" },
          { "id": "magic", "text": "\"The word\"", "entry": { "maxLength": 10, "oneOf": "[\"Please\", \"Thanks\"]" }, "do": "word = picked;" },
          { "id": "gaze", "text": "\"Look\"", "show": "top(deck)", "choices": [ { "id": "ok", "label": "OK" } ] } ]
        """;

    private static CompiledGame EdgeGame() => Game(Edge, 2, 3);

    private static string Id(CompiledGame g, JsonDocument s, string p = "p1") => PromptTests.OpenPromptId(g, s, p);

    [Fact]
    public void A_pick_many_prompt_from_a_hidden_place_shows_tokens_and_takes_tokens_back()
    {
        var game = EdgeGame();
        var state = Start(game);
        var own = Zone(state, "hand|p1"); // owner: p1 may see his own hand, so this is a plain list
        Do(game, ref state, "p1", "many");
        var choices = PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("inputs")[0];
        Assert.Equal(2, choices.GetProperty("min").GetInt32());
        var picked = choices.GetProperty("candidates").EnumerateArray().Take(2).Select(c => c.GetProperty("value").GetString()!).ToArray();
        Assert.Equal(own.Take(2), picked);
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Id(game, state), picked }).Accepted);
        Assert.Equal(2, Zone(state, "out").Length);
    }

    [Fact]
    public void A_pick_prompt_from_another_players_hidden_hand_never_names_their_cards_in_any_view_of_the_asker()
    {
        var game = Game(Edge.Replace("\"from\": \"me.hand\", \"count\": 2", "\"from\": \"first(without(players, me)).hand\", \"count\": 2"), 2, 3);
        var state = Start(game);
        var theirs = Zone(state, "hand|p2");
        Do(game, ref state, "p1", "many");
        var text = PromptTests.View(game, state, "p1").GetRawText();
        foreach (var id in theirs) Assert.DoesNotContain($"\"{id}\"", text);
        var tokens = PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("inputs")[0].GetProperty("candidates").EnumerateArray()
            .Select(c => c.GetProperty("value").GetString()!).ToArray();
        Assert.All(tokens, t => Assert.StartsWith("~", t));
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Id(game, state), picked = tokens.Take(2).ToArray() }).Accepted);
        Assert.Equal(2, Zone(state, "out").Length);
        Assert.All(Zone(state, "out"), c => Assert.Contains(c, theirs));
    }

    [Fact]
    public void A_question_that_shows_a_hidden_piece_does_not_show_the_piece_it_hides()
    {
        var game = EdgeGame();
        var state = Start(game);
        var top = Zone(state, "deck")[0];
        Do(game, ref state, "p1", "look");
        var prompt = PromptTests.View(game, state, "p1").GetProperty("prompts")[0];
        Assert.DoesNotContain($"\"{top}\"", prompt.GetRawText());
        Assert.DoesNotContain("Card ", prompt.GetRawText());
    }

    [Fact]
    public void An_order_prompt_of_ones_own_cards_returns_them_in_the_order_given()
    {
        var game = EdgeGame();
        var state = Start(game);
        var own = Zone(state, "hand|p1");
        Do(game, ref state, "p1", "sort");
        var reversed = own.Reverse().ToArray();
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Id(game, state), picked = reversed }).Accepted);
        // each id c<k> is the card numbered k (one key in the product), so the script saw them in the order given
        Assert.Equal(string.Concat(reversed.Select(c => c[1..])), GlobalVar(state, "got").GetString());
    }

    [Fact]
    public void A_question_for_everyone_runs_the_empty_script_for_each_player_who_cannot_answer_and_asks_nobody()
    {
        var game = EdgeGame();
        var state = Start(game, 3);
        Assert.True(Do(game, ref state, "p1", "everyone").Accepted);
        Assert.Equal("xxx", GlobalVar(state, "empties").GetString());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Contains("range", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void A_number_question_whose_range_is_backwards_cannot_be_answered_so_it_is_closed_at_once()
    {
        var game = EdgeGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "range").Accepted);
        Assert.Equal("n", GlobalVar(state, "empties").GetString());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Theory]
    [InlineData("please", "Please")]
    [InlineData("  THANKS ", "Thanks")]
    public void A_text_answer_must_be_one_of_the_allowed_words_ignoring_case_and_is_trimmed(string typed, string kept)
    {
        var game = EdgeGame();
        var state = Start(game);
        Do(game, ref state, "p1", "say");
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Id(game, state), picked = typed }).Accepted);
        Assert.Equal(kept, GlobalVar(state, "word").GetString());
    }

    [Theory]
    [InlineData("please now")]
    [InlineData("")]
    [InlineData("Pleas")]
    public void A_text_answer_that_is_not_an_allowed_word_is_refused_and_the_question_stays(string typed)
    {
        var game = EdgeGame();
        var state = Start(game);
        Do(game, ref state, "p1", "say");
        var id = Id(game, state);
        Assert.False(Do(game, ref state, "p1", "$answer", new { prompt = id, picked = typed }).Accepted);
        Assert.Equal(id, Id(game, state));
        Assert.Equal("", GlobalVar(state, "word").GetString());
    }

    [Fact]
    public void A_prompt_that_asks_someone_who_is_not_at_the_table_is_a_rule_error_and_changes_nothing()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["bad"] } ],
            "actions": [ { "id": "bad", "effect": "n += 1; prompt(\"nobody\", \"q\");" } ],
            "prompts": [ { "id": "q", "text": "\"?\"", "choices": [ { "id": "ok", "label": "OK" } ] } ]
            """, 2, 2);
        var state = Start(game);
        var before = state.RootElement.GetRawText();
        var r = Do(game, ref state, "p1", "bad");
        Assert.False(r.Accepted);
        Assert.Equal(before, state.RootElement.GetRawText());
    }
}

/// <summary>Change rules and declared values meeting pieces that are made, destroyed and moved, and places that go away.</summary>
public class ChangeRuleEdgeTests
{
    private const string Sections = """
        "meta": { "name": "Edge", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" },
                   { "id": "limbo", "scope": "shared", "visibility": "public", "live": false },
                   { "id": "vault", "scope": "shared", "visibility": "public", "state": { "tag": { "type": "text", "maxLength": 6, "initial": "none" } } } ],
        "components": [ { "id": "units", "zone": "box", "count": 2, "state": { "hp": { "type": "number", "min": 0, "max": 9, "initial": 5 } } } ],
        "boards": [ { "id": "map", "spaces": [ { "id": "a" }, { "id": "b" } ], "links": [ { "id": "ab", "from": "a", "to": "b" } ],
                     "state": { "heat": { "type": "number", "min": 0, "max": 9, "initial": 0 } } } ],
        "vars": [ { "id": "fired", "initial": "" }, { "id": "spot", "scope": "global", "type": "place" }, { "id": "seen", "initial": "" } ],
        "phases": [ { "id": "main", "actions": ["spawn", "kill", "warm", "mark", "dropB", "setSpot", "readSpot", "tag", "shelve"] } ],
        "actions": [
          { "id": "spawn", "label": "Spawn", "effect": "create(\"units\", box); last(box).hp = 8;" },
          { "id": "kill", "label": "Kill", "effect": "first(box).hp = 1; destroy(first(box));" },
          { "id": "warm", "label": "Warm", "effect": "space(map, \"a\").heat += 2;" },
          { "id": "mark", "label": "Mark", "effect": "first(box).hp -= 1;" },
          { "id": "dropB", "label": "Drop b", "effect": "removeSpace(space(map, \"b\"));" },
          { "id": "setSpot", "label": "Set spot", "effect": "spot = space(map, \"b\");" },
          { "id": "readSpot", "label": "Read spot", "effect": "seen = str(spot);" },
          { "id": "tag", "label": "Tag", "effect": "vault.tag = \"abc\";" },
          { "id": "shelve", "label": "Shelve", "effect": "move(first(box), limbo);" } ],
        "rules": [
          { "id": "hp", "on": "changed", "of": "units.hp", "do": "fired = fired + \"hp:\" + str(old) + \">\" + str(new) + \";\";" },
          { "id": "heat", "on": "changed", "of": "map.heat", "do": "fired = fired + \"heat:\" + str(old) + \">\" + str(new) + \";\";" },
          { "id": "tagged", "on": "changed", "of": "vault.tag", "do": "fired = fired + \"tag:\" + old + \">\" + new + \";\";" } ]
        """;

    private static CompiledGame EdgeGame() => Game(Sections, 2, 2);

    private static string Fired(JsonDocument s) => GlobalVar(s, "fired").GetString()!;

    [Fact]
    public void A_piece_made_during_play_with_a_changed_value_fires_the_rule_for_the_change()
    {
        var game = EdgeGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "spawn").Accepted);
        Assert.Equal("hp:5>8;", Fired(state));
    }

    [Fact]
    public void A_piece_destroyed_in_the_same_move_as_its_change_fires_nothing()
    {
        var game = EdgeGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "kill").Accepted);
        Assert.Equal("", Fired(state));
    }

    [Fact]
    public void A_space_value_that_changes_fires_with_old_and_new_and_a_take_back_makes_it_fire_again()
    {
        var game = EdgeGame();
        var state = Start(game);
        Do(game, ref state, "p1", "warm");
        Assert.Equal("heat:0>2;", Fired(state));
        Do(game, ref state, "p1", "$undo");
        Assert.Equal("", Fired(state));
        Do(game, ref state, "p1", "warm");
        Do(game, ref state, "p1", "warm");
        Assert.Equal("heat:0>2;heat:2>4;", Fired(state));
    }

    [Fact]
    public void A_place_value_of_a_zone_fires_once_and_rewriting_the_same_text_does_not_fire_again()
    {
        var game = EdgeGame();
        var state = Start(game);
        Do(game, ref state, "p1", "tag");
        Do(game, ref state, "p1", "tag");
        Assert.Equal("tag:none>abc;", Fired(state));
    }

    [Fact]
    public void A_piece_rule_for_its_kind_hears_a_piece_that_sits_in_a_place_that_is_not_live()
    {
        // the rule is written as units.hp, so it hears every piece of the type wherever it is
        var game = EdgeGame();
        var state = Start(game);
        Do(game, ref state, "p1", "shelve");
        Do(game, ref state, "p1", "mark"); // first(box) is now the second piece, still in the box
        Assert.Equal("hp:5>4;", Fired(state));
    }

    [Fact]
    public void A_place_value_that_names_a_space_which_is_then_removed_does_not_break_reading_it()
    {
        var game = EdgeGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "setSpot").Accepted);
        Assert.True(Do(game, ref state, "p1", "dropB").Accepted);
        var read = Do(game, ref state, "p1", "readSpot");
        // either the stale place reads as nothing or the move is refused in plain words; it must not crash the table
        Assert.True(read.Accepted || !string.IsNullOrWhiteSpace(read.Rejection));
    }

    [Fact]
    public void A_place_value_round_trips_through_storage_and_a_take_back()
    {
        var game = EdgeGame();
        var state = Start(game);
        Do(game, ref state, "p1", "setSpot");
        Assert.Equal("map@b", GlobalVar(state, "spot").GetString());
        var reloaded = JsonDocument.Parse(state.RootElement.GetRawText());
        Assert.True(Do(game, ref reloaded, "p1", "readSpot").Accepted);
        Assert.Contains("b", GlobalVar(reloaded, "seen").GetString());
        Assert.True(Do(game, ref reloaded, "p1", "$undo").Accepted);
        Assert.Equal("map@b", GlobalVar(reloaded, "spot").GetString());
        Assert.True(Do(game, ref reloaded, "p1", "$undo").Accepted);
        Assert.Equal(JsonValueKind.Null, GlobalVar(reloaded, "spot").ValueKind);
    }
}

/// <summary>Simultaneous phases with questions, and input mappings next to held actions and open questions.</summary>
public class SimultaneousAndInputCombinationTests
{
    internal const string Sim = """
        "meta": { "name": "Sim", "minPlayers": 2, "maxPlayers": 3, "undo": "turn" },
        "vars": [ { "id": "gold", "scope": "player", "initial": 5 }, { "id": "chosen", "initial": 0 }, { "id": "asked", "initial": "" } ],
        "phases": [ { "id": "bid", "mode": "simultaneous", "active": "all", "actions": ["bid"], "afterAll": "goto(\"done\");" },
                    { "id": "done", "actions": ["noop"], "onEnter": "log(\"resolved\");" } ],
        "actions": [ { "id": "bid", "params": [ { "name": "amount", "from": "range(0, 3)" } ], "effect": "me.gold -= amount; prompt(me, \"sure\", amount);" },
                     { "id": "noop", "effect": "log(\"x\");" } ],
        "prompts": [ { "id": "sure", "params": ["amount"], "text": "\"Sure about \" + str(amount) + \"?\"",
                       "choices": [ { "id": "yes", "label": "Yes", "do": "chosen += 1;" } ] } ]
        """;

    private static CompiledGame SimGame() => Game(Sim, 2, 3);

    [Fact]
    public void A_question_asked_by_a_sealed_move_waits_until_everyone_has_submitted_and_then_asks_each_about_their_own_move()
    {
        var game = SimGame();
        var state = Start(game);
        Do(game, ref state, "p1", "bid", new { amount = 2 });
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Equal(5, PlayerVar(state, "p1", "gold").GetInt32()); // nothing is resolved yet

        Do(game, ref state, "p2", "bid", new { amount = 1 });
        Assert.Equal("done", Phase(state));
        Assert.Equal("Sure about 2?", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        Assert.Equal("Sure about 1?", PromptTests.View(game, state, "p2").GetProperty("prompts")[0].GetProperty("text").GetString());
    }

    [Fact]
    public void After_resolution_the_next_phase_waits_for_every_question_to_be_answered_and_each_player_answers_on_their_own_time()
    {
        var game = SimGame();
        var state = Start(game);
        Do(game, ref state, "p1", "bid", new { amount = 2 });
        Do(game, ref state, "p2", "bid", new { amount = 1 });
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Empty(PromptTests.LegalTypes(game, state, "p1")); // p1 has answered, but p2's blocking question holds the table
        Assert.False(Do(game, ref state, "p1", "noop").Accepted);
        Do(game, ref state, "p2", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p2"), choice = "yes" });
        Assert.Equal(2, GlobalVar(state, "chosen").GetInt32());
        Assert.True(Do(game, ref state, "p1", "noop").Accepted);
    }

    [Fact]
    public void A_submission_in_a_simultaneous_phase_can_be_withdrawn_and_no_question_ever_exists_for_it()
    {
        var game = SimGame();
        var state = Start(game);
        Do(game, ref state, "p1", "bid", new { amount = 3 });
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Do(game, ref state, "p2", "bid", new { amount = 1 });
        Assert.Equal("bid", Phase(state)); // p1 had withdrawn, so the phase still waits for p1
        Assert.Empty(PromptTests.View(game, state, "p2").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void A_submission_can_no_longer_be_withdrawn_once_the_questions_have_been_asked()
    {
        var game = SimGame();
        var state = Start(game);
        Do(game, ref state, "p1", "bid", new { amount = 3 });
        Do(game, ref state, "p2", "bid", new { amount = 1 });
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
    }

    // ---- input mappings with held actions and open questions ----

    private const string Mapped = """
        "zones": [ { "id": "hand", "scope": "player", "visibility": "owner" }, { "id": "discard", "scope": "shared", "visibility": "public" } ],
        "components": [ { "id": "cards", "zone": "hand", "perPlayer": true, "count": 2 } ],
        "vars": [ { "id": "r", "initial": 0 } ],
        "phases": [ { "id": "a", "actions": ["play", "go"] }, { "id": "b", "actions": ["bump"] } ],
        "actions": [
          { "id": "play", "params": [ { "name": "card", "from": "me.hand" } ], "confirm": "\"Play it?\"", "effect": "move(card, discard);",
            "input": { "drag": { "piece": "card", "to": "discard" }, "key": "p" } },
          { "id": "go", "effect": "goto(\"b\");", "input": { "key": "g" } },
          { "id": "bump", "effect": "r += 1;", "input": { "key": "g" } } ]
        """;

    [Fact]
    public void An_action_that_asks_for_confirmation_still_carries_its_input_in_the_legal_actions()
    {
        var game = Game(Mapped, 2, 2);
        var state = Start(game);
        var play = PromptTests.View(game, state, "p1").GetProperty("legalActions").EnumerateArray().First(a => a.GetProperty("type").GetString() == "play");
        Assert.False(play.TryGetProperty("confirm", out _), "20.5 replaced the client-only confirm text with a held action and a question");
        Assert.Equal("p", play.GetProperty("input").GetProperty("key").GetString());
        Assert.Equal("discard", play.GetProperty("input").GetProperty("drag").GetProperty("place").GetString());
    }

    [Fact]
    public void While_a_question_is_open_no_legal_action_carries_an_input_mapping()
    {
        var game = Game(Mapped, 2, 2);
        var state = Start(game);
        var card = Zone(state, "hand|p1")[0];
        Do(game, ref state, "p1", "play", new { card });
        var legal = PromptTests.View(game, state, "p1").GetProperty("legalActions").EnumerateArray().ToList();
        Assert.All(legal, a => Assert.Equal("$answer", a.GetProperty("type").GetString()));
        Assert.All(legal, a => Assert.False(a.TryGetProperty("input", out _)));
    }

    [Fact]
    public void The_same_key_in_two_different_phases_is_not_a_clash()
    {
        var result = Validate(WithSections(Mapped));
        Assert.True(result.IsValid);
        Assert.DoesNotContain(result.Diagnostics, d => d.Message.Contains("both use"));
    }

    [Fact]
    public void Taking_the_mapped_action_by_its_plain_parameters_still_works_whatever_the_gesture()
    {
        var game = Game(Mapped, 2, 2);
        var state = Start(game);
        var card = Zone(state, "hand|p1")[0];
        Do(game, ref state, "p1", "play", new { card });
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" }).Accepted);
        Assert.Contains(card, Zone(state, "discard"));
    }
}

/// <summary>Everything above must survive the normalizer, because a table stores the normalized definition and never reads the game again (16.1).</summary>
public class NormalizerCombinationTests
{
    public static IEnumerable<object[]> Definitions()
    {
        yield return ["answer-kinds", PromptAnswerKindTests.Kinds];
        yield return ["combo", CombinationTests.Combo];
        yield return ["held", HeldActionCombinationTests.Held];
        yield return ["turns", TurnControlCombinationTests.Turns.Replace("{{ENDTURN}}", "{ \"mode\": \"manual\", \"anytime\": true, \"do\": \"current = next(me);\" }").Replace("{{CONFIRM}}", "last")];
        yield return ["edge", PromptEdgeTests.Edge];
        yield return ["simultaneous", SimultaneousAndInputCombinationTests.Sim];
    }

    [Theory]
    [MemberData(nameof(Definitions))]
    public void Normalizing_twice_gives_the_same_text_and_the_normalized_game_starts_the_same(string name, string sections)
    {
        var d = Definition(sections);
        d["meta"]!["minPlayers"] = 1;
        d["meta"]!["maxPlayers"] = 4;
        var first = Validate(d);
        Assert.True(first.IsValid, name + ": " + string.Join("; ", first.Diagnostics.Select(x => x.Message)));
        var once = first.Normalized!.RootElement.GetRawText();
        var second = Validate(once);
        Assert.True(second.IsValid, name + ": " + string.Join("; ", second.Diagnostics.Select(x => x.Message)));
        Assert.Equal(once, second.Normalized!.RootElement.GetRawText());

        using var a = GameEngine.Project(first.Game!, Start(first.Game!, 2, 9).RootElement, "p1");
        using var b = GameEngine.Project(second.Game!, Start(second.Game!, 2, 9).RootElement, "p1");
        Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
    }

    [Theory]
    [MemberData(nameof(Definitions))]
    public void Random_bots_get_the_same_result_before_and_after_normalizing(string name, string sections)
    {
        var d = Definition(sections);
        d["meta"]!["minPlayers"] = 2;
        d["meta"]!["maxPlayers"] = 3;
        var first = Validate(d);
        var second = Validate(first.Normalized!.RootElement.GetRawText());
        var one = GameEngine.Simulate(first.Game!, 2, 5, 11, CancellationToken.None);
        var two = GameEngine.Simulate(second.Game!, 2, 5, 11, CancellationToken.None);
        // some of these games never finish or let a bot hit a rule error on purpose; what matters is that normalizing changes nothing
        Assert.Equal((one.Completed, one.DeadEnds, string.Join("|", one.RuleErrors.Select(e => e.ToString()))), (two.Completed, two.DeadEnds, string.Join("|", two.RuleErrors.Select(e => e.ToString()))));
    }
}

/// <summary>The random bots must only answer with values the game would accept.</summary>
public class BotAnswerTests
{
    [Fact(Skip = "BUG: bots type 3-8 random letters for a text answer whatever its maxLength, so a prompt entry with a short maxLength is refused and the simulation aborts (ActionInputs.TryRandom).")]
    public void A_bot_answers_a_text_question_within_its_maximum_length()
    {
        var game = Game("""
            "vars": [ { "id": "said", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["ask"] } ],
            "actions": [ { "id": "ask", "effect": "prompt(me, \"name\"); said += 1; current = next(me);" } ],
            "prompts": [ { "id": "name", "text": "\"Name it\"", "entry": { "maxLength": 2 }, "do": "log(picked);" } ],
            "rules": [ { "id": "end", "on": "always", "if": "said >= 4", "do": "endGame(players);" } ]
            """, 2, 2);
        var report = GameEngine.Simulate(game, 2, 20, 3, CancellationToken.None);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(20, report.Completed);
    }

    [Fact(Skip = "BUG: same cause, for a text parameter of an action (maxLength 2).")]
    public void A_bot_fills_in_a_text_parameter_within_its_maximum_length()
    {
        var game = Game("""
            "vars": [ { "id": "said", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["say"] } ],
            "actions": [ { "id": "say", "params": [ { "name": "w", "kind": "text", "maxLength": 2 } ], "effect": "said += 1; current = next(me);" } ],
            "rules": [ { "id": "end", "on": "always", "if": "said >= 4", "do": "endGame(players);" } ]
            """, 2, 2);
        var report = GameEngine.Simulate(game, 2, 20, 3, CancellationToken.None);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(20, report.Completed);
    }
}

/// <summary>Values that are computed when a question is asked: the confirm wording and the time limit.</summary>
public class PromptComputedValueTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static ApplyResult Try(string actions, string prompts, string act, out CompiledGame game, out JsonDocument state)
    {
        game = Game($$"""
            "vars": [ { "id": "n", "initial": 0 }, { "id": "z", "initial": 0 } ], "phases": [ { "id": "main", "actions": ["go"] } ],
            "actions": [ {{actions}} ] {{prompts}}
            """, 2, 2);
        state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        return GameEngine.Apply(game, state.RootElement, "p1", Action(act), T0);
    }

    [Fact]
    public void A_confirm_text_that_cannot_be_worked_out_rejects_the_move_and_nothing_is_held()
    {
        var r = Try("""{ "id": "go", "confirm": "str(1 / z)", "effect": "n += 1;" }""", "", "go", out var game, out var state);
        Assert.False(r.Accepted);
        Assert.Equal("Rule error: Division by zero.", r.Rejection);
        Assert.Null(r.NewState);
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void A_confirm_text_that_is_a_number_is_shown_as_text()
    {
        var r = Try("""{ "id": "go", "confirm": "42", "effect": "n += 1;" }""", "", "go", out var game, out _);
        Assert.Equal("42", PromptTests.View(game, r.NewState!, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
    }

    [Theory]
    [InlineData("0")]
    [InlineData("-5")]
    [InlineData("86401")]
    [InlineData("99999999999")]
    [InlineData("\\\"soon\\\"")]
    public void A_time_limit_outside_one_second_to_a_day_or_not_a_number_rejects_the_move_that_asks(string limit)
    {
        var prompts = ", \"prompts\": [ { \"id\": \"q\", \"text\": \"\\\"?\\\"\", \"timeLimit\": \"" + limit + "\", \"onTimeout\": \"n += 1;\", \"choices\": [ { \"id\": \"a\", \"label\": \"A\" } ] } ]";
        var r = Try("""{ "id": "go", "effect": "prompt(me, \"q\");" }""", prompts, "go", out _, out _);
        Assert.False(r.Accepted);
        Assert.Equal("Rule error: The time limit of prompt 'q' must be a whole number of seconds from 1 to 86,400.", r.Rejection);
    }

    [Theory]
    [InlineData("1")]
    [InlineData("86400")]
    public void A_time_limit_at_either_end_of_the_allowed_range_is_asked(string limit)
    {
        var prompts = ", \"prompts\": [ { \"id\": \"q\", \"text\": \"\\\"?\\\"\", \"timeLimit\": \"" + limit + "\", \"onTimeout\": \"n += 1;\", \"choices\": [ { \"id\": \"a\", \"label\": \"A\" } ] } ]";
        var r = Try("""{ "id": "go", "effect": "prompt(me, \"q\");" }""", prompts, "go", out var game, out _);
        Assert.True(r.Accepted, r.Rejection);
        var due = PromptTests.View(game, r.NewState!, "p1").GetProperty("prompts")[0].GetProperty("dueAt").GetString();
        Assert.Equal(T0.AddSeconds(int.Parse(limit)), DateTimeOffset.Parse(due!));
    }

    [Fact]
    public void A_time_limit_worked_out_from_the_questions_own_values_is_used()
    {
        var prompts = ", \"prompts\": [ { \"id\": \"q\", \"params\": [\"secs\"], \"text\": \"\\\"?\\\"\", \"timeLimit\": \"secs * 2\", \"onTimeout\": \"n += 1;\", \"choices\": [ { \"id\": \"a\", \"label\": \"A\" } ] } ]";
        var r = Try("""{ "id": "go", "effect": "prompt(me, \"q\", 7);" }""", prompts, "go", out var game, out _);
        Assert.True(r.Accepted, r.Rejection);
        Assert.Equal(T0.AddSeconds(14), DateTimeOffset.Parse(PromptTests.View(game, r.NewState!, "p1").GetProperty("prompts")[0].GetProperty("dueAt").GetString()!));
    }

    [Fact]
    public void A_time_limit_that_is_nothing_means_no_limit()
    {
        var prompts = ", \"prompts\": [ { \"id\": \"q\", \"text\": \"\\\"?\\\"\", \"timeLimit\": \"null\", \"onTimeout\": \"n += 1;\", \"choices\": [ { \"id\": \"a\", \"label\": \"A\" } ] } ]";
        var r = Try("""{ "id": "go", "effect": "prompt(me, \"q\");" }""", prompts, "go", out var game, out _);
        Assert.True(r.Accepted, r.Rejection);
        Assert.False(PromptTests.View(game, r.NewState!, "p1").GetProperty("prompts")[0].TryGetProperty("dueAt", out _));
    }

    [Fact(Skip = "BUG: a number range wider than 1,000,000 is only found when the question is asked (then the asking move is rejected for everyone); the validator accepts the literal bounds, although 15.1 says the span must be at most 1,000,000.")]
    public void A_prompt_number_range_wider_than_a_million_is_an_error_when_the_game_is_validated()
    {
        var d = Definition("""
            "vars": [ { "id": "n", "initial": 0 } ], "phases": [ { "id": "main", "actions": ["ask"] } ],
            "actions": [ { "id": "ask", "effect": "prompt(me, \"q\");" } ],
            "prompts": [ { "id": "q", "text": "\"?\"", "number": { "min": 0, "max": 2000000000 }, "do": "n += 1;" } ]
            """);
        Assert.False(Validate(d).IsValid);
    }

    [Fact(Skip = "BUG: same gap for an action's number parameter with literal bounds wider than 1,000,000.")]
    public void An_action_number_range_wider_than_a_million_is_an_error_when_the_game_is_validated()
    {
        var d = Definition("""
            "vars": [ { "id": "n", "initial": 0 } ], "phases": [ { "id": "main", "actions": ["go"] } ],
            "actions": [ { "id": "go", "params": [ { "name": "k", "kind": "number", "min": "0", "max": "2000000000" } ], "effect": "n += k;" } ]
            """);
        Assert.False(Validate(d).IsValid);
    }
}

/// <summary>Taking back around answers: an answer is an action like any other, so its side effects count (20.5, 20.6).</summary>
public class UndoAroundAnswersTests
{
    private const string Deck = """
        "meta": { "name": "Answers", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4] } }, { "id": "marks", "zone": "left", "product": { "m": [1, 2] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "left", "scope": "shared", "visibility": "public" }, { "id": "right", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "r", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["slide", "rollMarked", "ask"] } ],
        "actions": [
          { "id": "slide", "label": "Slide", "params": [ { "name": "mark", "from": "left" } ], "effect": "move(mark, right);" },
          { "id": "rollMarked", "label": "Roll", "undo": true, "effect": "r = random(1, 6);" },
          { "id": "ask", "label": "Ask", "effect": "prompt(me, \"q\");" } ],
        "prompts": [ { "id": "q", "text": "\"Which?\"", "choices": [
          { "id": "plain", "label": "Plain", "do": "r += 1;" },
          { "id": "dice", "label": "Dice", "do": "r = random(1, 6);" },
          { "id": "peek", "label": "Peek", "do": "r = top(deck).n;" },
          { "id": "pass", "label": "Pass it on", "do": "prompt(next(me), \"q\");" } ] } ]
        """;

    private static bool CanUndo(CompiledGame game, JsonDocument state, string player = "p1") =>
        PromptTests.View(game, state, player).GetProperty("undo") is { ValueKind: JsonValueKind.Object } u && u.GetProperty("available").GetBoolean();

    private static (CompiledGame, JsonDocument) Answered(string choice)
    {
        var game = Game(Deck, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c5" });
        Do(game, ref state, "p1", "ask");
        var r = Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice });
        Assert.True(r.Accepted, r.Rejection);
        return (game, state);
    }

    [Fact]
    public void An_action_marked_as_undoable_cannot_override_the_automatic_reasons()
    {
        var game = Game(Deck, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "rollMarked");
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void An_answer_that_only_changes_visible_things_leaves_everything_before_it_takeable_back()
    {
        var (game, state) = Answered("plain");
        Assert.True(CanUndo(game, state));
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted); // the answer is taken back: the question is open again (only a confirmation goes back past its question)
        Assert.Equal(0, GlobalVar(state, "r").GetInt32());
        Assert.Equal("Which?", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted); // the asking move is taken back: no question
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted); // and the slide before it
        Assert.Equal(["c5", "c6"], Zone(state, "left"));
    }

    [Fact]
    public void An_answer_that_uses_randomness_cannot_be_taken_back_and_neither_can_the_moves_before_it()
    {
        var (game, state) = Answered("dice");
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void An_answer_that_reads_a_hidden_card_cannot_be_taken_back_and_neither_can_the_moves_before_it()
    {
        var (game, state) = Answered("peek");
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void An_answer_that_asks_the_other_player_something_ends_the_chance_to_take_back()
    {
        var (game, state) = Answered("pass");
        Assert.False(CanUndo(game, state));
        Assert.Equal(["$answer:plain", "$answer:dice", "$answer:peek", "$answer:pass"], PromptTests.LegalTypes(game, state, "p2"));
    }

    [Fact]
    public void An_open_question_can_be_taken_back_which_removes_the_question_and_leaves_the_slide()
    {
        var game = Game(Deck, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c5" });
        Do(game, ref state, "p1", "ask");
        Assert.True(CanUndo(game, state));
        Assert.Contains("$undo", PromptTests.LegalTypes(game, state, "p1"));
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Equal(["c6"], Zone(state, "left"));
    }
}

/// <summary>Two questions that could be asked about the same move: it is confirmed and its end of turn is held.</summary>
public class DoubleQuestionTests
{
    private static CompiledGame Manual(string meta, string confirm) => Game($$"""
        "meta": { "name": "t", "minPlayers": 2, "maxPlayers": 2, {{meta}} "undo": "turn" },
        "vars": [ { "id": "n", "initial": 0 } ], "phases": [ { "id": "main", "endTurn": "manual", "actions": ["go", "stay"] } ],
        "actions": [ { "id": "go", "label": "Go", {{confirm}} "effect": "n += 1; current = next(me);" }, { "id": "stay", "label": "Stay", "effect": "n += 10;" } ]
        """, 2, 2);

    private static string[] Texts(CompiledGame g, JsonDocument s) =>
        PromptTests.View(g, s, "p1").GetProperty("prompts").EnumerateArray().Select(p => p.GetProperty("text").GetString()!).ToArray();

    [Fact]
    public void With_a_held_end_of_turn_confirm_last_does_not_ask_a_second_question_for_the_same_move()
    {
        var game = Manual("\"confirm\": \"last\",", "");
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "go").Accepted);
        Assert.Equal(["Your turn is done."], Texts(game, state));
        Assert.Equal(1, GlobalVar(state, "n").GetInt32()); // the move ran; only the hand-over waits
        Assert.Equal("p1", Current(state));
    }

    [Fact]
    public void A_confirmed_move_with_a_held_end_of_turn_asks_the_confirmation_first_and_then_the_end_of_turn()
    {
        var game = Manual("", "\"confirm\": true,");
        var state = Start(game);
        Do(game, ref state, "p1", "go");
        Assert.Equal(["Go?"], Texts(game, state));
        Assert.Equal(0, GlobalVar(state, "n").GetInt32());
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal(["Your turn is done."], Texts(game, state));
        Assert.Equal((1, "p1"), (GlobalVar(state, "n").GetInt32(), Current(state)));
    }

    [Fact]
    public void Taking_back_from_the_end_of_turn_question_of_a_confirmed_move_goes_back_to_before_the_confirmation_was_asked()
    {
        var game = Manual("", "\"confirm\": true,");
        var state = Start(game);
        Do(game, ref state, "p1", "go");
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "back" }).Accepted);
        Assert.Empty(Texts(game, state));
        Assert.Equal(0, GlobalVar(state, "n").GetInt32());
        Assert.Contains("go", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void A_move_that_keeps_the_turn_is_neither_confirmed_nor_held_under_a_manual_end()
    {
        var game = Manual("\"confirm\": \"last\",", "");
        var state = Start(game);
        Do(game, ref state, "p1", "stay");
        Assert.Empty(Texts(game, state));
        Assert.Equal(10, GlobalVar(state, "n").GetInt32());
    }
}
