namespace Meepliton.Engine;

/// <summary>A space on a board: a place with an id, drawing hints and properties.</summary>
/// <param name="X">Centre, as a percentage of the board box. Position, size and outline only affect drawing.</param>
/// <param name="Color">A palette colour or #hex the space is filled with, or null.</param>
/// <param name="Image">The name of an asset drawn on the space, or null.</param>
/// <param name="StateInitial">Starting values of this space's changeable values (format reference, 21.1), for those that differ from the board's.</param>
internal sealed record SpaceDef(
    string Id, string Label, double X, double Y, double W, double H, string Outline,
    IReadOnlyDictionary<string, object?> Props, string? Color = null, string? Image = null,
    IReadOnlyDictionary<string, object?>? StateInitial = null);

/// <summary>The <c>view.space</c> expressions of a board; <c>space</c> is bound in each. They override the space's own look.</summary>
internal sealed record SpaceLook(CompiledExpr? Color, CompiledExpr? Image, CompiledExpr? Label)
{
    public IEnumerable<CompiledExpr> Expressions => new[] { Color, Image, Label }.OfType<CompiledExpr>();
}

/// <summary>A link between two spaces. It is a place too when the board or the link says so.</summary>
/// <param name="StateInitial">Starting values of this link's changeable values (format reference, 25), for those that differ from the board's.</param>
/// <param name="Draw">Whether this link is drawn as a line, when it says so itself; null follows the board's <c>drawLinks</c>.</param>
internal sealed record LinkDef(
    string Id, string From, string To, string Kind, string? Label, bool OneWay, bool Place,
    IReadOnlyDictionary<string, object?> Props, IReadOnlyDictionary<string, object?>? StateInitial = null, bool? Draw = null);

/// <summary>A generator request. Generators only write spaces and links; the engine never sees "a grid".</summary>
internal sealed record GeneratorDef(string Kind, int Rows, int Cols, bool Diagonals, int Count, bool Loop, int PerRow);

/// <summary>One way of leaving a space: the link used and the space it leads to.</summary>
internal readonly record struct Step(LinkDef Link, string To);

/// <summary>What a zone key on a board stands for: a space or a link that is a place.</summary>
internal sealed record Place(BoardDef Board, SpaceDef? Space, LinkDef? Link);

/// <summary>
/// A board: spaces and links, written by hand, generated, or both (generated first). The expanded lists and the
/// lookups the path functions need are built once, when the definition is loaded.
/// </summary>
internal sealed partial class BoardDef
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
        IReadOnlyList<PropertyDecl>? stateDecls = null, IReadOnlyList<PropertyDecl>? linkStateDecls = null)
    {
        StateDecls = stateDecls ?? [];
        LinkStateDecls = linkStateDecls ?? [];
        Live = live;
        Display = display;
        Look = look;
        Id = id;
        Label = label;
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
            _refs[s.Id] = new ZoneRef(SpaceKey(id, s.Id));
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

    public string Id { get; }

    /// <summary>The changeable values every space of the board has (format reference, 21.1), in declared order.</summary>
    public IReadOnlyList<PropertyDecl> StateDecls { get; }

    /// <summary>The changeable values every link of the board has (format reference, 25), in declared order.</summary>
    public IReadOnlyList<PropertyDecl> LinkStateDecls { get; }
    public string Label { get; }
    public double Aspect { get; }
    public bool DrawLinks { get; }
    public bool LinkPlaces { get; }

    /// <summary>True when pieces on this board are in play: their rules and modifiers count (format reference, 15.2).</summary>
    public bool Live { get; }

    /// <summary>"pieces", "count" or "none" (section 18.1).</summary>
    public string Display { get; }

    /// <summary>The expressions that decide how spaces look, or null.</summary>
    public SpaceLook? Look { get; }
    public GeneratorDef? Generator { get; }

    /// <summary>The spaces and links written out in the definition (what the normalized form keeps).</summary>
    public IReadOnlyList<SpaceDef> HandSpaces { get; }
    public IReadOnlyList<LinkDef> HandLinks { get; }

    /// <summary>Every space and link: generated first, then hand-written.</summary>
    public IReadOnlyList<SpaceDef> Spaces { get; }
    public IReadOnlyList<LinkDef> Links { get; }
    public IReadOnlyDictionary<string, SpaceDef> SpaceById { get; }
    public IReadOnlyDictionary<string, LinkDef> LinkById { get; }

    public static string SpaceKey(string board, string space) => board + "@" + space;
    public static string LinkKey(string board, string link) => board + "@~" + link;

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
    public string KeyOf(LinkDef l) => LinkKey(Id, l.Id);

    public bool IsPlace(LinkDef l) => LinkPlaces || l.Place;

    /// <summary>True when the link is drawn as a line: what the link says, else the board's <c>drawLinks</c>.</summary>
    public bool IsDrawn(LinkDef l) => l.Draw ?? DrawLinks;

    /// <summary>Ways out of a space, in link order (a two-way link also leaves from its far end).</summary>
    public IReadOnlyList<Step> Out(string space) => _out[space];

    /// <summary>Every link touching a space, whichever way it points.</summary>
    public IReadOnlyList<LinkDef> Incident(string space) => _incident[space];

    /// <summary>The space whose <c>row</c> and <c>col</c> properties have these values, if any.</summary>
    public SpaceDef? Cell(long row, long col) => _cells.GetValueOrDefault((row, col));

    /// <summary>Largest row/col property value plus one, or zero when no space has them.</summary>
    public long Extent(bool rows) =>
        _cells.Count == 0 ? 0 : _cells.Keys.Max(k => rows ? k.Row : k.Col) + 1;
}

