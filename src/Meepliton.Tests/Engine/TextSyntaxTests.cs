using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

public class TextSyntaxTests
{
    private static string Canonical(JsonDocument doc) => doc.RootElement.GetRawText();

    private static string ParseExpr(string text)
    {
        var r = GameEngine.ParseText(text, "expr");
        Assert.True(r.IsValid, string.Join("; ", r.Diagnostics.Select(d => d.Message)));
        return Canonical(r.Node!);
    }

    [Theory]
    [InlineData("1 + 2 * 3")]
    [InlineData("(1 + 2) * 3")]
    [InlineData("10 - 4 - 3")]
    [InlineData("10 - (4 - 3)")]
    [InlineData("a / b % c")]
    [InlineData("-5")]
    [InlineData("-(5)")]
    [InlineData("-(-5)")]
    [InlineData("-x")]
    [InlineData("- -x")]
    [InlineData("1 - -5")]
    [InlineData("\"he said \\\"hi\\\" \\\\ ok\"")]
    [InlineData("true and not false or null")]
    [InlineData("a && b || !c")]
    [InlineData("not (a and b)")]
    [InlineData("a is b")]
    [InlineData("a is not b")]
    [InlineData("a == b != c")]
    [InlineData("a < b and b <= c and c > d and d >= e")]
    [InlineData("a ? b : c ? d : e")]
    [InlineData("(a ? b : c) ? d : e")]
    [InlineData("a ? (b ? c : d) : e")]
    [InlineData("(a or b) and c")]
    [InlineData("a or b and c")]
    [InlineData("[1, \"two\", [3], f(4)]")]
    [InlineData("[]")]
    [InlineData("me.hand")]
    [InlineData("next(me).name")]
    [InlineData("(a ? b : c).prop")]
    [InlineData("count(filter(me.hand, c => c.suit == \"hearts\")) > 0")]
    [InlineData("sum(players, p => p.score * 2)")]
    [InlineData("f()")]
    public void Expressions_round_trip(string text)
    {
        var first = GameEngine.ParseText(text, "expr");
        Assert.True(first.IsValid, string.Join("; ", first.Diagnostics.Select(d => d.Message)));
        var printed = GameEngine.FormatText(first.Node!.RootElement, "expr");
        var second = GameEngine.ParseText(printed, "expr");
        Assert.True(second.IsValid, $"'{printed}' did not re-parse");
        Assert.Equal(Canonical(first.Node), Canonical(second.Node!));
        // Printing is stable: formatting the re-parsed tree gives the same text.
        Assert.Equal(printed, GameEngine.FormatText(second.Node!.RootElement, "expr"));
    }

    [Fact]
    public void Word_and_symbol_operators_give_the_same_AST()
    {
        Assert.Equal(ParseExpr("a && b || !c"), ParseExpr("a and b or not c"));
        Assert.Equal(ParseExpr("a == b"), ParseExpr("a is b"));
        Assert.Equal(ParseExpr("a != b"), ParseExpr("a is not b"));
        Assert.Equal(ParseExpr("!(a && b)"), ParseExpr("not (a and b)"));
    }

    [Fact]
    public void Printer_emits_word_forms_for_logic_and_keeps_comparison_symbols()
    {
        var node = GameEngine.ParseText("a && b || !c == d", "expr").Node!;
        Assert.Equal("a and b or not c == d", GameEngine.FormatText(node.RootElement, "expr"));
    }

    [Fact]
    public void Printer_uses_minimal_parentheses()
    {
        string Round(string t) => GameEngine.FormatText(GameEngine.ParseText(t, "expr").Node!.RootElement, "expr");
        Assert.Equal("1 + 2 * 3", Round("(1 + (2 * 3))"));
        Assert.Equal("(1 + 2) * 3", Round("(1 + 2) * 3"));
        Assert.Equal("a - (b - c)", Round("a - (b - c)"));
        Assert.Equal("a - b - c", Round("(a - b) - c"));
        Assert.Equal("a ? b : c ? d : e", Round("a ? b : (c ? d : e)"));
    }

    [Fact]
    public void Scripts_round_trip_every_statement_kind()
    {
        const string script = """
            var n = 3;
            n = n + 1;
            current = next(current);
            me.score = me.score + 2;
            if (n > 2) {
              log("big");
            } else if (n == 2) {
              log("two");
            } else {
              log("small");
            }
            if (n < 0) {
              goto("x");
            }
            foreach (p in players) {
              foreach (c in p.hand) {
                move(c, discard);
              }
            }
            endGame([me]);
            """;
        var first = GameEngine.ParseText(script, "script");
        Assert.True(first.IsValid, string.Join("; ", first.Diagnostics.Select(d => d.Message)));
        var printed = GameEngine.FormatText(first.Node!.RootElement, "script");
        var second = GameEngine.ParseText(printed, "script");
        Assert.True(second.IsValid);
        Assert.Equal(Canonical(first.Node), Canonical(second.Node!));
        Assert.Equal(printed, GameEngine.FormatText(second.Node!.RootElement, "script"));
    }

