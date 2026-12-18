using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Loading of the <c>table</c> block (section 18). The renderer recovers from a bad layout by placing things itself, so
/// unknown names, overlaps and off-grid areas are warnings; only a block of the wrong shape is an error.
/// </summary>
internal sealed partial class DefinitionLoader
{
    private TableDef? LoadTable(JsonElement root, IReadOnlyList<ZoneDef> zones, IReadOnlyList<BoardDef> boards, IReadOnlyList<VarDef> vars, IReadOnlyList<ActionDef> actions)
    {
        if (!root.TryGetProperty("table", out var t) || t.ValueKind == JsonValueKind.Null) return null;
        if (t.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("table", "'table' must be an object like { \"areas\": [ ... ] }.");
            return null;
        }
        WarnUnknown(t, "table", "areas", "phone", "playerPanel", "group", "widgets");

        var containers = zones.Cast<PlaceContainer>().Concat(boards).ToList();
        var shared = containers.Where(c => !c.PerPlayer).Select(c => c.Id).ToHashSet();
        var playerZones = containers.Where(c => c.PerPlayer).Select(c => c.Id).ToHashSet();
        var playerVars = vars.Where(v => v.PerPlayer && v.Show).Select(v => v.Id).ToHashSet();
        var groups = LoadTableGroups(t, shared, playerZones, playerVars);
        var known = shared.Concat(groups.Select(g => g.Id)).Concat(TableDef.BuiltIns).ToHashSet();

        var areas = LoadTableAreas(t, known, playerZones);
        var phone = LoadNameList(t, "phone", "table", known, "a zone, board, group or built-in area");
        var panel = LoadNameList(t, "playerPanel", "table", playerZones.Concat(playerVars).ToHashSet(), "a per-player zone or a shown per-player value");
        var widgets = LoadWidgets(t, zones, boards, vars, actions);
        if (widgets is not null && (areas.Count > 0 || groups.Count > 0 || phone is not null || panel is not null))
            _bag.Warning("table", "Ignored: the table uses widgets, so areas, group, phone and playerPanel are not used.");
        return new TableDef(areas, phone, panel, groups) { Widgets = widgets };
    }

    private List<TableArea> LoadTableAreas(JsonElement t, HashSet<string> known, HashSet<string> playerZones)
    {
        var areas = new List<TableArea>();
        if (!t.TryGetProperty("areas", out var list) || list.ValueKind == JsonValueKind.Null) return areas;
        if (list.ValueKind != JsonValueKind.Array)
        {
            _bag.Error("table.areas", "'areas' must be an array of { \"show\", \"col\", \"row\", \"w\", \"h\" }.");
            return areas;
        }
        var taken = new Dictionary<(int Row, int Col), string>();
        var placed = new HashSet<string>();
        var i = -1;
        foreach (var el in list.EnumerateArray())
        {
            var path = $"table.areas[{++i}]";
            if (el.ValueKind != JsonValueKind.Object)
            {
                _bag.Warning(path, "Each area must be an object like { \"show\": \"board\", \"col\": 1, \"row\": 1, \"w\": 8 }; this one is ignored.");
                continue;
            }
            WarnUnknown(el, path, "show", "col", "row", "w", "h");
            if (!el.TryGetProperty("show", out var s) || s.ValueKind != JsonValueKind.String || s.GetString() is not { Length: > 0 } show)
            {
                _bag.Warning(Join(path, "show"), "An area needs 'show': the name of a zone, board, group or built-in area. It is ignored.");
                continue;
            }
            if (!known.Contains(show))
            {
                _bag.Warning(Join(path, "show"), playerZones.Contains(show)
                    ? $"'{show}' is a per-player zone, which is drawn inside each player's panel (see playerPanel). The area is ignored."
                    : $"'{show}' is not a shared zone, board, group or one of status, me, players, log, actions. The area is ignored.");
                continue;
            }
            var col = TableInt(el, "col", path, null);
            var row = TableInt(el, "row", path, null);
            if (col is null || row is null)
            {
                _bag.Warning(path, $"'{show}' has no usable col and row, so it is placed automatically after the last row.");
                continue;
            }
            var w = TableInt(el, "w", path, TableDef.Columns) ?? TableDef.Columns;
            var h = TableInt(el, "h", path, 1) ?? 1;
            var area = new TableArea(show, col.Value, row.Value, w, h);
            if (!placed.Add(show))
                _bag.Warning(Join(path, "show"), $"'{show}' is already placed by an earlier area; this one is ignored.");
            else
            {
                CheckArea(area, path, taken);
                areas.Add(area); // kept as written: the renderer places what does not fit
            }
        }
        return areas;
    }

