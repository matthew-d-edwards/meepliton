using System.Text.Json.Nodes;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Microsoft.EntityFrameworkCore;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Uploaded art for a definition: list, upload, replace, delete, and serving the bytes.</summary>
public class AssetService(PlatformDbContext db, DefinitionAccess access, CheckGate checks, Microsoft.Extensions.Options.IOptions<McpOptions> limits)
{
    public const int MaxAssetBytes = 3 * 1024 * 1024;
    public const int MaxAssetsPerGame = 120;
    public const int MaxAssetBytesPerGame = 40 * 1024 * 1024;

    /// <summary>The longest side of an image, in pixels. Checked from the file header, so a small file that unpacks to a huge picture is refused.</summary>
    public const int MaxPixels = 4096;

    /// <summary>All the art one account owns, across every game they own (a copy duplicates its art).</summary>
    public const long MaxAssetBytesPerOwner = 200L * 1024 * 1024;

    // Count and size are checked and then a row added or changed: two uploads at once could both pass the check, so they take turns per game.
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> UploadLocks = new();

    // The owner quota spans all of an owner's games, so it needs its own lock. Fixed order everywhere: owner lock first, then the game lock.
    // (In-process only, like the game locks: a second API instance would need a database-level guard.)
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> OwnerLocks = new();

