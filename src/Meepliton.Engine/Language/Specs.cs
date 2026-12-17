namespace Meepliton.Engine;

/// <summary>
/// A parameter of a built-in function or command. Lambda parameters take <c>x =&gt; expression</c>.
/// Optional parameters may only come last.
/// </summary>
internal sealed record ParamSpec(string Name, bool IsLambda = false, bool Optional = false)
{
    public string Kind => IsLambda ? "lambda" : "expr";
}

internal sealed record FunctionSpec(
    string Name, string Category, string Doc, ParamSpec[] Params,
    Func<Interpreter, object?[], Scope, object?> Run, bool UsesRandom = false);

internal sealed record CommandSpec(
    string Name, string Category, string Doc, ParamSpec[] Params, Action<Interpreter, object?[]> Run);

internal static class SpecExtensions
{
    public static int MinArgs(this ParamSpec[] ps) => ps.Count(p => !p.Optional);
}
