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
        foreach (var (id, json) in ExampleDefinitions.Games)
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

    private static System.Text.Json.JsonElement[] Expansion(string id) =>
        [System.Text.Json.JsonDocument.Parse(ExampleDefinitions.Expansions.Single(e => e.Id == id).Json).RootElement];

    private static System.Text.Json.JsonElement Json(string text) => System.Text.Json.JsonDocument.Parse(text).RootElement;

    [Fact]
    public void The_option_driven_example_validates_under_every_setting_and_runs_clean_at_every_player_count()
    {
        var json = ExampleJson("pig-your-way");
        var result = Validate(json);
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => d.Message)));
        Assert.Empty(result.Diagnostics);

        foreach (var options in new[] { "{}", """{ "target": 30, "dice": "two", "gamble": true }""", """{ "dice": "two" }""", """{ "target": 150, "gamble": true }""" })
            for (var players = 2; players <= 5; players++)
            {
                var report = GameEngine.Simulate(Json(json), [], Json(options), players, 200, 11, CancellationToken.None);
                output.WriteLine($"pig-your-way {options} x{players}: avg {report.AverageActions:F1}, wins [{string.Join(",", report.WinsBySeat)}]");
                Assert.Equal(200, report.Completed);
                Assert.Equal(0, report.DeadEnds + report.LimitHits);
                Assert.Empty(report.RuleErrors);
            }
    }

    [Fact]
    public void The_options_change_what_the_table_plays()
    {
        var json = Json(ExampleJson("pig-your-way"));
        string[] Actions(string options) => GameEngine.Resolve(json, [], Json(options), 2).Normalized!.RootElement
            .GetProperty("phases")[0].GetProperty("actions").EnumerateArray().Select(x => x.GetString()!).ToArray();
        Assert.Equal(["roll", "hold"], Actions("{}"));
        Assert.Equal(["rollTwo", "hold", "gamble"], Actions("""{ "dice": "two", "gamble": true }"""));
        var two = GameEngine.Resolve(json, [], Json("""{ "dice": "two" }"""), 2).Game!;
        using var s = Start(two, 2);
        Assert.Equal(2, Zone(s, "table").Length);
    }

    [Fact]
    public void The_expansion_example_extends_an_example_and_runs_clean_with_it_at_every_player_count()
    {
        var (id, expansionJson, baseId) = Assert.Single(ExampleDefinitions.Expansions);
        Assert.Equal("example-pig", baseId);
        var baseJson = Json(ExampleJson(baseId["example-".Length..]));

        var pair = GameEngine.Validate(baseJson, Expansion(id), baseId);
        Assert.True(pair.IsValid, string.Join("; ", pair.Diagnostics.Select(d => d.Message)));
        Assert.Empty(pair.Diagnostics);
        Assert.False(Validate(expansionJson).IsValid); // an expansion is not a game of its own

        var merged = GameEngine.Merge(baseJson, Expansion(id), default, baseId).Definition!.RootElement;
        Assert.DoesNotContain(merged.GetProperty("rules").EnumerateArray(), r => r.GetProperty("id").GetString() == "fifty");
        Assert.Contains(merged.GetProperty("rules").EnumerateArray(), r => r.GetProperty("id").GetString() == "coinRush");
        Assert.Equal(["die", "coin"], merged.GetProperty("components").EnumerateArray().Select(c => c.GetProperty("id").GetString()));

        for (var players = 2; players <= 6; players++)
        {
            var plain = GameEngine.Simulate(baseJson, [], default, Math.Min(players, 6), 200, 5, CancellationToken.None);
            var withIt = GameEngine.Simulate(baseJson, Expansion(id), default, players, 200, 5, CancellationToken.None, baseId);
            output.WriteLine($"pig x{players}: avg {plain.AverageActions:F1}; with coin rush: avg {withIt.AverageActions:F1}");
            Assert.Equal(200, plain.Completed);
            Assert.Equal(200, withIt.Completed);
            Assert.Equal(0, withIt.DeadEnds + withIt.LimitHits);
            Assert.Empty(withIt.RuleErrors);
        }
    }
}
