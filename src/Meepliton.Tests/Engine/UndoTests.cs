using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Taking back moves (format reference, 20.2): what may be taken back, and what must not.</summary>
public class UndoTests
{
    private static string Yard(string undo = "turn") => $$"""
        "meta": { "name": "Yard", "minPlayers": 2, "maxPlayers": 3, "undo": "{{undo}}" },
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6] } },
                        { "id": "marks", "zone": "left", "product": { "m": [1, 2, 3] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "left", "scope": "shared", "visibility": "public" },
                   { "id": "right", "scope": "shared", "visibility": "public" },
                   { "id": "mine", "scope": "player", "visibility": "owner" } ],
        "vars": [ { "id": "bids", "initial": 0 }, { "id": "rolled", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["slide", "draw", "roll", "peek", "bid", "pass", "stash"] } ],
        "actions": [
          { "id": "slide", "label": "Slide a mark", "params": [ { "name": "mark", "label": "Mark", "from": "left" } ], "effect": "move(mark, right);" },
          { "id": "draw", "label": "Draw", "effect": "move(take(reverse(deck), 1), me.hand);" },
          { "id": "roll", "label": "Roll", "effect": "rolled = random(1, 6);" },
          { "id": "peek", "label": "Peek", "effect": "reveal(last(deck), [me]);" },
          { "id": "bid", "label": "Bid", "undo": false, "effect": "bids += 1;" },
          { "id": "stash", "label": "Stash", "effect": "foreach (c in me.hand) { move(c, me.mine); }" },
          { "id": "pass", "label": "Pass", "effect": "current = next(me);" } ]
        """;

    private static CompiledGame YardGame(string undo = "turn") => Game(Yard(undo), 2, 3);

    private static JsonElement Undo(CompiledGame game, JsonDocument state, string player = "p1") => PromptTests.View(game, state, player).GetProperty("undo");

    private static bool CanUndo(CompiledGame game, JsonDocument state, string player = "p1") =>
        Undo(game, state, player).ValueKind == JsonValueKind.Object && Undo(game, state, player).GetProperty("available").GetBoolean();

    private static ApplyResult Take(CompiledGame game, ref JsonDocument state, string player = "p1") => Do(game, ref state, player, "$undo");

    private static long Counter(JsonDocument s) => s.RootElement.GetProperty("rng").GetProperty("counter").GetInt64();

    [Fact]
    public void Moving_visible_pieces_twice_can_be_taken_back_twice_one_step_at_a_time()
    {
        var game = YardGame();
        var state = Start(game);
        var before = state.RootElement.GetRawText();
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Do(game, ref state, "p1", "slide", new { mark = "c8" });
        Assert.Equal(2, Undo(game, state).GetProperty("steps").GetInt32());
        Assert.Contains("Take back: Slide a mark (2)", Undo(game, state).GetProperty("label").GetString());
        Assert.Contains("$undo", PromptTests.LegalTypes(game, state, "p1"));

        Assert.True(Take(game, ref state).Accepted);
        Assert.Equal(["c8", "c9"], Zone(state, "left"));
        Assert.Equal(1, Undo(game, state).GetProperty("steps").GetInt32());
        Assert.True(Take(game, ref state).Accepted);
        Assert.Equal(["c7", "c8", "c9"], Zone(state, "left"));
        Assert.False(CanUndo(game, state));
        Assert.False(Take(game, ref state).Accepted);
        Assert.Equal("There is nothing to take back.", Take(game, ref state).Rejection);
        // The log says it publicly, without the move's details.
        var log = PromptTests.View(game, state, "p2").GetProperty("log").EnumerateArray().Select(l => l.GetString()).ToArray();
        Assert.Contains("Player 1 took back a move", log); // only the one who made the move reads which
        Assert.Contains(PromptTests.View(game, state, "p1").GetProperty("log").EnumerateArray(), l => l.GetString()!.StartsWith("Player 1 took back: "));
        Assert.DoesNotContain(log, l => l!.Contains("c7"));
    }

