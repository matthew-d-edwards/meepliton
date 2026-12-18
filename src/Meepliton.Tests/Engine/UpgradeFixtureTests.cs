using System.Runtime.CompilerServices;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The examples as they were written in schemaVersion 1 to 4, kept as fixtures for the upgrade pass (format reference, 32):
/// each must come out of the upgrade as exactly the game the shipped example, now written in version 5, is. The version 3 and 4
/// files prove the rule text is upgraded: every function and command respelled in version 4 is in a version 3 file, and every
/// spelling version 5 folded away that an example ever used is in a version 4 file (the rest are in <c>RuleSpellingTests</c>).
/// </summary>
public class UpgradeFixtureTests
{
    private static string Fixture(string id, int version = 1, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "Fixtures", "v" + version, id + ".json"));

    [Theory]
    [InlineData("checkers", 1)]
    [InlineData("brownout", 1)]
    [InlineData("tidepools", 1)]
    [InlineData("pig", 1)]
    [InlineData("checkers", 2)]         // a value on a piece type
    [InlineData("dominoes", 2)]         // starting values on spaces
    [InlineData("hedgerows", 2)]        // values on spaces and on links
    [InlineData("lemonade-row", 2)]
    [InlineData("snakes-and-ladders", 2)]
    [InlineData("pig", 2)]
    [InlineData("brownout", 3)]         // countWhere, minOf, maxOf, pathCost, top
    [InlineData("checkers", 3)]         // row(s), col(s)
    [InlineData("crazy-eights", 3)]     // moveToBottom
    [InlineData("four-in-a-row", 3)]    // cell
    [InlineData("honeycomb-hollow", 3)] // holderPlayer
    [InlineData("night-market", 3)]     // sumOf
    [InlineData("tidepools", 3)]        // spread
    [InlineData("pig", 3)]
    [InlineData("brownout", 4)]         // onEnter, afterAll, onResume, isEmpty
    [InlineData("checkers", 4)]
    [InlineData("crazy-eights", 4)]     // moveTop, moveAll
    [InlineData("cut-and-carry", 4)]
    [InlineData("dominoes", 4)]
    [InlineData("euchre", 4)]
    [InlineData("four-in-a-row", 4)]
    [InlineData("hedgerows", 4)]        // around, concat
    [InlineData("honeycomb-hollow", 4)]
    [InlineData("lemonade-row", 4)]
    [InlineData("magpie", 4)]           // onTimeout
    [InlineData("night-market", 4)]
    [InlineData("pig", 4)]
    [InlineData("pig-your-way", 4)]
    [InlineData("reversi", 4)]
    [InlineData("ridge-lines", 4)]
    [InlineData("snakes-and-ladders", 4)]
    [InlineData("tidepools", 4)]
    public void An_older_example_upgrades_to_the_shipped_example(string id, int version)
    {
        var old = Fixture(id, version);
        using (var doc = JsonDocument.Parse(old))
            Assert.Equal(version, doc.RootElement.GetProperty("schemaVersion").GetInt32());
        var one = TestKit.Validate(old);
        var two = TestKit.Validate(TestKit.ExampleJson(id));
        Assert.True(one.IsValid);
        Assert.True(two.IsValid);
        Assert.Equal(two.Normalized!.RootElement.GetRawText(), one.Normalized!.RootElement.GetRawText());
        Assert.Equal(two.Game!.ContentHash, one.Game!.ContentHash);
    }

    [Theory]
    [InlineData(1, 5)]
    [InlineData(5, 1)]
    [InlineData(1, 1)]
    [InlineData(2, 5)]
    [InlineData(5, 2)]
    [InlineData(1, 2)]
    [InlineData(3, 5)] // the expansion's rules are written in the new spelling, the base's in the old
    [InlineData(5, 3)] // and the other way round: the expansion's top() is still read
    [InlineData(3, 3)]
    [InlineData(4, 5)]
    [InlineData(5, 4)]
    [InlineData(4, 1)]
    public void An_expansion_and_its_base_may_be_of_different_versions(int baseVersion, int expansionVersion)
    {
        using var baseDoc = JsonDocument.Parse(baseVersion < 5 ? Fixture("pig", baseVersion) : TestKit.ExampleJson("pig"));
        using var expansion = JsonDocument.Parse(expansionVersion < 5 ? Fixture("pig-coin-rush", expansionVersion) : TestKit.ExampleJson("pig-coin-rush"));
        using var newBase = JsonDocument.Parse(TestKit.ExampleJson("pig"));
        using var newExpansion = JsonDocument.Parse(TestKit.ExampleJson("pig-coin-rush"));
        var mixed = GameEngine.Validate(baseDoc.RootElement, [expansion.RootElement.Clone()], "example-pig");
        var current = GameEngine.Validate(newBase.RootElement, [newExpansion.RootElement.Clone()], "example-pig");
        Assert.True(mixed.IsValid);
        Assert.True(current.IsValid);
        Assert.Equal(current.Normalized!.RootElement.GetRawText(), mixed.Normalized!.RootElement.GetRawText());
    }
}
