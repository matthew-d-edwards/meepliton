using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary><c>stop()</c> leaves the ruleset it is in, keeping what that ruleset already changed.</summary>
public class StopTests
{
    private static int R(JsonDocument state) => GlobalVar(state, "r").GetInt32();

    /// <summary>Starts a game whose number <c>r</c> begins at 0, with one action <c>go</c> running <paramref name="effect"/>.</summary>
    private static (CompiledGame Game, JsonDocument State) Started(string effect, string setup = "", string sections = "")
    {
        var definition = WithSections($$"""
            "vars": [ { "id": "r", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["go"] } ],
            "actions": [ { "id": "go", "effect": {{JsonSerializer.Serialize(effect)}} } ]
            {{(sections.Length > 0 ? "," + sections : "")}}
            """);
        if (setup.Length > 0) definition["setup"] = setup;
        var game = Compile(definition);
        return (game, Start(game));
    }

    private static JsonDocument Go(string effect, string sections = "")
    {
        var (game, state) = Started(effect, sections: sections);
        var result = Do(game, ref state, "p1", "go");
        Assert.True(result.Accepted, result.Rejection);
        return state;
    }

    [Fact]
    public void Statements_after_stop_do_not_run_and_earlier_changes_are_kept() =>
        Assert.Equal(1, R(Go("r += 1; stop(); r += 10;")));

    [Fact]
    public void Stop_inside_if_leaves_the_whole_ruleset()
    {
        Assert.Equal(1, R(Go("if (r == 0) { r += 1; stop(); r += 10; } r += 100;")));
        Assert.Equal(1, R(Go("if (r != 0) { r += 10; } else { r += 1; stop(); } r += 100;")));
    }

    [Fact]
    public void Stop_inside_foreach_ends_the_loop_and_the_ruleset() =>
        Assert.Equal(2, R(Go("foreach (x in [1, 2, 3]) { r += 1; if (x == 2) { stop(); } } r += 100;")));

    [Fact]
    public void A_procedure_that_stops_returns_to_its_caller_which_carries_on() =>
        Assert.Equal(111, R(Go("early(); r += 10; early(); r += 100;",
            """ "procedures": [ { "id": "early", "body": "if (r == 0) { r += 1; stop(); } stop(); r += 1000;" } ] """)));

    [Fact]
    public void Stop_in_a_rule_leaves_only_that_rule()
    {
        var state = Go("r += 1;",
            """
            "rules": [
              { "id": "first", "on": "acted", "do": "r += 10; stop(); r += 1000;" },
              { "id": "second", "on": "acted", "do": "r += 100;" } ]
            """);
        Assert.Equal(111, R(state));
    }

    [Fact]
    public void Stop_in_setup_ends_setup_and_the_game_still_starts()
    {
        var (game, state) = Started("r += 1;", setup: "r = 5; stop(); r = 50;");
        Assert.Equal(5, R(state));
        Assert.Equal("main", Phase(state));
        Assert.True(Do(game, ref state, "p1", "go").Accepted);
        Assert.Equal(6, R(state));
    }

    [Fact]
    public void EndGame_then_stop_leaves_the_turn_where_it_was()
    {
        var state = Go("endGame([me]); stop(); current = next(current);");
        Assert.Equal("p1", Current(state));
        Assert.Equal("p1", state.RootElement.GetProperty("result").GetProperty("winners")[0].GetString());
    }

    [Fact]
    public void Stop_validates_and_survives_reading_and_printing()
    {
        var first = GameEngine.ParseText("if (x > 0) { stop(); }\nstop();", "script");
        Assert.True(first.IsValid, string.Join("; ", first.Diagnostics.Select(d => d.Message)));
        var printed = GameEngine.FormatText(first.Node!.RootElement, "script");
        Assert.Contains("stop();", printed);
        var second = GameEngine.ParseText(printed, "script");
        Assert.Equal(first.Node.RootElement.GetRawText(), second.Node!.RootElement.GetRawText());

        var written = WithSetup("stop();");
        written["setup"] = JsonNode.Parse(GameEngine.ParseText("stop();", "script").Node!.RootElement.GetRawText());
        Assert.True(Validate(written).IsValid);
        Assert.False(Validate(WithSetup("stop(1);")).IsValid);
    }
}
