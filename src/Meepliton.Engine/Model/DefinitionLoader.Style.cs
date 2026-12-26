using System.Text.Json;
using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>Loading of the asset manifest (with sheets) and the style section: theme, art, icons, board and zone pictures.</summary>
internal sealed partial class DefinitionLoader
{
    private static readonly string[] ThemeKeys = ["background", "surface", "text", "accent", "cardFace", "cardText", "cardBack"];
    private static readonly string[] Fonts = ["sans", "serif", "mono", "display", "rounded", "slab", "hand", "poster", "classic"];
    /// <summary>Surfaces drawn by the table itself, for the table (<c>pattern</c>) and for piece backs (<c>backPattern</c>).</summary>
    private static readonly string[] Patterns = ["plain", "felt", "linen", "wood", "paper", "slate", "dots", "stripes", "diamonds", "weave"];
    private static readonly string[] ThemeWords = ["font", "pattern", "backPattern"];
    private static readonly string[] Fits = ["contain", "cover"];
    // A board's picture may also repeat: a ground under a board whose size is not known, a growing one.
    private static readonly string[] BoardFits = [.. Fits, "tile"];
    private static readonly string[] SpaceVisibility = ["always", "hover", "never"];
    private static readonly string[] SpaceShapes = ["filled", "outline", "round"];
    private static readonly string[] LabelPlaces = ["below", "above", "center"];

    /// <summary><c>area</c>: four numbers, x, y, width and height in percent of the picture; the spaces are laid inside it.</summary>
    private IReadOnlyList<double>? Area(JsonElement el, string path)
    {
        if (!el.TryGetProperty("area", out var a) || a.ValueKind == JsonValueKind.Null) return null;
        var apath = path + ".area";
        if (a.ValueKind != JsonValueKind.Array || a.GetArrayLength() != 4 || a.EnumerateArray().Any(n => n.ValueKind != JsonValueKind.Number))
        {
            _bag.Error(apath, "'area' must be four numbers: x, y, width and height, in percent of the picture.");
            return null;
        }
        var v = a.EnumerateArray().Select(n => n.GetDouble()).ToList();
        if (v[0] < -100 || v[1] < -100 || v[0] > 100 || v[1] > 100 || v[2] < 5 || v[3] < 5 || v[2] > 300 || v[3] > 300)
        {
            _bag.Error(apath, "'area' must start between -100 and 100 and be 5 to 300 wide and high.");
            return null;
        }
        return v;
    }

    [GeneratedRegex("^[a-z0-9_-]{1,40}\\z")]
    private static partial Regex AssetNamePattern();

    [GeneratedRegex("^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\\z")]
    private static partial Regex ColorPattern();

    /// <summary>The most pixels a sheet's gap or margin can be; far past anything an image of the allowed size can use.</summary>
    private const int MaxSheetPixels = 4096;

    private List<AssetDef> LoadAssets(JsonElement root)
    {
        var assets = new List<AssetDef>();
        var names = new HashSet<string>();
        foreach (var (el, path) in Items(root, "assets"))
        {
            WarnUnknown(el, path, "name", "id", "sheet", "width", "height");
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
            var sheet = LoadSheet(el, path);
            var width = Int(el, "width", path, 0) ?? 0;
            var height = Int(el, "height", path, 0) ?? 0;
            if (width < 0 || height < 0 || (width == 0) != (height == 0))
            {
                _bag.Error(Join(path, "width"), "'width' and 'height' are the image's size in pixels; give both or neither.");
                width = height = 0;
            }
            if (name is not null && id is not null) assets.Add(new AssetDef(name, id, sheet, width, height));
        }
        return assets;
    }

