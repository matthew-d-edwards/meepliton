using System.Text.Json;
using System.Text.Json.Nodes;

namespace Meepliton.Engine;

/// <summary>
/// The only place that reads the spellings of an older <c>schemaVersion</c> (format reference, 32). A definition is brought to
/// <see cref="Current"/> in memory before anything loads it; what is stored (a saved game, a table's pinned copy) is never
/// rewritten. Each change of shape is one step here with its own test, and the loader, the binder and the runtime know only the
/// current spelling.
/// </summary>
internal static class SchemaUpgrade
{
    /// <summary>The version the loader reads and the normalized form is written in.</summary>
    public const int Current = 5;

    /// <summary>One old spelling a step met: where it is, how it was written and how it is written now.</summary>
    internal sealed record Respelled(string Path, string Was, string Now);

    /// <summary>A step turns the spellings of version <c>From</c> into those of the next version, noting each one it changed.</summary>
    private static readonly (int From, Action<JsonObject, List<Respelled>> Apply)[] Steps =
    [
        (1, PlaceSettings),
        (2, ValueDeclarations),
        (3, WalkedOrders),
        (4, OneRule),
    ];

    /// <summary>Rule trees nest deeply (the AST limit is 120 levels, each a few levels of JSON), so the default depth of 64 is not enough.</summary>
    internal static readonly JsonDocumentOptions Deep = new() { MaxDepth = 1024 };

    /// <summary>
    /// The definition at the current version, or null when it already is (or has no version the engine knows, which the loader
    /// reports). An old spelling in a definition that claims a newer version is an error: nothing but this pass reads it.
    /// <c>builder</c> is editor data the engine never reads (22): it is carried across untouched, however it is nested.
    /// </summary>
    /// <param name="written">The version the definition says it is written in: the one its rule text is read as (<see cref="RuleSpelling"/>).</param>
    public static JsonDocument? Upgrade(JsonElement definition, DiagnosticBag bag, out int written)
    {
        written = Current;
        if (definition.ValueKind != JsonValueKind.Object) return null;
        try
        {
            var root = new JsonObject();
            foreach (var p in definition.EnumerateObject())
                if (p.Name != "builder") root[p.Name] = JsonNode.Parse(p.Value.GetRawText(), documentOptions: Deep);
            written = Written(root);
            if (!Run(root, bag, "")) return null;

            var buffer = new System.Buffers.ArrayBufferWriter<byte>();
            using (var w = new Utf8JsonWriter(buffer))
            {
                w.WriteStartObject();
                foreach (var p in definition.EnumerateObject())
                {
                    w.WritePropertyName(p.Name);
                    if (p.Name == "builder") w.WriteRawValue(p.Value.GetRawText(), skipInputValidation: true);
                    else if (root[p.Name] is { } node) node.WriteTo(w);
                    else w.WriteNullValue();
                }
                w.WriteEndObject();
            }
            return JsonDocument.Parse(buffer.WrittenMemory, Deep);
        }
        catch (Exception e) when (e is ArgumentException or JsonException or InvalidOperationException)
        {
            return null; // the same key twice in one object, or nesting beyond any use: left as written, for the loader to judge
        }
    }

    /// <summary>The version a definition states, which its rules are spelled in; the current one when it states none this engine reads.</summary>
    public static int Written(JsonObject definition) =>
        definition["schemaVersion"] is JsonValue v && v.TryGetValue<int>(out var n) && n >= 1 && n <= Current ? n : Current;

    /// <summary>Brings a definition (or an expansion) to the current version where it stands. True when anything changed.</summary>
    /// <param name="prefix">Put before every path reported, for example <c>expansions[0].</c>.</param>
    public static bool Run(JsonObject root, DiagnosticBag bag, string prefix)
    {
        if (root["schemaVersion"] is not JsonValue v || !v.TryGetValue<int>(out var version) || version != Written(root)) return false;
        var changed = version != Current;
        foreach (var (from, apply) in Steps)
        {
            var changes = new List<Respelled>();
            apply(root, changes);
            changed |= changes.Count > 0;
            if (from >= version) continue;
            foreach (var c in changes)
                bag.Error(prefix + c.Path, $"{c.Was} is how schemaVersion {from} wrote this. Write {c.Now}, or set schemaVersion back to {from}.");
        }
        if (version != Current) root["schemaVersion"] = Current;
        return changed;
    }

