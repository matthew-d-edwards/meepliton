using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Freezes the bundled examples in <c>Golden/*.json</c>: the normalized definition, the starting state (seed 7, two to four
/// players) and seat 1's view, as the engine writes them. Set <c>ENGINE_GOLDEN_UPDATE=1</c> to rewrite them (only when a change is meant).
/// </summary>
public class BackCompatGoldenTests
{
    private static string Dir([CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "Golden");
    private static readonly DateTimeOffset Start = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    public static IEnumerable<object[]> Ids() => ExampleDefinitions.All.Select(e => new object[] { e.Id });

    private static string Frozen(string id) => Path.Combine(Dir(), id + ".json");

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
            using var state = GameEngine.CreateInitialState(game, TestKit.Players(n), 7, Start);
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
        var path = Frozen(id);
        if (Environment.GetEnvironmentVariable("ENGINE_GOLDEN_UPDATE") == "1")
        {
            File.WriteAllText(path, actual);
            return;
        }
        Assert.True(File.Exists(path), $"No golden for '{id}'.");
        Assert.True(File.ReadAllText(path) == actual, $"Example '{id}' no longer matches its golden file.");
    }

    /// <summary>Playing on from a saved game never rewrites the definition it carries.</summary>
    [Theory]
    [MemberData(nameof(Ids))]
    public void A_definition_is_carried_on_as_stored(string id)
    {
        using var golden = JsonDocument.Parse(File.ReadAllText(Frozen(id)));
        var table = golden.RootElement.GetProperty("tables")[0];
        var state = table.GetProperty("state").Clone();
        var stored = state.GetProperty("definition").GetRawText();
        var game = GameEngine.LoadFromState(state);
        var moves = 0;
        var opensWithAChoice = false; // every opening move asks for a value (a sealed bid, say): this walk has nothing to play
        for (var step = 0; step < 12; step++)
        {
            var next = TestKit.Players(table.GetProperty("players").GetInt32())
                .SelectMany(p => GameEngine.GetLegalActions(game, state, p.Id).Where(a => a.Inputs is null or { Count: 0 }).Take(1).Select(a => (p.Id, Action: a)))
                .FirstOrDefault();
            if (next.Action is null) { opensWithAChoice = step == 0; break; }
            using var action = JsonDocument.Parse(JsonSerializer.Serialize(new { type = next.Action.Type, @params = next.Action.Params }));
            var result = GameEngine.Apply(game, state, next.Id, action.RootElement, Start.AddSeconds(step));
            if (result.NewState is null) break;
            state = result.NewState.RootElement.Clone();
            moves++;
            Assert.True(stored == state.GetProperty("definition").GetRawText(), $"'{id}': the stored definition was rewritten after {moves} move(s).");
            Assert.Same(game, GameEngine.LoadFromState(state));
        }
        Assert.True(moves > 0 || opensWithAChoice, $"'{id}': no move could be made, so nothing was checked.");
    }

    [Fact]
    public void Every_example_has_a_golden()
    {
        Assert.Equal(ExampleDefinitions.All.Select(e => e.Id).Order(),
            Directory.GetFiles(Dir(), "*.json").Select(Path.GetFileNameWithoutExtension).Order());
    }
}
