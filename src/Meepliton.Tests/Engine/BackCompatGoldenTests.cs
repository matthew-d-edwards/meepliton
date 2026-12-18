using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Freezes the bundled examples in one set of files for each <c>schemaVersion</c>.
/// <para><c>Golden/*.json</c> (version 1) and <c>Golden/v2</c> to <c>Golden/v4</c> were written by the engine when
/// that was its version and are never rewritten: each holds a definition of that version and the saved games made from it. They
/// prove that a stored game of an older version still loads, looks and starts exactly as it did, with its definition handed on
/// byte for byte (format reference, 32). The version 3 and 4 files also hold rule text in the spelling the next version folded away (34.1, 35).</para>
/// <para><c>Golden/v5/*.json</c> freeze the examples as the engine writes them now: the normalized definition, the starting state
/// (seed 7, two to four players) and seat 1's view. Set <c>ENGINE_GOLDEN_UPDATE=1</c> to rewrite these (only when a change is meant).</para>
/// </summary>
public class BackCompatGoldenTests
{
    private static string Dir([CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "Golden");
    private static readonly DateTimeOffset Start = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    private const int Current = GameEngine.SchemaVersion;

    /// <summary>Examples written after version 1: the first version each was frozen in (there is no older file to keep).</summary>
    private static readonly Dictionary<string, int> FirstFrozen = new() { ["cut-and-carry"] = 3, ["fenlight"] = 3 };

    private static int FirstVersion(string id) => FirstFrozen.GetValueOrDefault(id, 1);

    public static IEnumerable<object[]> Ids() => ExampleDefinitions.All.Select(e => new object[] { e.Id });

    /// <summary>Every example in every older version it was frozen in.</summary>
    public static IEnumerable<object[]> Stored() =>
        from e in ExampleDefinitions.All from version in Enumerable.Range(FirstVersion(e.Id), Current - FirstVersion(e.Id)) select new object[] { e.Id, version };

    private static string Frozen(string id, int version) => Path.Combine(Dir(), version == 1 ? "" : "v" + version, id + ".json");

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
        var path = Frozen(id, Current);
        if (Environment.GetEnvironmentVariable("ENGINE_GOLDEN_UPDATE") == "1")
        {
            File.WriteAllText(path, actual);
            return;
        }
        Assert.True(File.Exists(path), $"No golden for '{id}'.");
        Assert.True(File.ReadAllText(path) == actual, $"Example '{id}' no longer matches its golden file.");
    }

    /// <summary>
    /// The files of an older version, as input of that version. A saved game is loaded through the upgrade pass and must give seat 1 the same view
    /// byte for byte; a table started from it must be the saved state byte for byte, definition included (it is carried on as
    /// stored, never rewritten). The definition on its own is still a valid game, and a new table made from it differs from the
    /// saved one only in the definition it stores.
    /// </summary>
    [Theory]
    [MemberData(nameof(Stored))]
    public void An_older_saved_game_loads_and_plays_the_same(string id, int version)
    {
        using var golden = JsonDocument.Parse(File.ReadAllText(Frozen(id, version)));
        var definition = golden.RootElement.GetProperty("normalized");
        Assert.Equal(version, definition.GetProperty("schemaVersion").GetInt32());
        var fresh = GameEngine.Validate(definition);
        Assert.True(fresh.IsValid, string.Join("; ", fresh.Diagnostics.Where(d => d.Severity == Diagnostic.Error).Select(d => $"{d.Path}: {d.Message}")));
        Assert.Equal(Current, fresh.Normalized!.RootElement.GetProperty("schemaVersion").GetInt32());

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
            Assert.Equal(Current, made.RootElement.GetProperty("definition").GetProperty("schemaVersion").GetInt32());
            using var madeView = GameEngine.Project(fresh.Game!, made.RootElement, "p1");
            Assert.True(table.GetProperty("view").GetRawText() == madeView.RootElement.GetRawText(), $"'{id}': the view of a table made from the upgraded definition changed.");
        }
    }

    /// <summary>Playing on from a saved game of an older version never rewrites the definition it carries.</summary>
    [Theory]
    [MemberData(nameof(Stored))]
    public void An_older_definition_is_carried_on_as_stored(string id, int version)
    {
        using var golden = JsonDocument.Parse(File.ReadAllText(Frozen(id, version)));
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
        // the current goldens are the examples, no more and no fewer
        Assert.Equal(ExampleDefinitions.All.Select(e => e.Id).Order(),
            Directory.GetFiles(Path.GetDirectoryName(Frozen("any", Current))!, "*.json").Select(Path.GetFileNameWithoutExtension).Order());
        foreach (var (id, _) in ExampleDefinitions.All)
        {
            for (var version = FirstVersion(id); version <= Current; version++)
                Assert.True(File.Exists(Frozen(id, version)), $"No version {version} golden for '{id}'.");
        }
    }
}
