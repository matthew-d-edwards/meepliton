using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Three things Blackjack asked for, shown on games that are not Blackjack: something that acts by itself until a condition
/// holds (a standing rule), several winners judged against a reference value (<c>endGame</c> with a filtered list), and a
/// piece whose worth depends on the rest (<c>sum</c> with a limit).
/// </summary>
public class RepeatWinnersBestTotalTests
{
    // ---- acting by itself until a condition holds ----

    private const string Market = """
        "components": [ { "id": "goods", "zone": "stock", "count": 12 } ],
        "zones": [ { "id": "stock", "visibility": "hidden" }, { "id": "market" }, { "id": "hand", "scope": "player" } ],
        "phases": [ { "id": "main", "actions": ["buy", "buyAll"] } ],
        "actions": [ { "id": "buy", "effect": "move(last(market), me.hand);" },
                     { "id": "buyAll", "effect": "move(market, me.hand);" } ],
        "rules": [ { "id": "refill", "on": "always", "if": "count(market) < 5 and count(stock) > 0", "do": "move(last(stock), market);" } ]
        """;

    [Fact]
    public void A_standing_rule_repeats_by_itself_until_its_condition_no_longer_holds()
    {
        var game = Game(Market, 1, 2);
        var state = Start(game, 1);
        Assert.Equal(5, Zone(state, "market").Length);          // filled before anyone moved
        Assert.True(Do(game, ref state, "p1", "buy").Accepted);
        Assert.Equal(5, Zone(state, "market").Length);          // one taken, one put back
        Assert.True(Do(game, ref state, "p1", "buyAll").Accepted);
        Assert.Equal(5, Zone(state, "market").Length);          // five taken, five put back
        Assert.True(Do(game, ref state, "p1", "buyAll").Accepted);
        Assert.Equal(1, Zone(state, "market").Length);          // it stops when the stock runs out
        Assert.Empty(Zone(state, "stock"));
    }

    [Fact]
    public void A_standing_rule_that_never_stops_is_stopped_by_the_limit()
    {
        // The rule puts back what it took, so its condition never becomes false: 50 firings, and the game cannot be set up.
        var game = Game(Market.Replace("\"do\": \"move(last(stock), market);\"", "\"do\": \"move(last(stock), market); move(last(market), stock);\""), 1, 2);
        var error = Assert.Throws<InvalidOperationException>(() => Start(game, 1));
        Assert.Contains("standing rules fired more than 50 times in one action", error.Message);
    }

    // ---- several winners, judged against a reference value ----

    private const string Target = """
        "vars": [ { "id": "score", "scope": "player", "initial": 0 }, { "id": "bar", "initial": 3 } ],
        "phases": [ { "id": "main", "active": "all", "actions": ["gain", "stop"] } ],
        "actions": [ { "id": "gain", "effect": "me.score += 2;" },
                     { "id": "stop", "effect": "endGame(filter(players, p => p.score > bar));" } ]
        """;

    [Fact]
    public void Everyone_who_beats_a_reference_value_wins_and_nobody_does_when_nobody_beats_it()
    {
        var game = Game(Target, 3, 3);
        var state = Start(game, 3);
        foreach (var p in new[] { "p1", "p1", "p3", "p3", "p2" }) Assert.True(Do(game, ref state, p, "gain").Accepted);
        Assert.True(Do(game, ref state, "p2", "stop").Accepted);
        Assert.Equal(["p1", "p3"], state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()));

        state = Start(game, 3);
        Assert.True(Do(game, ref state, "p2", "stop").Accepted);
        Assert.Empty(state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray());
    }

    // ---- a piece whose worth depends on the rest ----

    [Theory]
    [InlineData("sum([1, 13], c => c == 1 ? [1, 11] : min(c, 10), 21)", 21)]          // A K
    [InlineData("sum([1, 9, 5], c => c == 1 ? [1, 11] : min(c, 10), 21)", 15)]        // A 9 5: 11 would pass 21
    [InlineData("sum([1, 1, 9], c => c == 1 ? [1, 11] : min(c, 10), 21)", 21)]        // one ace 11, the other 1
    [InlineData("sum([1, 13, 12, 5], c => c == 1 ? [1, 11] : min(c, 10), 21)", 26)]   // every choice passes: the smallest
    [InlineData("sum([4, 0, 3], c => c == 0 ? range(1, 9) : c, 10)", 10)]             // a wild that is any of 1 to 9: it fills the gap to 10
    [InlineData("sum([4, 0, 0], c => c == 0 ? range(1, 9) : c, 30)", 22)]             // two wilds, a limit out of reach: the most there is
    [InlineData("sum([[2, 4], [3, 6]], x => x, 7)", 7)]                               // 4 + 3
    [InlineData("sum([5, [-3, 3]], x => x, 4)", 2)]                                   // a choice may take away
    [InlineData("sum([2, 3], x => x, 4)", 5)]                                         // no choices at all: just the total
    [InlineData("sum([], x => x, 4)", 0)]
    public void A_total_takes_for_each_item_the_number_that_brings_it_closest_to_the_limit_without_passing_it(string expr, long expected)
    {
        Assert.Equal(expected, Evaluate(expr).GetInt64());
    }

    [Fact]
    public void A_total_without_a_limit_still_needs_one_number_for_each_item()
    {
        Assert.Contains("sum() needs a number, not a list", EvaluationError("sum([1, 2], c => [1, 11])"));
        Assert.Contains("needs at least one", EvaluationError("sum([1, 2], c => filter([1], x => x > 5), 21)"));
    }

    [Fact]
    public void A_long_list_of_choices_stays_inside_the_step_limit()
    {
        // 400 pieces that are each 1 or 11, against a limit of 21: totals over the limit are dropped as they appear.
        Assert.Equal(400, Evaluate("sum(range(1, 400), c => [1, 11], 21)").GetInt64());
        Assert.Equal(21, Evaluate("sum(range(1, 11), c => [1, 11], 21)").GetInt64());
    }
}
