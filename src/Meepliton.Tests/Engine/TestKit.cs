using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>Shared helpers for engine tests: example loading, tiny definitions and state editing.</summary>
internal static class TestKit
{
    private static readonly Dictionary<string, CompiledGame> Games = [];

    public static List<EnginePlayer> Players(int n) =>
        Enumerable.Range(1, n).Select(i => new EnginePlayer($"p{i}", $"Player {i}", i - 1)).ToList();

    public static CompiledGame Example(string id)
    {
        lock (Games)
        {
            if (Games.TryGetValue(id, out var g)) return g;
            var json = ExampleDefinitions.All.Single(e => e.Id == id).Json;
            using var doc = JsonDocument.Parse(json);
            return Games[id] = GameEngine.Compile(doc.RootElement);
        }
    }

    public static string ExampleJson(string id) => ExampleDefinitions.All.Single(e => e.Id == id).Json;

    public static ValidationResult Validate(JsonNode definition)
    {
        using var doc = JsonDocument.Parse(definition.ToJsonString());
        return GameEngine.Validate(doc.RootElement);
    }

    public static ValidationResult Validate(string json)
    {
        using var doc = JsonDocument.Parse(json);
        return GameEngine.Validate(doc.RootElement);
    }

    /// <summary>A small valid definition to build on, in the version and spelling the engine writes: one zone, one variable <c>r</c>, one no-op action.</summary>
    public static JsonObject MinimalDefinition() => JsonNode.Parse($$"""
        {
          "schemaVersion": {{GameEngine.SchemaVersion}},
          "meta": { "name": "Test", "minPlayers": 1, "maxPlayers": 4 },
          "components": [ { "id": "things", "zone": "box", "product": { "n": [1, 2, 3] } } ],
          "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
          "vars": [ { "id": "r", "scope": "shared", "initial": null } ],
          "phases": [ { "id": "main", "actions": ["noop"] } ],
          "actions": [ { "id": "noop", "effect": "log(\"x\");" } ]
        }
        """)!.AsObject();

    /// <summary>The same definition as <c>schemaVersion</c> 1 wrote it (a "global" value), for tests about the upgrade.</summary>
    public static JsonObject MinimalDefinitionV1()
    {
        var d = MinimalDefinition();
        d["schemaVersion"] = 1;
        d["vars"]![0]!["scope"] = "global";
        return d;
    }

    public static JsonObject WithSetup(string setup)
    {
        var d = MinimalDefinition();
        d["setup"] = setup;
        return d;
    }

    /// <summary>Runs <c>r = expr;</c> in setup and returns the resulting value of <c>r</c>.</summary>
    /// <summary>Compiles a definition, failing the test with the diagnostics when it is invalid.</summary>
    public static CompiledGame Compile(string json) => Compile(Validate(json));

    public static CompiledGame Compile(JsonNode definition) => Compile(Validate(definition));

    private static CompiledGame Compile(ValidationResult result)
    {
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
        return result.Game!;
    }

    public static JsonDocument Start(CompiledGame game, int players = 2, ulong seed = 1) =>
        GameEngine.CreateInitialState(game, Players(players), seed);

    /// <summary>The minimal definition with extra top-level sections merged in, for example <c>"boards": [ ... ]</c>.</summary>
    public static JsonObject WithSections(string sectionsJson)
    {
        var d = MinimalDefinition();
        foreach (var (k, v) in JsonNode.Parse("{" + sectionsJson + "}")!.AsObject().ToList())
        {
            d.Remove(k);
            d[k] = v?.DeepClone();
        }
        return d;
    }

    /// <summary>Evaluates <c>r = expr;</c> in setup of the minimal definition extended with the given sections.</summary>
    public static JsonElement EvaluateWith(string sectionsJson, string expr, int players = 2)
    {
        var d = WithSections(sectionsJson);
        d["setup"] = $"r = {expr};";
        using var state = Start(Compile(d), players);
        return state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r").Clone();
    }

    public static string? Diagnose(JsonNode definition, string severity = "error") =>
        Validate(definition).Diagnostics.Where(d => d.Severity == severity).Select(d => $"{d.Path}: {d.Message}").FirstOrDefault();

