using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Engine;
using Microsoft.EntityFrameworkCore;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Create, list, read, save, copy and delete game definitions. Permissions come from <see cref="DefinitionAccess"/>.</summary>
public class DefinitionService(PlatformDbContext db, DefinitionAccess access)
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
                d.Visibility, d.AllowCopy, d.OwnerId, d.UpdatedAt,
            })
            .ToListAsync(ct);

        var ownerIds = rows.Where(r => r.OwnerId != null).Select(r => r.OwnerId!).Distinct().ToList();
        var names = await db.Users.AsNoTracking().Where(u => ownerIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.DisplayName, ct);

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
            updatedAt   = r.UpdatedAt,
            visibility  = r.IsExample ? "public" : r.Visibility,
            allowCopy   = r.IsExample || r.AllowCopy,
            ownerName   = r.OwnerId is null ? "Meepliton" : names.GetValueOrDefault(r.OwnerId),
            myRole      = r.OwnerId == caller.UserId ? "owner" : memberRoles.GetValueOrDefault(r.Id) ?? "viewer",
        }));
    }

    public async Task<IResult> CreateAsync(DesignerCaller caller, string? name, string? templateId, CancellationToken ct)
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
            foreach (var a in assets)
            {
                var copy = new GameAsset
                {
                    DefinitionId = def.Id, OwnerId = caller.UserId, Name = a.Name,
                    ContentType = a.ContentType, Size = a.Size, Data = a.Data,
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
        ApplyContent(def, content, null, name);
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
        return Results.Ok(new
        {
            id          = a.Def.Id,
            name        = a.Def.Name,
            description = a.Def.Description,
            isExample   = a.Def.IsExample,
            isMine      = a.IsOwner,
            isValid     = a.Def.IsValid,
            revision    = a.Def.Revision,
            visibility  = a.Def.IsExample ? "public" : a.Def.Visibility,
            allowCopy   = a.Def.IsExample || a.Def.AllowCopy,
            ownerName,
            myRole      = a.Role,
            content     = a.Def.Content,
        });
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

        var result = GameEngine.Validate(content);
        var doc = JsonDocument.Parse(content.GetRawText());
        ApplyContent(a.Def, doc, result, null);
        a.Def.Revision = revision + 1;
        a.Def.UpdatedAt = DateTimeOffset.UtcNow;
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

    // ------------------------------------------------------------------ helpers

    internal static string? CleanName(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        name = name.Trim();
        return name.Length > 100 ? name[..100] : name;
    }

    /// <summary>
    /// Copies the content onto the row and refreshes the denormalised columns from it. A valid
    /// definition supplies name, description and player range; an invalid one keeps what it has,
    /// taking over whatever readable values the draft contains.
    /// </summary>
    private static void ApplyContent(GameDefinition def, JsonDocument content, ValidationResult? result, string? nameOverride)
    {
        result ??= GameEngine.Validate(content.RootElement);
        def.Content = content;
        def.IsValid = result.IsValid;
        var meta = content.RootElement.TryGetProperty("meta", out var m) && m.ValueKind == JsonValueKind.Object ? m : default;
        string? Str(string key) => meta.ValueKind == JsonValueKind.Object && meta.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        int? Int(string key) => meta.ValueKind == JsonValueKind.Object && meta.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var i) ? i : null;

        if (result.Game is { } g)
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

    /// <summary>Used by the seeder: refresh a row from validated example content.</summary>
    public static void ApplyExampleContent(GameDefinition def, JsonDocument content) => ApplyContent(def, content, null, null);
}
