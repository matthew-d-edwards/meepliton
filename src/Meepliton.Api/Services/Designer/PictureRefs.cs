using System.Text.Json.Nodes;

namespace Meepliton.Api.Services;

/// <summary>
/// Where a game names a picture (format reference 8.3). A picture is used only where a picture field holds its name outright,
/// as <c>name</c> or <c>name#cell</c>. What rules may put together is not guessed at: the game is only said to do so.
/// The one answer for the editor, the REST delete and the assistant's tools.
/// </summary>
public static class PictureRefs
{
    /// <summary>The fields that hold a picture.</summary>
    private static readonly HashSet<string> Fields = ["image", "icon", "back", "cover", "backgroundImage", "cardBackImage", "partImage", "picture", "symbol"];

    /// <summary>Objects whose every value is a picture: the words drawn as icons, and the Studio's picture for each value.</summary>
    private static readonly HashSet<string> Maps = ["icons", "pictures"];

    /// <summary>The designer's own data, and the list of pictures itself: never a picture field, whatever a key there is called.</summary>
    private static readonly HashSet<string> Data = ["assets", "props", "product", "meta", "initial", "options"];

    /// <param name="Uses">For each picture name a field holds: the paths of those fields.</param>
    /// <param name="BuiltByRules">True when a picture field holds a rule and not a name, or a rule adds spaces: names nobody can list.</param>
    public sealed record Found(IReadOnlyDictionary<string, List<string>> Uses, bool BuiltByRules)
    {
        public IEnumerable<string> Of(IEnumerable<string> names) => names.Distinct().SelectMany(n => Uses.GetValueOrDefault(n) ?? []);
    }

    /// <summary>Every picture the game names outright, in one pass over it.</summary>
    public static Found Read(JsonObject game, CancellationToken ct = default)
    {
        var uses = new Dictionary<string, List<string>>();
        var built = Pass(game, (name, path) =>
        {
            if (!uses.TryGetValue(name, out var at)) uses[name] = at = [];
            at.Add(path);
            return null;
        }, ct);
        return new Found(uses, built);
    }

    /// <summary>Gives a picture its new name in every field that holds the old one, and in the game's own list for that picture.</summary>
    public static void Rename(JsonObject game, string assetId, string name, string newName)
    {
        Pass(game, (said, _) => said == name ? newName : null, default);
        foreach (var x in (game["assets"] as JsonArray)?.OfType<JsonObject>() ?? [])
            if (x["id"]?.ToString() == assetId && x["name"]?.ToString() == name) x["name"] = newName;
    }

    /// <summary>
    /// The one walk. Calls <paramref name="said"/> with each picture name a field holds and where; a non-null answer replaces
    /// the name there. True when rules build picture names.
    /// </summary>
    private static bool Pass(JsonObject game, Func<string, string, string?> said, CancellationToken ct)
    {
        var built = false;

        void Name(JsonValue holder, string text, string path, char? quote)
        {
            var hash = text.IndexOf('#');
            var name = hash < 0 ? text : text[..hash];
            if (!AssetService.IsName(name) || said(name, path) is not { } next) return;
            var renamed = next + (hash < 0 ? "" : text[hash..]);
            holder.ReplaceWith(quote is { } q ? $"{q}{renamed}{q}" : renamed);
        }

        // A picture field. In a look (under "view") what is written is a rule: only a rule that is one text and nothing else names a picture.
        void Picture(JsonNode? node, string path, bool rule)
        {
            switch (node)
            {
                case JsonValue v when v.TryGetValue<string>(out var s):
                    var quoted = s.Length >= 2 && s[0] is '"' or '\'' && s[^1] == s[0] && s.IndexOf(s[0], 1) == s.Length - 1;
                    if (quoted) Name(v, s[1..^1], path, s[0]);
                    else if (rule) built |= s.Trim().Length > 0;
                    else Name(v, s, path, null);
                    break;
                case JsonObject o when o["op"] is not null:
                    if (o["op"]!.ToString() != "lit") built = true;
                    else if (o["value"] is JsonValue lit && lit.TryGetValue<string>(out var text)) Name(lit, text, path + ".value", null);
                    break;
                case JsonObject or JsonArray:
                    Visit(node, path, rule);
                    break;
            }
        }

        void Visit(JsonNode? node, string path, bool rule)
        {
            ct.ThrowIfCancellationRequested();
            switch (node)
            {
                case JsonObject o:
                    var tree = o["op"] is not null; // a rule as a tree: no picture fields in it, but it may add spaces
                    if (tree && o["fn"]?.ToString() == "addSpace") built = true;
                    foreach (var (key, child) in o.ToList())
                    {
                        var at = $"{path}.{key}";
                        if (tree) Visit(child, at, rule);
                        else if (Data.Contains(key)) continue;
                        else if (Maps.Contains(key) && child is JsonObject map)
                            foreach (var (word, picture) in map.ToList()) Picture(picture, $"{at}.{word}", false);
                        else if (Fields.Contains(key) || (key == "value" && o["as"]?.ToString() == "image")) Picture(child, at, rule || key == "partImage");
                        else Visit(child, at, rule || key == "view");
                    }
                    break;
                case JsonArray a:
                    for (var i = 0; i < a.Count; i++) Visit(a[i], $"{path}[{i}]", rule);
                    break;
                case JsonValue v when v.TryGetValue<string>(out var s):
                    built |= s.Contains("addSpace(", StringComparison.Ordinal);
                    break;
            }
        }

        foreach (var (key, child) in game.ToList())
            if (!Data.Contains(key)) Visit(child, key, key == "view");
        return built;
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

    /// <summary>A path of <see cref="Found.Uses"/> as a person would name the thing.</summary>
    public static string Friendly(JsonObject game, string path)
    {
        string? Named(string list, string id) =>
            (game[list] as JsonArray)?.OfType<JsonObject>().FirstOrDefault(x => x["id"]?.ToString() == id)?["label"]?.ToString();
        string Listed(string list, string index, string otherwise) =>
            int.TryParse(index, out var i) && (game[list] as JsonArray)?.ElementAtOrDefault(i) is JsonObject x ? (x["label"] ?? x["id"])?.ToString() ?? otherwise : otherwise;
        var parts = path.Split('.', '[', ']');
        return parts[0] switch
        {
            "style" => parts.ElementAtOrDefault(1) switch
            {
                "backgroundImage" => "the table",
                "cover" => "the cover",
                "cardBackImage" => "the backs",
                "boards" or "zones" => Named(parts[1], parts[2]) ?? parts[2],
                _ => "the word " + parts[^1],
            },
            "table" => "the table layout",
            "prompts" => "a question's choices",
            "vars" => Listed("vars", parts[1], "a value"),
            "builder" => game["builder"]?["studio"]?["kinds"]?[parts.ElementAtOrDefault(3) ?? ""]?["name"]?.ToString() ?? "the editor's notes",
            "boards" or "zones" => Listed(parts[0], parts[1], "a place"),
            _ => "the faces of pieces",
        };
    }
}
