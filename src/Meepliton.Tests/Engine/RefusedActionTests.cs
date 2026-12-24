using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 13.7: the view says which choices are refused, and why, without telling anything hidden.</summary>
public class RefusedActionTests
{
    private static CompiledGame Pairs(string require, int side = 3, string extra = "")
    {
        var d = WithSections($$"""
            "actions": [ { "id": "go", "label": "Go",
                "params": [ { "name": "to", "from": "range(1, {{side}})" } ],
                "require": [ { "when": "{{require}}", "message": "Too far." } ],
                "effect": "r = to;" }{{extra}} ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "go" ] } ]""");
        return Compile(d);
    }

    private static JsonElement[] Refused(CompiledGame game, JsonDocument state, string viewer)
    {
        using var view = GameEngine.Project(game, state.RootElement, viewer);
        return view.RootElement.TryGetProperty("refusedActions", out var list) ? list.EnumerateArray().Select(a => a.Clone()).ToArray() : [];
    }

    [Fact]
    public void A_refused_choice_is_listed_with_its_reason_for_the_viewer_who_may_act_only()
    {
        var game = Pairs("to < 3");
        using var state = Start(game);
        var refused = Assert.Single(Refused(game, state, "p1"));
        Assert.Equal("""{"type":"go","label":"Go","params":{"to":3},"paramLabels":{"to":"3"},"reason":"Too far."}""", refused.GetRawText());
        Assert.Empty(Refused(game, state, "p2"));
    }

    [Fact]
    public void The_key_is_absent_when_nothing_is_refused()
    {
        var game = Pairs("true");
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.False(view.RootElement.TryGetProperty("refusedActions", out _));
    }

    [Fact]
    public void The_refused_list_is_capped_and_does_not_mark_the_list_cut()
    {
        var game = Pairs("to == 1", side: 900);
        using var state = Start(game);
        Assert.Equal(500, Refused(game, state, "p1").Length);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.False(view.RootElement.TryGetProperty("legalActionsCut", out _));
    }

    [Fact]
    public void Refused_choices_do_not_count_as_moves_for_the_list_or_for_canAct()
    {
        var d = WithSections("""
            "actions": [
              { "id": "start", "require": [ { "when": "r == null", "message": "Started." } ], "effect": "r = 1;" },
              { "id": "go", "params": [ { "name": "to", "from": "range(1, 3)" } ], "require": [ { "when": "false", "message": "No." } ], "effect": "log(\"x\");" } ],
            "rules": [ { "id": "stuck", "on": "always", "if": "r == 1 and not canAct(current)", "do": "r = 2;" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "start", "go" ] } ]""");
        var game = Compile(d);
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "start").Rejection);
        Assert.Equal(2, GlobalVar(state, "r").GetInt32()); // canAct said no, though three choices are refused and listed
        Assert.Empty(GameEngine.GetLegalActions(game, state.RootElement, "p1"));
        Assert.Equal(4, Refused(game, state, "p1").Length);
    }

    /// <summary>Requirements that read the other player's hand, over shared words and over the hidden cards themselves.</summary>
    private static CompiledGame Secret()
    {
        var d = WithSections("""
            "zones": [
              { "id": "deck", "scope": "shared", "visibility": "hidden" },
              { "id": "hand", "scope": "player", "visibility": "owner" } ],
            "components": [ { "id": "cards", "zone": "deck", "product": { "word": ["ZEBRA", "YAK"] } } ],
            "actions": [
              { "id": "guess", "params": [ { "name": "word", "from": "[\"ZEBRA\", \"YAK\"]" } ],
                "require": [ { "when": "any(first(filter(players, q => q != me)).hand, c => c.word == word)", "message": "They do not hold it." } ],
                "effect": "r = word;" },
              { "id": "take", "params": [ { "name": "card", "from": "first(filter(players, q => q != me)).hand" } ],
                "require": [ { "when": "card.word == \"ZEBRA\"", "message": "Not the zebra." } ],
                "effect": "r = 1;" } ]
            """);
        d["setup"] = "foreach (p in players) { move(take(reverse(deck), 1), p.hand); }";
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "guess", "take" ] } ]""");
        return Compile(d);
    }

    [Fact]
    public void A_requirement_that_reads_a_hidden_card_gives_the_same_list_whatever_the_card_is()
    {
        var game = Secret();
        using var state = Start(game);
        using var swapped = Edit(state, s =>
        {
            var zones = s["zones"]!;
            var (a, b) = (zones["hand|p1"]!.DeepClone(), zones["hand|p2"]!.DeepClone());
            zones["hand|p1"] = b;
            zones["hand|p2"] = a;
        });
        // In one deal they hold the zebra, in the other the yak. Looking tells p1 neither: every word reads as "not held",
        // the word that is in fact held is left out (it is legal), and nothing is listed about the hidden cards.
        foreach (var (deal, legal) in new[] { (state, Legal(game, state)), (swapped, Legal(game, swapped)) })
        {
            var refused = Refused(game, deal, "p1");
            Assert.All(refused, a => Assert.Equal("guess", a.GetProperty("type").GetString()));
            Assert.All(refused, a => Assert.Equal("They do not hold it.", a.GetProperty("reason").GetString()));
            Assert.Equal(["YAK", "ZEBRA"], refused.Select(a => a.GetProperty("params").GetProperty("word").GetString()!).Concat(legal).Order());
        }

        static string[] Legal(CompiledGame game, JsonDocument state) => GameEngine.GetLegalActions(game, state.RootElement, "p1")
            .Where(a => a.Type == "guess").Select(a => a.Params["word"].GetString()!).ToArray();
    }

    [Fact]
    public void The_reason_is_the_line_that_fired_also_when_a_line_before_it_reads_a_hidden_pile()
    {
        var d = WithSections("""
            "zones": [ { "id": "sack", "scope": "shared", "visibility": "hidden" } ],
            "components": [ { "id": "crops", "zone": "sack", "product": { "word": ["BEAN", "PEA"] } } ],
            "actions": [ { "id": "go", "params": [ { "name": "to", "from": "range(1, 2)" } ],
              "require": [ { "when": "any(sack, c => c.word != null)", "message": "Sack is empty" }, { "when": "to != 1", "message": "Taken" } ],
              "effect": "r = to;" },
              { "id": "wait", "params": [ { "name": "to", "from": "range(1, 1)" } ],
              "require": [ { "when": "not any(sack, c => c.word != null)", "message": "Let it grow" } ], "effect": "r = to;" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "go", "wait" ] } ]""");
        var game = Compile(d);
        using var state = Start(game);
        Assert.Equal(["go 1 Taken", "wait 1 Let it grow"],
            Refused(game, state, "p1").Select(a => $"{a.GetProperty("type").GetString()} {a.GetProperty("params").GetProperty("to")} {a.GetProperty("reason").GetString()}"));
    }
}