    /// <summary>Warns about an area that is off the grid or overlaps an earlier one.</summary>
    private void CheckArea(TableArea a, string path, Dictionary<(int Row, int Col), string> taken)
    {
        if (a.W < 1 || a.W > TableDef.Columns || a.H < 1 || a.H > TableDef.MaxHeight || a.Col < 1 || a.Row < 1 || a.Row > TableDef.MaxRow || a.Col + a.W - 1 > TableDef.Columns)
        {
            _bag.Warning(path, $"'{a.Show}' does not fit the grid (columns 1-{TableDef.Columns}, rows 1-{TableDef.MaxRow}, w 1-{TableDef.Columns}, h 1-{TableDef.MaxHeight}), so it is placed automatically after the last row.");
            return;
        }
        for (var r = a.Row; r < a.Row + a.H; r++)
            for (var c = a.Col; c < a.Col + a.W; c++)
                if (taken.TryGetValue((r, c), out var other))
                {
                    _bag.Warning(path, $"'{a.Show}' overlaps '{other}', so it is placed automatically after the last row.");
                    return;
                }
        for (var r = a.Row; r < a.Row + a.H; r++)
            for (var c = a.Col; c < a.Col + a.W; c++) taken[(r, c)] = a.Show;
    }

    private int? TableInt(JsonElement el, string prop, string path, int? fallback)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return fallback;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n)) return n;
        _bag.Warning(Join(path, prop), $"'{prop}' must be a whole number.");
        return fallback;
    }

    private List<string>? LoadNameList(JsonElement t, string prop, string ownerPath, HashSet<string> known, string what)
    {
        if (!t.TryGetProperty(prop, out var list) || list.ValueKind == JsonValueKind.Null) return null;
        var path = Join(ownerPath, prop);
        if (list.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(path, $"'{prop}' must be a list of names.");
            return null;
        }
        var names = new List<string>();
        var i = -1;
        foreach (var el in list.EnumerateArray())
        {
            i++;
            if (el.ValueKind != JsonValueKind.String || el.GetString() is not { Length: > 0 } name)
            {
                _bag.Warning($"{path}[{i}]", "Each entry must be a name.");
                continue;
            }
            if (!known.Contains(name)) _bag.Warning($"{path}[{i}]", $"'{name}' is not {what}; it is ignored.");
            else if (names.Contains(name)) _bag.Warning($"{path}[{i}]", $"'{name}' is listed twice; the second is ignored.");
            else names.Add(name);
        }
        return names;
    }

    private List<TableGroup> LoadTableGroups(JsonElement t, HashSet<string> shared, HashSet<string> playerZones, HashSet<string> playerVars)
    {
        var groups = new List<TableGroup>();
        if (!t.TryGetProperty("group", out var list) || list.ValueKind == JsonValueKind.Null) return groups;
        if (list.ValueKind != JsonValueKind.Array)
        {
            _bag.Error("table.group", "'group' must be an array of { \"id\", \"label\", \"show\", \"tabs\" }.");
            return groups;
        }
        var i = -1;
        foreach (var el in list.EnumerateArray())
        {
            var path = $"table.group[{++i}]";
            if (el.ValueKind != JsonValueKind.Object)
            {
                _bag.Warning(path, "Each group must be an object like { \"id\": \"markets\", \"label\": \"Markets\", \"show\": [\"a\", \"b\"], \"tabs\": true }; this one is ignored.");
                continue;
            }
            WarnUnknown(el, path, "id", "label", "show", "tabs");
            if (!el.TryGetProperty("id", out var idEl) || idEl.ValueKind != JsonValueKind.String || idEl.GetString() is not { Length: > 0 } id)
            {
                _bag.Warning(Join(path, "id"), "A group needs an 'id' for areas to name it. It is ignored.");
                continue;
            }
            if (shared.Contains(id) || playerZones.Contains(id) || playerVars.Contains(id) || TableDef.BuiltIns.Contains(id) || groups.Any(g => g.Id == id))
            {
                _bag.Warning(Join(path, "id"), $"'{id}' is already the name of a zone, board, value, built-in area or another group. This group is ignored.");
                continue;
            }
            var members = el.TryGetProperty("show", out _) ? LoadNameList(el, "show", path, shared, "a shared zone or board") : null;
            if (members is null || members.Count == 0)
            {
                _bag.Warning(Join(path, "show"), $"Group '{id}' shows nothing: list the shared zones and boards it holds.");
                members = [];
            }
            groups.Add(new TableGroup(id, OptString(el, "label", path, id), members, OptBool(el, "tabs", path, false)));
        }
        return groups;
    }
}
