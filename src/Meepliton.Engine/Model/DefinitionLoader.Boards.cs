using System.Text.Json;
using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>Loading of boards (spaces and links), the asset manifest and the style section.</summary>
internal sealed partial class DefinitionLoader
{
    private static readonly string[] Outlines = ["rect", "round", "hex", "none"];
    private static readonly string[] ThemeKeys = ["background", "surface", "text", "accent", "cardFace", "cardText", "cardBack"];
    private static readonly string[] Fonts = ["sans", "serif", "mono", "display"];
    private static readonly string[] GeneratorKinds = ["grid", "hex", "track"];

    [GeneratedRegex("^[A-Za-z0-9_][A-Za-z0-9_,.\\-]*$")]
    private static partial Regex PlaceIdPattern();

    [GeneratedRegex("^[a-z0-9_-]{1,40}$")]
    private static partial Regex AssetNamePattern();

    [GeneratedRegex("^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")]
    private static partial Regex ColorPattern();

    private double? Double(JsonElement el, string prop, string path, double? fallback, double min = double.MinValue, double max = double.MaxValue)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return fallback;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out var d) && d >= min && d <= max) return d;
        _bag.Error(Join(path, prop), max == double.MaxValue
            ? $"'{prop}' must be a number above {min}."
            : $"'{prop}' must be a number from {min} to {max}.");
        return fallback;
    }

    private IReadOnlyDictionary<string, object?> LoadProps(JsonElement el, string path)
    {
        var props = new Dictionary<string, object?>();
        if (!el.TryGetProperty("props", out var p) || p.ValueKind == JsonValueKind.Null) return props;
        if (p.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "props"), "'props' must be an object.");
            return props;
        }
        foreach (var prop in p.EnumerateObject())
        {
            var ppath = Join(path, "props." + prop.Name);
            if (prop.Name is "id" or "label" or "kind")
                _bag.Error(ppath, $"'{prop.Name}' is a built-in property of spaces and links and cannot be a prop.");
            props[prop.Name] = prop.Value.ValueKind == JsonValueKind.Null ? null : Scalar(prop.Value, ppath, allowBool: true);
        }
        return props;
    }

    // ---- boards ----

    private List<BoardDef> LoadBoards(JsonElement root)
    {
        var boards = new List<BoardDef>();
        var seen = new HashSet<string>();
        long totalSpaces = 0, totalLinks = 0;
        var seenBoards = 0;
        foreach (var (el, path) in Items(root, "boards"))
        {
            if (++seenBoards > _limits.MaxBoards)
            {
                _bag.Error("boards", $"A game can have at most {_limits.MaxBoards} boards.");
                break;
            }
            WarnUnknown(el, path, "id", "label", "aspect", "drawLinks", "linkPlaces", "generate", "spaces", "links", "live", "view", "display");
            var id = Id(el, path, seen);
            var generator = LoadGenerator(el, path);
            if (generator is not null && totalSpaces + BoardGenerators.SpaceCount(generator) > _limits.MaxSpacesTotal)
            {
                _bag.Error(path, $"All the boards together can have at most {_limits.MaxSpacesTotal} spaces.");
                break;
            }
            var spaces = new List<SpaceDef>();
            var links = new List<LinkDef>();
            var aspect = 1.5;
            if (generator is not null && !_bag.HasErrors)
            {
                var (gs, gl, ga) = BoardGenerators.Generate(generator);
                spaces.AddRange(gs);
                links.AddRange(gl);
                aspect = ga;
            }
            aspect = Double(el, "aspect", path, aspect, 0.01, 100) ?? aspect;

            var look = LoadSpaceLook(el, path);
            var handSpaces = LoadSpaces(el, path, spaces);
            var handLinks = LoadLinks(el, path, spaces, links);
            if (spaces.Count > _limits.MaxSpacesPerBoard)
                _bag.Error(path, $"A board can have at most {_limits.MaxSpacesPerBoard} spaces (this one has {spaces.Count}).");
            if (links.Count > _limits.MaxLinksPerBoard)
                _bag.Error(path, $"A board can have at most {_limits.MaxLinksPerBoard} links (this one has {links.Count}).");

            totalSpaces += spaces.Count;
            totalLinks += links.Count;
            if (totalSpaces > _limits.MaxSpacesTotal)
            {
                _bag.Error(path, $"All the boards together can have at most {_limits.MaxSpacesTotal} spaces.");
                break;
            }
            if (totalLinks > _limits.MaxLinksTotal)
            {
                _bag.Error(path, $"All the boards together can have at most {_limits.MaxLinksTotal} links.");
                break;
            }

            if (id is not null && !_bag.HasErrors)
                boards.Add(new BoardDef(id, OptString(el, "label", path, id), aspect, OptBool(el, "drawLinks", path, false),
                    OptBool(el, "linkPlaces", path, false), generator, handSpaces, handLinks, spaces, links, OptBool(el, "live", path, false), look,
                    Choice(el, "display", path, Displays, "pieces")));
        }
        return boards;
    }

    private GeneratorDef? LoadGenerator(JsonElement el, string path)
    {
        if (!el.TryGetProperty("generate", out var g) || g.ValueKind == JsonValueKind.Null) return null;
        var gpath = Join(path, "generate");
        if (g.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(gpath, "'generate' must be an object like { \"kind\": \"grid\", \"rows\": 3, \"cols\": 3 }.");
            return null;
        }
        WarnUnknown(g, gpath, "kind", "rows", "cols", "diagonals", "count", "loop", "perRow");
        var kind = Choice(g, "kind", gpath, GeneratorKinds, "grid");
        int rows = 0, cols = 0, count = 0, perRow = 0;
        var loop = false;
        if (kind == "track")
        {
            count = Int(g, "count", gpath, null) ?? 0;
            loop = OptBool(g, "loop", gpath, false);
            perRow = Int(g, "perRow", gpath, Math.Clamp(count, 1, 10)) ?? 1;
            if (count < 2) _bag.Error(Join(gpath, "count"), "A track needs at least 2 spaces.");
            else if (loop && count < 3) _bag.Error(Join(gpath, "loop"), "A looping track needs at least 3 spaces.");
            if (perRow < 1) _bag.Error(Join(gpath, "perRow"), "'perRow' must be at least 1.");
        }
        else
        {
            rows = Int(g, "rows", gpath, null) ?? 0;
            cols = Int(g, "cols", gpath, null) ?? 0;
            if (rows < 1 || cols < 1) _bag.Error(gpath, "'rows' and 'cols' must be at least 1.");
        }
        var def = new GeneratorDef(kind, rows, cols, kind == "grid" && OptBool(g, "diagonals", gpath, false), count, loop, perRow);
        if (BoardGenerators.SpaceCount(def) > _limits.MaxSpacesPerBoard)
        {
            _bag.Error(gpath, $"A board can have at most {_limits.MaxSpacesPerBoard} spaces.");
            return null;
        }
        return _bag.HasErrors ? null : def;
    }

    /// <summary>The <c>view.space</c> expressions of a board (<c>color</c>, <c>image</c>, <c>label</c>), each with <c>space</c> bound.</summary>
    private SpaceLook? LoadSpaceLook(JsonElement board, string path)
    {
        if (!board.TryGetProperty("view", out var v) || v.ValueKind == JsonValueKind.Null) return null;
        var vpath = Join(path, "view");
        if (v.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(vpath, "'view' must be an object like { \"space\": { \"color\": \"...\" } }.");
            return null;
        }
        WarnUnknown(v, vpath, "space");
        if (!v.TryGetProperty("space", out var sp) || sp.ValueKind != JsonValueKind.Object) return null;
        var spath = Join(vpath, "space");
        WarnUnknown(sp, spath, "color", "image", "label");
        var look = new SpaceLook(
            LoadExprProp(sp, "color", spath, required: false), LoadExprProp(sp, "image", spath, required: false),
            LoadExprProp(sp, "label", spath, required: false));
        return look.Expressions.Any() ? look : null;
    }

    /// <summary>A colour: a palette name or #rgb / #rrggbb. Null when absent; an error (and null) when it is neither.</summary>
    private string? OptColor(JsonElement el, string path)
    {
        if (!el.TryGetProperty("color", out var v) || v.ValueKind == JsonValueKind.Null) return null;
        var text = v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        if (CardAppearance.IsColor(text)) return text;
        _bag.Error(Join(path, "color"), "A colour is a palette name (red, dark, blue, green, gold, plain, gray) or written #rgb or #rrggbb.");
        return null;
    }

    /// <summary>An asset name that must be listed in 'assets'. Null when absent.</summary>
    private string? OptAsset(JsonElement el, string path)
    {
        if (!el.TryGetProperty("image", out var v) || v.ValueKind == JsonValueKind.Null) return null;
        var name = v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        if (_assetNames.Contains(name)) return name;
        _bag.Error(Join(path, "image"), v.ValueKind == JsonValueKind.String ? $"There is no asset named '{name}' in 'assets'." : "'image' must be an asset name.");
        return null;
    }

    /// <summary>
    /// Hand-written spaces. One whose id matches a generated space merges into it: whatever the entry states replaces the
    /// generated value, props are added over the generated ones. Two hand-written entries with one id are an error.
    /// </summary>
    private List<SpaceDef> LoadSpaces(JsonElement board, string path, List<SpaceDef> all)
    {
        var hand = new List<SpaceDef>();
        var handIds = new HashSet<string>();
        var index = all.Select((s, i) => (s.Id, i)).ToDictionary(x => x.Id, x => x.i);
        foreach (var (el, spath) in Items(board, path, "spaces"))
        {
            WarnUnknown(el, spath, "id", "label", "x", "y", "w", "h", "outline", "props", "color", "image");
            var id = ReqString(el, "id", spath);
            if (id is not null && !PlaceIdPattern().IsMatch(id))
            {
                _bag.Error(Join(spath, "id"), $"'{id}' is not a valid space id: use letters, digits, '_', '-', ',' and '.'.");
                id = null;
            }
            if (id is not null && !handIds.Add(id))
            {
                _bag.Error(Join(spath, "id"), $"Duplicate space id '{id}'.");
                id = null;
            }
            var existing = id is not null && index.TryGetValue(id, out var at) ? all[at] : null;
            var x = Double(el, "x", spath, existing?.X ?? 50, 0, 100) ?? 50;
            var y = Double(el, "y", spath, existing?.Y ?? 50, 0, 100) ?? 50;
            var w = Double(el, "w", spath, existing?.W ?? 6, 0.1, 100) ?? 6;
            var h = Double(el, "h", spath, existing?.H ?? 6, 0.1, 100) ?? 6;
            var outline = Choice(el, "outline", spath, Outlines, existing?.Outline ?? "rect");
            var props = LoadProps(el, spath);
            if (id is null) continue;
            if (existing is not null)
            {
                var merged = new Dictionary<string, object?>(existing.Props);
                foreach (var (key, value) in props) merged[key] = value;
                props = merged;
            }
            var space = new SpaceDef(id, OptString(el, "label", spath, existing?.Label ?? id), x, y, w, h, outline, props,
                OptColor(el, spath) ?? existing?.Color, OptAsset(el, spath) ?? existing?.Image);
            hand.Add(space);
            if (existing is not null) all[index[id]] = space;
            else
            {
                index[id] = all.Count;
                all.Add(space);
            }
        }
        return hand;
    }

    /// <summary>Hand-written links. One whose id matches a generated link merges into it like a space does.</summary>
    private List<LinkDef> LoadLinks(JsonElement board, string path, List<SpaceDef> spaces, List<LinkDef> all)
    {
        var hand = new List<LinkDef>();
        var spaceIds = spaces.Select(s => s.Id).ToHashSet();
        var handIds = new HashSet<string>();
        var index = all.Select((l, i) => (l.Id, i)).ToDictionary(x => x.Id, x => x.i);
        foreach (var (el, lpath) in Items(board, path, "links"))
        {
            WarnUnknown(el, lpath, "id", "from", "to", "kind", "label", "oneWay", "place", "props");
            var explicitId = el.TryGetProperty("id", out var idEl) && idEl.ValueKind == JsonValueKind.String ? idEl.GetString() : null;
            var existing = explicitId is not null && index.TryGetValue(explicitId, out var found) ? all[found] : null;
            var from = existing is not null && !el.TryGetProperty("from", out _) ? existing.From : ReqString(el, "from", lpath);
            var to = existing is not null && !el.TryGetProperty("to", out _) ? existing.To : ReqString(el, "to", lpath);
            if (from is not null && !spaceIds.Contains(from)) { _bag.Error(Join(lpath, "from"), $"Unknown space '{from}'."); from = null; }
            if (to is not null && !spaceIds.Contains(to)) { _bag.Error(Join(lpath, "to"), $"Unknown space '{to}'."); to = null; }
            var id = OptString(el, "id", lpath, from is null || to is null ? "" : from + "-" + to);
            existing ??= id.Length > 0 && index.TryGetValue(id, out var byDefault) && !handIds.Contains(id) ? all[byDefault] : null;
            if (id.Length > 0 && !PlaceIdPattern().IsMatch(id))
            {
                _bag.Error(Join(lpath, "id"), $"'{id}' is not a valid link id: use letters, digits, '_', '-', ',' and '.'.");
                id = "";
            }
            else if (id.Length > 0 && !handIds.Add(id))
            {
                _bag.Error(Join(lpath, "id"), $"Duplicate link id '{id}'; give links between the same two spaces an explicit id.");
                id = "";
            }
            var kind = OptString(el, "kind", lpath, existing?.Kind ?? "link");
            if (kind.Length == 0) _bag.Error(Join(lpath, "kind"), "'kind' cannot be empty.");
            var label = el.TryGetProperty("label", out var lb) && lb.ValueKind == JsonValueKind.String ? lb.GetString() : existing?.Label;
            var props = LoadProps(el, lpath);
            if (from is null || to is null || id.Length == 0) continue;
            if (existing is not null)
            {
                var merged = new Dictionary<string, object?>(existing.Props);
                foreach (var (key, value) in props) merged[key] = value;
                props = merged;
            }
            var link = new LinkDef(id, from, to, kind, label, OptBool(el, "oneWay", lpath, existing?.OneWay ?? false),
                OptBool(el, "place", lpath, existing?.Place ?? false), props);
            hand.Add(link);
            if (existing is not null) all[index[id]] = link;
            else
            {
                index[id] = all.Count;
                all.Add(link);
            }
        }
        return hand;
    }

    private IEnumerable<(JsonElement Item, string Path)> Items(JsonElement parent, string parentPath, string prop)
    {
        if (!parent.TryGetProperty(prop, out var arr) || arr.ValueKind == JsonValueKind.Null) yield break;
        var basePath = Join(parentPath, prop);
        if (arr.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(basePath, $"'{prop}' must be an array.");
            yield break;
        }
        var i = 0;
        foreach (var item in arr.EnumerateArray())
        {
            var path = $"{basePath}[{i++}]";
            if (item.ValueKind != JsonValueKind.Object) _bag.Error(path, "Each entry must be an object.");
            else yield return (item, path);
        }
    }

    // ---- assets and style ----

    private List<AssetDef> LoadAssets(JsonElement root)
    {
        var assets = new List<AssetDef>();
        var names = new HashSet<string>();
        foreach (var (el, path) in Items(root, "assets"))
        {
            WarnUnknown(el, path, "name", "id");
            var name = ReqString(el, "name", path);
            var id = ReqString(el, "id", path);
            if (name is not null && !AssetNamePattern().IsMatch(name))
            {
                _bag.Error(Join(path, "name"), "Asset names are 1-40 characters of a-z, 0-9, '-' and '_'.");
                name = null;
            }
            if (name is not null && !names.Add(name))
            {
                _bag.Error(Join(path, "name"), $"Duplicate asset name '{name}'.");
                name = null;
            }
            if (name is not null && id is not null) assets.Add(new AssetDef(name, id));
        }
        return assets;
    }

    private StyleDef LoadStyle(JsonElement root, List<AssetDef> assets, List<BoardDef> boards)
    {
        var empty = new StyleDef([], null, null, []);
        if (!root.TryGetProperty("style", out var st) || st.ValueKind == JsonValueKind.Null) return empty;
        if (st.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("style", "'style' must be an object.");
            return empty;
        }
        WarnUnknown(st, "style", "theme", "backgroundImage", "cardBackImage", "boards");
        var assetNames = assets.Select(a => a.Name).ToHashSet();

        string? AssetRef(JsonElement el, string prop, string path)
        {
            if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return null;
            if (v.ValueKind != JsonValueKind.String)
            {
                _bag.Error(Join(path, prop), $"'{prop}' must be an asset name.");
                return null;
            }
            var name = v.GetString()!;
            if (assetNames.Contains(name)) return name;
            _bag.Error(Join(path, prop), $"There is no asset named '{name}' in 'assets'.");
            return null;
        }

        var theme = new List<(string, string)>();
        if (st.TryGetProperty("theme", out var th) && th.ValueKind != JsonValueKind.Null)
        {
            if (th.ValueKind != JsonValueKind.Object) _bag.Error("style.theme", "'theme' must be an object.");
            else
            {
                WarnUnknown(th, "style.theme", [.. ThemeKeys, "font"]);
                foreach (var key in ThemeKeys)
                {
                    if (!th.TryGetProperty(key, out var cv) || cv.ValueKind == JsonValueKind.Null) continue;
                    var color = cv.ValueKind == JsonValueKind.String ? cv.GetString()! : "";
                    if (ColorPattern().IsMatch(color)) theme.Add((key, color.ToLowerInvariant()));
                    else _bag.Error("style.theme." + key, "Colours are written #rgb or #rrggbb.");
                }
                if (th.TryGetProperty("font", out var fv) && fv.ValueKind != JsonValueKind.Null)
                {
                    var font = fv.ValueKind == JsonValueKind.String ? fv.GetString()! : "";
                    if (Fonts.Contains(font)) theme.Add(("font", font));
                    else _bag.Error("style.theme.font", $"'font' must be one of: {string.Join(", ", Fonts)}.");
                }
            }
        }
        Contrast.Check(theme, _bag);

        var boardStyles = new List<(string, BoardStyle)>();
        if (st.TryGetProperty("boards", out var bs) && bs.ValueKind != JsonValueKind.Null)
        {
            if (bs.ValueKind != JsonValueKind.Object) _bag.Error("style.boards", "'boards' must be an object keyed by board id.");
            else
                foreach (var entry in bs.EnumerateObject())
                {
                    var bpath = "style.boards." + entry.Name;
                    if (!boards.Any(b => b.Id == entry.Name) && !_bag.HasErrors)
                        _bag.Error(bpath, $"There is no board '{entry.Name}'.");
                    if (entry.Value.ValueKind != JsonValueKind.Object)
                    {
                        _bag.Error(bpath, "Each board style must be an object.");
                        continue;
                    }
                    WarnUnknown(entry.Value, bpath, "image", "showGrid");
                    boardStyles.Add((entry.Name, new BoardStyle(AssetRef(entry.Value, "image", bpath), OptBool(entry.Value, "showGrid", bpath, true))));
                }
        }
        return new StyleDef(theme, AssetRef(st, "backgroundImage", "style"), AssetRef(st, "cardBackImage", "style"), boardStyles);
    }
}
