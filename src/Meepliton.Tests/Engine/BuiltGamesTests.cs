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

    /// <summary>Roll and move with reward spaces: 3 Coins on spaces 5, 10 and 15, 1 for a 6, 2 for the last space, which ends it; most Coins wins.</summary>
    [Fact]
    public void A_trail_pays_on_its_coin_spaces_and_a_six_and_most_coins_wins_whoever_finishes()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "trail.json")));
        var (paid, sixes, finisherLost) = (0, 0, 0);
        for (var seed = 1; seed <= 40; seed++)
        {
            var state = TestKit.Start(game, 2, (ulong)seed);
            var at = new Dictionary<string, int>();
            var coins = new Dictionary<string, int>();
            var (mover, face) = ("", 0);
            while (state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object)
            {
                mover = state.RootElement.GetProperty("current").GetString()!;
                var pick = GameEngine.GetLegalActions(game, state.RootElement, mover)[0];
                state = GameEngine.Apply(game, state.RootElement, mover, JsonSerializer.SerializeToElement(new { type = pick.Type, @params = pick.Params })).NewState!;
                var gain = 0;
                if (pick.Type == "roll")
                {
                    face = int.Parse(System.Text.RegularExpressions.Regex.Matches(state.RootElement.GetProperty("log").GetRawText(), "rolls (\\d)")[^1].Groups[1].Value);
                    if (face == 6) { gain = 1; sixes++; }
                }
                else
                {
                    var to = at[mover] = Math.Min(at.GetValueOrDefault(mover) + face, 19);
                    // Spaces are numbered from 1: 5, 10 and 15 are the fifth, tenth and fifteenth.
                    if (to + 1 is 5 or 10 or 15) { gain = 3; paid++; }
                    if (to == 19) gain = 2;
                }
                var before = coins.GetValueOrDefault(mover);
                coins[mover] = state.RootElement.GetProperty("vars").GetProperty("p").GetProperty(mover).GetProperty("Coins").GetInt32();
                Assert.Equal(before + gain, coins[mover]);
            }
            var winners = state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).Order().ToArray();
            Assert.Equal(19, at[mover]);
            Assert.Equal(coins.Where(c => c.Value == coins.Values.Max()).Select(c => c.Key).Order(), winners);
            if (!winners.Contains(mover)) finisherLost++;
        }
        Assert.True(paid > 0 && sixes > 0 && finisherLost > 0);
    }

    /// <summary>With two dice the roll is both of them added up: some rolls are more than one die can show.</summary>
    [Fact]
    public void Two_dice_are_both_rolled_and_added()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "pawns-two-dice.json")));
        var r = GameEngine.Simulate(game, 2, 1, 1, CancellationToken.None);
        Assert.Contains(r.SampleLog, line => System.Text.RegularExpressions.Regex.IsMatch(line.ToString()!, "rolls (7|8|9|1[0-2])\\."));
    }

    /// <summary>Worker placement: a cost and a full spot are refused by name, workers come home each round and the fourth round ends it.</summary>
    [Fact]
    public void Workers_are_placed_for_four_rounds_and_come_home_between_them()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "fields.json")));
        var state = TestKit.Start(game, 2, 1);
        string Current() => state.RootElement.GetProperty("current").GetString()!;
        var first = Current();
        var place = GameEngine.GetLegalActions(game, state.RootElement, first);
        Assert.Equal(4, place.Count);
        var card = place[0].Params["card"];
        string? Refused(string to) => GameEngine.Apply(game, state.RootElement, Current(), JsonSerializer.SerializeToElement(new { type = "WorkerPlay", @params = new { card, to } })).Rejection;
        Assert.Equal("Needs 2 Wood.", Refused("area3"));
        var moves = 0;
        for (; state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; moves++)
        {
            var pick = GameEngine.GetLegalActions(game, state.RootElement, Current())[^1];
            state = GameEngine.Apply(game, state.RootElement, Current(), JsonSerializer.SerializeToElement(new { type = pick.Type, @params = pick.Params })).NewState!;
            if (moves == 0)
            {
                card = GameEngine.GetLegalActions(game, state.RootElement, Current())[0].Params["card"];
                Assert.Equal("Quarry is full.", Refused("area2"));
            }
        }
        // Two or three placements a round: the third spot is the Market, which not everyone can afford.
        Assert.InRange(moves, 8, 12);
        Assert.Equal(4, state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("round").GetInt32());
    }

    /// <summary>The market row: any of the face-up cards may be taken, the row is refilled, and all thirty cards end up counted.</summary>
    [Fact]
    public void A_market_row_is_taken_from_until_it_is_empty()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "market.json")));
        var state = TestKit.Start(game, 2, 1);
        var takes = 0;
        for (; state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; takes++)
        {
            var current = state.RootElement.GetProperty("current").GetString()!;
            var legal = GameEngine.GetLegalActions(game, state.RootElement, current);
            Assert.Equal(Math.Min(4, 30 - takes), legal.Count);
            var pick = legal[^1];
            state = GameEngine.Apply(game, state.RootElement, current, JsonSerializer.SerializeToElement(new { type = pick.Type, @params = pick.Params })).NewState!;
        }
        var view = GameEngine.Project(game, state.RootElement, state.RootElement.GetProperty("order")[0].GetString()!).RootElement;
        var total = view.GetProperty("players").EnumerateArray().Sum(p => p.GetProperty("vars").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "total").GetProperty("value").GetInt32());
        Assert.Equal((30, 165), (takes, total));
    }

    /// <summary>Push your luck: a roll of 2 to 6 adds to the turn total, a 1 loses it and ends the turn, Bank keeps it; each is in the log.</summary>
    [Fact]
    public void A_one_loses_the_turn_total_and_bank_keeps_it()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "dice.json")));
        var state = TestKit.Start(game, 2, 3);
        int Total() => state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("Turntotal").GetInt32();
        var (ones, banks) = (0, 0);
        for (var i = 0; i < 40 && state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; i++)
        {
            var player = state.RootElement.GetProperty("current").GetString()!;
            var type = Total() >= 8 ? "action" : "roll";
            var before = Total();
            state = GameEngine.Apply(game, state.RootElement, player, JsonSerializer.SerializeToElement(new { type })).NewState!;
            var passed = state.RootElement.GetProperty("current").GetString() != player;
            if (type == "action") { banks++; Assert.True(passed); Assert.Equal(0, Total()); }
            else if (passed) { ones++; Assert.Equal(0, Total()); }
            else Assert.InRange(Total() - before, 2, 6);
        }
        Assert.True(ones > 0 && banks > 0);
    }

    /// <summary>With "Best total not over" raised to 25, a hit that lands on 22 to 25 does not put the player out.</summary>
    [Fact]
    public void A_raised_best_total_is_the_one_that_puts_a_player_out()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "blackjack-25.json")));
        var between = 0;
        for (var seed = 1; seed <= 200; seed++)
        {
            var state = TestKit.Start(game, 2, (ulong)seed);
            var player = state.RootElement.GetProperty("current").GetString()!;
            while (state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object && state.RootElement.GetProperty("current").GetString() == player)
            {
                var hit = GameEngine.GetLegalActions(game, state.RootElement, player).First(a => a.Label == "Hit");
                state = GameEngine.Apply(game, state.RootElement, player, JsonSerializer.SerializeToElement(new { type = hit.Type, @params = hit.Params })).NewState!;
                var me = GameEngine.Project(game, state.RootElement, player).RootElement.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == player);
                var total = me.GetProperty("vars").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "total").GetProperty("value").GetInt32();
                var done = state.RootElement.GetProperty("vars").GetProperty("p").GetProperty(player).GetProperty("done").GetBoolean();
                Assert.Equal(total > 25, done);
                if (total is > 21 and <= 25) between++;
            }
        }
        Assert.True(between > 0);
    }

    /// <summary>Tiles onto a board: only empty spaces are offered, and a tile scores one for each of its owner's tiles orthogonally next to it.</summary>
    [Fact]
    public void A_tile_scores_for_its_owners_tiles_next_to_it()
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), "neighbours.json")));
        var state = TestKit.Start(game, 2, 1);
        var first = state.RootElement.GetProperty("current").GetString()!;
        // Player one: a corner, beside it, then below the second (touches one, not the corner). Player two plays far off.
        foreach (var space in new[] { "0,0", "4,4", "0,1", "4,2", "1,1", "2,4" })
        {
            var current = state.RootElement.GetProperty("current").GetString()!;
            var pick = GameEngine.GetLegalActions(game, state.RootElement, current).First(a => a.Params["to"].ToString()!.EndsWith(space));
            state = GameEngine.Apply(game, state.RootElement, current, JsonSerializer.SerializeToElement(new { type = pick.Type, @params = pick.Params })).NewState!;
        }
        Assert.Equal(2, state.RootElement.GetProperty("vars").GetProperty("p").GetProperty(first).GetProperty("Score").GetInt32());
        var mover = state.RootElement.GetProperty("current").GetString()!;
        Assert.Equal(19, GameEngine.GetLegalActions(game, state.RootElement, mover).Select(a => a.Params["to"].ToString()).Distinct().Count());
    }

    /// <summary>Random play of the two-step turns: an action in the second step ends the turn, and a finished player is never to act.</summary>
    [Theory]
    [InlineData("turns-tricks")]
    [InlineData("turns-finish")]
    public void A_turn_in_two_steps_neither_sticks_nor_repeats(string name)
    {
        var game = TestKit.Compile(File.ReadAllText(Path.Combine(Dir(), name + ".json")));
        for (var seed = 1; seed <= 50; seed++)
        {
            var random = new Random(seed);
            var state = TestKit.Start(game, game.MaxPlayers, (ulong)seed);
            for (var moves = 0; state.RootElement.GetProperty("result").ValueKind != JsonValueKind.Object; moves++)
            {
                Assert.True(moves < 2000, "the game did not end");
                var before = state.RootElement;
                var current = before.GetProperty("current").GetString()!;
                if (before.GetProperty("vars").GetProperty("p").GetProperty(current).TryGetProperty("done", out var done)) Assert.False(done.GetBoolean(), "a finished player is to act");
                var legal = GameEngine.GetLegalActions(game, before, current);
                var pick = legal[random.Next(legal.Count)];
                var result = GameEngine.Apply(game, before, current, JsonSerializer.SerializeToElement(new { type = pick.Type, @params = pick.Params }));
                Assert.Null(result.Rejection);
                state = result.NewState!;
                if (before.GetProperty("phase").GetString() != "play" && !result.GameOver) Assert.Equal("play", state.RootElement.GetProperty("phase").GetString());
                // The trick game's one first-step move is a card played: the second step follows, whoever takes the trick.
                if (name == "turns-tricks" && before.GetProperty("phase").GetString() == "play" && !result.GameOver) Assert.NotEqual("play", state.RootElement.GetProperty("phase").GetString());
            }
        }
    }
}
