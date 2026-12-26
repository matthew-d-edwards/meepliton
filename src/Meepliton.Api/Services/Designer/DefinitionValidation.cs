using System.Text.Json;
using Meepliton.Engine;

namespace Meepliton.Api.Services;

/// <summary>What checking one definition found.</summary>
/// <param name="Game">The runnable game; null when invalid. For an expansion it is the base game with the expansion merged in.</param>
/// <param name="ExtendsRefused">The definition names a game to extend that the author may not build on; the link is not recorded.</param>
public sealed record ValidationOutcome(bool IsValid, IReadOnlyList<Diagnostic> Diagnostics, CompiledGame? Game, JsonDocument? Normalized, bool ExtendsRefused = false)
{
    public static ValidationOutcome Of(ValidationResult r) => new(r.IsValid, r.Diagnostics, r.Game, r.Normalized);

    public static ValidationOutcome Failed(string path, string message, bool extendsRefused = false) =>
        new(false, [new Diagnostic(Diagnostic.Error, path, message)], null, null, extendsRefused);
}

/// <summary>
/// Checks a definition the way the designer needs it: a game on its own, or an expansion together with the game it extends
/// (format reference, 16.3). Who may build on a game is decided here, in one place.
/// </summary>
public class DefinitionValidation(DefinitionAccess access)
{
    /// <summary>Checks <paramref name="content"/>, loading the base game for an expansion (the caller must be able to see it and copy it).</summary>
    public async Task<ValidationOutcome> ValidateAsync(JsonElement content, DesignerCaller caller, CancellationToken ct)
    {
        if (content.ValueKind != JsonValueKind.Object) return ValidationOutcome.Of(GameEngine.Validate(content));
        var baseId = GameEngine.ReadSetup(content).Extends;
        if (baseId is null) return ValidationOutcome.Of(GameEngine.Validate(content));

        var parent = await access.LoadAsync(baseId, caller, ct);
        if (parent is null) return ValidationOutcome.Failed("extends", "The game this expands could not be found.", extendsRefused: true);
        if (!parent.IsOwner && !parent.CanCopy)
            return ValidationOutcome.Failed("extends", "The owner of that game has not allowed copies, so it cannot be expanded.", extendsRefused: true);
        return Pair(parent.Def, content);
    }

    /// <summary>
    /// Checks an expansion against its base without asking who is looking (used when the base changes).
    /// <paramref name="everySetting"/> false checks the default setting only, which is one compile.
    /// </summary>
    public static ValidationOutcome ValidateStored(Models.GameDefinition parent, JsonElement expansion, bool everySetting = true) => Pair(parent, expansion, everySetting);

    private static ValidationOutcome Pair(Models.GameDefinition parent, JsonElement expansion, bool everySetting = true)
    {
        if (parent.ExtendsId is not null)
            return ValidationOutcome.Failed("extends", "That game is itself an expansion, so it cannot be expanded again.");
        return ValidationOutcome.Of(GameEngine.Validate(parent.Content.RootElement, [expansion], parent.Id, everySetting));
    }
}
