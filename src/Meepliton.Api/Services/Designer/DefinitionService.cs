using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Engine;
using Microsoft.EntityFrameworkCore;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Create, list, read, save, copy and delete game definitions. Permissions come from <see cref="DefinitionAccess"/>.</summary>
public class DefinitionService(PlatformDbContext db, DefinitionAccess access, DefinitionValidation validation)
{
    /// <summary>Definitions one account may own (admins and examples are exempt).</summary>
    public const int MaxOwnedDefinitions = 50;

    public async Task<IResult> ListAsync(DesignerCaller caller, bool all, CancellationToken ct)
    {
        var memberRoles = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.UserId == caller.UserId)
            .ToDictionaryAsync(m => m.DefinitionId, m => m.Role, ct);
        var memberIds = memberRoles.Keys.ToList();
        var seeAll = all && caller.IsAdmin;

        var rows = await db.GameDefinitions.AsNoTracking()
            .Where(d => seeAll || d.OwnerId == caller.UserId || d.IsExample || d.Visibility == "public" || memberIds.Contains(d.Id))
            .OrderByDescending(d => d.IsExample).ThenByDescending(d => d.UpdatedAt)
            .Select(d => new
            {
                d.Id, d.Name, d.Description, d.MinPlayers, d.MaxPlayers, d.IsExample, d.IsValid,
                d.Visibility, d.AllowCopy, d.OwnerId, d.UpdatedAt, d.ExtendsId, d.Revision,
            })
            .ToListAsync(ct);

        var ownerIds = rows.Where(r => r.OwnerId != null).Select(r => r.OwnerId!).Distinct().ToList();
        var names = await db.Users.AsNoTracking().Where(u => ownerIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);

        // Studio is offered for the games it made (and empty ones), among those the caller could edit.
        var editable = rows.Where(r => r.OwnerId == caller.UserId || memberIds.Contains(r.Id)).Select(r => r.Id).ToList();
        var listed = rows.Select(r => r.Id).ToList();
        var contents = await db.GameDefinitions.AsNoTracking().Where(d => listed.Contains(d.Id)).Select(d => new { d.Id, d.Content }).ToListAsync(ct);
        var studio = contents.Where(d => editable.Contains(d.Id) && MadeInStudio(d.Content.RootElement)).Select(d => d.Id).ToHashSet();
        // The picture a game is listed with (format reference, 40.4): the asset its style names as the cover.
        var covers = contents.ToDictionary(d => d.Id, d => CoverOf(d.Content.RootElement));

