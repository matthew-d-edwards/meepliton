using System.Runtime.CompilerServices;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The examples as they were written in schemaVersion 1 and 2, kept as fixtures for the upgrade pass (format reference, 32):
/// each must come out of the upgrade as exactly the game the shipped example, now written in version 3, is.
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
    [InlineData(1, 3)]
    [InlineData(3, 1)]
    [InlineData(1, 1)]
    [InlineData(2, 3)]
    [InlineData(3, 2)]
    [InlineData(1, 2)]
    public void An_expansion_and_its_base_may_be_of_different_versions(int baseVersion, int expansionVersion)
    {
        using var baseDoc = JsonDocument.Parse(baseVersion < 3 ? Fixture("pig", baseVersion) : TestKit.ExampleJson("pig"));
        using var expansion = JsonDocument.Parse(expansionVersion < 3 ? Fixture("pig-coin-rush", expansionVersion) : TestKit.ExampleJson("pig-coin-rush"));
        using var newBase = JsonDocument.Parse(TestKit.ExampleJson("pig"));
        using var newExpansion = JsonDocument.Parse(TestKit.ExampleJson("pig-coin-rush"));
        var mixed = GameEngine.Validate(baseDoc.RootElement, [expansion.RootElement.Clone()], "example-pig");
        var current = GameEngine.Validate(newBase.RootElement, [newExpansion.RootElement.Clone()], "example-pig");
        Assert.True(mixed.IsValid);
        Assert.True(current.IsValid);
        Assert.Equal(current.Normalized!.RootElement.GetRawText(), mixed.Normalized!.RootElement.GetRawText());
    }
}
