using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Meepliton.Api.Services;

/// <summary>
/// Where a game says a picture's name (format reference 8 and 19). The one answer for the editor, the REST delete and the
/// assistant's tools: a picture that is used, or that a rule may put to use, is kept.
/// </summary>
public static partial class PictureRefs
{
    /// <summary>Keys whose text is never a picture's name: names, words and the fixed words of a look.</summary>
    private static readonly HashSet<string> Words = ["op", "fn", "prop", "name", "param", "operator", "id", "label", "title", "type", "at", "as", "of", "text",
        "shape", "size", "face", "theme", "kind", "columns", "description"];

    /// <summary>The parts of a game that are drawn: what a picture's name says there, it shows.</summary>
    private static readonly string[] Drawn = ["style", "view", "boards", "zones", "components", "table"];

    /// <summary>Parts that never name a picture to show: the list of pictures itself, the game's words and the editor's notes.</summary>
    private static readonly string[] Never = ["assets", "meta", "builder", "style", "table"];

    /// <summary>Calls <paramref name="found"/> for each place <paramref name="name"/> is said where it is drawn; a non-null answer replaces it.</summary>
    public static void Walk(JsonObject game, string name, Func<string, string, string?> found)
    {
        foreach (var key in Drawn) Visit(game[key], key, false);
        if (game["vars"] is JsonArray vars)
            for (var i = 0; i < vars.Count; i++) Visit(vars[i]?["icon"], $"vars[{i}].icon", false);
        foreach (var (id, kind) in (game["builder"]?["studio"]?["kinds"] as JsonObject) ?? [])
        {
            Visit(kind?["look"], $"builder.studio.kinds.{id}.look", false);
            Visit(kind?["spaces"], $"builder.studio.kinds.{id}.spaces", false);
        }

        void Visit(JsonNode? node, string path, bool all)
        {
            switch (node)
            {
                case JsonObject o:
                    // A piece's properties and the words drawn as icons are the designer's own keys: every one counts.
                    foreach (var (key, child) in o.ToList())
                        if (all || !Words.Contains(key)) Visit(child, $"{path}.{key}", all || key is "props" or "icons");
                    break;
                case JsonArray a:
                    for (var i = 0; i < a.Count; i++) Visit(a[i], $"{path}[{i}]", all);
                    break;
                case JsonValue v when v.TryGetValue<string>(out var s) && (s == name || s.StartsWith(name + "#", StringComparison.Ordinal)):
                    if (found(path, s) is { } next) v.ReplaceWith(next + s[name.Length..]);
                    break;
            }
        }
    }

    /// <summary>The places the game shows the picture, and the rules that may (they say its name, or put a name like it together).</summary>
    public static List<string> Uses(JsonObject game, string name)
    {
        var uses = new List<string>();
        Walk(game, name, (path, _) => { uses.Add(path); return null; });
        uses.AddRange(ByRules(game, name).Select(path => "rules: " + path));
        return uses;
    }

    /// <summary><see cref="Uses"/> of the picture with this id, under whatever name the game lists it by; none when it is not listed.</summary>
    public static List<string> UsesOfId(JsonElement content, string assetId) =>
        content.ValueKind == JsonValueKind.Object && JsonNode.Parse(content.GetRawText()) is JsonObject game && NameOf(game, assetId) is { } name
            ? Uses(game, name) : [];

    public static string? NameOf(JsonObject game, string assetId) => Listed(game, "id", assetId, "name");

    public static string? IdOf(JsonObject game, string name) => Listed(game, "name", name, "id");

    private static string? Listed(JsonObject game, string by, string value, string read) =>
        (game["assets"] as JsonArray)?.OfType<JsonObject>()
            .FirstOrDefault(x => x[by] is JsonValue v && v.TryGetValue<string>(out var s) && s == value)?[read]?.ToString();

    /// <summary>A path of <see cref="Uses"/> as a person would name the thing.</summary>
    public static string Friendly(JsonObject game, string path)
    {
        if (path.StartsWith("rules: ", StringComparison.Ordinal)) return "the rules (they may use it)";
        string? Named(string list, string id) =>
            (game[list] as JsonArray)?.OfType<JsonObject>().FirstOrDefault(x => x["id"]?.ToString() == id)?["label"]?.ToString();
        var parts = path.Split('.', '[', ']');
        return parts[0] switch
        {
            "style" => parts[1] switch
            {
                "backgroundImage" => "the table",
                "cover" => "the cover",
                "cardBackImage" => "the backs",
                "boards" or "zones" => Named(parts[1], parts[2]) ?? parts[2],
                _ => "the word " + parts[^1],
            },
            "table" => "the table layout",
            "vars" => (game["vars"] as JsonArray)?[int.Parse(parts[1])] is { } v ? (v["label"] ?? v["id"])!.ToString() : "a value",
            "builder" => game["builder"]?["studio"]?["kinds"]?[parts[3]]?["name"]?.ToString() ?? parts[3],
            "components" => "the pieces' own words",
            "boards" or "zones" => (game[parts[0]] as JsonArray)?[int.Parse(parts[1])] is { } place ? (place["label"] ?? place["id"])!.ToString() : "a place",
            _ => "the faces of pieces",
        };
    }

    [GeneratedRegex("\"([a-z0-9_-]{2,})\"\\s*\\+")]
    private static partial Regex JoinedBefore();

    [GeneratedRegex("\\+\\s*\"([a-z0-9_-]{2,})\"")]
    private static partial Regex JoinedAfter();

    /// <summary>
    /// Rules that say the name outright, or join text so that it could come out as the name (<c>"sym-" + s</c>, <c>s + "-red"</c>).
    /// Which of those is ever shown cannot be known, so each counts.
    /// </summary>
    private static List<string> ByRules(JsonObject game, string name)
    {
        var found = new List<string>();
        bool Starts(string? part) => part is { Length: >= 2 } && part.Length < name.Length && name.StartsWith(part, StringComparison.Ordinal);
        bool Ends(string? part) => part is { Length: >= 2 } && part.Length < name.Length && name.EndsWith(part, StringComparison.Ordinal);
        static string? Lit(JsonNode? n) => n is JsonObject o && o["op"]?.ToString() == "lit" && o["value"] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

        void Visit(JsonNode? node, string path, bool said)
        {
            switch (node)
            {
                case JsonObject o:
                    if (o["op"]?.ToString() == "binary" && o["operator"]?.ToString() == "+" && (Starts(Lit(o["left"])) || Ends(Lit(o["right"]))))
                        found.Add(path);
                    foreach (var (key, child) in o) Visit(child, $"{path}.{key}", said && key is not ("op" or "fn" or "prop" or "name" or "param" or "operator" or "id" or "label" or "type"));
                    break;
                case JsonArray a:
                    for (var i = 0; i < a.Count; i++) Visit(a[i], $"{path}[{i}]", said);
                    break;
                case JsonValue v when v.TryGetValue<string>(out var s):
                    if ((said && (s == name || s.Contains($"\"{name}\"", StringComparison.Ordinal)))
                        || JoinedBefore().Matches(s).Any(m => Starts(m.Groups[1].Value)) || JoinedAfter().Matches(s).Any(m => Ends(m.Groups[1].Value)))
                        found.Add(path);
                    break;
            }
        }

        foreach (var (key, child) in game)
            // Where it is drawn the name is found already; only text put together is looked for there.
            if (!Never.Contains(key)) Visit(child, key, !Drawn.Contains(key));
        return found;
    }
}
