using Parlot;
using Parlot.Fluent;
using static Parlot.Fluent.Parsers;

namespace Meepliton.Engine;

internal sealed record TextError(string Message, int Line, int Column);

internal sealed record TextResult<T>(T? Value, TextError? Error) where T : class;

/// <summary>
/// Parses the rule text syntax (a small C-like language) into AST nodes using Parlot.
/// The parsers are stateless and shared; each call gets its own parse context.
/// </summary>
internal static class TextParser
{
    public const int MaxTextLength = 20_000;
    private const int MaxNesting = 40;
    private const int MaxChainedConstructs = 40;

    /// <summary>Words that cannot be used as names.</summary>
    public static readonly IReadOnlySet<string> Reserved = new HashSet<string>
    {
        "var", "if", "else", "foreach", "in", "true", "false", "null", "and", "or", "not", "is",
    };

    private static readonly Parser<Expr> ExprParser;
    private static readonly Parser<IReadOnlyList<Stmt>> ScriptParser;

    static TextParser()
    {
        var expr = Deferred<Expr>();
        var unary = Deferred<Expr>();

        var ident = Terms.Identifier().When((_, t) => !Reserved.Contains(t.ToString()));
        Parser<TextSpan> Kw(string word) => Terms.Identifier().When((_, t) => t.Span.SequenceEqual(word));
        Parser<string> Op(string symbol) => Terms.Text(symbol).Then(_ => symbol);
        Parser<string> Word(string word, string canonical) => Kw(word).Then(_ => canonical);

        // ---- expressions ----
        var lambdaArg = ident.AndSkip(Terms.Text("=>")).And(expr)
            .Then<Expr>(t => new LambdaExpr(t.Item1.ToString(), t.Item2) { Offset = t.Item1.Offset });
        var callArg = OneOf(lambdaArg, expr);
        var args = Separated(Terms.Char(','), callArg);

        var intLiteral = Terms.Integer(NumberOptions.None).Then<Expr>(n => new LiteralExpr(n));
        var stringLiteral = Terms.String(StringLiteralQuotes.Double).Then<Expr>(s => new LiteralExpr(s.ToString()));
        var keywordLiteral = OneOf(
            Kw("true").Then<Expr>(_ => new LiteralExpr(true)),
            Kw("false").Then<Expr>(_ => new LiteralExpr(false)),
            Kw("null").Then<Expr>(_ => new LiteralExpr(null)));
        var list = Terms.Char('[').SkipAnd(ZeroOrMany(args)).AndSkip(Terms.Char(']').ElseError("Expected ']'"))
            .Then<Expr>(t => new ListExpr(t.Count == 0 ? [] : t[0]));
        var call = ident.AndSkip(Terms.Char('(')).And(ZeroOrMany(args)).AndSkip(Terms.Char(')').ElseError("Expected ')'"))
            .Then<Expr>(t => new CallExpr(t.Item1.ToString(), t.Item2.Count == 0 ? [] : t.Item2[0]) { Offset = t.Item1.Offset });
        var reference = ident.Then<Expr>(t => new RefExpr(t.ToString()) { Offset = t.Offset });
        var paren = Terms.Char('(').SkipAnd(expr).AndSkip(Terms.Char(')').ElseError("Expected ')'"));

        var primary = OneOf(intLiteral, stringLiteral, keywordLiteral, list, call, reference, paren);
        var property = Terms.Char('.').SkipAnd(ident.ElseError("Expected a property name after '.'"))
            .Then<Func<Expr, Expr>>(prop => target => new GetExpr(target, prop.ToString()) { Offset = prop.Offset });
        var index = Terms.Char('[').SkipAnd(expr).AndSkip(Terms.Char(']').ElseError("Expected ']'"))
            .Then<Func<Expr, Expr>>(key => target => new CallExpr("get", [target, key]) { Offset = target.Offset });
        var postfix = primary.And(ZeroOrMany(OneOf(property, index)))
            .Then<Expr>(t => t.Item2.Aggregate(t.Item1, (target, apply) => apply(target)));

        var negativeInt = Terms.Char('-').SkipAnd(Terms.Integer(NumberOptions.None)).Then<Expr>(n => new LiteralExpr(-n));
        var prefixOp = OneOf(Op("!"), Word("not", "!"), Op("-"));
        unary.Parser = OneOf(
            negativeInt,
            prefixOp.And(unary).Then<Expr>(t => new UnaryExpr(t.Item1, t.Item2)),
            postfix);

        var mul = LeftAssociative(unary, OneOf(Op("*"), Op("/"), Op("%")));
        var add = LeftAssociative(mul, OneOf(Op("+"), Op("-")));
        var rel = LeftAssociative(add, OneOf(Op("<="), Op(">="), Op("<"), Op(">")));
        var equality = LeftAssociative(rel, OneOf(
            Op("=="), Op("!="),
            Kw("is").SkipAnd(Kw("not")).Then(_ => "!="),
            Word("is", "==")));
        var and = LeftAssociative(equality, OneOf(Op("&&"), Word("and", "&&")));
        var or = LeftAssociative(and, OneOf(Op("||"), Word("or", "||")));
        expr.Parser = or
            .And(ZeroOrMany(
                Terms.Char('?').SkipAnd(expr).AndSkip(Terms.Char(':').ElseError("Expected ':' in a ?: expression")).And(expr)))
            .Then(t => t.Item2.Count == 0 ? t.Item1 : (Expr)new CondExpr(t.Item1, t.Item2[0].Item1, t.Item2[0].Item2));

        // ---- statements ----
        var stmt = Deferred<Stmt>();
        var block = Terms.Char('{').SkipAnd(ZeroOrMany(stmt)).AndSkip(Terms.Char('}').ElseError("Expected '}'"));
        var semicolon = Terms.Char(';').ElseError("Expected ';'");

        var varStmt = Kw("var").SkipAnd(ident.ElseError("Expected a variable name"))
            .AndSkip(Terms.Char('=').ElseError("Expected '='")).And(expr).AndSkip(semicolon)
            .Then<Stmt>(t => new VarStmt(t.Item1.ToString(), t.Item2) { Offset = t.Item1.Offset });

        var ifStmt = Deferred<Stmt>();
        var elsePart = Kw("else").SkipAnd(OneOf(
            ifStmt.Then<IReadOnlyList<Stmt>>(s => [s]),
            block));
        ifStmt.Parser = Kw("if")
            .SkipAnd(Terms.Char('(').ElseError("Expected '(' after 'if'")).SkipAnd(expr).AndSkip(Terms.Char(')').ElseError("Expected ')'"))
            .And(block.ElseError("Expected '{'")).And(ZeroOrMany(elsePart))
            .Then<Stmt>(t => new IfStmt(t.Item1, t.Item2, t.Item3.Count == 0 ? null : t.Item3[0]) { Offset = t.Item1.Offset });

        var loopVar = OneOf(Kw("var").SkipAnd(ident), ident);
        var foreachStmt = Kw("foreach")
            .AndSkip(Terms.Char('(').ElseError("Expected '(' after 'foreach'")).SkipAnd(loopVar.ElseError("Expected a loop variable name"))
            .AndSkip(Kw("in").ElseError("Expected 'in'")).And(expr).AndSkip(Terms.Char(')').ElseError("Expected ')'"))
            .And(block.ElseError("Expected '{'"))
            .Then<Stmt>(t => new ForeachStmt(t.Item1.ToString(), t.Item2, t.Item3) { Offset = t.Item1.Offset });

        var assignOp = OneOf(Op("+="), Op("-="), Op("=="), Op("="));
        var exprStmt = postfix.And(ZeroOrMany(assignOp.And(expr.ElseError("Expected an expression after the assignment operator")))).AndSkip(semicolon)
            .Then<Stmt>((context, t) => BuildExpressionStatement(context, t.Item1, t.Item2));

        stmt.Parser = OneOf(varStmt, ifStmt, foreachStmt, exprStmt);

        ExprParser = callArg.AndSkip(Eof().ElseError("Expected an operator or the end of the expression"));
        ScriptParser = ZeroOrMany(stmt).AndSkip(Eof().ElseError("Expected a statement or the end of the script"))
            .Then<IReadOnlyList<Stmt>>(s => s);
    }

