using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>Hostile rule text must produce a normal diagnostic, never a stack overflow that kills the process.</summary>
public class DeepNestingTests
{
    private static void AssertRejected(string text, string kind = "expr")
    {
        var r = GameEngine.ParseText(text, kind);
        Assert.False(r.IsValid);
        Assert.NotEmpty(r.Diagnostics);
    }

    [Fact] public void Long_chain_of_bangs_is_rejected() => AssertRejected(new string('!', 19_000) + "x");
    [Fact] public void Long_chain_of_minus_is_rejected() => AssertRejected(new string('-', 19_000) + "x");
    [Fact] public void Long_chain_of_not_is_rejected() => AssertRejected(string.Concat(Enumerable.Repeat("not ", 4_500)) + "x");
    [Fact] public void Mixed_prefix_chain_is_rejected() => AssertRejected(string.Concat(Enumerable.Repeat("! - not ", 2_000)) + "x");
    [Fact] public void Long_binary_chain_is_rejected() => AssertRejected(string.Concat(Enumerable.Repeat("a+", 9_000)) + "a");
    [Fact] public void Long_property_chain_is_rejected() => AssertRejected("a" + string.Concat(Enumerable.Repeat(".b", 9_000)));
    [Fact] public void Nested_calls_are_rejected() => AssertRejected(string.Concat(Enumerable.Repeat("f(", 6_000)) + "1" + new string(')', 6_000));
    [Fact] public void Nested_lambdas_are_rejected() => AssertRejected("f(" + string.Concat(Enumerable.Repeat("x => ", 4_000)) + "1)");
    [Fact] public void Nested_lists_are_rejected() => AssertRejected(new string('[', 9_000) + new string(']', 9_000));
    [Fact] public void Nested_ifs_in_script_are_rejected() =>
        AssertRejected(string.Concat(Enumerable.Repeat("if (a) {", 2_000)) + new string('}', 2_000), "script");
    [Fact] public void Reasonable_prefix_chains_still_parse()
    {
        Assert.True(GameEngine.ParseText("!!x", "expr").IsValid);
        Assert.True(GameEngine.ParseText("- -x", "expr").IsValid);
        Assert.True(GameEngine.ParseText("not not x", "expr").IsValid);
    }

    /// <summary>
    /// Functions calling functions 60 deep, each wrapped in deeply nested brackets: legal by every count limit, but
    /// a lot of stack. Run on a 1 MB stack: it must end in a rule error, not kill the process.
    /// </summary>
    [Fact]
    public void Deep_calls_with_deep_expressions_end_in_a_rule_error_on_a_small_stack()
    {
        const int functions = 60;
        var def = TestKit.MinimalDefinition();
        var fns = new JsonArray();
        for (var i = 0; i < functions; i++)
        {
            var inner = i == functions - 1 ? "x" : $"f{i + 1}(x)";
            fns.Add(new JsonObject { ["id"] = $"f{i}", ["params"] = new JsonArray("x"), ["body"] = string.Concat(Enumerable.Repeat("1 + (", 36)) + inner + new string(')', 36) });
        }
        def["functions"] = fns;
        def["setup"] = "r = f0(1);";

        using var doc = JsonDocument.Parse(def.ToJsonString());
        var game = GameEngine.Compile(doc.RootElement);

        Exception? failure = null;
        var thread = new Thread(() =>
        {
            try { GameEngine.CreateInitialState(game, TestKit.Players(2), 1); }
            catch (Exception e) { failure = e; }
        }, 1024 * 1024);
        thread.Start();
        thread.Join();
        // Any outcome other than a crash is acceptable here; a failure must be a normal rule error.
        Assert.True(failure is null || failure.Message.Contains("limit", StringComparison.OrdinalIgnoreCase) || failure.Message.Contains("deep", StringComparison.OrdinalIgnoreCase), failure?.ToString());
    }
}

public class DeepValueTests
{
    private static void AssertSetupEndsInRuleError(string setup)
    {
        var def = TestKit.MinimalDefinition();
        def["setup"] = setup;
        using var doc = JsonDocument.Parse(def.ToJsonString());
        var game = GameEngine.Compile(doc.RootElement);
        Exception? failure = null;
        var thread = new Thread(() =>
        {
            try { GameEngine.CreateInitialState(game, TestKit.Players(2), 1); }
            catch (Exception e) { failure = e; }
        }, 1024 * 1024);
        thread.Start();
        thread.Join();
        Assert.NotNull(failure);
        Assert.Contains("limit", failure!.Message, StringComparison.OrdinalIgnoreCase);
    }

    private const string Build = "var x = []; foreach (i in range(1, 100)) { foreach (j in range(1, 100)) { x = [x]; } } ";

    [Fact] public void Storing_a_deeply_nested_list_is_a_rule_error() => AssertSetupEndsInRuleError(Build + "r = x;");
    [Fact] public void Comparing_deeply_nested_lists_is_a_rule_error() => AssertSetupEndsInRuleError(Build + "r = x == x;");
    [Fact] public void Printing_a_deeply_nested_list_is_a_rule_error() => AssertSetupEndsInRuleError(Build + "log(str(x));");
}
