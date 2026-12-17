namespace Meepliton.Engine;

/// <summary>Base of every AST node. <see cref="Id"/> and <see cref="Note"/> are preserved but never interpreted.</summary>
internal abstract class Node
{
    public string? Id { get; init; }
    public string? Note { get; init; }

    /// <summary>Offset into the source text this node was parsed from, or -1 when it came from JSON.</summary>
    public int Offset { get; init; } = -1;
}

internal abstract class Expr : Node;

/// <summary>A null, bool, 64-bit integer or string constant.</summary>
internal sealed class LiteralExpr(object? value) : Expr
{
    public object? Value { get; } = value;
}

internal sealed class RefExpr(string name) : Expr
{
    public string Name { get; } = name;
}

internal sealed class GetExpr(Expr target, string prop) : Expr
{
    public Expr Target { get; } = target;
    public string Prop { get; } = prop;
}

internal sealed class BinaryExpr(string op, Expr left, Expr right) : Expr
{
    public string Operator { get; } = op;
    public Expr Left { get; } = left;
    public Expr Right { get; } = right;
}

internal sealed class UnaryExpr(string op, Expr operand) : Expr
{
    public string Operator { get; } = op;
    public Expr Operand { get; } = operand;
}

internal sealed class CondExpr(Expr condition, Expr then, Expr otherwise) : Expr
{
    public Expr If { get; } = condition;
    public Expr Then { get; } = then;
    public Expr Else { get; } = otherwise;
}

internal sealed class ListExpr(IReadOnlyList<Expr> items) : Expr
{
    public IReadOnlyList<Expr> Items { get; } = items;
}

/// <summary>A call; arguments may be <see cref="LambdaExpr"/> where the callee's catalog entry says so.</summary>
internal sealed class CallExpr(string fn, IReadOnlyList<Expr> args) : Expr
{
    public string Fn { get; } = fn;
    public IReadOnlyList<Expr> Args { get; } = args;
}

internal sealed class LambdaExpr(string param, Expr body) : Expr
{
    public string Param { get; } = param;
    public Expr Body { get; } = body;
}

internal abstract class Stmt : Node;

internal sealed class VarStmt(string name, Expr value) : Stmt
{
    public string Name { get; } = name;
    public Expr Value { get; } = value;
}

/// <summary>Assignment; <see cref="Target"/> is a <see cref="RefExpr"/> or <see cref="GetExpr"/>.</summary>
internal sealed class AssignStmt(Expr target, Expr value) : Stmt
{
    public Expr Target { get; } = target;
    public Expr Value { get; } = value;
}

internal sealed class IfStmt(Expr condition, IReadOnlyList<Stmt> then, IReadOnlyList<Stmt>? otherwise) : Stmt
{
    public Expr Cond { get; } = condition;
    public IReadOnlyList<Stmt> Then { get; } = then;
    public IReadOnlyList<Stmt>? Else { get; } = otherwise;
}

internal sealed class ForeachStmt(string variable, Expr source, IReadOnlyList<Stmt> body) : Stmt
{
    public string Var { get; } = variable;
    public Expr In { get; } = source;
    public IReadOnlyList<Stmt> Do { get; } = body;
}

internal sealed class DoStmt(string fn, IReadOnlyList<Expr> args) : Stmt
{
    public string Fn { get; } = fn;
    public IReadOnlyList<Expr> Args { get; } = args;
}
