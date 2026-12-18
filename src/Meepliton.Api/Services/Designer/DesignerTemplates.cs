using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;

namespace Meepliton.Api.Services;

/// <summary>Starter content for new games.</summary>
public static class DesignerTemplates
{
    /// <summary>A tiny, valid, playable race to five points, written in the version and spelling the engine writes. Validates with no warnings.</summary>
    public static JsonDocument Blank(string name)
    {
        var node = JsonNode.Parse($$"""
        {
          "schemaVersion": {{GameEngine.SchemaVersion}},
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
