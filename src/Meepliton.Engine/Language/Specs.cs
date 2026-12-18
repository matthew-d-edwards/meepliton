namespace Meepliton.Engine;

/// <summary>
/// A parameter of a built-in function or command. Lambda parameters take <c>x =&gt; expression</c>.
/// Optional parameters may only come last. A variadic parameter (the last one) takes any number of values, including none.
/// </summary>
/// <param name="OrValue">A lambda parameter that also takes a plain value.</param>
internal sealed record ParamSpec(string Name, bool IsLambda = false, bool Optional = false, bool Variadic = false, bool OrValue = false)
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

    /// <summary>True when <paramref name="count"/> arguments are a legal number for these parameters.</summary>
    public static bool Accepts(this ParamSpec[] ps, int count) =>
        count >= ps.MinArgs() && (count <= ps.Length || (ps.Length > 0 && ps[^1].Variadic));

    /// <summary>The number of arguments as text for messages: "2", "1-3" or "2 or more".</summary>
    public static string Arity(this ParamSpec[] ps) =>
        ps.Length > 0 && ps[^1].Variadic ? $"{ps.Length - 1} or more"
        : ps.MinArgs() == ps.Length ? ps.Length.ToString() : $"{ps.MinArgs()}-{ps.Length}";
}
