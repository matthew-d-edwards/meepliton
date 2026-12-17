using System.Text.Json;
using FluentAssertions;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>A game that ends during setup is a normal finished game: it saves, reloads, projects and offers no actions.</summary>
public class EndInSetupTests
{
    private static JsonDocument NewState(out CompiledGame game)
    {
        game = GameEngine.Compile(JsonDocument.Parse(WithSetup("endGame([]);").ToJsonString()).RootElement);
        return GameEngine.CreateInitialState(game, Players(2), 7);
    }

    [Fact]
    public void Ending_in_setup_saves_a_state_that_loads_projects_and_has_no_legal_actions()
    {
        using var state = NewState(out var game);
        var root = state.RootElement;
        root.GetProperty("phase").GetString().Should().Be("main");

        var loaded = GameEngine.LoadFromState(root);
        using var view = GameEngine.Project(loaded, root, "p1");
        view.RootElement.GetProperty("phase").GetString().Should().Be("main");
        view.RootElement.GetProperty("result").ValueKind.Should().Be(JsonValueKind.Object);
        GameEngine.GetLegalActions(loaded, root, "p1").Should().BeEmpty();
    }

    [Fact]
    public void Ending_in_setup_rejects_actions_politely()
    {
        using var state = NewState(out var game);
        using var action = JsonDocument.Parse("""{"type":"noop"}""");
        var result = GameEngine.Apply(game, state.RootElement, "p1", action.RootElement);
        result.Rejection.Should().NotBeNull();
    }
}
