using System.Runtime.CompilerServices;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The examples as they were written in schemaVersion 1, kept as fixtures for the upgrade pass (format reference, 32): each
/// must come out of the upgrade as exactly the game the shipped example, now written in version 2, is.
/// </summary>
public class UpgradeFixtureTests
{
    private static string Fixture(string id, [CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "Fixtures", "v1", id + ".json"));

    [Theory]
    [InlineData("checkers")]
    [InlineData("brownout")]
    [InlineData("tidepools")]
    [InlineData("pig")]
    public void A_version_1_example_upgrades_to_the_shipped_version_2_example(string id)
    {
        var old = Fixture(id);
        using (var doc = JsonDocument.Parse(old))
            Assert.Equal(1, doc.RootElement.GetProperty("schemaVersion").GetInt32());
        var one = TestKit.Validate(old);
        var two = TestKit.Validate(TestKit.ExampleJson(id));
        Assert.True(one.IsValid);
        Assert.True(two.IsValid);
        Assert.Equal(two.Normalized!.RootElement.GetRawText(), one.Normalized!.RootElement.GetRawText());
        Assert.Equal(two.Game!.ContentHash, one.Game!.ContentHash);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    public void A_version_1_expansion_or_base_merges_with_a_version_2_one(bool oldBase, bool oldExpansion)
    {
        using var baseDoc = JsonDocument.Parse(oldBase ? Fixture("pig") : TestKit.ExampleJson("pig"));
        using var expansion = JsonDocument.Parse(oldExpansion ? Fixture("pig-coin-rush") : TestKit.ExampleJson("pig-coin-rush"));
        using var newBase = JsonDocument.Parse(TestKit.ExampleJson("pig"));
        using var newExpansion = JsonDocument.Parse(TestKit.ExampleJson("pig-coin-rush"));
        var mixed = GameEngine.Validate(baseDoc.RootElement, [expansion.RootElement.Clone()], "example-pig");
        var current = GameEngine.Validate(newBase.RootElement, [newExpansion.RootElement.Clone()], "example-pig");
        Assert.True(mixed.IsValid);
        Assert.True(current.IsValid);
        Assert.Equal(current.Normalized!.RootElement.GetRawText(), mixed.Normalized!.RootElement.GetRawText());
    }
}
