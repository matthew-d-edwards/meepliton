using System.Text.Json;
using FluentAssertions;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>Writing a definition's text rules as trees changes their form and nothing else.</summary>
public class AsTreesTests
{
    public static IEnumerable<object[]> Games => ExampleDefinitions.Games.Select(e => new object[] { e.Id });

    [Theory, MemberData(nameof(Games))]
    public void AnExample_PlaysTheSame_AndStaysAsItIsTheSecondTime(string id)
    {
        var written = JsonDocument.Parse(ExampleDefinitions.All.Single(e => e.Id == id).Json).RootElement;
        var trees = GameEngine.AsTrees(written);
        var (before, after) = (GameEngine.Validate(written), GameEngine.Validate(trees));
        after.IsValid.Should().BeTrue();
        after.Normalized!.RootElement.GetRawText().Should().Be(before.Normalized!.RootElement.GetRawText());
        GameEngine.AsTrees(trees).GetRawText().Should().Be(trees.GetRawText());
    }
}
