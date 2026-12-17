namespace Meepliton.Engine;

/// <summary>Finds the names an expression refers to (a superset: lambda parameters are not subtracted).</summary>
internal static class AstNames
{
    public static HashSet<string> Referenced(IEnumerable<Expr> roots)
    {
        var names = new HashSet<string>();
        var pending = new Stack<Expr>(roots);
        while (pending.Count > 0)
        {
            switch (pending.Pop())
            {
                case RefExpr r: names.Add(r.Name); break;
                case GetExpr g: pending.Push(g.Target); break;
                case BinaryExpr b: pending.Push(b.Left); pending.Push(b.Right); break;
                case UnaryExpr u: pending.Push(u.Operand); break;
                case CondExpr c: pending.Push(c.If); pending.Push(c.Then); pending.Push(c.Else); break;
                case ListExpr l: foreach (var i in l.Items) pending.Push(i); break;
                case CallExpr c: foreach (var a in c.Args) pending.Push(a); break;
                case LambdaExpr l: pending.Push(l.Body); break;
            }
        }
        return names;
    }
}
