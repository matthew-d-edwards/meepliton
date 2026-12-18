namespace Meepliton.Engine;

/// <summary>
/// The half of the upgrade pass that reads rules (format reference, 34). <see cref="SchemaUpgrade"/> works on JSON and cannot
/// see inside rule text, so a built-in function or command that was folded into another is respelled here, on the tree every
/// rule becomes, for a definition written in a version that still had it. Nothing else in the engine knows an old name: a
/// current definition that uses one is told the new spelling (<see cref="Hint"/>).
/// </summary>
internal sealed partial class RuleSpelling
{
    /// <summary>One old spelling: the last version that had it, the same thing written with what stays, and the built-in that now calls.</summary>
    internal sealed record Row(int Until, string Old, bool Command, string Now, string? Calls, Func<IReadOnlyList<Expr>, Node?> To);

    private static readonly (long Row, long Col)[] Around = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)];

    public static readonly IReadOnlyList<Row> Rows =
    [
        Renamed("neighbors", "linked"),
        Renamed("top", "last"),
        Renamed("bottom", "first"),
        Renamed("countWhere", "count"),
        Renamed("sumOf", "sum"),
        Renamed("minOf", "min"),
        Renamed("maxOf", "max"),
        Renamed("cell", "space"),
        Renamed("pathCost", "distance"),
        Renamed("holderPlayer", "owner"),
        new(3, "row", false, "space.row", null, a => a.Count == 1 ? new GetExpr(a[0], "row") : null),
        new(3, "col", false, "space.col", null, a => a.Count == 1 ? new GetExpr(a[0], "col") : null),
        new(3, "spread", false, "reachable(start, null, s => test)", "reachable",
            a => a.Count == 2 ? new CallExpr("reachable", [a[0], new LiteralExpr(null), a[1]]) : null),
        new(3, "moveToBottom", true, "move(piece, place, \"bottom\")", null,
            a => a.Count == 2 ? new DoStmt("move", [a[0], a[1], new LiteralExpr("bottom")]) : null),

        new(4, "isEmpty", false, "count(x) == 0", "count", a => a.Count == 1 ? new BinaryExpr("==", Call("count", a[0]), new LiteralExpr(0L)) : null),
        new(4, "concat", false, "flatten([a, b])", "flatten", a => a.Count == 2 ? Call("flatten", new ListExpr([a[0], a[1]])) : null),
        new(4, "cells", false, "filter(spaces(board), s => s.row != null and s.col != null)", "filter", a => a.Count == 1 && Fresh(a) is var s
            ? Call("filter", Call("spaces", a[0]), new LambdaExpr(s, new BinaryExpr("&&", Has(s, "row"), Has(s, "col")))) : null),
        new(4, "corners", false, "filter(spaces(board), s => s.corner == true)", "filter", a => a.Count == 1 && Fresh(a) is var s
            ? Call("filter", Call("spaces", a[0]), new LambdaExpr(s, new BinaryExpr("==", new GetExpr(new RefExpr(s), "corner"), new LiteralExpr(true)))) : null),
        new(4, "step", false, "space(s.board, s.row + dRow, s.col + dCol)", "space", a => a.Count == 3 ? Away(a[0], a[1], a[2]) : null),
        new(4, "line", false, "ray(s, x => space(x.board, x.row + dRow, x.col + dCol))", "ray", a => a.Count == 3 && Fresh(a) is var x
            ? Call("ray", a[0], new LambdaExpr(x, Away(new RefExpr(x), a[1], a[2]))) : null),
        new(4, "around", false, "filter(map([[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]], o => space(s.board, s.row + at(o, 0), s.col + at(o, 1))), x => x != null)", "space",
            a => a.Count == 1 && Fresh(a) is var o
                ? Call("filter", Call("map", new ListExpr([.. Around.Select(d => (Expr)new ListExpr([new LiteralExpr(d.Row), new LiteralExpr(d.Col)]))]),
                    new LambdaExpr(o, Away(a[0], Call("at", new RefExpr(o), new LiteralExpr(0L)), Call("at", new RefExpr(o), new LiteralExpr(1L))))),
                    new LambdaExpr(o, new BinaryExpr("!=", new RefExpr(o), new LiteralExpr(null)))) : null),
        new(4, "moveTop", true, "move(take(reverse(from), n), to)", null,
            a => a.Count == 3 ? new DoStmt("move", [Call("take", Call("reverse", a[0]), a[2]), a[1]]) : null),
        new(4, "moveAll", true, "move(from, to)", null, a => a.Count == 2 ? new DoStmt("move", [a[0], a[1]]) : null),
        new(4, "hide", true, "reveal(piece, \"nobody\")", null, a => a.Count == 1 ? new DoStmt("reveal", [a[0], new LiteralExpr("nobody")]) : null),
        new(4, "unhide", true, "reveal(piece, \"place\")", null, a => a.Count == 1 ? new DoStmt("reveal", [a[0], new LiteralExpr("place")]) : null),
    ];

    private static CallExpr Call(string fn, params Expr[] args) => new(fn, args);
    private static Expr Has(string space, string prop) => new BinaryExpr("!=", new GetExpr(new RefExpr(space), prop), new LiteralExpr(null));

    /// <summary>The space that many rows and columns from another, by their <c>row</c> and <c>col</c>: what <c>step</c> worked out.</summary>
    private static Expr Away(Expr space, Expr rows, Expr cols) => Call("space", new GetExpr(space, "board"),
        new BinaryExpr("+", new GetExpr(space, "row"), rows), new BinaryExpr("+", new GetExpr(space, "col"), cols));

    /// <summary>A name for a lambda's parameter that nothing in the arguments it will sit beside already uses.</summary>
    private static string Fresh(IReadOnlyList<Expr> args)
    {
        var used = AstNames.Referenced(args);
        return new[] { "s", "x", "at" }.Concat(Enumerable.Range(2, 99).Select(n => "s" + n)).First(name => !used.Contains(name));
    }

    private static Row Renamed(string old, string now) => new(3, old, false, now + "(...)", now, a => new CallExpr(now, a));

    private static readonly ILookup<string, Row> ByOld = Rows.ToLookup(r => r.Old);

    /// <summary>What to tell a current definition that calls a name no longer there; null when the name was never a built-in.</summary>
    public static string? Hint(string name, bool command) =>
        ByOld[name].FirstOrDefault(r => r.Command == command) is { } row
            ? $"{name}() is how schemaVersion {row.Until} wrote this. Write {row.Now}, or set schemaVersion back to {row.Until}."
            : null;

    private readonly int _written;
    private readonly HashSet<string> _own;

    private RuleSpelling(int written, HashSet<string> own) => (_written, _own) = (written, own);

    /// <summary>
    /// The respelling for a definition written in <paramref name="written"/>, or null when that is the current version.
    /// <paramref name="own"/> are the functions and procedures the game wrote itself: a call to one of those is never a built-in.
    /// </summary>
    public static RuleSpelling? For(int written, IEnumerable<string> own) =>
        written >= SchemaUpgrade.Current ? null : new RuleSpelling(written, [.. own]);

    private Node? Respelled(Node was, string fn, bool command, IReadOnlyList<Expr> args, Action<string> error)
    {
        if (_own.Contains(fn) || ByOld[fn].FirstOrDefault(r => r.Command == command && r.Until >= _written) is not { } row) return null;
        if (row.To(args) is not { } now) return null; // the wrong number of arguments: left as written, and reported as such
        if (row.Calls is { } target && _own.Contains(target))
            error($"{fn}() is now written {row.Now}, but this game has its own '{target}'. Give that another name.");
        _log?.Add((was, now));
        return now;
    }

    public IReadOnlyList<Stmt> Script(IReadOnlyList<Stmt> script, Action<string> error) => [.. script.Select(s => Rule(s, error))];

    /// <summary>The same rule with every old call respelled: a new tree, each node keeping its id, note and place in the text.</summary>
    public T Rule<T>(T rule, Action<string> error) where T : Node
    {
        Expr E(Expr e) => Rule(e, error);
        Node now = rule switch
        {
            VarStmt v => new VarStmt(v.Name, E(v.Value)),
            AssignStmt a => new AssignStmt(E(a.Target), E(a.Value)),
            IfStmt i => new IfStmt(E(i.Cond), Script(i.Then, error), i.Else is null ? null : Script(i.Else, error)),
            ForeachStmt f => new ForeachStmt(f.Var, E(f.In), Script(f.Do, error)),
            DoStmt d when d.Args.Select(E).ToList() is var args => Respelled(rule, d.Fn, true, args, error) ?? new DoStmt(d.Fn, args),
            GetExpr g => new GetExpr(E(g.Target), g.Prop),
            BinaryExpr b => new BinaryExpr(b.Operator, E(b.Left), E(b.Right)),
            UnaryExpr u => new UnaryExpr(u.Operator, E(u.Operand)),
            CondExpr c => new CondExpr(E(c.If), E(c.Then), E(c.Else)),
            ListExpr l => new ListExpr([.. l.Items.Select(E)]),
            LambdaExpr l => new LambdaExpr(l.Param, E(l.Body)),
            CallExpr c when c.Args.Select(E).ToList() is var args => Respelled(rule, c.Fn, false, args, error) ?? new CallExpr(c.Fn, args),
            _ => rule,
        };
        (now.Id, now.Note, now.Offset) = (rule.Id, rule.Note, rule.Offset);
        return (T)now;
    }
}