    private static void Each(JsonObject root, string section, Action<JsonObject, string> visit)
    {
        if (root[section] is not JsonArray list) return;
        for (var i = 0; i < list.Count; i++)
            if (list[i] is JsonObject entry) visit(entry, $"{section}[{i}]");
    }

    // ---- version 1 to 2: one place container (format reference, 32.2) ----

    /// <summary>
    /// Whose a thing is has one word everywhere: <c>"scope": "shared" | "player"</c>. Version 1 wrote a value for the whole game as
    /// <c>"global"</c> and pieces made for each player as <c>"perPlayer": true</c>.
    /// </summary>
    private static void PlaceSettings(JsonObject root, List<Respelled> changes)
    {
        Each(root, "vars", (entry, path) =>
        {
            if (entry["scope"] is not JsonValue s || !s.TryGetValue<string>(out var scope) || scope != "global") return;
            entry["scope"] = "shared";
            changes.Add(new(path + ".scope", "\"scope\": \"global\"", "\"scope\": \"shared\""));
        });
        Each(root, "components", (entry, path) =>
        {
            if (!entry.ContainsKey("perPlayer")) return;
            var written = entry["perPlayer"];
            entry.Remove("perPlayer");
            if (written is JsonValue b && b.TryGetValue<bool>(out var each))
            {
                if (each) entry["scope"] = "player";
            }
            else if (written is not null) entry["scope"] = written.DeepClone(); // not true or false: the loader says so, about 'scope'
            changes.Add(new(path + ".perPlayer", "\"perPlayer\": true", "\"scope\": \"player\""));
        });
    }

    // ---- version 2 to 3: one value declaration (format reference, 33.1) ----

    /// <summary>
    /// Every thing declares its values in a <c>vars</c> list. Version 2 wrote those of a piece type, a zone and a board's spaces
    /// as a <c>state</c> object, those of a board's links as <c>linkState</c>, and a space's or link's own starting values as
    /// <c>state</c> too.
    /// </summary>
    private static void ValueDeclarations(JsonObject root, List<Respelled> changes)
    {
        void Declare(JsonObject entry, string path, string key, string? on)
        {
            if (!entry.ContainsKey(key)) return;
            var written = entry[key];
            entry.Remove(key);
            changes.Add(new(path + "." + key, $"\"{key}\"", on is null ? "a \"vars\" list of { \"id\", \"initial\" }" : "a \"vars\" entry with \"on\": \"link\""));
            if (written is null) return;
            if (written is not JsonObject values)
            {
                entry["vars"] ??= written.DeepClone(); // not an object: the loader says so, about 'vars'
                return;
            }
            if (entry["vars"] is not JsonArray list) entry["vars"] = list = new JsonArray();
            foreach (var (name, value) in values)
            {
                var declared = new JsonObject { ["id"] = name };
                if (on is not null) declared["on"] = on;
                if (value is JsonObject decl && decl.ContainsKey("type"))
                    foreach (var (k, v) in decl) { if (k is not ("id" or "on")) declared[k] = v?.DeepClone(); }
                else declared["initial"] = value?.DeepClone();
                list.Add(declared);
            }
        }

        void Starts(JsonObject board, string path, string section)
        {
            if (board[section] is not JsonArray places) return;
            for (var i = 0; i < places.Count; i++)
            {
                if (places[i] is not JsonObject place || !place.ContainsKey("state")) continue;
                var written = place["state"];
                place.Remove("state");
                place["initial"] = written;
                changes.Add(new($"{path}.{section}[{i}].state", "\"state\"", "\"initial\""));
            }
        }

        Each(root, "components", (entry, path) => Declare(entry, path, "state", null));
        Each(root, "zones", (entry, path) => Declare(entry, path, "state", null));
        Each(root, "boards", (entry, path) =>
        {
            Declare(entry, path, "state", null);
            Declare(entry, path, "linkState", "link");
            Starts(entry, path, "spaces");
            Starts(entry, path, "links");
        });
    }

    // ---- version 3 to 4: a route is an order that is walked (format reference, 29.2) ----