    [Fact]
    public void Compound_assignment_is_sugar_and_comments_are_ignored()
    {
        var a = GameEngine.ParseText("x += 1; // add one\ny -= 2;", "script");
        var b = GameEngine.ParseText("x = x + 1; y = y - 2;", "script");
        Assert.True(a.IsValid);
        Assert.Equal(Canonical(b.Node!), Canonical(a.Node!));
    }

    [Fact]
    public void Foreach_accepts_an_optional_var_keyword()
    {
        Assert.Equal(
            Canonical(GameEngine.ParseText("foreach (p in players) { log(p); }", "script").Node!),
            Canonical(GameEngine.ParseText("foreach (var p in players) { log(p); }", "script").Node!));
    }

    [Fact]
    public void Ids_and_notes_survive_AST_to_text_to_AST_only_as_meaning()
    {
        using var node = JsonDocument.Parse("""{"op":"binary","operator":"+","left":1,"right":{"op":"lit","value":"a"},"id":"n1","note":"hi"}""");
        var text = GameEngine.FormatText(node.RootElement, "expr");
        Assert.Equal("1 + \"a\"", text);
    }

    [Fact]
    public void Text_in_place_of_AST_is_accepted_at_nested_positions()
    {
        using var node = JsonDocument.Parse("""{"op":"binary","operator":"+","left":"a * 2","right":3}""");
        Assert.Equal("a * 2 + 3", GameEngine.FormatText(node.RootElement, "expr"));
    }

    [Theory]
    [InlineData("1 +", "expr")]
    [InlineData("(1 + 2", "expr")]
    [InlineData("a ? b", "expr")]
    [InlineData("f(1,", "expr")]
    [InlineData("x = ;", "script")]
    [InlineData("x == 1;", "script")]
    [InlineData("1 + 2;", "script")]
    [InlineData("if (a) log(\"x\");", "script")]
    [InlineData("foreach (p players) { }", "script")]
    [InlineData("log(x => x);", "script")]
    [InlineData("var if = 1;", "script")]
    public void Syntax_errors_are_reported_with_a_position(string text, string kind)
    {
        var r = GameEngine.ParseText(text, kind);
        Assert.False(r.IsValid);
        var d = Assert.Single(r.Diagnostics);
        Assert.Equal("error", d.Severity);
        Assert.NotNull(d.Line);
        Assert.NotNull(d.Column);
    }

    [Fact]
    public void Error_position_points_at_the_problem()
    {
        var r = GameEngine.ParseText("log(\"a\");\nlog(\"b\")\nlog(\"c\");", "script");
        Assert.False(r.IsValid);
        Assert.Equal(2, r.Diagnostics[0].Line); // the missing ';' is noticed at the end of line 2
    }

    [Theory]
    [InlineData("and")]
    [InlineData("or")]
    [InlineData("not")]
    [InlineData("is")]
    public void Word_operators_are_reserved(string word)
    {
        Assert.False(GameEngine.ParseText($"var {word} = 1;", "script").IsValid);
        var d = TestKit.MinimalDefinition();
        d["vars"]![0]!["id"] = word;
        var v = TestKit.Validate(d);
        Assert.False(v.IsValid);
        Assert.Contains(v.Diagnostics, x => x.Message.Contains("reserved"));
    }

    [Fact]
    public void Hostile_nesting_and_length_are_rejected_not_crashed()
    {
        Assert.False(GameEngine.ParseText(new string('(', 5000) + "1" + new string(')', 5000), "expr").IsValid);
        Assert.False(GameEngine.ParseText(string.Concat(Enumerable.Repeat("a ? b : ", 5000)) + "c", "expr").IsValid);
        Assert.False(GameEngine.ParseText(string.Join(" + ", Enumerable.Repeat("1", 9000)), "expr").IsValid);
        Assert.False(GameEngine.ParseText(new string('x', 100_000), "expr").IsValid);
    }

    [Fact]
    public void Unknown_kind_is_a_diagnostic()
    {
        Assert.False(GameEngine.ParseText("1", "nonsense").IsValid);
    }

    [Fact]
    public void Examples_normalize_to_text_that_re_parses_to_the_same_AST()
    {
        foreach (var (id, _) in ExampleDefinitions.Games)
        {
            var normalized = TestKit.Validate(TestKit.ExampleJson(id)).Normalized!;
            var root = normalized.RootElement;
            foreach (var script in Scripts(root))
            {
                var text = GameEngine.FormatText(script, "script");
                var reparsed = GameEngine.ParseText(text, "script");
                Assert.True(reparsed.IsValid, $"{id}: {text}");
                Assert.Equal(script.GetRawText(), Canonical(reparsed.Node!));
            }
        }
    }

    private static IEnumerable<JsonElement> Scripts(JsonElement root)
    {
        if (root.TryGetProperty("setup", out var setup)) yield return setup;
        foreach (var p in root.GetProperty("phases").EnumerateArray())
            foreach (var r in p.TryGetProperty("rules", out var rules) ? rules.EnumerateArray() : []) yield return r.GetProperty("do");
        foreach (var a in root.GetProperty("actions").EnumerateArray())
            yield return a.GetProperty("effect");
    }
}
