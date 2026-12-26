using System.Text.Json;
using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>
/// Loading of <c>table.widgets</c> (format reference, section 23). Like the rest of the table block, only the shape is an
/// error: the renderer recovers from anything else, so a bad name, type, value or rectangle is a warning and the widget is
/// kept (or fixed, or dropped when it cannot be told apart from another). Widgets are never read by rules or state.
/// </summary>
internal sealed partial class DefinitionLoader
{
    [GeneratedRegex("^[A-Za-z0-9_-]{1,40}\\z")]
    private static partial Regex WidgetIdPattern();

    private static readonly string[] WidgetSeats = ["me", "others", "all"];
    private static readonly string[] WidgetFrames = ["panel", "plain"];
    private static readonly string[] WidgetFits = ["fit", "scroll"];
    private static readonly string[] WidgetLayers = ["back", "front"];
    private static readonly string[] WidgetRectKeys = ["x", "y", "w", "h"];

    /// <summary>Null when the table has no <c>widgets</c> key (or it is null or has an error); a list, possibly empty, when it has.</summary>
    private List<TableWidget>? LoadWidgets(
        JsonElement t, IReadOnlyList<ZoneDef> zones, IReadOnlyList<BoardDef> boards, IReadOnlyList<VarDef> vars, IReadOnlyList<ActionDef> actions)
    {
        if (!t.TryGetProperty("widgets", out var list) || list.ValueKind == JsonValueKind.Null) return null;
        if (list.ValueKind != JsonValueKind.Array)
        {
            _bag.Error("table.widgets", "'widgets' must be an array of { \"id\", \"type\", \"wide\", \"phone\", ... }.");
            return null;
        }
        if (list.GetArrayLength() > _limits.MaxWidgets)
        {
            _bag.Error("table.widgets", $"'widgets' can have at most {_limits.MaxWidgets} entries.");
            return null;
        }

        var containerById = new Dictionary<string, PlaceContainer>(); // zones and boards share one namespace; the binder reports a clash
        foreach (var c in zones.Cast<PlaceContainer>().Concat(boards)) containerById.TryAdd(c.Id, c);
        var varById = vars.ToDictionary(v => v.Id);
        var actionIds = actions.Select(a => a.Id).ToHashSet();
        var widgets = new List<TableWidget>();
        var paths = new List<string>();
        var seen = new HashSet<string>();
        var i = -1;
        foreach (var el in list.EnumerateArray())
        {
            var path = $"table.widgets[{++i}]";
            if (el.ValueKind != JsonValueKind.Object)
            {
                _bag.Warning(path, "Each widget must be an object like { \"id\": \"w1\", \"type\": \"zone\", \"of\": \"hand\", \"wide\": { \"x\": 1, \"y\": 1, \"w\": 8, \"h\": 4 } }; this one is ignored.");
                continue;
            }
            if (!el.TryGetProperty("id", out var idEl) || idEl.ValueKind != JsonValueKind.String || idEl.GetString() is not { } id || !WidgetIdPattern().IsMatch(id))
            {
                _bag.Warning(Join(path, "id"), "A widget needs an 'id' of 1-40 letters, digits, '_' or '-'. It is ignored.");
                continue;
            }
            if (!seen.Add(id))
            {
                _bag.Warning(Join(path, "id"), $"'{id}' is already the id of an earlier widget; this one is ignored.");
                continue;
            }
            var widget = LoadWidget(el, path, id, containerById, varById, actionIds);
            if (widget is null) continue;
            widgets.Add(widget);
            paths.Add(path);
        }
        CheckWidgetOverlaps(widgets, paths);
        return widgets;
    }

