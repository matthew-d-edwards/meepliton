using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>How one piece is drawn for one viewer (format reference, 12.3).</summary>
/// <param name="Image">The picture (an asset id, with the sheet cell when it is one picture of many), or null for no image.</param>
/// <param name="Face">"plain", "framed" or "art" (section 19.2).</param>
/// <param name="Size">"s", "m", "l" or "xl".</param>
/// <param name="Back">The picture shown when the viewer cannot see this piece's face, or null for the game's default back.</param>
/// <param name="Aspect">Width divided by height, times 100.</param>
/// <param name="Rotation">Quarter turns clockwise, 0-3.</param>
/// <param name="Parts">What the face is made of (14.4), or null for a face that is one picture or label.</param>
internal sealed record Look(
    string Label, string Color, ImageRef? Image, string Outline, int Aspect, int Rotation, IReadOnlyList<Part>? Parts, string? Detail = null,
    string Face = "plain", string Size = "m", ImageRef? Back = null, string? Mark = null, string? BackLabel = null,
    string? Shape = null, IReadOnlyList<Shown>? Shows = null);

/// <summary>One thing a face shows, as it is drawn for a viewer (format reference, 40.1): only what its kind uses is set.</summary>
internal sealed record Shown(string At, string As, string? Text = null, int Count = 0, string? Color = null, ImageRef? Image = null);

/// <summary>One part of a piece face: the value a player picks, and how it is shown.</summary>
internal sealed record Part(object? Value, string Label, ImageRef? Image);

/// <summary>Evaluates the <c>view.card</c> and <c>view.link</c> expressions for one viewer, caching per component.</summary>
internal sealed partial class CardAppearance
{
    private static readonly HashSet<string> Palette = ["red", "dark", "blue", "green", "gold", "plain", "gray"];

    private static readonly Dictionary<string, (string Outline, int Aspect)> Shapes = new()
    {
        ["card"] = ("rect", 70),
        ["disc"] = ("round", 100),
        ["tile"] = ("rect", 200),
        ["square"] = ("rect", 100),
        ["wide"] = ("rect", 140),
        ["token"] = ("round", 100),
        ["block"] = ("rect", 100),
        ["pawn"] = ("rect", 75),
        ["die"] = ("rect", 100),
    };

    private static readonly string[] Faces = ["plain", "framed", "art"];
    private static readonly string[] Sizes = ["s", "m", "l", "xl"];

    [GeneratedRegex("^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\\z")]
    private static partial Regex HexColor();

    /// <summary>Most parts shown on one face.</summary>
    public const int MaxParts = 100;

    private readonly GameModel _model;
    private readonly GameState _state;
    private readonly IRuleEvaluator _evaluator;
    private readonly IRuleEvaluator _back;
    private readonly Dictionary<string, Look> _cache = [];

    /// <summary>The evaluator of a look: what its viewer is not shown reads as nothing.</summary>
    public IRuleEvaluator Evaluator => _evaluator;

    public CardAppearance(GameModel model, GameState state, Budget budget, string? viewer, HiddenIds? sight = null)
    {
        _model = model;
        _state = state;
        // A look is worked out for its viewer: what they are not shown reads as nothing in it (format reference, 33.2). With no
        // viewer (the trace) it is the look for somebody who is shown only what everybody is.
        _evaluator = new Interpreter(model, state, budget, viewer, allowRandom: false)
            { Viewer = sight ?? new HiddenIds(model, state, viewer ?? "") };
        // A back is what a piece shows to those who do not see it, so it alone is worked out from the piece as it is.
        _back = new Interpreter(model, state, budget, viewer, allowRandom: false);
    }

    public Look Of(string componentId)
    {
        if (_cache.TryGetValue(componentId, out var known)) return known;
        var view = _model.View;
        var shapeWord = Evaluate(view.CardShape, "card", componentId) is string s && Shapes.ContainsKey(s) ? s : null;
        var shape = Shapes[shapeWord ?? "card"];
        var outlineValue = Evaluate(view.CardOutline, "card", componentId);
        var outline = outlineValue is "round" or "rect" ? (string)outlineValue : shape.Outline;
        var aspect = Evaluate(view.CardAspect, "card", componentId) is long a && a is >= 10 and <= 1000 ? (int)a : shape.Aspect;
        var rotation = Evaluate(view.CardRotation, "card", componentId) is long r ? (int)Interpreter.EuclideanModulo(r, 4) : 0;
        var image = Image(Evaluate(view.CardImage, "card", componentId));
        var look = new Look(
            Evaluate(view.CardLabel, "card", componentId) is { } label ? Values.Str(label) : DefaultLabel(componentId),
            ColorOf(Evaluate(view.CardColor, "card", componentId)) ?? "plain",
            image, outline, aspect, rotation, PartsOf(componentId),
            Evaluate(view.CardDetail, "card", componentId) is { } detail && Values.Str(detail) is { Length: > 0 } text ? text : null,
            Evaluate(view.CardFace, "card", componentId) is string face && Faces.Contains(face) ? face : "plain",
            Evaluate(view.CardSize, "card", componentId) is string size && Sizes.Contains(size) ? size : "m",
            Image(Evaluate(view.CardBack, "card", componentId, _back)),
            Evaluate(view.CardMark, "card", componentId) is { } mark && Values.Str(mark) is { Length: > 0 } marked ? marked : null,
            Evaluate(view.CardBackLabel, "card", componentId, _back) is { } written && Values.Str(written) is { Length: > 0 } onBack ? onBack : null,
            shapeWord, ShowsOf(componentId));
        return _cache[componentId] = look;
    }

