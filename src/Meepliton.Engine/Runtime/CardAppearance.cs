namespace Meepliton.Engine;

/// <summary>Evaluates the <c>view.card</c> expressions for one viewer, caching per component.</summary>
internal sealed class CardAppearance
{
    private static readonly HashSet<string> Colors = ["red", "dark", "blue", "green", "gold", "plain"];
    private static readonly HashSet<string> Shapes = ["card", "disc", "tile"];

    private readonly GameModel _model;
    private readonly GameState _state;
    private readonly IRuleEvaluator _evaluator;
    private readonly Dictionary<string, (string Label, string Color, string Shape)> _cache = [];

    public CardAppearance(GameModel model, GameState state, Budget budget, string? viewer)
    {
        _model = model;
        _state = state;
        _evaluator = RuleEvaluators.Create(model, state, budget, viewer, allowRandom: false);
    }

    public (string Label, string Color, string Shape) Of(string componentId)
    {
        if (_cache.TryGetValue(componentId, out var known)) return known;
        var label = Evaluate(_model.View.CardLabel, componentId) ?? DefaultLabel(componentId);
        var color = Evaluate(_model.View.CardColor, componentId);
        var shape = Evaluate(_model.View.CardShape, componentId);
        var result = (label, color is not null && Colors.Contains(color) ? color : "plain",
            shape is not null && Shapes.Contains(shape) ? shape : "card");
        _cache[componentId] = result;
        return result;
    }

    private string? Evaluate(CompiledExpr? expr, string componentId)
    {
        if (expr is null) return null;
        try
        {
            var scope = new Scope(null);
            scope.Declare("card", componentId);
            return _evaluator.Evaluate(expr.Node, scope) is { } v ? Values.Str(v) : null;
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
