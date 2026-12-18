using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>The free table: <c>table.widgets</c> (format reference, section 23).</summary>
public class TableWidgetTests
{
    private const string Sections = """
        "assets": [ { "name": "felt", "id": "a-felt" } ],
        "zones": [
          { "id": "box", "scope": "shared", "visibility": "public" },
          { "id": "pile", "scope": "shared", "visibility": "hidden" },
          { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "components": [
          { "id": "things", "zone": "box", "product": { "n": [1, 2, 3] } },
          { "id": "secret", "zone": "pile", "product": { "n": [7, 8, 9] } },
          { "id": "mine", "zone": "hand", "scope": "player", "count": 2 } ],
        "boards": [ { "id": "map", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
        "vars": [
          { "id": "r", "scope": "shared", "initial": null },
          { "id": "round", "scope": "shared", "initial": 1, "show": true },
          { "id": "score", "scope": "player", "initial": 0, "show": true } ],
        "options": [ { "id": "extras", "label": "Extras", "kind": "toggle", "default": false } ],
        "phases": [ { "id": "main", "actions": ["noop", "gain"] } ],
        "actions": [
          { "id": "noop", "effect": "log(\"x\");" },
          { "id": "gain", "label": "Gain", "effect": "me.score += 1; current = next(me);" } ]
        """;

    private const string Widgets = """
        [ { "id": "title", "type": "title", "wide": { "x": 1, "y": 1, "w": 8, "h": 2 }, "phone": "hide" },
          { "id": "map", "type": "board", "of": "map", "wide": { "x": 1, "y": 3, "w": 10, "h": 8 }, "phone": { "x": 1, "y": 3, "w": 8, "h": 8 } },
          { "id": "hand", "type": "zone", "of": "hand", "seat": "me", "label": "You", "wide": { "x": 1, "y": 11, "w": 16, "h": 6 } },
          { "id": "others", "type": "zone", "of": "hand", "seat": "others", "wide": { "x": 17, "y": 11, "w": 8, "h": 6 } },
          { "id": "secret", "type": "zone", "of": "pile", "wide": { "x": 11, "y": 3, "w": 4, "h": 5 } },
          { "id": "act", "type": "actions", "wide": { "x": 1, "y": 17, "w": 16, "h": 4 } } ]
        """;

    private static JsonObject Def(string? widgets = Widgets, string? table = null)
    {
        var d = WithSections(Sections);
        if (widgets is not null || table is not null)
        {
            var t = table is null ? new JsonObject() : JsonNode.Parse(table)!.AsObject();
            if (widgets is not null) t["widgets"] = JsonNode.Parse(widgets);
            d["table"] = t;
        }
        return d;
    }

    private static JsonElement View(CompiledGame game, JsonDocument state, string viewer) =>
        GameEngine.Project(game, state.RootElement, viewer).RootElement.Clone();

    private static string[] Warnings(JsonNode def) =>
        Validate(def).Diagnostics.Where(d => d.Severity == "warning").Select(d => $"{d.Path}: {d.Message}").ToArray();

    private static string[] Errors(JsonNode def) =>
        Validate(def).Diagnostics.Where(d => d.Severity == "error").Select(d => $"{d.Path}: {d.Message}").ToArray();

    private static JsonElement Widget(JsonNode def, string id)
    {
        var table = View(Compile(def), Start(Compile(def)), "p1").GetProperty("table");
        return table.GetProperty("widgets").EnumerateArray().Single(w => w.GetProperty("id").GetString() == id).Clone();
    }

    private static JsonObject OneWidget(string widget) => Def($"[ {widget} ]");

    // ---- additive: no widgets, nothing changes ----

    [Fact]
    public void A_table_without_widgets_has_no_widgets_anywhere()
    {
        var d = Def(null, """{ "areas": [ { "show": "map", "col": 1, "row": 1 } ] }""");
        var result = Validate(d);
        Assert.DoesNotContain("widgets", result.Normalized!.RootElement.GetRawText());
        var view = View(result.Game!, Start(result.Game!), "p1");
        Assert.False(view.GetProperty("table").TryGetProperty("widgets", out _));
        Assert.Empty(Warnings(d));
    }