    /// <summary>Most symbols one entry repeats.</summary>
    public const int MaxSymbols = 20;

    /// <summary>What a face shows: an entry whose value is nothing, or not of its kind, is left out.</summary>
    private List<Shown>? ShowsOf(string componentId)
    {
        if (_model.View.Shows.Count == 0) return null;
        var shows = new List<Shown>();
        foreach (var def in _model.View.Shows)
        {
            var value = Evaluate(def.Value, "card", componentId);
            if (value is null) continue;
            switch (def.As)
            {
                case "symbols":
                    if (value is long n && n > 0)
                        shows.Add(new Shown(def.At, def.As, Count: (int)Math.Min(n, MaxSymbols), Text: n.ToString(System.Globalization.CultureInfo.InvariantCulture),
                            Image: Image(Evaluate(def.Image, "card", componentId))));
                    break;
                case "color":
                    if (ColorOf(value) is { } color) shows.Add(new Shown(def.At, def.As, Color: color));
                    break;
                case "image":
                    // The picture's name goes with it, so it can be said to who cannot see it.
                    if (Image(value) is { } image) shows.Add(new Shown(def.At, def.As, Image: image,
                        Text: Values.Str(value).Split('#')[0].Replace('-', ' ').Replace('_', ' ')));
                    break;
                default:
                    if (Values.Str(value) is { Length: > 0 } text) shows.Add(new Shown(def.At, def.As, Text: text));
                    break;
            }
        }
        return shows;
    }

    /// <summary>The parts of a face: the <c>parts</c> list, each with its <c>partLabel</c> and <c>partImage</c> (at most <see cref="MaxParts"/>).</summary>
    private List<Part>? PartsOf(string componentId)
    {
        if (Evaluate(_model.View.CardParts, "card", componentId) is not List<object?> values || values.Count == 0) return null;
        return values.Take(MaxParts).Select(v => new Part(
            v,
            EvaluatePart(_model.View.CardPartLabel, componentId, v) is { } label ? Values.Str(label) : Values.Str(v),
            Image(EvaluatePart(_model.View.CardPartImage, componentId, v)))).ToList();
    }

    /// <summary>Runs a part lambda such as <c>s =&gt; s</c> with <c>card</c> bound as well.</summary>
    private object? EvaluatePart(CompiledExpr? lambda, string componentId, object? part)
    {
        if (lambda?.Node is not LambdaExpr l) return null;
        try
        {
            var scope = new Scope(null);
            scope.Declare("card", componentId);
            scope.Declare(l.Param, part);
            return _evaluator.Evaluate(l.Body, scope);
        }
        catch (RuleException)
        {
            return null;
        }
    }

    /// <summary>The drawn colour and label of a link, from <c>view.link</c> (the link's own label when none is given).</summary>
    public (string? Label, string? Color) OfLink(BoardDef board, LinkDef link)
    {
        var value = new LinkRef(board.Key, link.Id);
        var label = Evaluate(_model.View.LinkLabel, "link", value);
        return (label is null ? link.Label : Values.Str(label), ColorOf(Evaluate(_model.View.LinkColor, "link", value)));
    }

    private static string? ColorOf(object? v) => v is string s && IsColor(s) ? s : null;

    /// <summary>True for a palette colour name or a #rgb / #rrggbb colour.</summary>
    public static bool IsColor(string s) => Palette.Contains(s) || HexColor().IsMatch(s);

    /// <summary>
    /// How a space is drawn: its own colour, image and label, replaced by the board's <c>view.space</c> expressions where
    /// those give a usable answer.
    /// </summary>
    public (string Label, string? Color, ImageRef? Image) OfSpace(BoardDef board, SpaceDef space)
    {
        var look = board.Look;
        if (look is null) return (space.Label, space.Color, Image(space.Image));
        var value = new ZoneRef(board.KeyOf(space));
        var label = Evaluate(look.Label, "space", value) is { } l ? Values.Str(l) : space.Label;
        var color = ColorOf(Evaluate(look.Color, "space", value)) ?? space.Color;
        var image = Image(Evaluate(look.Image, "space", value)) ?? Image(space.Image);
        return (label, color, image);
    }

    /// <summary>What is written on the board for a space, when the board's <c>view.space.name</c> gives something other than its label.</summary>
    public string? NameOfSpace(BoardDef board, SpaceDef space, string label) =>
        board.Look?.Name is { } name && Evaluate(name, "space", new ZoneRef(board.KeyOf(space))) is { } n && Values.Str(n) is var text && text != label ? text : null;

    /// <summary>The picture a value names (<c>name</c> or <c>sheet#cell</c>), or null when it names none that exists.</summary>
    public ImageRef? Image(object? value) => value is string text ? Images.Resolve(_model.AssetByName, text) : null;

    private object? Evaluate(CompiledExpr? expr, string name, object value, IRuleEvaluator? with = null)
    {
        if (expr is null) return null;
        try
        {
            var scope = new Scope(null);
            scope.Declare(name, value);
            return (with ?? _evaluator).Evaluate(expr.Node, scope);
        }
        catch (RuleException)
        {
            return null;
        }
    }

    private string DefaultLabel(string componentId)
    {
        var props = _state.Components[componentId].Props.Where(p => p.Key != "owner").Select(p => Values.Str(p.Value)).ToList();
        return props.Count == 0 ? componentId : string.Join(" ", props);
    }
}
