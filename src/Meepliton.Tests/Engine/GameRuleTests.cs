using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Targeted rule tests for the card examples, driven through Apply on edited states.</summary>
public class GameRuleTests
{
    private static CompiledGame Euchre => Example("euchre");
    private static CompiledGame Eights => Example("crazy-eights");

    // Euchre component ids: spades c1-c6, hearts c7-c12, diamonds c13-c18, clubs c19-c24, ranks 9 10 J Q K A.

    private static JsonDocument EuchrePlay(string trump, string maker, string[] p1, string[] p2, string[] p3, string[] p4,
        Action<System.Text.Json.Nodes.JsonObject>? extra = null) =>
        Edit(GameEngine.CreateInitialState(Euchre, Players(4), 3), s =>
        {
            Arrange(s, "deck", ("hand|p1", p1), ("hand|p2", p2), ("hand|p3", p3), ("hand|p4", p4));
            s["phase"] = "play";
            s["current"] = "p1";
            SetGlobal(s, "trump", trump);
            SetGlobal(s, "maker", maker);
            SetGlobal(s, "dealer", "p4");
            SetGlobal(s, "led", "");
            foreach (var p in new[] { "p1", "p2", "p3", "p4" })
            {
                SetPlayerVar(s, p, "tricks", 0);
                SetPlayerVar(s, p, "score", 0);
            }
            extra?.Invoke(s);
        });

    [Fact]
    public void Left_bower_must_follow_trump_and_beats_the_ace_of_trump()
    {
        // Trump hearts: J of diamonds (c15) is the left bower and counts as a heart.
        var state = EuchrePlay("hearts", "p1", ["c12", "c13"], ["c15", "c19"], ["c1", "c2"], ["c20", "c21"]);
        Assert.True(Do(Euchre, ref state, "p1", "playCard", new { card = "c12" }).Accepted); // A of hearts leads

        var reject = Do(Euchre, ref state, "p2", "playCard", new { card = "c19" });         // holds a "heart": must follow
        Assert.False(reject.Accepted);
        Assert.Contains("follow", reject.Rejection);

        Assert.True(Do(Euchre, ref state, "p2", "playCard", new { card = "c15" }).Accepted);
        Assert.True(Do(Euchre, ref state, "p3", "playCard", new { card = "c1" }).Accepted);
        Assert.True(Do(Euchre, ref state, "p4", "playCard", new { card = "c20" }).Accepted);

        Assert.Equal(1, PlayerVar(state, "p2", "tricks").GetInt32());
        Assert.Equal(0, PlayerVar(state, "p1", "tricks").GetInt32());
        Assert.Equal("p2", Current(state));
    }

    [Fact]
    public void Right_bower_beats_left_bower_and_trump_beats_the_led_suit()
    {
        var state = EuchrePlay("hearts", "p1", ["c13", "c14"], ["c9", "c19"], ["c15", "c2"], ["c12", "c21"]);
        // p1 leads 9 of diamonds; p2 plays the right bower (J hearts) as trump; p3 the left bower; p4 the ace of hearts.
        Assert.True(Do(Euchre, ref state, "p1", "playCard", new { card = "c13" }).Accepted);
        Assert.True(Do(Euchre, ref state, "p2", "playCard", new { card = "c9" }).Accepted);
        Assert.True(Do(Euchre, ref state, "p3", "playCard", new { card = "c15" }).Accepted);
        Assert.True(Do(Euchre, ref state, "p4", "playCard", new { card = "c12" }).Accepted);
        Assert.Equal("p2", Current(state));
    }

    [Fact]
    public void Must_follow_the_led_suit_but_may_discard_when_void()
    {
        var state = EuchrePlay("spades", "p1", ["c19", "c20"], ["c7", "c22"], ["c2", "c3"], ["c4", "c5"]);
        Assert.True(Do(Euchre, ref state, "p1", "playCard", new { card = "c19" }).Accepted); // clubs led
        Assert.False(Do(Euchre, ref state, "p2", "playCard", new { card = "c7" }).Accepted);  // has c22 (a club)
        Assert.True(Do(Euchre, ref state, "p2", "playCard", new { card = "c22" }).Accepted);
        Assert.True(Do(Euchre, ref state, "p3", "playCard", new { card = "c2" }).Accepted);   // void in clubs: anything goes
    }

