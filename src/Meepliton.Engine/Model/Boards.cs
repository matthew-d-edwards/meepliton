namespace Meepliton.Engine;

/// <summary>A space on a board: a place with an id, drawing hints and properties.</summary>
/// <param name="X">Centre, as a percentage of the board box. Position, size and outline only affect drawing.</param>
/// <param name="Color">A palette colour or #hex the space is filled with, or null.</param>
/// <param name="Image">The name of an asset drawn on the space, or null.</param>
/// <param name="StateInitial">This space's own starting values (<c>initial</c>, format reference 33.1), for those that differ from the board's.</param>
internal sealed record SpaceDef(
    string Id, string Label, double X, double Y, double W, double H, string Outline,
    IReadOnlyDictionary<string, object?> Props, string? Color = null, string? Image = null,
    IReadOnlyDictionary<string, object?>? StateInitial = null);

/// <summary>The <c>view.space</c> expressions of a board; <c>space</c> is bound in each. They override the space's own look.</summary>
/// <param name="Name">What is written on the board for the space, when that is less than <paramref name="Label"/> says (format reference 41.2).</param>
internal sealed record SpaceLook(CompiledExpr? Color, CompiledExpr? Image, CompiledExpr? Label, CompiledExpr? Name = null)
{
    public IEnumerable<CompiledExpr> Expressions => new[] { Color, Image, Label, Name }.OfType<CompiledExpr>();
}

/// <summary>A link between two spaces. It is a place too when the board or the link says so.</summary>
/// <param name="StateInitial">This link's own starting values (<c>initial</c>, format reference 33.1), for those that differ from the board's.</param>
/// <param name="Draw">Whether this link is drawn as a line, when it says so itself; null follows the board's <c>drawLinks</c>.</param>
internal sealed record LinkDef(
    string Id, string From, string To, string Kind, string? Label, bool OneWay, bool Place,
    IReadOnlyDictionary<string, object?> Props, IReadOnlyDictionary<string, object?>? StateInitial = null, bool? Draw = null);

/// <summary>A generator request. Generators only write spaces and links; the engine never sees "a grid".</summary>
/// <param name="Corners">grid and hex: also make a space at every corner of the cells, linked to its cells (format reference, 27).</param>
/// <param name="Sides">grid and hex, with corners: also make a link along every side of the cells, between its two corners.</param>
/// <param name="Grows">grid and hex: a piece put on a cell makes the missing cells around it (format reference, 39.2).</param>
internal sealed record GeneratorDef(string Kind, int Rows, int Cols, bool Diagonals, int Count, bool Loop, int PerRow, bool Corners = false, bool Sides = false, bool Grows = false);

/// <summary>One way of leaving a space: the link used and the space it leads to.</summary>
internal readonly record struct Step(LinkDef Link, string To);

/// <summary>What a zone key on a board stands for: a space or a link that is a place.</summary>
internal sealed record Place(BoardDef Board, SpaceDef? Space, LinkDef? Link);

/// <summary>
/// A board: spaces and links, written by hand, generated, or both (generated first). The expanded lists and the
/// lookups the path functions need are built once, when the definition is loaded.
/// </summary>
internal sealed partial class BoardDef : PlaceContainer
{
    private readonly Dictionary<string, List<Step>> _out = [];
    private readonly Dictionary<string, List<LinkDef>> _incident = [];
    private readonly Dictionary<(long Row, long Col), SpaceDef> _cells = [];
    private readonly Dictionary<string, Dictionary<string, string>> _next = [];
    private readonly Dictionary<string, ZoneRef> _refs = [];
    private readonly HashSet<string> _circular = [];

