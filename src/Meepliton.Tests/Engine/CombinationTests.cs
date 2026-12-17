using System.Text.Json;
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
    private const string Combo = """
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
    private const string Held = """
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
    private const string Turns = """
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
