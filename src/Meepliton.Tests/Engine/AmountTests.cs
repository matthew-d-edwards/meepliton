using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 30: choosing how many of each kind, and moving amounts of pieces by kind.</summary>
public class AmountTests
{
    private static CompiledGame Freight() => Compile(FreightGame.Definition("\"undo\": \"turn\""));

    private static JsonElement View(CompiledGame g, JsonDocument s, string p) => PromptTests.View(g, s, p);

    [Fact]
    public void Tally_counts_by_key_and_kindsOf_lists_the_kinds_in_definition_order()
    {
        var d = FreightGame.Definition();
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "r", "initial": null }"""));
        d["setup"] = d["setup"]!.GetValue<string>() + " r = [kindsOf(\"goods\", \"kind\"), get(tally(first(players).hand, c => c.kind), \"clay\"), count(keys(tally(supply, c => c.n))), hasAmounts(first(players).hand, tally(first(players).hand, c => c.kind), \"kind\"), hasAmounts(first(players).hand, put(tally([], x => x), \"wood\", 3), \"kind\"), hasAmounts(supply, put(tally([], x => x), \"goods\", 18))];";
        var game = Compile(d);
        using var state = Start(game);
        Assert.Equal("[[\"wood\",\"clay\",\"reed\"],2,6,true,false,true]", GlobalVar(state, "r").GetRawText());
    }

    [Fact]
    public void Everybody_starts_with_two_of_each_kind()
    {
        var game = Freight();
        using var state = Start(game, 4);
        foreach (var p in new[] { "p1", "p2", "p3", "p4" }) Assert.Equal((2, 2, 2), FreightGame.Hand(game, state, p));
        Assert.Equal(6, Zone(state, "supply").Length);
    }

    [Fact]
    public void Amounts_are_sent_as_a_plain_object_and_kinds_left_out_count_as_none()
    {
        var game = Freight();
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~ab", pay = new { wood = 1, reed = 1 } }).Rejection);
        Assert.Equal((1, 2, 1), FreightGame.Hand(game, state, "p1"));
        Assert.Equal(2, Zone(state, "bank").Length);
        Assert.Equal("p1", state.RootElement.GetProperty("places").GetProperty("map@~ab").GetProperty("owner").GetString());
    }

    public static TheoryData<string, string> BadAmounts => new()
    {
        { """{ "wood": 1 }""", "'Payment' must add up to exactly 2." },
        { """{ "wood": 2, "clay": 1 }""", "'Payment' must add up to exactly 2." },
        { """{ "wood": 3, "clay": -1 }""", "'Payment' takes from 0 to 2 of 'wood'." },
        { """{ "gold": 2 }""", "'gold' is not one of the kinds of 'Payment'." },
        { """{ "wood": "two" }""", "The amount of 'wood' must be a whole number." },
        { """[ "wood", "wood" ]""", "Give an amount for each kind of 'Payment', like { \"wood\": 2 }." },
        { "2", "Give an amount for each kind of 'Payment', like { \"wood\": 2 }." },
    };

    [Theory]
    [MemberData(nameof(BadAmounts))]
    public void Amounts_outside_the_limits_are_refused_with_the_reason(string pay, string reason)
    {
        var game = Freight();
        var state = Start(game);
        var action = JsonDocument.Parse($$"""{ "type": "build", "params": { "track": "map@~ab", "pay": {{pay}} } }""").RootElement;
        var result = GameEngine.Apply(game, state.RootElement, "p1", action);
        Assert.Equal(reason, result.Rejection);
    }

    [Fact]
    public void The_view_gives_each_kind_with_its_own_range_and_the_range_of_the_total()
    {
        var game = Freight();
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~ab", pay = new { wood = 2 } }).Rejection);
        var build = View(game, state, "p1").GetProperty("legalActions").EnumerateArray().First(a => a.GetProperty("type").GetString() == "build");
        Assert.Equal("""
            {"name":"pay","label":"Payment","kind":"amounts","candidates":[{"value":"wood","label":"wood","min":0,"max":0},{"value":"clay","label":"clay","min":0,"max":2},{"value":"reed","label":"reed","min":0,"max":2}],"min":2,"max":2}
            """.Trim(), build.GetProperty("inputs")[0].GetRawText());
    }

    [Fact]
    public void An_action_is_not_offered_when_no_amounts_can_pass()
    {
        var game = Freight();
        var state = Start(game);
        foreach (var (track, pay) in new[] { ("ab", (object)new { wood = 2 }), ("bc", new { clay = 2 }), ("cd", new { reed = 1, clay = 0, wood = 0 }) })
        {
            var result = Do(game, ref state, "p1", "build", new { track = "map@~" + track, pay });
            if (track == "cd") Assert.Equal("'Payment' must add up to exactly 2.", result.Rejection);
            else Assert.Null(result.Rejection);
        }
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~cd", pay = new { reed = 2 } }).Rejection);
        // an empty hand: nothing adds up to two
        Assert.DoesNotContain("build", PromptTests.LegalTypes(game, state, "p1"));
        Assert.Equal("There is nothing to choose for 'Payment'.", Do(game, ref state, "p1", "build", new { track = "map@~be", pay = new { reed = 2 } }).Rejection);
    }

    [Fact]
    public void Paying_from_your_own_hand_can_be_taken_back()
    {
        var game = Freight();
        var state = Start(game);
        var before = Zone(state, "hand|p1");
        Assert.Null(Do(game, ref state, "p1", "build", new { track = "map@~ab", pay = new { wood = 1, clay = 1 } }).Rejection);
        Assert.True(View(game, state, "p1").GetProperty("undo").GetProperty("available").GetBoolean());
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Equal(before, Zone(state, "hand|p1"));
        Assert.Empty(Zone(state, "bank"));
    }

    [Fact]
    public void MoveAmounts_takes_the_lowest_pieces_first_and_moves_nothing_when_there_are_too_few()
    {
        var d = FreightGame.Definition();
        d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "grab", "params": [ { "name": "n", "kind": "number", "min": 1, "max": 9 } ], "effect": "moveAmounts(me.hand, bank, put(put(tally([], x => x), \"wood\", 1), \"clay\", n), \"kind\");" }"""));
        d["phases"]![0]!["actions"]!.AsArray().Add("grab");
        var game = Compile(d);
        var state = Start(game);
        var hand = Zone(state, "hand|p1");
        var result = Do(game, ref state, "p1", "grab", new { n = 3 });
        Assert.Contains("moveAmounts(): the place does not hold those amounts.", result.Rejection);
        Assert.Equal(hand, Zone(state, "hand|p1"));

        Assert.Null(Do(game, ref state, "p1", "grab", new { n = 1 }).Rejection);
        var firstWood = hand.First(id => FreightGame.KindOf(state, id) == "wood");
        var firstClay = hand.First(id => FreightGame.KindOf(state, id) == "clay");
        Assert.Equal(new[] { firstWood, firstClay }.OrderBy(x => Array.IndexOf(hand, x)), Zone(state, "bank"));
    }

    [Fact]
    public void The_normalized_form_keeps_the_amount_slots_in_a_fixed_order_and_loads_again_to_the_same_thing()
    {
        var first = Validate(FreightGame.Definition());
        Assert.True(first.IsValid, string.Join("; ", first.Diagnostics.Select(d => d.Message)));
        var pay = first.Normalized!.RootElement.GetProperty("actions")[0].GetProperty("params")[1];
        Assert.Equal(["name", "label", "kind", "from", "min", "max", "each"], pay.EnumerateObject().Select(p => p.Name));
        Assert.Equal(["max"], pay.GetProperty("each").EnumerateObject().Select(p => p.Name));
        Assert.Equal(2, pay.GetProperty("max").GetInt32());
        var second = Validate(first.Normalized.RootElement.GetRawText());
        Assert.Equal(first.Normalized.RootElement.GetRawText(), second.Normalized!.RootElement.GetRawText());
        Assert.Equal(first.Game!.ContentHash, second.Game!.ContentHash);
    }

    [Fact]
    public void The_validator_explains_badly_written_amounts()
    {
        JsonObject With(string param)
        {
            var d = FreightGame.Definition();
            d["actions"]![0]!["params"]![1] = JsonNode.Parse(param);
            return d;
        }
        Assert.Equal("actions[0].params[1].from: 'from' is required.",
            Diagnose(With("""{ "name": "pay", "kind": "amounts", "max": 2 }""")));
        Assert.Equal("actions[0].params[1]: An 'amounts' parameter needs an 'each' (the most of one kind) or a 'max' (the most they may add up to).",
            Diagnose(With("""{ "name": "pay", "kind": "amounts", "from": "[\"wood\"]" }""")));
        Assert.Equal("actions[0].params[1].each: 'each' only applies to an 'amounts' parameter and is ignored.",
            Diagnose(With("""{ "name": "pay", "from": "supply", "each": 3 }"""), "warning"));
        // the least of a kind, and one number for every kind
        Assert.True(Validate(With("""{ "name": "pay", "kind": "amounts", "from": "[\"wood\", \"clay\"]", "each": { "min": "k => k == \"wood\" ? 1 : 0", "max": 3 }, "max": 4 }""")).IsValid);
    }

    [Fact]
    public void A_question_can_ask_for_amounts()
    {
        var d = FreightGame.Definition();
        d["prompts"] = JsonNode.Parse("""
            [ { "id": "toll", "text": "\"Pay a toll of one.\"", "amounts": { "from": "kindsOf(\"goods\", \"kind\")", "each": "k => countWhere(me.hand, c => c.kind == k)", "min": 1, "max": 1 },
                "do": "moveAmounts(me.hand, bank, picked, \"kind\");" } ]
            """);
        d["actions"]![5]!["effect"] = "prompt(me, \"toll\");";
        var game = Compile(d);
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "pass").Rejection);
        var asked = View(game, state, "p1").GetProperty("prompts")[0];
        var input = asked.GetProperty("inputs")[0];
        Assert.Equal("amounts", input.GetProperty("kind").GetString());
        Assert.Equal(3, input.GetProperty("candidates").GetArrayLength());
        Assert.Equal(1, input.GetProperty("max").GetInt32());
        var id = asked.GetProperty("id").GetString();
        Assert.Equal("'picked' must add up to exactly 1.", Do(game, ref state, "p1", "$answer", new { prompt = id, picked = new { clay = 2 } }).Rejection?.Replace("'Pay a toll of one.'", "'picked'"));
        Assert.Null(Do(game, ref state, "p1", "$answer", new { prompt = id, picked = new { clay = 1 } }).Rejection);
        Assert.Equal((2, 1, 2), FreightGame.Hand(game, state, "p1"));
    }
}
