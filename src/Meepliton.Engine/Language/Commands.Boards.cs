using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>Commands that change the shape of a board during play (format reference, 15.4).</summary>
internal static partial class Commands
{
    private static readonly string[] SpaceOutlines = ["rect", "round", "hex", "none", "point"];

    [GeneratedRegex("^[A-Za-z0-9_][A-Za-z0-9_,.\\-]*$")]
    private static partial Regex PlaceId();

    private static List<CommandSpec> BoardCommands()
    {
        const string boards = "Boards";
        return
        [
            new("addSpace", boards,
                "Add a space to a board while the game is being played. The optional map can set label, x, y, w and h (a position and size as percentages of the board), outline (rect, round, hex, none or point), color, image (an uploaded picture's name, or a cell of a sheet written like \"deck#17\"), and any other value to keep on the space, like put(map(), \"row\", 3). A space needs an id that is not in use on the board.",
                [E("board"), E("id"), new ParamSpec("props", Optional: true)],
                (it, a) => AddSpace(it, a)),
            new("addLink", boards,
                "Join two spaces of a board with a new link while the game is being played. The optional map can set kind (default \"link\"), label, id, oneWay, place (true to let pieces sit on the link), draw (true or false: whether this link is drawn as a line, whatever the board says) and any other value to keep on the link.",
                [E("board"), E("from"), E("to"), new ParamSpec("props", Optional: true)],
                (it, a) => AddLink(it, a)),
            new("removeSpace", boards,
                "Take an empty space off its board, together with every link that touches it. A space with pieces on it, or on one of its links, cannot be removed.",
                [E("space")],
                (it, a) => RemoveSpace(it, a[0])),
            new("removeLink", boards, "Take a link off its board. A link with pieces on it cannot be removed.", [E("link")],
                (it, a) => RemoveLink(it, a[0])),
        ];
    }

    private static BoardDef GrowingBoard(Interpreter it, object? v, string cmd) =>
        v is BoardRef b && it.Model.BoardById.TryGetValue(b.Id, out var declared)
            ? declared
            : throw new RuleException($"{cmd}() needs a board, not {Values.TypeName(v)}.");

    private static MapValue? PropsArg(object?[] a, int index, string cmd) =>
        a.Length <= index || a[index] is null
            ? null
            : a[index] as MapValue ?? throw new RuleException($"{cmd}() needs its last argument to be a map, like put(map(), \"label\", \"Bridge\").");

    /// <summary>Reads a map of properties into the named ones the command knows and the rest, which are kept on the place.</summary>
    private static (Dictionary<string, object?> Known, Dictionary<string, object?> Other) SplitProps(MapValue? map, string[] known, string cmd)
    {
        var knownValues = new Dictionary<string, object?>();
        var rest = new Dictionary<string, object?>();
        foreach (var (key, value) in map?.Entries ?? [])
        {
            if (key is not string name) throw new RuleException($"{cmd}(): property names must be text, not {Values.Str(key)}.");
            if (known.Contains(name)) knownValues[name] = value;
            else if (name is "id" or "label" or "kind") throw new RuleException($"{cmd}(): '{name}' is a built-in property and cannot be kept as a value.");
            else if (value is null or string or long or bool) rest[name] = value;
            else throw new RuleException($"{cmd}(): the value for '{name}' must be text, a number or true/false, not {Values.TypeName(value)}.");
        }
        return (knownValues, rest);
    }

    private static T Typed<T>(Dictionary<string, object?> values, string name, T fallback, string cmd)
    {
        if (!values.TryGetValue(name, out var v) || v is null) return fallback;
        return v is T typed ? typed : throw new RuleException($"{cmd}(): '{name}' must be {(typeof(T) == typeof(string) ? "text" : typeof(T) == typeof(bool) ? "true or false" : "a number")}, not {Values.TypeName(v)}.");
    }

