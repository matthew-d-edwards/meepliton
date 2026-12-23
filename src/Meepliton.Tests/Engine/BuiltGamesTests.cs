using System.Runtime.CompilerServices;
using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The games the Workshop's own functions build from Blank (<c>builtGames.test.ts</c> writes them to <c>__built__/</c>): every one is
/// valid and fifty random games of each player count end with no rule error.
/// </summary>
public class BuiltGamesTests
{
    private static string Dir([CallerFilePath] string here = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(here)!, "../../../apps/frontend/src/platform/designer/workshop/__built__"));

    public static TheoryData<string> Games() =>
        new(Directory.GetFiles(Dir(), "*.json").Select(f => Path.GetFileNameWithoutExtension(f)).Where(n => n != "asts").Order());

    [Theory]
    [MemberData(nameof(Games))]
    public void Fifty_random_games_of_a_built_game_finish(string name)
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(Dir(), name + ".json")));
        Assert.DoesNotContain(GameEngine.Validate(doc.RootElement).Diagnostics, d => d.Severity == Diagnostic.Error);
        var game = GameEngine.Compile(doc.RootElement);
        for (var players = game.MinPlayers; players <= game.MaxPlayers; players++)
        {
            var r = GameEngine.Simulate(game, players, 50, 1, CancellationToken.None);
            Assert.Empty(r.RuleErrors);
            Assert.Equal((50, 0, 0), (r.Completed, r.DeadEnds, r.LimitHits));
        }
    }
}