    // ---- shape as normalized and projected ----

    [Fact]
    public void Widgets_are_normalized_as_written_with_only_the_one_default_filled_in()
    {
        var d = Def("""
            [ { "id": "hand", "type": "zone", "of": "hand", "label": "You", "wide": { "x": 1, "y": 11, "w": 16, "h": 6 }, "phone": "hide" },
              { "id": "t", "type": "text", "text": "Hello", "label": false, "frame": "plain", "fit": "scroll", "layer": "back" },
              { "id": "turn", "type": "turn", "status": false },
              { "id": "tabs", "type": "tabs", "show": [ "box", "map" ] } ]
            """);
        var normalized = Validate(d).Normalized!.RootElement.GetRawText();
        Assert.Contains("\"widgets\":[" +
            "{\"id\":\"hand\",\"type\":\"zone\",\"of\":\"hand\",\"seat\":\"me\",\"label\":\"You\",\"wide\":{\"x\":1,\"y\":11,\"w\":16,\"h\":6},\"phone\":\"hide\"}," +
            "{\"id\":\"t\",\"type\":\"text\",\"label\":false,\"frame\":\"plain\",\"fit\":\"scroll\",\"layer\":\"back\",\"text\":\"Hello\"}," +
            "{\"id\":\"turn\",\"type\":\"turn\",\"status\":false}," +
            "{\"id\":\"tabs\",\"type\":\"tabs\",\"show\":[\"box\",\"map\"]}]", normalized);
        // The normalized definition loads again to the same thing.
        Assert.Equal(normalized, Validate(normalized).Normalized!.RootElement.GetRawText());
        Assert.Equal(Validate(d).Game!.ContentHash, Validate(normalized).Game!.ContentHash);
    }

    [Fact]
    public void The_view_carries_the_widgets_and_an_empty_list_stays_an_empty_list()
    {
        var game = Compile(Def());
        var table = View(game, Start(game), "p1").GetProperty("table");
        Assert.Equal(6, table.GetProperty("widgets").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, table.GetProperty("phone").ValueKind);
        Assert.Equal(0, table.GetProperty("areas").GetArrayLength());

        var empty = Compile(Def("[]"));
        Assert.Equal(0, View(empty, Start(empty), "p1").GetProperty("table").GetProperty("widgets").GetArrayLength());
    }

    [Fact]
    public void A_picture_is_sent_as_the_same_asset_reference_every_other_view_image_uses()
    {
        var d = OneWidget("""{ "id": "felt", "type": "picture", "image": "felt", "alt": "", "layer": "back", "wide": { "x": 1, "y": 1, "w": 24, "h": 16 } }""");
        Assert.Contains("\"image\":\"felt\"", Validate(d).Normalized!.RootElement.GetRawText());
        var w = Widget(d, "felt");
        Assert.Equal("a-felt", w.GetProperty("image").GetProperty("id").GetString());
        Assert.Equal("", w.GetProperty("alt").GetString());

        var missing = OneWidget("""{ "id": "felt", "type": "picture", "image": "nope" }""");
        Assert.Contains(Warnings(missing), x => x.StartsWith("table.widgets[0].image:") && x.Contains("nope"));
        Assert.False(Widget(missing, "felt").TryGetProperty("image", out _));
    }

    // ---- presentation only ----