    private static Parser<Expr> LeftAssociative(Parser<Expr> operand, Parser<string> op) =>
        operand.And(ZeroOrMany(op.And(operand))).Then(t =>
        {
            var result = t.Item1;
            foreach (var (o, right) in t.Item2) result = new BinaryExpr(o, result, right) { Offset = result.Offset };
            return result;
        });

    private static Stmt BuildExpressionStatement(ParseContext context, Expr first, IReadOnlyList<(string Op, Expr Value)> rest)
    {
        var position = context.Scanner.Cursor.Position;
        if (rest.Count == 0)
        {
            if (first is CallExpr call)
            {
                if (call.Args.OfType<LambdaExpr>().Any())
                    throw new ParseException("Commands do not take lambdas (x => ...).", position);
                return new DoStmt(call.Fn, call.Args) { Offset = call.Offset };
            }
            throw new ParseException("Expected a command such as move(...), or an assignment.", position);
        }
        var (op, value) = rest[0];
        if (op == "==") throw new ParseException("'==' compares values; use '=' to assign.", position);
        if (first is not (RefExpr or GetExpr))
            throw new ParseException("Only a name or a property can be assigned to.", position);
        if (op != "=") value = new BinaryExpr(op == "+=" ? "+" : "-", first, value) { Offset = first.Offset };
        return new AssignStmt(first, value) { Offset = first.Offset };
    }

    public static TextResult<Expr> ParseExpr(string text)
    {
        var result = Run(ExprParser, text);
        return result.Value is { } e && AstDepth.Exceeds([e], AstReader.MaxDepth) ? TooDeep<Expr>() : result;
    }

    public static TextResult<IReadOnlyList<Stmt>> ParseScript(string text)
    {
        var result = Run(ScriptParser, text);
        return result.Value is { } s && AstDepth.Exceeds(s, AstReader.MaxDepth) ? TooDeep<IReadOnlyList<Stmt>>() : result;
    }

