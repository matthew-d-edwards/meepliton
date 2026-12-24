using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The games Studio builds from Blank (<c>built.test.ts</c> pins them in <c>studio/__built__/</c>): the spec's card game is valid,
/// finishes, and does what each of its methods says.
/// </summary>
public class StudioGamesTests
{
    internal static string Dir([CallerFilePath] string here = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(here)!, "../../../apps/frontend/src/platform/designer/studio/__built__"));

    private static readonly string Json = File.ReadAllText(Path.Combine(Dir(), "coin-or-power.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioGamesTests() => _state = TestKit.Start(_game, 2, 1);

    [Fact]
    public void Fifty_random_games_of_each_player_count_finish()
    {
        Assert.DoesNotContain(TestKit.Validate(Json).Diagnostics, d => d.Severity == Diagnostic.Error);
        for (var players = 2; players <= 4; players++)
        {
            var r = GameEngine.Simulate(_game, players, 50, 1, CancellationToken.None);
            Assert.Empty(r.RuleErrors);
            Assert.Equal((50, 0, 0), (r.Completed, r.DeadEnds, r.LimitHits));
        }
    }

    private string Me => TestKit.Current(_state);

    /// <summary>A card of the pinned rows by its name; pieces are numbered in row order, <c>c1</c> first.</summary>
    private static string Card(string name)
    {
        var rows = JsonNode.Parse(Json)!["components"]![0]!["items"]!.AsArray().Select(r => r!["props"]!["name"]!.GetValue<string>()).ToList();
        return $"c{rows.IndexOf(name) + 1}";
    }

    private string Zone(string place) => place == "hand" ? $"hand|{Me}" : place;
    private int Coins(string player) => TestKit.PlayerVar(_state, player, "coinsThisTurn").GetInt32();
    private int Points(string player) => TestKit.PlayerVar(_state, player, "points").GetInt32();

    private void Hold(params string[] names) => _state = TestKit.Edit(_state, s =>
        TestKit.Arrange(s, "drawPile", ($"hand|{Me}", names.Select(Card).ToArray())));

    private string? Act(string type, string? card = null) =>
        TestKit.Do(_game, ref _state, Me, type, card is null ? null : new Dictionary<string, object> { ["this"] = Card(card) }).Rejection;

    [Fact]
    public void Spend_adds_the_cards_coins_and_discards_it()
    {
        Hold("Candle");
        Assert.Null(Act("spend", "Candle"));
        Assert.Equal(2, Coins(Me));
        Assert.Equal([Card("Candle")], TestKit.Zone(_state, "discard"));
        Assert.Empty(TestKit.Zone(_state, Zone("hand")));
    }

    [Fact]
    public void Play_with_too_few_coins_is_refused_and_changes_nothing()
    {
        Hold("Bell");
        var before = _state.RootElement.GetRawText();
        Assert.Equal("Needs more coins", Act("play", "Bell"));
        Assert.Equal(before, _state.RootElement.GetRawText());
    }

    [Fact]
    public void Play_pays_and_gains_points_or_draws()
    {
        Hold("Candle", "Jar", "Bell", "Gear");
        Act("spend", "Candle");
        Act("spend", "Jar");
        Assert.Null(Act("play", "Bell"));
        Assert.Equal((2, 3), (Points(Me), Coins(Me)));
        var pile = TestKit.Zone(_state, "drawPile").Length;
        Assert.Null(Act("play", "Gear"));
        Assert.Equal((2, 2), (Points(Me), Coins(Me)));
        Assert.Equal(pile - 1, TestKit.Zone(_state, "drawPile").Length);
        Assert.Single(TestKit.Zone(_state, Zone("hand")));
    }

    [Fact]
    public void End_turn_drops_the_coins_draws_and_passes_the_turn()
    {
        Hold("Candle", "Jar");
        Act("spend", "Candle");
        var (first, pile) = (Me, TestKit.Zone(_state, "drawPile").Length);
        Assert.Null(Act("endTurn"));
        Assert.Equal(0, Coins(first));
        Assert.Equal(2, TestKit.Zone(_state, $"hand|{first}").Length);
        Assert.Equal(pile - 1, TestKit.Zone(_state, "drawPile").Length);
        Assert.NotEqual(first, Me);
    }

    private string[] Winners() =>
        _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).Order().ToArray();

    private void Score(int p1, int p2) => _state = TestKit.Edit(_state, s =>
    {
        TestKit.SetPlayerVar(s, "p1", "points", p1);
        TestKit.SetPlayerVar(s, "p2", "points", p2);
    });

    private void EmptyThePile() => _state = TestKit.Edit(_state, s => TestKit.Arrange(s, "discard", ("drawPile", [])));

    [Fact]
    public void Twenty_points_at_the_end_of_a_turn_wins_alone()
    {
        Score(3, 20);
        Assert.Null(Act("endTurn"));
        Assert.Equal(["p2"], Winners());
    }

    [Theory]
    [InlineData(4, 2, new[] { "p1" })]
    [InlineData(3, 3, new[] { "p1", "p2" })]
    public void An_empty_draw_pile_ends_it_with_the_most_points(int p1, int p2, string[] winners)
    {
        Score(p1, p2);
        EmptyThePile();
        Assert.Null(Act("endTurn"));
        Assert.Equal(winners, Winners());
    }
}