    [Fact]
    public void The_take_back_label_uses_the_names_the_player_sees_not_ids()
    {
        var game = Example("checkers");
        var state = Edit(Start(game, 2), s => Arrange(s, "captured", ("crownBox", Enumerable.Range(1, 24).Select(i => "c" + i).ToArray()), ("grid@5,2", ["c25"]), ("grid@1,4", ["c37"])));
        var r1 = Do(game, ref state, "p1", "step", new { piece = "c25", to = "grid@4,1" }); Assert.True(r1.Accepted, r1.Rejection);
        var label = Undo(game, state).GetProperty("label").GetString();
        Assert.Equal("Take back: Move (o, row 5, column 2)", label);
        Assert.DoesNotContain("grid@", label);
        Assert.DoesNotContain("c25", label);
    }

    [Fact]
    public void The_take_back_label_never_reveals_a_piece_the_player_cannot_see()
    {
        var game = Game("""
            "meta": { "name": "Tag", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
            "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3] } } ],
            "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" } ],
            "vars": [ { "id": "tags", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["tag"] } ],
            "actions": [ { "id": "tag", "label": "Tag", "params": [ { "name": "card", "label": "Card", "from": "deck" } ], "effect": "tags += 1;" } ]
            """, 2, 2);
        var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var pick = view.RootElement.GetProperty("legalActions").EnumerateArray().First(a => a.GetProperty("type").GetString() == "tag").GetProperty("params").GetProperty("card").GetString();
        Assert.StartsWith("~", pick);
        var r2 = Do(game, ref state, "p1", "tag", new { card = pick }); Assert.True(r2.Accepted, r2.Rejection + " pick=" + pick);
        var label = Undo(game, state).GetProperty("label").GetString();
        Assert.Equal("Take back: Tag (a card)", label);
    }

    private const string Warning = "Players will never get the chance to take a move back, because the turn passes as soon as they move. Let players end their turn themselves, or turn take-back off.";

    private static string[] UndoWarnings(string undo, string phaseExtra, string effect)
    {
        var d = WithSections($$"""
            "meta": { "name": "Pass", "minPlayers": 2, "maxPlayers": 2, "undo": "{{undo}}" },
            "phases": [ { "id": "main", "active": "current"{{phaseExtra}}, "actions": ["go"] } ],
            "actions": [ { "id": "go", "label": "Go", "effect": "{{effect}}" } ]
            """);
        return Validate(d).Diagnostics.Where(x => x.Severity == "warning" && x.Message == Warning).Select(x => x.Path).ToArray();
    }

    [Fact]
    public void Take_back_with_a_turn_that_passes_at_once_gets_a_plain_warning()
    {
        Assert.Equal(["meta.undo"], UndoWarnings("turn", "", "current = next(me);"));
        Assert.Equal(["meta.undo"], UndoWarnings("step", "", "log(\\\"x\\\"); current = next(me);"));
    }

    [Fact]
    public void No_warning_when_players_end_their_own_turn_or_the_move_may_not_end_it_or_take_back_is_off()
    {
        Assert.Empty(UndoWarnings("turn", ", \"endTurn\": \"manual\"", "current = next(me);"));
        Assert.Empty(UndoWarnings("turn", "", "log(\\\"x\\\");"));
        Assert.Empty(UndoWarnings("none", "", "current = next(me);"));
    }

    [Theory]
    [InlineData("four-in-a-row")]
    [InlineData("reversi")]
    public void The_bundled_examples_that_offer_take_back_do_not_get_the_warning(string id)
    {
        Assert.DoesNotContain(Validate(ExampleDefinitions.All.Single(e => e.Id == id).Json).Diagnostics, d => d.Message == Warning);
        var game = Example(id);
        var state = Start(game);
        var legal = GameEngine.GetLegalActions(game, state.RootElement, "p1").First(l => !l.Type.StartsWith('$'));
        Assert.True(Do(game, ref state, "p1", legal.Type, legal.Params).Accepted);
        Assert.Equal("p1", Current(state));
        Assert.True(CanUndo(game, state), "the move can be taken back before the turn is ended");
        Assert.True(Take(game, ref state).Accepted);
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void Drawing_a_hidden_card_cannot_be_taken_back_and_throws_away_the_earlier_marks_too()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Assert.True(CanUndo(game, state));
        Do(game, ref state, "p1", "draw");
        Assert.False(CanUndo(game, state));
        Assert.Equal(JsonValueKind.Object, Undo(game, state).ValueKind); // still acting: an unavailable button, not none
        Assert.False(Take(game, ref state).Accepted);
    }

