using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Api.Data;
using Meepliton.Api.Helpers;
using Meepliton.Api.Models;
using Meepliton.Engine;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Services;

/// <summary>The signed-in user making a designer request.</summary>
public sealed record DesignerCaller(string UserId, bool IsAdmin);

/// <summary>
/// Business logic and every permission check for data-driven game definitions and their art.
/// Endpoints stay thin: they bind the request and hand it to this service, which answers with the
/// final HTTP result. A game the caller may not see always answers 404 (never 403).
/// </summary>
public class DesignerService(PlatformDbContext db, RoomService rooms)
{
    public const int MaxAssetBytes = 512 * 1024;
    public const int MaxAssetsPerGame = 40;
    public const int MaxAssetBytesPerGame = 8 * 1024 * 1024;
    public const int MaxSimulatedGames = 200;
    public static readonly TimeSpan SimulationBudget = TimeSpan.FromSeconds(10);

    private static readonly SemaphoreSlim SimulationSlots = new(4, 4);
    private static readonly System.Text.RegularExpressions.Regex AssetName = new("^[a-z0-9_-]{1,40}$");

    // ------------------------------------------------------------------ access

    private sealed record Access(GameDefinition Def, DesignerCaller Caller, string? MemberRole)
    {
        public bool IsOwner  => Def.OwnerId is not null && Def.OwnerId == Caller.UserId;
        public bool IsPublic => Def.IsExample || Def.Visibility == "public";
        public bool CanSee   => IsOwner || MemberRole is not null || Caller.IsAdmin || IsPublic;
        public bool CanEdit  => !Def.IsExample && (IsOwner || MemberRole == "editor");
        public bool CanPlay  => IsOwner || MemberRole is not null || IsPublic;
        public bool CanCopy  => CanSee && (IsOwner || Def.IsExample || Def.AllowCopy);
        public string Role   => IsOwner ? "owner" : MemberRole ?? "viewer";
    }

