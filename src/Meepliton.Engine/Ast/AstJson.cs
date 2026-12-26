using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Reads the canonical JSON AST (and text in place of AST) into nodes.
/// </summary>
internal sealed class AstReader(DiagnosticBag bag)
{
    public const int MaxDepth = 120;
    private bool _text;

    internal static readonly HashSet<string> BinaryOperators =
        ["+", "-", "*", "/", "%", "==", "!=", "<", "<=", ">", ">=", "&&", "||"];

    /// <summary>Reads an expression slot: a JSON string is source text, anything else is AST. Only the part looks are lambdas.</summary>
    public Expr? ReadExprSlot(JsonElement el, string path, out Slot slot, bool allowLambda = false)
    {
        slot = new Slot(path, el.ValueKind == JsonValueKind.String ? el.GetString() : null);
        var before = bag.Items.Count;
        _text = false;
        var expr = ReadExpr(el, path, 0, allowLambda);
        if (HasNewErrors(before)) return null;
        if (_text) Keep(path, w => AstWriter.WriteExpr(w, expr));
        return expr;
    }

    /// <summary>Reads a script slot: a JSON string is source text, an array is a statement list.</summary>
    public IReadOnlyList<Stmt>? ReadScriptSlot(JsonElement el, string path, out Slot slot)
    {
        slot = new Slot(path, el.ValueKind == JsonValueKind.String ? el.GetString() : null);
        var before = bag.Items.Count;
        _text = el.ValueKind == JsonValueKind.String;
        var script = ReadScript(el, path, 0);
        if (bag.Commands is { } seen) foreach (var d in AstDepth.All(script).OfType<DoStmt>()) seen.Add(d.Fn);
        if (HasNewErrors(before)) return null;
        if (_text) Keep(path, w => AstWriter.WriteScript(w, script));
        return script;
    }