    [Theory]
    [InlineData(2, 1, 0, 1, 0, 1, 0)]   // makers take 3 tricks: 1 point each for p1 and p3
    [InlineData(4, 0, 0, 2, 0, 2, 0)]   // makers take all 5: 2 points
    [InlineData(0, 2, 1, 0, 2, 0, 2)]   // makers take 2: euchred, defenders score 2
    public void Hand_scoring_covers_march_made_and_euchre(int p1Tricks, int p2Tricks, int p4Tricks, int p1Score, int p2Score, int p3Score, int p4Score)
    {
        // p1 (maker, team 0) wins the last trick with the ace of trump; p3's tricks complete the makers' count.
        var p3Tricks = p1Tricks == 4 ? 0 : p1Tricks == 2 ? 0 : 1;
        var state = EuchrePlay("spades", "p1", ["c6"], ["c1"], ["c2"], ["c7"], s =>
        {
            SetPlayerVar(s, "p1", "tricks", p1Tricks);
            SetPlayerVar(s, "p2", "tricks", p2Tricks);
            SetPlayerVar(s, "p3", "tricks", p3Tricks);
            SetPlayerVar(s, "p4", "tricks", p4Tricks);
        });
        foreach (var (p, c) in new[] { ("p1", "c6"), ("p2", "c1"), ("p3", "c2"), ("p4", "c7") })
            Assert.True(Do(Euchre, ref state, p, "playCard", new { card = c }).Accepted);

        Assert.Equal(p1Score, PlayerVar(state, "p1", "score").GetInt32());
        Assert.Equal(p2Score, PlayerVar(state, "p2", "score").GetInt32());
        Assert.Equal(p3Score, PlayerVar(state, "p3", "score").GetInt32());
        Assert.Equal(p4Score, PlayerVar(state, "p4", "score").GetInt32());
        Assert.Equal("bid1", Phase(state));                       // a new hand was dealt
        Assert.Equal("p1", GlobalVar(state, "dealer").GetString()); // and the deal moved left
        Assert.Equal(5, Zone(state, "hand|p2").Length);
    }

    [Fact]
    public void First_team_to_ten_wins_and_both_partners_are_winners()
    {
        var state = EuchrePlay("spades", "p1", ["c6"], ["c1"], ["c2"], ["c7"], s =>
        {
            SetPlayerVar(s, "p1", "tricks", 2);
            SetPlayerVar(s, "p2", "tricks", 1);
            SetPlayerVar(s, "p4", "tricks", 1);
            SetPlayerVar(s, "p1", "score", 9);
            SetPlayerVar(s, "p3", "score", 9);
        });
        ApplyResult? last = null;
        foreach (var (p, c) in new[] { ("p1", "c6"), ("p2", "c1"), ("p3", "c2"), ("p4", "c7") })
            last = Do(Euchre, ref state, p, "playCard", new { card = c });
        Assert.True(last!.GameOver);
        Assert.Equal(new[] { "p1", "p3" }, last.Winners.OrderBy(x => x));
        Assert.Empty(GameEngine.GetLegalActions(Euchre, state.RootElement, "p1"));
        Assert.Contains("over", Do(Euchre, ref state, "p1", "playCard", new { card = "c6" }).Rejection);
    }

    [Fact]
    public void All_four_passing_twice_redeals_and_rotates_the_dealer()
    {
        var state = GameEngine.CreateInitialState(Euchre, Players(4), 21);
        var dealer = GlobalVar(state, "dealer").GetString()!;
        var firstBidder = Current(state);
        Assert.Equal("bid1", Phase(state));
        for (var i = 0; i < 4; i++) Assert.True(Do(Euchre, ref state, Current(state), "pass").Accepted);
        Assert.Equal("bid2", Phase(state));
        Assert.Equal(firstBidder, Current(state));
        for (var i = 0; i < 4; i++) Assert.True(Do(Euchre, ref state, Current(state), "pass").Accepted);
        Assert.Equal("bid1", Phase(state));
        var seats = Players(4).Select(p => p.Id).ToList();
        Assert.Equal(seats[(seats.IndexOf(dealer) + 1) % 4], GlobalVar(state, "dealer").GetString());
        Assert.Equal(5, Zone(state, "hand|p3").Length);
    }

