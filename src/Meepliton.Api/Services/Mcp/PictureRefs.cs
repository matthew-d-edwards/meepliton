using System.Text.Json.Nodes;

namespace Meepliton.Api.Services;

/// <summary>
/// Where a definition says a picture's name (format reference 8 and 19): its looks, boards, places, values and pieces, and
/// the editor's notes on the looks. A name put together by a rule (<c>"sym-" + s</c>) cannot be seen here.
/// </summary>
public static class PictureRefs
{
    /// <summary>Keys whose text is never a picture's name: names, words and the fixed words of a look.</summary>
    private static readonly HashSet<string> Words = ["op", "fn", "prop", "name", "param", "operator", "id", "label", "title", "type", "at", "as", "of", "text",
        "shape", "size", "face", "theme", "kind", "columns", "description"];

    /// <summary>Calls <paramref name="found"/> for each place <paramref name="name"/> is said; a non-null answer replaces it.</summary>
    public static void Walk(JsonObject game, string name, Func<string, string, string?> found)
    {
        foreach (var key in new[] { "style", "view", "boards", "zones", "components" }) Visit(game[key], key, false);
        if (game["vars"] is JsonArray vars)
            for (var i = 0; i < vars.Count; i++) Visit(vars[i]?["icon"], $"vars[{i}].icon", false);
        foreach (var (id, kind) in (game["builder"]?["studio"]?["kinds"] as JsonObject) ?? [])
        {
            Visit(kind?["look"], $"builder.studio.kinds.{id}.look", false);
            Visit(kind?["spaces"], $"builder.studio.kinds.{id}.spaces", false);
        }

        void Visit(JsonNode? node, string path, bool inProps)
        {
            switch (node)
            {
                case JsonObject o:
                    foreach (var (key, child) in o.ToList())
                        if (inProps || !Words.Contains(key)) Visit(child, $"{path}.{key}", inProps || key == "props");
                    break;
                case JsonArray a:
                    for (var i = 0; i < a.Count; i++) Visit(a[i], $"{path}[{i}]", inProps);
                    break;
                case JsonValue v when v.TryGetValue<string>(out var s) && (s == name || s.StartsWith(name + "#", StringComparison.Ordinal)):
                    if (found(path, s) is { } next) v.ReplaceWith(next + s[name.Length..]);
                    break;
            }
        }
    }

    public static List<string> Uses(JsonObject game, string name)
    {
        var uses = new List<string>();
        Walk(game, name, (path, _) => { uses.Add(path); return null; });
        return uses;
    }
}
