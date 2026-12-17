using System.Text.Json;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Engine;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Services;

/// <summary>
/// Upserts the engine's example games as public, copyable definitions with no owner. Ids are stable
/// (<c>example-{exampleId}</c>), so running at every startup updates rows in place and never duplicates.
/// </summary>
public class DefinitionSeeder(PlatformDbContext db, ILogger<DefinitionSeeder> logger)
{
    public static string IdFor(string exampleId) => $"example-{exampleId}";

    public async Task SeedAsync(CancellationToken ct = default)
    {
        // Games first, so an example expansion can be checked against the game it extends.
        var seeded = new Dictionary<string, GameDefinition>();
        foreach (var (exampleId, json) in ExampleDefinitions.Games.Concat(ExampleDefinitions.Expansions.Select(e => (e.Id, e.Json))))
        {
            var id = IdFor(exampleId);
            using var parsed = JsonDocument.Parse(json);
            var content = JsonDocument.Parse(parsed.RootElement.GetRawText());

            var def = await db.GameDefinitions.FirstOrDefaultAsync(d => d.Id == id, ct);
            var isNew = def is null;
            def ??= new GameDefinition { Id = id };
            seeded[id] = def;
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