    [Fact]
    public void Ordering_up_gives_the_dealer_the_card_and_asks_them_to_discard_one()
    {
        var state = GameEngine.CreateInitialState(Euchre, Players(4), 21);
        var dealer = GlobalVar(state, "dealer").GetString()!;
        var upcard = Zone(state, "upcard").Single();
        Assert.True(Do(Euchre, ref state, Current(state), "orderUp").Accepted);
        Assert.Equal("play", Phase(state));
        Assert.Equal(6, Zone(state, $"hand|{dealer}").Length);
        Assert.Contains(upcard, Zone(state, $"hand|{dealer}"));
        var asked = GameEngine.Project(Euchre, state.RootElement, dealer).RootElement.GetProperty("prompts")[0];
        Assert.Equal(6, asked.GetProperty("choices").GetArrayLength());
        Assert.False(Do(Euchre, ref state, Current(state), "playCard", new { card = Zone(state, $"hand|{Current(state)}")[0] }).Accepted); // the table waits for the discard
        var discard = Zone(state, $"hand|{dealer}")[0];
        Assert.True(Do(Euchre, ref state, dealer, "$answer", new { prompt = asked.GetProperty("id").GetString(), picked = discard }).Accepted);
        Assert.Equal("play", Phase(state));
        Assert.Equal(5, Zone(state, $"hand|{dealer}").Length);
        Assert.Contains(discard, Zone(state, "buried"));
    }

    [Fact]
    public void Second_round_trump_cannot_be_the_turned_down_suit()
    {
        var state = GameEngine.CreateInitialState(Euchre, Players(4), 21);
        var turned = GlobalVar(state, "turned").GetString()!;
        for (var i = 0; i < 4; i++) Do(Euchre, ref state, Current(state), "pass");
        var legal = GameEngine.GetLegalActions(Euchre, state.RootElement, Current(state));
        var suits = legal.Where(a => a.Type == "nameTrump").Select(a => a.Params["suit"].GetString()).ToList();
        Assert.Equal(3, suits.Count);
        Assert.DoesNotContain(turned, suits);
        Assert.False(Do(Euchre, ref state, Current(state), "nameTrump", new { suit = turned }).Accepted);
    }

    // Crazy Eights component ids: clubs c1-c13, diamonds c14-c26, hearts c27-c39, spades c40-c52; ranks A 2..10 J Q K.

    private static JsonDocument EightsState(string[] p1, string[] p2, string[] discard, string suit, params string[] deck) =>
        Edit(GameEngine.CreateInitialState(Eights, Players(2), 5), s =>
        {
            // Every other card goes into p2's hand so that the deck holds exactly what the test says.
            Arrange(s, "hand|p2", ("hand|p1", p1), ("hand|p2", p2), ("discard", discard), ("deck", deck));
            s["current"] = "p1";
            SetGlobal(s, "activeSuit", suit);
        });

    [Fact]
    public void An_eight_is_wild_and_sets_the_suit()
    {
        var state = EightsState(["c8", "c1"], ["c3", "c30"], ["c2"], "clubs");
        Assert.False(Do(Eights, ref state, "p1", "playCard", new { card = "c8" }).Accepted); // eights use playEight
        Assert.False(Do(Eights, ref state, "p1", "playEight", new { card = "c8", suit = "stars" }).Accepted);
        Assert.False(Do(Eights, ref state, "p1", "playEight", new { card = "c1", suit = "hearts" }).Accepted);

        Assert.True(Do(Eights, ref state, "p1", "playEight", new { card = "c8", suit = "hearts" }).Accepted);
        Assert.Equal("hearts", GlobalVar(state, "activeSuit").GetString());
        Assert.Equal("c8", Zone(state, "discard").Last());
        Assert.Equal("p2", Current(state));

        // The named suit now decides what p2 can play: c30 (4 of hearts) fits, c3 (3 of clubs) does not.
        Assert.False(Do(Eights, ref state, "p2", "playCard", new { card = "c3" }).Accepted);
        Assert.True(Do(Eights, ref state, "p2", "playCard", new { card = "c30" }).Accepted);
    }

