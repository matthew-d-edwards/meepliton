using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Hedgerows: tiles of one kind (lane, hedge, pond, meadow) laid on a fixed six-by-six parish; touching tiles of one kind make a stretch.</summary>
public class HedgerowsTests
{
    private static bool Over(JsonDocument state) => state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Null;

    private static void Take(CompiledGame game, ref JsonDocument state, string player, LegalAction a)
    {
        var action = new JsonObject { ["type"] = a.Type, ["params"] = JsonNode.Parse(JsonSerializer.SerializeToElement(a.Params).GetRawText()) };
        var result = GameEngine.Apply(game, state.RootElement, player, JsonSerializer.SerializeToElement(action));
        Assert.True(result.Accepted, result.Rejection);
        state = result.NewState!;
    }

    /// <summary>Plays one action for whoever may act; false when the game is over.</summary>
    private static bool Step(CompiledGame game, ref JsonDocument state, int n)
    {
        if (Over(state)) return false;
        var who = Actor(game, state);
        // Taking a move back is always on offer; these tests play forward only.
        var legal = GameEngine.GetLegalActions(game, state.RootElement, who)
            .Where(a => a.Type is "layTile" or "postWarden" or "noWarden" || (a.Type == "$answer" && a.Label == "End turn")).ToList();
        if (legal.Count == 0) return false;
        Take(game, ref state, who, legal[(n * 7) % legal.Count]);
        return true;
    }

    private static List<(string Id, int Row, int Col, int Count)> Spaces(CompiledGame game, JsonDocument state)
    {
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        return view.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().Select(s =>
        {
            var id = s.GetProperty("id").GetString()!;
            var parts = id.Split(',');
            return (id, int.Parse(parts[0]), int.Parse(parts[1]), s.GetProperty("count").GetInt32());
        }).ToList();
    }

    [Fact]
    public void The_parish_is_a_fixed_six_by_six_grid_with_the_green_laid_first()
    {
        var game = Example("hedgerows");
        var state = Start(game, 2, 3);
        var spaces = Spaces(game, state);
        Assert.Equal(36, spaces.Count);
        Assert.Equal(["2,2"], spaces.Where(s => s.Count == 1).Select(s => s.Id));
        // Only empty spaces beside the green are offered for the first tile.
        var offered = GameEngine.GetLegalActions(game, state.RootElement, Actor(game, state))
            .Where(a => a.Type == "layTile").Select(a => a.ParamLabels["spot"]).ToList();
        Assert.Equal(4, offered.Count);
    }

    [Fact]
    public void A_tile_is_only_ever_laid_beside_a_tile_already_down()
    {
        var game = Example("hedgerows");
        var state = Start(game, 3, 7);
        for (var n = 0; n < 60 && !Over(state); n++)
        {
            var who = Actor(game, state);
            var lays = GameEngine.GetLegalActions(game, state.RootElement, who).Where(a => a.Type == "layTile").ToList();
            if (lays.Count > 0)
            {
                var filled = Spaces(game, state).Where(s => s.Count > 0).Select(s => (s.Row, s.Col)).ToHashSet();
                foreach (var a in lays)
                {
                    var parts = a.Params["spot"].GetString()!.Replace("field@", "").Split(',');
                    int r = int.Parse(parts[0]), c = int.Parse(parts[1]);
                    Assert.DoesNotContain((r, c), filled);
                    Assert.True(filled.Contains((r - 1, c)) || filled.Contains((r + 1, c)) || filled.Contains((r, c - 1)) || filled.Contains((r, c + 1)));
                }
            }
            Assert.True(Step(game, ref state, n));
        }
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void Whole_games_finish_with_every_tile_laid(int players)
    {
        var game = Example("hedgerows");
        for (ulong seed = 1; seed <= 8; seed++)
        {
            var state = Start(game, players, seed);
            for (var n = 0; n < 1000 && Step(game, ref state, n + (int)seed); n++) { }
            Assert.True(Over(state), "the game should have finished");
            Assert.Equal(36, Spaces(game, state).Count(s => s.Count > 0));
        }
    }

    [Fact]
    public void A_saved_state_reloads_and_continues_identically()
    {
        var game = Example("hedgerows");
        var state = Start(game, 3, 5);
        for (var n = 0; n < 40; n++) Assert.True(Step(game, ref state, n));
        var saved = state.RootElement.GetRawText();
        var a = JsonDocument.Parse(saved);
        var b = JsonDocument.Parse(saved);
        var reloaded = GameEngine.LoadFromState(b.RootElement);
        for (var n = 40; n < 160; n++)
        {
            var more = Step(game, ref a, n);
            Assert.Equal(more, Step(reloaded, ref b, n));
            if (!more) break;
            Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
        }
    }
}