    private static TextResult<T> TooDeep<T>() where T : class =>
        new(null, new TextError($"Rule text is nested too deeply (limit {AstReader.MaxDepth} levels).", 1, 1));

    private static TextResult<T> Run<T>(Parser<T> parser, string text) where T : class
    {
        var (scrubbed, precheck) = Precheck(text);
        if (precheck is not null) return new TextResult<T>(null, precheck);

        return parser.TryParse(scrubbed, out var value, out var error)
            ? new TextResult<T>(value, null)
            : new TextResult<T>(null, ErrorAt(scrubbed, error?.Position.Offset ?? 0, error?.Message ?? "Unexpected input"));
    }

    private static TextError ErrorAt(string text, int offset, string message)
    {
        var (line, col) = TextPos.Locate(text, offset);
        return new TextError(message, line, col);
    }

    /// <summary>
    /// Blanks out <c>//</c> comments (keeping offsets stable) and rejects text that is long or deeply
    /// nested enough to threaten the recursive parser and evaluator.
    /// </summary>
    private static (string Text, TextError? Error) Precheck(string text)
    {
        if (text.Length > MaxTextLength)
            return (text, new TextError($"Rule text is too long (limit {MaxTextLength} characters).", 1, 1));

        var chars = text.ToCharArray();
        int depth = 0, ternaries = 0, elses = 0, prefixes = 0;
        var inString = false;
        for (var i = 0; i < chars.Length; i++)
        {
            var c = chars[i];
            if (inString)
            {
                if (c == '\\') i++;
                else if (c == '"') inString = false;
                continue;
            }
            if (c == '"') { inString = true; continue; }
            if (c == '/' && i + 1 < chars.Length && chars[i + 1] == '/')
            {
                while (i < chars.Length && chars[i] != '\n') chars[i++] = ' ';
                i--;
                continue;
            }
            // A run of prefix operators (! - not) recurses once per operator in the parser and every walker after it.
            if (c == '!' && !(i + 1 < chars.Length && chars[i + 1] == '=') || c == '-') prefixes++;
            else if (c == 'n' && IsWord(chars, i, "not")) { prefixes++; i += 2; }
            else if (!char.IsWhiteSpace(c)) prefixes = 0;
            if (prefixes > MaxNesting)
                return (text, ErrorAt(text, i, $"Too many prefix operators (!, -, not) in a row (limit {MaxNesting})."));

            if (c is '(' or '[' or '{') depth++;
            else if (c is ')' or ']' or '}') depth--;
            else if (c == '?') ternaries++;
            else if (c == 'e' && i + 4 <= chars.Length && IsWord(chars, i, "else")) elses++;

            if (depth > MaxNesting)
                return (text, ErrorAt(text, i, $"Brackets are nested too deeply (limit {MaxNesting})."));
            if (ternaries > MaxChainedConstructs || elses > MaxChainedConstructs)
                return (text, ErrorAt(text, i, $"Too many chained '?:' or 'else' (limit {MaxChainedConstructs})."));
        }
        return (new string(chars).TrimEnd(), null);
    }

    private static bool IsWord(char[] chars, int i, string word)
    {
        if (i + word.Length > chars.Length) return false;
        for (var k = 0; k < word.Length; k++)
            if (chars[i + k] != word[k]) return false;
        var before = i == 0 || !(char.IsLetterOrDigit(chars[i - 1]) || chars[i - 1] == '_');
        var after = i + word.Length >= chars.Length || !(char.IsLetterOrDigit(chars[i + word.Length]) || chars[i + word.Length] == '_');
        return before && after;
    }
}

/// <summary>Measures AST nesting without recursion, so hostile input cannot overflow the stack.</summary>
internal static class AstDepth
{
    public static bool Exceeds(IEnumerable<Node> roots, int limit) => Walk(roots).Any(n => n.Depth > limit);

    /// <summary>Every node of the trees, the roots included.</summary>
    public static IEnumerable<Node> All(IEnumerable<Node> roots) => Walk(roots).Select(n => n.Node);

    private static IEnumerable<(Node Node, int Depth)> Walk(IEnumerable<Node> roots)
    {
        var stack = new Stack<(Node Node, int Depth)>();
        foreach (var r in roots) stack.Push((r, 1));
        while (stack.Count > 0)
        {
            var at = stack.Pop();
            yield return at;
            foreach (var child in Children(at.Node)) stack.Push((child, at.Depth + 1));
        }
    }

    private static IEnumerable<Node> Children(Node node) => node switch
    {
        GetExpr g => [g.Target],
        BinaryExpr b => [b.Left, b.Right],
        UnaryExpr u => [u.Operand],
        CondExpr c => [c.If, c.Then, c.Else],
        ListExpr l => l.Items,
        CallExpr c => c.Args,
        LambdaExpr l => [l.Body],
        VarStmt v => [v.Value],
        AssignStmt a => [a.Target, a.Value],
        IfStmt i => [i.Cond, .. i.Then, .. (i.Else ?? [])],
        ForeachStmt f => [f.In, .. f.Do],
        DoStmt d => d.Args,
        _ => [],
    };
}