    private TableWidget? LoadWidget(
        JsonElement el, string path, string id, Dictionary<string, PlaceContainer> containerById,
        Dictionary<string, VarDef> varById, HashSet<string> actionIds)
    {
        WarnUnknown(el, path, "id", "type", "of", "seat", "label", "frame", "fit", "layer", "wide", "phone", "show", "status", "text", "image", "alt", "when");
        if (!el.TryGetProperty("type", out var typeEl) || typeEl.ValueKind != JsonValueKind.String || typeEl.GetString() is not { Length: > 0 } type)
        {
            _bag.Warning(Join(path, "type"), $"Widget '{id}' needs a 'type' such as zone, board or turn. It is ignored.");
            return null;
        }
        var known = TableWidget.Types.Contains(type);
        if (!known)
            _bag.Warning(Join(path, "type"), $"'{type}' is not a widget type this version knows ({string.Join(", ", TableWidget.Types)}). It is kept, and drawn as nothing.");

        // 'of': what the widget shows, checked per type.
        string? of = null;
        var perPlayer = false;
        if (el.TryGetProperty("of", out var ofEl) && ofEl.ValueKind != JsonValueKind.Null)
        {
            if (ofEl.ValueKind != JsonValueKind.String)
                _bag.Warning(Join(path, "of"), "'of' must be a name. It is ignored.");
            else if (known && type is not ("board" or "zone" or "value" or "button"))
                _bag.Warning(Join(path, "of"), $"A '{type}' widget does not take 'of'. It is ignored.");
            else
            {
                of = ofEl.GetString()!;
                if (known) CheckWidgetOf(path, type, of, containerById, varById, actionIds);
                perPlayer = type is "zone" or "board" && containerById.TryGetValue(of, out var pc) && pc.PerPlayer
                    || type == "value" && varById.TryGetValue(of, out var pv) && pv.PerPlayer;
            }
        }
        else if (known && type is "board" or "zone" or "value" or "button")
            _bag.Warning(Join(path, "of"), $"A '{type}' widget needs 'of': the name of a {OfKind(type)}. It draws nothing.");

        // 'seat': only for per-player things; a per-player thing without one is the viewer's own.
        string? seat = null;
        if (el.TryGetProperty("seat", out var seatEl) && seatEl.ValueKind != JsonValueKind.Null)
        {
            if (type is not ("zone" or "board" or "value"))
                _bag.Warning(Join(path, "seat"), $"A '{type}' widget does not take 'seat'. It is ignored.");
            else if (seatEl.ValueKind != JsonValueKind.String || !WidgetSeats.Contains(seatEl.GetString()))
                _bag.Warning(Join(path, "seat"), $"'seat' must be one of: {string.Join(", ", WidgetSeats)}. It is ignored.");
            else if (of is not null && !perPlayer && (type == "value" ? varById.ContainsKey(of) : containerById.ContainsKey(of)))
                _bag.Warning(Join(path, "seat"), $"'{of}' is shared, so 'seat' does nothing. It is ignored.");
            else seat = seatEl.GetString();
        }
        if (perPlayer) seat ??= "me";

        string? label = null;
        var noLabel = false;
        if (el.TryGetProperty("label", out var labelEl) && labelEl.ValueKind != JsonValueKind.Null)
        {
            if (labelEl.ValueKind == JsonValueKind.String) label = labelEl.GetString();
            else if (labelEl.ValueKind == JsonValueKind.False) noLabel = true;
            else _bag.Warning(Join(path, "label"), "'label' must be text, or false for no heading. It is ignored.");
        }

        var frame = WidgetChoice(el, path, "frame", WidgetFrames);
        var fit = WidgetChoice(el, path, "fit", WidgetFits);
        var layer = WidgetChoice(el, path, "layer", WidgetLayers);
        var wide = LoadWidgetPlace(el, path, "wide", TableWidget.WideColumns, TableWidget.MaxWideRow);
        var phone = LoadWidgetPlace(el, path, "phone", TableWidget.PhoneColumns, TableWidget.MaxPhoneRow);
        var show = LoadWidgetShow(el, path, type, known, containerById, varById);

        bool? status = null;
        if (el.TryGetProperty("status", out var statusEl) && statusEl.ValueKind != JsonValueKind.Null)
        {
            if (type != "turn") _bag.Warning(Join(path, "status"), $"A '{type}' widget does not take 'status'. It is ignored.");
            else if (statusEl.ValueKind is JsonValueKind.True or JsonValueKind.False) status = statusEl.GetBoolean();
            else _bag.Warning(Join(path, "status"), "'status' must be true or false. It is ignored.");
        }

        string? text = null;
        if (el.TryGetProperty("text", out var textEl) && textEl.ValueKind != JsonValueKind.Null)
        {
            if (type != "text") _bag.Warning(Join(path, "text"), $"A '{type}' widget does not take 'text'. It is ignored.");
            else if (textEl.ValueKind != JsonValueKind.String) _bag.Warning(Join(path, "text"), "'text' must be text. It is ignored.");
            else
            {
                text = textEl.GetString()!;
                if (text.Length > _limits.MaxWidgetTextLength)
                {
                    var cut = _limits.MaxWidgetTextLength;
                    if (char.IsHighSurrogate(text[cut - 1])) cut--;
                    text = text[..cut];
                    _bag.Warning(Join(path, "text"), $"'text' is cut to {_limits.MaxWidgetTextLength} characters.");
                }
            }
        }

        string? image = null;
        if (el.TryGetProperty("image", out var imageEl) && imageEl.ValueKind != JsonValueKind.Null)
        {
            if (type != "picture") _bag.Warning(Join(path, "image"), $"A '{type}' widget does not take 'image'. It is ignored.");
            else if (imageEl.ValueKind != JsonValueKind.String || imageEl.GetString() is not { Length: > 0 } name)
                _bag.Warning(Join(path, "image"), "'image' must be the name of an asset. It is ignored.");
            else
            {
                image = name;
                if (Images.Problem(_assetByName, name) is { } problem) _bag.Warning(Join(path, "image"), problem + " The picture draws nothing.");
            }
        }

        string? alt = null;
        if (el.TryGetProperty("alt", out var altEl) && altEl.ValueKind != JsonValueKind.Null)
        {
            if (type != "picture") _bag.Warning(Join(path, "alt"), $"A '{type}' widget does not take 'alt'. It is ignored.");
            else if (altEl.ValueKind != JsonValueKind.String) _bag.Warning(Join(path, "alt"), "'alt' must be text (empty for a decoration). It is ignored.");
            else alt = altEl.GetString();
        }

        return new TableWidget(id, type)
        {
            Of = of, Seat = seat, Label = label, NoLabel = noLabel, Frame = frame, Fit = fit, Layer = layer, Wide = wide, Phone = phone,
            Show = show, Status = status, Text = text, Image = image, Alt = alt,
        };
    }