    public BoardDef(
        string id, string label, double aspect, bool drawLinks, bool linkPlaces, GeneratorDef? generator,
        IReadOnlyList<SpaceDef> handSpaces, IReadOnlyList<LinkDef> handLinks,
        IReadOnlyList<SpaceDef> spaces, IReadOnlyList<LinkDef> links, bool live = false, SpaceLook? look = null, string display = "pieces",
        IReadOnlyList<VarDef>? vars = null,
        bool perPlayer = false, string visibility = "public", string? owner = null, string countVisibility = "public")
        : base(id, label, perPlayer, visibility, live, display, vars, countVisibility)
    {
        SpaceVars = [.. Vars.Where(v => v.On != VarDef.Link)];
        LinkVars = [.. Vars.Where(v => v.On == VarDef.Link)];
        Look = look;
        Owner = owner;
        Key = KeyOf(id, owner);
        Aspect = aspect;
        DrawLinks = drawLinks;
        LinkPlaces = linkPlaces;
        Generator = generator;
        HandSpaces = handSpaces;
        HandLinks = handLinks;
        Spaces = spaces;
        Links = links;
        SpaceById = spaces.ToDictionary(s => s.Id);
        LinkById = links.ToDictionary(l => l.Id);
        foreach (var s in spaces)
        {
            _refs[s.Id] = new ZoneRef(SpaceKey(Key, s.Id));
            _out[s.Id] = [];
            _incident[s.Id] = [];
            if (s.Props.TryGetValue("row", out var r) && r is long row && s.Props.TryGetValue("col", out var c) && c is long col)
                _cells.TryAdd((row, col), s);
        }
        foreach (var l in links)
        {
            _out[l.From].Add(new Step(l, l.To));
            if (!l.OneWay) _out[l.To].Add(new Step(l, l.From));
            _incident[l.From].Add(l);
            if (l.To != l.From) _incident[l.To].Add(l);
        }
        foreach (var (space, steps) in _out)
        {
            var byKind = new Dictionary<string, string>();
            foreach (var step in steps) byKind.TryAdd(step.Link.Kind, step.To);
            _next[space] = byKind;
        }
        foreach (var kind in _next.Values.SelectMany(k => k.Keys).Distinct())
            if (FollowsInCircle(kind)) _circular.Add(kind);
    }

    /// <summary>The player whose copy of a per-player board this is; null for a shared board and for the declaration itself.</summary>
    public string? Owner { get; }

    /// <summary>The key of this board: its id, or <c>id|player</c> for one player's copy. Its places' keys start with it.</summary>
    public string Key { get; }

    /// <summary>The values every space, and every link, of the board has (format reference, 33.1), in declared order.</summary>
    public IReadOnlyList<VarDef> SpaceVars { get; }
    public IReadOnlyList<VarDef> LinkVars { get; }
    public double Aspect { get; }
    public bool DrawLinks { get; }
    public bool LinkPlaces { get; }

    /// <summary>The expressions that decide how spaces look, or null.</summary>
    public SpaceLook? Look { get; }
    public GeneratorDef? Generator { get; }

    /// <summary>The spaces and links written out in the definition (what the normalized form keeps).</summary>
    public IReadOnlyList<SpaceDef> HandSpaces { get; }
    public IReadOnlyList<LinkDef> HandLinks { get; }

    /// <summary>The board's directions (kinds of link) in the order they turn (format reference, 35.2): its own, else its generator's.</summary>
    public string[] Directions { get; init; } = [];

    /// <summary>Ids of generated spaces the definition switched off (format reference, 26), in the order written.</summary>
    public IReadOnlyList<string> OffSpaces { get; init; } = [];

    /// <summary>Ids of generated links the definition switched off, in the order written.</summary>
    public IReadOnlyList<string> OffLinks { get; init; } = [];

    /// <summary>Every space and link: generated first, then hand-written.</summary>
    public IReadOnlyList<SpaceDef> Spaces { get; }
    public IReadOnlyList<LinkDef> Links { get; }
    public IReadOnlyDictionary<string, SpaceDef> SpaceById { get; }
    public IReadOnlyDictionary<string, LinkDef> LinkById { get; }

    public static string SpaceKey(string board, string space) => board + "@" + space;
    public static string LinkKey(string board, string link) => board + "@~" + link;

    /// <summary>True when a key of this kind of container names a link rather than a space.</summary>
    public static bool IsLinkKey(string key) => key.LastIndexOf('@') is var at && at >= 0 && at + 1 < key.Length && key[at + 1] == '~';

    /// <summary>The board with other spaces and links, or as another player's copy; everything it declares stays as it is.</summary>
    private BoardDef With(IReadOnlyList<SpaceDef> spaces, IReadOnlyList<LinkDef> links, string? owner, double? aspect = null) =>
        new(Id, Label, aspect ?? Aspect, DrawLinks, LinkPlaces, Generator, HandSpaces, HandLinks, spaces, links, Live, Look, Display, Vars,
            PerPlayer, Visibility, owner, CountVisibility) { OffSpaces = OffSpaces, OffLinks = OffLinks, Directions = Directions };

    /// <summary>One player's copy of a per-player board: the same spaces and links under that player's keys.</summary>
    public BoardDef OwnedBy(string owner) => With(Spaces, Links, owner);

    public string KeyOf(SpaceDef s) => _refs[s.Id].Key;