    public static JsonElement Evaluate(string expr)
    {
        var result = Validate(WithSetup($"r = {expr};"));
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => d.Message)));
        using var state = GameEngine.CreateInitialState(result.Game!, Players(2), 1);
        return state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r").Clone();
    }

    public static string? EvaluationError(string expr)
    {
        var result = Validate(WithSetup($"r = {expr};"));
        if (!result.IsValid) return "invalid: " + string.Join("; ", result.Diagnostics.Select(d => d.Message));
        try
        {
            GameEngine.CreateInitialState(result.Game!, Players(2), 1).Dispose();
            return null;
        }
        catch (InvalidOperationException e)
        {
            return e.Message;
        }
    }

    public static JsonElement Action(string type, object? args = null)
    {
        var node = new JsonObject { ["type"] = type };
        if (args is not null) node["params"] = JsonSerializer.SerializeToNode(args);
        return JsonSerializer.SerializeToElement(node);
    }

    public static ApplyResult Do(CompiledGame game, ref JsonDocument state, string player, string type, object? args = null)
    {
        var result = GameEngine.Apply(game, state.RootElement, player, Action(type, args));
        if (result.NewState is not null) state = result.NewState;
        return result;
    }

    public static string Current(JsonDocument state) => state.RootElement.GetProperty("current").GetString()!;

    /// <summary>Whoever has something to do: the current player, or else (a question open for someone else) the first player who has.</summary>
    public static string Actor(CompiledGame game, JsonDocument state)
    {
        var current = Current(state);
        if (GameEngine.GetLegalActions(game, state.RootElement, current).Count > 0) return current;
        return state.RootElement.GetProperty("players").EnumerateArray().Select(p => p.GetProperty("id").GetString()!)
            .FirstOrDefault(id => GameEngine.GetLegalActions(game, state.RootElement, id).Count > 0) ?? current;
    }

    public static string Phase(JsonDocument state) => state.RootElement.GetProperty("phase").GetString()!;

    public static string[] Zone(JsonDocument state, string key) =>
        state.RootElement.GetProperty("zones").GetProperty(key).EnumerateArray().Select(x => x.GetString()!).ToArray();

    public static JsonElement GlobalVar(JsonDocument state, string name) =>
        state.RootElement.GetProperty("vars").GetProperty("g").GetProperty(name);

    public static JsonElement PlayerVar(JsonDocument state, string player, string name) =>
        state.RootElement.GetProperty("vars").GetProperty("p").GetProperty(player).GetProperty(name);

    /// <summary>Rewrites parts of a stored state (zones, variables, phase, current player) for targeted rule tests.</summary>
    public static JsonDocument Edit(JsonDocument state, Action<JsonObject> edit)
    {
        var node = JsonNode.Parse(state.RootElement.GetRawText())!.AsObject();
        edit(node);
        return JsonDocument.Parse(node.ToJsonString());
    }

    /// <summary>Sets the listed zones and moves every component not mentioned into <paramref name="restZone"/>.</summary>
    public static void Arrange(JsonObject state, string restZone, params (string Zone, string[] Cards)[] zones)
    {
        var all = state["zones"]!.AsObject();
        var assigned = zones.SelectMany(z => z.Cards).ToHashSet();
        var everything = all.SelectMany(z => z.Value!.AsArray().Select(x => x!.GetValue<string>())).ToList();
        foreach (var key in all.Select(z => z.Key).ToList()) all[key] = new JsonArray();
        foreach (var (zone, cards) in zones)
            all[zone] = new JsonArray(cards.Select(c => (JsonNode)JsonValue.Create(c)!).ToArray());
        var rest = all[restZone]!.AsArray();
        foreach (var c in everything.Where(c => !assigned.Contains(c))) rest.Add(c);
    }

    public static void SetGlobal(JsonObject state, string name, JsonNode? value) => state["vars"]!["g"]![name] = value;

    public static void SetPlayerVar(JsonObject state, string player, string name, JsonNode? value) =>
        state["vars"]!["p"]![player]![name] = value;

    public static JsonNode? Json(object? value) => JsonSerializer.SerializeToNode(value);
}
