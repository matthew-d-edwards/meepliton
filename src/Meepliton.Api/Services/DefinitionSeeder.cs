using System.Text.Json;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Engine;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Services;

/// <summary>
/// Upserts the engine's example games as public, copyable definitions with no owner. Ids are stable
/// (<c>example-{exampleId}</c>), so running at every startup updates rows in place and never duplicates.
/// An example a newer build stored (a higher <c>schemaVersion</c> than this build writes) is left alone, with its pictures.
/// </summary>
public class DefinitionSeeder(PlatformDbContext db, ILogger<DefinitionSeeder> logger)
{
    public static string IdFor(string exampleId) => $"example-{exampleId}";

    /// <summary>The asset id an example's picture is stored under: stable, so seeding again updates the row instead of adding one.</summary>
    public static string ArtIdFor(string definitionId, string name) => $"{definitionId}-art-{name}";

    /// <summary>The account named as owner of every example picture; it matches no real user, so the art counts against nobody's quota.</summary>
    public const string ArtOwner = "example";

    /// <summary>The example's JSON with the id of each manifest entry that has a shipped picture set to that picture's seeded id.</summary>
    private static string WithSeededArtIds(string json, string definitionId, IReadOnlyList<ExampleArt> art)
    {
        if (art.Count == 0) return json;
        var node = System.Text.Json.Nodes.JsonNode.Parse(json)!;
        if (node["assets"] is System.Text.Json.Nodes.JsonArray manifest)
            foreach (var entry in manifest.OfType<System.Text.Json.Nodes.JsonObject>())
                if (entry["name"] is System.Text.Json.Nodes.JsonValue v && v.TryGetValue<string>(out var name) && art.FirstOrDefault(a => a.Name == name) is { } picture)
                {
                    entry["id"] = ArtIdFor(definitionId, name);
                    // The manifest states the picture's size, so a board picture's shape and a sheet's pixels are known before it loads.
                    if (ImageHeader.Read(picture.Data) is var (width, height))
                    {
                        entry["width"] = width;
                        entry["height"] = height;
                    }
                }
        return node.ToJsonString();
    }

    /// <summary>Adds, updates (when the embedded bytes changed) and removes (when the file is gone) the pictures of one example.</summary>
    private async Task SeedArtAsync(string definitionId, IReadOnlyList<ExampleArt> art, CancellationToken ct)
    {
        var rows = await db.GameAssets.Where(a => a.DefinitionId == definitionId && a.OwnerId == ArtOwner).ToListAsync(ct);
        foreach (var gone in rows.Where(r => art.All(a => ArtIdFor(definitionId, a.Name) != r.Id))) db.GameAssets.Remove(gone);
        foreach (var picture in art)
        {
            var contentType = AssetService.SniffImage(picture.Data);
            if (contentType is null || ImageHeader.Read(picture.Data) is not var (width, height))
            {
                logger.LogWarning("Example art '{File}' of '{Example}' is not a readable PNG, JPEG, GIF or WebP; skipped.", picture.FileName, definitionId);
                continue;
            }
            var hash = AssetService.Hash(picture.Data);
            var id = ArtIdFor(definitionId, picture.Name);
            var row = rows.FirstOrDefault(r => r.Id == id);
            if (row is null)
            {
                db.GameAssets.Add(new GameAsset
                {
                    Id = id, DefinitionId = definitionId, OwnerId = ArtOwner, Name = picture.Name, ContentType = contentType,
                    Size = picture.Data.Length, Data = picture.Data, Width = width, Height = height, Hash = hash,
                });
            }
            else if (row.Hash != hash || row.Name != picture.Name)
            {
                (row.Name, row.ContentType, row.Size, row.Data, row.Width, row.Height, row.Hash) =
                    (picture.Name, contentType, picture.Data.Length, picture.Data, width, height, hash);
            }
        }
    }

    /// <summary>Whether a stored example states a <c>schemaVersion</c> above the one this build's engine writes.</summary>
    private static bool WrittenByNewerBuild(JsonDocument stored) =>
        stored.RootElement.ValueKind == JsonValueKind.Object && stored.RootElement.TryGetProperty("schemaVersion", out var v) &&
        v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var version) && version > GameEngine.SchemaVersion;

    public async Task SeedAsync(CancellationToken ct = default)
    {
        // Games first, so an example expansion can be checked against the game it extends.
        var seeded = new Dictionary<string, GameDefinition>();
        foreach (var (exampleId, json) in ExampleDefinitions.Games.Concat(ExampleDefinitions.Expansions.Select(e => (e.Id, e.Json))))
        {
            var id = IdFor(exampleId);
            var def = await db.GameDefinitions.FirstOrDefaultAsync(d => d.Id == id, ct);
            var isNew = def is null;
            def ??= new GameDefinition { Id = id };
            seeded[id] = def;
            if (!isNew && WrittenByNewerBuild(def.Content))
            {
                // A newer build seeded this row (two builds share the database during a deployment, and after a rollback).
                // This build cannot read that version, and writing its own older example over it would undo the newer one.
                logger.LogWarning("Example game '{ExampleId}' is stored in a newer schemaVersion than this build writes ({Version}); left as it is.",
                    exampleId, GameEngine.SchemaVersion);
                continue;
            }

            var art = ExampleDefinitions.ArtFor(exampleId);
            var content = JsonDocument.Parse(WithSeededArtIds(json, id, art));
            await SeedArtAsync(id, art, ct);
            if (!isNew && def.IsExample && def.Visibility == "public" && def.AllowCopy && def.OwnerId is null &&
                System.Text.Json.Nodes.JsonNode.DeepEquals(
                    System.Text.Json.Nodes.JsonNode.Parse(def.Content.RootElement.GetRawText()),
                    System.Text.Json.Nodes.JsonNode.Parse(content.RootElement.GetRawText())))
            {
                content.Dispose();
                continue; // already up to date
            }

            var extends = GameEngine.ReadSetup(content.RootElement).Extends;
            DefinitionService.ApplyExampleContent(def, content, extends is not null ? seeded.GetValueOrDefault(extends) : null);
            def.OwnerId    = null;
            def.IsExample  = true;
            def.Visibility = "public";
            def.AllowCopy  = true;
            if (!def.IsValid)
                logger.LogWarning("Example game '{ExampleId}' does not validate; it is seeded but cannot be played.", exampleId);

            if (isNew) db.GameDefinitions.Add(def);
            else def.Revision++;
        }
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Example games seeded: {Count}", ExampleDefinitions.All.Count);
    }
}