/// <summary>
/// Relay, the game that runs on events (<c>__built__/relay.json</c>): each event is checked by what it causes. Tokens
/// <c>c1</c>-<c>c5</c> are Red, <c>c6</c>-<c>c10</c> Blue, <c>c11</c>-<c>c15</c> Green, with values 1 to 5 in each colour.
/// </summary>
public class StudioRelayTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "relay.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioRelayTests() => _state = TestKit.Start(_game, 2, 1);

    [Fact]
    public void Fifty_random_games_of_each_player_count_finish()
    {
        Assert.DoesNotContain(TestKit.Validate(Json).Diagnostics, d => d.Severity == Diagnostic.Error);
        for (var players = 2; players <= 4; players++)
        {
            var r = GameEngine.Simulate(_game, players, 50, 1, CancellationToken.None);
            Assert.Empty(r.RuleErrors);
            Assert.Equal((50, 0, 0), (r.Completed, r.DeadEnds, r.LimitHits));
        }
    }

    private string Me => TestKit.Current(_state);
    private int Score(string player) => TestKit.PlayerVar(_state, player, "score").GetInt32();
    private int Streak(string player) => TestKit.PlayerVar(_state, player, "streak").GetInt32();
    private string LastColour => TestKit.GlobalVar(_state, "lastColour").GetString()!;
    private string[] Rack(string player) => TestKit.Zone(_state, $"rack|{player}");

    /// <summary>The current player holds these; the other pieces named are in the row; the rest are in the bag.</summary>
    private void Lay(string[] rack, string[]? row = null) => _state = TestKit.Edit(_state, s =>
    {
        var other = Me == "p1" ? "p2" : "p1";
        var theirs = new[] { "c15" }.Where(c => !rack.Contains(c) && !(row ?? []).Contains(c)).ToArray();
        TestKit.Arrange(s, "bag", ($"rack|{Me}", rack), ($"rack|{other}", theirs), ("row", row ?? []));
    });

    private string? Place(string token) =>
        TestKit.Do(_game, ref _state, Me, "place", new Dictionary<string, object> { ["this"] = token }).Rejection;

    [Fact]
    public void A_token_arriving_scores_and_raises_the_event_that_draws_and_passes_the_turn()
    {
        Lay(["c4"]);
        var first = Me;
        var bag = TestKit.Zone(_state, "bag").Length;
        Assert.Null(Place("c4"));
        Assert.Equal((4, 0, "Red"), (Score(first), Streak(first), LastColour));
        Assert.Single(Rack(first));
        Assert.Equal(bag - 1, TestKit.Zone(_state, "bag").Length);
        Assert.NotEqual(first, Me);
    }

    [Fact]
    public void A_matching_colour_adds_to_the_streak_and_another_colour_resets_it()
    {
        var first = Me;
        Lay(["c1", "c2"]);
        _state = TestKit.Edit(_state, s => { TestKit.SetGlobal(s, "lastColour", "Red"); TestKit.SetPlayerVar(s, first, "streak", 1); });
        Assert.Null(Place("c1"));
        Assert.Equal(2, Streak(first));

        var second = Me;
        Lay(["c6"]);
        _state = TestKit.Edit(_state, s => TestKit.SetPlayerVar(s, second, "streak", 2));
        Assert.Null(Place("c6"));
        Assert.Equal((0, "Blue"), (Streak(second), LastColour));
    }

    [Fact]
    public void A_streak_of_three_pays_the_player_who_built_it_although_the_turn_has_passed()
    {
        var first = Me;
        Lay(["c2"]);
        _state = TestKit.Edit(_state, s => { TestKit.SetGlobal(s, "lastColour", "Red"); TestKit.SetPlayerVar(s, first, "streak", 2); });
        Assert.Null(Place("c2"));
        Assert.Equal((2 + 5, 0), (Score(first), Streak(first)));
        Assert.Equal(0, Score(Me));
    }

    [Fact]
    public void A_full_row_refuses_a_token_until_it_is_cleared()
    {
        Lay(["c7"], row: ["c1", "c2", "c3", "c4", "c5", "c6"]);
        var before = _state.RootElement.GetRawText();
        Assert.Equal("Row is full", Place("c7"));
        Assert.Equal(before, _state.RootElement.GetRawText());
        var first = Me;
        Assert.Null(TestKit.Do(_game, ref _state, first, "clearRow").Rejection);
        Assert.Equal(6, TestKit.Zone(_state, $"scored|{first}").Length);
        Assert.Null(Place("c7"));
    }

    [Fact]
    public void An_empty_bag_draws_nothing()
    {
        var first = Me;
        Lay(["c1", "c2"]);
        _state = TestKit.Edit(_state, s => TestKit.Arrange(s, "row", ($"rack|{first}", ["c1", "c2"]), ($"rack|{(first == "p1" ? "p2" : "p1")}", ["c15"]), ("row", [])));
        _state = TestKit.Edit(_state, s => TestKit.Arrange(s, $"scored|{first}", ($"rack|{first}", ["c1", "c2"]), ($"rack|{(first == "p1" ? "p2" : "p1")}", ["c15"])));
        Assert.Null(Place("c1"));
        Assert.Equal(["c2"], Rack(first));
        Assert.NotEqual(first, Me);
    }

    [Fact]
    public void A_turn_starting_with_an_empty_rack_ends_it_with_the_most_score()
    {
        var first = Me;
        var other = first == "p1" ? "p2" : "p1";
        Lay(["c5"]);
        _state = TestKit.Edit(_state, s =>
        {
            TestKit.Arrange(s, $"scored|{first}", ($"rack|{first}", ["c5"]));
            TestKit.SetPlayerVar(s, other, "score", 3);
        });
        Assert.Null(Place("c5"));
        Assert.Equal([first], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray());
    }

    [Fact]
    public void The_first_turn_runs_the_turn_event_too()
    {
        var def = JsonNode.Parse(Json)!;
        def["setup"]![1]!["do"]![0]!["args"]![0]!["args"]![1] = 0; // deal no tokens
        var none = TestKit.Compile(def);
        var state = TestKit.Start(none, 2, 1);
        Assert.Equal(2, state.RootElement.GetProperty("result").GetProperty("winners").GetArrayLength());
    }
}
