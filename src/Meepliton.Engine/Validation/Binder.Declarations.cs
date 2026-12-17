namespace Meepliton.Engine;

/// <summary>Checks of literals against what a property was declared to hold (format reference, 21.1).</summary>
internal sealed partial class Binder
{
    private HashSet<string>? _fixedNames;

    /// <summary>Names that mean something other than a declared value on some thing: fixed properties and built-ins.</summary>
    private HashSet<string> FixedNames => _fixedNames ??= BuildFixedNames();

    private HashSet<string> BuildFixedNames()
    {
        var names = new HashSet<string> { "id", "label", "kind", "index", "owner", "item", "name", "seat", "team", "state" };
        foreach (var set in _model.ComponentSets)
        {
            foreach (var (key, _) in set.Props) names.Add(key);
            foreach (var (key, _) in set.Product) names.Add(key);
            foreach (var item in set.ItemList) foreach (var (key, _) in item.Props) names.Add(key);
        }
        foreach (var board in _model.Boards)
        {
            foreach (var space in board.Spaces) foreach (var key in space.Props.Keys) names.Add(key);
            foreach (var link in board.Links) foreach (var key in link.Props.Keys) names.Add(key);
        }
        return names;
    }

    /// <summary>
    /// Every declaration of the value a target names: a global variable by its name, or <c>x.prop</c> by <c>prop</c>. Null when the
    /// target is not one, or when some declaration of the name takes anything (so nothing can be ruled out).
    /// </summary>
    private IReadOnlyList<PropertyDecl>? DeclarationsOf(Expr target, RuleContext ctx, out string name)
    {
        name = "";
        IReadOnlyList<PropertyDecl>? found;
        switch (target)
        {
            case RefExpr r when !ctx.TryGet(r.Name, out _):
                if (!_model.GlobalVarById.TryGetValue(r.Name, out var global) || global.Compute is not null) return null;
                name = r.Name;
                found = [global.Declaration];
                break;
            case GetExpr g when _model.DeclsByName.TryGetValue(g.Prop, out var all) && !FixedNames.Contains(g.Prop):
                name = g.Prop;
                found = all;
                break;
            default:
                return null;
        }
        return found.Any(d => !d.Declared || d.IsAny) ? null : found;
    }

    private static bool Fits(PropertyDecl d, object? literal, bool pinned)
    {
        if (literal is null) return d.Initial is null;
        if (d.Type is "player" or "piece" or "place") return false;
        if (pinned && d.Clamp && literal is long) return true;
        return d.Problem(literal) is null;
    }

    /// <summary>What the declarations allow, in plain words: the values of choices, else what the type needs.</summary>
    private static string Takes(IReadOnlyList<PropertyDecl> decls)
    {
        if (decls.All(d => d.Type == "choice"))
        {
            var values = decls.SelectMany(d => d.Values!).Distinct().Select(v => v is string s ? s : PropertyDecl.Show(v)).ToList();
            return "it takes " + (values.Count == 1 ? values[0] : string.Join(", ", values[..^1]) + " or " + values[^1]);
        }
        return "it must be " + string.Join(" or ", decls.Select(d => d.Expectation()).Distinct());
    }

    private void CheckDeclaredAssign(AssignStmt a, RuleContext ctx)
    {
        if (a.Value is not LiteralExpr literal || DeclarationsOf(a.Target, ctx, out var name) is not { } decls) return;
        if (decls.Any(d => Fits(d, literal.Value, pinned: true))) return;
        _bag.Error(ctx.Slot, a.Value, $"{PropertyDecl.Show(literal.Value)} can never be a value of '{name}': {Takes(decls)}.");
    }

    private void CheckDeclaredCompare(BinaryExpr b, RuleContext ctx)
    {
        var (target, literal) = b.Right is LiteralExpr r ? (b.Left, r) : b.Left is LiteralExpr l ? (b.Right, l) : (null, null);
        if (target is null || literal!.Value is null || DeclarationsOf(target, ctx, out var name) is not { } decls) return;
        if (decls.Any(d => Fits(d, literal.Value, pinned: false))) return;
        _bag.Warning(ctx.Slot, b, $"'{name}' can never equal {PropertyDecl.Show(literal.Value)}: {Takes(decls)}.");
    }
}