    [Fact]
    public void Widgets_never_reach_rules_state_or_determinism()
    {
        var with = Compile(Def());
        var without = Compile(Def(null));
        Assert.NotEqual(with.ContentHash, without.ContentHash);

        using var a = Start(with, 2, 7);
        using var b = Start(without, 2, 7);
        // The state embeds the normalized definition (the one place the layout lives); everything else is identical.
        Assert.Equal(WithoutDefinition(a), WithoutDefinition(b));

        var sa = a;
        var sb = b;
        foreach (var (game, state) in new[] { (with, sa), (without, sb) })
        {
            var s = state;
            Assert.True(Do(game, ref s, "p1", "gain").Accepted);
            Assert.True(Do(game, ref s, "p2", "gain").Accepted);
            Assert.True(Do(game, ref s, "p1", "noop").Accepted);
            if (game == with) sa = s; else sb = s;
        }
        Assert.Equal(WithoutDefinition(sa), WithoutDefinition(sb));

        foreach (var viewer in new[] { "p1", "p2", "nobody" })
        {
            Assert.Equal(WithoutTable(View(with, sa, viewer)), WithoutTable(View(without, sb, viewer)));
            Assert.Equal(
                GameEngine.GetLegalActions(with, sa.RootElement, viewer).Select(x => x.Type + x.Label),
                GameEngine.GetLegalActions(without, sb.RootElement, viewer).Select(x => x.Type + x.Label));
        }
    }

    private static string WithoutDefinition(JsonDocument state)
    {
        var node = JsonNode.Parse(state.RootElement.GetRawText())!.AsObject();
        Assert.True(node.Remove("definition"));
        return node.ToJsonString();
    }

    private static string WithoutTable(JsonElement view)
    {
        var node = JsonNode.Parse(view.GetRawText())!.AsObject();
        node.Remove("table");
        return node.ToJsonString();
    }

    [Fact]
    public void A_widget_on_a_hidden_zone_adds_nothing_to_any_view()
    {
        var game = Compile(Def());
        var plain = Compile(Def(null));
        using var state = Start(game, 2, 3);
        using var plainState = Start(plain, 2, 3);
        foreach (var viewer in new[] { "p1", "p2" })
        {
            var view = View(game, state, viewer);
            Assert.Equal(WithoutTable(View(plain, plainState, viewer)), WithoutTable(view));
            // Only layout reaches the table block: no card, count or value from any zone.
            var widgets = view.GetProperty("table").GetProperty("widgets").GetRawText();
            Assert.DoesNotContain("cards", widgets);
            Assert.DoesNotContain("count", widgets);
            Assert.DoesNotContain("\"n\"", widgets);
        }
        // The other player's owner-only hand is still hidden from p1, exactly as without the widget.
        var p1Zones = View(game, state, "p1").GetProperty("zones").EnumerateArray()
            .Where(z => z.GetProperty("id").GetString() == "hand" && z.GetProperty("owner").GetString() == "p2").ToList();
        Assert.NotEmpty(p1Zones);
        Assert.All(p1Zones, z => Assert.Equal(WithoutTable(View(plain, plainState, "p1")).Contains(z.GetRawText()), true));
    }

    // ---- errors ----

    [Fact]
    public void Only_the_shape_and_the_size_are_errors()
    {
        Assert.Equal(["table.widgets: 'widgets' must be an array of { \"id\", \"type\", \"wide\", \"phone\", ... }."], Errors(Def("\"left\"")));
        Assert.Equal(["table.widgets: 'widgets' must be an array of { \"id\", \"type\", \"wide\", \"phone\", ... }."], Errors(Def("{}")));

        string Many(int n) => "[" + string.Join(",", Enumerable.Range(0, n).Select(i => $"{{ \"id\": \"w{i}\", \"type\": \"log\" }}")) + "]";
        Assert.Empty(Errors(Def(Many(EngineLimits.Default.MaxWidgets))));
        Assert.Single(Errors(Def(Many(EngineLimits.Default.MaxWidgets + 1))), e => e.StartsWith("table.widgets:") && e.Contains("150"));
        Assert.Equal(150, EngineLimits.Default.MaxWidgets);

        Assert.Empty(Errors(Def("null")));
        Assert.Empty(Errors(OneWidget("""{ "id": "x", "type": "zone", "of": "nope", "show": 3, "wide": [1], "label": 4, "seat": 9, "status": "no" }""")));
    }

    // ---- warnings ----

