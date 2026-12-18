using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Meepliton.Api.Services;

/// <summary>
/// Turns engine diagnostics into the tools' <c>problems</c>: the same fields plus <c>thing</c>, the label (else id) of the
/// nearest enclosing object on the path, so "actions[2].effect" reads as "Play card".
/// </summary>
public static partial class McpProblems
{
    [GeneratedRegex(@"([^.\[\]]+)|\[(\d+)\]")]
    private static partial Regex Segment();

    /// <summary>The most problems one answer lists; the rest are counted in a closing note.</summary>
    public const int MaxProblems = 50;

    public static JsonArray Shape(JsonNode? diagnostics, JsonNode? content)
    {
        var result = new JsonArray();
        if (diagnostics is not JsonArray all) return result;
        var list = all.OfType<JsonObject>().ToList();
        var omitted = 0;
        if (list.Count > MaxProblems)
        {
            // Errors first, so a cap never hides the reason a game is invalid.
            var ordered = list.OrderBy(d => d["severity"]?.GetValue<string>() == "error" ? 0 : 1).ToList();
            omitted = ordered.Count - MaxProblems;
            list = ordered.Take(MaxProblems).ToList();
        }
        foreach (var d in list)
        {
            var path = d["path"]?.GetValue<string>() ?? "";
            var problem = new JsonObject
            {
                ["severity"] = d["severity"]?.DeepClone(),
                ["path"] = path,
                ["thing"] = Thing(content, path),
                ["message"] = d["message"]?.DeepClone(),
            };
            foreach (var key in new[] { "line", "column", "setting" })
                if (d[key] is { } v) problem[key] = v.DeepClone();
            result.Add(problem);
        }
        if (omitted > 0)
            result.Add(new JsonObject
            {
                ["severity"] = "warning", ["path"] = "", ["thing"] = null,
                ["message"] = $"{omitted} more problems are not shown. Fix these first and check again.",
                ["omitted"] = omitted,
            });
        return result;
    }

    public static bool HasErrors(JsonArray problems) =>
        problems.OfType<JsonObject>().Any(p => p["severity"]?.GetValue<string>() == "error");

    private static string? Thing(JsonNode? content, string path)
    {
        if (content is null || path.Length == 0) return null;
        var chain = new List<JsonNode?> { content };
        var node = content;
        foreach (Match m in Segment().Matches(path))
        {
            node = m.Groups[2].Success
                ? (node is JsonArray a && int.Parse(m.Groups[2].Value) < a.Count ? a[int.Parse(m.Groups[2].Value)] : null)
                : (node is JsonObject o && o.TryGetPropertyValue(m.Groups[1].Value, out var c) ? c : null);
            if (node is null) break;
            chain.Add(node);
        }
        for (var i = chain.Count - 1; i >= 1; i--) // the root is the game itself, not a "thing"
            if (chain[i] is JsonObject obj)
                foreach (var key in new[] { "label", "id" })
                    if (obj[key] is JsonValue v && v.TryGetValue<string>(out var s) && !string.IsNullOrWhiteSpace(s)) return s;
        return null;
    }
}
