using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Blackjack written in the format as it stands (<c>Fixtures/blackjack.json</c>; a test fixture, not a bundled example): one to
/// five players, any number of decks, a dealer who is a place and rules and not a seat, a card face down, a turn that does not
/// pass on every move, players who are done for the round, an Ace worth 1 or 11, and several winners judged against the dealer.
/// Each hand below is dealt from a deck stacked in the order given.
/// </summary>
public class BlackjackTests
{
    private static string Json([CallerFilePath] string here = "") =>
        File.ReadAllText(Path.Combine(Path.GetDirectoryName(here)!, "Fixtures", "blackjack.json"));

    /// <summary>The id of a card in a game with one deck: rank 1 (Ace) to 13 (King); suit 0 clubs, 1 diamonds, 2 hearts, 3 spades.</summary>
    private static string C(int rank, int suit = 0) => $"c{suit * 13 + rank}";

    /// <summary>The game with the shuffle replaced by a stacked deck: the cards come off in the order given (each player's two, the dealer's hole card, the dealer's up card, then every draw).</summary>
    private static CompiledGame Stacked(JsonObject definition, params string[] draws)
    {
        var deal = definition["procedures"]![0]!;
        var stack = "foreach (id in [" + string.Join(", ", draws.Reverse().Select(d => $"\"{d}\"")) + "]) { move(id, deck); }";
        deal["body"] = deal["body"]!.GetValue<string>().Replace("shuffle(deck);", stack);
        return Compile(definition);
    }

    private static CompiledGame Stacked(params string[] draws) => Stacked(JsonNode.Parse(Json())!.AsObject(), draws);

    private static JsonElement View(CompiledGame game, JsonDocument state, string player) => GameEngine.Project(game, state.RootElement, player).RootElement;

    private static string[] Winners(JsonDocument state) =>
        state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray();

    private static bool Over(JsonDocument state) => state.RootElement.GetProperty("result").ValueKind == JsonValueKind.Object;

    private static JsonElement Shown(JsonElement vars, string id) =>
        vars.EnumerateArray().Single(v => v.GetProperty("id").GetString() == id).GetProperty("value");