/// <summary>Writes the spaces and links for the <c>generate</c> option of a board.</summary>
internal static class BoardGenerators
{
    private static readonly (string Kind, int DRow, int DCol)[] GridKinds =
        [("n", -1, 0), ("e", 0, 1), ("s", 1, 0), ("w", 0, -1), ("ne", -1, 1), ("se", 1, 1), ("sw", 1, -1), ("nw", -1, -1)];

    private static readonly string[] HexKinds = ["e", "w", "ne", "nw", "se", "sw"];

    /// <summary>The estimated number of spaces, so limits can be checked before anything is built.</summary>
    public static long SpaceCount(GeneratorDef g) => g.Kind == "track" ? g.Count : (long)g.Rows * g.Cols;

    public static (List<SpaceDef> Spaces, List<LinkDef> Links, double Aspect) Generate(GeneratorDef g) => g.Kind switch
    {
        "grid" => Grid(g),
        "hex" => Hex(g),
        _ => Track(g),
    };

    private static double Round(double v) => Math.Round(v, 2);

    private static IReadOnlyDictionary<string, object?> Props(params (string, long)[] items)
    {
        var d = new Dictionary<string, object?>();
        foreach (var (k, v) in items) d[k] = v;
        return d;
    }

    private static string CellId(long row, long col) => row + "," + col;

    private static SpaceDef Cell(long row, long col, double x, double y, double w, double h, string outline) =>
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
        return (spaces, links, Round(totalW / totalH));
    }

    private static (List<SpaceDef>, List<LinkDef>, double) Track(GeneratorDef g)
    {
        // Drawn as a snake from the bottom left, `PerRow` spaces to a row.
        var perRow = g.PerRow;
        var rows = (g.Count + perRow - 1) / perRow;
        var spaces = new List<SpaceDef>();
        var links = new List<LinkDef>();
        for (var i = 0; i < g.Count; i++)
        {
            var row = i / perRow;
            var col = row % 2 == 0 ? i % perRow : perRow - 1 - i % perRow;
            spaces.Add(new SpaceDef(i.ToString(), $"space {i + 1}", Round((col + 0.5) / perRow * 100),
                Round((rows - row - 0.5) / rows * 100), Round(100.0 / perRow), Round(100.0 / rows), "rect",
                Props(("index", i))));
        }
        for (var i = 0; i < g.Count; i++)
        {
            var next = i + 1 < g.Count ? i + 1 : g.Loop ? 0 : -1;
            var prev = i > 0 ? i - 1 : g.Loop ? g.Count - 1 : -1;
            if (next >= 0) links.Add(Link(i.ToString(), next.ToString(), "next"));
            if (prev >= 0) links.Add(Link(i.ToString(), prev.ToString(), "prev"));
        }
        return (spaces, links, Round((double)perRow / rows));
    }
}