    /// <summary>The place value of a space (one shared instance per space, so asking for it never allocates).</summary>
    public ZoneRef RefOf(SpaceDef s) => _refs[s.Id];

    /// <summary>True when following links of this kind from some space can lead back to a space already passed.</summary>
    public bool IsCircular(string kind) => _circular.Contains(kind);

    private bool FollowsInCircle(string kind)
    {
        var state = new Dictionary<string, int>(); // 1 = on the way, 2 = known to end
        foreach (var start in _next.Keys)
        {
            var path = new List<string>();
            for (var at = start; at is not null;)
            {
                if (state.TryGetValue(at, out var known))
                {
                    if (known == 1) return true;
                    break;
                }
                state[at] = 1;
                path.Add(at);
                at = _next[at].GetValueOrDefault(kind);
            }
            foreach (var p in path) state[p] = 2;
        }
        return false;
    }

    /// <summary>The space reached by the first link of this kind leaving a space, or null.</summary>
    public SpaceDef? Next(string space, string kind) =>
        _next[space].TryGetValue(kind, out var to) ? SpaceById[to] : null;
    public string KeyOf(LinkDef l) => LinkKey(Key, l.Id);

    public bool IsPlace(LinkDef l) => LinkPlaces || l.Place;

    /// <summary>True when the link is drawn as a line: what the link says, else the board's <c>drawLinks</c>.</summary>
    public bool IsDrawn(LinkDef l) => l.Draw ?? DrawLinks;

    /// <summary>Ways out of a space, in link order (a two-way link also leaves from its far end).</summary>
    public IReadOnlyList<Step> Out(string space) => _out[space];

    /// <summary>Every link touching a space, whichever way it points.</summary>
    public IReadOnlyList<LinkDef> Incident(string space) => _incident[space];

    /// <summary>The space whose <c>row</c> and <c>col</c> properties have these values, if any.</summary>
    public SpaceDef? Cell(long row, long col) => _cells.GetValueOrDefault((row, col));

    /// <summary>How many rows/cols the spaces cover, smallest to largest (a grown board starts below zero); zero when no space has them.</summary>
    public long Extent(bool rows) =>
        _cells.Count == 0 ? 0 : _cells.Keys.Max(k => rows ? k.Row : k.Col) - _cells.Keys.Min(k => rows ? k.Row : k.Col) + 1;
}

/// <summary>Writes the spaces and links for the <c>generate</c> option of a board.</summary>
internal static class BoardGenerators
{
    private static readonly (string Kind, int DRow, int DCol)[] GridKinds =
        [("n", -1, 0), ("e", 0, 1), ("s", 1, 0), ("w", 0, -1), ("ne", -1, 1), ("se", 1, 1), ("sw", 1, -1), ("nw", -1, -1)];

    private static readonly string[] HexKinds = ["e", "w", "ne", "nw", "se", "sw"];

    /// <summary>The directions a generated board turns through, clockwise.</summary>
    public static string[] Ring(GeneratorDef? g) => g?.Kind switch
    {
        "grid" => g.Diagonals ? ["n", "ne", "e", "se", "s", "sw", "w", "nw"] : ["n", "e", "s", "w"],
        "hex" => ["ne", "e", "se", "sw", "w", "nw"],
        "track" => ["next", "prev"],
        _ => [],
    };

    /// <summary>The estimated number of spaces, so limits can be checked before anything is built.</summary>
    public static long SpaceCount(GeneratorDef g) => g.Kind == "track" ? g.Count : (long)g.Rows * g.Cols;

    public static (List<SpaceDef> Spaces, List<LinkDef> Links, double Aspect) Generate(GeneratorDef g) => g.Kind switch
    {
        "grid" => Grid(g),
        "hex" => Hex(g),
        _ => Track(g),
    };

    // ---- corners and sides (format reference, 27) ----

    public const string CornerKind = "corner";
    public const string SideKind = "side";
    public const string CornerProp = "corner";
    public const string PointOutline = "point";

    /// <summary>A corner's place on the lattice of its board: whole numbers worked out from the cells, never from rounded positions.</summary>
    private readonly record struct Corner(int A, int B) : IComparable<Corner>
    {
        public string Id => "v" + A + "," + B;
        public int CompareTo(Corner other) => A != other.A ? A.CompareTo(other.A) : B.CompareTo(other.B);
    }