    private static int Total(CompiledGame game, JsonDocument state, string player) =>
        Shown(View(game, state, player).GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == player).GetProperty("vars"), "total").GetInt32();

    private static int DealerTotal(CompiledGame game, JsonDocument state, string viewer) => Shown(View(game, state, viewer).GetProperty("globals"), "dealerTotal").GetInt32();

    private static string[] Legal(CompiledGame game, JsonDocument state, string player) =>
        GameEngine.GetLegalActions(game, state.RootElement, player).Select(a => a.Type).ToArray();

    [Fact]
    public void The_definition_is_valid_with_no_warnings()
    {
        Assert.Empty(Validate(Json()).Diagnostics);
    }

    [Fact]
    public void A_player_who_goes_over_21_is_out_and_the_turn_passes_without_ending_on_a_hit_that_does_not()
    {
        // p1: 10 6, p2: 10 9, dealer: 9 down, 7 up. p1 draws 3 (19, still in), then K (bust). The dealer draws 2 for 18.
        var game = Stacked(C(10), C(6), C(10, 1), C(9, 1), C(9), C(7), C(3), C(13), C(2));
        var state = Start(game, 2);
        Assert.Equal("play", Phase(state));
        Assert.Equal(["hit", "stand"], Legal(game, state, "p1"));
        Assert.Empty(Legal(game, state, "p2"));

        Assert.True(Do(game, ref state, "p1", "hit").Accepted);
        Assert.Equal(19, Total(game, state, "p1"));
        Assert.Equal("p1", Current(state)); // a hit does not end the turn

        Assert.True(Do(game, ref state, "p1", "hit").Accepted);
        Assert.Equal(29, Total(game, state, "p1"));
        Assert.True(PlayerVar(state, "p1", "done").GetBoolean());
        Assert.Equal("p2", Current(state));
        Assert.Empty(Legal(game, state, "p1"));
        Assert.Equal("It's not your turn.", Do(game, ref state, "p1", "hit").Rejection);

        Assert.True(Do(game, ref state, "p2", "stand").Accepted);
        Assert.True(Over(state));
        Assert.Equal(18, DealerTotal(game, state, "p1"));
        Assert.Equal(["p2"], Winners(state)); // 19 beats 18; the bust hand does not win
    }

    [Fact]
    public void When_the_dealer_goes_over_21_everyone_still_in_wins()
    {
        // p1: 10 2, p2: 9 4, p3: 10 6 then a 10 (bust). Dealer: 10 down, 6 up, then draws a King.
        var game = Stacked(C(10), C(2), C(9), C(4), C(10, 1), C(6, 1), C(10, 2), C(6), C(10, 3), C(13));
        var state = Start(game, 3);
        Assert.True(Do(game, ref state, "p1", "stand").Accepted);
        Assert.True(Do(game, ref state, "p2", "stand").Accepted);
        Assert.True(Do(game, ref state, "p3", "hit").Accepted);
        Assert.True(Over(state));
        Assert.Equal(26, DealerTotal(game, state, "p1"));
        Assert.Equal(["p1", "p2"], Winners(state));
    }

    [Fact]
    public void A_total_equal_to_the_dealers_does_not_win()
    {
        // p1: 10 8. Dealer: K down, 8 up: 18 each.
        var game = Stacked(C(10), C(8), C(13), C(8, 1));
        var state = Start(game, 1);
        Assert.True(Do(game, ref state, "p1", "stand").Accepted);
        Assert.True(Over(state));
        Assert.Equal(18, DealerTotal(game, state, "p1"));
        Assert.Empty(Winners(state));
    }

    [Fact]
    public void A_two_card_21_ends_that_players_turn_before_it_starts()
    {
        // p1: A K (21). p2: 5 6. Dealer: 10 down, 9 up.
        var game = Stacked(C(1), C(13), C(5), C(6), C(10), C(9));
        var state = Start(game, 2);
        Assert.Equal(21, Total(game, state, "p1"));
        Assert.True(PlayerVar(state, "p1", "done").GetBoolean());
        Assert.Equal("p2", Current(state));
        Assert.Empty(Legal(game, state, "p1"));
        Assert.True(Do(game, ref state, "p2", "stand").Accepted);
        Assert.Equal(["p1"], Winners(state));

        // Alone at the table there is nobody left to act once the cards are dealt: the dealer plays at once.
        var alone = Start(Stacked(C(1), C(13), C(10), C(9)), 1);
        Assert.True(Over(alone));
        Assert.Equal(["p1"], Winners(alone));
    }

    [Fact]
    public void An_ace_counts_11_until_that_would_go_over_21_and_then_1()
    {
        // p1: A 6 (soft 17), draws 9 (16, the ace now 1), draws 5 (21). Dealer: 10 down, 8 up.
        var game = Stacked(C(1), C(6), C(10), C(8), C(9), C(5));
        var state = Start(game, 1);
        Assert.Equal(17, Total(game, state, "p1"));
        Assert.True(Do(game, ref state, "p1", "hit").Accepted);
        Assert.Equal(16, Total(game, state, "p1"));
        Assert.False(PlayerVar(state, "p1", "done").GetBoolean());
        Assert.Equal("p1", Current(state));
        Assert.True(Do(game, ref state, "p1", "hit").Accepted);
        Assert.True(Over(state)); // 21: done without standing
        Assert.Equal(21, Total(game, state, "p1"));
        Assert.Equal(["p1"], Winners(state));
    }

    [Fact]
    public void The_dealer_stands_on_a_soft_17_and_draws_to_a_hard_one()
    {
        // p1: 10 8. Dealer: A down, 6 up (soft 17): no draw, and 18 wins.
        var soft = Stacked(C(10), C(8), C(1), C(6), C(2));
        var state = Start(soft, 1);
        Assert.True(Do(soft, ref state, "p1", "stand").Accepted);
        Assert.Equal(17, DealerTotal(soft, state, "p1"));
        Assert.Equal(["p1"], Winners(state));

        // Dealer: A down, 5 up (soft 16), draws 10 (hard 16), draws 3 (19): 18 loses.
        var hard = Stacked(C(10), C(8), C(1), C(5), C(10, 1), C(3));
        state = Start(hard, 1);
        Assert.True(Do(hard, ref state, "p1", "stand").Accepted);
        Assert.Equal(19, DealerTotal(hard, state, "p1"));
        Assert.Equal(4, Zone(state, "dealer").Length);
        Assert.Empty(Winners(state));
    }

    [Fact]
    public void The_hole_card_is_neither_shown_nor_to_be_worked_out_until_the_dealer_turns_it_up()
    {
        // p1: 10 6, p2: 10 9. Dealer: 9 of clubs down, 7 up.
        var game = Stacked(C(10), C(6), C(10, 1), C(9, 1), C(9), C(7), C(2));
        var state = Start(game, 2);
        var hole = C(9);
        Assert.Equal([hole, C(7)], Zone(state, "dealer"));
        foreach (var viewer in new[] { "p1", "p2" })
        {
            var view = View(game, state, viewer);
            var dealer = view.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "dealer");
            Assert.Equal(2, dealer.GetProperty("count").GetInt32());                          // that there is a second card is public
            Assert.Equal(C(7), Assert.Single(dealer.GetProperty("cards").EnumerateArray()).GetProperty("id").GetString());
            Assert.Equal("?", Shown(view.GetProperty("globals"), "dealerTotal").GetString());  // not 16, nor the 7 that shows
            var whole = view.GetRawText();
            Assert.DoesNotContain($"\"{hole}\"", whole);
            Assert.DoesNotContain("9 clubs", whole);
            Assert.False(view.TryGetProperty("watched", out _));
        }
        // What is sent does not depend on which card lies face down: with a different hole card every view is the same, byte for byte.
        var other = Stacked(C(10), C(6), C(10, 1), C(9, 1), C(4, 2), C(7), C(2));
        var otherState = Start(other, 2);
        Assert.Equal(View(game, state, "p1").GetRawText(), View(other, otherState, "p1").GetRawText());
        Assert.Equal(View(game, state, "p2").GetRawText(), View(other, otherState, "p2").GetRawText());

        Assert.True(Do(game, ref state, "p1", "stand").Accepted);
        Assert.DoesNotContain($"\"{hole}\"", View(game, state, "p2").GetRawText()); // still down while p2 plays
        Assert.True(Do(game, ref state, "p2", "stand").Accepted);
        var after = View(game, state, "p1");
        Assert.Contains($"\"{hole}\"", after.GetRawText());
        Assert.Equal(18, Shown(after.GetProperty("globals"), "dealerTotal").GetInt32());     // 9 + 7, then the 2 it drew
    }

    // ---- many decks (4d) ----

    private static CompiledGame WithDecks(int decks)
    {
        using var definition = JsonDocument.Parse(Json());
        using var options = JsonDocument.Parse($$"""{ "decks": {{decks}} }""");
        var merged = GameEngine.Merge(definition.RootElement, [], options.RootElement);
        Assert.NotNull(merged.Definition);
        return GameEngine.Compile(merged.Definition!.RootElement);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(6)]
    [InlineData(8)]
    public void Any_number_of_decks_is_one_pile_of_distinct_cards(int decks)
    {
        var game = WithDecks(decks);
        var state = Start(game, 5, seed: 11);
        var all = Zone(state, "deck").Concat(Zone(state, "dealer")).Concat(Enumerable.Range(1, 5).SelectMany(i => Zone(state, $"hand|p{i}"))).ToArray();
        Assert.Equal(52 * decks, all.Length);
        Assert.Equal(all.Length, all.Distinct().Count());
        Assert.NotEqual(Enumerable.Range(1, 12).Select(i => $"c{52 * decks - 12 + i}"), Zone(state, "deck").TakeLast(12)); // shuffled together

        // The stored state stays far inside its limit (512 KB), and a viewer is sent the count of the deck and none of its cards.
        Assert.True(state.RootElement.GetRawText().Length < 64_000, $"state is {state.RootElement.GetRawText().Length} bytes");
        var view = View(game, state, "p1");
        var deck = view.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "deck");
        Assert.Equal(52 * decks - 12, deck.GetProperty("count").GetInt32());
        Assert.Equal(JsonValueKind.Null, deck.GetProperty("cards").ValueKind);

        var report = GameEngine.Simulate(game, 5, 20, 3, CancellationToken.None);
        Assert.Equal(20, report.Completed);
        Assert.Empty(report.RuleErrors);
    }

    // ---- a new round (4e) ----

    [Fact]
    public void A_new_round_gathers_every_card_shuffles_and_deals_again()
    {
        // The same game played round after round: the result is a stop where anyone may ask for the next hand.
        var definition = JsonNode.Parse(Json())!.AsObject();
        var result = definition["phases"]![3]!.AsObject();
        result.Remove("rules");
        result["active"] = "all";
        result["actions"] = new JsonArray("again");
        definition["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "again", "label": "Deal again", "effect": "goto(\"deal\");" }"""));
        var game = Compile(definition);

        var state = Start(game, 3, seed: 5);
        for (var round = 0; round < 4; round++)
        {
            while (Phase(state) == "play") Assert.True(Do(game, ref state, Current(state), Total(game, state, Current(state)) < 15 ? "hit" : "stand").Accepted);
            Assert.Equal("result", Phase(state));
            var before = Zone(state, "deck");
            Assert.True(Do(game, ref state, "p2", "again").Accepted);

            var hands = Enumerable.Range(1, 3).Select(i => Zone(state, $"hand|p{i}")).ToArray();
            Assert.All(hands, h => Assert.Equal(2, h.Length));
            Assert.Equal(2, Zone(state, "dealer").Length);
            var all = Zone(state, "deck").Concat(Zone(state, "dealer")).Concat(hands.SelectMany(h => h)).ToArray();
            Assert.Equal(52, all.Distinct().Count());
            Assert.NotEqual(before, Zone(state, "deck").Take(before.Length)); // shuffled, not stacked back in the old order
            // Nobody is done unless they were dealt 21, the turn is with the first player still in, and one dealer card is down again.
            foreach (var i in Enumerable.Range(1, 3))
                Assert.Equal(Total(game, state, $"p{i}") == 21, PlayerVar(state, $"p{i}", "done").GetBoolean());
            if (Phase(state) == "play") Assert.Equal(Enumerable.Range(1, 3).Select(i => $"p{i}").First(p => !PlayerVar(state, p, "done").GetBoolean()), Current(state));
            if (Phase(state) == "play")
                Assert.Single(View(game, state, "p1").GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "dealer").GetProperty("cards").EnumerateArray());
        }
    }
}