    /// <summary>
    /// Version 3 had a seventh kind of choice, <c>route</c>, whose <c>from</c> was the space it started at. It is an <c>order</c>
    /// whose picks follow from one another, and says where it starts with <c>start</c>. (The same version's old function names are
    /// in rule text, which this pass cannot read: see <see cref="RuleSpelling"/>.)
    /// </summary>
    private static void WalkedOrders(JsonObject root, List<Respelled> changes)
    {
        void Walked(JsonObject route, string path, string key)
        {
            if (route.ContainsKey("from") && !route.ContainsKey("start"))
            {
                var from = route["from"];
                route.Remove("from");
                route["start"] = from;
            }
            changes.Add(new(path, key + "\"route\"", key + "\"order\" with \"start\" in place of \"from\""));
        }
        Each(root, "actions", (action, path) =>
        {
            for (var i = 0; action["params"] is JsonArray list && i < list.Count; i++)
            {
                if (list[i] is not JsonObject p || p["kind"] is not JsonValue k || !k.TryGetValue<string>(out var kind) || kind != "route") continue;
                p["kind"] = "order";
                Walked(p, $"{path}.params[{i}].kind", "\"kind\": ");
            }
        });
        Each(root, "prompts", (prompt, path) =>
        {
            if (prompt["route"] is not JsonObject route || prompt.ContainsKey("order")) return;
            prompt.Remove("route");
            prompt["order"] = route;
            Walked(route, path + ".route", "");
        });
    }

    // ---- version 4 to 5: one rule model (format reference, 35.3) ----

    private static readonly (string Hook, string On)[] Hooks =
        [("onEnter", "entered"), ("onExit", "left"), ("onResume", "resumed"), ("afterAll", "resolved"), ("onTimeout", "timeout")];

    /// <summary>
    /// Version 4 gave a phase five scripts of its own (<c>onEnter</c> and the rest). Each is a rule on the phase, hearing one of its
    /// events, and takes the place its script had. A <c>changed</c> rule named a variable with <c>var</c>: that is <c>of</c>, which
    /// also binds <c>thing</c>, so a rule that says <c>thing</c> itself (it meant something of its own) is marked <c>"thing": false</c>.
    /// </summary>
    private static void OneRule(JsonObject root, List<Respelled> changes)
    {
        Each(root, "phases", (phase, path) =>
        {
            foreach (var (hook, on) in Hooks)
            {
                if (!phase.ContainsKey(hook)) continue;
                var at = phase.IndexOf(hook);
                var script = phase[hook];
                phase.Remove(hook);
                changes.Add(new($"{path}.{hook}", $"\"{hook}\"", $"a rule in the phase's \"rules\": {{ \"on\": \"{on}\", \"do\": … }}"));
                if (script is null) continue;
                if (phase["rules"] is not JsonArray list) phase.Insert(at, "rules", list = new JsonArray());
                list.Add(new JsonObject { ["on"] = on, ["do"] = script });
            }
        });

        var players = root["vars"] is JsonArray vars
            ? vars.OfType<JsonObject>().Where(v => Text(v["scope"]) == "player").Select(v => Text(v["id"])).ToHashSet() : [];
        void Watched(JsonNode? rules, string path, JsonNode? own)
        {
            for (var i = 0; rules is JsonArray list && i < list.Count; i++)
            {
                if (list[i] is not JsonObject rule || Text(rule["var"]) is not { } name || rule.ContainsKey("of")) continue;
                var at = rule.IndexOf("var");
                rule.Remove("var");
                // On a piece that has a value of the same name, a bare name would be the piece's own: say whose it is.
                var shadowed = own is JsonArray mine && mine.OfType<JsonObject>().Any(v => Text(v["id"]) == name);
                rule.Insert(at, "of", shadowed ? (players.Contains(name) ? "player." : "game.") + name : name);
                if (System.Text.RegularExpressions.Regex.IsMatch(rule.ToJsonString(), @"\bthing\b")) rule.Insert(at + 1, "thing", false);
                changes.Add(new($"{path}[{i}].var", "\"var\"", "\"of\""));
            }
        }
        Watched(root["rules"], "rules", null);
        Each(root, "components", (set, path) =>
        {
            Watched(set["rules"], path + ".rules", set["vars"]);
            for (var j = 0; set["items"] is JsonArray items && j < items.Count; j++)
                if (items[j] is JsonObject item) Watched(item["rules"], $"{path}.items[{j}].rules", set["vars"]);
        });
    }

    private static string? Text(JsonNode? node) => node is JsonValue v && v.TryGetValue<string>(out var text) ? text : null;
}