    private async Task<Access?> LoadAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var def = await db.GameDefinitions.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (def is null) return null;
        var role = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.DefinitionId == id && m.UserId == caller.UserId)
            .Select(m => m.Role).FirstOrDefaultAsync(ct);
        var access = new Access(def, caller, role);
        return access.CanSee ? access : null;
    }

    private static IResult NotFound() => Results.NotFound(new { message = "Game not found." });
    private static IResult Forbidden(string message) => Results.Json(new { message }, statusCode: StatusCodes.Status403Forbidden);

    private async Task<string?> OwnerNameAsync(string? ownerId, CancellationToken ct) =>
        ownerId is null ? "Meepliton"
            : await db.Users.AsNoTracking().Where(u => u.Id == ownerId).Select(u => u.DisplayName).FirstOrDefaultAsync(ct);

    // ------------------------------------------------------------------ definitions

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
            var template = await LoadAsync(templateId, caller, ct);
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
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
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
            ownerName   = await OwnerNameAsync(a.Def.OwnerId, ct),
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
        var a = await LoadAsync(id, caller, ct);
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

    public async Task<IResult> DeleteAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (a.Def.IsExample) return Forbidden("Example games cannot be deleted.");
        if (!a.IsOwner && !caller.IsAdmin) return Forbidden("Only the owner can delete this game.");

        db.GameAssets.RemoveRange(await db.GameAssets.Where(x => x.DefinitionId == id).ToListAsync(ct));
        db.GameDefinitionMembers.RemoveRange(await db.GameDefinitionMembers.Where(x => x.DefinitionId == id).ToListAsync(ct));
        db.GameDefinitions.Remove(a.Def);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    // ------------------------------------------------------------------ language tools

    public static IResult Catalog() => Results.Ok(GameEngine.Catalog());

    public static IResult Validate(JsonElement content)
    {
        var result = GameEngine.Validate(content);
        return Results.Ok(new { diagnostics = Diagnostics(result.Diagnostics), normalized = result.Normalized });
    }

    public static IResult Parse(string? text, string? kind)
    {
        if (text is null || !IsKind(kind)) return Results.BadRequest(new { message = "text and kind (\"expr\" or \"script\") are required." });
        var result = GameEngine.ParseText(text, kind!);
        return Results.Ok(new { node = result.Node, diagnostics = Diagnostics(result.Diagnostics) });
    }

    public static IResult Format(JsonElement node, string? kind)
    {
        if (!IsKind(kind) || node.ValueKind == JsonValueKind.Undefined)
            return Results.BadRequest(new { message = "node and kind (\"expr\" or \"script\") are required." });
        try
        {
            return Results.Ok(new { text = GameEngine.FormatText(node, kind!) });
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or JsonException or KeyNotFoundException or FormatException)
        {
            return Results.BadRequest(new { message = "That node cannot be written as text: " + ex.Message });
        }
    }

    public async Task<IResult> SimulateAsync(JsonElement content, int players, int games, CancellationToken ct)
    {
        if (games < 1 || games > MaxSimulatedGames)
            return Results.BadRequest(new { message = $"games must be between 1 and {MaxSimulatedGames}." });

        var result = GameEngine.Validate(content);
        if (!result.IsValid) return Results.BadRequest(new { diagnostics = Diagnostics(result.Diagnostics) });
        var game = result.Game!;
        if (players < game.MinPlayers || players > game.MaxPlayers)
            return Results.BadRequest(new { message = $"{game.Name} needs {game.MinPlayers}-{game.MaxPlayers} players." });

        if (!await SimulationSlots.WaitAsync(0, ct))
            return Results.Json(new { message = "The simulator is busy. Try again in a moment." }, statusCode: StatusCodes.Status429TooManyRequests);
        try
        {
            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(SimulationBudget);
            var seed = BitConverter.ToUInt64(System.Security.Cryptography.RandomNumberGenerator.GetBytes(8));
            try
            {
                var report = await Task.Run(() => GameEngine.Simulate(game, players, games, seed, cts.Token), cts.Token);
                return Results.Ok(report);
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                return Results.Json(new { message = $"The simulation took longer than {SimulationBudget.TotalSeconds:0} seconds. Try fewer games." },
                    statusCode: StatusCodes.Status408RequestTimeout);
            }
        }
        finally
        {
            SimulationSlots.Release();
        }
    }

    // ------------------------------------------------------------------ play

    public async Task<IResult> PlayAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanPlay) return Forbidden("You do not have access to play this game.");

        var result = GameEngine.Validate(a.Def.Content.RootElement);
        if (!result.IsValid || result.Normalized is null)
            return Results.BadRequest(new { diagnostics = Diagnostics(result.Diagnostics) });

        var options = JsonDocument.Parse(
            $"{{\"definitionId\":{JsonSerializer.Serialize(a.Def.Id)},\"definition\":{result.Normalized.RootElement.GetRawText()}}}");
        var room = await rooms.CreateRoomAsync(caller.UserId, "custom", options, ct);
        return Results.Ok(new { roomId = room.Id, joinCode = room.JoinCode });
    }

    // ------------------------------------------------------------------ sharing and members

    public async Task<IResult> SetSharingAsync(string id, DesignerCaller caller, string? visibility, bool allowCopy, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (visibility is not ("private" or "public"))
            return Results.BadRequest(new { message = "visibility must be \"private\" or \"public\"." });
        if (a.Def.IsExample) return Forbidden("Example games are always public.");
        if (!a.IsOwner && !caller.IsAdmin) return Forbidden("Only the owner can change sharing.");

        if (!a.IsOwner)
        {
            // An admin who is not the owner may only take a game down.
            if (visibility != "private") return Forbidden("Admins can only make a game private.");
            a.Def.Visibility = "private";
        }
        else
        {
            if (visibility == "public" && !a.Def.IsValid)
                return Results.BadRequest(new { message = "A game can only be made public while it is valid." });
            a.Def.Visibility = visibility;
            a.Def.AllowCopy = allowCopy;
        }
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    public async Task<IResult> ListMembersAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.IsOwner && a.MemberRole != "editor" && !caller.IsAdmin)
            return Forbidden("Only the owner, editors and admins can see who a game is shared with.");

        var rows = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.DefinitionId == id)
            .Join(db.Users, m => m.UserId, u => u.Id,
                (m, u) => new { m.UserId, u.DisplayName, u.AvatarUrl, u.Email, m.Role, m.AddedAt })
            .OrderBy(x => x.AddedAt)
            .ToListAsync(ct);
        return Results.Ok(rows.Select(x => MemberDto(x.UserId, x.DisplayName, x.AvatarUrl, x.Email, x.Role)));
    }

    public async Task<IResult> AddMemberAsync(string id, DesignerCaller caller, string? email, string? role, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.IsOwner) return Forbidden("Only the owner can add people to a game.");
        if (role is not ("editor" or "tester")) return Results.BadRequest(new { message = "role must be \"editor\" or \"tester\"." });
        if (string.IsNullOrWhiteSpace(email)) return Results.BadRequest(new { message = "email is required." });

        var normalized = email.Trim().ToUpperInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized, ct);
        if (user is null) return Results.NotFound(new { message = "No account uses that email address." });
        if (user.Id == a.Def.OwnerId) return Results.Conflict(new { message = "That person owns this game." });
        if (await db.GameDefinitionMembers.AnyAsync(m => m.DefinitionId == id && m.UserId == user.Id, ct))
            return Results.Conflict(new { message = "That person already has access to this game." });

        db.GameDefinitionMembers.Add(new GameDefinitionMember { DefinitionId = id, UserId = user.Id, Role = role });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException) // lost a race with the unique (DefinitionId, UserId) index
        {
            return Results.Conflict(new { message = "That person already has access to this game." });
        }
        return Results.Ok(MemberDto(user.Id, user.DisplayName, user.AvatarUrl, user.Email, role));
    }

    public async Task<IResult> RemoveMemberAsync(string id, string userId, DesignerCaller caller, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.IsOwner && userId != caller.UserId)
            return Forbidden("Only the owner can remove other people.");

        var member = await db.GameDefinitionMembers.FirstOrDefaultAsync(m => m.DefinitionId == id && m.UserId == userId, ct);
        if (member is null) return Results.NotFound(new { message = "That person is not a member of this game." });
        db.GameDefinitionMembers.Remove(member);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static object MemberDto(string userId, string displayName, string? avatarUrl, string? email, string role) => new
    {
        userId, displayName, avatarUrl = AvatarHelper.ResolveAvatarUrl(avatarUrl, email), role,
    };

    // ------------------------------------------------------------------ assets

    public async Task<IResult> ListAssetsAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        var assets = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id)
            .OrderBy(x => x.Name).Select(x => new { id = x.Id, name = x.Name, contentType = x.ContentType, size = x.Size })
            .ToListAsync(ct);
        return Results.Ok(assets);
    }

    public async Task<IResult> UploadAssetAsync(string id, DesignerCaller caller, string? name, string? fileName, byte[] data, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("Only the owner and editors can upload art.");

        if (name is null || !AssetName.IsMatch(name))
            return Results.BadRequest(new { message = "The name must be 1-40 characters: lowercase letters, digits, - or _." });
        if (data.Length == 0) return Results.BadRequest(new { message = "The file is empty." });
        if (data.Length > MaxAssetBytes)
            return Results.Json(new { message = "Each image can be at most 512 KB." }, statusCode: StatusCodes.Status413PayloadTooLarge);
        var contentType = SniffImage(data);
        if (contentType is null)
            return Results.BadRequest(new { message = "Only PNG, JPEG, WebP and GIF images are allowed." });

        var existing = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id)
            .Select(x => new { x.Name, x.Size }).ToListAsync(ct);
        if (existing.Any(x => x.Name == name)) return Results.Conflict(new { message = $"This game already has an image called \"{name}\"." });
        if (existing.Count >= MaxAssetsPerGame) return Results.Conflict(new { message = $"A game can have at most {MaxAssetsPerGame} images." });
        if (existing.Sum(x => (long)x.Size) + data.Length > MaxAssetBytesPerGame)
            return Results.Conflict(new { message = "A game's images can use at most 8 MB in total." });

        var asset = new GameAsset
        {
            DefinitionId = id, OwnerId = caller.UserId, Name = name,
            ContentType = contentType, Size = data.Length, Data = data,
        };
        db.GameAssets.Add(asset);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/assets/{asset.Id}",
            new { id = asset.Id, name = asset.Name, contentType = asset.ContentType, size = asset.Size });
    }

    public async Task<IResult> DeleteAssetAsync(string id, string assetId, DesignerCaller caller, CancellationToken ct)
    {
        var a = await LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("Only the owner and editors can delete art.");
        var asset = await db.GameAssets.FirstOrDefaultAsync(x => x.Id == assetId && x.DefinitionId == id, ct);
        if (asset is null) return Results.NotFound(new { message = "Image not found." });
        db.GameAssets.Remove(asset);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    public async Task<IResult> GetAssetAsync(string assetId, HttpResponse response, CancellationToken ct)
    {
        var asset = await db.GameAssets.AsNoTracking().FirstOrDefaultAsync(x => x.Id == assetId, ct);
        if (asset is null) return Results.NotFound();
        response.Headers["X-Content-Type-Options"] = "nosniff";
        response.Headers["Content-Security-Policy"] = "sandbox";
        response.Headers["Cache-Control"] = "private, max-age=31536000, immutable";
        return Results.Bytes(asset.Data, asset.ContentType);
    }

    /// <summary>Identifies PNG, JPEG, WebP and GIF by file signature; anything else is null.</summary>
    public static string? SniffImage(ReadOnlySpan<byte> d)
    {
        if (d.Length >= 8 && d[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "image/png";
        if (d.Length >= 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF) return "image/jpeg";
        if (d.Length >= 6 && (d[..6].SequenceEqual("GIF87a"u8) || d[..6].SequenceEqual("GIF89a"u8))) return "image/gif";
        if (d.Length >= 12 && d[..4].SequenceEqual("RIFF"u8) && d[8..12].SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }

    // ------------------------------------------------------------------ helpers

    private static bool IsKind(string? kind) => kind is "expr" or "script";

    private static string? CleanName(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        name = name.Trim();
        return name.Length > 100 ? name[..100] : name;
    }

    public static object[] Diagnostics(IReadOnlyList<Diagnostic> diagnostics) =>
        diagnostics.Select(d => (object)new { severity = d.Severity, path = d.Path, message = d.Message, line = d.Line, column = d.Column }).ToArray();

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

/// <summary>Starter content for new games.</summary>
public static class DesignerTemplates
{
    /// <summary>A tiny, valid, playable race to five points. Validates with no warnings.</summary>
    public static JsonDocument Blank(string name)
    {
        var node = JsonNode.Parse("""
        {
          "schemaVersion": 1,
          "meta": { "name": "", "description": "A blank game to start from: take turns scoring points, first to 5 wins.",
                    "minPlayers": 2, "maxPlayers": 4, "teams": "none" },
          "components": [ { "id": "tokens", "zone": "table", "props": { "kind": "token" }, "count": 3 } ],
          "zones": [ { "id": "table", "label": "Table", "scope": "shared", "visibility": "public", "layout": "pile" } ],
          "vars": [ { "id": "score", "scope": "player", "initial": 0, "label": "Score", "show": true } ],
          "functions": [],
          "setup": "",
          "phases": [ { "id": "play", "label": "Play", "active": "current", "prompt": "Take your turn", "actions": [ "scorePoint" ] } ],
          "actions": [ { "id": "scorePoint", "label": "Score a point", "params": [], "require": [],
                         "effect": "me.score += 1; if (me.score >= 5) { endGame([me]); } else { current = next(current); }" } ],
          "view": { "card": { "label": "\"card\"", "color": "\"plain\"" }, "status": "\"First to 5 points wins\"" }
        }
        """)!;
        node["meta"]!["name"] = name;
        return JsonDocument.Parse(node.ToJsonString());
    }
}
