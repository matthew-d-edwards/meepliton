using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;

namespace Meepliton.Api.Services;

/// <summary>
/// Where a game names a picture (format reference 8.3). A picture is used only where a picture field holds its name outright,
/// as <c>name</c> or <c>name#cell</c>. What rules may put together is not guessed at: the game is only said to do so.
/// The one answer for the editor, the REST delete and the assistant's tools.
/// </summary>
/// <remarks>
/// The fields are gone to one by one, each where the format puts it (the list below is the format's list of picture fields).
/// Nothing is searched for by key, so what a designer calls a zone, a board, a word or a value can neither hide a picture nor
/// pass for one. The work is one pass over the definition, and no path is kept: a use is a few words saying where.
/// </remarks>
public static class PictureRefs
{
    /// <summary>The most places told for one picture; <see cref="Use.Count"/> says how many there are.</summary>
    public const int MaxUsesTold = 20;

    /// <summary>The longest a place's words get: a label is the designer's and may be any length.</summary>
    public const int MaxWords = 80;

    /// <summary>Where one picture is named: the first <see cref="MaxUsesTold"/> different places in words, and how many fields name it.</summary>
    public sealed class Use
    {
        public List<string> Where { get; } = [];
        public int Count { get; private set; }

        public void Add(string where)
        {
            Count++;
            if (Where.Count < MaxUsesTold && !Where.Contains(where)) Where.Add(where);
        }

        public void Add(Use other, Func<string, string> words)
        {
            Count += other.Count;
            foreach (var where in other.Where.Select(words))
                if (Where.Count < MaxUsesTold && !Where.Contains(where)) Where.Add(where);
        }
    }

    /// <param name="Uses">For each picture name a field holds: where.</param>
    /// <param name="BuiltByLooks">True when a look's picture is worked out by a rule and not one name: names nobody can list.</param>
    public sealed record Found(IReadOnlyDictionary<string, Use> Uses, bool BuiltByLooks)
    {
        /// <summary>The uses of a picture under any of these names, each place given through <paramref name="words"/>.</summary>
        public void AddTo(Use all, IEnumerable<string> names, Func<string, string>? words = null)
        {
            foreach (var name in names.Distinct())
                if (Uses.TryGetValue(name, out var use)) all.Add(use, words ?? (w => w));
        }

        public Use Of(IEnumerable<string> names)
        {
            var all = new Use();
            AddTo(all, names);
            return all;
        }
    }

    /// <summary>Every picture the game names outright, in one pass over it.</summary>
    public static Found Read(JsonObject game)
    {
        var uses = new Dictionary<string, Use>();
        var built = Pass(game, (name, where) =>
        {
            if (!uses.TryGetValue(name, out var use)) uses[name] = use = new Use();
            use.Add(where);
            return null;
        });
        return new Found(uses, built);
    }

    /// <summary>Gives a picture its new name in every field that holds the old one, and in the game's own list for that picture.</summary>
    public static void Rename(JsonObject game, string assetId, string name, string newName)
    {
        Pass(game, (said, _) => said == name ? newName : null);
        foreach (var x in (game["assets"] as JsonArray)?.OfType<JsonObject>() ?? [])
            if (Text(x["id"]) == assetId && Text(x["name"]) == name) x["name"] = newName;
    }

    /// <summary>
    /// True when a rule of the game adds spaces to a board, which may name a picture for each. Read by the engine's own reader of
    /// rules (<see cref="GameEngine.CommandsUsed"/>), never by looking through text: as much work as a check, so it is run in a
    /// check's slot.
    /// </summary>
    public static bool AddsSpaces(JsonObject game)
    {
        try
        {
            return GameEngine.CommandsUsed(JsonSerializer.SerializeToElement(game)).Contains("addSpace");
        }
        catch (Exception e) when (e is not OutOfMemoryException)
        {
            return true; // a game that cannot even be read: when in doubt, its rules may use the picture
        }
    }

    /// <summary>
    /// The longest rule that can be one picture's name and nothing else (a name is at most 40 characters, a cell's as many).
    /// A longer one is not read at all: it is a rule that works something out.
    /// </summary>
    private const int MaxNameRule = 120;

