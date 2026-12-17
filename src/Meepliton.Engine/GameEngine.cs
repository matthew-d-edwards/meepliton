using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// The engine facade: validates and runs data-driven game definitions. All methods are thread-safe.
/// Rules run only in the engine's own budgeted interpreter; nothing user-written is ever compiled or
/// reaches .NET.
/// </summary>
public static class GameEngine
{
    private const int CacheCapacity = 64;

    private static readonly ConcurrentDictionary<string, CompiledGame> CompileCache = new();
    private static readonly Queue<string> CacheOrder = new();
    private static readonly Lock CacheLock = new();
    private static readonly Lazy<JsonDocument> CatalogDocument = new(CatalogBuilder.Build);

    /// <summary>Checks a definition. Never throws: problems come back as diagnostics.</summary>
    public static ValidationResult Validate(JsonElement definition) => DefinitionCompiler.Validate(definition, EngineLimits.Default);

    /// <summary>Validates and compiles a definition.</summary>
    /// <exception cref="DefinitionException">The definition has errors.</exception>
    public static CompiledGame Compile(JsonElement definition)
    {
        var result = Validate(definition);
        return result.Game ?? throw new DefinitionException(result.Diagnostics);
    }

    /// <summary>Creates the starting state: places components, runs setup and enters the first phase.</summary>
    /// <param name="seed">Seeds the game's random generator; the same seed gives the same game.</param>
    /// <exception cref="ArgumentException">The player count or players are not valid for this game.</exception>
    /// <exception cref="InvalidOperationException">A rule failed during setup.</exception>
    public static JsonDocument CreateInitialState(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed)
    {
        var state = GameRunner.Create(game, players, seed, EngineLimits.Default);
        return JsonDocument.Parse(StateJson.Write(game, state));
    }

