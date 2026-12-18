using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The upgrade pass reaches into rule text (format reference, 34): a built-in that was folded into another is read, in a
/// definition written before the fold, as the very thing a current definition writes; in a current definition it is an error
/// that names the new spelling.
/// </summary>
public class RuleSpellingTests
{
    private static JsonObject Game(int version, string setup, string functions = "[]")
    {
        var d = WithSections($$"""
            "schemaVersion": {{version}},
            "vars": [ { "id": "r", "scope": "shared", "initial": null } ],
            "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "bin", "scope": "shared" } ],
            "boards": [ { "id": "grid", "generate": { "kind": "grid", "rows": 3, "cols": 3 } } ],
            "functions": {{functions}}
            """);
        d["setup"] = setup;
        return d;
    }

    [Theory]
    [InlineData("r = top(box).n;", "r = last(box).n;")]
    [InlineData("r = bottom(box).n;", "r = first(box).n;")]
    [InlineData("r = countWhere(box, c => c.n > 1);", "r = count(box, c => c.n > 1);")]
    [InlineData("r = sumOf(box, c => c.n);", "r = sum(box, c => c.n);")]
    [InlineData("r = [minOf(map(box, c => c.n)), maxOf(map(box, c => c.n))];", "r = [min(map(box, c => c.n)), max(map(box, c => c.n))];")]
    [InlineData("r = cell(grid, 1, 2).id;", "r = space(grid, 1, 2).id;")]
    [InlineData("r = [row(cell(grid, 1, 2)), col(cell(grid, 1, 2))];", "r = [space(grid, 1, 2).row, space(grid, 1, 2).col];")]
    [InlineData("r = count(neighbors(cell(grid, 0, 0)));", "r = count(linked(space(grid, 0, 0)));")]
    [InlineData("r = pathCost(cell(grid, 0, 0), cell(grid, 2, 2), l => 2);", "r = distance(space(grid, 0, 0), space(grid, 2, 2), l => 2);")]
    [InlineData("r = count(spread(cell(grid, 0, 0), s => s.row == 0));", "r = count(reachable(space(grid, 0, 0), null, s => s.row == 0));")]
    [InlineData("move(top(box), cell(grid, 0, 0)); r = holderPlayer(top(cell(grid, 0, 0)));", "move(last(box), space(grid, 0, 0)); r = owner(last(space(grid, 0, 0)));")]
    [InlineData("move(top(box), bin); moveToBottom(top(box), bin); r = top(bin).n;", "move(last(box), bin); move(last(box), bin, \"bottom\"); r = last(bin).n;")]
    public void A_version_3_rule_is_read_as_the_rule_written_now(string old, string now) => Same(3, old, now);

    [Theory]
    [InlineData("r = [isEmpty(bin), isEmpty(box), not isEmpty(box)];", "r = [count(bin) == 0, count(box) == 0, not (count(box) == 0)];")]
    [InlineData("r = count(concat(box, bin));", "r = count(flatten([box, bin]));")]
    [InlineData("r = count(cells(grid));", "r = count(filter(spaces(grid), s => s.row != null and s.col != null));")]
    [InlineData("r = count(corners(grid));", "r = count(filter(spaces(grid), s => s.corner == true));")]
    [InlineData("r = [step(space(grid, 0, 0), 1, 1).id, step(space(grid, 0, 0), 0, -1)];",
        "r = [space(space(grid, 0, 0).board, space(grid, 0, 0).row + 1, space(grid, 0, 0).col + 1).id, space(space(grid, 0, 0).board, space(grid, 0, 0).row + 0, space(grid, 0, 0).col + -1)];")]
    [InlineData("r = [map(line(space(grid, 0, 0), 0, 1), s => s.id), count(line(space(grid, 1, 1), 0, 0))];",
        "r = [map(ray(space(grid, 0, 0), s => space(s.board, s.row + 0, s.col + 1)), s => s.id), count(ray(space(grid, 1, 1), s => space(s.board, s.row + 0, s.col + 0)))];")]
    [InlineData("r = [map(around(space(grid, 1, 1)), s => s.id), map(around(space(grid, 0, 0)), s => s.id)];",
        "r = [map(filter(map([[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]], s => space(space(grid, 1, 1).board, space(grid, 1, 1).row + at(s, 0), space(grid, 1, 1).col + at(s, 1))), s => s != null), s => s.id), map(filter(map([[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]], s => space(space(grid, 0, 0).board, space(grid, 0, 0).row + at(s, 0), space(grid, 0, 0).col + at(s, 1))), s => s != null), s => s.id)];")]
    [InlineData("moveTop(box, bin, 2); r = map(bin, c => c.n);", "move(take(reverse(box), 2), bin); r = map(bin, c => c.n);")]
    [InlineData("moveAll(box, bin); r = [map(bin, c => c.n), count(box)];", "move(box, bin); r = [map(bin, c => c.n), count(box)];")]
    [InlineData("hide(last(box)); unhide(first(box)); r = 1;", "reveal(last(box), \"nobody\"); reveal(first(box), \"place\"); r = 1;")]
    public void A_version_4_rule_is_read_as_the_rule_written_now(string old, string now) => Same(4, old, now);