    /// <summary>Takes the per-owner art lock; dispose the result to release it. Always take this before any per-game lock.</summary>
    public static async Task<IDisposable> LockOwnerAsync(string ownerId, CancellationToken ct)
    {
        var gate = OwnerLocks.GetOrAdd(ownerId, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        return new Releaser(gate);
    }

    private sealed class Releaser(SemaphoreSlim gate) : IDisposable
    {
        private int _done;
        public void Dispose() { if (Interlocked.Exchange(ref _done, 1) == 0) gate.Release(); }
    }

    private static readonly System.Text.RegularExpressions.Regex AssetName = new("^[a-z0-9_-]{1,40}\\z");

    public static bool IsName(string? name) => name is not null && AssetName.IsMatch(name);

    public async Task<IResult> ListAssetsAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        await FillMissingSizesAsync(id, ct);
        var assets = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id)
            .OrderBy(x => x.Name)
            .Select(x => new { id = x.Id, name = x.Name, contentType = x.ContentType, size = x.Size, width = x.Width, height = x.Height })
            .ToListAsync(ct);
        return Results.Ok(assets);
    }

    /// <summary>
    /// Art uploaded before sizes were kept has no hash, width or height; read them from the files once. The hash marks a row as done,
    /// so a file whose header cannot be read (width stays 0) is not loaded again on every listing.
    /// </summary>
    private async Task FillMissingSizesAsync(string definitionId, CancellationToken ct)
    {
        var old = await db.GameAssets.Where(x => x.DefinitionId == definitionId && x.Hash == "").ToListAsync(ct);
        if (old.Count == 0) return;
        foreach (var asset in old)
        {
            if (ImageHeader.Read(asset.Data) is { } size) (asset.Width, asset.Height) = size;
            asset.Hash = Hash(asset.Data);
        }
        await db.SaveChangesAsync(ct);
    }

    private static object Shape(GameAsset x) => new { id = x.Id, name = x.Name, contentType = x.ContentType, size = x.Size, width = x.Width, height = x.Height };

    /// <summary>The checks every image goes through: not empty, not too big, a real image type, and not too many pixels.</summary>
    /// <remarks>
    /// The bytes that come back are the ones to store: the picture rebuilt from its allowed parts (<see cref="ImageHeader.Clean"/>).
    /// A file not built as its type says is refused there, before its size is read, so nothing damaged is ever kept.
    /// </remarks>
    private static (byte[] Data, string ContentType, int Width, int Height, IResult? Error) Inspect(byte[] data)
    {
        static (byte[], string, int, int, IResult?) No(IResult error) => ([], "", 0, 0, error);
        if (data.Length == 0) return No(Results.BadRequest(new { message = "The file is empty." }));
        if (data.Length > MaxAssetBytes)
            return No(Results.Json(new { message = "Each image can be at most 3 MB." }, statusCode: StatusCodes.Status413PayloadTooLarge));
        var contentType = SniffImage(data);
        if (contentType is null or "image/gif" || ImageHeader.IsAnimated(data))
            return No(Results.BadRequest(new { message = "Only still PNG, JPEG and WebP images are allowed." }));
        if (ImageHeader.Clean(data) is not { } clean || ImageHeader.Read(clean) is not var (width, height) || ImageHeader.Largest(clean) is not var (widest, tallest))
            return No(Results.BadRequest(new { message = "The image could not be read; the file may be damaged." }));
        // Every size the file states is held to the limit, not only the one it shows first.
        if (widest > MaxPixels || tallest > MaxPixels)
            return No(Results.BadRequest(new { message = $"Images can be at most {MaxPixels} x {MaxPixels} pixels; this one is {widest} x {tallest}." }));
        return (clean, contentType, width, height, null);
    }

    public static string Hash(byte[] data) => Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(data));

    public async Task<IResult> UploadAssetAsync(string id, DesignerCaller caller, string? name, byte[] data, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("Only the owner and editors can upload art.");

        if (!IsName(name))
            return Results.BadRequest(new { message = "The name must be 1-40 characters: lowercase letters, digits, - or _." });
        (data, var contentType, var width, var height, var error) = Inspect(data);
        if (error is not null) return error;

        using var ownerLock = await LockOwnerAsync(caller.UserId, ct);
        var gate = UploadLocks.GetOrAdd(id, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        try
        {
            var refused = await NoRoomAsync(id, caller, data.Length, ct);
            if (refused is not null && await ReclaimAsync(a.Def, ct)) refused = await NoRoomAsync(id, caller, data.Length, ct);
            if (refused is not null) return Conflict(refused);

            var asset = new GameAsset
            {
                DefinitionId = id, OwnerId = caller.UserId, Name = name!,
                ContentType = contentType, Size = data.Length, Data = data, Width = width, Height = height, Hash = Hash(data),
            };
            db.GameAssets.Add(asset);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/assets/{asset.Id}", Shape(asset));
        }
        finally
        {
            gate.Release();
        }
    }

    /// <summary>
    /// Puts new bytes into an existing image, keeping its id and name, so the art can be improved without touching the rules.
    /// The new file must fit the same limits; the space the old file used is given back before the check.
    /// </summary>
    public async Task<IResult> ReplaceAssetAsync(string id, string assetId, DesignerCaller caller, byte[] data, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("Only the owner and editors can replace art.");
        (data, var contentType, var width, var height, var error) = Inspect(data);
        if (error is not null) return error;

        // The owner whose quota the bytes count against is the image's first uploader; lock that owner, then the game.
        var assetOwner = await db.GameAssets.AsNoTracking().Where(x => x.Id == assetId && x.DefinitionId == id).Select(x => x.OwnerId).FirstOrDefaultAsync(ct);
        if (assetOwner is null) return Results.NotFound(new { message = "Image not found." });
        using var ownerLock = await LockOwnerAsync(assetOwner, ct);
        var gate = UploadLocks.GetOrAdd(id, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        try
        {
            var asset = await db.GameAssets.FirstOrDefaultAsync(x => x.Id == assetId && x.DefinitionId == id, ct);
            if (asset is null) return Results.NotFound(new { message = "Image not found." });

            var others = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id && x.Id != assetId).SumAsync(x => (long)x.Size, ct);
            if (others + data.Length > MaxAssetBytesPerGame) return Conflict("A game's images can use at most 40 MB in total.");
            // The bytes count against whoever uploaded the image first, which is who they were counted against already.
            if (!caller.IsAdmin && await OwnedBytesAsync(asset.OwnerId, ct) - asset.Size + data.Length > MaxAssetBytesPerOwner)
                return Conflict("These images would use more than 200 MB in total. Delete some art to make room.");

            (asset.ContentType, asset.Size, asset.Data, asset.Width, asset.Height, asset.Hash) = (contentType, data.Length, data, width, height, Hash(data));
            // The game moves on a revision with its picture: a save that read the game before this is refused, like any other.
            return await SaveOnAsync([a.Def], () => Results.Ok(new
            {
                id = asset.Id, name = asset.Name, contentType = asset.ContentType, size = asset.Size, width = asset.Width, height = asset.Height, revision = a.Def.Revision,
            }), ct);
        }
        finally
        {
            gate.Release();
        }
    }

    /// <summary>Bytes of art owned by an account, summed in the database.</summary>
    public async Task<long> OwnedBytesAsync(string ownerId, CancellationToken ct) =>
        await db.GameAssets.AsNoTracking().Where(x => x.OwnerId == ownerId).SumAsync(x => (long)x.Size, ct);

    /// <summary>Why a game has no room for another picture of this size; null when it has.</summary>
    private async Task<string?> NoRoomAsync(string id, DesignerCaller caller, int bytes, CancellationToken ct)
    {
        var existing = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id).Select(x => x.Size).ToListAsync(ct);
        if (existing.Count >= MaxAssetsPerGame) return $"A game can have at most {MaxAssetsPerGame} images.";
        if (existing.Sum(x => (long)x) + bytes > MaxAssetBytesPerGame) return "A game's images can use at most 40 MB in total.";
        return !caller.IsAdmin && await OwnedBytesAsync(caller.UserId, ct) + bytes > MaxAssetBytesPerOwner
            ? "Your games' images can use at most 200 MB in total. Delete some art to make room." : null;
    }

    /// <summary>
    /// Taking a picture out of a game in the editor keeps its bytes, so it can be undone. They go when the room is needed: a day
    /// or more old and not listed by the saved game or by any expansion of it. This is housekeeping and tells the caller nothing:
    /// every expansion's list is read, whoever owns it, so that nobody's upload throws away what another person's expansion lists.
    /// A table still open on an older version may lose such a picture; a picture that is gone never stops a game.
    /// </summary>
    private async Task<bool> ReclaimAsync(GameDefinition game, CancellationToken ct)
    {
        var lists = new[] { game.Content }.Concat(await db.GameDefinitions.AsNoTracking().Where(d => d.ExtendsId == game.Id).Select(d => d.Content).ToListAsync(ct))
            .Select(c => JsonNode.Parse(c.RootElement.GetRawText()) as JsonObject ?? []).ToList();
        var before = DateTimeOffset.UtcNow.AddDays(-1);
        var old = await db.GameAssets.Where(x => x.DefinitionId == game.Id && x.CreatedAt < before).ToListAsync(ct);
        var gone = old.Where(x => lists.All(l => PictureRefs.NameOf(l, x.Id) is null)).ToList();
        if (gone.Count == 0) return false;
        db.GameAssets.RemoveRange(gone);
        await db.SaveChangesAsync(ct);
        return true;
    }

    /// <summary>
    /// The definitions a picture of a game is answered for and followed through: the game, then the expansions of it that the
    /// caller may edit. Any other expansion, a private one of someone else above all, is never read: it neither keeps a picture,
    /// nor is told of, nor is changed.
    /// </summary>
    private async Task<List<GameDefinition>> WithinReachAsync(GameDefinition game, DesignerCaller caller, CancellationToken ct)
    {
        var editorOf = db.GameDefinitionMembers.Where(m => m.UserId == caller.UserId && m.Role == "editor").Select(m => m.DefinitionId);
        return [game, .. await db.GameDefinitions
            .Where(d => d.ExtendsId == game.Id && !d.IsExample && (d.OwnerId == caller.UserId || editorOf.Contains(d.Id))).OrderBy(d => d.Id).ToListAsync(ct)];
    }

    private const string Changed = "This game was changed elsewhere. Reload it and try again.";

    /// <summary>
    /// Writes what the caller changed and moves each definition it read on by one revision, in one transaction. A save that
    /// came in since the read refuses this; one that read before this and comes after is refused itself.
    /// </summary>
    private async Task<IResult> SaveOnAsync(IEnumerable<GameDefinition> read, Func<IResult> done, CancellationToken ct)
    {
        foreach (var definition in read) definition.Revision++;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return Conflict(Changed);
        }
        return done();
    }

    private static JsonObject Read(GameDefinition d) => JsonNode.Parse(d.Content.RootElement.GetRawText()) as JsonObject ?? [];

    /// <summary>True when a room still open may show the game's pictures: one playing it, or playing it as an expansion.</summary>
    public async Task<bool> RoomsOpenAsync(GameDefinition game, CancellationToken ct)
    {
        var open = db.Rooms.AsNoTracking().Where(r => r.Status != RoomStatus.Closed && r.Status != RoomStatus.Finished);
        if (await open.AnyAsync(r => r.DefinitionId == game.Id, ct)) return true;
        if (game.ExtendsId is not { } baseId) return false;
        var options = await open.Where(r => r.DefinitionId == baseId).Select(r => r.GameOptions).ToListAsync(ct);
        return options.Any(o => DefinitionAccess.ReadExpansionIds(o).Contains(game.Id));
    }

    /// <summary>
    /// Takes back a picture just uploaded whose save failed. No saved game has named it, so nothing can be showing it and open
    /// rooms are no reason to keep it; one the stored game does list stays.
    /// </summary>
    public virtual async Task DiscardUnsavedAsync(string id, string assetId, CancellationToken ct)
    {
        db.ChangeTracker.Clear(); // what the failed save left behind must not be written now
        var game = await db.GameDefinitions.AsNoTracking().FirstOrDefaultAsync(d => d.Id == id, ct);
        var asset = await db.GameAssets.FirstOrDefaultAsync(x => x.Id == assetId && x.DefinitionId == id, ct);
        if (asset is null || (game is not null && PictureRefs.NameOf(Read(game), assetId) is not null)) return;
        db.GameAssets.Remove(asset);
        await db.SaveChangesAsync(ct);
    }

    /// <param name="Uses">Where fields hold the picture's name outright.</param>
    /// <param name="BuiltByLooks">A look of the game, or of an expansion read, works its picture out by a rule.</param>
    /// <param name="Read">The definitions read, to be held to the revision they were read at.</param>
    public sealed record PictureUse(PictureRefs.Use Uses, bool BuiltByLooks, List<GameDefinition> Read);

    /// <summary>
    /// Where a picture is used by its game and the expansions of it within the caller's reach (<see cref="WithinReachAsync"/>),
    /// under every name it is listed by there or in the game.
    /// </summary>
    public async Task<PictureUse> UsesAsync(GameDefinition game, DesignerCaller caller, string assetId, CancellationToken ct)
    {
        var read = await WithinReachAsync(game, caller, ct);
        var names = PictureRefs.NamesOf(Read(game), assetId);
        var uses = new PictureRefs.Use();
        var built = false;
        foreach (var definition in read)
        {
            var content = Read(definition);
            var found = PictureRefs.Read(content);
            built |= found.BuiltByLooks;
            if (definition == game) found.AddTo(uses, names);
            else found.AddTo(uses, names.Concat(PictureRefs.NamesOf(content, assetId)), where => "an expansion: " + where);
        }
        return new PictureUse(uses, built, read);
    }

    /// <summary>
    /// True when rules of any of these games add spaces, which may name a picture each. That reads every rule, so it is done in a
    /// slot of the <see cref="CheckGate"/>, and in nothing else: the games were read before and whatever is written comes after,
    /// so the slot is held across no database work and no lock. Null when no slot came free.
    /// </summary>
    public async Task<bool?> AddSpacesAsync(DesignerCaller caller, IEnumerable<JsonObject> games, CancellationToken ct)
    {
        var (refused, answer) = await checks.RunAsync(caller.UserId, TimeSpan.FromMilliseconds(limits.Value.ValidationQueueMilliseconds * 5),
            () => Task.FromResult((object)games.Any(PictureRefs.AddsSpaces)), ct);
        return refused == WorkGate.Refusal.None ? (bool)answer! : null;
    }

    public static IResult Busy() =>
        Results.Json(new { message = "Games are being checked already. Try again in a moment." }, statusCode: StatusCodes.Status429TooManyRequests);

    /// <summary>
    /// Deletes a picture nothing within the caller's reach names. One that rules may come to is deleted only when
    /// <paramref name="confirm"/> is set. The delete and (with <paramref name="unlist"/>) taking it off the game's own list are
    /// one transaction with the revisions of what was read, held to <paramref name="revision"/> when one is given; the game moves
    /// on a revision.
    /// </summary>
    /// <remarks>
    /// Open rooms are no reason to refuse. A room may open at any moment, so a check for them could only ever be out of date; and
    /// a picture that is gone never stops a game: the table draws the piece, place or board without it.
    /// </remarks>
    public async Task<IResult> DeleteAssetAsync(string id, string assetId, DesignerCaller caller, bool confirm, CancellationToken ct, int? revision = null, bool unlist = false)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("Only the owner and editors can delete art.");
        if (revision is { } held && a.Def.Revision != held) return Results.Conflict(new { message = Changed, revision = a.Def.Revision });
        var asset = await db.GameAssets.FirstOrDefaultAsync(x => x.Id == assetId && x.DefinitionId == id, ct);
        if (asset is null) return Results.NotFound(new { message = "Image not found." });
        var use = await UsesAsync(a.Def, caller, assetId, ct);
        if (use.Uses.Count > 0)
            return Results.Json(new { message = "That picture is still used.", usedIn = use.Uses.Where, usedInCount = use.Uses.Count }, statusCode: StatusCodes.Status409Conflict);
        // Confirmed, the answer would change nothing: the rules are not read at all.
        if (!confirm)
        {
            var may = use.BuiltByLooks ? true : await AddSpacesAsync(caller, use.Read.Select(Read), ct);
            if (may is null) return Busy();
            if (may.Value)
                return Results.Json(new { message = "Rules of this game put picture names together, so they may use this picture. Confirm to delete it anyway.", mayBeUsedByRules = true },
                    statusCode: StatusCodes.Status409Conflict);
        }
        db.GameAssets.Remove(asset);
        if (unlist)
        {
            var content = Read(a.Def);
            foreach (var entry in (content["assets"] as JsonArray)?.OfType<JsonObject>().Where(x => x["id"]?.ToString() == assetId).ToList() ?? [])
                entry.Parent!.AsArray().Remove(entry);
            (a.Def.Content, a.Def.UpdatedAt) = (System.Text.Json.JsonDocument.Parse(content.ToJsonString()), DateTimeOffset.UtcNow);
        }
        return await SaveOnAsync(use.Read, () => Results.Ok(new { revision = a.Def.Revision, mayBeUsedByRules = confirm }), ct);
    }

    /// <summary>
    /// Follows a picture's new name through the expansions of the game that the caller may edit, for the caller's save of the
    /// game to write in the same transaction; no other expansion is touched. Gives back what was read, as it was before the
    /// change. An expansion that lists another picture under the old name is left as it is. The rename is refused when an expansion
    /// it would rewrite lists another picture under the new name.
    /// </summary>
    public async Task<List<JsonObject>> RenameInExpansionsAsync(GameDefinition game, DesignerCaller caller, string assetId, string name, string newName, CancellationToken ct)
    {
        var read = new List<JsonObject>();
        foreach (var expansion in (await WithinReachAsync(game, caller, ct)).Skip(1))
        {
            var content = Read(expansion);
            read.Add(Read(expansion));
            if (PictureRefs.IdOf(content, name) is { } other && other != assetId) continue;
            PictureRefs.Rename(content, assetId, name, newName);
            // Its own picture under the new name would be shown where this one was.
            if (!JsonNode.DeepEquals(content, read[^1]) && PictureRefs.ListsAnother(read[^1], newName, assetId))
                throw new McpToolException("conflict", $"The expansion \"{expansion.Name}\" has its own picture called \"{newName}\", so the rename would change what it shows. Pick another name.");
            (expansion.Content, expansion.UpdatedAt) = (System.Text.Json.JsonDocument.Parse(content.ToJsonString()), DateTimeOffset.UtcNow);
            expansion.Revision++;
        }
        return read;
    }

    /// <summary>Forgets what a failed save left to be written.</summary>
    public void Forget() => db.ChangeTracker.Clear();

    /// <summary>
    /// Serves the image to anyone who may see its game, or who is seated in a custom room for that game
    /// (people invited by join code). Everyone else, and any missing asset, gets the same 404. Access can change and
    /// art can be replaced, so the browser may keep the bytes but must ask again each time (a strong ETag makes that a
    /// cheap 304 when nothing changed).
    /// </summary>
    public async Task<IResult> GetAssetAsync(string assetId, DesignerCaller caller, HttpContext http, CancellationToken ct)
    {
        var meta = await db.GameAssets.AsNoTracking().Where(x => x.Id == assetId)
            .Select(x => new { x.DefinitionId, x.Hash, x.Name, x.ContentType }).FirstOrDefaultAsync(ct);
        if (meta is null) return Results.NotFound();

        var allowed = await access.LoadAsync(meta.DefinitionId, caller, ct) is not null
                      || await access.IsSeatedInRoomOfAsync(meta.DefinitionId, caller.UserId, ct);
        if (!allowed) return Results.NotFound();

        var response = http.Response;
        response.Headers["X-Content-Type-Options"] = "nosniff";
        response.Headers["Content-Security-Policy"] = "sandbox";
        response.Headers["Cache-Control"] = "private, no-cache";
        response.Headers["Cross-Origin-Resource-Policy"] = "same-origin";
        // Shown, never offered as a download under a name of the uploader's making: the name is the picture's own (a-z, 0-9, - and _).
        if (IsName(meta.Name)) response.Headers.ContentDisposition = $"inline; filename=\"{meta.Name}.{meta.ContentType.Split('/')[^1]}\"";

        if (meta.Hash.Length > 0)
        {
            var tag = $"\"{meta.Hash}\"";
            response.Headers.ETag = tag;
            if (Matches(http.Request.Headers.IfNoneMatch, tag)) return Results.StatusCode(StatusCodes.Status304NotModified);
        }

        var asset = await db.GameAssets.AsNoTracking().FirstOrDefaultAsync(x => x.Id == assetId, ct);
        if (asset is null) return Results.NotFound();
        if (meta.Hash.Length == 0) response.Headers.ETag = $"\"{Hash(asset.Data)}\"";
        return Results.Bytes(asset.Data, asset.ContentType);
    }

    /// <summary>True when an <c>If-None-Match</c> header lists the tag (or <c>*</c>); a weak <c>W/</c> prefix is ignored, as the comparison for GET allows.</summary>
    private static bool Matches(Microsoft.Extensions.Primitives.StringValues header, string tag) =>
        header.SelectMany(h => (h ?? "").Split(',')).Select(t => t.Trim()).Any(t => t == "*" || (t.StartsWith("W/") ? t[2..] : t) == tag);

    /// <summary>Identifies PNG, JPEG, WebP and GIF by file signature; anything else is null.</summary>
    public static string? SniffImage(ReadOnlySpan<byte> d)
    {
        if (d.Length >= 8 && d[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return "image/png";
        if (d.Length >= 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF) return "image/jpeg";
        if (d.Length >= 6 && (d[..6].SequenceEqual("GIF87a"u8) || d[..6].SequenceEqual("GIF89a"u8))) return "image/gif";
        if (d.Length >= 12 && d[..4].SequenceEqual("RIFF"u8) && d[8..12].SequenceEqual("WEBP"u8)) return "image/webp";
        return null;
    }
}