    /// <summary>
    /// The one walk. Calls <paramref name="said"/> with each picture name a field holds and where that is, in words; a non-null
    /// answer replaces the name there. True when a look works its picture out by a rule.
    /// </summary>
    private static bool Pass(JsonObject game, Func<string, string, string?> said)
    {
        var built = false;

        void Name(JsonNode holder, string text, string where, bool quote = false)
        {
            var hash = text.IndexOf('#');
            var name = hash < 0 ? text : text[..hash];
            if (!AssetService.IsName(name) || said(name, where) is not { } next) return;
            var renamed = next + (hash < 0 ? "" : text[hash..]);
            holder.ReplaceWith(quote ? $"\"{renamed}\"" : renamed);
        }

        // A field that holds a picture's name and nothing else.
        void Field(JsonObject? of, string key, string where)
        {
            if (of?[key] is JsonValue v && v.TryGetValue<string>(out var text)) Name(v, text, where);
        }

        // A field of a look: what is written is a rule, as text or as a tree. Only a rule that is one text names a picture.
        void Look(JsonObject? of, string key, string where)
        {
            switch (of?[key])
            {
                case JsonValue v when v.TryGetValue<string>(out var rule):
                    rule = rule.Trim();
                    if (rule.Length == 0) break;
                    if (rule.Length > MaxNameRule) { built = true; break; }
                    using (var tree = GameEngine.ParseText(rule, "expr").Node)
                    {
                        if (tree is not null && Literal(tree.RootElement) is { } text) Name(v, text, where, quote: true);
                        else built = true;
                    }
                    break;
                case JsonObject tree:
                    if (Text(tree["op"]) == "lit" && tree["value"] is JsonValue lit && lit.TryGetValue<string>(out var named)) Name(lit, named, where);
                    else built = true;
                    break;
                case JsonArray:
                    built = true;
                    break;
            }
        }

        var labels = new Dictionary<(string Section, string Id), string>();
        foreach (var section in new[] { "boards", "zones" })
            foreach (var x in List(game, section))
                if (Text(x["id"]) is { } id) labels.TryAdd((section, id), Words(Text(x["label"]) ?? id));

        if (game["style"] is JsonObject style)
        {
            Field(style, "backgroundImage", "the table");
            Field(style, "cover", "the cover");
            Field(style, "cardBackImage", "the backs");
            foreach (var section in new[] { "boards", "zones" })
                foreach (var (id, look) in Map(style, section))
                    Field(look as JsonObject, "image", labels.GetValueOrDefault((section, id)) ?? Words(id));
            foreach (var (word, _) in Map(style, "icons")) Field(style["icons"] as JsonObject, word, Words("the word " + word));
        }

        void Values(JsonObject owner)
        {
            foreach (var v in List(owner, "vars")) Field(v, "icon", Words(Text(v["label"]) ?? Text(v["id"]) ?? "a value"));
        }
        Values(game);
        foreach (var section in new[] { "components", "zones", "boards" })
            foreach (var x in List(game, section)) Values(x);

        foreach (var board in List(game, "boards"))
        {
            foreach (var space in List(board, "spaces")) Field(space, "image", Words(Text(space["label"]) ?? Text(space["id"]) ?? "a place"));
            Look((board["view"] as JsonObject)?["space"] as JsonObject, "image", "the look of spaces");
        }

        foreach (var prompt in List(game, "prompts"))
            foreach (var choice in List(prompt, "choices")) Field(choice, "image", "a question's choices");

        foreach (var widget in List(game["table"] as JsonObject, "widgets")) Field(widget, "image", "the table layout");

        if ((game["view"] as JsonObject)?["card"] is JsonObject card)
        {
            const string faces = "the faces of pieces";
            Look(card, "image", faces);
            Look(card, "back", faces);
            Look(card, "partImage", faces);
            foreach (var shown in List(card, "shows"))
            {
                Look(shown, "image", faces);
                if (Text(shown["as"]) == "image") Look(shown, "value", faces);
            }
        }

        // The Studio's own notes on each kind of thing: its back, what its face shows, and the picture of each space.
        if (((game["builder"] as JsonObject)?["studio"] as JsonObject)?["kinds"] is JsonObject kinds)
            foreach (var (_, noted) in kinds.ToList())
            {
                if (noted is not JsonObject kind) continue;
                var where = Words(Text(kind["name"]) ?? "the editor's notes");
                if ((kind["spaces"] as JsonObject)?["picture"] is JsonObject pictured)
                    foreach (var (value, _) in Map(pictured, "pictures")) Field(pictured["pictures"] as JsonObject, value, where);
                if (kind["look"] is not JsonObject look) continue;
                Field(look, "back", where);
                foreach (var shown in List(look, "shows"))
                {
                    Field(shown, "picture", where);
                    Field(shown, "symbol", where);
                    foreach (var (value, _) in Map(shown, "pictures")) Field(shown["pictures"] as JsonObject, value, where);
                }
            }
        return built;
    }

    /// <summary>The text a rule's tree is, when it is one text and nothing else.</summary>
    private static string? Literal(JsonElement tree) =>
        tree.ValueKind == JsonValueKind.Object && tree.TryGetProperty("op", out var op) && op.ValueKind == JsonValueKind.String && op.GetString() == "lit"
        && tree.TryGetProperty("value", out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static string? Text(JsonNode? node) => node is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

    private static string Words(string words) => words.Length <= MaxWords ? words : words[..(MaxWords - 1)] + "\u2026";

    /// <summary>The objects of a list of the definition; none when it is not a list.</summary>
    private static IEnumerable<JsonObject> List(JsonObject? of, string key) => (of?[key] as JsonArray)?.OfType<JsonObject>().ToList() ?? [];

    /// <summary>The entries of an object the designer keys by their own names; none when it is not an object.</summary>
    private static List<KeyValuePair<string, JsonNode?>> Map(JsonObject of, string key) => (of[key] as JsonObject)?.ToList() ?? [];

    /// <summary>Every name the game lists the picture with this id under.</summary>
    public static List<string> NamesOf(JsonObject game, string assetId) =>
        [.. (game["assets"] as JsonArray)?.OfType<JsonObject>().Where(x => Text(x["id"]) == assetId)
            .Select(x => Text(x["name"])).OfType<string>().Distinct() ?? []];

    public static string? NameOf(JsonObject game, string assetId) => Listed(game, "id", assetId, "name");

    public static string? IdOf(JsonObject game, string name) => Listed(game, "name", name, "id");

    /// <summary>True when the game lists a picture other than this one under the name.</summary>
    public static bool ListsAnother(JsonObject game, string name, string assetId) =>
        (game["assets"] as JsonArray)?.OfType<JsonObject>().Any(x => Text(x["name"]) == name && Text(x["id"]) != assetId) ?? false;

    private static string? Listed(JsonObject game, string by, string value, string read) =>
        Text((game["assets"] as JsonArray)?.OfType<JsonObject>().FirstOrDefault(x => Text(x[by]) == value)?[read]);
}
