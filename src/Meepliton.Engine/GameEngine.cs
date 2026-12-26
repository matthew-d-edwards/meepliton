using System.Text.Json.Nodes;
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
    private const int CacheCapacity = 256;

    private static readonly ConcurrentDictionary<string, Lazy<CompiledGame>> CompileCache = new();
    private static readonly Queue<string> CacheOrder = new();
    private static readonly Lock CacheLock = new();
    private static readonly Lazy<JsonDocument> CatalogDocument = new(CatalogBuilder.Build);

    /// <summary>The <c>schemaVersion</c> this engine reads and writes: the only one (format reference, 32).</summary>
    public const int SchemaVersion = FormatVersion.Current;

    /// <summary>Checks a definition. Never throws: problems come back as diagnostics.</summary>
    public static ValidationResult Validate(JsonElement definition) => DefinitionCompiler.Validate(definition, EngineLimits.Default);

    /// <summary>
    /// Checks a game put together for one table (<see cref="Merge"/>): with its options as chosen, for every number of players it
    /// allows. The other values its options could have had are another table's and are not checked again here, so this is at
    /// most one compile for each number of players (<see cref="MaxTableSizes"/>).
    /// </summary>
    public static ValidationResult ValidateTable(JsonElement merged) => DefinitionCompiler.Validate(merged, EngineLimits.Default, otherOptions: false);

    /// <summary>The most numbers of players a game can be for, and so the most compiles <see cref="ValidateTable"/> does.</summary>
    public const int MaxTableSizes = DefinitionLoader.MaxPlayersCap;

    /// <summary>Validates and compiles a definition.</summary>
    /// <exception cref="DefinitionException">The definition has errors.</exception>
    public static CompiledGame Compile(JsonElement definition)
    {
        var result = DefinitionCompiler.Validate(definition, EngineLimits.Default, matrix: false);
        return result.Game ?? throw new DefinitionException(result.Diagnostics);
    }

    /// <summary>
    /// Checks an expansion together with its base game (an expansion cannot be checked alone), under every setting of the
    /// merged game's options like <see cref="Validate(JsonElement)"/>.
    /// </summary>
    /// <param name="baseId">The base game's id; every expansion's <c>extends</c> must match it. Null skips that check.</param>
    /// <param name="everySetting">False to check the default setting only: one compile, whatever the options (format reference, 16.3).</param>
    public static ValidationResult Validate(JsonElement baseDefinition, IReadOnlyList<JsonElement> expansions, string? baseId = null, bool everySetting = true)
    {
        var bag = new DiagnosticBag();
        var merged = DefinitionResolver.Merge(baseDefinition, expansions, default, baseId, bag);
        if (merged is null) return new ValidationResult(bag.Items, null, null);
        using var doc = JsonDocument.Parse(merged.ToJsonString());
        var result = DefinitionCompiler.Validate(doc.RootElement, EngineLimits.Default, everySetting);
        return new ValidationResult([.. bag.Items, .. result.Diagnostics], result.Normalized, result.Game);
    }

    /// <summary>
    /// Puts a game together: merges the expansions onto the base game (format reference, 16.3) and gives each option the value
    /// the host chose (<paramref name="options"/>, an object like <c>{ "length": "short" }</c>, or <c>default</c> for none; a
    /// value that does not fit falls back to the option's default). Nothing about the rules is checked, and every <c>when</c> is
    /// left in; <see cref="Compile"/> and <see cref="Validate(JsonElement)"/> work them out. This is what a table stores.
    /// </summary>
    /// <param name="baseId">The base game's id; every expansion's <c>extends</c> must match it. Null skips that check.</param>
    public static MergeResult Merge(JsonElement baseDefinition, IReadOnlyList<JsonElement> expansions, JsonElement options = default, string? baseId = null)
    {
        var bag = new DiagnosticBag();
        var merged = DefinitionResolver.Merge(baseDefinition, expansions, options, baseId, bag);
        return new MergeResult(merged is null ? null : JsonDocument.Parse(merged.ToJsonString()), bag.Items);
    }

    /// <summary>
    /// Resolves a game for one table: <see cref="Merge"/>, then every <c>when</c> worked out for <paramref name="playerCount"/>,
    /// then checked and normalized into the one complete definition the table plays.
    /// </summary>
    public static ResolveResult Resolve(
        JsonElement baseDefinition, IReadOnlyList<JsonElement> expansions, JsonElement options, int playerCount, string? baseId = null)
    {
        var bag = new DiagnosticBag();
        var merged = DefinitionResolver.Merge(baseDefinition, expansions, options, baseId, bag);
        if (merged is null) return new ResolveResult(bag.Items, null, null);
        try
        {
            Variants.Resolve(merged, playerCount, bag);
            if (bag.HasErrors) return new ResolveResult(bag.Items, null, null);
            using var doc = JsonDocument.Parse(merged.ToJsonString());
            var compiled = DefinitionCompiler.Compile(doc.RootElement, bag, EngineLimits.Default, null);
            if (compiled.Game is { } g && (playerCount < g.MinPlayers || playerCount > g.MaxPlayers))
                bag.Error("meta", $"{g.Name} needs {g.MinPlayers}-{g.MaxPlayers} players, not {playerCount}.");
            return bag.HasErrors ? new ResolveResult(bag.Items, null, null) : new ResolveResult(compiled.Diagnostics, compiled.Normalized, compiled.Game);
        }
        catch (Exception e) when (e is not OutOfMemoryException)
        {
            bag.Error("", "The game could not be put together: " + e.Message);
            return new ResolveResult(bag.Items, null, null);
        }
    }

    /// <summary>
    /// Reads what a host needs to set up a table (the declared options, and which game this one extends) without compiling
    /// anything. Never throws.
    /// </summary>
    public static DefinitionSetup ReadSetup(JsonElement definition)
    {
        var bag = new DiagnosticBag();
        if (definition.ValueKind != JsonValueKind.Object) return new DefinitionSetup(null, [], bag.Items);
        var extends = definition.TryGetProperty("extends", out var e) && e.ValueKind == JsonValueKind.String && e.GetString()!.Length > 0 ? e.GetString() : null;
        var options = OptionReader.Read(definition, bag).Select(o => new OptionInfo(
            o.Id, o.Label, o.Kind,
            o.Kind == GameOptionDef.Choice ? o.Choices.Select(c => new OptionChoiceInfo(c.Value, c.Label)).ToList() : null,
            o.Min, o.Max, JsonSerializer.SerializeToElement(o.Default))).ToList();
        return new DefinitionSetup(extends, options, bag.Items);
    }

    /// <summary>Creates the starting state: places components, runs setup and enters the first phase. A game that uses clocks needs <see cref="CreateInitialState(CompiledGame, IReadOnlyList{EnginePlayer}, ulong, DateTimeOffset)"/>.</summary>
    /// <param name="seed">Seeds the game's random generator; the same seed gives the same game. <see cref="ReadSeed"/> reads it back.</param>
    /// <exception cref="ArgumentException">The player count or players are not valid for this game.</exception>
    /// <exception cref="InvalidOperationException">A rule failed during setup.</exception>
    public static JsonDocument CreateInitialState(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed) =>
        CreateInitialState(game, players, seed, null);

    /// <summary>
    /// Creates the starting state like <see cref="CreateInitialState(CompiledGame, IReadOnlyList{EnginePlayer}, ulong)"/>, telling the
    /// game the current time so that timers started in <c>setup</c> or a phase's <c>entered</c> rule, and the first phase's time limit,
    /// start from it (format reference, 15.3). The engine never reads the system clock.
    /// </summary>
    public static JsonDocument CreateInitialState(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed, DateTimeOffset now) =>
        CreateInitialState(game, players, seed, (DateTimeOffset?)now);

    private static JsonDocument CreateInitialState(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed, DateTimeOffset? now)
    {
        game = game.ForPlayerCount(players.Count);
        var state = GameRunner.Create(game, players, seed, EngineLimits.Default, now);
        var bytes = StateJson.Write(game, state);
        if (bytes.Length > EngineLimits.Default.MaxStateBytes)
            throw new InvalidOperationException($"The game could not be set up: the starting state would be larger than {EngineLimits.Default.MaxStateBytes / 1024} KB.");
        return JsonDocument.Parse(bytes);
    }

    /// <summary>The seed a stored state was created with (the same seed and players give the same starting state).</summary>
    /// <exception cref="ArgumentException">The state holds no seed.</exception>
    public static ulong ReadSeed(JsonElement state) => StateJson.ReadSeed(state);

    /// <summary>
    /// Compiles the definition pinned inside a stored state. Results are cached by content hash. The definition is kept
    /// exactly as stored, so every state written for this game carries it on unchanged.
    /// </summary>
    /// <exception cref="ArgumentException">The state holds no valid definition.</exception>
    public static CompiledGame LoadFromState(JsonElement state)
    {
        var (key, stored) = StoredDefinition(state);
        try
        {
            return Cached(key, () =>
            {
                using var definition = JsonDocument.Parse(stored, DeepJson);
                return Compile(definition.RootElement).Pinned(stored);
            });
        }
        catch (DefinitionException e)
        {
            throw new ArgumentException(e.Message, nameof(state), e);
        }
    }

    /// <summary>
    /// The game of a stored state when it is in the cache already; false, having compiled nothing, when it is not. A host that
    /// wants to bound who may cause a compile asks this first and calls <see cref="LoadFromState"/> only where it allows one.
    /// </summary>
    public static bool TryLoadFromState(JsonElement state, out CompiledGame? game)
    {
        game = CompileCache.TryGetValue(StoredDefinition(state).Key, out var entry) && entry.IsValueCreated ? entry.Value : null;
        return game is not null;
    }

    /// <summary>
    /// <see cref="Compile"/>, done once for a definition however often and by however many callers at once it is asked for (the
    /// same cache as <see cref="LoadFromState"/>): what starts a table uses this, so starting one again and again compiles once.
    /// </summary>
    /// <exception cref="DefinitionException">The definition has errors.</exception>
    public static CompiledGame CompileOnce(JsonElement definition)
    {
        var text = Encoding.UTF8.GetBytes(definition.GetRawText());
        return Cached("d" + Convert.ToHexString(SHA256.HashData(text)), () =>
        {
            using var parsed = JsonDocument.Parse(text, DeepJson);
            return Compile(parsed.RootElement);
        });
    }

    private static readonly JsonDocumentOptions DeepJson = new() { MaxDepth = 512 };

    private static (string Key, byte[] Stored) StoredDefinition(JsonElement state)
    {
        if (state.ValueKind != JsonValueKind.Object || !state.TryGetProperty("definition", out var definition))
            throw new ArgumentException("The state does not contain a definition.", nameof(state));
        var stored = Encoding.UTF8.GetBytes(definition.GetRawText());
        return ("s" + Convert.ToHexString(SHA256.HashData(stored)), stored);
    }

    /// <summary>One compile for a key, shared by everyone who asks while it runs and after; a compile that fails is not kept.</summary>
    private static CompiledGame Cached(string key, Func<CompiledGame> make)
    {
        if (!CompileCache.TryGetValue(key, out var entry))
        {
            var mine = new Lazy<CompiledGame>(make);
            entry = CompileCache.GetOrAdd(key, mine);
            if (ReferenceEquals(entry, mine))
                lock (CacheLock)
                {
                    CacheOrder.Enqueue(key);
                    while (CacheOrder.Count > CacheCapacity) CompileCache.TryRemove(CacheOrder.Dequeue(), out _);
                }
        }
        try
        {
            return entry.Value;
        }
        catch
        {
            CompileCache.TryRemove(new KeyValuePair<string, Lazy<CompiledGame>>(key, entry));
            throw;
        }
    }

    /// <summary>
    /// Applies an action <c>{ "type": "...", "params": { ... } }</c> for a player. Never throws for bad
    /// actions or rule errors; it returns a rejection and the caller's state is unchanged. A game that uses clocks needs
    /// the overload that takes the current time.
    /// </summary>
    public static ApplyResult Apply(CompiledGame game, JsonElement state, string playerId, JsonElement action, EngineLimits? limits = null) =>
        ApplyCore(game, state, playerId, action, null, limits, trace: false);

    /// <summary>
    /// Applies an action at a given time (format reference, 15.3). Time is an input: the same state, action and time always give
    /// the same result, and the engine never reads the system clock. The built-in action <c>{ "type": "$tick" }</c> fires every timer
    /// and phase limit that has run out by <paramref name="now"/> and is rejected when none has; any seated player may send it.
    /// </summary>
    /// <param name="now">The current time, from a clock the caller trusts (a client must never choose it).</param>
    /// <param name="trace">True to fill <see cref="ApplyResult.Trace"/> with what the evaluation cycle did, also for a rejected action.</param>
    public static ApplyResult Apply(
        CompiledGame game, JsonElement state, string playerId, JsonElement action, DateTimeOffset now, EngineLimits? limits = null, bool trace = false) =>
        ApplyCore(game, state, playerId, action, now, limits, trace);

    private static ApplyResult ApplyCore(
        CompiledGame game, JsonElement state, string playerId, JsonElement action, DateTimeOffset? now, EngineLimits? limits, bool trace)
    {
        limits ??= EngineLimits.Default;
        try
        {
            var request = ReadAction(action);
            if (request is null) return Rejected("The action must be an object like { \"type\": \"...\", \"params\": { ... } }.");

            var current = StateJson.Read(game.Model, state);
            request = HiddenIds.Unmask(game.Model, current, playerId, request);
            var outcome = GameRunner.Apply(game, current, playerId, request, limits, now, trace);
            if (outcome.State is null) return Rejected(outcome.Rejection ?? "The action was rejected.", outcome.Trace);

            var bytes = StateJson.Write(game, outcome.State);
            // Undo marks are the first thing to give way when the state grows too large: the oldest go first.
            while (bytes.Length > limits.MaxStateBytes && outcome.State.Undo is { Marks.Count: > 0 } marks)
            {
                outcome.State.Undo = marks.Marks.Count > 1 ? new UndoLog(marks.Player, marks.Marks[1..]) : null;
                bytes = StateJson.Write(game, outcome.State);
            }
            if (bytes.Length > limits.MaxStateBytes)
                return Rejected($"Rule limit exceeded: the game state would be larger than {limits.MaxStateBytes / 1024} KB.", outcome.Trace);
            return new ApplyResult(JsonDocument.Parse(bytes), null, outcome.State.IsOver, outcome.State.Winners ?? [], outcome.Trace);
        }
        catch (ArgumentException e)
        {
            return Rejected(e.Message);
        }

        static ApplyResult Rejected(string message, IReadOnlyList<TraceEntry>? entries = null) => new(null, message, false, [], entries);
    }

    /// <summary>
    /// Says, for each action the current phase lists (or just <paramref name="actionId"/>, even when the phase does not list it),
    /// whether <paramref name="playerId"/> can do it right now and, when not, the first thing that stops them: the game is over,
    /// they are not active, a parameter has nothing to choose from, a <c>require</c> fails (with its message and path) or a
    /// <c>check</c> rule denies it (with its id). An action with parameters is "available" when some combination of choices passes
    /// (a bounded search), otherwise the reason given is the one met first. Never throws.
    /// </summary>
    public static IReadOnlyList<ActionExplanation> Explain(CompiledGame game, JsonElement state, string playerId, string? actionId = null) =>
        ActionExplainer.Explain(game, StateJson.Read(game.Model, state), playerId, actionId, EngineLimits.Default);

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

    /// <summary>
    /// A parameter value: a scalar, a list of scalars (for pickMany, order and route), or an object of whole numbers by kind
    /// (for amounts, 30.3). Fractions are refused.
    /// </summary>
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
            case JsonValueKind.Object:
                var amounts = MapValue.Empty;
                var kinds = 0;
                foreach (var kind in v.EnumerateObject())
                {
                    if (++kinds > MapValue.MaxEntries || kind.Value.ValueKind is JsonValueKind.Array or JsonValueKind.Object) return (false, null);
                    var amount = ReadParam(kind.Value); // anything but a whole number is refused by the parameter, in its own words
                    if (!amount.Ok) return (false, null);
                    amounts = amounts.Put(kind.Name, amount.Value);
                }
                return (true, amounts);
            default:
                return (false, null);
        }
    }

    /// <summary>Builds the view of the game for one player (see the format reference, section 3).</summary>
    public static JsonDocument Project(CompiledGame game, JsonElement state, string playerId) =>
        JsonDocument.Parse(Projection.Project(game, StateJson.Read(game.Model, state), playerId, EngineLimits.Default));

    /// <summary>
    /// The log line a reader other than the mover gets for a move, in every game (format reference, 41.4): worked out from that
    /// reader's view before the move, their view after it, and the mover's name, and from nothing else. With no name it is the
    /// line for time that ran out, which is nobody's move; with <paramref name="together"/> it is the line for what came of
    /// choices made together, which is nobody's either.
    /// </summary>
    public static string SeenChange(JsonElement viewBefore, JsonElement viewAfter, string? moverName, bool together = false) => AutoLog.Seen(viewBefore, viewAfter, moverName, together);

    /// <summary>
    /// Lists what <paramref name="playerId"/> may do right now (at most 500 actions). An action with a pickMany, order,
    /// number or text parameter is listed once, with <see cref="LegalAction.Inputs"/> describing what is left to fill in.
    /// </summary>
    public static IReadOnlyList<LegalAction> GetLegalActions(CompiledGame game, JsonElement state, string playerId) =>
        ListLegalActions(game, state, playerId).Actions;

    /// <summary>
    /// The moves a player may make, with a note when the list was cut short at the cap or by the step budget (format reference, 24.1).
    /// The cut depends only on the state, never on how fast the machine is.
    /// </summary>
    public static LegalActionList ListLegalActions(CompiledGame game, JsonElement state, string playerId, EngineLimits? limits = null)
    {
        var current = StateJson.Read(game.Model, state);
        var note = new ListingNote();
        var used = limits ?? EngineLimits.Default;
        var actions = LegalActions.For(game, current, playerId, used, null, note).Select(a => new LegalAction(
            a.Type,
            a.Label,
            a.Params.ToDictionary(kv => kv.Key, kv => JsonSerializer.SerializeToElement(Values.Wire(kv.Value))),
            a.ParamLabels,
            a.Inputs?.Select(i => new LegalInput(
                i.Name, i.Label, ActionParamDef.KindName(i.Kind),
                i.Candidates?.Select((c, at) => new LegalCandidate(
                    JsonSerializer.SerializeToElement(Values.Wire(c.Value)), c.Label, i.Bounds?[at].Min, i.Bounds?[at].Max)).ToList(),
                i.Min, i.Max, i.MaxLength,
                i.Route is { } r
                    ? new LegalRoute(r.From, r.Steps.Select(s => new LegalRouteStep(s.Link, s.From, s.To, s.Label)).ToList(), r.Stops, r.Ends, r.Revisit)
                    : null)).ToList(),
            InputMap.Of(game.Model, a), a.Side)).ToList();
        return new LegalActionList(actions, note.Cut, ListingNote.Message(note.Cut, used));
    }

    /// <summary>
    /// Plays <paramref name="games"/> games with random bots. <c>WinsBySeat</c> counts each winner, so a team
    /// win counts for both teammates; <c>SampleLog</c> is the final log of the first game.
    /// </summary>
    public static SimulationReport Simulate(CompiledGame game, int players, int games, ulong seed, CancellationToken ct) =>
        Simulator.Run(game.ForPlayerCount(players), players, games, seed, EngineLimits.Default, ct);

    /// <summary>
    /// Merges the expansions onto the base game with the host's option values (see <see cref="Merge"/>), then plays
    /// <paramref name="games"/> games with random bots like <see cref="Simulate(CompiledGame, int, int, ulong, CancellationToken)"/>.
    /// </summary>
    /// <exception cref="DefinitionException">The merged game has errors.</exception>
    public static SimulationReport Simulate(
        JsonElement baseDefinition, IReadOnlyList<JsonElement> expansions, JsonElement options, int players, int games, ulong seed,
        CancellationToken ct, string? baseId = null)
    {
        var merged = Merge(baseDefinition, expansions, options, baseId);
        if (merged.Definition is null) throw new DefinitionException(merged.Diagnostics);
        using var definition = merged.Definition;
        return Simulate(Compile(definition.RootElement), players, games, seed, ct);
    }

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

    /// <summary>
    /// The definition with every rule written as text (format reference 1.4) replaced by its tree, and nothing else changed;
    /// text that does not parse stays as it is. This is the form the editor reads.
    /// </summary>
    public static JsonElement AsTrees(JsonElement definition)
    {
        if (definition.ValueKind != JsonValueKind.Object) return definition;
        var bag = new DiagnosticBag { Trees = [] };
        DefinitionLoader.Load(definition, bag, EngineLimits.Default);
        if (JsonNode.Parse(definition.GetRawText()) is not JsonObject root) return definition;
        // "only when" is read apart from the other rules (16.2): on the elements that may carry one, and nowhere else.
        var trees = bag.Trees!.Select(t => (Path: t.Key, Tree: t.Value)).ToList();
        foreach (var (array, path, _) in Variants.GatedArrays(root))
            for (var i = 0; i < array.Count; i++)
                if (array[i] is JsonObject o && o["when"] is JsonValue v && v.TryGetValue<string>(out var text) && TextParser.ParseExpr(text).Value is { } expr)
                    trees.Add(($"{path}[{i}].when", WriteDocument(w => AstWriter.WriteExpr(w, expr)).RootElement.GetRawText()));
        var changed = false;
        foreach (var (path, tree) in trees)
        {
            // A path reads "actions[2].require[0].when".
            var steps = path.Split(['.', '[', ']'], StringSplitOptions.RemoveEmptyEntries);
            JsonNode? node = root;
            for (var i = 0; node is not null && i < steps.Length - 1; i++) node = Step(node, steps[i]);
            if (node is null || steps.Length == 0 || Step(node, steps[^1]) is null) continue;
            JsonNode? made;
            // A definition is read and stored with JSON's usual depth of 64: a rule whose tree would not fit stays as text.
            try { made = JsonNode.Parse(tree, documentOptions: new JsonDocumentOptions { MaxDepth = 63 - steps.Length }); }
            catch (JsonException) { continue; }
            if (node is JsonArray list) list[int.Parse(steps[^1])] = made;
            else node[steps[^1]] = made;
            changed = true;
        }
        return changed ? JsonSerializer.SerializeToElement(root) : definition;

        static JsonNode? Step(JsonNode node, string step) => node switch
        {
            JsonArray a => int.TryParse(step, out var n) && n >= 0 && n < a.Count ? a[n] : null,
            JsonObject o => o.TryGetPropertyValue(step, out var v) ? v : null,
            _ => null,
        };
    }

    /// <summary>
    /// The commands the rules of a definition call. Read by the loader that reads the rules to play them, so a command is found
    /// however its rule is written (text or tree) or spelled, in a draft with mistakes and in an expansion on its own as well.
    /// This reads every rule: as much work as checking the definition, so hosts run it where they run checks.
    /// </summary>
    public static IReadOnlySet<string> CommandsUsed(JsonElement definition)
    {
        var bag = new DiagnosticBag { Commands = [] };
        if (definition.ValueKind == JsonValueKind.Object) DefinitionLoader.Load(definition, bag, EngineLimits.Default);
        return bag.Commands!;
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
