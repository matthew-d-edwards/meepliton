using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Meepliton.Engine;
using Xunit;
using Xunit.Abstractions;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Hedgerows lays its parish out as tiles are placed: the board has no fixed edge (format reference, 15.4).</summary>
public partial class HedgerowsGrowthTests(ITestOutputHelper output)
{
    [GeneratedRegex(@"^\((-?\d+), (-?\d+)\)$")]
    private static partial Regex Position();

    private readonly record struct Spot(string Key, int X, int Y);

    private static Spot SpotOf(LegalAction a)
    {
        var m = Position().Match(a.ParamLabels["spot"]);
        Assert.True(m.Success, a.ParamLabels["spot"]);
        return new Spot(a.Params["spot"].GetString()!, int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value));
    }

    private static bool Over(JsonDocument state) => state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Null;

    private static JsonElement ParamsOf(LegalAction a) => JsonSerializer.SerializeToElement(a.Params);

    private static ApplyResult Take(CompiledGame game, ref JsonDocument state, string player, LegalAction a)
    {
        var action = new JsonObject { ["type"] = a.Type, ["params"] = JsonNode.Parse(ParamsOf(a).GetRawText()) };
        var result = GameEngine.Apply(game, state.RootElement, player, JsonSerializer.SerializeToElement(action));
        Assert.True(result.Accepted, result.Rejection);
        state = result.NewState!;
        return result;
    }

    /// <summary>Plays one action for whoever may act. <paramref name="prefer"/> ranks the ways of laying a tile (highest first).</summary>
    private static bool Step(CompiledGame game, ref JsonDocument state, int n, Func<Spot, int>? prefer)
    {
        if (Over(state)) return false;
        var who = Actor(game, state);
        // Taking a move back is always on offer; these tests play forward only.
        var legal = GameEngine.GetLegalActions(game, state.RootElement, who).Where(a => a.Type is "layTile" or "drawAgain" or "postWarden" or "noWarden" || (a.Type == "$answer" && a.Label == "End turn")).ToList();
        if (legal.Count == 0) return false;
        var lays = legal.Where(a => a.Type == "layTile").ToList();
        LegalAction pick;
        if (lays.Count > 0) pick = prefer is null ? lays[(n * 7) % lays.Count] : lays.OrderByDescending(a => prefer(SpotOf(a))).First();
        else pick = legal[n % 2 == 0 ? 0 : legal.Count - 1];
        return Take(game, ref state, who, pick).Accepted;
    }

    private static List<(string Id, string Key, int Row, int Col, int Count)> Spaces(CompiledGame game, JsonDocument state)
    {
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        return view.RootElement.GetProperty("boards")[0].GetProperty("spaces").EnumerateArray().Select(s =>
        {
            var id = s.GetProperty("id").GetString()!;
            var parts = id.Split(',');
            return (id, s.GetProperty("key").GetString()!, int.Parse(parts[0]), int.Parse(parts[1]), s.GetProperty("count").GetInt32());
        }).ToList();
    }

    private static int LinkCount(CompiledGame game, JsonDocument state)
    {
        // The links are not drawn, so they are not in the view; every one was added in play.
        return state.RootElement.GetProperty("boardEdits").GetProperty("field").GetProperty("addLinks").GetArrayLength();
    }

    /// <summary>The board is exactly the placed tiles and the empty spaces beside them, every placed tile joined both ways to all four sides.</summary>
    private static void AssertBoardIsTilesAndTheirNeighbours(CompiledGame game, JsonDocument state)
    {
        var spaces = Spaces(game, state);
        var placed = spaces.Where(s => s.Count > 0).Select(s => (s.Row, s.Col)).ToHashSet();
        var expected = new HashSet<(int, int)>(placed);
        foreach (var (r, c) in placed) foreach (var (dr, dc) in new[] { (-1, 0), (0, 1), (1, 0), (0, -1) }) expected.Add((r + dr, c + dc));
        Assert.Equal(expected.OrderBy(x => x).ToList(), spaces.Select(s => (s.Row, s.Col)).OrderBy(x => x).ToList());
        Assert.Equal(placed.Count * 8 - (placed.Count(p => placed.Contains((p.Row, p.Col + 1))) + placed.Count(p => placed.Contains((p.Row + 1, p.Col)))) * 2, LinkCount(game, state));
    }

    [Fact]
    public void The_board_starts_as_the_green_and_the_four_open_spaces_around_it()
    {
        var game = Example("hedgerows");
        var state = Start(game, 2, 3);
        var spaces = Spaces(game, state);
        Assert.Equal(5, spaces.Count);
        Assert.Equal(["50,50"], spaces.Where(s => s.Count == 1).Select(s => s.Id));
        Assert.Equal(8, LinkCount(game, state));
        Assert.Equal(["49,50", "50,49", "50,51", "51,50"], spaces.Where(s => s.Count == 0).Select(s => s.Id).Order());
        AssertBoardIsTilesAndTheirNeighbours(game, state);
        // Every offered place for the tile is one of the open spaces.
        var offered = GameEngine.GetLegalActions(game, state.RootElement, Actor(game, state)).Where(a => a.Type == "layTile").Select(a => SpotOf(a).Key).ToHashSet();
        Assert.NotEmpty(offered);
        Assert.All(offered, k => Assert.NotEqual("field@50,50", k));
    }

    [Theory]
    [InlineData("east", 11)]
    [InlineData("west", 12)]
    [InlineData("north", 13)]
    [InlineData("south", 14)]
    public void The_parish_grows_past_the_old_nine_by_nine_edge_in_every_direction(string direction, ulong seed)
    {
        Func<Spot, int> reach = direction switch
        {
            "east" => s => s.X, "west" => s => -s.X, "north" => s => s.Y, _ => s => -s.Y,
        };
        var game = Example("hedgerows");
        var state = Start(game, 2, seed);
        for (var n = 0; n < 400; n++)
        {
            if (!Step(game, ref state, n, reach)) break;
            if (n % 20 == 0) AssertBoardIsTilesAndTheirNeighbours(game, state);
        }
        AssertBoardIsTilesAndTheirNeighbours(game, state);
        var placed = Spaces(game, state).Where(s => s.Count > 0).ToList();
        var far = placed.Max(s => direction switch { "east" => s.Col - 50, "west" => 50 - s.Col, "north" => 50 - s.Row, _ => s.Row - 50 });
        output.WriteLine($"{direction}: {placed.Count} tiles, furthest {far} from the green");
        Assert.True(far >= 6, $"reached only {far} {direction} of the green (the old board stopped at 4)");
    }

    [Fact]
    public void A_saved_state_with_board_edits_reloads_and_continues_identically()
    {
        var game = Example("hedgerows");
        var state = Start(game, 3, 5);
        for (var n = 0; n < 40; n++) Assert.True(Step(game, ref state, n, null));
        Assert.True(state.RootElement.TryGetProperty("boardEdits", out var edits));
        Assert.True(edits.GetProperty("field").GetProperty("addSpaces").GetArrayLength() > 5);

        var saved = state.RootElement.GetRawText();
        var a = JsonDocument.Parse(saved);
        var b = JsonDocument.Parse(saved);
        var reloaded = GameEngine.LoadFromState(b.RootElement);
        for (var n = 40; n < 120; n++)
        {
            var more = Step(game, ref a, n, null);
            Assert.Equal(more, Step(reloaded, ref b, n, null));
            if (!more) break;
            Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
        }
        AssertBoardIsTilesAndTheirNeighbours(reloaded, b);
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void Whole_games_stay_inside_the_limits_and_report_how_big_the_parish_gets(int players)
    {
        var game = Example("hedgerows");
        int maxSpaces = 0, maxLinks = 0, maxWide = 0, maxHigh = 0;
        for (ulong seed = 1; seed <= 12; seed++)
        {
            var state = Start(game, players, seed);
            for (var n = 0; n < 1000 && Step(game, ref state, n + (int)seed, null); n++) { }
            var spaces = Spaces(game, state);
            Assert.True(Over(state), "the game should have finished");
            maxSpaces = Math.Max(maxSpaces, spaces.Count);
            maxLinks = Math.Max(maxLinks, LinkCount(game, state));
            var tiles = spaces.Where(s => s.Count > 0).ToList();
            maxWide = Math.Max(maxWide, tiles.Max(s => s.Col) - tiles.Min(s => s.Col) + 1);
            maxHigh = Math.Max(maxHigh, tiles.Max(s => s.Row) - tiles.Min(s => s.Row) + 1);
            Assert.InRange(spaces.Min(s => Math.Min(s.Row, s.Col)), 1, 99);
            Assert.InRange(spaces.Max(s => Math.Max(s.Row, s.Col)), 1, 99);
        }
        output.WriteLine($"{players} players: largest {maxSpaces} spaces, {maxLinks} links, tiles {maxWide} wide by {maxHigh} high");
        Assert.True(maxSpaces < 400 && maxLinks < 3000);
    }
}