    public void Keep(string path, Action<Utf8JsonWriter> write)
    {
        if (bag.Trees is null) return;
        var buffer = new System.Buffers.ArrayBufferWriter<byte>();
        using (var w = new Utf8JsonWriter(buffer)) write(w);
        bag.Trees[path] = System.Text.Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    private bool HasNewErrors(int before)
    {
        for (var i = before; i < bag.Items.Count; i++)
            if (bag.Items[i].Severity == Diagnostic.Error) return true;
        return false;
    }

    private IReadOnlyList<Stmt> ReadScript(JsonElement el, string path, int depth)
    {
        if (el.ValueKind == JsonValueKind.String)
        {
            var result = TextParser.ParseScript(el.GetString()!);
            if (result.Error is { } e) bag.Error(path, e.Message, e.Line, e.Column);
            return result.Value ?? [];
        }
        if (el.ValueKind != JsonValueKind.Array)
        {
            bag.Error(path, "A script must be text or an array of statements.");
            return [];
        }
        var list = new List<Stmt>();
        foreach (var item in el.EnumerateArray())
            list.Add(ReadStmt(item, path, depth + 1));
        return list;
    }

    private Stmt ReadStmt(JsonElement el, string path, int depth)
    {
        if (depth > MaxDepth || !System.Runtime.CompilerServices.RuntimeHelpers.TryEnsureSufficientExecutionStack())
        { bag.Error(path, "Rules are nested too deeply."); return new DoStmt("log", []); }
        if (el.ValueKind != JsonValueKind.Object || !el.TryGetProperty("op", out var opEl) || opEl.ValueKind != JsonValueKind.String)
        {
            bag.Error(path, "A statement must be an object with an \"op\".");
            return new DoStmt("log", []);
        }
        var (id, note) = Meta(el);
        switch (opEl.GetString())
        {
            case "var":
                return new VarStmt(Name(el, "name", path), Req(el, "value", path, depth)) { Id = id, Note = note };
            case "assign":
                var target = Req(el, "target", path, depth);
                if (target is not (RefExpr or GetExpr))
                    bag.Error(path, "An assignment target must be a name or a property.");
                return new AssignStmt(target, Req(el, "value", path, depth)) { Id = id, Note = note };
            case "if":
                var then = Block(el, "then", path, depth, required: true)!;
                return new IfStmt(Req(el, "cond", path, depth), then, Block(el, "else", path, depth, required: false)) { Id = id, Note = note };
            case "foreach":
                return new ForeachStmt(Name(el, "var", path), Req(el, "in", path, depth), Block(el, "do", path, depth, required: true)!) { Id = id, Note = note };
            case "do":
                var args = new List<Expr>();
                if (el.TryGetProperty("args", out var a) && a.ValueKind == JsonValueKind.Array)
                    foreach (var x in a.EnumerateArray()) args.Add(ReadExpr(x, path, depth + 1, allowLambda: false));
                else if (el.TryGetProperty("args", out _)) bag.Error(path, "\"args\" must be an array.");
                return new DoStmt(Name(el, "fn", path), args) { Id = id, Note = note };
            default:
                bag.Error(path, $"Unknown statement op '{opEl.GetString()}'.");
                return new DoStmt("log", []);
        }
    }

    private IReadOnlyList<Stmt>? Block(JsonElement el, string prop, string path, int depth, bool required)
    {
        if (!el.TryGetProperty(prop, out var b))
        {
            if (required) bag.Error(path, $"A statement is missing \"{prop}\".");
            return required ? [] : null;
        }
        if (b.ValueKind == JsonValueKind.Null && !required) return null;
        if (b.ValueKind != JsonValueKind.Array)
        {
            bag.Error(path, $"\"{prop}\" must be an array of statements.");
            return [];
        }
        var list = new List<Stmt>();
        foreach (var item in b.EnumerateArray()) list.Add(ReadStmt(item, path, depth + 1));
        return list;
    }

    private Expr Req(JsonElement el, string prop, string path, int depth)
    {
        if (el.TryGetProperty(prop, out var v)) return ReadExpr(v, path, depth + 1, allowLambda: false);
        bag.Error(path, $"A node is missing \"{prop}\".");
        return new LiteralExpr(null);
    }

    private string Name(JsonElement el, string prop, string path)
    {
        if (el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s)
            return s;
        bag.Error(path, $"A node needs a text \"{prop}\".");
        return "_";
    }

    private static (string? Id, string? Note) Meta(JsonElement el) =>
        (el.TryGetProperty("id", out var i) && i.ValueKind == JsonValueKind.String ? i.GetString() : null,
         el.TryGetProperty("note", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString() : null);

    private Expr ReadExpr(JsonElement el, string path, int depth, bool allowLambda)
    {
        if (depth > MaxDepth || !System.Runtime.CompilerServices.RuntimeHelpers.TryEnsureSufficientExecutionStack())
        { bag.Error(path, "Rules are nested too deeply."); return new LiteralExpr(null); }
        switch (el.ValueKind)
        {
            case JsonValueKind.Number:
                if (el.TryGetInt64(out var n)) return new LiteralExpr(n);
                bag.Error(path, "Only whole numbers are supported.");
                return new LiteralExpr(null);
            case JsonValueKind.True: return new LiteralExpr(true);
            case JsonValueKind.False: return new LiteralExpr(false);
            case JsonValueKind.Null: return new LiteralExpr(null);
            case JsonValueKind.String:
                _text = true;
                var parsed = TextParser.ParseExpr(el.GetString()!);
                if (parsed.Error is { } e) bag.Error(path, e.Message, e.Line, e.Column);
                return parsed.Value ?? new LiteralExpr(null);
            case JsonValueKind.Object:
                return ReadNode(el, path, depth, allowLambda);
            default:
                bag.Error(path, "An expression must be a number, true/false/null, text or an object with an \"op\".");
                return new LiteralExpr(null);
        }
    }

    private Expr ReadNode(JsonElement el, string path, int depth, bool allowLambda)
    {
        if (!el.TryGetProperty("op", out var opEl) || opEl.ValueKind != JsonValueKind.String)
        {
            bag.Error(path, "An expression object needs an \"op\".");
            return new LiteralExpr(null);
        }
        var (id, note) = Meta(el);
        switch (opEl.GetString())
        {
            case "lit":
                if (el.TryGetProperty("value", out var v))
                {
                    switch (v.ValueKind)
                    {
                        case JsonValueKind.String: return new LiteralExpr(v.GetString()) { Id = id, Note = note };
                        case JsonValueKind.True: return new LiteralExpr(true) { Id = id, Note = note };
                        case JsonValueKind.False: return new LiteralExpr(false) { Id = id, Note = note };
                        case JsonValueKind.Null: return new LiteralExpr(null) { Id = id, Note = note };
                        case JsonValueKind.Number when v.TryGetInt64(out var num): return new LiteralExpr(num) { Id = id, Note = note };
                    }
                }
                bag.Error(path, "A \"lit\" node needs a text, whole-number, true/false or null \"value\".");
                return new LiteralExpr(null);
            case "ref":
                return new RefExpr(Name(el, "name", path)) { Id = id, Note = note };
            case "get":
                return new GetExpr(Req(el, "target", path, depth), Name(el, "prop", path)) { Id = id, Note = note };
            case "binary":
                var op = Name(el, "operator", path);
                if (!BinaryOperators.Contains(op)) bag.Error(path, $"Unknown binary operator '{op}'.");
                return new BinaryExpr(op, Req(el, "left", path, depth), Req(el, "right", path, depth)) { Id = id, Note = note };
            case "unary":
                var uop = Name(el, "operator", path);
                if (uop is not ("!" or "-")) bag.Error(path, $"Unknown unary operator '{uop}'.");
                return new UnaryExpr(uop, Req(el, "operand", path, depth)) { Id = id, Note = note };
            case "cond":
                return new CondExpr(Req(el, "if", path, depth), Req(el, "then", path, depth), Req(el, "else", path, depth)) { Id = id, Note = note };
            case "list":
                var items = new List<Expr>();
                if (el.TryGetProperty("items", out var arr) && arr.ValueKind == JsonValueKind.Array)
                    foreach (var x in arr.EnumerateArray()) items.Add(ReadExpr(x, path, depth + 1, allowLambda: false));
                else bag.Error(path, "A \"list\" node needs an \"items\" array.");
                return new ListExpr(items) { Id = id, Note = note };
            case "call":
                var args = new List<Expr>();
                if (el.TryGetProperty("args", out var argEl) && argEl.ValueKind == JsonValueKind.Array)
                    foreach (var x in argEl.EnumerateArray()) args.Add(ReadExpr(x, path, depth + 1, allowLambda: true));
                else if (el.TryGetProperty("args", out _)) bag.Error(path, "\"args\" must be an array.");
                return new CallExpr(Name(el, "fn", path), args) { Id = id, Note = note };
            case "lambda":
                if (!allowLambda)
                {
                    bag.Error(path, "A lambda (x => ...) is only allowed as a function argument.");
                    return new LiteralExpr(null);
                }
                return new LambdaExpr(Name(el, "param", path), Req(el, "body", path, depth)) { Id = id, Note = note };
            default:
                bag.Error(path, $"Unknown expression op '{opEl.GetString()}'.");
                return new LiteralExpr(null);
        }
    }
}

/// <summary>Writes nodes as canonical JSON AST.</summary>
internal static class AstWriter
{
    public static void WriteScript(Utf8JsonWriter w, IReadOnlyList<Stmt> script)
    {
        w.WriteStartArray();
        foreach (var s in script) WriteStmt(w, s);
        w.WriteEndArray();
    }

    public static void WriteStmt(Utf8JsonWriter w, Stmt s)
    {
        w.WriteStartObject();
        switch (s)
        {
            case VarStmt v:
                w.WriteString("op", "var"); w.WriteString("name", v.Name);
                w.WritePropertyName("value"); WriteExpr(w, v.Value);
                break;
            case AssignStmt a:
                w.WriteString("op", "assign");
                w.WritePropertyName("target"); WriteExpr(w, a.Target);
                w.WritePropertyName("value"); WriteExpr(w, a.Value);
                break;
            case IfStmt i:
                w.WriteString("op", "if");
                w.WritePropertyName("cond"); WriteExpr(w, i.Cond);
                w.WritePropertyName("then"); WriteScript(w, i.Then);
                if (i.Else is not null) { w.WritePropertyName("else"); WriteScript(w, i.Else); }
                break;
            case ForeachStmt f:
                w.WriteString("op", "foreach"); w.WriteString("var", f.Var);
                w.WritePropertyName("in"); WriteExpr(w, f.In);
                w.WritePropertyName("do"); WriteScript(w, f.Do);
                break;
            case DoStmt d:
                w.WriteString("op", "do"); w.WriteString("fn", d.Fn);
                w.WritePropertyName("args");
                w.WriteStartArray();
                foreach (var a in d.Args) WriteExpr(w, a);
                w.WriteEndArray();
                break;
        }
        WriteMeta(w, s);
        w.WriteEndObject();
    }

    public static void WriteExpr(Utf8JsonWriter w, Expr e)
    {
        if (e is LiteralExpr { Value: not string } scalar && scalar.Id is null && scalar.Note is null)
        {
            switch (scalar.Value)
            {
                case null: w.WriteNullValue(); break;
                case bool b: w.WriteBooleanValue(b); break;
                case long l: w.WriteNumberValue(l); break;
            }
            return;
        }
        w.WriteStartObject();
        switch (e)
        {
            case LiteralExpr l:
                w.WriteString("op", "lit");
                w.WritePropertyName("value");
                switch (l.Value)
                {
                    case string s: w.WriteStringValue(s); break;
                    case long n: w.WriteNumberValue(n); break;
                    case bool b: w.WriteBooleanValue(b); break;
                    default: w.WriteNullValue(); break;
                }
                break;
            case RefExpr r:
                w.WriteString("op", "ref"); w.WriteString("name", r.Name);
                break;
            case GetExpr g:
                w.WriteString("op", "get");
                w.WritePropertyName("target"); WriteExpr(w, g.Target);
                w.WriteString("prop", g.Prop);
                break;
            case BinaryExpr b:
                w.WriteString("op", "binary"); w.WriteString("operator", b.Operator);
                w.WritePropertyName("left"); WriteExpr(w, b.Left);
                w.WritePropertyName("right"); WriteExpr(w, b.Right);
                break;
            case UnaryExpr u:
                w.WriteString("op", "unary"); w.WriteString("operator", u.Operator);
                w.WritePropertyName("operand"); WriteExpr(w, u.Operand);
                break;
            case CondExpr c:
                w.WriteString("op", "cond");
                w.WritePropertyName("if"); WriteExpr(w, c.If);
                w.WritePropertyName("then"); WriteExpr(w, c.Then);
                w.WritePropertyName("else"); WriteExpr(w, c.Else);
                break;
            case ListExpr l:
                w.WriteString("op", "list");
                w.WritePropertyName("items");
                w.WriteStartArray();
                foreach (var i in l.Items) WriteExpr(w, i);
                w.WriteEndArray();
                break;
            case CallExpr c:
                w.WriteString("op", "call"); w.WriteString("fn", c.Fn);
                w.WritePropertyName("args");
                w.WriteStartArray();
                foreach (var a in c.Args) WriteExpr(w, a);
                w.WriteEndArray();
                break;
            case LambdaExpr l:
                w.WriteString("op", "lambda"); w.WriteString("param", l.Param);
                w.WritePropertyName("body"); WriteExpr(w, l.Body);
                break;
        }
        WriteMeta(w, e);
        w.WriteEndObject();
    }

    private static void WriteMeta(Utf8JsonWriter w, Node n)
    {
        if (n.Id is not null) w.WriteString("id", n.Id);
        if (n.Note is not null) w.WriteString("note", n.Note);
    }
}
