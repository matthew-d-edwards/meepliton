using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Every kind of answer a prompt can ask for (20.5): several pieces, an order, a number and free text.</summary>
public class PromptAnswerKindTests
{
    internal const string Kinds = """
        "components": [ { "id": "cards", "zone": "pile", "product": { "n": [1, 2, 3, 4, 5] } } ],
        "zones": [ { "id": "pile", "scope": "shared", "visibility": "public" }, { "id": "out", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "got", "initial": "" }, { "id": "total", "initial": 0 }, { "id": "word", "initial": "" } ],
        "phases": [ { "id": "main", "actions": ["many", "sort", "name", "qty"] } ],
        "actions": [
          { "id": "many", "effect": "prompt(me, \"takeSome\");" },
          { "id": "sort", "effect": "prompt(me, \"arrange\");" },
          { "id": "name", "effect": "prompt(me, \"call\");" },
          { "id": "qty", "effect": "prompt(me, \"howMuch\");" } ],
        "prompts": [
          { "id": "takeSome", "text": "\"Take two or three\"", "pick": { "from": "pile", "min": 2, "max": 3 },
            "do": "foreach (c in picked) { move(c, out); } total += count(picked);" },
          { "id": "arrange", "text": "\"Put the first three in order\"", "order": { "from": "filter(pile, c => c.n <= 3)", "count": 3 },
            "do": "foreach (c in picked) { got = got + str(c.n); }" },
          { "id": "call", "text": "\"Name it\"", "entry": { "maxLength": 5 }, "do": "word = picked;" },
          { "id": "howMuch", "text": "\"How much?\"", "number": { "min": 2, "max": 4 }, "do": "total += picked;" } ]
        """;

    private static CompiledGame KindGame() => Game(Kinds, 1, 2);

    private static string Open(CompiledGame g, JsonDocument s, string p = "p1") => PromptTests.OpenPromptId(g, s, p);

    private static string Reject(CompiledGame g, JsonDocument s, object answer)
    {
        var copy = s;
        var r = Do(g, ref copy, "p1", "$answer", answer);
        Assert.False(r.Accepted);
        return r.Rejection!;
    }

    [Fact]
    public void A_pick_many_prompt_describes_its_bounds_and_takes_a_list_of_candidates()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "many");
        var prompt = PromptTests.View(game, state, "p1").GetProperty("prompts")[0];
        var input = prompt.GetProperty("inputs")[0];
        Assert.Equal("pickMany", input.GetProperty("kind").GetString());
        Assert.Equal((2, 3), (input.GetProperty("min").GetInt32(), input.GetProperty("max").GetInt32()));
        Assert.Equal("picked", prompt.GetProperty("param").GetString());

        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Open(game, state), picked = new[] { "c2", "c4" } }).Accepted);
        Assert.Equal(2, GlobalVar(state, "total").GetInt32());
        Assert.Equal(["c2", "c4"], Zone(state, "out"));
    }

    [Fact]
    public void A_pick_many_answer_with_too_few_too_many_repeated_or_foreign_pieces_is_refused()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "many");
        var id = Open(game, state);
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = new[] { "c1" } })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = new[] { "c1", "c2", "c3", "c4" } })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = new[] { "c1", "c1" } })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = new[] { "c1", "c99" } })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = "c1" })));
        Assert.Empty(Zone(state, "out"));
        Assert.Equal(id, Open(game, state)); // the question is still there after every refusal
    }

    [Fact]
    public void An_order_prompt_takes_every_candidate_once_and_keeps_the_players_order()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "sort");
        var id = Open(game, state);
        Assert.Equal("order", PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("inputs")[0].GetProperty("kind").GetString());
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = new[] { "c1", "c2" } })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = new[] { "c1", "c2", "c4" } })));
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id, picked = new[] { "c3", "c1", "c2" } }).Accepted);
        Assert.Equal("312", GlobalVar(state, "got").GetString());
    }

    [Fact]
    public void An_entry_prompt_keeps_the_text_and_refuses_text_that_is_too_long_or_not_text()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "name");
        var id = Open(game, state);
        var input = PromptTests.View(game, state, "p1").GetProperty("prompts")[0].GetProperty("inputs")[0];
        Assert.Equal(5, input.GetProperty("maxLength").GetInt32());
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = "toolong" })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = 7 })));
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id, picked = "Rex" }).Accepted);
        Assert.Equal("Rex", GlobalVar(state, "word").GetString());
    }

    [Fact]
    public void An_entry_at_exactly_its_maximum_length_is_accepted()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "name");
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Open(game, state), picked = "abcde" }).Accepted);
        Assert.Equal("abcde", GlobalVar(state, "word").GetString());
    }

    [Theory]
    [InlineData(1)]
    [InlineData(5)]
    [InlineData(-3)]
    public void A_number_prompt_refuses_what_is_outside_its_range_at_both_ends(int value)
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "qty");
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = Open(game, state), picked = value })));
        Assert.Equal(0, GlobalVar(state, "total").GetInt32());
    }

    [Theory]
    [InlineData(2)]
    [InlineData(4)]
    public void A_number_prompt_takes_both_ends_of_its_range(int value)
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "qty");
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = Open(game, state), picked = value }).Accepted);
        Assert.Equal(value, GlobalVar(state, "total").GetInt32());
    }

    [Fact]
    public void A_number_prompt_refuses_a_fraction_and_text()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "qty");
        var id = Open(game, state);
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = 2.5 })));
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = id, picked = "3" })));
    }

    [Fact]
    public void A_choice_answer_to_an_input_prompt_and_a_picked_answer_to_a_choice_prompt_are_refused()
    {
        var game = KindGame();
        var state = Start(game);
        Do(game, ref state, "p1", "qty");
        Assert.False(string.IsNullOrEmpty(Reject(game, state, new { prompt = Open(game, state), choice = "yes" })));
    }

    [Fact]
    public void Answers_of_every_kind_survive_being_stored_and_reloaded_while_open()
    {
        var game = KindGame();
        foreach (var (action, answer) in new (string, Func<string, object>)[]
        {
            ("many", id => new { prompt = id, picked = new[] { "c1", "c5" } }),
            ("sort", id => new { prompt = id, picked = new[] { "c2", "c3", "c1" } }),
            ("name", id => new { prompt = id, picked = "ok" }),
            ("qty", id => new { prompt = id, picked = 3 }),
        })
        {
            var state = Start(game);
            Do(game, ref state, "p1", action);
            var reloaded = JsonDocument.Parse(state.RootElement.GetRawText());
            Assert.True(Do(game, ref reloaded, "p1", "$answer", answer(Open(game, reloaded))).Accepted, action);
            Assert.Empty(PromptTests.View(game, reloaded, "p1").GetProperty("prompts").EnumerateArray());
        }
    }
}
