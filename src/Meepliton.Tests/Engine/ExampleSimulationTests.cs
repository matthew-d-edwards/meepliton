using Meepliton.Engine;
using Xunit;
using Xunit.Abstractions;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

public class ExampleSimulationTests(ITestOutputHelper output)
{
    [Theory]
    [InlineData("crazy-eights", 2)]
    [InlineData("crazy-eights", 3)]
    [InlineData("crazy-eights", 5)]
    [InlineData("euchre", 4)]
    public void Simulated_games_finish_without_dead_ends_limit_hits_or_rule_errors(string example, int players)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        var report = GameEngine.Simulate(Example(example), players, 200, 2024, CancellationToken.None);
        output.WriteLine($"{example} x{players}: {sw.ElapsedMilliseconds} ms, avg actions {report.AverageActions:F1}, wins [{string.Join(",", report.WinsBySeat)}], draws {report.Draws}");

        Assert.Equal(200, report.Completed);
        Assert.Equal(0, report.DeadEnds);
        Assert.Equal(0, report.LimitHits);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(200, report.WinsBySeat.Sum() / (example == "euchre" ? 2 : 1) + report.Draws);
        Assert.NotEmpty(report.SampleLog);
        Assert.True(sw.Elapsed < TimeSpan.FromSeconds(10));
    }

    [Fact]
    public void Simulation_is_deterministic_for_a_seed()
    {
        var a = GameEngine.Simulate(Example("euchre"), 4, 20, 5, CancellationToken.None);
        var b = GameEngine.Simulate(Example("euchre"), 4, 20, 5, CancellationToken.None);
        Assert.Equal(a.AverageActions, b.AverageActions);
        Assert.Equal(a.WinsBySeat, b.WinsBySeat);
        Assert.Equal(a.SampleLog, b.SampleLog);
    }

    [Fact]
    public void Simulation_honours_cancellation_and_player_bounds()
    {
        using var cts = new CancellationTokenSource();
        cts.Cancel();
        Assert.Throws<OperationCanceledException>(() => GameEngine.Simulate(Example("euchre"), 4, 5, 1, cts.Token));
        Assert.Throws<ArgumentException>(() => GameEngine.Simulate(Example("euchre"), 3, 5, 1, CancellationToken.None));
    }

    [Fact]
    public void A_dead_end_is_reported()
    {
        // A game whose only action requires something that is never true.
        var d = MinimalDefinition();
        d["actions"]![0]!["require"] = System.Text.Json.Nodes.JsonNode.Parse("""[ { "when": "false", "message": "never" } ]""");
        var report = GameEngine.Simulate(Validate(d).Game!, 2, 4, 1, CancellationToken.None);
        Assert.Equal(4, report.DeadEnds);
        Assert.Equal(0, report.Completed);
    }

    [Fact]
    public void Rule_errors_are_collected_as_distinct_messages()
    {
        var d = MinimalDefinition();
        d["actions"]![0]!["effect"] = "log(str(1 / 0));";
        var report = GameEngine.Simulate(Validate(d).Game!, 1, 5, 1, CancellationToken.None);
        Assert.Single(report.RuleErrors);
        Assert.Contains("Division by zero", report.RuleErrors[0]);
    }

    [Fact]
    public void Examples_validate_cleanly_have_their_own_theme_and_end_through_a_standing_rule()
    {
        var themes = new List<string>();
        foreach (var (id, json) in ExampleDefinitions.All)
        {
            var result = Validate(json);
            Assert.True(result.IsValid, id);
            Assert.Empty(result.Diagnostics);
            var root = result.Normalized!.RootElement;
            themes.Add(root.GetProperty("style").GetProperty("theme").GetRawText());
            Assert.Contains(root.GetProperty("rules").EnumerateArray(), r => r.GetProperty("on").GetString() == "always");
        }
        Assert.Equal(themes.Count, themes.Distinct().Count());
    }
}
