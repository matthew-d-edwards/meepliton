using System.Text.Json.Nodes;
using Meepliton.Engine;

namespace Meepliton.Api.Services;

/// <summary>Writes a game's declared options in the shape the designer and the room screen read (<c>OptionDef</c> in the frontend types).</summary>
internal static class DesignerOptions
{
    public static JsonArray ToJson(IReadOnlyList<OptionInfo> options)
    {
        var array = new JsonArray();
        foreach (var o in options)
        {
            var entry = new JsonObject { ["id"] = o.Id, ["label"] = o.Label, ["kind"] = o.Kind };
            if (o.Choices is not null)
                entry["choices"] = new JsonArray(o.Choices.Select(c => (JsonNode)new JsonObject { ["value"] = c.Value, ["label"] = c.Label }).ToArray());
            if (o.Min is { } min) entry["min"] = min;
            if (o.Max is { } max) entry["max"] = max;
            entry["default"] = JsonNode.Parse(o.Default.GetRawText());
            array.Add(entry);
        }
        return array;
    }
}
