using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Api.Data;
using Meepliton.Engine;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Meepliton.Tests.Integration;

/// <summary>
/// "New game" makes an empty game, which cannot be played. Tests that need a game that runs (rooms, previews, simulations)
/// swap in this small race to five points. It is written straight to the database, so the revision stays at 1.
/// </summary>
public static class TestGames
{
    public static JsonDocument Playable(string name)
    {
        var node = JsonNode.Parse($$"""
        {
          "schemaVersion": {{GameEngine.SchemaVersion}},
          "meta": { "name": "", "description": "A small game for tests: take turns scoring points, first to 5 wins.",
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

    /// <summary>Replace the content of a game just made with "New game" by <see cref="Playable"/>.</summary>
    public static async Task MakePlayableAsync(IServiceProvider services, string id)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var def = await db.GameDefinitions.FindAsync(id) ?? throw new InvalidOperationException($"No game {id}.");
        def.Content = Playable(def.Name);
        def.Description = "A small game for tests: take turns scoring points, first to 5 wins.";
        def.IsValid = true;
        await db.SaveChangesAsync();
    }
}