    private static double Percent(Dictionary<string, object?> values, string name, double fallback, double min, double max, string cmd)
    {
        var n = Typed<long?>(values, name, null, cmd);
        if (n is null) return fallback;
        return n >= min && n <= max ? n.Value : throw new RuleException($"{cmd}(): '{name}' must be from {min} to {max}.");
    }

    private static void AddSpace(Interpreter it, object?[] a)
    {
        var declared = GrowingBoard(it, a[0], "addSpace");
        var board = it.State.Board(declared);
        var id = a[1] as string ?? throw new RuleException($"addSpace() needs the new space's id as text, not {Values.TypeName(a[1])}.");
        if (!PlaceId().IsMatch(id)) throw new RuleException($"addSpace(): '{id}' is not a valid space id; use letters, digits, '_', '-', ',' and '.'.");
        if (board.SpaceById.ContainsKey(id)) throw new RuleException($"addSpace(): '{declared.Id}' already has a space '{id}'.");
        if (board.Spaces.Count >= it.Limits.MaxSpacesPerBoard)
            throw new RuleException($"Rule limit exceeded: a board can have at most {it.Limits.MaxSpacesPerBoard} spaces.");

        if (it.Model.Boards.Sum(b => it.State.Board(b).Spaces.Count) >= it.Limits.MaxSpacesTotal)
            throw new RuleException($"Rule limit exceeded: all boards together can have at most {it.Limits.MaxSpacesTotal} spaces.");

        var (known, props) = SplitProps(PropsArg(a, 2, "addSpace"), ["label", "x", "y", "w", "h", "outline", "color", "image"], "addSpace");
        var label = Typed(known, "label", id, "addSpace");
        var outline = Typed(known, "outline", "rect", "addSpace");
        if (!SpaceOutlines.Contains(outline)) throw new RuleException($"addSpace(): 'outline' must be one of: {string.Join(", ", SpaceOutlines)}.");
        var color = Typed<string?>(known, "color", null, "addSpace");
        if (color is not null && !CardAppearance.IsColor(color)) throw new RuleException($"addSpace(): '{color}' is not a colour (a palette name or #rgb / #rrggbb).");
        var image = Typed<string?>(known, "image", null, "addSpace");
        if (image is not null && Images.Problem(it.Model.AssetByName, image) is { } problem) throw new RuleException($"addSpace(): {problem}");

        var space = new SpaceDef(
            id, label, Percent(known, "x", 50, 0, 100, "addSpace"), Percent(known, "y", 50, 0, 100, "addSpace"),
            Percent(known, "w", 6, 1, 100, "addSpace"), Percent(known, "h", 6, 1, 100, "addSpace"), outline, props, color, image);
        it.Charge(1);
        it.State.EditBoard(declared.Id).AddedSpaces.Add(space);
        it.State.Zones[BoardDef.SpaceKey(declared.Id, id)] = [];
    }

    private static string SpaceId(Interpreter it, BoardDef board, object? v, string cmd) => v switch
    {
        string id when board.SpaceById.ContainsKey(id) => id,
        ZoneRef z when it.State.PlaceOf(it.Model, z.Key) is { Space: { } s } p && p.Board.Id == board.Id => s.Id,
        _ => throw new RuleException($"{cmd}() needs a space of '{board.Id}', not {Values.Str(v)}."),
    };