    /// <summary>
    /// Adds a space for every corner of the cells, a hidden two-way <c>corner</c> link from each cell to each of its corners and,
    /// when asked, a <c>side</c> link (a place, drawn) between the two corners of every side. <paramref name="cornersOf"/> gives a
    /// cell's corners going round clockwise, so consecutive ones bound a side. Ids come from the lattice, so they are the same
    /// whichever cell a corner is reached from and do not change when cells are removed.
    /// </summary>
    private static void AddCornersAndSides(
        GeneratorDef g, List<SpaceDef> spaces, List<LinkDef> links, Func<int, int, Corner[]> cornersOf, Func<Corner, (double X, double Y)> position,
        double w, double h)
    {
        var none = new Dictionary<string, object?>();
        var corners = new SortedSet<Corner>();
        var sides = new SortedSet<(Corner From, Corner To)>();
        var cornerLinks = new List<LinkDef>();
        for (var r = 0; r < g.Rows; r++)
            for (var c = 0; c < g.Cols; c++)
            {
                var own = cornersOf(r, c);
                for (var i = 0; i < own.Length; i++)
                {
                    corners.Add(own[i]);
                    cornerLinks.Add(new LinkDef(CellId(r, c) + "-" + own[i].Id, CellId(r, c), own[i].Id, CornerKind, null, OneWay: false, Place: false, none, Draw: false));
                    var next = own[(i + 1) % own.Length];
                    sides.Add(own[i].CompareTo(next) < 0 ? (own[i], next) : (next, own[i]));
                }
            }
        foreach (var corner in corners)
        {
            var (x, y) = position(corner);
            spaces.Add(new SpaceDef(corner.Id, $"corner {corner.A + 1}, {corner.B + 1}", Round(x), Round(y), Round(w), Round(h), PointOutline,
                new Dictionary<string, object?> { [CornerProp] = true }));
        }
        links.AddRange(cornerLinks);
        if (!g.Sides) return;
        foreach (var (from, to) in sides)
            links.Add(new LinkDef(from.Id + "-" + to.Id, from.Id, to.Id, SideKind, null, OneWay: false, Place: true, none, Draw: true));
    }

    /// <summary>
    /// After cells were switched off (26): a generated corner no remaining cell has goes, with its links; a generated side that
    /// no remaining cell runs along goes too. What is left keeps its id, place and order.
    /// </summary>
    public static void Prune(List<SpaceDef> spaces, List<LinkDef> links)
    {
        var cellsAt = new Dictionary<string, HashSet<string>>();
        foreach (var l in links)
            if (l.Kind == CornerKind && IsGeneratedCorner(l.To))
            {
                if (!cellsAt.TryGetValue(l.To, out var cells)) cellsAt[l.To] = cells = [];
                cells.Add(l.From);
            }
        var orphans = spaces.Where(s => IsGeneratedCorner(s.Id) && s.Outline == PointOutline && !cellsAt.ContainsKey(s.Id)).Select(s => s.Id).ToHashSet();
        spaces.RemoveAll(s => orphans.Contains(s.Id));
        links.RemoveAll(l => orphans.Contains(l.From) || orphans.Contains(l.To)
            || (l.Kind == SideKind && IsGeneratedCorner(l.From) && IsGeneratedCorner(l.To) && !cellsAt[l.From].Overlaps(cellsAt[l.To])));
    }

    private static bool IsGeneratedCorner(string id) => id.Length > 1 && id[0] == 'v' && char.IsAsciiDigit(id[1]);

    private static double Round(double v) => Math.Round(v, 2);

    /// <summary>How big a corner is drawn, as a share of a cell's width.</summary>
    private const double PointSize = 0.3;

    private static IReadOnlyDictionary<string, object?> Props(params (string, long)[] items)
    {
        var d = new Dictionary<string, object?>();
        foreach (var (k, v) in items) d[k] = v;
        return d;
    }

    public static string CellId(long row, long col) => row + "," + col;

    /// <summary>The cells a generated cell is linked to, by the kind of the link that leads there, in the order the links are written.</summary>
    public static IEnumerable<(string Kind, long Row, long Col)> Around(GeneratorDef g, long r, long c)
    {
        if (g.Kind == "grid")
        {
            foreach (var (kind, dr, dc) in GridKinds.Take(g.Diagonals ? 8 : 4)) yield return (kind, r + dr, c + dc);
            yield break;
        }
        var shift = (r % 2 + 2) % 2; // columns of the rows above and below that touch this hex
        foreach (var kind in HexKinds)
            yield return kind switch
            {
                "e" => (kind, r, c + 1),
                "w" => (kind, r, c - 1),
                "ne" => (kind, r - 1, c + shift),
                "nw" => (kind, r - 1, c + shift - 1),
                "se" => (kind, r + 1, c + shift),
                _ => (kind, r + 1, c + shift - 1),
            };
    }