    /// <summary>The <c>sheet</c> of an asset: <c>cols</c>, <c>rows</c>, optional <c>gap</c>, <c>margin</c> and cell <c>names</c>.</summary>
    private SheetDef? LoadSheet(JsonElement asset, string path)
    {
        if (!asset.TryGetProperty("sheet", out var sh) || sh.ValueKind == JsonValueKind.Null) return null;
        var spath = Join(path, "sheet");
        if (sh.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(spath, "'sheet' must be an object like { \"cols\": 13, \"rows\": 4 }.");
            return null;
        }
        WarnUnknown(sh, spath, "cols", "rows", "gap", "margin", "names");
        var cols = Int(sh, "cols", spath, null);
        var rows = Int(sh, "rows", spath, null);
        var gap = Int(sh, "gap", spath, 0) ?? 0;
        var margin = Int(sh, "margin", spath, 0) ?? 0;
        var ok = true;
        foreach (var (value, prop) in new[] { (cols, "cols"), (rows, "rows") })
            if (value is { } n && n is < 1 or > SheetDef.MaxSide)
            {
                _bag.Error(Join(spath, prop), $"'{prop}' must be from 1 to {SheetDef.MaxSide}.");
                ok = false;
            }
        foreach (var (value, prop) in new[] { (gap, "gap"), (margin, "margin") })
            if (value is < 0 or > MaxSheetPixels)
            {
                _bag.Error(Join(spath, prop), $"'{prop}' must be from 0 to {MaxSheetPixels} (pixels in the source image).");
                ok = false;
            }
        if (cols is null || rows is null || !ok) return null;
        if (cols * rows > SheetDef.MaxCells)
        {
            _bag.Error(spath, $"A sheet can have at most {SheetDef.MaxCells} cells; {cols} x {rows} is {cols * rows}.");
            return null;
        }
        return new SheetDef(cols.Value, rows.Value, gap, margin, LoadCellNames(sh, spath, cols.Value * rows.Value));
    }

    private List<string>? LoadCellNames(JsonElement sheet, string path, int cells)
    {
        if (!sheet.TryGetProperty("names", out var arr) || arr.ValueKind == JsonValueKind.Null) return null;
        var npath = Join(path, "names");
        if (arr.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(npath, "'names' must be a list of cell names.");
            return null;
        }
        var names = new List<string>();
        var seen = new HashSet<string>();
        foreach (var x in arr.EnumerateArray())
        {
            var at = $"{npath}[{names.Count}]";
            var name = x.ValueKind == JsonValueKind.String ? x.GetString()! : "";
            if (!AssetNamePattern().IsMatch(name) || name.All(char.IsAsciiDigit))
                _bag.Error(at, "Cell names are 1-40 characters of a-z, 0-9, '-' and '_', and are not only digits (a number means the cell with that number).");
            else if (!seen.Add(name)) _bag.Error(at, $"Duplicate cell name '{name}'.");
            names.Add(name);
        }
        if (names.Count > cells) _bag.Error(npath, $"There are {names.Count} cell names but the sheet has only {cells} cells.");
        return names;
    }

