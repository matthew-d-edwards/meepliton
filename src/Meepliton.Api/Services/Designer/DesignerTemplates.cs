using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;

namespace Meepliton.Api.Services;

/// <summary>Starter content for new games.</summary>
public static class DesignerTemplates
{
    /// <summary>A game with nothing in it: a name and a player range, no description, pieces, places, values, stages or moves. Built up in the Workshop.</summary>
    public static JsonDocument Blank(string name)
    {
        var node = JsonNode.Parse($$"""
        {
          "schemaVersion": {{GameEngine.SchemaVersion}},
          "meta": { "name": "", "minPlayers": 2, "maxPlayers": 4, "teams": "none" },
          "components": [],
          "zones": [],
          "vars": [],
          "functions": [],
          "setup": "",
          "phases": [ { "id": "play", "label": "Play", "active": "current", "prompt": "", "actions": [] } ],
          "actions": [],
          "view": {}
        }
        """)!;
        node["meta"]!["name"] = name;
        return JsonDocument.Parse(node.ToJsonString());
    }
}
