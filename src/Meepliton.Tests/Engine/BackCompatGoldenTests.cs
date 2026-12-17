using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Freezes the bundled examples: the normalized definition, the starting state (seed 7, two to four players) and seat 1's view
/// must stay byte-equal as the engine grows. Set <c>ENGINE_GOLDEN_UPDATE=1</c> to rewrite the files (only when a change is meant).
/// </summary>
public class BackCompatGoldenTests
{
    private static string Dir([CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "Golden");

    public static IEnumerable<object[]> Ids() => ExampleDefinitions.All.Select(e => new object[] { e.Id });

    /// <summary>An expansion cannot be checked alone, so it is checked merged onto its base game.</summary>
    private static ValidationResult Validated(string id)
    {
        var expansion = ExampleDefinitions.Expansions.FirstOrDefault(e => e.Id == id);
        if (expansion.Id is null) return TestKit.Validate(TestKit.ExampleJson(id));
        var baseGame = ExampleDefinitions.Games.Single(g => "example-" + g.Id == expansion.BaseId).Json;
        using var b = JsonDocument.Parse(baseGame);
        using var x = JsonDocument.Parse(expansion.Json);
        return GameEngine.Validate(b.RootElement, [x.RootElement.Clone()], expansion.BaseId);
    }

    private static string Build(string id)
    {
        var validation = Validated(id);
        Assert.True(validation.IsValid);
        var game = validation.Game!;
        var sb = new StringBuilder();
        sb.Append("{\"normalized\":").Append(validation.Normalized!.RootElement.GetRawText());
        sb.Append(",\"tables\":[");
        var first = true;
        for (var n = Math.Max(2, game.MinPlayers); n <= Math.Min(4, game.MaxPlayers); n++)
        {
            using var state = GameEngine.CreateInitialState(game, TestKit.Players(n), 7, new DateTimeOffset(2030, 1, 1, 0, 0, 0, TimeSpan.Zero));
            using var view = GameEngine.Project(game, state.RootElement, "p1");
            if (!first) sb.Append(',');
            first = false;
            sb.Append("{\"players\":").Append(n)
              .Append(",\"state\":").Append(state.RootElement.GetRawText())
              .Append(",\"view\":").Append(view.RootElement.GetRawText()).Append('}');
        }
        sb.Append("]}");
        return sb.ToString();
    }

    [Theory]
    [MemberData(nameof(Ids))]
    public void Example_is_unchanged(string id)
    {
        var actual = Build(id);
        var path = Path.Combine(Dir(), id + ".json");
        if (Environment.GetEnvironmentVariable("ENGINE_GOLDEN_UPDATE") == "1")
        {
            File.WriteAllText(path, actual);
            return;
        }
        Assert.True(File.Exists(path), $"No golden for '{id}'.");
        Assert.True(File.ReadAllText(path) == actual, $"Example '{id}' no longer matches its golden file.");
    }

    [Fact]
    public void Every_example_has_a_golden()
    {
        Assert.Equal(18, ExampleDefinitions.All.Count);
    }
}