    /// <summary>An image written as text (<c>name</c> or <c>sheet#cell</c>) that must exist in 'assets'. Null when absent or wrong.</summary>
    private string? ImageLiteral(JsonElement el, string prop, string path)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        if (v.ValueKind != JsonValueKind.String)
        {
            _bag.Error(Join(path, prop), $"'{prop}' must be an asset name (or sheet#cell).");
            return null;
        }
        var text = v.GetString()!;
        if (Images.Problem(_assetByName, text) is not { } problem) return text;
        _bag.Error(Join(path, prop), problem);
        return null;
    }

    private StyleDef LoadStyle(JsonElement root, List<BoardDef> boards, List<ZoneDef> zones)
    {
        var empty = new StyleDef([], null, null, []);
        if (!root.TryGetProperty("style", out var st) || st.ValueKind == JsonValueKind.Null) return empty;
        if (st.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("style", "'style' must be an object.");
            return empty;
        }
        WarnUnknown(st, "style", "theme", "backgroundImage", "cardBackImage", "boards", "zones", "icons", "cover");

        var theme = new List<(string, string)>();
        if (st.TryGetProperty("theme", out var th) && th.ValueKind != JsonValueKind.Null)
        {
            if (th.ValueKind != JsonValueKind.Object) _bag.Error("style.theme", "'theme' must be an object.");
            else
            {
                WarnUnknown(th, "style.theme", [.. ThemeKeys, .. ThemeWords]);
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
                foreach (var key in new[] { "pattern", "backPattern" })
                {
                    if (!th.TryGetProperty(key, out var pv) || pv.ValueKind == JsonValueKind.Null) continue;
                    var word = pv.ValueKind == JsonValueKind.String ? pv.GetString()! : "";
                    if (Patterns.Contains(word)) theme.Add((key, word));
                    else _bag.Error("style.theme." + key, $"'{key}' must be one of: {string.Join(", ", Patterns)}.");
                }
            }
        }
        Contrast.Check(theme, _bag);

        return new StyleDef(
            theme, ImageLiteral(st, "backgroundImage", "style"), ImageLiteral(st, "cardBackImage", "style"),
            LoadBoardStyles(st, boards), LoadIcons(st), LoadZoneStyles(st, zones), ImageLiteral(st, "cover", "style"));
    }

    private List<(string, BoardStyle)> LoadBoardStyles(JsonElement style, List<BoardDef> boards)
    {
        var result = new List<(string, BoardStyle)>();
        if (!style.TryGetProperty("boards", out var bs) || bs.ValueKind == JsonValueKind.Null) return result;
        if (bs.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("style.boards", "'boards' must be an object keyed by board id.");
            return result;
        }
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
            WarnUnknown(entry.Value, bpath, "image", "showGrid", "fit", "showSpaces", "showLinks", "showLabels", "shape", "labelAt", "area", "frame", "title");
            result.Add((entry.Name, new BoardStyle(
                ImageLiteral(entry.Value, "image", bpath), OptBool(entry.Value, "showGrid", bpath, true), Choice(entry.Value, "fit", bpath, BoardFits, "contain"),
                Choice(entry.Value, "showSpaces", bpath, SpaceVisibility, "always"), OptBool(entry.Value, "showLinks", bpath, true),
                OptBool(entry.Value, "showLabels", bpath, true), Choice(entry.Value, "shape", bpath, SpaceShapes, "filled"),
                Choice(entry.Value, "labelAt", bpath, LabelPlaces, "below"), Area(entry.Value, bpath),
                OptBool(entry.Value, "frame", bpath, true), OptBool(entry.Value, "title", bpath, true))));
        }
        return result;
    }

    /// <summary><c>style.zones</c>: a picture under the pieces of a zone.</summary>
    private List<(string, ZoneStyle)> LoadZoneStyles(JsonElement style, List<ZoneDef> zones)
    {
        var result = new List<(string, ZoneStyle)>();
        if (!style.TryGetProperty("zones", out var zs) || zs.ValueKind == JsonValueKind.Null) return result;
        if (zs.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("style.zones", "'zones' must be an object keyed by zone id.");
            return result;
        }
        foreach (var entry in zs.EnumerateObject())
        {
            var zpath = "style.zones." + entry.Name;
            if (!zones.Any(z => z.Id == entry.Name) && !_bag.HasErrors)
                _bag.Error(zpath, $"There is no zone '{entry.Name}'.");
            if (entry.Value.ValueKind != JsonValueKind.Object)
            {
                _bag.Error(zpath, "Each zone style must be an object like { \"image\": \"player-mat\" }.");
                continue;
            }
            WarnUnknown(entry.Value, zpath, "image", "fit", "frame", "title");
            result.Add((entry.Name, new ZoneStyle(ImageLiteral(entry.Value, "image", zpath), Choice(entry.Value, "fit", zpath, Fits, "contain"),
                OptBool(entry.Value, "frame", zpath, false), OptBool(entry.Value, "title", zpath, true))));
        }
        return result;
    }

    /// <summary><c>style.icons</c>: <c>{ "coin": "icons#coin" }</c>, so that <c>:coin:</c> in text is drawn as the picture.</summary>
    private List<(string, string)> LoadIcons(JsonElement style)
    {
        var result = new List<(string, string)>();
        if (!style.TryGetProperty("icons", out var icons) || icons.ValueKind == JsonValueKind.Null) return result;
        if (icons.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("style.icons", "'icons' must be an object like { \"coin\": \"icons#coin\" }.");
            return result;
        }
        foreach (var entry in icons.EnumerateObject())
        {
            var ipath = "style.icons." + entry.Name;
            if (!AssetNamePattern().IsMatch(entry.Name))
            {
                _bag.Error(ipath, "An icon word is 1-40 characters of a-z, 0-9, '-' and '_' (written :word: in text).");
                continue;
            }
            var text = entry.Value.ValueKind == JsonValueKind.String ? entry.Value.GetString()! : null;
            if (text is null) _bag.Error(ipath, "An icon is an asset name or sheet#cell.");
            else if (Images.Problem(_assetByName, text) is { } problem) _bag.Error(ipath, problem);
            else result.Add((entry.Name, text));
        }
        return result;
    }
}