    [Fact]
    public void Matching_by_rank_changes_the_suit()
    {
        var state = EightsState(["c15", "c1"], ["c3"], ["c2"], "clubs");   // 2 of diamonds on the 2 of clubs
        Assert.True(Do(Eights, ref state, "p1", "playCard", new { card = "c15" }).Accepted);
        Assert.Equal("diamonds", GlobalVar(state, "activeSuit").GetString());
    }

    [Fact]
    public void Drawing_is_only_allowed_without_a_playable_card_and_ends_the_turn()
    {
        var state = EightsState(["c1", "c20"], ["c3"], ["c2"], "clubs", "c10", "c11");
        Assert.Contains("can play", Do(Eights, ref state, "p1", "draw").Rejection);   // c1 (A of clubs) is playable
        state = EightsState(["c20", "c21"], ["c3"], ["c2"], "clubs", "c10", "c11"); // c21 is an 8: playable
        Assert.False(Do(Eights, ref state, "p1", "draw").Accepted);

        state = EightsState(["c20", "c22"], ["c3"], ["c2"], "clubs", "c10", "c11");  // 7 and 9 of diamonds
        Assert.True(Do(Eights, ref state, "p1", "draw").Accepted);
        Assert.Equal(3, Zone(state, "hand|p1").Length);
        Assert.Equal("c11", Zone(state, "hand|p1").Last());
        Assert.Equal("p2", Current(state));
    }

    [Fact]
    public void The_discard_pile_is_reshuffled_when_the_deck_runs_out()
    {
        var state = EightsState(["c20", "c22"], ["c3"], ["c5", "c6", "c4"], "clubs");   // deck empty, top is the 4 of clubs
        Assert.True(Do(Eights, ref state, "p1", "draw").Accepted);
        Assert.Equal(new[] { "c4" }, Zone(state, "discard"));
        Assert.Equal(3, Zone(state, "hand|p1").Length);
        Assert.Single(Zone(state, "deck"));
        Assert.Contains("shuffled", state.RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()).Last(x => x!.Contains("shuffled")));
    }

    [Fact]
    public void With_nothing_to_draw_pass_becomes_legal()
    {
        var state = EightsState(["c20", "c22"], ["c3"], ["c4"], "clubs");
        var types = GameEngine.GetLegalActions(Eights, state.RootElement, "p1").Select(a => a.Type).ToList();
        Assert.Equal(new[] { "pass" }, types);
        Assert.False(Do(Eights, ref state, "p1", "draw").Accepted);
        Assert.True(Do(Eights, ref state, "p1", "pass").Accepted);
        Assert.Equal("p2", Current(state));
    }

    [Fact]
    public void First_empty_hand_wins()
    {
        var state = EightsState(["c1"], ["c3"], ["c2"], "clubs");
        var result = Do(Eights, ref state, "p1", "playCard", new { card = "c1" });
        Assert.True(result.GameOver);
        Assert.Equal(new[] { "p1" }, result.Winners);
    }

    [Fact]
    public void The_starter_is_never_an_eight_and_hands_are_dealt_by_player_count()
    {
        for (ulong seed = 1; seed <= 60; seed++)
        {
            using var s2 = GameEngine.CreateInitialState(Eights, Players(2), seed);
            Assert.Equal(7, Zone(s2, "hand|p1").Length);
            var top = Zone(s2, "discard").Single();
            Assert.NotEqual(7, (int.Parse(top[1..]) - 1) % 13);   // rank index 7 is the eight
            using var s4 = GameEngine.CreateInitialState(Eights, Players(4), seed);
            Assert.Equal(5, Zone(s4, "hand|p4").Length);
        }
    }
}