    private static void Same(int version, string old, string now)
    {
        var three = Validate(Game(version, old));
        var four = Validate(Game(5, now));
        Assert.True(three.IsValid, string.Join("; ", three.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
        Assert.True(four.IsValid, string.Join("; ", four.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
        Assert.Equal(four.Normalized!.RootElement.GetRawText(), three.Normalized!.RootElement.GetRawText());
        Assert.Equal(four.Game!.ContentHash, three.Game!.ContentHash);
        using var a = Start(three.Game);
        using var b = Start(four.Game);
        Assert.Equal(GlobalVar(b, "r").GetRawText(), GlobalVar(a, "r").GetRawText());
    }

    [Theory]
    [InlineData("r = top(box);", "setup: top() is how schemaVersion 3 wrote this. Write last(...), or set schemaVersion back to 3.")]
    [InlineData("r = row(first(spaces(grid)));", "setup: row() is how schemaVersion 3 wrote this. Write space.row, or set schemaVersion back to 3.")]
    [InlineData("moveToBottom(last(box), bin);", "setup: moveToBottom() is how schemaVersion 3 wrote this. Write move(piece, place, \"bottom\"), or set schemaVersion back to 3.")]
    [InlineData("r = neighbors(first(spaces(grid)));", "setup: neighbors() is how schemaVersion 3 wrote this. Write linked(...), or set schemaVersion back to 3.")]
    [InlineData("r = isEmpty(box);", "setup: isEmpty() is how schemaVersion 4 wrote this. Write count(x) == 0, or set schemaVersion back to 4.")]
    [InlineData("moveAll(box, bin);", "setup: moveAll() is how schemaVersion 4 wrote this. Write move(from, to), or set schemaVersion back to 4.")]
    [InlineData("r = step(space(grid, 0, 0), 0, 1);", "setup: step() is how schemaVersion 4 wrote this. Write space(s.board, s.row + dRow, s.col + dCol), or set schemaVersion back to 4.")]
    public void An_old_spelling_in_a_current_definition_is_an_error_that_names_the_new_one(string setup, string message)
    {
        Assert.Equal(message, Diagnose(Game(5, setup)));
    }

    [Fact]
    public void A_rule_stored_as_a_tree_is_respelled_like_one_stored_as_text()
    {
        var parsed = GameEngine.ParseText("r = top(box).n;", "script");
        Assert.NotNull(parsed.Node);
        var d = Game(3, "");
        d["setup"] = JsonNode.Parse(parsed.Node!.RootElement.GetRawText());
        var tree = Validate(d);
        Assert.True(tree.IsValid);
        Assert.Equal(Validate(Game(5, "r = last(box).n;")).Game!.ContentHash, tree.Game!.ContentHash);
        d["schemaVersion"] = 5;
        Assert.Contains("top() is how schemaVersion 3 wrote this.", Diagnose(d));
    }

    [Fact]
    public void A_function_the_game_wrote_itself_is_never_taken_for_the_old_built_in()
    {
        const string own = """[ { "id": "top", "params": [ "z" ], "body": "count(z) * 10" } ]""";
        foreach (var version in new[] { 3, 4 })
        {
            using var state = Start(Compile(Game(version, "r = top(box);", own)));
            Assert.Equal(30, GlobalVar(state, "r").GetInt64());
        }
    }

    [Fact]
    public void An_old_name_cannot_be_respelled_into_one_the_game_took_for_itself()
    {
        const string own = """[ { "id": "last", "params": [ "z" ], "body": "count(z)" } ]""";
        Assert.Equal("setup: top() is now written last(...), but this game has its own 'last'. Give that another name.",
            Diagnose(Game(3, "r = top(box);", own)));
    }

    [Fact]
    public void The_catalog_lists_every_old_name_with_what_to_write_now()
    {
        using var catalog = GameEngine.Catalog();
        var rows = catalog.RootElement.GetProperty("respelled").EnumerateArray()
            .Select(r => $"{r.GetProperty("kind").GetString()} {r.GetProperty("name").GetString()} until {r.GetProperty("until").GetInt32()}").ToList();
        // every old name the catalog lists is tried by a row of the two theories above
        var tried = typeof(RuleSpellingTests).GetMethods().Where(m => m.Name.EndsWith("_rule_is_read_as_the_rule_written_now"))
            .SelectMany(m => m.GetCustomAttributesData()).Where(a => a.AttributeType == typeof(InlineDataAttribute))
            .Select(a => (string)((IReadOnlyCollection<System.Reflection.CustomAttributeTypedArgument>)a.ConstructorArguments[0].Value!).First().Value!).ToList();
        Assert.NotEmpty(rows);
        Assert.All(catalog.RootElement.GetProperty("respelled").EnumerateArray().Select(r => r.GetProperty("name").GetString()!),
            name => Assert.Contains(tried, text => System.Text.RegularExpressions.Regex.IsMatch(text, $@"\b{name}\(")));
        Assert.Contains("function isEmpty until 4", rows);
        Assert.Contains("command moveAll until 4", rows);
        Assert.Contains("function top until 3", rows);
        Assert.Contains("command moveToBottom until 3", rows);
        var names = catalog.RootElement.GetProperty("functions").EnumerateArray().Select(f => f.GetProperty("name").GetString()).ToHashSet();
        foreach (var r in catalog.RootElement.GetProperty("respelled").EnumerateArray().Where(r => r.GetProperty("kind").GetString() == "function"))
            Assert.DoesNotContain(r.GetProperty("name").GetString(), names);
    }
}