    public static LinkDef CellLink(long fromRow, long fromCol, long toRow, long toCol, string kind) => Link(CellId(fromRow, fromCol), CellId(toRow, toCol), kind);

    /// <summary>
    /// The cells of a board that grows, laid out afresh over the rows and columns it now covers, so the picture always fits
    /// and stays centred; a cell is named by where it now is, counted from the top left.
    /// </summary>
    public static (List<SpaceDef> Spaces, double Aspect) Relaid(GeneratorDef g, IReadOnlyList<SpaceDef> spaces)
    {
        static (long Row, long Col)? At(SpaceDef s) =>
            s.Props.TryGetValue("row", out var r) && r is long row && s.Props.TryGetValue("col", out var c) && c is long col ? (row, col) : null;
        var cells = spaces.Select(At).OfType<(long Row, long Col)>().ToList();
        long top = cells.Min(x => x.Row), left = cells.Min(x => x.Col);
        long rows = cells.Max(x => x.Row) - top + 1, cols = cells.Max(x => x.Col) - left + 1;
        const double hexHeight = 1.1547005383792515, rowStep = 0.75 * hexHeight;
        var hex = g.Kind == "hex";
        // A hex board keeps the half-cell shift of its odd rows whichever row is now the top one.
        double totalW = hex ? cols + 0.5 : cols, totalH = hex ? rowStep * (rows - 1) + hexHeight : rows;
        var laid = spaces.Select(s =>
        {
            if (At(s) is not var (row, col)) return s;
            long r = row - top, c = col - left;
            var (x, y, w, h) = hex
                ? ((c + 0.5 + ((row % 2 + 2) % 2 == 1 ? 0.5 : 0)) / totalW * 100, (hexHeight / 2 + r * rowStep) / totalH * 100, 100 / totalW, hexHeight / totalH * 100)
                : ((c + 0.5) / cols * 100, (r + 0.5) / rows * 100, 100.0 / cols, 100.0 / rows);
            return s with { Label = $"row {r + 1}, column {c + 1}", X = Round(x), Y = Round(y), W = Round(w), H = Round(h) };
        }).ToList();
        return (laid, Round(totalW / totalH));
    }

    public static SpaceDef Cell(long row, long col, double x, double y, double w, double h, string outline) =>
        new(CellId(row, col), $"row {row + 1}, column {col + 1}", Round(x), Round(y), Round(w), Round(h), outline,
            Props(("row", row), ("col", col)));

    private static LinkDef Link(string from, string to, string kind) =>
        new(from + "-" + to, from, to, kind, null, OneWay: true, Place: false, new Dictionary<string, object?>());

    private static (List<SpaceDef>, List<LinkDef>, double) Grid(GeneratorDef g)
    {
        var spaces = new List<SpaceDef>();
        var links = new List<LinkDef>();
        for (var r = 0; r < g.Rows; r++)
            for (var c = 0; c < g.Cols; c++)
                spaces.Add(Cell(r, c, (c + 0.5) / g.Cols * 100, (r + 0.5) / g.Rows * 100, 100.0 / g.Cols, 100.0 / g.Rows, "rect"));
        for (var r = 0; r < g.Rows; r++)
            for (var c = 0; c < g.Cols; c++)
                foreach (var (kind, dr, dc) in GridKinds.Take(g.Diagonals ? 8 : 4))
                {
                    int nr = r + dr, nc = c + dc;
                    if (nr >= 0 && nr < g.Rows && nc >= 0 && nc < g.Cols) links.Add(Link(CellId(r, c), CellId(nr, nc), kind));
                }
        if (g.Corners)
            // Lattice point (a, b) is the top-left corner of cell (a, b). Clockwise from the top left.
            AddCornersAndSides(g, spaces, links,
                (r, c) => [new(r, c), new(r, c + 1), new(r + 1, c + 1), new(r + 1, c)],
                corner => ((double)corner.B / g.Cols * 100, (double)corner.A / g.Rows * 100),
                PointSize * 100 / g.Cols, PointSize * 100 / g.Rows);
        return (spaces, links, Round((double)g.Cols / g.Rows));
    }

