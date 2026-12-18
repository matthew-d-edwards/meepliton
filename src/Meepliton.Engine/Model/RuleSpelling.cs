namespace Meepliton.Engine;

/// <summary>
/// The half of the upgrade pass that reads rules (format reference, 34). <see cref="SchemaUpgrade"/> works on JSON and cannot
/// see inside rule text, so a built-in function or command that was folded into another is respelled here, on the tree every
/// rule becomes, for a definition written in a version that still had it. Nothing else in the engine knows an old name: a
/// current definition that uses one is told the new spelling (<see cref="Hint"/>).
/// </summary>
internal sealed class RuleSpelling
{
    /// <summary>One old spelling: the last version that had it, and the same thing written with what stays.</summary>
    internal sealed record Row(int Until, string Old, bool Command, string Now, Func<IReadOnlyList<Expr>, Node?> To);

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
        new(3, "row", false, "space.row", a => a.Count == 1 ? new GetExpr(a[0], "row") : null),
        new(3, "col", false, "space.col", a => a.Count == 1 ? new GetExpr(a[0], "col") : null),
        new(3, "spread", false, "reachable(start, null, s => test)", a => a.Count == 2 ? Call("reachable", a[0], new LiteralExpr(null), a[1]) : null),
        new(3, "moveToBottom", true, "move(piece, place, \"bottom\")", a => a.Count == 2 ? new DoStmt("move", [a[0], a[1], new LiteralExpr("bottom")]) : null),
    ];

    private static Row Renamed(string old, string now) => new(3, old, false, now + "(...)", a => new CallExpr(now, a));

    private static CallExpr Call(string fn, params Expr[] args) => new(fn, args);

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

    private static T Changed<T>(T now, Node was) where T : Node
    {
        (now.Id, now.Note, now.Offset) = (was.Id, was.Note, was.Offset);
        return now;
    }

    private Node? Respelled(string fn, bool command, IReadOnlyList<Expr> args, Node was, Action<string> error)
    {
        if (_own.Contains(fn) || ByOld[fn].FirstOrDefault(r => r.Command == command && r.Until >= _written) is not { } row) return null;
        if (row.To(args) is not { } now) return null; // the wrong number of arguments: left as written, and reported as such
        // what the row itself calls (worked out on empty arguments, so nothing the rule wrote is counted)
        if (Calls(row.To([.. args.Select(Expr (_) => new LiteralExpr(null))])!).FirstOrDefault(_own.Contains) is { } taken)
            error($"{fn}() is now written {row.Now}, but this game has its own '{taken}'. Give that another name.");
        return Changed(now, was);
    }

    private static IEnumerable<string> Calls(Node n) => n switch
    {
        DoStmt d => [d.Fn],
        CallExpr c => c.Args.SelectMany(Calls).Prepend(c.Fn),
        GetExpr g => Calls(g.Target),
        ListExpr l => l.Items.SelectMany(Calls),
        _ => [],
    };

    public IReadOnlyList<Stmt> Script(IReadOnlyList<Stmt> script, Action<string> error) => [.. script.Select(s => Statement(s, error))];

    private Stmt Statement(Stmt s, Action<string> error)
    {
        Expr E(Expr e) => Expression(e, error);
        return s switch
        {
            VarStmt v => Changed(new VarStmt(v.Name, E(v.Value)), s),
            AssignStmt a => Changed(new AssignStmt(E(a.Target), E(a.Value)), s),
            IfStmt i => Changed(new IfStmt(E(i.Cond), Script(i.Then, error), i.Else is null ? null : Script(i.Else, error)), s),
            ForeachStmt f => Changed(new ForeachStmt(f.Var, E(f.In), Script(f.Do, error)), s),
            DoStmt d when d.Args.Select(E).ToList() is var args =>
                Respelled(d.Fn, true, args, s, error) as Stmt ?? Changed(new DoStmt(d.Fn, args), s),
            _ => s,
        };
    }

    public Expr Expression(Expr e, Action<string> error)
    {
        Expr E(Expr x) => Expression(x, error);
        return e switch
        {
            GetExpr g => Changed(new GetExpr(E(g.Target), g.Prop), e),
            BinaryExpr b => Changed(new BinaryExpr(b.Operator, E(b.Left), E(b.Right)), e),
            UnaryExpr u => Changed(new UnaryExpr(u.Operator, E(u.Operand)), e),
            CondExpr c => Changed(new CondExpr(E(c.If), E(c.Then), E(c.Else)), e),
            ListExpr l => Changed(new ListExpr([.. l.Items.Select(E)]), e),
            LambdaExpr l => Changed(new LambdaExpr(l.Param, E(l.Body)), e),
            CallExpr c when c.Args.Select(E).ToList() is var args =>
                Respelled(c.Fn, false, args, e, error) as Expr ?? Changed(new CallExpr(c.Fn, args), e),
            _ => e,
        };
    }
}