    private static string OfKind(string type) => type switch { "board" => "board", "zone" => "zone", "value" => "value", _ => "action, or $undo or $endTurn" };

    private void CheckWidgetOf(
        string path, string type, string of, Dictionary<string, PlaceContainer> containerById,
        Dictionary<string, VarDef> varById, HashSet<string> actionIds)
    {
        var ok = type switch
        {
            "board" => containerById.GetValueOrDefault(of) is BoardDef,
            "zone" => containerById.GetValueOrDefault(of) is ZoneDef,
            "value" => varById.ContainsKey(of),
            _ => of is "$undo" or "$endTurn" || actionIds.Contains(of),
        };
        if (!ok) _bag.Warning(Join(path, "of"), $"'{of}' is not a {OfKind(type)} in this game, so the widget draws nothing.");
    }

    private string? WidgetChoice(JsonElement el, string path, string prop, string[] allowed)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        if (v.ValueKind == JsonValueKind.String && allowed.Contains(v.GetString())) return v.GetString();
        _bag.Warning(Join(path, prop), $"'{prop}' must be one of: {string.Join(", ", allowed)}. It is ignored.");
        return null;
    }

    private List<string>? LoadWidgetShow(
        JsonElement el, string path, string type, bool known, Dictionary<string, PlaceContainer> containerById, Dictionary<string, VarDef> varById)
    {
        if (!el.TryGetProperty("show", out var list) || list.ValueKind == JsonValueKind.Null) return null;
        var spath = Join(path, "show");
        if (type is not ("tabs" or "me" or "players" or "values"))
        {
            _bag.Warning(spath, $"A '{type}' widget does not take 'show'. It is ignored.");
            return null;
        }
        if (list.ValueKind != JsonValueKind.Array)
        {
            _bag.Warning(spath, "'show' must be a list of names. It is ignored.");
            return null;
        }
        if (!known) return null;
        var (what, accepts) = type switch
        {
            "tabs" => ("a shared zone or board", (Func<string, bool>)(n => containerById.TryGetValue(n, out var c) && !c.PerPlayer)),
            "values" => ("a shared value", n => varById.TryGetValue(n, out var v) && !v.PerPlayer),
            _ => ("a per-player zone or value", n => containerById.TryGetValue(n, out var c) && c.PerPlayer || varById.TryGetValue(n, out var v) && v.PerPlayer),
        };
        var names = new List<string>();
        var i = -1;
        foreach (var item in list.EnumerateArray())
        {
            i++;
            if (item.ValueKind != JsonValueKind.String || item.GetString() is not { Length: > 0 } name)
                _bag.Warning($"{spath}[{i}]", "Each entry must be a name.");
            else if (!accepts(name)) _bag.Warning($"{spath}[{i}]", $"'{name}' is not {what}; it is ignored.");
            else if (names.Contains(name)) _bag.Warning($"{spath}[{i}]", $"'{name}' is listed twice; the second is ignored.");
            else names.Add(name);
        }
        return names;
    }

    /// <summary>A rectangle (fixed into the grid), <c>"hide"</c>, or null when absent or unusable.</summary>
    private WidgetPlace? LoadWidgetPlace(JsonElement el, string path, string prop, int columns, int maxRow)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        var rpath = Join(path, prop);
        if (v.ValueKind == JsonValueKind.String && v.GetString() == "hide") return WidgetPlace.Hide;
        if (v.ValueKind != JsonValueKind.Object)
        {
            _bag.Warning(rpath, $"'{prop}' must be a rectangle like {{ \"x\": 1, \"y\": 1, \"w\": 8, \"h\": 4 }} or \"hide\". It is ignored.");
            return null;
        }
        WarnUnknown(v, rpath, WidgetRectKeys);
        var raw = new int[4];
        for (var k = 0; k < 4; k++)
        {
            if (!v.TryGetProperty(WidgetRectKeys[k], out var n) || n.ValueKind != JsonValueKind.Number || !n.TryGetDouble(out var d))
            {
                _bag.Warning(rpath, $"'{prop}' needs a whole number for each of x, y, w and h, so it is ignored: the widget is placed automatically.");
                return null;
            }
            raw[k] = (int)Math.Clamp(Math.Round(d, MidpointRounding.AwayFromZero), -1_000_000, 1_000_000);
            if (d != Math.Floor(d) && Math.Abs(d) < 1_000_000)
                _bag.Warning(Join(rpath, WidgetRectKeys[k]), $"'{WidgetRectKeys[k]}' must be a whole number; {d} is rounded to {raw[k]}.");
        }
        var w = Math.Clamp(raw[2], 1, columns);
        var h = Math.Clamp(raw[3], 1, TableWidget.MaxHeight);
        var x = Math.Clamp(raw[0], 1, columns);
        if (x + w - 1 > columns) x = columns - w + 1;
        var y = Math.Clamp(raw[1], 1, maxRow);
        if (x != raw[0] || y != raw[1] || w != raw[2] || h != raw[3])
            _bag.Warning(rpath, $"'{prop}' does not fit the grid (x 1-{columns}, y 1-{maxRow}, w 1-{columns}, h 1-{TableWidget.MaxHeight}, x + w - 1 at most {columns}); it is moved to x {x}, y {y}, w {w}, h {h}.");
        return new WidgetPlace(new WidgetRect(x, y, w, h));
    }

    /// <summary>Two widgets in the normal layer may not share cells in one layout (back and front widgets may overlap anything). Warning only.</summary>
    private void CheckWidgetOverlaps(List<TableWidget> widgets, List<string> paths)
    {
        foreach (var (layout, place) in new (string, Func<TableWidget, WidgetPlace?>)[] { ("wide", x => x.Wide), ("phone", x => x.Phone) })
        {
            var placed = widgets.Select((x, index) => (x, index, rect: place(x)?.Rect)).Where(p => p.x.Layer is null && p.rect is not null).ToList();
            for (var b = 1; b < placed.Count; b++)
                for (var a = 0; a < b; a++)
                    if (Overlaps(placed[a].rect!, placed[b].rect!))
                    {
                        _bag.Warning($"{paths[placed[b].index]}.{layout}",
                            $"'{placed[b].x.Id}' overlaps '{placed[a].x.Id}' in the {layout} layout; it is drawn on top of it.");
                        break;
                    }
        }
    }

    private static bool Overlaps(WidgetRect a, WidgetRect b) =>
        a.X < b.X + b.W && b.X < a.X + a.W && a.Y < b.Y + b.H && b.Y < a.Y + a.H;
}