    private static (List<SpaceDef>, List<LinkDef>, double) Hex(GeneratorDef g)
    {
        // Pointy-top hexes in "odd-r" layout: odd rows are shifted half a hex to the right.
        const double hexHeight = 1.1547005383792515, rowStep = 0.75 * hexHeight;
        var totalW = g.Cols + 0.5;
        var totalH = rowStep * (g.Rows - 1) + hexHeight;
        var spaces = new List<SpaceDef>();
        var links = new List<LinkDef>();
        for (var r = 0; r < g.Rows; r++)
            for (var c = 0; c < g.Cols; c++)
            {
                var cx = c + 0.5 + (r % 2 == 1 ? 0.5 : 0);
                var cy = hexHeight / 2 + r * rowStep;
                spaces.Add(Cell(r, c, cx / totalW * 100, cy / totalH * 100, 100 / totalW, hexHeight / totalH * 100, "hex"));
            }
        for (var r = 0; r < g.Rows; r++)
            for (var c = 0; c < g.Cols; c++)
            {
                var shift = r % 2; // columns of the rows above and below that touch this hex
                foreach (var kind in HexKinds)
                {
                    var (nr, nc) = kind switch
                    {
                        "e" => (r, c + 1),
                        "w" => (r, c - 1),
                        "ne" => (r - 1, c + shift),
                        "nw" => (r - 1, c + shift - 1),
                        "se" => (r + 1, c + shift),
                        _ => (r + 1, c + shift - 1),
                    };
                    if (nr >= 0 && nr < g.Rows && nc >= 0 && nc < g.Cols) links.Add(Link(CellId(r, c), CellId(nr, nc), kind));
                }
            }
        if (g.Corners)
            // B counts half hex widths from the left edge; A counts the zigzag lines of corners from the top: line 2r holds the
            // top corners of row r, line 2r + 1 its upper side corners (which are also row r - 1's bottom corners), and so on.
            // Clockwise from the top.
            AddCornersAndSides(g, spaces, links,
                (r, c) =>
                {
                    var x = 2 * c + 1 + r % 2;
                    return [new(2 * r, x), new(2 * r + 1, x + 1), new(2 * r + 2, x + 1), new(2 * r + 3, x), new(2 * r + 2, x - 1), new(2 * r + 1, x - 1)];
                },
                corner => (corner.B / 2.0 / totalW * 100, (corner.A / 2 * 3 + corner.A % 2) * (hexHeight / 4) / totalH * 100),
                PointSize * 100 / totalW, PointSize * 100 / totalH);
        return (spaces, links, Round(totalW / totalH));
    }

    private static (List<SpaceDef>, List<LinkDef>, double) Track(GeneratorDef g)
    {
        // Drawn as a snake from the bottom left, `PerRow` spaces to a row; a loop without rows is drawn as a ring.
        var perRow = g.PerRow;
        var rows = perRow == 0 ? 0 : (g.Count + perRow - 1) / perRow;
        var spaces = new List<SpaceDef>();
        var links = new List<LinkDef>();
        const double wide = 1.6;
        // The side of one space, in hundredths of the ring picture's height, so that neighbours do not overlap.
        var side = Math.Min(22, 270.0 / g.Count);
        for (var i = 0; i < g.Count; i++)
        {
            double x, y, w, h;
            if (perRow == 0)
            {
                // Clockwise from the bottom.
                var angle = Math.PI / 2 + 2 * Math.PI * i / g.Count;
                (w, h) = (side / wide, side);
                (x, y) = (50 + (50 - w / 2 - 1) * Math.Cos(angle), 50 + (50 - h / 2 - 1) * Math.Sin(angle));
            }
            else
            {
                var row = i / perRow;
                var col = row % 2 == 0 ? i % perRow : perRow - 1 - i % perRow;
                (x, y, w, h) = ((col + 0.5) / perRow * 100, (rows - row - 0.5) / rows * 100, 100.0 / perRow, 100.0 / rows);
            }
            spaces.Add(new SpaceDef(i.ToString(), $"space {i + 1}", Round(x), Round(y), Round(w), Round(h), "rect", Props(("index", i))));
        }
        for (var i = 0; i < g.Count; i++)
        {
            var next = i + 1 < g.Count ? i + 1 : g.Loop ? 0 : -1;
            var prev = i > 0 ? i - 1 : g.Loop ? g.Count - 1 : -1;
            if (next >= 0) links.Add(Link(i.ToString(), next.ToString(), "next"));
            if (prev >= 0) links.Add(Link(i.ToString(), prev.ToString(), "prev"));
        }
        return (spaces, links, perRow == 0 ? wide : Round((double)perRow / rows));
    }
}
