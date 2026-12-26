using System.Text.Json;
using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>Loading of boards (spaces and links).</summary>
internal sealed partial class DefinitionLoader
{
    private static readonly string[] Outlines = ["rect", "round", "hex", "none", "point"];
    private static readonly string[] GeneratorKinds = ["grid", "hex", "track"];

    [GeneratedRegex("^[A-Za-z0-9_][A-Za-z0-9_,.\\-]*\\z")]
    private static partial Regex PlaceIdPattern();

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
            WarnUnknown(el, path, [.. ContainerKeys, "aspect", "drawLinks", "linkPlaces", "directions", "generate", "spaces", "links", "view"]);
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
            var (perPlayer, visibility, live, display, vars, count) = LoadContainer(el, path, "boards");
            var stateDecls = vars.Where(v => v.On == VarDef.Space).ToList();
            var linkStateDecls = vars.Where(v => v.On == VarDef.Link).ToList();
            var offSpaces = new List<string>();
            var offLinks = new List<string>();
            var handSpaces = LoadSpaces(el, path, spaces, stateDecls, offSpaces);
            if (offSpaces.Count > 0)
            {
                // A switched-off space goes with every link that touches it (format reference, 26); nothing else moves or is renamed.
                var gone = offSpaces.ToHashSet();
                spaces.RemoveAll(s => gone.Contains(s.Id));
                links.RemoveAll(l => gone.Contains(l.From) || gone.Contains(l.To));
                if (generator is { Corners: true }) BoardGenerators.Prune(spaces, links);
            }
            var handLinks = LoadLinks(el, path, spaces, links, linkStateDecls, offLinks);
            for (var v = 0; v < vars.Count; v++)
                if (vars[v].On == VarDef.Link ? links.Any(l => l.Props.ContainsKey(vars[v].Id)) : spaces.Any(s => s.Props.ContainsKey(vars[v].Id)))
                    _bag.Error(Join(path, $"vars[{v}].id"), $"'{vars[v].Id}' is also a fixed property of this board's {vars[v].On}s; a value is either fixed or changeable.");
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
                    OptBool(el, "linkPlaces", path, false), generator, handSpaces, handLinks, spaces, links, live, look,
                    display, vars, perPlayer, visibility, countVisibility: count) { OffSpaces = offSpaces, OffLinks = offLinks, Directions = Directions(el, path) ?? BoardGenerators.Ring(generator) });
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
        WarnUnknown(g, gpath, "kind", "rows", "cols", "diagonals", "count", "loop", "perRow", "corners", "sides", "grows");
        var kind = Choice(g, "kind", gpath, GeneratorKinds, "grid");
        int rows = 0, cols = 0, count = 0, perRow = 0;
        var loop = false;
        if (kind == "track")
        {
            count = Int(g, "count", gpath, null) ?? 0;
            loop = OptBool(g, "loop", gpath, false);
            // A loop with no rows given is drawn as a ring (perRow 0).
            var ring = loop && !g.TryGetProperty("perRow", out _);
            perRow = ring ? 0 : Int(g, "perRow", gpath, Math.Clamp(count, 1, 10)) ?? 1;
            if (count < 2) _bag.Error(Join(gpath, "count"), "A track needs at least 2 spaces.");
            else if (loop && count < 3) _bag.Error(Join(gpath, "loop"), "A looping track needs at least 3 spaces.");
            if (!ring && perRow < 1) _bag.Error(Join(gpath, "perRow"), "'perRow' must be at least 1.");
        }
        else
        {
            rows = Int(g, "rows", gpath, null) ?? 0;
            cols = Int(g, "cols", gpath, null) ?? 0;
            if (rows < 1 || cols < 1) _bag.Error(gpath, "'rows' and 'cols' must be at least 1.");
        }
        bool corners = OptBool(g, "corners", gpath, false), sides = OptBool(g, "sides", gpath, false);
        if (kind == "track" && (corners || sides))
            _bag.Error(Join(gpath, corners ? "corners" : "sides"), "Only grid and hex boards have corners and sides; a track has neither.");
        else if (sides && !corners)
            _bag.Error(Join(gpath, "sides"), "'sides' needs 'corners': a side is the link between two corners. Add \"corners\": true.");
        var grows = OptBool(g, "grows", gpath, false);
        if (grows && kind == "track") _bag.Error(Join(gpath, "grows"), "Only grid and hex boards grow; a track has a fixed number of spaces.");
        else if (grows && corners) _bag.Error(Join(gpath, "grows"), "A board with corners does not grow: leave out 'grows' or 'corners'.");
        var def = new GeneratorDef(kind, rows, cols, kind == "grid" && OptBool(g, "diagonals", gpath, false), count, loop, perRow, corners, sides, grows);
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
        WarnUnknown(sp, spath, "color", "image", "label", "name");
        var look = new SpaceLook(
            LoadExprProp(sp, "color", spath, required: false), LoadExprProp(sp, "image", spath, required: false),
            LoadExprProp(sp, "label", spath, required: false), LoadExprProp(sp, "name", spath, required: false));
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

    /// <summary>An image (an asset name, or <c>sheet#cell</c>) that must exist. Null when absent.</summary>
    private string? OptAsset(JsonElement el, string path) => ImageLiteral(el, "image", path);

    /// <summary>
    /// Hand-written spaces. One whose id matches a generated space merges into it: whatever the entry states replaces the
    /// generated value, props are added over the generated ones. Two hand-written entries with one id are an error.
    /// </summary>
    private List<SpaceDef> LoadSpaces(JsonElement board, string path, List<SpaceDef> all, IReadOnlyList<VarDef> stateDecls, List<string> off)
    {
        var hand = new List<SpaceDef>();
        var handIds = new HashSet<string>();
        var index = all.Select((s, i) => (s.Id, i)).ToDictionary(x => x.Id, x => x.i);
        foreach (var (el, spath) in Items(board, path, "spaces"))
        {
            WarnUnknown(el, spath, "id", "label", "x", "y", "w", "h", "outline", "props", "color", "image", "initial", "off");
            var id = ReqString(el, "id", spath);
            if (OptBool(el, "off", spath, false))
            {
                // Takes a generated space out of the board (format reference, 26). The entry says nothing else.
                if (id is null) continue;
                if (!handIds.Add(id)) _bag.Error(Join(spath, "id"), $"Duplicate space id '{id}'.");
                else if (!index.ContainsKey(id) || off.Contains(id))
                    _bag.Error(Join(spath, "off"), $"'off' takes a generated space out of the board, and '{id}' is not one the generator makes. Leave a hand-written space out instead.");
                else
                {
                    WarnIgnoredWithOff(el, spath, "space");
                    off.Add(id);
                }
                continue;
            }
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
            var starts = LoadStarts(el, spath, stateDecls, "space");
            if (id is null) continue;
            if (existing is not null)
            {
                var merged = new Dictionary<string, object?>(existing.Props);
                foreach (var (key, value) in props) merged[key] = value;
                props = merged;
                if (existing.StateInitial is { Count: > 0 } before)
                {
                    var both = new Dictionary<string, object?>(before);
                    foreach (var (key, value) in starts ?? new Dictionary<string, object?>()) both[key] = value;
                    starts = both;
                }
            }
            var space = new SpaceDef(id, OptString(el, "label", spath, existing?.Label ?? id), x, y, w, h, outline, props,
                OptColor(el, spath) ?? existing?.Color, OptAsset(el, spath) ?? existing?.Image, starts);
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
    private List<LinkDef> LoadLinks(JsonElement board, string path, List<SpaceDef> spaces, List<LinkDef> all, IReadOnlyList<VarDef> stateDecls, List<string> off)
    {
        var hand = new List<LinkDef>();
        var spaceIds = spaces.Select(s => s.Id).ToHashSet();
        var handIds = new HashSet<string>();
        var index = all.Select((l, i) => (l.Id, i)).ToDictionary(x => x.Id, x => x.i);
        foreach (var (el, lpath) in Items(board, path, "links"))
        {
            WarnUnknown(el, lpath, "id", "from", "to", "kind", "label", "oneWay", "place", "props", "initial", "draw", "off");
            var explicitId = el.TryGetProperty("id", out var idEl) && idEl.ValueKind == JsonValueKind.String ? idEl.GetString() : null;
            if (OptBool(el, "off", lpath, false))
            {
                // Takes a generated link out of the board (format reference, 26): named by its id, or by from and to.
                var offId = explicitId ?? (OptString(el, "from", lpath, "") is { Length: > 0 } f && OptString(el, "to", lpath, "") is { Length: > 0 } t ? f + "-" + t : null);
                if (offId is null) _bag.Error(lpath, "An 'off' link needs the 'id' of the link to take out (or its 'from' and 'to').");
                else if (!handIds.Add(offId)) _bag.Error(Join(lpath, "id"), $"Duplicate link id '{offId}'; give links between the same two spaces an explicit id.");
                else if (!index.ContainsKey(offId) || off.Contains(offId))
                    _bag.Error(Join(lpath, "off"), $"'off' takes a generated link out of the board, and '{offId}' is not one the generator makes. Leave a hand-written link out instead.");
                else
                {
                    WarnIgnoredWithOff(el, lpath, "link");
                    off.Add(offId);
                }
                continue;
            }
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
            var starts = LoadStarts(el, lpath, stateDecls, "link");
            bool? draw = el.TryGetProperty("draw", out var drawEl) && drawEl.ValueKind != JsonValueKind.Null ? OptBool(el, "draw", lpath, true) : existing?.Draw;
            if (from is null || to is null || id.Length == 0) continue;
            if (existing is not null)
            {
                var merged = new Dictionary<string, object?>(existing.Props);
                foreach (var (key, value) in props) merged[key] = value;
                props = merged;
                if (existing.StateInitial is { Count: > 0 } before)
                {
                    var both = new Dictionary<string, object?>(before);
                    foreach (var (key, value) in starts ?? new Dictionary<string, object?>()) both[key] = value;
                    starts = both;
                }
            }
            var link = new LinkDef(id, from, to, kind, label, OptBool(el, "oneWay", lpath, existing?.OneWay ?? false),
                OptBool(el, "place", lpath, existing?.Place ?? false), props, starts, draw);
            hand.Add(link);
            if (existing is not null) all[index[id]] = link;
            else
            {
                index[id] = all.Count;
                all.Add(link);
            }
        }
        if (off.Count > 0)
        {
            var gone = off.ToHashSet();
            all.RemoveAll(l => gone.Contains(l.Id));
        }
        return hand;
    }

    /// <summary>An entry that switches something off says only which one; anything else it carries is ignored, with a warning.</summary>
    private void WarnIgnoredWithOff(JsonElement el, string path, string what)
    {
        var extra = el.EnumerateObject().Select(p => p.Name).Where(n => n is not ("id" or "off" or "from" or "to")).ToList();
        if (extra.Count > 0)
            _bag.Warning(path, $"This {what} is switched off, so {string.Join(", ", extra.Select(n => $"'{n}'"))} {(extra.Count == 1 ? "is" : "are")} ignored.");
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

    /// <summary>A board's own <c>directions</c> (35.2): kinds of its links, each once, in the order they turn. Null when it gives none.</summary>
    private string[]? Directions(JsonElement board, string path)
    {
        if (!board.TryGetProperty("directions", out var d) || d.ValueKind == JsonValueKind.Null) return null;
        var names = d.ValueKind == JsonValueKind.Array ? d.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString()! : "").ToArray() : [];
        if (names.Length == 0 || names.Distinct().Count() != names.Length || names.Any(n => n.Length == 0))
            _bag.Error(Join(path, "directions"), "'directions' is a list of link kinds in the order they turn, each once, like [\"north\", \"east\", \"south\", \"west\"].");
        return names;
    }
}