        return Results.Ok(rows.Select(r => new
        {
            id          = r.Id,
            name        = r.Name,
            description = r.Description,
            minPlayers  = r.MinPlayers,
            maxPlayers  = r.MaxPlayers,
            isExample   = r.IsExample,
            isMine      = r.OwnerId == caller.UserId,
            isValid     = r.IsValid,
            extends     = r.ExtendsId,
            studio      = studio.Contains(r.Id),
            cover       = covers.GetValueOrDefault(r.Id),
            updatedAt   = r.UpdatedAt,
            revision    = r.Revision,
            visibility  = r.IsExample ? "public" : r.Visibility,
            allowCopy   = r.IsExample || r.AllowCopy,
            ownerName   = r.OwnerId is null ? "Meepliton" : names.GetValueOrDefault(r.OwnerId),
            myRole      = r.OwnerId == caller.UserId ? "owner" : memberRoles.GetValueOrDefault(r.Id) ?? "viewer",
        }));
    }

    /// <summary>The asset id of a game's cover: <c>style.cover</c> looked up in the definition's own <c>assets</c>; null when there is none.</summary>
    internal static string? CoverOf(JsonElement game)
    {
        if (game.ValueKind != JsonValueKind.Object || !game.TryGetProperty("style", out var style) || style.ValueKind != JsonValueKind.Object
            || !style.TryGetProperty("cover", out var cover) || cover.ValueKind != JsonValueKind.String
            || !game.TryGetProperty("assets", out var assets) || assets.ValueKind != JsonValueKind.Array) return null;
        foreach (var a in assets.EnumerateArray())
            if (a.ValueKind == JsonValueKind.Object && a.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String && n.GetString() == cover.GetString()
                && a.TryGetProperty("id", out var id) && id.ValueKind == JsonValueKind.String) return id.GetString();
        return null;
    }

    private static bool MadeInStudio(JsonElement game) =>
        (game.TryGetProperty("builder", out var builder) && builder.ValueKind == JsonValueKind.Object && builder.TryGetProperty("studio", out _))
        || new[] { "components", "zones", "vars", "actions" }.All(part => !game.TryGetProperty(part, out var all) || all.GetArrayLength() == 0);

    /// <param name="inSlot">
    /// Runs the check of the new game in a slot of the check gate, null when none came free. Only the check runs there: reading
    /// and copying the art, and waiting for the owner's lock, hold no slot.
    /// </param>
    public async Task<IResult> CreateAsync(DesignerCaller caller, string? name, string? templateId, CancellationToken ct,
        Func<Func<Task<ValidationOutcome>>, Task<ValidationOutcome?>>? inSlot = null)
    {
        // A copy duplicates art, so it takes the same per-owner lock as uploads: the quota check and the save must not interleave.
        if (string.IsNullOrWhiteSpace(templateId)) return await CreateCoreAsync(caller, name, templateId, inSlot, ct);
        using var _ = await AssetService.LockOwnerAsync(caller.UserId, ct);
        return await CreateCoreAsync(caller, name, templateId, inSlot, ct);
    }

    private async Task<IResult> CreateCoreAsync(DesignerCaller caller, string? name, string? templateId,
        Func<Func<Task<ValidationOutcome>>, Task<ValidationOutcome?>>? inSlot, CancellationToken ct)
    {
        if (!caller.IsAdmin &&
            await db.GameDefinitions.CountAsync(d => d.OwnerId == caller.UserId && !d.IsExample, ct) >= MaxOwnedDefinitions)
            return Conflict($"You can own at most {MaxOwnedDefinitions} games. Delete one to make room.");

        name = CleanName(name);
        JsonDocument content;
        var copiedAssets = new List<GameAsset>();
        var def = new GameDefinition { OwnerId = caller.UserId };

        if (string.IsNullOrWhiteSpace(templateId))
        {
            name ??= "Untitled game";
            content = DesignerTemplates.Blank(name);
        }
        else
        {
            var template = await access.LoadAsync(templateId, caller, ct);
            if (template is null) return NotFound();
            if (!template.CanCopy) return Forbidden("The owner has not allowed copies of this game.");

            name ??= CleanName(template.Def.Name + " (copy)") ?? "Untitled game";
            var node = JsonNode.Parse(template.Def.Content.RootElement.GetRawText())!.AsObject();

            // Duplicate the art and point the copy's manifest at the new ids.
            var assets = await db.GameAssets.AsNoTracking().Where(a => a.DefinitionId == template.Def.Id).ToListAsync(ct);
            var idMap = new Dictionary<string, string>();
            if (!caller.IsAdmin && await db.GameAssets.AsNoTracking().Where(x => x.OwnerId == caller.UserId).SumAsync(x => (long)x.Size, ct) + assets.Sum(x => (long)x.Size) > AssetService.MaxAssetBytesPerOwner)
                return Conflict("Copying this game would take your images over 200 MB in total. Delete some art to make room.");
            foreach (var a in assets)
            {
                var copy = new GameAsset
                {
                    DefinitionId = def.Id, OwnerId = caller.UserId, Name = a.Name,
                    ContentType = a.ContentType, Size = a.Size, Data = a.Data, Width = a.Width, Height = a.Height, Hash = a.Hash,
                };
                idMap[a.Id] = copy.Id;
                copiedAssets.Add(copy);
            }
            if (node["assets"] is JsonArray manifest)
                foreach (var entry in manifest.OfType<JsonObject>())
                    if (entry["id"] is JsonValue v && v.TryGetValue<string>(out var oldId) && idMap.TryGetValue(oldId, out var newId))
                        entry["id"] = newId;
            if (node["meta"] is JsonObject meta) meta["name"] = name;
            content = JsonDocument.Parse(node.ToJsonString());
            def.AllowCopy = false;
        }

        def.Visibility = "private";
        if (await ExpansionCapReachedAsync(def, content.RootElement, ct))
            return Results.BadRequest(new { message = $"That game already has {MaxExpansionsPerGame} expansions." });
        var check = () => validation.ValidateAsync(content.RootElement, caller, ct);
        if ((inSlot is null ? await check() : await inSlot(check)) is not { } outcome)
            return Results.Json(new { message = "Games are being checked already. Try again in a moment." }, statusCode: StatusCodes.Status429TooManyRequests);
        ApplyContent(def, content, outcome, name);
        db.GameDefinitions.Add(def);
        db.GameAssets.AddRange(copiedAssets);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/designer/definitions/{def.Id}", new { id = def.Id });
    }

    public async Task<IResult> GetAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        var ownerName = a.Def.OwnerId is null ? "Meepliton"
            : await db.Users.AsNoTracking().Where(u => u.Id == a.Def.OwnerId).Select(u => u.DisplayName).FirstOrDefaultAsync(ct);
        var setup = GameEngine.ReadSetup(a.Def.Content.RootElement);
        return Results.Ok(new
        {
            id          = a.Def.Id,
            name        = a.Def.Name,
            description = a.Def.Description,
            isExample   = a.Def.IsExample,
            isMine      = a.IsOwner,
            isValid     = a.Def.IsValid,
            extends     = a.Def.ExtendsId,
            options     = DesignerOptions.ToJson(setup.Options),
            expansions  = await ListExpansionsAsync(a.Def, caller, ct),
            revision    = a.Def.Revision,
            visibility  = a.Def.IsExample ? "public" : a.Def.Visibility,
            allowCopy   = a.Def.IsExample || a.Def.AllowCopy,
            ownerName,
            myRole      = a.Role,
            content     = a.Def.Content,
        });
    }

    /// <summary>
    /// The expansions of a game that the caller may play, with whether each is valid. Ones the caller cannot see or play are left out,
    /// and so are ones that are themselves expansions.
    /// </summary>
    private async Task<List<object>> ListExpansionsAsync(GameDefinition game, DesignerCaller caller, CancellationToken ct)
    {
        if (game.ExtendsId is not null) return [];
        var memberOf = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.UserId == caller.UserId).Select(m => m.DefinitionId).ToListAsync(ct);
        var rows = await db.GameDefinitions.AsNoTracking()
            .Where(d => d.ExtendsId == game.Id &&
                        (game.IsExample || game.AllowCopy || d.OwnerId == game.OwnerId) &&
                        (d.OwnerId == caller.UserId || d.IsExample || d.Visibility == "public" || memberOf.Contains(d.Id)))
            .OrderByDescending(d => d.IsExample).ThenBy(d => d.Name)
            .Select(d => new { d.Id, d.Name, d.OwnerId, d.IsValid }).ToListAsync(ct);
        var ownerIds = rows.Where(r => r.OwnerId != null).Select(r => r.OwnerId!).Distinct().ToList();
        var names = await db.Users.AsNoTracking().Where(u => ownerIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);
        return [.. rows.Select(r => (object)new
        {
            id        = r.Id,
            name      = r.Name,
            ownerName = r.OwnerId is null ? "Meepliton" : names.GetValueOrDefault(r.OwnerId),
            isValid   = r.IsValid,
        })];
    }

    /// <summary>
    /// Saves even when the content is invalid (a work in progress). A public game that becomes invalid
    /// stays public: it is flagged <c>isValid: false</c>, cannot be played (play answers 400 with
    /// diagnostics) and drops off the owner's public profile until fixed.
    /// </summary>
    public async Task<IResult> SaveAsync(string id, DesignerCaller caller, JsonElement content, int revision, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("You can only edit games you own or have been made an editor of.");
        if (content.ValueKind != JsonValueKind.Object) return Results.BadRequest(new { message = "content must be a JSON object." });
        if (a.Def.Revision != revision)
            return Results.Conflict(new { message = "This game was changed elsewhere. Reload it and try again.", revision = a.Def.Revision });

        if (await ExpansionCapReachedAsync(a.Def, content, ct))
            return Results.BadRequest(new { message = $"That game already has {MaxExpansionsPerGame} expansions." });
        var result = await validation.ValidateAsync(content, caller, ct);
        var doc = JsonDocument.Parse(content.GetRawText());
        ApplyContent(a.Def, doc, result, null);
        a.Def.Revision = revision + 1;
        a.Def.UpdatedAt = DateTimeOffset.UtcNow;
        await RevalidateExpansionsAsync(a.Def, ct);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Results.Conflict(new { message = "This game was changed elsewhere. Reload it and try again." });
        }
        return Results.Ok(new { revision = a.Def.Revision, diagnostics = Diagnostics(result.Diagnostics) });
    }

    /// <summary>
    /// Deleting removes the art and member rows too. Rooms already created keep their own snapshot of the
    /// definition and keep running, but their images stop loading (art is served from this game's rows),
    /// so the renderer falls back to each piece's text label.
    /// </summary>
    public async Task<IResult> DeleteAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (a.Def.IsExample) return Forbidden("Example games cannot be deleted.");
        if (!a.CanDelete) return Forbidden("Only the owner can delete this game.");

        db.GameAssets.RemoveRange(await db.GameAssets.Where(x => x.DefinitionId == id).ToListAsync(ct));
        db.GameDefinitionMembers.RemoveRange(await db.GameDefinitionMembers.Where(x => x.DefinitionId == id).ToListAsync(ct));
        db.GameDefinitions.Remove(a.Def);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>
    /// When a game changes, each expansion of it is checked against the new version: one that no longer fits is flagged and cannot be
    /// chosen until its owner fixes it (format reference, 16.3). Only the flag changes; nobody's content is touched. So that one
    /// save does a bounded amount of work in its slot, each of the (at most <see cref="MaxExpansionsPerGame"/>) expansions is
    /// compiled once, under its default setting; its other settings are checked when its owner saves it and when a table is set up.
    /// </summary>
    private async Task RevalidateExpansionsAsync(GameDefinition game, CancellationToken ct)
    {
        if (game.ExtendsId is not null) return;
        foreach (var expansion in await db.GameDefinitions.Where(d => d.ExtendsId == game.Id).ToListAsync(ct))
            expansion.IsValid = DefinitionAccess.MayExtend(game, expansion.OwnerId)
                && DefinitionValidation.ValidateStored(game, expansion.Content.RootElement, everySetting: false).IsValid;
    }

    // ------------------------------------------------------------------ helpers

    /// <summary>Every save of a game checks each of its expansions again, so the number of them is bounded.</summary>
    public const int MaxExpansionsPerGame = 25;

    private async Task<bool> ExpansionCapReachedAsync(GameDefinition def, JsonElement content, CancellationToken ct)
    {
        if (content.ValueKind != JsonValueKind.Object) return false;
        var extends = GameEngine.ReadSetup(content).Extends;
        if (extends is null || extends == def.ExtendsId) return false;
        return await db.GameDefinitions.CountAsync(d => d.ExtendsId == extends && d.Id != def.Id, ct) >= MaxExpansionsPerGame;
    }

    internal static string? CleanName(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        name = name.Trim();
        return name.Length > 100 ? name[..100] : name;
    }

    /// <summary>
    /// Copies the content onto the row and refreshes the denormalised columns from it. A valid definition supplies name,
    /// description and player range; an invalid one keeps what it has, taking over whatever readable values the draft contains.
    /// An expansion always lists under its own name and player range, and records the game it extends.
    /// </summary>
    private static void ApplyContent(GameDefinition def, JsonDocument content, ValidationOutcome result, string? nameOverride)
    {
        def.Content = content;
        def.IsValid = result.IsValid;
        def.ExtendsId = result.ExtendsRefused ? null : GameEngine.ReadSetup(content.RootElement).Extends;
        var meta = content.RootElement.TryGetProperty("meta", out var m) && m.ValueKind == JsonValueKind.Object ? m : default;
        string? Str(string key) => meta.ValueKind == JsonValueKind.Object && meta.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        int? Int(string key) => meta.ValueKind == JsonValueKind.Object && meta.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var i) ? i : null;

        if (result.Game is { } g && def.ExtendsId is null)
        {
            def.Name = CleanName(g.Name) ?? "Untitled game";
            def.Description = g.Description ?? "";
            def.MinPlayers = g.MinPlayers;
            def.MaxPlayers = g.MaxPlayers;
        }
        else
        {
            def.Name = CleanName(nameOverride) ?? CleanName(Str("name")) ?? (def.Name.Length > 0 ? def.Name : "Untitled game");
            def.Description = Str("description") ?? def.Description;
            def.MinPlayers = Int("minPlayers") ?? (def.MinPlayers > 0 ? def.MinPlayers : 1);
            def.MaxPlayers = Int("maxPlayers") ?? (def.MaxPlayers > 0 ? def.MaxPlayers : 1);
        }
        def.UpdatedAt = DateTimeOffset.UtcNow;
    }

    /// <summary>
    /// Used by the seeder: refresh a row from example content. An example expansion is checked against <paramref name="baseExample"/>,
    /// the example it extends.
    /// </summary>
    public static void ApplyExampleContent(GameDefinition def, JsonDocument content, GameDefinition? baseExample = null)
    {
        var extends = GameEngine.ReadSetup(content.RootElement).Extends;
        var outcome = extends is null
            ? ValidationOutcome.Of(GameEngine.Validate(content.RootElement))
            : baseExample is null
                ? ValidationOutcome.Failed("extends", "The game this expands is not available.")
                : DefinitionValidation.ValidateStored(baseExample, content.RootElement);
        ApplyContent(def, content, outcome, null);
    }
}
