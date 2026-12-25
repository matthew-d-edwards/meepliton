using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Meepliton.Api.Services;

/// <summary>
/// Where a game says a picture's name (format reference 8 and 19). The one answer for the editor, the REST delete and the
/// assistant's tools: a picture that is used, or that a rule may put to use, is kept. When in doubt it is used.
/// </summary>
public static partial class PictureRefs
{
    /// <summary>Keys whose text is never a picture's name: names, words and the fixed words of a look.</summary>
    private static readonly HashSet<string> Words = ["op", "fn", "prop", "name", "param", "operator", "id", "label", "title", "type", "at", "as", "of", "text",
        "shape", "size", "face", "theme", "kind", "columns", "description"];

    /// <summary>The parts of a game that are drawn: what a picture's name says there, it shows.</summary>
    private static readonly string[] Drawn = ["style", "view", "boards", "zones", "components", "table"];

    /// <summary>The game's own words and the editor's notes: only a rule's text there says a picture's name.</summary>
    private static readonly string[] Notes = ["meta", "builder"];

    /// <summary>Text under these names a thing of the game and not a picture.</summary>
    private static readonly HashSet<string> Identifiers = ["op", "fn", "prop", "name", "param", "operator", "id"];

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
    public static List<string> Uses(JsonObject game, string name) => Uses(game, [name])[name];

    /// <summary>Where a string stands: drawn as it is, a word beside what is drawn, or anywhere else.</summary>
    private enum Place { Shown, Word, Rules }

    /// <summary><see cref="Uses(JsonObject, string)"/> of several pictures, going through the game once.</summary>
    public static Dictionary<string, List<string>> Uses(JsonObject game, IEnumerable<string> names)
    {
        var uses = names.Distinct().ToDictionary(n => n, _ => new List<string>());

        void Found(string name, string path)
        {
            if (uses.TryGetValue(name, out var at) && !at.Contains(path) && !at.Contains("rules: " + path)) at.Add(path);
        }

        // Text put together from a part (<c>"sym-" + s</c>, <c>s + "-red"</c>): which names come out cannot be known, so each counts.
        void Joined(string part, bool start, string path)
        {
            if (part.Length < 2) return;
            foreach (var name in uses.Keys.Where(n => part.Length < n.Length && (start ? n.StartsWith(part, StringComparison.Ordinal) : n.EndsWith(part, StringComparison.Ordinal))))
                Found(name, "rules: " + path);
        }

        static string? Lit(JsonNode? n) => n is JsonObject o && o["op"]?.ToString() == "lit" && o["value"] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

        void Visit(JsonNode? node, string path, Place place, bool all)
        {
            switch (node)
            {
                case JsonObject o:
                    if (o["op"]?.ToString() == "binary" && o["operator"]?.ToString() == "+")
                    {
                        if (Lit(o["left"]) is { } left) Joined(left, true, path);
                        if (Lit(o["right"]) is { } right) Joined(right, false, path);
                    }
                    foreach (var (key, child) in o)
                    {
                        // A piece's properties and the words drawn as icons are the designer's own keys: every one counts.
                        var every = all || (place == Place.Shown && key is "props" or "icons");
                        var next = place == Place.Shown && !every && Words.Contains(key) ? Place.Word : place;
                        if (place == Place.Rules && Identifiers.Contains(key) && child is JsonValue) next = Place.Word;
                        // The parts of the game that are drawn although what holds them is not.
                        if (path.StartsWith("vars[", StringComparison.Ordinal) && key == "icon") next = Place.Shown;
                        if (path.StartsWith("builder.studio.kinds.", StringComparison.Ordinal) && path.Split('.').Length == 4 && key is "look" or "spaces") next = Place.Shown;
                        Visit(child, $"{path}.{key}", next, every);
                    }
                    break;
                case JsonArray a:
                    for (var i = 0; i < a.Count; i++) Visit(a[i], $"{path}[{i}]", place, all);
                    break;
                case JsonValue v when v.TryGetValue<string>(out var s):
                    if (place != Place.Word) Found(s.Split('#')[0], place == Place.Shown ? path : "rules: " + path);
                    // Rule text: a quoted name, or the start of a sheet's cell wherever it stands.
                    foreach (Match m in Said().Matches(s)) Found(m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value, "rules: " + path);
                    foreach (Match m in JoinedBefore().Matches(s)) Joined(m.Groups[1].Value, true, path);
                    foreach (Match m in JoinedAfter().Matches(s)) Joined(m.Groups[1].Value, false, path);
                    break;
            }
        }

        foreach (var (key, child) in game)
            if (key != "assets") Visit(child, key, Drawn.Contains(key) ? Place.Shown : Notes.Contains(key) ? Place.Word : Place.Rules, false);
        return uses;
    }

    /// <summary>Every name the game lists the picture with this id under.</summary>
    public static List<string> NamesOf(JsonObject game, string assetId) =>
        [.. (game["assets"] as JsonArray)?.OfType<JsonObject>().Where(x => x["id"]?.ToString() == assetId)
            .Select(x => x["name"]?.ToString()).OfType<string>().Distinct() ?? []];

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

    [GeneratedRegex("[\"']([a-z0-9_-]+)(?=[\"'#])|(?<![a-z0-9_-])([a-z0-9_-]+)#")]
    private static partial Regex Said();

    [GeneratedRegex("\"([a-z0-9_-]{2,})\"\\s*\\+")]
    private static partial Regex JoinedBefore();

    [GeneratedRegex("\\+\\s*\"([a-z0-9_-]{2,})\"")]
    private static partial Regex JoinedAfter();
}
