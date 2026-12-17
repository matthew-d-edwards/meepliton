using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Microsoft.EntityFrameworkCore;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Uploaded art for a definition: list, upload, delete, and serving the bytes.</summary>
public class AssetService(PlatformDbContext db, DefinitionAccess access)
{
    public const int MaxAssetBytes = 512 * 1024;
    public const int MaxAssetsPerGame = 40;
    public const int MaxAssetBytesPerGame = 8 * 1024 * 1024;

    /// <summary>All the art one account owns, across every game they own (a copy duplicates its art).</summary>
    public const long MaxAssetBytesPerOwner = 64L * 1024 * 1024;

    // Count and size are checked and then a row added: two uploads at once could both pass the check, so they take turns per game.
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> UploadLocks = new();

    private static readonly System.Text.RegularExpressions.Regex AssetName = new("^[a-z0-9_-]{1,40}$");

    public async Task<IResult> ListAssetsAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        var assets = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id)
            .OrderBy(x => x.Name).Select(x => new { id = x.Id, name = x.Name, contentType = x.ContentType, size = x.Size })
            .ToListAsync(ct);
        return Results.Ok(assets);
    }

    public async Task<IResult> UploadAssetAsync(string id, DesignerCaller caller, string? name, byte[] data, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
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

        var gate = UploadLocks.GetOrAdd(id, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        try
        {
        var existing = await db.GameAssets.AsNoTracking().Where(x => x.DefinitionId == id)
            .Select(x => new { x.Name, x.Size }).ToListAsync(ct);
        if (existing.Any(x => x.Name == name)) return Conflict($"This game already has an image called \"{name}\".");
        if (existing.Count >= MaxAssetsPerGame) return Conflict($"A game can have at most {MaxAssetsPerGame} images.");
        if (existing.Sum(x => (long)x.Size) + data.Length > MaxAssetBytesPerGame)
            return Conflict("A game's images can use at most 8 MB in total.");
        if (!caller.IsAdmin && await OwnedBytesAsync(caller.UserId, ct) + data.Length > MaxAssetBytesPerOwner)
            return Conflict("Your games' images can use at most 64 MB in total. Delete some art to make room.");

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
        finally
        {
            gate.Release();
        }
    }

    /// <summary>Bytes of art owned by an account, summed in the database.</summary>
    public async Task<long> OwnedBytesAsync(string ownerId, CancellationToken ct) =>
        await db.GameAssets.AsNoTracking().Where(x => x.OwnerId == ownerId).SumAsync(x => (long)x.Size, ct);

    public async Task<IResult> DeleteAssetAsync(string id, string assetId, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanEdit) return Forbidden("Only the owner and editors can delete art.");
        var asset = await db.GameAssets.FirstOrDefaultAsync(x => x.Id == assetId && x.DefinitionId == id, ct);
        if (asset is null) return Results.NotFound(new { message = "Image not found." });
        db.GameAssets.Remove(asset);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    /// <summary>
    /// Serves the image to anyone who may see its game, or who is seated in a custom room for that game
    /// (people invited by join code). Everyone else, and any missing asset, gets the same 404. Because access
    /// can change, the cache is private and short-lived.
    /// </summary>
    public async Task<IResult> GetAssetAsync(string assetId, DesignerCaller caller, HttpResponse response, CancellationToken ct)
    {
        var owner = await db.GameAssets.AsNoTracking().Where(x => x.Id == assetId)
            .Select(x => x.DefinitionId).FirstOrDefaultAsync(ct);
        if (owner is null) return Results.NotFound();

        var allowed = await access.LoadAsync(owner, caller, ct) is not null
                      || await access.IsSeatedInRoomOfAsync(owner, caller.UserId, ct);
        if (!allowed) return Results.NotFound();

        var asset = await db.GameAssets.AsNoTracking().FirstOrDefaultAsync(x => x.Id == assetId, ct);
        if (asset is null) return Results.NotFound();
        response.Headers["X-Content-Type-Options"] = "nosniff";
        response.Headers["Content-Security-Policy"] = "sandbox";
        response.Headers["Cache-Control"] = "private, max-age=300";
        response.Headers["Cross-Origin-Resource-Policy"] = "same-origin";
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
}