    [Fact]
    public void Rolling_cannot_be_taken_back_so_undo_cannot_re_roll_and_the_stream_is_untouched_by_a_take_back()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        var counter = Counter(state);
        Assert.True(Take(game, ref state).Accepted);
        Assert.Equal(counter, Counter(state));
        Do(game, ref state, "p1", "roll");
        Assert.True(Counter(state) > counter);
        Assert.False(CanUndo(game, state));
        Assert.False(Take(game, ref state).Accepted);
    }

    [Fact]
    public void Looking_at_a_face_down_piece_cannot_be_taken_back()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "peek");
        Assert.False(CanUndo(game, state));
        Assert.False(Take(game, ref state).Accepted);
    }

    [Fact]
    public void Another_player_acting_or_the_turn_changing_ends_the_chance_to_take_back()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Do(game, ref state, "p1", "pass");
        Assert.False(CanUndo(game, state));
        Assert.False(Take(game, ref state).Accepted, "across a turn boundary");
        Assert.False(CanUndo(game, state, "p2"));
        Do(game, ref state, "p2", "slide", new { mark = "c8" });
        Assert.True(CanUndo(game, state, "p2"));
        Assert.False(CanUndo(game, state, "p1"), "only the acting player sees the button");
        Assert.Equal(JsonValueKind.Null, Undo(game, state, "p1").ValueKind);
        Assert.False(Take(game, ref state, "p1").Accepted);
        Do(game, ref state, "p2", "pass");
        Assert.False(Take(game, ref state, "p2").Accepted);
    }

    [Fact]
    public void An_action_marked_not_undoable_cannot_be_taken_back_and_neither_can_what_came_before()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Do(game, ref state, "p1", "bid");
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void Moving_a_piece_you_can_see_from_one_hidden_place_to_another_is_fine_but_not_one_you_cannot()
    {
        var game = YardGame();
        var state = Start(game);
        // Give p1 a card in hand (a seen piece), then stash it into their own owner-visible place: allowed.
        state = Edit(state, s => Arrange(s, "deck", ("hand|p1", ["c1"]), ("left", ["c7", "c8", "c9"])));
        Do(game, ref state, "p1", "stash");
        Assert.True(CanUndo(game, state));
        Assert.True(Take(game, ref state).Accepted);
        Assert.Equal(["c1"], Zone(state, "hand|p1"));
    }

    [Fact]
    public void Step_mode_only_takes_back_the_last_move_and_none_mode_has_no_undo_at_all()
    {
        var step = YardGame("step");
        var state = Start(step);
        Do(step, ref state, "p1", "slide", new { mark = "c7" });
        Do(step, ref state, "p1", "slide", new { mark = "c8" });
        Assert.Equal(1, Undo(step, state).GetProperty("steps").GetInt32());
        Assert.True(Take(step, ref state).Accepted);
        Assert.False(CanUndo(step, state));

        var none = YardGame("none");
        using var s2 = Start(none);
        Assert.False(PromptTests.View(none, s2, "p1").TryGetProperty("undo", out _));
        Assert.False(GameEngine.Apply(none, s2.RootElement, "p1", Action("$undo")).Accepted);
    }

    [Fact]
    public void Marks_are_kept_in_the_room_state_but_never_in_any_view_and_at_most_thirty_are_kept()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        Assert.True(state.RootElement.TryGetProperty("undo", out var stored));
        Assert.Equal("p1", stored.GetProperty("player").GetString());
        foreach (var p in new[] { "p1", "p2" })
        {
            var text = PromptTests.View(game, state, p).GetRawText();
            Assert.DoesNotContain("\"marks\"", text);
            Assert.DoesNotContain("snapshot", text);
        }
        for (var i = 0; i < 40; i++) Do(game, ref state, "p1", "stash");
        Assert.Equal(30, PromptTests.View(game, state, "p1").GetProperty("undo").GetProperty("steps").GetInt32());
    }

    [Fact]
    public void Taking_back_restores_the_game_exactly_including_the_random_stream()
    {
        var game = YardGame();
        var state = Start(game);
        Do(game, ref state, "p1", "slide", new { mark = "c7" });
        var edited = state.RootElement.GetRawText();
        Do(game, ref state, "p1", "stash");
        Assert.True(Take(game, ref state).Accepted);
        // Everything but the log's bookkeeping equals the state before the stash.
        using var a = JsonDocument.Parse(edited);
        Assert.Equal(a.RootElement.GetProperty("zones").GetRawText(), state.RootElement.GetProperty("zones").GetRawText());
        Assert.Equal(a.RootElement.GetProperty("rng").GetRawText(), state.RootElement.GetProperty("rng").GetRawText());
    }

    [Fact]
    public void A_simultaneous_submission_can_be_withdrawn_until_everyone_has_submitted()
    {
        const string Secret = """
            "meta": { "name": "Secret", "minPlayers": 2, "maxPlayers": 3, "undo": "turn" },
            "vars": [ { "id": "total", "initial": 0 } ],
            "phases": [ { "id": "write", "mode": "simultaneous", "active": "all", "actions": ["answer"], "rules": [ { "on": "resolved", "do": "log(\"All in\"); goto(\"done\");" } ] },
                        { "id": "done", "actions": ["noop"], "rules": [ { "on": "entered", "do": "endGame([]);" } ] } ],
            "actions": [ { "id": "answer", "label": "Answer", "params": [ { "name": "n", "kind": "number", "min": 0, "max": 9 } ], "effect": "total += n;" },
                         { "id": "noop", "effect": "log(\"x\");" } ]
            """;
        var game = Game(Secret, 2, 3);
        var state = Start(game, 3);
        Do(game, ref state, "p1", "answer", new { n = 3 });
        Assert.True(CanUndo(game, state));
        Assert.False(CanUndo(game, state, "p2"));
        Do(game, ref state, "p2", "answer", new { n = 4 });
        Assert.True(Take(game, ref state, "p1").Accepted);
        Assert.Equal(["p2"], PromptTests.View(game, state, "p3").GetProperty("submittedPlayerIds").EnumerateArray().Select(x => x.GetString()).ToArray());
        Do(game, ref state, "p1", "answer", new { n = 5 });
        Do(game, ref state, "p3", "answer", new { n = 1 });
        Assert.Equal("done", Phase(state)); // everyone was in: resolved
        Assert.False(Take(game, ref state, "p1").Accepted);
    }

    [Fact]
    public void A_confirmed_action_is_taken_back_to_before_it_was_asked_about_and_a_no_costs_nothing()
    {
        var game = Game($$"""
            "meta": { "name": "Ask", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
            "vars": [ { "id": "wipes", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["wipe", "pass"] } ],
            "actions": [ { "id": "wipe", "confirm": true, "effect": "wipes += 1;" }, { "id": "pass", "effect": "current = next(me);" } ]
            """, 2, 2);
        var state = Start(game);
        Do(game, ref state, "p1", "wipe");
        Assert.False(CanUndo(game, state)); // asking is not a move
        Assert.Equal("wipe?", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("text").GetString());
        Do(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "yes" });
        Assert.Equal(1, GlobalVar(state, "wipes").GetInt32());
        Assert.True(CanUndo(game, state));
        Assert.True(Take(game, ref state).Accepted);
        Assert.Equal(0, GlobalVar(state, "wipes").GetInt32());
        Assert.Empty(PromptTests.View(game, state, "p1").GetProperty("prompts").EnumerateArray());
    }

    // ---- values worked out from what the player cannot see (20.2: "a piece or value newly visible") ----

    private static CompiledGame Peeks(string effect, string extra = "") => Game($$"""
        "meta": { "name": "Peeks", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4] } },
                        { "id": "own", "zone": "hand", "scope": "player", "product": { "n": [7, 8] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "pile", "scope": "shared", "visibility": "hidden" },
                   { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "vars": [ { "id": "hint", "initial": 0 }, { "id": "secret", "initial": 5, "visibility": "hidden" },
                  { "id": "plan", "scope": "player", "initial": 3, "visibility": "owner" } ],
        "phases": [ { "id": "main", "actions": ["look", "count"] } ],
        "actions": [ { "id": "look", "label": "Look", "effect": "{{effect}}" },
                     { "id": "count", "label": "Count", "effect": "hint = count(deck) + count(first(without(players, me)).hand) + me.plan;" } ]
        {{extra}}
        """, 2, 2);

    [Theory]
    [InlineData("hint = last(deck).n;")]                                   // a property of a hidden piece, kept in a public value
    [InlineData("hint = last(deck);")]                                     // which piece it is
    [InlineData("hint = filter(deck, c => true);")]                       // which pieces they are
    [InlineData("log(\\\"Top is \\\" + str(last(deck).n));")]                // a log line built from it
    [InlineData("if (last(deck).n > 2) { hint = 1; } else { hint = 2; }")] // a choice made on it
    [InlineData("hint = sum(deck, c => c.n);")]                           // through a query
    [InlineData("hint = secret;")]                                        // a variable nobody is shown
    [InlineData("hint = first(without(players, me)).plan;")]              // another player's own variable
    public void A_move_that_read_what_the_player_cannot_see_cannot_be_taken_back(string effect)
    {
        var game = Peeks(effect);
        var state = Start(game);
        var done = Do(game, ref state, "p1", "look");
        Assert.True(done.Accepted, done.Rejection);
        Assert.False(CanUndo(game, state));
        Assert.DoesNotContain("$undo", PromptTests.LegalTypes(game, state, "p1"));
        Assert.Equal("There is nothing to take back.", Take(game, ref state).Rejection);
    }

    [Fact]
    public void Reading_hidden_things_also_ends_the_take_back_of_the_moves_before_it()
    {
        var game = Peeks("hint = last(deck).n;");
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "count").Accepted);
        Assert.True(CanUndo(game, state));
        Assert.True(Do(game, ref state, "p1", "look").Accepted);
        Assert.False(CanUndo(game, state));
    }

    [Fact]
    public void Counting_hidden_places_and_reading_your_own_things_can_still_be_taken_back()
    {
        var game = Peeks("hint = first(me.hand).n + me.plan;");
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "count").Accepted);
        Assert.True(CanUndo(game, state));
        Assert.True(Do(game, ref state, "p1", "look").Accepted);
        Assert.Equal(2, Undo(game, state).GetProperty("steps").GetInt32());
    }

    [Fact]
    public void A_piece_the_player_put_out_of_sight_themselves_is_still_known_to_the_rules_that_follow()
    {
        // The player knows the card they discard face down; a rule that reads it afterwards tells them nothing new.
        var game = Peeks("move(first(me.hand), pile);", """
            , "rules": [ { "id": "note", "on": "moved", "if": "to == pile", "do": "hint = piece.n;" } ]
            """);
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "look").Accepted);
        Assert.Equal(7, GlobalVar(state, "hint").GetInt32());
        Assert.True(CanUndo(game, state));
    }

    [Fact]
    public void A_question_whose_words_come_from_a_hidden_piece_ends_the_take_back_even_though_nothing_else_happened()
    {
        var game = Peeks("hold(\\\"sure\\\"); hint = 9;", """
            , "prompts": [ { "id": "sure", "text": "\"Take the \" + str(last(deck).n) + \"?\"",
                             "choices": [ { "id": "yes", "label": "Yes", "do": "resume();" }, { "id": "no", "label": "No", "do": "cancel();" } ] } ]
            """);
        var state = Start(game);
        Assert.True(Do(game, ref state, "p1", "count").Accepted);
        Assert.True(CanUndo(game, state));
        Assert.True(Do(game, ref state, "p1", "look").Accepted); // only asks, but the question shows the top card
        Assert.False(CanUndo(game, state));
        Assert.DoesNotContain("$undo", PromptTests.LegalTypes(game, state, "p1"));
    }

    // ---- clocks a move started (20.2: taking back must never buy time) ----

    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private static CompiledGame Clocked() => Game("""
        "meta": { "name": "Clocked", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "vars": [ { "id": "n", "initial": 0 } ],
        "setup": "startTimer(\"base\", 300, \"Base\");",
        "phases": [ { "id": "main", "actions": ["ask", "fuse", "stop", "on", "bump"] },
                    { "id": "late", "timeLimit": "30", "rules": [ { "on": "timeout", "do": "current = next(current); goto(\"main\");" } ], "actions": ["bump"] } ],
        "actions": [
          { "id": "ask", "label": "Ask", "effect": "prompt(me, \"q\");" },
          { "id": "fuse", "label": "Light the fuse", "effect": "startTimer(\"fuse\", 30, \"Fuse\");" },
          { "id": "stop", "label": "Stop the clock", "effect": "cancelTimer(\"base\");" },
          { "id": "on", "label": "Move on", "effect": "goto(\"late\");" },
          { "id": "bump", "label": "Bump", "effect": "n += 1;" } ],
        "prompts": [ { "id": "q", "text": "\"Well?\"", "timeLimit": "20", "onTimeout": "skip",
                       "choices": [ { "id": "yes", "label": "Yes", "do": "n += 10;" }, { "id": "skip", "label": "Skip", "do": "current = next(me);" } ] } ]
        """, 2, 2);

    private static ApplyResult At(CompiledGame game, ref JsonDocument state, string type, double seconds, object? args = null, string player = "p1")
    {
        var result = GameEngine.Apply(game, state.RootElement, player, Action(type, args), T0.AddSeconds(seconds));
        if (result.NewState is not null) state = result.NewState;
        return result;
    }

    [Fact]
    public void A_move_that_asked_a_question_with_a_time_limit_cannot_be_taken_back_so_the_limit_cannot_be_started_again()
    {
        var game = Clocked();
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "bump", 0).Accepted);
        Assert.True(CanUndo(game, state));
        Assert.True(At(game, ref state, "ask", 0).Accepted);
        var due = PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("dueAt").GetString();

        Assert.False(CanUndo(game, state));
        Assert.DoesNotContain("$undo", PromptTests.LegalTypes(game, state, "p1"));
        Assert.Equal("There is nothing to take back.", At(game, ref state, "$undo", 19).Rejection);
        // The reviewer's scenario: undo at 19 s and ask again would have moved the limit to 39 s.
        Assert.Equal(due, PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("dueAt").GetString());
        var tick = At(game, ref state, "$tick", 25, player: "p2");
        Assert.True(tick.Accepted, tick.Rejection);
        Assert.Equal("p2", Current(state));
    }

    [Fact]
    public void A_move_that_started_a_timer_or_a_phase_clock_cannot_be_taken_back()
    {
        var game = Clocked();
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "bump", 0).Accepted);
        Assert.True(At(game, ref state, "fuse", 1).Accepted);
        Assert.False(CanUndo(game, state));

        state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "bump", 0).Accepted);
        Assert.True(At(game, ref state, "on", 1).Accepted); // the next phase has a time limit, which starts now
        Assert.False(CanUndo(game, state));
        Assert.Equal("There is nothing to take back.", At(game, ref state, "$undo", 29).Rejection);
    }

    [Fact]
    public void Moves_that_start_no_clock_can_be_taken_back_while_clocks_run_and_so_can_stopping_a_timer()
    {
        var game = Clocked();
        var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "on", 0).Accepted);
        Assert.True(At(game, ref state, "bump", 5).Accepted); // the phase clock and the timer from setup are running, untouched
        Assert.True(CanUndo(game, state));

        state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
        Assert.True(At(game, ref state, "stop", 5).Accepted);
        Assert.True(CanUndo(game, state));
        Assert.True(At(game, ref state, "$undo", 6).Accepted);
        // The timer is back with the time it always had: nothing was gained.
        Assert.Equal("2030-01-01T00:05:00.000Z", PromptTests.View(game, state, "p1").GetProperty("timers")[0].GetProperty("dueAt").GetString());
    }
}
