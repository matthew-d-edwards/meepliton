using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Prompts, confirmations and held actions (format reference, 20.5).</summary>
public class PromptTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>One action asks "are you sure?" through confirm, one through its own prompt (hold); a third shows plain play.</summary>
    private const string Asker = """
        "vars": [ { "id": "wiped", "initial": 0 }, { "id": "cleaned", "initial": 0 }, { "id": "turns", "initial": 0 }, { "id": "locked", "initial": false } ],
        "phases": [ { "id": "main", "actions": ["wipe", "clean", "plain"] } ],
        "actions": [
          { "id": "wipe", "label": "Wipe the board", "confirm": "\"Really wipe the board, \" + me.name + \"?\"",
            "require": [ { "when": "not locked", "message": "The board is locked." } ],
            "effect": "wiped += 1; current = next(me);" },
          { "id": "clean", "label": "Clean up", "effect": "hold(\"sure\", \"the table\"); cleaned += 1; current = next(me);" },
          { "id": "plain", "effect": "turns += 1; current = next(me);" } ],
        "prompts": [
          { "id": "sure", "params": ["what"], "text": "\"Really clean \" + what + \"?\"", "public": true,
            "choices": [ { "id": "yes", "label": "Yes", "do": "resume();" }, { "id": "no", "label": "No", "do": "cancel();" } ] } ],
        "rules": [ { "id": "end", "on": "always", "if": "turns + wiped + cleaned >= 6", "do": "endGame(players);" } ]
        """;

    private static CompiledGame AskerGame() => Game(Asker, 2, 4);

    internal static JsonElement View(CompiledGame game, JsonDocument state, string player) => GameEngine.Project(game, state.RootElement, player).RootElement;

    internal static string[] LegalTypes(CompiledGame game, JsonDocument state, string player) =>
        GameEngine.GetLegalActions(game, state.RootElement, player).Select(a => a.Type + (a.Params.TryGetValue("choice", out var c) ? ":" + c.GetString() : "")).ToArray();

    internal static string OpenPromptId(CompiledGame game, JsonDocument state, string player) =>
        View(game, state, player).GetProperty("prompts")[0].GetProperty("id").GetString()!;

    private static ApplyResult Answer(CompiledGame game, ref JsonDocument state, string player, string choice)
    {
        var id = OpenPromptId(game, state, player);
        return Do(game, ref state, player, "$answer", new { prompt = id, choice });
    }

    [Fact]
    public void An_action_with_confirm_is_held_and_asks_in_the_game_s_words_and_nothing_happens_until_yes()
    {
        var game = AskerGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "wipe").Accepted);

        Assert.Equal(0, GlobalVar(state, "wiped").GetInt32());
        Assert.Equal("p1", Current(state));
        var prompt = View(game, state, "p1").GetProperty("prompts")[0];
        Assert.Equal("Really wipe the board, Player 1?", prompt.GetProperty("text").GetString());
        Assert.Equal(["yes", "no"], prompt.GetProperty("choices").EnumerateArray().Select(c => c.GetProperty("id").GetString()).ToArray());
        Assert.Equal(["$answer:yes", "$answer:no"], LegalTypes(game, state, "p1"));

        Assert.True(Answer(game, ref state, "p1", "yes").Accepted);
        Assert.Equal(1, GlobalVar(state, "wiped").GetInt32());
        Assert.Equal("p2", Current(state));
        Assert.Empty(View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void No_drops_the_held_action_and_the_player_may_choose_again()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        Assert.True(Answer(game, ref state, "p1", "no").Accepted);
        Assert.Equal(0, GlobalVar(state, "wiped").GetInt32());
        Assert.Equal("p1", Current(state));
        Assert.Contains("wipe", LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void While_a_question_is_open_the_only_legal_actions_are_its_answers_and_other_moves_are_refused()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        var refused = Do(game, ref state, "p1", "plain");
        Assert.False(refused.Accepted);
        Assert.Equal("Answer the open question first.", refused.Rejection);
        Assert.Empty(LegalTypes(game, state, "p2")); // a blocking prompt: nobody else acts either
        Assert.Equal("Waiting for Player 1 to answer.", Do(game, ref state, "p2", "plain").Rejection);
    }

    [Fact]
    public void A_held_action_that_is_no_longer_legal_at_yes_is_refused_with_the_reason_and_the_question_stays()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        state = Edit(state, s => SetGlobal(s, "locked", true));
        var yes = Answer(game, ref state, "p1", "yes");
        Assert.False(yes.Accepted);
        Assert.Equal("The board is locked.", yes.Rejection);
        Assert.Equal(0, GlobalVar(state, "wiped").GetInt32());
        Assert.Equal(["$answer:yes", "$answer:no"], LegalTypes(game, state, "p1"));
        Assert.True(Answer(game, ref state, "p1", "no").Accepted);
    }

    [Fact]
    public void Hold_asks_a_designers_own_prompt_with_values_and_others_see_only_who_is_waited_on_unless_it_is_public()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "clean");
        Assert.Equal(0, GlobalVar(state, "cleaned").GetInt32());
        Assert.Equal("Really clean the table?", View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());

        var other = View(game, state, "p2");
        var waiting = other.GetProperty("waitingOn")[0];
        Assert.Equal("p1", waiting.GetProperty("player").GetString());
        Assert.Equal("Really clean the table?", waiting.GetProperty("text").GetString()); // public: true
        Assert.Empty(other.GetProperty("prompts").EnumerateArray());

        Answer(game, ref state, "p1", "yes");
        Assert.Equal(1, GlobalVar(state, "cleaned").GetInt32());
    }

    [Fact]
    public void A_confirmation_is_private_so_others_see_that_they_are_waiting_but_not_what_for()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        var waiting = View(game, state, "p2").GetProperty("waitingOn")[0];
        Assert.Equal("p1", waiting.GetProperty("player").GetString());
        Assert.False(waiting.TryGetProperty("text", out _));
    }

    [Fact]
    public void A_game_without_prompts_has_no_prompt_fields_in_its_view()
    {
        var game = Example("pig");
        using var state = Start(game);
        var view = View(game, state, "p1");
        Assert.False(view.TryGetProperty("prompts", out _));
        Assert.False(view.TryGetProperty("waitingOn", out _));
        Assert.False(view.TryGetProperty("undo", out _));
    }

    [Fact]
    public void The_answer_needs_the_newest_open_question_and_a_real_choice()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        Assert.Equal("That question is no longer open.", Do(game, ref state, "p1", "$answer", new { prompt = "pr99", choice = "yes" }).Rejection);
        Assert.Equal("Answer yes or no.", Do(game, ref state, "p1", "$answer", new { prompt = OpenPromptId(game, state, "p1"), choice = "maybe" }).Rejection);
        Assert.Equal("That question is no longer open.", Do(game, ref state, "p2", "$answer", new { prompt = OpenPromptId(game, state, "p1"), choice = "yes" }).Rejection);
    }

    [Fact]
    public void Prompt_state_is_stored_and_the_game_continues_from_it()
    {
        var game = AskerGame();
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        var reloaded = JsonDocument.Parse(state.RootElement.GetRawText());
        Assert.True(Answer(game, ref reloaded, "p1", "yes").Accepted);
        Assert.Equal(1, GlobalVar(reloaded, "wiped").GetInt32());
    }

    [Fact]
    public void Random_bots_answer_questions_and_finish_the_game()
    {
        var report = GameEngine.Simulate(AskerGame(), 2, 30, 7, CancellationToken.None);
        Assert.Equal(30, report.Completed);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(0, report.DeadEnds);
    }
}
