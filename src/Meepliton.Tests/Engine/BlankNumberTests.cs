using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>A number left blank is passed over by highest, lowest and total; a rule error names its statement.</summary>
public class BlankNumberTests
{
    private static ApplyResult Run(string effect)
    {
        var definition = """
            { "schemaVersion": 5, "meta": { "name": "T", "minPlayers": 2, "maxPlayers": 2 },
              "vars": [ { "id": "n", "type": "number", "initial": 0 } ],
              "zones": [],
              "phases": [ { "id": "play", "active": "current", "actions": ["go"] } ],
              "actions": [ { "id": "go", "effect": "EFFECT" } ] }
            """.Replace("EFFECT", effect);
        var game = Compile(definition);
        using var state = Start(game);
        return GameEngine.Apply(game, state.RootElement, "p1", Action("go"));
    }

    [Theory]
    [InlineData("max([null, 3, null])", 3)]
    [InlineData("min([null, 3, 5])", 3)]
    [InlineData("sum([null, 3, 5])", 8)]
    [InlineData("sum([1, 2], x => x == 1 ? null : x)", 2)]
    [InlineData("maxBy([1, 2, 3], x => x == 3 ? null : x)", 2)]
    [InlineData("minBy([1, 2, 3], x => x == 1 ? null : x)", 2)]
    [InlineData("first(sortBy([1, 2, 3], x => x == 1 ? null : 0 - x))", 3)]
    [InlineData("last(sortBy([1, 2, 3], x => x == 1 ? null : x))", 1)]
    public void A_blank_is_passed_over(string expression, int expected)
    {
        var r = Run($"n = {expression};");
        Assert.True(r.NewState is not null, r.Rejection);
        Assert.Contains($"\"n\":{expected}", r.NewState!.RootElement.GetRawText().Replace(" ", ""));
    }

    [Theory]
    [InlineData("max([null, null])")]
    [InlineData("min([])")]
    [InlineData("maxBy([1], x => null)")]
    public void Nothing_left_gives_nothing(string expression)
    {
        var r = Run($"if ({expression} == null) {{ n = 1; }}");
        Assert.True(r.NewState is not null, r.Rejection);
        Assert.Contains("\"n\":1", r.NewState!.RootElement.GetRawText().Replace(" ", ""));
    }

    [Fact]
    public void A_rule_error_names_the_statement_it_came_from() =>
        Assert.Equal("Rule error: Division by zero. (action 'go', line 2)", Run("n = 1; n = 1 / 0;").Rejection);
}
