using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Freezes the bundled examples in two sets of files.
/// <para><c>Golden/*.json</c> were written by the engine when <c>schemaVersion</c> was 1 and are never rewritten: each holds a
/// version 1 definition and the saved games made from it. They prove that a stored version 1 game still loads, looks and starts
/// exactly as it did, with its definition handed on byte for byte (format reference, 32).</para>
/// <para><c>Golden/v2/*.json</c> freeze the examples as the engine writes them now: the normalized definition, the starting state
/// (seed 7, two to four players) and seat 1's view. Set <c>ENGINE_GOLDEN_UPDATE=1</c> to rewrite these (only when a change is meant).</para>
/// </summary>
public class BackCompatGoldenTests
{
    private static string Dir([CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "Golden");
    private static readonly DateTimeOffset Start = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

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

    /// <summary>A state without the definition it carries: what is left must not depend on the version the definition is written in.</summary>
    private static string WithoutDefinition(JsonElement state)
    {
        var o = System.Text.Json.Nodes.JsonNode.Parse(state.GetRawText())!.AsObject();
        o.Remove("definition");
        return o.ToJsonString();
    }

    [Theory]
    [MemberData(nameof(Ids))]
    public void Example_is_unchanged(string id)
    {
        var actual = Build(id);
        var path = Path.Combine(Dir(), "v2", id + ".json");
        if (Environment.GetEnvironmentVariable("ENGINE_GOLDEN_UPDATE") == "1")
        {
            File.WriteAllText(path, actual);
            return;
        }
        Assert.True(File.Exists(path), $"No golden for '{id}'.");
        Assert.True(File.ReadAllText(path) == actual, $"Example '{id}' no longer matches its golden file.");
    }

    /// <summary>
    /// The version 1 files, as version 1 input. A saved game is loaded through the upgrade pass and must give seat 1 the same view
    /// byte for byte; a table started from it must be the saved state byte for byte, definition included (it is carried on as
    /// stored, never rewritten). The definition on its own is still a valid game, and a new table made from it differs from the
    /// saved one only in the definition it stores.
    /// </summary>
    [Theory]
    [MemberData(nameof(Ids))]
    public void Version_1_saved_game_loads_and_plays_the_same(string id)
    {
        using var golden = JsonDocument.Parse(File.ReadAllText(Path.Combine(Dir(), id + ".json")));
        var definition = golden.RootElement.GetProperty("normalized");
        Assert.Equal(1, definition.GetProperty("schemaVersion").GetInt32());
        var fresh = GameEngine.Validate(definition);
        Assert.True(fresh.IsValid, string.Join("; ", fresh.Diagnostics.Where(d => d.Severity == Diagnostic.Error).Select(d => $"{d.Path}: {d.Message}")));
        Assert.Equal(2, fresh.Normalized!.RootElement.GetProperty("schemaVersion").GetInt32());

        foreach (var table in golden.RootElement.GetProperty("tables").EnumerateArray())
        {
            var players = TestKit.Players(table.GetProperty("players").GetInt32());
            var saved = table.GetProperty("state");
            var game = GameEngine.LoadFromState(saved);

            using var view = GameEngine.Project(game, saved, "p1");
            Assert.True(table.GetProperty("view").GetRawText() == view.RootElement.GetRawText(), $"'{id}': the view of a version 1 saved game changed.");

            using var again = GameEngine.CreateInitialState(game, players, 7, Start);
            Assert.True(saved.GetRawText() == again.RootElement.GetRawText(), $"'{id}': a version 1 game no longer starts the same, or its stored definition was rewritten.");

            using var made = GameEngine.CreateInitialState(fresh.Game!, players, 7, Start);
            Assert.True(WithoutDefinition(saved) == WithoutDefinition(made.RootElement), $"'{id}': a table made from the upgraded definition differs from the version 1 one.");
            Assert.Equal(2, made.RootElement.GetProperty("definition").GetProperty("schemaVersion").GetInt32());
            using var madeView = GameEngine.Project(fresh.Game!, made.RootElement, "p1");
            Assert.True(table.GetProperty("view").GetRawText() == madeView.RootElement.GetRawText(), $"'{id}': the view of a table made from the upgraded definition changed.");
        }
    }

    /// <summary>Playing on from a version 1 saved game never rewrites the definition it carries.</summary>
    [Theory]
    [MemberData(nameof(Ids))]
    public void Version_1_definition_is_carried_on_as_stored(string id)
    {
        using var golden = JsonDocument.Parse(File.ReadAllText(Path.Combine(Dir(), id + ".json")));
        var table = golden.RootElement.GetProperty("tables")[0];
        var state = table.GetProperty("state").Clone();
        var stored = state.GetProperty("definition").GetRawText();
        var game = GameEngine.LoadFromState(state);
        var moves = 0;
        for (var step = 0; step < 12; step++)
        {
            var next = TestKit.Players(table.GetProperty("players").GetInt32())
                .SelectMany(p => GameEngine.GetLegalActions(game, state, p.Id).Where(a => a.Inputs is null or { Count: 0 }).Take(1).Select(a => (p.Id, Action: a)))
                .FirstOrDefault();
            if (next.Action is null) break;
            using var action = JsonDocument.Parse(JsonSerializer.Serialize(new { type = next.Action.Type, @params = next.Action.Params }));
            var result = GameEngine.Apply(game, state, next.Id, action.RootElement, Start.AddSeconds(step));
            if (result.NewState is null) break;
            state = result.NewState.RootElement.Clone();
            moves++;
            Assert.True(stored == state.GetProperty("definition").GetRawText(), $"'{id}': the stored definition was rewritten after {moves} move(s).");
            Assert.Same(game, GameEngine.LoadFromState(state));
        }
        Assert.True(moves > 0, $"'{id}': no move could be made, so nothing was checked.");
    }

    [Fact]
    public void Every_example_has_a_golden()
    {
        Assert.Equal(18, ExampleDefinitions.All.Count);
        foreach (var (id, _) in ExampleDefinitions.All)
        {
            Assert.True(File.Exists(Path.Combine(Dir(), id + ".json")), $"No version 1 golden for '{id}'.");
            Assert.True(File.Exists(Path.Combine(Dir(), "v2", id + ".json")), $"No golden for '{id}'.");
        }
    }
}
