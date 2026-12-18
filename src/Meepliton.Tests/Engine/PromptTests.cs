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

/// <summary>Prompts that ask for pieces, several players, stacks, empty questions and time limits.</summary>
public class PromptFlowTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private const string Offers = """
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6, 7, 8, 9] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "offer", "scope": "player", "visibility": "owner" },
                   { "id": "table", "scope": "shared", "visibility": "public" } ],
        "view": { "card": { "label": "str(card.n)" } },
        "vars": [ { "id": "votes", "initial": 0 }, { "id": "log2", "initial": "" }, { "id": "stolen", "initial": 0 } ],
        "setup": "shuffle(deck); foreach (p in players) { move(take(reverse(deck), 2), p.hand); move(take(reverse(deck), 3), p.offer); }",
        "phases": [ { "id": "main", "actions": ["offerKeep", "askAll", "stack", "steal", "dig", "later"] } ],
        "actions": [
          { "id": "offerKeep", "effect": "prompt(me, \"keepOne\");" },
          { "id": "askAll", "effect": "prompt(players, \"vote\");" },
          { "id": "stack", "effect": "prompt(me, \"first\");" },
          { "id": "steal", "params": [ { "name": "victim", "kind": "pick", "from": "without(players, me)" } ], "effect": "prompt(me, \"take\", victim);" },
          { "id": "dig", "effect": "prompt(me, \"digEmpty\");" },
          { "id": "later", "effect": "prompt(me, \"slow\");" } ],
        "prompts": [
          { "id": "keepOne", "text": "\"Keep one of these\"", "pick": { "from": "me.offer", "count": 1 },
            "do": "move(picked, me.hand); move(me.offer, table);" },
          { "id": "vote", "text": "\"Aye or nay?\"", "blocks": true,
            "choices": [ { "id": "aye", "label": "Aye", "do": "votes += 1;" }, { "id": "nay", "label": "Nay" } ] },
          { "id": "first", "text": "\"First\"", "choices": [ { "id": "go", "label": "Go on", "do": "prompt(me, \"second\"); log2 = log2 + \"a\";" } ] },
          { "id": "second", "text": "\"Second\"", "choices": [ { "id": "done", "label": "Done", "do": "log2 = log2 + \"b\";" } ] },
          { "id": "take", "params": ["victim"], "text": "\"Take one of \" + victim.name + \"'s cards\"", "pick": { "from": "victim.hand", "count": 1 },
            "do": "move(picked, me.hand); stolen += 1;" },
          { "id": "digEmpty", "text": "\"Dig\"", "pick": { "from": "table", "count": 1 }, "do": "log(\"never\");", "onEmpty": "log(me.name + \" finds nothing to dig\");" },
          { "id": "slow", "text": "\"Quick, decide\"", "timeLimit": "20", "onTimeout": "skip",
            "choices": [ { "id": "act", "label": "Act", "do": "votes += 10;" }, { "id": "skip", "label": "Skip", "do": "votes += 100;" } ] } ]
        """;

    private static CompiledGame OfferGame() => Game(Offers, 2, 4);

    private static JsonDocument StartAt(CompiledGame game, int players = 2) => GameEngine.CreateInitialState(game, Players(players), 3, T0);

    private static JsonElement View(CompiledGame g, JsonDocument s, string p) => PromptTests.View(g, s, p);

    [Fact]
    public void A_pick_prompt_shows_real_pieces_to_choose_and_the_answer_moves_the_picked_one()
    {
        var game = OfferGame();
        var state = Start(game);
        Do(game, ref state, "p1", "offerKeep");
        var prompt = View(game, state, "p1").GetProperty("prompts")[0];
        Assert.Equal("picked", prompt.GetProperty("param").GetString());
        var candidates = prompt.GetProperty("choices").EnumerateArray().ToList();
        Assert.Equal(3, candidates.Count);
        Assert.Equal(["$answer", "$answer", "$answer"], PromptTests.LegalTypes(game, state, "p1"));
        var pick = candidates[1].GetProperty("id").GetString();

        var wrong = Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), picked = "c999" });
        Assert.False(wrong.Accepted);
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), picked = pick }).Accepted);
        Assert.Contains(pick, Zone(state, "hand|p1"));
        Assert.Empty(Zone(state, "offer|p1"));
        Assert.Equal(2, Zone(state, "table").Length);
    }

    [Fact]
    public void A_prompt_that_asks_for_a_number_describes_it_as_an_input_and_checks_the_range()
    {
        var game = Game("""
            "vars": [ { "id": "total", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["ask"] } ],
            "actions": [ { "id": "ask", "effect": "prompt(me, \"howMany\", 5);" } ],
            "prompts": [ { "id": "howMany", "params": ["top"], "text": "\"How many, up to \" + str(top) + \"?\"", "number": { "min": 1, "max": "top" },
                           "do": "total += picked; current = next(me);" } ]
            """, 1, 3);
        var state = Start(game);
        Do(game, ref state, "p1", "ask");
        var view = View(game, state, "p1").GetProperty("prompts")[0];
        Assert.Equal("How many, up to 5?", view.GetProperty("text").GetString());
        var input = view.GetProperty("inputs")[0];
        Assert.Equal(("number", 1, 5), (input.GetProperty("kind").GetString(), input.GetProperty("min").GetInt32(), input.GetProperty("max").GetInt32()));
        Assert.False(Do(game, ref state, "p1", "$answer", new { prompt = view.GetProperty("id").GetString(), picked = 6 }).Accepted);
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = view.GetProperty("id").GetString(), picked = 4 }).Accepted);
        Assert.Equal(4, GlobalVar(state, "total").GetInt32());
    }

    [Fact]
    public void A_prompt_that_picks_from_a_hidden_place_never_sends_the_piece_ids_or_labels_and_takes_tokens_back()
    {
        var game = OfferGame();
        var state = Start(game);
        var secret = Zone(state, "hand|p2");
        Do(game, ref state, "p1", "steal", new { victim = "p2" });
        var text = View(game, state, "p1").GetRawText();
        foreach (var id in secret) Assert.DoesNotContain($"\"{id}\"", text);
        var candidates = View(game, state, "p1").GetProperty("prompts")[0].GetProperty("choices").EnumerateArray().ToList();
        Assert.Equal(2, candidates.Count);
        foreach (var c in candidates)
        {
            Assert.StartsWith("~", c.GetProperty("id").GetString());
            Assert.Equal("a hidden piece in Player 2's hand", c.GetProperty("label").GetString());
        }
        // Others (the victim) see that p2 is waited on but nothing about the question's picks.
        Assert.DoesNotContain("~", View(game, state, "p2").GetRawText());

        var id2 = PromptTests.OpenPromptId(game, state, "p1");
        Assert.False(Do(game, ref state, "p1", "$answer", new { prompt = id2, picked = secret[0] }).Accepted); // a raw id of a hidden piece is refused
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id2, picked = candidates[0].GetProperty("id").GetString() }).Accepted);
        Assert.Equal(1, GlobalVar(state, "stolen").GetInt32());
        Assert.Equal(3, Zone(state, "hand|p1").Length);
    }

    [Fact]
    public void A_prompt_for_several_players_waits_for_each_and_each_answers_their_own()
    {
        var game = OfferGame();
        var state = Start(game, 3);
        Do(game, ref state, "p1", "askAll");
        foreach (var p in new[] { "p1", "p2", "p3" }) Assert.Equal(["$answer:aye", "$answer:nay"], PromptTests.LegalTypes(game, state, p));
        Assert.Equal(2, View(game, state, "p1").GetProperty("waitingOn").GetArrayLength());

        Assert.True(Do(game, ref state, "p3", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p3"), choice = "aye" }).Accepted);
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "aye" }).Accepted);
        Assert.Equal(2, GlobalVar(state, "votes").GetInt32());
        Assert.Empty(PromptTests.LegalTypes(game, state, "p1").Where(t => t.StartsWith("$answer")));
        Assert.False(Do(game, ref state, "p1", "stack").Accepted, "p2 has not answered, and the question blocks");
        Assert.True(Do(game, ref state, "p2", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p2"), choice = "nay" }).Accepted);
        Assert.Contains("stack", PromptTests.LegalTypes(game, state, "p1"));
    }

    [Fact]
    public void Prompts_stack_and_the_newest_is_answered_first()
    {
        var game = OfferGame();
        var state = Start(game);
        Do(game, ref state, "p1", "stack");
        var first = PromptTests.OpenPromptId(game, state, "p1");
        Do(game, ref state, "p1", "$answer", new { prompt = first, choice = "go" });
        var prompts = View(game, state, "p1").GetProperty("prompts").EnumerateArray().ToList();
        Assert.Single(prompts); // "first" was closed when answered; "second" was asked by its answer
        Assert.Equal("Second", prompts[0].GetProperty("text").GetString());
        Assert.Equal("a", GlobalVar(state, "log2").GetString());

        // Two questions open at once for one player: the newest comes first and the older one waits.
        var two = Edit(state, s =>
        {
            var open = s["prompts"]!["open"]!.AsArray();
            var older = System.Text.Json.Nodes.JsonNode.Parse(open[0]!.ToJsonString())!;
            older["id"] = "pr0";
            older["text"] = "Older";
            open.Insert(0, older);
        });
        var view = View(game, two, "p1").GetProperty("prompts").EnumerateArray().Select(p => p.GetProperty("text").GetString()).ToArray();
        Assert.Equal(["Second", "Older"], view);
        Assert.Equal("Answer the newest question first.", Do(game, ref two, "p1", "$answer", new { prompt = "pr0", choice = "go" }).Rejection);
    }

    [Fact]
    public void A_question_nobody_can_answer_is_closed_at_once_and_its_on_empty_script_runs()
    {
        var game = OfferGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "dig").Accepted);
        Assert.Empty(View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Contains("Player 1 finds nothing to dig", View(game, state, "p1").GetProperty("log").EnumerateArray().Select(l => l.GetString()));
    }

    [Fact]
    public void A_question_with_a_time_limit_takes_its_default_answer_when_the_time_runs_out()
    {
        var game = OfferGame();
        var state = StartAt(game);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("later"), T0);
        state = result.NewState!;
        Assert.NotNull(View(game, state, "p1").GetProperty("prompts")[0].GetProperty("dueAt").GetString());
        Assert.False(GameEngine.Apply(game, state.RootElement, "p2", Action("$tick"), T0.AddSeconds(10)).Accepted);
        var ticked = GameEngine.Apply(game, state.RootElement, "p2", Action("$tick"), T0.AddSeconds(21));
        Assert.True(ticked.Accepted, ticked.Rejection);
        Assert.Equal(100, GlobalVar(ticked.NewState!, "votes").GetInt32());
        Assert.Empty(View(game, ticked.NewState!, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void The_input_and_values_of_prompts_are_checked_when_the_game_is_validated()
    {
        var game = Definition(Offers);
        game["prompts"]![0]!.AsObject().Remove("do");
        Assert.Contains("needs a 'do'", Diagnose(game)!);
        game = Definition(Offers);
        game["actions"]![4]!["effect"] = "prompt(me, \"nope\");";
        Assert.Contains("there is no prompt 'nope'", Diagnose(game)!);
        game = Definition(Offers);
        game["actions"]![3]!["effect"] = "prompt(me, \"take\");";
        Assert.Contains("takes 1 value", Diagnose(game)!);
        game = Definition(Offers);
        game["actions"]![0]!["effect"] = "log(\"x\"); hold(\"vote\");";
        Assert.Contains("hold() must be the first statement", Diagnose(game)!);
    }

    [Fact]
    public void Random_bots_pick_pieces_answer_everyone_and_finish()
    {
        const string Play = """
            "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6, 7, 8, 9] } } ],
            "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "offer", "scope": "player", "visibility": "owner" },
                       { "id": "hand", "scope": "player", "visibility": "owner" }, { "id": "table", "scope": "shared", "visibility": "public" } ],
            "vars": [ { "id": "rounds", "initial": 0 } ],
            "setup": "shuffle(deck);",
            "phases": [ { "id": "main", "actions": ["deal"] } ],
            "actions": [ { "id": "deal", "effect": "move(take(reverse(deck), 3), me.offer); prompt(me, \"keepOne\"); rounds += 1;" } ],
            "prompts": [ { "id": "keepOne", "text": "\"Keep one\"", "pick": { "from": "me.offer", "count": 1 },
                           "do": "move(picked, me.hand); move(me.offer, table); current = next(me);" } ],
            "rules": [ { "id": "end", "on": "always", "if": "rounds >= 4", "do": "endGame(players);" } ]
            """;
        var report = GameEngine.Simulate(Game(Play, 2, 4), 2, 20, 5, CancellationToken.None);
        Assert.Equal(20, report.Completed);
        Assert.Empty(report.RuleErrors);
    }
}

/// <summary>A held action whose question cannot be asked (nothing to pick): its onEmpty runs, and the rest of the cycle with it.</summary>
public class HeldEmptyPromptTests
{
    private static CompiledGame Empty(string onEmpty) => Game($$"""
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "offer", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "n", "initial": 0 }, { "id": "seen", "initial": 0 }, { "id": "acted", "initial": 0 } ],
        "phases": [ { "id": "one", "actions": ["take"] }, { "id": "two", "rules": [ { "on": "entered", "do": "seen += 1;" } ], "actions": ["take"] } ],
        "actions": [ { "id": "take", "label": "Take", "effect": "hold(\"which\"); n += 1;" } ],
        "prompts": [ { "id": "which", "text": "\"Which?\"", "pick": { "from": "offer", "count": 1 }, "do": "resume();", "onEmpty": "{{onEmpty}}" } ],
        "rules": [ { "id": "over", "on": "always", "if": "n >= 10", "do": "endGame(players);" },
                   { "id": "count", "on": "acted", "do": "acted += 1;" } ]
        """, 2, 2);

    [Fact]
    public void What_onEmpty_does_is_reacted_to_settled_and_advanced_like_any_other_move()
    {
        var game = Empty("goto(\\\"two\\\"); n += 10;");
        var state = Start(game);
        var done = Do(game, ref state, "p1", "take");
        Assert.True(done.Accepted, done.Rejection);
        Assert.Equal(10, GlobalVar(state, "n").GetInt32());
        Assert.True(done.GameOver); // the standing rule saw n >= 10
        Assert.Equal(JsonValueKind.Object, PromptTests.View(game, state, "p1").GetProperty("result").ValueKind);
    }

    [Fact]
    public void A_phase_change_asked_for_by_onEmpty_is_applied()
    {
        var game = Empty("goto(\\\"two\\\");");
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("two", Phase(state));
        Assert.Equal(1, GlobalVar(state, "seen").GetInt32());
        Assert.Equal(0, GlobalVar(state, "n").GetInt32());     // the held action itself did not run
        Assert.Equal(0, GlobalVar(state, "acted").GetInt32()); // so nobody "acted"
    }

    [Fact]
    public void OnEmpty_may_let_the_held_action_go_ahead_with_resume()
    {
        var game = Empty("resume();");
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
        Assert.Equal(1, GlobalVar(state, "acted").GetInt32());
        Assert.True(Do(game, ref state, "p1", "take").Accepted); // nothing is left over from the first time
        Assert.Equal(2, GlobalVar(state, "n").GetInt32());
    }
}

/// <summary>A question that runs out of time takes its answer for the player, with everything that answer asks for.</summary>
public class PromptTimeoutRequestTests
{
    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static CompiledGame Slow(string onTimeout, string phase = "\"id\": \"main\", \"active\": \"players\"") => Game($$"""
        "vars": [ { "id": "n", "initial": 0 }, { "id": "acted", "initial": 0 } ],
        "phases": [ { {{phase}}, "actions": ["go", "plain"] } ],
        "actions": [ { "id": "go", "label": "Go", "effect": "hold(\"sure\"); n += 1;" }, { "id": "plain", "effect": "n += 100;" } ],
        "prompts": [ { "id": "sure", "text": "\"Sure?\"", "blocks": false, "timeLimit": "20", "onTimeout": "{{onTimeout}}",
                       "choices": [ { "id": "yes", "label": "Yes", "do": "resume();" }, { "id": "no", "label": "No", "do": "cancel();" } ] } ],
        "rules": [ { "id": "count", "on": "acted", "do": "acted += 1;" } ]
        """, 2, 2);

    private static ApplyResult At(CompiledGame game, ref JsonDocument state, string player, string type, double seconds)
    {
        var result = GameEngine.Apply(game, state.RootElement, player, Action(type), T0.AddSeconds(seconds));
        if (result.NewState is not null) state = result.NewState;
        return result;
    }

    [Fact]
    public void Running_out_of_time_on_yes_lets_the_held_action_go_ahead()
    {
        var game = Slow("yes");
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "p1", "go", 0).Accepted);
        var tick = At(game, ref state, "p2", "$tick", 21);
        Assert.True(tick.Accepted, tick.Rejection);
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
        Assert.Equal(1, GlobalVar(state, "acted").GetInt32()); // rules react to it like to any move
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void Running_out_of_time_on_no_drops_the_held_action_and_leaves_nothing_behind()
    {
        var game = Slow("no");
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "p1", "go", 0).Accepted);
        Assert.True(At(game, ref state, "p2", "$tick", 21).Accepted);
        Assert.Equal(0, GlobalVar(state, "n").GetInt32());
        // The next question is answered normally: no request was left over from the timeout.
        Assert.True(At(game, ref state, "p1", "go", 22).Accepted);
        var yes = GameEngine.Apply(game, state.RootElement, "p1", Action("$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" }), T0.AddSeconds(23));
        Assert.True(yes.Accepted, yes.Rejection);
        Assert.Equal(1, GlobalVar(yes.NewState!, "n").GetInt32());
    }

    [Fact]
    public void Two_held_actions_that_run_out_of_time_in_the_same_clock_check_both_go_ahead()
    {
        var game = Slow("yes");
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "p1", "go", 0).Accepted);
        Assert.True(At(game, ref state, "p2", "go", 1).Accepted);
        var tick = At(game, ref state, "p1", "$tick", 30);
        Assert.True(tick.Accepted, tick.Rejection); // was: "an answer can only do one of resume(), cancel() and endTurnNow()"
        Assert.Equal(2, GlobalVar(state, "n").GetInt32());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
        Assert.Empty(PromptTests.View(game, state, "p2").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void A_held_action_that_is_no_longer_allowed_when_time_runs_out_is_dropped_and_the_clock_check_still_counts()
    {
        var d = Definition("""
            "vars": [ { "id": "n", "initial": 0 }, { "id": "locked", "initial": false } ],
            "phases": [ { "id": "main", "active": "players", "actions": ["go", "lock"] } ],
            "actions": [ { "id": "go", "label": "Go", "require": [ { "when": "not locked", "message": "Locked." } ], "effect": "hold(\"sure\"); n += 1;" },
                         { "id": "lock", "effect": "locked = true;" } ],
            "prompts": [ { "id": "sure", "text": "\"Sure?\"", "blocks": false, "timeLimit": "20", "onTimeout": "yes",
                           "choices": [ { "id": "yes", "label": "Yes", "do": "resume();" } ] } ]
            """);
        d["meta"]!["minPlayers"] = 2;
        var game = Compile(d);
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "p1", "go", 0).Accepted);
        Assert.True(At(game, ref state, "p2", "lock", 1).Accepted);
        var tick = At(game, ref state, "p2", "$tick", 21);
        Assert.True(tick.Accepted, tick.Rejection);
        Assert.Equal(0, GlobalVar(state, "n").GetInt32());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void An_end_of_turn_question_that_runs_out_of_time_hands_the_turn_on()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "play", "endTurn": { "mode": "manual", "prompt": "done" }, "actions": ["lay"] } ],
            "actions": [ { "id": "lay", "effect": "n += 1; current = next(me);" } ],
            "prompts": [ { "id": "done", "text": "\"Done?\"", "timeLimit": "20", "onTimeout": "yes",
                           "choices": [ { "id": "yes", "label": "Pass the dice", "do": "endTurnNow();" } ] } ]
            """, 2, 2);
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "p1", "lay", 0).Accepted);
        Assert.Equal("p1", Current(state));
        var tick = At(game, ref state, "p2", "$tick", 21);
        Assert.True(tick.Accepted, tick.Rejection);
        Assert.Equal("p2", Current(state));
        Assert.True(At(game, ref state, "p2", "lay", 22).Accepted);
    }
}

/// <summary>Confirming only the moves that end a turn or the game (meta.confirm "last"), and what a confirmation says.</summary>
public class ConfirmLastTests
{
    private const string Market = """
        "meta": { "name": "Market", "minPlayers": 2, "maxPlayers": 3, "confirm": "last" },
        "components": [ { "id": "cards", "zone": "hand", "scope": "player", "product": { "n": [1, 2, 3] } } ],
        "zones": [ { "id": "hand", "scope": "player", "visibility": "owner" }, { "id": "table", "scope": "shared", "visibility": "public" } ],
        "view": { "card": { "label": "\"Card \" + str(card.n)" } },
        "vars": [ { "id": "coins", "initial": 0 }, { "id": "plays", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["collect", "play", "steal", "finish"] } ],
        "actions": [
          { "id": "collect", "label": "Collect a coin", "effect": "coins += 1;" },
          { "id": "play", "label": "Play a card", "params": [ { "name": "c", "label": "Card", "from": "me.hand" } ],
            "effect": "move(c, table); plays += 1; current = next(me);" },
          { "id": "steal", "label": "Steal", "params": [ { "name": "c", "label": "Card", "from": "first(without(players, me)).hand" } ],
            "effect": "move(c, table); current = next(me);" },
          { "id": "finish", "label": "Finish the game", "effect": "endGame([me]);" } ]
        """;

    private static CompiledGame MarketGame() => Game(Market, 2, 3);

    [Fact]
    public void Only_moves_that_end_the_turn_or_the_game_are_confirmed_and_the_question_says_so()
    {
        var game = MarketGame();
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "collect").Accepted);
        Assert.Equal(1, GlobalVar(state, "coins").GetInt32());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());

        var card = Zone(state, "hand|p1")[0];
        Do(game, ref state, "p1", "play", new { c = card });
        Assert.Equal(0, GlobalVar(state, "plays").GetInt32());
        Assert.Equal("Play a card (Card 1)? This ends your turn.", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal(1, GlobalVar(state, "plays").GetInt32());
        Assert.Equal("p2", Current(state));

        Do(game, ref state, "p2", "finish");
        Assert.Equal("Finish the game? This ends the game.", PromptTests.View(game, state, "p2").GetProperty("prompts")[0].GetProperty("text").GetString());
        Do(game, ref state, "p2", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p2"), choice = "yes" });
        Assert.Equal(JsonValueKind.Object, PromptTests.View(game, state, "p2").GetProperty("result").ValueKind);
    }

    [Theory]
    [InlineData("\"\"")]
    [InlineData("null")]
    public void A_confirm_text_that_is_blank_or_nothing_falls_back_to_the_standard_question(string text)
    {
        var d = Definition(Market);
        d["actions"]![0]!["confirm"] = text;
        var game = Compile(d);
        var state = Start(game);
        Do(game, ref state, "p1", "collect");
        Assert.Equal("Collect a coin?", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
    }

    [Fact]
    public void An_action_can_opt_out_of_confirming_the_last_move_with_confirm_false()
    {
        var d = Definition(Market);
        d["actions"]![1]!["confirm"] = false;
        var game = Compile(d);
        var state = Start(game);
        var card = Zone(state, "hand|p1")[0];
        Assert.True(Do(game, ref state, "p1", "play", new { c = card }).Accepted);
        Assert.Equal(1, GlobalVar(state, "plays").GetInt32());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    [Fact]
    public void A_phase_can_switch_confirmation_off_and_the_simulator_still_finishes_with_it_on()
    {
        var d = Definition(Market);
        d["phases"]![0]!["confirm"] = "none";
        var game = Compile(d);
        var state = Start(game);
        var card = Zone(state, "hand|p1")[0];
        Assert.True(Do(game, ref state, "p1", "play", new { c = card }).Accepted);
        Assert.Equal(1, GlobalVar(state, "plays").GetInt32());

        var report = GameEngine.Simulate(MarketGame(), 2, 30, 3, CancellationToken.None);
        Assert.Equal(30, report.Completed);
        Assert.Empty(report.RuleErrors);
    }

    [Fact]
    public void A_confirmation_never_names_a_piece_the_player_cannot_see()
    {
        var game = MarketGame();
        var state = Start(game);
        var theirs = Zone(state, "hand|p2")[0];
        var token = PromptTests.View(game, state, "p1").GetProperty("legalActions").EnumerateArray()
            .First(a => a.GetProperty("type").GetString() == "steal").GetProperty("params").GetProperty("c").GetString()!;
        Assert.StartsWith("~", token);
        Do(game, ref state, "p1", "steal", new { c = token });
        var text = PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString()!;
        Assert.DoesNotContain("Card ", text);
        Assert.Contains("a hidden piece in Player 2's hand", text);
        Assert.DoesNotContain(theirs, PromptTests.View(game, state, "p1").GetRawText());
    }

    // ---- the question never tells what the dice or a hidden card will do (20.6) ----

    private static CompiledGame PigWithConfirmLast()
    {
        var d = System.Text.Json.Nodes.JsonNode.Parse(ExampleJson("pig-your-way"))!.AsObject();
        d["meta"]!["confirm"] = "last";
        return Compile(d);
    }

    [Fact]
    public void A_roll_is_asked_about_the_same_way_whether_or_not_it_will_lose_the_turn()
    {
        var game = PigWithConfirmLast();
        int busts = 0, safe = 0;
        for (ulong seed = 1; seed <= 40; seed++)
        {
            var state = Start(game, 2, seed);
            for (var roll = 0; roll < 4 && Current(state) == "p1" && !state.RootElement.TryGetProperty("winners", out _); roll++)
            {
                var asked = Do(game, ref state, "p1", "roll");
                Assert.True(asked.Accepted, asked.Rejection);
                var prompts = PromptTests.View(game, state, "p1").GetProperty("prompts");
                Assert.Equal(1, prompts.GetArrayLength()); // always asked, never only when the roll is a 1
                Assert.Equal("Roll the die?", prompts[0].GetProperty("text").GetString());
                var done = Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
                Assert.True(done.Accepted, done.Rejection);
                if (Current(state) == "p1") safe++; else busts++;
            }
        }
        Assert.True(busts > 0 && safe > 0, $"both outcomes must be covered (busts {busts}, safe {safe})");
    }

    private const string Bombs = """
        "meta": { "name": "Bombs", "minPlayers": 2, "maxPlayers": 2, "confirm": "last" },
        "components": [ { "id": "cards", "zone": "deck", "product": { "bomb": [0, 1] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "phases": [ { "id": "main", "actions": ["draw"] } ],
        "actions": [ { "id": "draw", "label": "Draw", "effect": "var c = last(deck); move(c, me.hand); if (c.bomb == 1) { current = next(me); }" } ]
        """;

    [Theory]
    [InlineData("c1", "c2")] // the bomb is on top: drawing passes the turn
    [InlineData("c2", "c1")] // the safe card is on top
    public void A_hidden_draw_is_asked_about_the_same_way_whatever_the_card_is(string bottom, string top)
    {
        var game = Game(Bombs, 2, 2);
        var state = Edit(Start(game), s => Arrange(s, "deck", ("deck", [bottom, top])));
        Assert.True(Do(game, ref state, "p1", "draw").Accepted);
        var prompts = PromptTests.View(game, state, "p1").GetProperty("prompts");
        Assert.Equal(1, prompts.GetArrayLength());
        Assert.Equal("Draw?", prompts[0].GetProperty("text").GetString());
        Assert.Equal(2, Zone(state, "deck").Length); // nothing happened yet
    }

    [Theory]
    [InlineData("c1", "c2")]
    [InlineData("c2", "c1")]
    public void A_move_decided_by_a_hidden_card_that_stays_where_it_is_is_asked_about_the_same_way(string bottom, string top)
    {
        var d = Definition(Bombs);
        d["actions"]![0]!["effect"] = "if (last(deck).bomb == 1) { current = next(me); }";
        var game = Compile(d);
        var state = Edit(Start(game), s => Arrange(s, "deck", ("deck", [bottom, top])));
        Assert.True(Do(game, ref state, "p1", "draw").Accepted);
        var prompts = PromptTests.View(game, state, "p1").GetProperty("prompts");
        Assert.Equal(1, prompts.GetArrayLength());
        Assert.Equal("Draw?", prompts[0].GetProperty("text").GetString());
    }
}
