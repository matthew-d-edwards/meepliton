using System.Text;

namespace Meepliton.Engine;

/// <summary>
/// Prints AST nodes as rule text that parses back to an equal AST, using as few parentheses as
/// the precedence rules allow. Logical operators use the word forms (<c>and</c>, <c>or</c>, <c>not</c>).
/// </summary>
internal static class TextPrinter
{
    private const int PrecCond = 1, PrecUnary = 8, PrecPostfix = 9, PrecPrimary = 10;

    public static string Script(IReadOnlyList<Stmt> script)
    {
        var sb = new StringBuilder();
        WriteBlockBody(sb, script, 0);
        return sb.ToString().TrimEnd('\n');
    }

    public static string Expression(Expr e) => Print(e, 0);

    // ---- statements ----

    private static void WriteBlockBody(StringBuilder sb, IReadOnlyList<Stmt> stmts, int indent)
    {
        foreach (var s in stmts) WriteStmt(sb, s, indent);
    }

    private static void WriteStmt(StringBuilder sb, Stmt s, int indent)
    {
        var pad = new string(' ', indent * 2);
        switch (s)
        {
            case VarStmt v:
                sb.Append(pad).Append("var ").Append(v.Name).Append(" = ").Append(Print(v.Value, 0)).Append(";\n");
                break;
            case AssignStmt a:
                sb.Append(pad).Append(Print(a.Target, PrecPostfix)).Append(" = ").Append(Print(a.Value, 0)).Append(";\n");
                break;
            case DoStmt d:
                sb.Append(pad).Append(d.Fn).Append('(').Append(string.Join(", ", d.Args.Select(x => Print(x, 0)))).Append(");\n");
                break;
            case ForeachStmt f:
                sb.Append(pad).Append("foreach (").Append(f.Var).Append(" in ").Append(Print(f.In, 0)).Append(") {\n");
                WriteBlockBody(sb, f.Do, indent + 1);
                sb.Append(pad).Append("}\n");
                break;
            case IfStmt i:
                sb.Append(pad);
                WriteIf(sb, i, indent);
                sb.Append('\n');
                break;
        }
    }

    private static void WriteIf(StringBuilder sb, IfStmt i, int indent)
    {
        var pad = new string(' ', indent * 2);
        sb.Append("if (").Append(Print(i.Cond, 0)).Append(") {\n");
        WriteBlockBody(sb, i.Then, indent + 1);
        sb.Append(pad).Append('}');
        if (i.Else is null) return;
        sb.Append(" else ");
        if (i.Else is [IfStmt chained])
        {
            WriteIf(sb, chained, indent);
            return;
        }
        sb.Append("{\n");
        WriteBlockBody(sb, i.Else, indent + 1);
        sb.Append(pad).Append('}');
    }

    // ---- expressions ----

    private static int Precedence(Expr e) => e switch
    {
        CondExpr => PrecCond,
        BinaryExpr b => BinaryPrecedence(b.Operator),
        UnaryExpr => PrecUnary,
        LiteralExpr { Value: long n } when n < 0 => PrecUnary,
        GetExpr => PrecPostfix,
        LambdaExpr => 0,
        _ => PrecPrimary,
    };

    private static int BinaryPrecedence(string op) => op switch
    {
        "||" => 2,
        "&&" => 3,
        "==" or "!=" => 4,
        "<" or "<=" or ">" or ">=" => 5,
        "+" or "-" => 6,
        _ => 7,
    };

    private static string Print(Expr e, int minPrecedence)
    {
        var text = PrintCore(e);
        return Precedence(e) < minPrecedence ? "(" + text + ")" : text;
    }

    private static string PrintCore(Expr e)
    {
        switch (e)
        {
            case LiteralExpr l:
                return l.Value switch
                {
                    null => "null",
                    bool b => b ? "true" : "false",
                    long n => n.ToString(System.Globalization.CultureInfo.InvariantCulture),
                    string s => Quote(s),
                    _ => "null",
                };
            case RefExpr r: return r.Name;
            case GetExpr g: return Print(g.Target, PrecPostfix) + "." + g.Prop;
            case BinaryExpr b:
                var p = BinaryPrecedence(b.Operator);
                var symbol = b.Operator switch { "&&" => "and", "||" => "or", var o => o };
                return Print(b.Left, p) + " " + symbol + " " + Print(b.Right, p + 1);
            case UnaryExpr u:
                var forceParens = u.Operator == "-" &&
                    u.Operand is LiteralExpr { Value: long } or UnaryExpr { Operator: "-" };
                var operand = forceParens ? "(" + PrintCore(u.Operand) + ")" : Print(u.Operand, PrecUnary);
                return u.Operator == "!" ? "not " + operand : "-" + operand;
            case CondExpr c:
                return Print(c.If, 2) + " ? " + Print(c.Then, PrecCond) + " : " + Print(c.Else, PrecCond);
            case ListExpr l:
                return "[" + string.Join(", ", l.Items.Select(x => Print(x, 0))) + "]";
            case CallExpr c:
                return c.Fn + "(" + string.Join(", ", c.Args.Select(x => Print(x, 0))) + ")";
            case LambdaExpr l:
                return l.Param + " => " + Print(l.Body, 0);
            default:
                throw new InvalidOperationException("Unknown expression node.");
        }
    }

    private static string Quote(string s)
    {
        var sb = new StringBuilder("\"");
        foreach (var c in s)
        {
            switch (c)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default: sb.Append(c); break;
            }
        }
        return sb.Append('"').ToString();
    }
}
