using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Meepliton.Engine;

/// <summary>
/// What a game with <c>when</c>s that read <c>playerCount</c> keeps so that a table of any size can be made from it: the
/// definition as written (with its options at the values to use) and the player count the game was first built for.
/// </summary>
internal sealed record VariantSource(string Json, int BuiltFor);

/// <summary>The full definition pipeline: size check, variants, load, bind, normalize.</summary>
internal static class DefinitionCompiler
{
    /// <param name="matrix">
    /// True to check the definition under every setting of its options (and player counts) as well as the default one
    /// (format reference, 16.2); false for the default setting only, which is all a table needs.
    /// </param>
    /// <param name="otherOptions">
    /// False to leave the options as they stand and check only the other numbers of players: a table's options have been chosen.
    /// </param>
    public static ValidationResult Validate(JsonElement definition, EngineLimits limits, bool matrix = true, bool otherOptions = true)
    {
        var bag = new DiagnosticBag();
        try
        {
            var raw = definition.GetRawText();
            if (Encoding.UTF8.GetByteCount(raw) > limits.MaxDefinitionBytes)
            {
                bag.Error("", $"The definition is larger than {limits.MaxDefinitionBytes / 1024} KB.");
                return new ValidationResult(bag.Items, null, null);
            }
            // Read as JSON, never as text: a key is the same key however it is spelled or spaced.
            if (Parse(raw) is not JsonObject node) return Compile(definition, bag, limits, null);

            if (node.ContainsKey("extends"))
            {
                bag.Error("extends", "This game is an expansion of another game, so it can only be checked together with that game.");
                return new ValidationResult(bag.Items, null, null);
            }
            var options = Variants.ReadOptions(node);
            var hasWhen = Variants.HasWhen(node, out var usesPlayerCount);
            if (!hasWhen && (!otherOptions || !node.ContainsKey("options"))) return Compile(definition, bag, limits, null);
            var (min, max) = PlayerRange(node);
            var source = usesPlayerCount ? new VariantSource(raw, min) : null;

            // The default setting, for the smallest table: what the designer sees first and what the game is called by.
            ValidationResult primary;
            var primaryText = raw;
            if (hasWhen)
            {
                primaryText = Prepare(node, default, min, bag);
                if (bag.HasErrors) return new ValidationResult(bag.Items, null, null);
                using var resolved = JsonDocument.Parse(primaryText);
                primary = Compile(resolved.RootElement, bag, limits, source);
            }
            else primary = Compile(definition, bag, limits, source);
            if (!matrix || !primary.IsValid) return primary;

            var diagnostics = new List<Diagnostic>(primary.Diagnostics);
            var seenTexts = new HashSet<string> { primaryText };
            var seenDiagnostics = diagnostics.Select(d => (d.Severity, d.Path, d.Message)).ToHashSet();
            var failed = false;
            var optionSettings = 0;
            foreach (var setting in Variants.Matrix(otherOptions ? options : [], usesPlayerCount, min, max).Where(s => s.Players is not null || ++optionSettings <= MaxCheckedSettings))
            {
                var scenarioBag = new DiagnosticBag();
                var text = Prepare(node, JsonSerializer.SerializeToElement(setting.Options), setting.Players ?? min, scenarioBag);
                if (scenarioBag.HasErrors || seenTexts.Add(text))
                {
                    if (!scenarioBag.HasErrors)
                    {
                        using var resolved = JsonDocument.Parse(text);
                        Compile(resolved.RootElement, scenarioBag, limits, null);
                    }
                    foreach (var d in scenarioBag.Items)
                        if (seenDiagnostics.Add((d.Severity, d.Path, d.Message)))
                            diagnostics.Add(d with { Message = $"With {setting.Label}: {d.Message}", Setting = setting.Label });
                    failed |= scenarioBag.HasErrors;
                }
            }
            return failed ? new ValidationResult(diagnostics, null, null) : new ValidationResult(diagnostics, primary.Normalized, primary.Game);
        }
        catch (Exception e) when (e is not OutOfMemoryException)
        {
            bag.Error("", "The definition could not be checked: " + e.Message);
            return new ValidationResult(bag.Items, null, null);
        }
    }

    /// <summary>At most this many settings are checked beyond the default one (chosen in a fixed order: toggles, each option's other values, then player counts).</summary>
    public const int MaxCheckedSettings = 32;

    /// <summary>
    /// Builds the game for a table of <paramref name="players"/> from the source a game with player-count-dependent
    /// <c>when</c>s kept. Returns null (and reports why) when that table cannot be made.
    /// </summary>
    public static CompiledGame? ForPlayers(VariantSource source, int players, EngineLimits limits, DiagnosticBag bag)
    {
        var node = Parse(source.Json)!.AsObject();
        var text = Prepare(node, default, players, bag);
        if (bag.HasErrors) return null;
        using var resolved = JsonDocument.Parse(text);
        return Compile(resolved.RootElement, bag, limits, source with { BuiltFor = players }).Game;
    }

    /// <summary>As deep as a definition may be nested anywhere: the reader of rules refuses long before this.</summary>
    private static JsonNode? Parse(string json) => JsonNode.Parse(json, documentOptions: new JsonDocumentOptions { MaxDepth = 512 });

    private static (int Min, int Max) PlayerRange(JsonObject node)
    {
        var meta = node["meta"] as JsonObject;
        int Read(string key, int fallback) => meta?[key] is JsonValue v && v.TryGetValue<int>(out var n) ? n : fallback;
        return (Math.Max(1, Read("minPlayers", 1)), Math.Min(DefinitionLoader.MaxPlayersCap, Read("maxPlayers", 1)));
    }

    /// <summary>The definition for one setting: options at the chosen values, every <c>when</c> worked out, as JSON text.</summary>
    private static string Prepare(JsonObject node, JsonElement chosen, int players, DiagnosticBag bag)
    {
        var copy = (JsonObject)node.DeepClone();
        Variants.BakeOptions(copy, chosen);
        if (Variants.HasWhen(copy, out _)) Variants.Resolve(copy, players, bag);
        return copy.ToJsonString();
    }

    public static ValidationResult Compile(JsonElement definition, DiagnosticBag bag, EngineLimits limits, VariantSource? source)
    {
        var model = DefinitionLoader.Load(definition, bag, limits);
        if (model is not null) Binder.Check(model, bag);
        if (model is null || bag.HasErrors) return new ValidationResult(bag.Items, null, null);

        var bytes = Normalizer.Write(model);
        // The written-out form is what every table stores and what is checked again when a room starts, so it has the same limit.
        if (bytes.Length > limits.MaxDefinitionBytes)
        {
            bag.Error("", $"Written out in full (boards, generated spaces and links included) the game is {bytes.Length / 1024} KB, over the {limits.MaxDefinitionBytes / 1024} KB limit. Use fewer or smaller boards.");
            return new ValidationResult(bag.Items, null, null);
        }
        return new ValidationResult(bag.Items, JsonDocument.Parse(bytes), new CompiledGame(model, bytes, source));
    }
}