    private static void AddLink(Interpreter it, object?[] a)
    {
        var declared = GrowingBoard(it, a[0], "addLink");
        var board = it.State.Board(declared);
        string from = SpaceId(it, board, a[1], "addLink"), to = SpaceId(it, board, a[2], "addLink");
        if (board.Links.Count >= it.Limits.MaxLinksPerBoard)
            throw new RuleException($"Rule limit exceeded: a board can have at most {it.Limits.MaxLinksPerBoard} links.");

        if (it.Model.Boards.Sum(b => it.State.Board(b).Links.Count) >= it.Limits.MaxLinksTotal)
            throw new RuleException($"Rule limit exceeded: all boards together can have at most {it.Limits.MaxLinksTotal} links.");

        var (known, props) = SplitProps(PropsArg(a, 3, "addLink"), ["kind", "label", "id", "oneWay", "place", "draw"], "addLink");
        if (props.Keys.FirstOrDefault(k => declared.LinkStateDecls.Any(d => d.Name == k)) is { } changeable)
            throw new RuleException($"addLink(): '{changeable}' is a changeable value of this board's links; set it on the link after adding it.");
        var kind = Typed(known, "kind", "link", "addLink");
        if (kind.Length == 0) throw new RuleException("addLink(): 'kind' cannot be empty.");
        var id = Typed(known, "id", "", "addLink");
        if (id.Length == 0)
        {
            id = from + "-" + to;
            for (var n = 2; board.LinkById.ContainsKey(id); n++) id = $"{from}-{to}#{n}";
        }
        else if (!PlaceId().IsMatch(id)) throw new RuleException($"addLink(): '{id}' is not a valid link id; use letters, digits, '_', '-', ',' and '.'.");
        else if (board.LinkById.ContainsKey(id)) throw new RuleException($"addLink(): '{declared.Id}' already has a link '{id}'.");

        var link = new LinkDef(id, from, to, kind, Typed<string?>(known, "label", null, "addLink"),
            Typed(known, "oneWay", false, "addLink"), Typed(known, "place", false, "addLink"), props, Draw: Typed<bool?>(known, "draw", null, "addLink"));
        it.Charge(1);
        it.State.EditBoard(declared.Id).AddedLinks.Add(link);
        if (board.IsPlace(link)) it.State.Zones[BoardDef.LinkKey(declared.Id, id)] = [];
    }

    private static void RemoveSpace(Interpreter it, object? v)
    {
        if (v is not ZoneRef z || it.State.PlaceOf(it.Model, z.Key) is not { Space: { } space } place)
            throw new RuleException($"removeSpace() needs a board space, not {Values.TypeName(v)}.");
        var board = place.Board;
        if (it.State.Zone(board.KeyOf(space)).Count > 0)
            throw new RuleException($"removeSpace(): '{space.Label}' still has pieces on it.");
        var links = board.Incident(space.Id);
        foreach (var link in links.Where(board.IsPlace))
            if (it.State.Zone(board.KeyOf(link)).Count > 0)
                throw new RuleException($"removeSpace(): a link of '{space.Label}' still has pieces on it.");

        it.Charge(1 + links.Count);
        var edits = it.State.EditBoard(board.Id);
        foreach (var link in links.ToList()) Forget(it, board, edits, link);
        if (edits.AddedSpaces.RemoveAll(s => s.Id == space.Id) == 0) edits.RemovedSpaces.Add(space.Id);
        it.State.Zones.Remove(board.KeyOf(space));
        it.State.PlaceState.Remove(board.KeyOf(space));
    }

    private static void RemoveLink(Interpreter it, object? v)
    {
        if (v is not LinkRef l || !it.Model.BoardById.TryGetValue(l.Board, out var declared))
            throw new RuleException($"removeLink() needs a link, not {Values.TypeName(v)}.");
        var board = it.State.Board(declared);
        if (!board.LinkById.TryGetValue(l.Id, out var link)) throw new RuleException("removeLink(): that link is no longer on the board.");
        if (board.IsPlace(link) && it.State.Zone(l.Key).Count > 0) throw new RuleException("removeLink(): that link still has pieces on it.");
        it.Charge(1);
        Forget(it, board, it.State.EditBoard(declared.Id), link);
    }

    private static void Forget(Interpreter it, BoardDef board, BoardEdits edits, LinkDef link)
    {
        if (edits.AddedLinks.RemoveAll(x => x.Id == link.Id) == 0) edits.RemovedLinks.Add(link.Id);
        it.State.Zones.Remove(board.KeyOf(link));
        it.State.PlaceState.Remove(board.KeyOf(link));
    }
}
