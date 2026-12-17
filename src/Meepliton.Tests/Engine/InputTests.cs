using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Richer action parameters: pickMany, order, number and text (format reference, 15.1).</summary>
public class InputTests
{
    private static JsonDocument MeldWith(CompiledGame game, string[] p1, string[] p2) =>
        Edit(Start(game, 2), s => Arrange(s, "deck", ("hand|p1", p1), ("hand|p2", p2)));

    private static string Rejection(CompiledGame game, JsonDocument state, string player, string type, object args) =>
        GameEngine.Apply(game, state.RootElement, player, Action(type, args)).Rejection ?? "";

    // ---- pickMany: a meld that must be a run ----

    [Fact]
    public void A_meld_of_a_run_is_accepted_in_any_order_and_stored_in_the_candidates_own_order()
    {
        var game = Game(InputGames.Meld, 2, 2);
        var state = MeldWith(game, ["c3", "c1", "c2"], ["c6", "c7", "c8"]);
        var shuffled = Do(game, ref state, "p1", "meld", new { cards = new[] { "c3", "c1", "c2" } });
        Assert.True(shuffled.Accepted, shuffled.Rejection);

        var other = MeldWith(game, ["c3", "c1", "c2"], ["c6", "c7", "c8"]);
        Do(game, ref other, "p1", "meld", new { cards = new[] { "c1", "c2", "c3" } });
        Assert.Equal(state.RootElement.GetRawText(), other.RootElement.GetRawText());
        Assert.Equal(3, PlayerVar(state, "p1", "melded").GetInt32());
        Assert.Contains("Player 1 melds 3,1,2", state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()));
    }

    [Fact]
    public void A_meld_must_satisfy_its_require_and_be_a_real_set_of_distinct_choices()
    {
        var game = Game(InputGames.Meld, 2, 2);
        var state = MeldWith(game, ["c1", "c3", "c5"], ["c6", "c7", "c8"]);
        Assert.Equal("Those cards must form a run.", Rejection(game, state, "p1", "meld", new { cards = new[] { "c1", "c3", "c5" } }));
        Assert.Contains("only once", Rejection(game, state, "p1", "meld", new { cards = new[] { "c1", "c1", "c3" } }));
        Assert.Contains("not a valid choice", Rejection(game, state, "p1", "meld", new { cards = new[] { "c1", "c3", "c6" } }));
        Assert.Contains("Choose", Rejection(game, state, "p1", "meld", new { cards = new[] { "c1", "c3" } }));
        Assert.Contains("list", Rejection(game, state, "p1", "meld", new { cards = "c1" }));
        Assert.Contains("Choose a value", Rejection(game, state, "p1", "meld", new { }));
    }

    [Fact]
    public void A_meld_is_listed_as_one_action_with_candidates_only_when_a_run_exists()
    {
        var game = Game(InputGames.Meld, 2, 2);
        var runnable = GameEngine.GetLegalActions(game, MeldWith(game, ["c1", "c2", "c3"], ["c6", "c7", "c8"]).RootElement, "p1");
        var meld = Assert.Single(runnable, a => a.Type == "meld");
        Assert.Empty(meld.Params);
        var input = Assert.Single(meld.Inputs!);
        Assert.Equal(("cards", "pickMany", 3L, 3L), (input.Name, input.Kind, input.Min, input.Max));
        Assert.Equal(["c1", "c2", "c3"], input.Candidates!.Select(c => c.Value.GetString()));
        Assert.Equal(["1", "2", "3"], input.Candidates!.Select(c => c.Label));
        Assert.Equal(3, runnable.Count(a => a.Type == "discard")); // plain picks are still one action each

        var stuck = GameEngine.GetLegalActions(game, MeldWith(game, ["c1", "c3", "c5"], ["c6", "c7", "c8"]).RootElement, "p1");
        Assert.DoesNotContain(stuck, a => a.Type == "meld");
    }

    [Fact]
    public void Listing_agrees_with_what_apply_accepts_for_every_hand()
    {
        var game = Game(InputGames.Meld, 2, 2);
        string[][] hands = [["c1", "c2", "c3"], ["c1", "c2", "c4"], ["c1", "c2", "c4", "c5", "c6"], ["c1", "c2", "c4", "c5", "c7"], ["c8", "c7", "c6", "c1"]];
        foreach (var hand in hands)
        {
            var state = MeldWith(game, hand, new[] { "c5", "c4", "c3" }.Except(hand).ToArray());
            var listed = GameEngine.GetLegalActions(game, state.RootElement, "p1").Any(a => a.Type == "meld");
            var accepted = Subsets(hand).Any(cards => GameEngine.Apply(game, state.RootElement, "p1", Action("meld", new { cards })).Accepted);
            Assert.Equal(accepted, listed);
        }
    }

    private static IEnumerable<string[]> Subsets(string[] items) =>
        Enumerable.Range(1, (1 << items.Length) - 1).Select(mask => items.Where((_, i) => (mask & (1 << i)) != 0).ToArray());

    // ---- number: an open bid ----

    [Fact]
    public void A_number_must_be_a_whole_number_in_range_and_pass_the_require()
    {
        var game = Game(InputGames.Bid, 2, 4);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "bid", new { amount = 4 }).Accepted);
        Assert.Equal(4, GlobalVar(state, "high").GetInt32());
        Assert.Equal("You must beat the high bid.", Rejection(game, state, "p2", "bid", new { amount = 4 }));
        Assert.Contains("from 1 to 10", Rejection(game, state, "p2", "bid", new { amount = 11 }));
        Assert.Contains("from 1 to 10", Rejection(game, state, "p2", "bid", new { amount = 0 }));
        Assert.NotEmpty(Rejection(game, state, "p2", "bid", new { amount = 5.5 }));
        Assert.Contains("whole number", Rejection(game, state, "p2", "bid", new { amount = "5" }));
        Assert.True(Do(game, ref state, "p2", "bid", new { amount = 5 }).Accepted);
    }

    [Fact]
    public void A_number_input_reports_its_range_and_is_listed_only_when_a_bid_can_beat_the_high_bid()
    {
        var game = Game(InputGames.Bid, 2, 4);
        foreach (var (gold, high) in new[] { (10, 0), (10, 9), (10, 10), (3, 5), (1, 0) })
        {
            var state = Edit(Start(game, 2), s => { SetGlobal(s, "high", high); SetPlayerVar(s, "p1", "gold", gold); });
            var listed = GameEngine.GetLegalActions(game, state.RootElement, "p1").SingleOrDefault(a => a.Type == "bid");
            var affordable = Enumerable.Range(1, gold).Any(n => GameEngine.Apply(game, state.RootElement, "p1", Action("bid", new { amount = n })).Accepted);
            Assert.Equal(affordable, listed is not null);
            if (listed is null) continue;
            var input = Assert.Single(listed.Inputs!);
            Assert.Equal(("number", 1L, (long)gold), (input.Kind, input.Min, input.Max));
            Assert.Null(input.Candidates);
        }
    }

    // ---- order: programmed moves ----

    [Fact]
    public void An_order_keeps_the_chosen_sequence_and_refuses_repeats_and_wrong_lengths()
    {
        var game = Game(InputGames.Program, 1, 4);
        var a = Start(game, 2);
        var b = Start(game, 2);
        Assert.True(Do(game, ref a, "p1", "program", new { steps = new[] { "jump", "step" } }).Accepted);
        Assert.True(Do(game, ref b, "p1", "program", new { steps = new[] { "step", "jump" } }).Accepted);
        Assert.Equal("jump step ", GlobalVar(a, "trail").GetString());
        Assert.Equal("step jump ", GlobalVar(b, "trail").GetString());
        Assert.Equal(4, GlobalVar(a, "pos").GetInt32());

        var fresh = Start(game, 2);
        Assert.Contains("only once", Rejection(game, fresh, "p1", "program", new { steps = new[] { "step", "step" } }));
        Assert.Contains("between 2 and 3", Rejection(game, fresh, "p1", "program", new { steps = new[] { "step" } }));
        Assert.Contains("between 2 and 3", Rejection(game, fresh, "p1", "program", new { steps = new[] { "step", "jump", "back", "wait" } }));
        Assert.Contains("not a valid choice", Rejection(game, fresh, "p1", "program", new { steps = new[] { "step", "fly" } }));
    }

    // ---- text: words and a free clue ----

    [Fact]
    public void Text_from_a_word_list_is_matched_ignoring_case_and_stored_as_the_listed_word()
    {
        var game = Game(InputGames.Words, 1, 4);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "say", new { word = "  BiRd ", clue = "feathers" }).Accepted);
        Assert.Equal("bird", GlobalVar(state, "spoken").GetString());
        Assert.Contains("is not one of the allowed words", Rejection(game, state, "p2", "say", new { word = "fish", clue = "x" }));
    }

    [Fact]
    public void Free_text_is_trimmed_cleaned_limited_and_only_ever_text()
    {
        var game = Game(InputGames.Words, 1, 4);
        var state = Start(game, 2);
        var result = Do(game, ref state, "p1", "say", new { word = "cat", clue = "  hello\u0007 wor\nld \t" });
        Assert.True(result.Accepted, result.Rejection);
        Assert.Contains("Player 1: hello world", state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()));

        Assert.Contains("at most 20", Rejection(game, state, "p2", "say", new { word = "cat", clue = new string('a', 21) }));
        Assert.Contains("Type something", Rejection(game, state, "p2", "say", new { word = "cat", clue = " \n " }));
        Assert.Contains("must be text", Rejection(game, state, "p2", "say", new { word = "cat", clue = 5 }));
        // Text that is the id of a player or a piece would be taken for one by the rules, so it is refused.
        Assert.Contains("cannot be that text", Rejection(game, state, "p2", "say", new { word = "cat", clue = "p1" }));
        Assert.Contains("cannot be that text", Rejection(game, state, "p2", "say", new { word = "cat", clue = "c1" }));
    }

    [Fact]
    public void A_text_input_is_described_without_leaking_the_word_list()
    {
        var game = Game(InputGames.Words, 1, 4);
        var say = Assert.Single(GameEngine.GetLegalActions(game, Start(game, 2).RootElement, "p1"));
        Assert.Equal(["text", "text"], say.Inputs!.Select(i => i.Kind));
        Assert.All(say.Inputs!, i => Assert.Null(i.Candidates));
        Assert.Equal([40, 20], say.Inputs!.Select(i => i.MaxLength!.Value));
    }

    [Fact]
    public void Text_functions_work_on_characters()
    {
        Assert.Equal(5, Evaluate("length(\"héllo\")").GetInt32());
        Assert.Equal(1, Evaluate("length(\"😀\")").GetInt32());
        Assert.Equal("abc", Evaluate("lower(\"ABC\")").GetString());
        Assert.Equal("ABC", Evaluate("upper(\"abc\")").GetString());
        Assert.Equal("a|b|c", Evaluate("join(letters(\"abc\"), \"|\")").GetString());
        Assert.Equal("1, 2", Evaluate("join([1, 2], \", \")").GetString());
        Assert.True(Evaluate("startsWith(\"hello\", \"he\") and endsWith(\"hello\", \"lo\") and containsText(\"hello\", \"ell\")").GetBoolean());
        Assert.Contains("needs text", EvaluationError("length(5)"));
    }

    // ---- simultaneous submissions ----

    [Fact]
    public void Simultaneous_submissions_with_inputs_stay_private_until_everyone_is_in()
    {
        var game = Game(InputGames.SecretNotes, 1, 4);
        var state = Start(game, 3);
        Assert.True(Do(game, ref state, "p1", "answer", new { n = 7, note = "hushhush" }).Accepted);

        using var mine = GameEngine.Project(game, state.RootElement, "p1");
        var submission = mine.RootElement.GetProperty("mySubmission");
        Assert.Equal("answer", submission.GetProperty("type").GetString());
        Assert.Equal("hushhush", submission.GetProperty("params").GetProperty("note").GetString());
        Assert.Equal(7, submission.GetProperty("params").GetProperty("n").GetInt32());
        Assert.Equal("hushhush", submission.GetProperty("paramLabels").GetProperty("note").GetString());

        foreach (var other in new[] { "p2", "p3" })
        {
            using var theirs = GameEngine.Project(game, state.RootElement, other);
            var raw = theirs.RootElement.GetRawText();
            Assert.DoesNotContain("hushhush", raw);
            Assert.Equal(JsonValueKind.Null, theirs.RootElement.GetProperty("mySubmission").ValueKind);
            Assert.Equal(["p1"], theirs.RootElement.GetProperty("submittedPlayerIds").EnumerateArray().Select(x => x.GetString()));
        }

        Assert.True(Do(game, ref state, "p2", "answer", new { n = 1, note = "b" }).Accepted);
        Assert.True(Do(game, ref state, "p3", "answer", new { n = 2, note = "c" }).Accepted);
        Assert.Equal(10, GlobalVar(state, "total").GetInt32());
        Assert.Contains("Player 1 wrote hushhush", state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()));
    }

    [Fact]
    public void A_submission_with_inputs_can_be_replaced_until_everyone_is_in()
    {
        var game = Game(InputGames.SecretNotes, 1, 4);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "answer", new { n = 1, note = "first" });
        Do(game, ref state, "p1", "answer", new { n = 2, note = "second" });
        using var mine = GameEngine.Project(game, state.RootElement, "p1");
        Assert.Equal("second", mine.RootElement.GetProperty("mySubmission").GetProperty("params").GetProperty("note").GetString());
        Assert.NotEmpty(mine.RootElement.GetProperty("legalActions").EnumerateArray()); // still open to change
    }

    // ---- determinism, validation and simulation ----

    [Fact]
    public void The_same_state_and_action_always_give_the_same_new_state()
    {
        var game = Game(InputGames.Words, 1, 4);
        var state = Start(game, 2);
        var action = Action("say", new { word = "Dog", clue = " woof " });
        var a = GameEngine.Apply(game, state.RootElement, "p1", action).NewState!.RootElement.GetRawText();
        var b = GameEngine.Apply(game, state.RootElement, "p1", action).NewState!.RootElement.GetRawText();
        Assert.Equal(a, b);
    }

    [Fact]
    public void Parameter_definitions_are_checked()
    {
        static JsonObject With(string param)
        {
            var d = MinimalDefinition();
            d["actions"]![0]!["params"] = JsonNode.Parse("[" + param + "]");
            return d;
        }
        Assert.Contains("min", Diagnose(With("""{ "name": "n", "kind": "number", "max": 5 }""")));
        Assert.Contains("max", Diagnose(With("""{ "name": "n", "kind": "number", "min": 1 }""")));
        Assert.Contains("from", Diagnose(With("""{ "name": "n", "kind": "pickMany" }""")));
        Assert.Contains("kind", Diagnose(With("""{ "name": "n", "kind": "slider", "from": "[1]" }""")));
        Assert.Contains("maxLength", Diagnose(With("""{ "name": "t", "kind": "text", "maxLength": 81 }""")));
        Assert.Contains("both called", Diagnose(With("""{ "name": "t", "kind": "text" }, { "name": "t", "kind": "text" }""")));
        Assert.Contains("Unknown name", Diagnose(With("""{ "name": "n", "kind": "number", "min": 1, "max": "later" }""")));
        Assert.Null(Diagnose(With("""{ "name": "a", "kind": "number", "min": 1, "max": 3 }, { "name": "b", "kind": "number", "min": "a", "max": 9 }""")));
        Assert.NotNull(Validate(With("""{ "name": "t", "kind": "text", "min": 1, "from": "[1]" }""")).Diagnostics.FirstOrDefault(d => d.Severity == "warning"));
    }

    [Fact]
    public void A_number_range_wider_than_a_million_is_a_rule_error_not_a_hang()
    {
        var d = MinimalDefinition();
        d["actions"]![0]!["params"] = JsonNode.Parse("""[ { "name": "n", "kind": "number", "min": 0, "max": "5000000 + 0" } ]""");
        var game = Compile(d); // only a range written with plain numbers is caught when the game is validated
        var state = Start(game, 1);
        Assert.Contains("wider than", Rejection(game, state, "p1", "noop", new { n = 3 }));
    }

    [Fact]
    public void A_number_range_written_with_plain_numbers_and_wider_than_a_million_is_refused_when_validated()
    {
        var d = MinimalDefinition();
        d["actions"]![0]!["params"] = JsonNode.Parse("""[ { "name": "n", "kind": "number", "min": 0, "max": 5000000 } ]""");
        var result = Validate(d);
        Assert.False(result.IsValid);
        Assert.Contains(result.Diagnostics, x => x.Message.Contains("at most 1,000,000"));
    }

    [Fact]
    public void Plain_picks_still_normalize_as_before_and_input_kinds_survive_normalizing()
    {
        var plain = Validate(MinimalDefinition()).Normalized!.RootElement.GetRawText();
        Assert.DoesNotContain("\"kind\":\"pick\"", plain);
        foreach (var (name, sections, _) in InputGames.Finishable)
        {
            var first = Validate(Definition(sections)).Normalized!.RootElement.GetRawText();
            Assert.Equal(first, Validate(first).Normalized!.RootElement.GetRawText());
        }
    }

    [Fact]
    public void Random_bots_finish_every_input_game_without_dead_ends()
    {
        foreach (var (name, sections, players) in InputGames.Finishable)
        {
            var report = GameEngine.Simulate(Game(sections), players, 60, 11, CancellationToken.None);
            Assert.True(report is { DeadEnds: 0, LimitHits: 0, Completed: 60 } && report.RuleErrors.Count == 0,
                $"{name}: {report.Completed}/{report.Games} finished, {report.DeadEnds} dead ends, errors: {string.Join("; ", report.RuleErrors)}");
        }
    }
}