    [Fact]
    public void A_widget_that_cannot_be_told_apart_is_dropped_with_a_warning()
    {
        var d = Def("""
            [ 5,
              { "type": "log" },
              { "id": "bad id", "type": "log" },
              { "id": "ok", "type": "log" },
              { "id": "ok", "type": "turn" },
              { "id": "notype" } ]
            """);
        var warnings = Warnings(d);
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[0]:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[1].id:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[2].id:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[4].id:") && w.Contains("already"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[5].type:"));
        var game = Validate(d).Game!;
        var ids = View(game, Start(game), "p1").GetProperty("table").GetProperty("widgets").EnumerateArray().Select(w => w.GetProperty("id").GetString());
        Assert.Equal(["ok"], ids);
    }

    [Fact]
    public void An_unknown_type_or_a_missing_thing_is_kept_with_a_warning()
    {
        var d = Def("""
            [ { "id": "a", "type": "gizmo", "of": "whatever" },
              { "id": "b", "type": "zone", "of": "gone" },
              { "id": "c", "type": "board", "of": "gone" },
              { "id": "d", "type": "value", "of": "gone" },
              { "id": "e", "type": "button", "of": "gone" },
              { "id": "f", "type": "button", "of": "$undo" },
              { "id": "g", "type": "button", "of": "gain" },
              { "id": "h", "type": "zone" } ]
            """);
        var warnings = Warnings(d);
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[0].type:") && w.Contains("gizmo"));
        foreach (var i in new[] { 1, 2, 3, 4 }) Assert.Contains(warnings, w => w.StartsWith($"table.widgets[{i}].of:") && w.Contains("gone"));
        Assert.DoesNotContain(warnings, w => w.StartsWith("table.widgets[5]") || w.StartsWith("table.widgets[6]"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[7].of:"));
        var game = Validate(d).Game!;
        Assert.Equal(8, View(game, Start(game), "p1").GetProperty("table").GetProperty("widgets").GetArrayLength());
        Assert.Equal("whatever", Widget(d, "a").GetProperty("of").GetString());
    }

    [Fact]
    public void An_unknown_type_keeps_only_of_and_the_common_keys()
    {
        var d = Def("""
            [ { "id": "a", "type": "gizmo", "of": "x", "label": "L", "frame": "panel", "fit": "scroll", "layer": "back",
                "wide": { "x": 1, "y": 1, "w": 2, "h": 2 }, "seat": "me", "status": true, "text": "t", "image": "n", "alt": "a", "show": ["z"] } ]
            """);
        var warnings = Warnings(d);
        foreach (var key in new[] { "seat", "status", "text", "image", "alt", "show" })
            Assert.Contains(warnings, w => w.StartsWith($"table.widgets[0].{key}:") && w.Contains("does not take"));
        var w0 = Widget(d, "a");
        foreach (var key in new[] { "seat", "status", "text", "image", "alt", "show" })
            Assert.False(w0.TryGetProperty(key, out _), key);
        Assert.Equal("x", w0.GetProperty("of").GetString());
        Assert.Equal("L", w0.GetProperty("label").GetString());
        Assert.Equal("panel", w0.GetProperty("frame").GetString());
        Assert.Equal("scroll", w0.GetProperty("fit").GetString());
        Assert.Equal("back", w0.GetProperty("layer").GetString());
        Assert.True(w0.TryGetProperty("wide", out _));
    }

    [Fact]
    public void Seat_is_ignored_on_shared_things_and_defaults_to_me_on_per_player_ones()
    {
        var d = Def("""
            [ { "id": "a", "type": "zone", "of": "box", "seat": "others" },
              { "id": "b", "type": "zone", "of": "hand" },
              { "id": "c", "type": "value", "of": "score", "seat": "all" },
              { "id": "d", "type": "value", "of": "score" },
              { "id": "e", "type": "value", "of": "round", "seat": "me" },
              { "id": "f", "type": "zone", "of": "hand", "seat": "everyone" },
              { "id": "g", "type": "log", "seat": "me" } ]
            """);
        var warnings = Warnings(d);
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[0].seat:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[4].seat:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[5].seat:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[6].seat:"));
        Assert.False(Widget(d, "a").TryGetProperty("seat", out _));
        Assert.Equal("me", Widget(d, "b").GetProperty("seat").GetString());
        Assert.Equal("all", Widget(d, "c").GetProperty("seat").GetString());
        Assert.Equal("me", Widget(d, "d").GetProperty("seat").GetString());
        Assert.False(Widget(d, "e").TryGetProperty("seat", out _));
        Assert.Equal("me", Widget(d, "f").GetProperty("seat").GetString());
    }

    [Fact]
    public void Show_lists_drop_unknown_names_and_wrong_keys_are_ignored()
    {
        var d = Def("""
            [ { "id": "t", "type": "tabs", "show": [ "box", "map", "hand", "zip", "box" ] },
              { "id": "m", "type": "me", "show": [ "hand", "score", "round", "box" ] },
              { "id": "v", "type": "values", "show": [ "round", "score" ] },
              { "id": "l", "type": "log", "show": [ "box" ], "text": "x", "image": "felt", "status": true, "alt": "a", "of": "box" } ]
            """);
        Assert.Equal("""["box","map"]""", Widget(d, "t").GetProperty("show").GetRawText().Replace(" ", ""));
        Assert.Equal("""["hand","score"]""", Widget(d, "m").GetProperty("show").GetRawText());
        Assert.Equal("""["round"]""", Widget(d, "v").GetProperty("show").GetRawText());
        var log = Widget(d, "l");
        Assert.Equal(["id", "type"], log.EnumerateObject().Select(p => p.Name));
        Assert.Equal(6, Warnings(d).Count(w => w.StartsWith("table.widgets[3].")));
    }

    [Fact]
    public void Long_text_is_cut_and_bad_values_are_ignored()
    {
        var d = OneWidget($$"""{ "id": "t", "type": "text", "text": "{{new string('a', 1200)}}", "frame": "round", "fit": 3, "layer": "middle" }""");
        var w = Widget(d, "t");
        Assert.Equal(1000, w.GetProperty("text").GetString()!.Length);
        Assert.Equal(["id", "type", "text"], w.EnumerateObject().Select(p => p.Name));
        var warnings = Warnings(d);
        Assert.Equal(4, warnings.Length);

        var emoji = OneWidget($$"""{ "id": "t", "type": "text", "text": "{{string.Concat(Enumerable.Repeat("\U0001F600", 600))}}" }""");
        var cut = Widget(emoji, "t").GetProperty("text").GetString()!;
        Assert.False(char.IsHighSurrogate(cut[^1]));
        Assert.True(cut.Length <= 1000);
    }

    // ---- rectangles ----

    [Fact]
    public void Rectangles_are_fixed_into_the_grid_and_unusable_ones_are_dropped()
    {
        var d = Def("""
            [ { "id": "a", "type": "log", "wide": { "x": 22, "y": 2, "w": 6, "h": 3 }, "phone": { "x": 0, "y": 0, "w": 99, "h": 200 } },
              { "id": "b", "type": "log", "wide": { "x": 2.6, "y": 4000, "w": 0, "h": 2 }, "phone": { "x": 9, "y": 700, "w": 1, "h": 1 } },
              { "id": "c", "type": "log", "wide": { "x": 1, "y": 2 }, "phone": { "x": "a", "y": 1, "w": 1, "h": 1 } },
              { "id": "d", "type": "log", "wide": "gone", "phone": [ 1, 2 ] },
              { "id": "e", "type": "log", "wide": "hide", "phone": "hide" } ]
            """);
        Assert.Equal("""{"x":19,"y":2,"w":6,"h":3}""", Widget(d, "a").GetProperty("wide").GetRawText());
        Assert.Equal("""{"x":1,"y":1,"w":8,"h":80}""", Widget(d, "a").GetProperty("phone").GetRawText());
        Assert.Equal("""{"x":3,"y":400,"w":1,"h":2}""", Widget(d, "b").GetProperty("wide").GetRawText());
        Assert.Equal("""{"x":8,"y":600,"w":1,"h":1}""", Widget(d, "b").GetProperty("phone").GetRawText());
        Assert.False(Widget(d, "c").TryGetProperty("wide", out _));
        Assert.False(Widget(d, "c").TryGetProperty("phone", out _));
        Assert.False(Widget(d, "d").TryGetProperty("wide", out _));
        Assert.False(Widget(d, "d").TryGetProperty("phone", out _));
        Assert.Equal("hide", Widget(d, "e").GetProperty("wide").GetString());
        Assert.Equal("hide", Widget(d, "e").GetProperty("phone").GetString());
        var warnings = Warnings(d);
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[0].wide:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[0].phone:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[1].wide.x:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[2].wide:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[2].phone:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[3].wide:"));
        Assert.Contains(warnings, w => w.StartsWith("table.widgets[3].phone:"));
        Assert.DoesNotContain(warnings, w => w.StartsWith("table.widgets[4]"));
    }

    [Fact]
    public void Overlaps_warn_only_for_normal_layer_widgets_in_the_same_layout()
    {
        var d = Def("""
            [ { "id": "a", "type": "log", "wide": { "x": 1, "y": 1, "w": 8, "h": 4 }, "phone": { "x": 1, "y": 1, "w": 8, "h": 4 } },
              { "id": "b", "type": "turn", "wide": { "x": 5, "y": 3, "w": 8, "h": 4 }, "phone": { "x": 1, "y": 5, "w": 8, "h": 2 } },
              { "id": "c", "type": "picture", "layer": "back", "wide": { "x": 1, "y": 1, "w": 24, "h": 24 } },
              { "id": "d", "type": "value", "of": "round", "layer": "front", "wide": { "x": 1, "y": 1, "w": 4, "h": 2 } },
              { "id": "e", "type": "log", "wide": "hide", "phone": { "x": 1, "y": 1, "w": 8, "h": 8 } } ]
            """);
        var overlaps = Warnings(d).Where(w => w.Contains("overlaps")).ToArray();
        Assert.Equal(2, overlaps.Length);
        Assert.Contains(overlaps, w => w.StartsWith("table.widgets[1].wide:") && w.Contains("'a'"));
        Assert.Contains(overlaps, w => w.StartsWith("table.widgets[4].phone:") && w.Contains("'a'"));
        // Overlapping widgets are still passed on as written.
        var game = Validate(d).Game!;
        Assert.Equal(5, View(game, Start(game), "p1").GetProperty("table").GetProperty("widgets").GetArrayLength());
    }

    [Fact]
    public void Widgets_beside_the_old_table_settings_warn_once()
    {
        var d = Def(Widgets, """{ "areas": [ { "show": "map", "col": 1, "row": 1 } ], "phone": [ "map" ], "playerPanel": [ "hand" ] }""");
        Assert.Single(Warnings(d), w => w.StartsWith("table:") && w.Contains("widgets"));
        var table = View(Compile(d), Start(Compile(d)), "p1").GetProperty("table");
        Assert.Equal(1, table.GetProperty("areas").GetArrayLength());
        Assert.Equal(6, table.GetProperty("widgets").GetArrayLength());
        Assert.DoesNotContain(Warnings(Def()), w => w.StartsWith("table:"));
    }

    // ---- options, expansions, variants ----

    [Fact]
    public void When_on_a_widget_is_worked_out_once_from_the_options_and_player_count()
    {
        var d = Def("""
            [ { "id": "always", "type": "log" },
              { "id": "extra", "type": "turn", "when": "option.extras" },
              { "id": "big", "type": "clock", "when": "playerCount > 2" } ]
            """);
        using var doc = JsonDocument.Parse(d.ToJsonString());
        string[] Ids(string options, int players)
        {
            using var chosen = JsonDocument.Parse(options);
            var r = GameEngine.Resolve(doc.RootElement, [], chosen.RootElement, players);
            Assert.True(r.IsValid, string.Join("; ", r.Diagnostics.Select(x => x.Message)));
            Assert.DoesNotContain("\"when\"", r.Normalized!.RootElement.GetRawText());
            return View(r.Game!, Start(r.Game!, players), "p1").GetProperty("table").GetProperty("widgets")
                .EnumerateArray().Select(w => w.GetProperty("id").GetString()!).ToArray();
        }
        Assert.Equal(["always"], Ids("{}", 2));
        Assert.Equal(["always", "extra"], Ids("""{ "extras": true }""", 2));
        Assert.Equal(["always", "big"], Ids("{}", 3));
        Assert.True(Validate(d).IsValid);
    }

    private const string Base = """
        {
          "schemaVersion": 5, "id": "base", "meta": { "name": "Base", "minPlayers": 1, "maxPlayers": 4 },
          "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
          "components": [ { "id": "things", "zone": "box", "product": { "n": [1, 2] } } ],
          "vars": [ { "id": "r", "scope": "shared", "initial": null } ],
          "phases": [ { "id": "main", "actions": ["noop"] } ],
          "actions": [ { "id": "noop", "effect": "log(\"x\");" } ],
          "table": { "areas": [ { "show": "box", "col": 1, "row": 1 } ],
                     "widgets": [ { "id": "box", "type": "zone", "of": "box", "wide": { "x": 1, "y": 1, "w": 8, "h": 4 } },
                                  { "id": "log", "type": "log", "wide": { "x": 9, "y": 1, "w": 8, "h": 4 } } ] }
        }
        """;

    private static JsonElement El(string json)
    {
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.Clone();
    }

    private static string[] WidgetIdsOf(ResolveResult r) =>
        View(r.Game!, Start(r.Game!, 1), "p1").GetProperty("table").GetProperty("widgets").EnumerateArray().Select(w => w.GetProperty("id").GetString()!).ToArray();

    [Fact]
    public void An_expansion_that_writes_widgets_replaces_the_list_and_one_that_does_not_keeps_it()
    {
        const string Replaces = """
            { "extends": "base", "zones": [ { "id": "extra", "scope": "shared", "visibility": "public" } ],
              "table": { "widgets": [ { "id": "extra", "type": "zone", "of": "extra", "wide": { "x": 1, "y": 1, "w": 4, "h": 4 } } ] } }
            """;
        const string Keeps = """
            { "extends": "base", "zones": [ { "id": "extra", "scope": "shared", "visibility": "public" } ] }
            """;
        const string Clears = """{ "extends": "base", "table": { "widgets": [] } }""";

        var plain = GameEngine.Resolve(El(Base), [], default, 1);
        Assert.True(plain.IsValid, string.Join("; ", plain.Diagnostics.Select(d => d.Message)));
        Assert.Equal(["box", "log"], WidgetIdsOf(plain));

        var replaced = GameEngine.Resolve(El(Base), [El(Replaces)], default, 1);
        Assert.True(replaced.IsValid, string.Join("; ", replaced.Diagnostics.Select(d => d.Message)));
        Assert.Equal(["extra"], WidgetIdsOf(replaced));

        var kept = GameEngine.Resolve(El(Base), [El(Keeps)], default, 1);
        Assert.True(kept.IsValid);
        Assert.Equal(["box", "log"], WidgetIdsOf(kept));

        var cleared = GameEngine.Resolve(El(Base), [El(Clears)], default, 1);
        Assert.Empty(WidgetIdsOf(cleared));

        // Validating base and expansion together (the Workshop's path) agrees.
        Assert.True(GameEngine.Validate(El(Base), [El(Replaces)], "base").IsValid);
    }

    [Fact]
    public void The_stored_merged_definition_still_loads_with_its_widgets()
    {
        var merge = GameEngine.Merge(El(Base), [], default, "base");
        Assert.NotNull(merge.Definition);
        var game = GameEngine.Compile(merge.Definition!.RootElement);
        Assert.Equal(["box", "log"], View(game, Start(game, 1), "p1").GetProperty("table").GetProperty("widgets").EnumerateArray().Select(w => w.GetProperty("id").GetString()));
        Assert.Contains("\"widgets\"", merge.Definition.RootElement.GetRawText());
    }
}
