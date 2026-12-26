using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>A game put together for one table: the base, the expansions ticked and the options chosen (format reference, 16.4).</summary>
/// <param name="Merged">The definition with the expansions merged in and the options holding the chosen values; every <c>when</c> is still in it.</param>
/// <param name="Resolved">What a table stores: the normalized definition, or <paramref name="Merged"/> when the game depends on the number of players.</param>
public sealed record PreparedTable(CompiledGame Game, JsonDocument Merged, JsonDocument Resolved, IReadOnlyList<Diagnostic> Diagnostics, JsonElement Options);

/// <summary>
/// Puts a game together for a table. Every permission decision about expansions is made here: a caller may only include
/// expansions they are allowed to play, and an expansion must extend the game it is used with.
/// </summary>
public class TableSetup(DefinitionAccess access)
{
    public const int MaxExpansions = 8;

    /// <summary>
    /// Merges the expansions onto the base game, applies the options and checks the result as that table: with those options, for
    /// every number of players (at most <see cref="GameEngine.MaxTableSizes"/> compiles). Returns the error to send back when it
    /// cannot be done.
    /// </summary>
    /// <param name="baseId">The saved game's id; every expansion must extend it. Null for an unsaved definition being tried out.</param>
    public async Task<(PreparedTable? Table, IResult? Error)> PrepareAsync(
        DesignerCaller caller, JsonElement baseContent, string? baseId, IReadOnlyList<string>? expansionIds, JsonElement options,
        JsonElement? lastExpansion, CancellationToken ct)
    {
        var contents = new List<JsonElement>();
        if (expansionIds is { Count: > MaxExpansions })
            return (null, Results.BadRequest(new { message = $"At most {MaxExpansions} expansions can be used at once." }));
        foreach (var id in (expansionIds ?? []).Distinct())
        {
            var a = await access.LoadAsync(id, caller, ct);
            if (a is null) return (null, Results.NotFound(new { message = "An expansion you chose could not be found." }));
            if (!a.CanPlay) return (null, Forbidden($"You do not have access to play the expansion '{a.Def.Name}'."));
            if (baseId is not null && a.Def.ExtendsId != baseId)
                return (null, Results.BadRequest(new { message = $"'{a.Def.Name}' is not an expansion of this game." }));
            if (baseId is not null && await access.LoadAsync(baseId, caller, ct) is { } parent && !DefinitionAccess.MayExtend(parent.Def, a.Def.OwnerId))
                return (null, Forbidden($"The owner of this game does not allow '{a.Def.Name}' to be used with it."));
            if (!a.Def.IsValid)
                return (null, Results.BadRequest(new { message = $"The expansion '{a.Def.Name}' has problems its owner needs to fix before it can be used." }));
            contents.Add(a.Def.Content.RootElement);
        }
        if (lastExpansion is { } last) contents.Add(last);

        var merged = GameEngine.Merge(baseContent, contents, options, baseId);
        if (merged.Definition is null) return (null, Results.BadRequest(new { diagnostics = Diagnostics(merged.Diagnostics) }));

        // The options are chosen by now: only this table's own settings are checked, for each number of players it may seat.
        var check = GameEngine.ValidateTable(merged.Definition.RootElement);
        if (!check.IsValid) return (null, Results.BadRequest(new { diagnostics = Diagnostics(check.Diagnostics) }));

        var game = check.Game!;
        var resolved = game.DependsOnPlayerCount ? merged.Definition : check.Normalized!;
        return (new PreparedTable(game, merged.Definition, resolved, check.Diagnostics, options), null);
    }

    /// <summary>
    /// For a definition being tried out: when it is an expansion, the game it extends and the definition itself (merged last);
    /// otherwise the definition as the base game.
    /// </summary>
    public async Task<(JsonElement Base, string? BaseId, JsonElement? Last, IResult? Error)> TryOutBaseAsync(
        DesignerCaller caller, JsonElement content, CancellationToken ct)
    {
        var extends = content.ValueKind == JsonValueKind.Object ? GameEngine.ReadSetup(content).Extends : null;
        if (extends is null) return (content, null, null, null);
        var parent = await access.LoadAsync(extends, caller, ct);
        if (parent is null) return (default, null, null, Results.NotFound(new { message = "The game this expands could not be found." }));
        if (!parent.CanPlay || (!parent.IsOwner && !parent.CanCopy))
            return (default, null, null, Forbidden("You can only try out an expansion of a game you may play and copy."));
        return (parent.Def.Content.RootElement, parent.Def.Id, content, null);
    }

    /// <summary>The value each declared option has in a merged definition, as an object like <c>{ "length": "short" }</c>.</summary>
    public static JsonObject EffectiveOptions(JsonElement merged)
    {
        var values = new JsonObject();
        foreach (var o in GameEngine.ReadSetup(merged).Options) values[o.Id] = JsonNode.Parse(o.Default.GetRawText());
        return values;
    }
}