    /// <summary>Compiles the definition pinned inside a stored state. Results are cached by content hash.</summary>
    /// <exception cref="ArgumentException">The state holds no valid definition.</exception>
    public static CompiledGame LoadFromState(JsonElement state)
    {
        if (state.ValueKind != JsonValueKind.Object || !state.TryGetProperty("definition", out var definition))
            throw new ArgumentException("The state does not contain a definition.", nameof(state));

        var key = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(definition.GetRawText())));
        if (CompileCache.TryGetValue(key, out var cached)) return cached;

        CompiledGame game;
        try
        {
            game = Compile(definition);
        }
        catch (DefinitionException e)
        {
            throw new ArgumentException(e.Message, nameof(state), e);
        }

        lock (CacheLock)
        {
            if (CompileCache.TryAdd(key, game))
            {
                CacheOrder.Enqueue(key);
                while (CacheOrder.Count > CacheCapacity) CompileCache.TryRemove(CacheOrder.Dequeue(), out _);
            }
        }
        return game;
    }

    /// <summary>
    /// Applies an action <c>{ "type": "...", "params": { ... } }</c> for a player. Never throws for bad
    /// actions or rule errors; it returns a rejection and the caller's state is unchanged.
    /// </summary>
    public static ApplyResult Apply(CompiledGame game, JsonElement state, string playerId, JsonElement action, EngineLimits? limits = null)
    {
        limits ??= EngineLimits.Default;
        try
        {
            var request = ReadAction(action);
            if (request is null) return Rejected("The action must be an object like { \"type\": \"...\", \"params\": { ... } }.");

            var current = StateJson.Read(game.Model, state);
            var outcome = GameRunner.Apply(game, current, playerId, request, limits);
            if (outcome.State is null) return Rejected(outcome.Rejection ?? "The action was rejected.");

            var bytes = StateJson.Write(game, outcome.State);
            if (bytes.Length > limits.MaxStateBytes)
                return Rejected($"Rule limit exceeded: the game state would be larger than {limits.MaxStateBytes / 1024} KB.");
            return new ApplyResult(JsonDocument.Parse(bytes), null, outcome.State.IsOver, outcome.State.Winners ?? []);
        }
        catch (ArgumentException e)
        {
            return Rejected(e.Message);
        }

        static ApplyResult Rejected(string message) => new(null, message, false, []);
    }

    private static ActionRequest? ReadAction(JsonElement action)
    {
        if (action.ValueKind != JsonValueKind.Object || !action.TryGetProperty("type", out var type) || type.ValueKind != JsonValueKind.String)
            return null;
        var args = new Dictionary<string, object?>();
        if (action.TryGetProperty("params", out var p) && p.ValueKind == JsonValueKind.Object)
            foreach (var prop in p.EnumerateObject())
            {
                var value = ReadParam(prop.Value);
                if (!value.Ok) return null;
                args[prop.Name] = value.Value;
            }
        return new ActionRequest(type.GetString()!, args);
    }

    /// <summary>A parameter value: a scalar, or a list of scalars (for pickMany and order). Fractions are refused.</summary>
    private static (bool Ok, object? Value) ReadParam(JsonElement v)
    {
        switch (v.ValueKind)
        {
            case JsonValueKind.String or JsonValueKind.True or JsonValueKind.False or JsonValueKind.Null:
                return (true, StateJson.ReadValue(v));
            case JsonValueKind.Number:
                return v.TryGetInt64(out var n) ? (true, n) : (false, null);
            case JsonValueKind.Array:
                var items = new List<object?>();
                foreach (var item in v.EnumerateArray())
                {
                    if (item.ValueKind is JsonValueKind.Array or JsonValueKind.Object) return (false, null);
                    var read = ReadParam(item);
                    if (!read.Ok) return (false, null);
                    items.Add(read.Value);
                }
                return (true, items);
            default:
                return (false, null);
        }
    }

    /// <summary>Builds the view of the game for one player (see the format reference, section 3).</summary>
    public static JsonDocument Project(CompiledGame game, JsonElement state, string playerId) =>
        JsonDocument.Parse(Projection.Project(game, StateJson.Read(game.Model, state), playerId, EngineLimits.Default));

    /// <summary>
    /// Lists what <paramref name="playerId"/> may do right now (at most 500 actions). An action with a pickMany, order,
    /// number or text parameter is listed once, with <see cref="LegalAction.Inputs"/> describing what is left to fill in.
    /// </summary>
    public static IReadOnlyList<LegalAction> GetLegalActions(CompiledGame game, JsonElement state, string playerId)
    {
        var current = StateJson.Read(game.Model, state);
        return LegalActions.For(game, current, playerId, EngineLimits.Default).Select(a => new LegalAction(
            a.Type,
            a.Label,
            a.Params.ToDictionary(kv => kv.Key, kv => JsonSerializer.SerializeToElement(Values.Wire(kv.Value))),
            a.ParamLabels,
            a.Inputs?.Select(i => new LegalInput(
                i.Name, i.Label, ActionParamDef.KindName(i.Kind),
                i.Candidates?.Select(c => new LegalCandidate(JsonSerializer.SerializeToElement(Values.Wire(c.Value)), c.Label)).ToList(),
                i.Min, i.Max, i.MaxLength)).ToList())).ToList();
    }

    /// <summary>
    /// Plays <paramref name="games"/> games with random bots. <c>WinsBySeat</c> counts each winner, so a team
    /// win counts for both teammates; <c>SampleLog</c> is the final log of the first game.
    /// </summary>
    public static SimulationReport Simulate(CompiledGame game, int players, int games, ulong seed, CancellationToken ct) =>
        Simulator.Run(game, players, games, seed, EngineLimits.Default, ct);

    /// <summary>Parses rule text into AST. <paramref name="kind"/> is "expr" or "script".</summary>
    public static ParseResult ParseText(string text, string kind)
    {
        ArgumentNullException.ThrowIfNull(text);
        switch (kind)
        {
            case "expr":
                var expr = TextParser.ParseExpr(text);
                return expr.Value is null
                    ? Failed(expr.Error!)
                    : new ParseResult(WriteDocument(w => AstWriter.WriteExpr(w, expr.Value)), []);
            case "script":
                var script = TextParser.ParseScript(text);
                return script.Value is null
                    ? Failed(script.Error!)
                    : new ParseResult(WriteDocument(w => AstWriter.WriteScript(w, script.Value)), []);
            default:
                return new ParseResult(null, [new Diagnostic(Diagnostic.Error, "kind", "kind must be \"expr\" or \"script\".")]);
        }

        static ParseResult Failed(TextError e) =>
            new(null, [new Diagnostic(Diagnostic.Error, "", e.Message, e.Line, e.Column)]);
    }

    /// <summary>Prints AST as rule text that parses back to an equal AST.</summary>
    /// <exception cref="ArgumentException">The node is not valid AST.</exception>
    public static string FormatText(JsonElement node, string kind)
    {
        var bag = new DiagnosticBag();
        var reader = new AstReader(bag);
        string? text = null;
        switch (kind)
        {
            case "expr":
                if (reader.ReadExprSlot(node, "node", out _) is { } e) text = TextPrinter.Expression(e);
                break;
            case "script":
                if (reader.ReadScriptSlot(node, "node", out _) is { } s) text = TextPrinter.Script(s);
                break;
            default:
                throw new ArgumentException("kind must be \"expr\" or \"script\".", nameof(kind));
        }
        return text ?? throw new ArgumentException(bag.Items.FirstOrDefault()?.Message ?? "The node is not valid.", nameof(node));
    }

    /// <summary>The catalog of every operator, built-in value, function and command.</summary>
    public static JsonDocument Catalog() => JsonDocument.Parse(CatalogDocument.Value.RootElement.GetRawText());

    private static JsonDocument WriteDocument(Action<Utf8JsonWriter> write)
    {
        var buffer = new System.Buffers.ArrayBufferWriter<byte>();
        using (var w = new Utf8JsonWriter(buffer)) write(w);
        return JsonDocument.Parse(buffer.WrittenMemory);
    }
}
