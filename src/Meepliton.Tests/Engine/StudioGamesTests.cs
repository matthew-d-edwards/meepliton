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
    public void A_streak_of_three_pays_the_player_who_built_it()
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

/// <summary>
/// Gem Dash, the game on a board (<c>__built__/gem-dash.json</c>). Gems <c>c1</c>-<c>c6</c> are worth 1, 2, 3, 1, 2, 3; each
/// player's pawn follows them (<c>c7</c> for p1, in the top left corner; <c>c8</c> for p2, in the bottom right).
/// </summary>
public class StudioGemDashTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "gem-dash.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioGemDashTests() => _state = TestKit.Start(_game, 2, 1);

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

    [Fact]
    public void Stop_gives_up_the_steps_and_passes_the_turn()
    {
        Assert.Equal("Roll first", TestKit.Do(_game, ref _state, Me, "stop2").Rejection);
        var first = Me;
        Lay(2);
        Assert.Null(TestKit.Do(_game, ref _state, Me, "stop2").Rejection);
        Assert.Equal(0, Steps);
        Assert.NotEqual(first, Me);
    }

    private string Me => TestKit.Current(_state);
    private string Other => Me == "p1" ? "p2" : "p1";
    private string Pawn => Me == "p1" ? "c7" : "c8";
    private int Steps => TestKit.GlobalVar(_state, "steps").GetInt32();
    private int Score(string player) => TestKit.PlayerVar(_state, player, "score").GetInt32();
    private string[] On(string square) => TestKit.Zone(_state, $"field@{square}");

    /// <summary>Puts pieces where the test wants them, and the steps left.</summary>
    private void Lay(int steps, params (string Piece, string Zone)[] moves) => _state = TestKit.Edit(_state, s =>
    {
        foreach (var (piece, zone) in moves)
        {
            foreach (var (_, pieces) in s["zones"]!.AsObject())
                foreach (var there in pieces!.AsArray().Where(x => x!.GetValue<string>() == piece).ToList())
                    pieces.AsArray().Remove(there);
            s["zones"]![zone.Contains(',') ? $"field@{zone}" : zone]!.AsArray().Add(piece);
        }
        TestKit.SetGlobal(s, "steps", steps);
    });

    private string? Act(string type, string? piece = null, string? square = null) =>
        TestKit.Do(_game, ref _state, Me, type, piece is null ? null : new Dictionary<string, object> { ["this"] = piece, ["target"] = $"field@{square}" }).Rejection;

    private string[] Targets(string type) => GameEngine.GetLegalActions(_game, _state.RootElement, Me).Where(a => a.Type == type)
        .Select(a => a.Params["target"].GetString()!.Replace("field@", "")).Order().ToArray();

    private string[] Winners() =>
        _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray();

    [Fact]
    public void Pieces_start_on_their_squares_and_arrive_nowhere()
    {
        Assert.Equal(["c7"], On("0,0"));
        Assert.Equal(["c8"], On("4,4"));
        Assert.Equal(["c1"], On("0,2"));
        Assert.Equal(["c5"], On("2,2"));
        Assert.Equal(["c6"], On("1,3"));
        Assert.Equal((0, 0, 0), (Steps, Score("p1"), Score("p2")));
        var third = TestKit.Start(_game, 3, 1);
        Assert.Equal(["c9"], TestKit.Zone(third, "field@0,4"));
    }

    [Fact]
    public void Roll_gives_one_to_three_steps_once()
    {
        var rolled = Enumerable.Range(1, 40).Select(seed =>
        {
            var state = TestKit.Start(_game, 2, (ulong)seed);
            Assert.Null(TestKit.Do(_game, ref state, TestKit.Current(state), "roll").Rejection);
            return TestKit.GlobalVar(state, "steps").GetInt32();
        }).Distinct().Order();
        Assert.Equal([1, 2, 3], rolled);
        Assert.Null(Act("roll"));
        Assert.Equal("Finish your move", Act("roll"));
    }

    [Fact]
    public void Step_goes_to_a_square_beside_with_no_pawn_on_it()
    {
        Assert.Equal("Roll first", Act("step", Pawn, "0,1"));
        Lay(3, ("c7", "1,1"), ("c8", "1,2"));
        Assert.Equal(["0,1", "1,0", "2,1"], Targets("step"));
        Assert.NotNull(Act("step", "c7", "2,2"));
        Assert.NotNull(Act("step", "c7", "1,2"));
        Assert.Null(Act("step", "c7", "0,1"));
        Assert.Equal((2, "p1"), (Steps, Me));
    }

    [Fact]
    public void Leap_goes_exactly_two_squares_straight()
    {
        Lay(1, ("c7", "2,2"));
        Assert.Equal("Needs 2 steps", Act("leap", "c7", "0,2"));
        Lay(3, ("c7", "2,2"), ("c8", "2,4"), ("c3", "4,4"));
        Assert.Equal(["0,2", "2,0", "4,2"], Targets("leap"));
        Assert.NotNull(Act("leap", "c7", "1,1"));
        Assert.Null(Act("leap", "c7", "0,2"));
        Assert.Equal(1, Steps);
    }

    [Fact]
    public void A_gem_arrived_on_is_scored_and_goes_to_the_movers_pouch()
    {
        Lay(3);
        var mover = Me;
        Assert.Null(Act("step", Pawn, "0,1"));
        Assert.Null(Act("step", Pawn, "0,2"));
        Assert.Equal((1, 1), (Score(mover), Steps));
        Assert.Equal(["c1"], TestKit.Zone(_state, $"pouch|{mover}"));
        Assert.Equal([Pawn], On("0,2"));
    }

    [Fact]
    public void Mud_ends_the_move_and_the_turn()
    {
        var first = Me;
        Lay(3, ("c7", "1,1"));
        Assert.Null(Act("step", "c7", "1,2"));
        Assert.Equal(0, Steps);
        Assert.NotEqual(first, Me);
    }

    [Fact]
    public void The_turn_passes_when_the_steps_run_out()
    {
        var first = Me;
        Lay(2);
        Assert.Null(Act("step", Pawn, "1,0"));
        Assert.Equal(first, Me);
        Assert.Null(Act("step", Pawn, "1,1"));
        Assert.Equal(0, Steps);
        Assert.NotEqual(first, Me);
    }

    [Fact]
    public void The_game_ends_when_the_field_has_no_gem_and_the_steps_run_out()
    {
        var first = Me;
        var other = Other;
        // One gem left; the other player is ahead by less than it is worth.
        Lay(2, ("c2", $"pouch|{first}"), ("c3", $"pouch|{other}"), ("c4", $"pouch|{first}"), ("c5", $"pouch|{first}"), ("c6", $"pouch|{other}"), ("c7", "0,1"));
        _state = TestKit.Edit(_state, s => TestKit.SetPlayerVar(s, other, "score", 0));
        Assert.Null(Act("step", "c7", "0,2"));
        Assert.False(_state.RootElement.TryGetProperty("result", out var early) && early.ValueKind == JsonValueKind.Object);
        Assert.Null(Act("step", "c7", "0,3"));
        Assert.Equal([first], Winners());
    }
}

/// <summary>
/// Tally, the game whose values are worked out (<c>__built__/tally.json</c>). Cards <c>c1</c>-<c>c8</c> are Red and
/// <c>c9</c>-<c>c16</c> Blue, with 1, 2, 3, 4, 5, 6, 7 and 9 points in each colour.
/// </summary>
public class StudioTallyTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "tally.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioTallyTests() => _state = TestKit.Start(_game, 2, 1);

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
    private string Other => Me == "p1" ? "p2" : "p1";

    /// <summary>The current player holds these, the other has one card, the pile these (top last), the deck the rest.</summary>
    private void Lay(string[] hand, params string[] pile) => _state = TestKit.Edit(_state, s =>
    {
        var theirs = new[] { "c16" };
        TestKit.Arrange(s, "deck", ($"hand|{Me}", hand), ($"hand|{Other}", theirs), ("pile", pile));
    });

    private string? Act(string type, string? card = null) =>
        TestKit.Do(_game, ref _state, Me, type, card is null ? null : new Dictionary<string, object> { ["this"] = card }).Rejection;

    private Dictionary<string, string> Seen(string viewer, string player) =>
        GameEngine.Project(_game, _state.RootElement, viewer).RootElement.GetProperty("players").EnumerateArray()
            .Single(p => p.GetProperty("id").GetString() == player).GetProperty("vars").EnumerateArray()
            .ToDictionary(v => v.GetProperty("id").GetString()!, v => v.GetProperty("value").ToString());

    [Theory]
    [InlineData(new[] { "c8", "c15" }, "16", "1", "Strong")]
    [InlineData(new[] { "c3", "c13" }, "8", "1", "Fair")]
    [InlineData(new[] { "c1", "c2" }, "3", "2", "Weak")]
    public void A_hands_worked_out_values_are_its_players_alone(string[] hand, string total, string reds, string standing)
    {
        Lay(hand);
        var mine = Seen(Me, Me);
        Assert.Equal((total, reds, standing, "0"), (mine["handTotal"], mine["reds"], mine["standing"], mine["score"]));
        Assert.Equal(["score"], Seen(Other, Me).Keys);
    }

    [Fact]
    public void A_card_that_does_not_beat_the_pile_is_refused()
    {
        Lay(["c3", "c5"], "c4");
        var before = _state.RootElement.GetRawText();
        Assert.Equal("Too low", Act("lay", "c3"));
        Assert.Equal(before, _state.RootElement.GetRawText());
    }

    [Fact]
    public void A_card_that_beats_the_pile_is_laid_scores_and_is_replaced()
    {
        Lay(["c3", "c5"], "c4");
        var first = Me;
        Assert.Null(Act("lay", "c5"));
        Assert.Equal(["c4", "c5"], TestKit.Zone(_state, "pile"));
        Assert.Equal(1, TestKit.PlayerVar(_state, first, "score").GetInt32());
        Assert.Equal(2, TestKit.Zone(_state, $"hand|{first}").Length);
        Assert.NotEqual(first, Me);
        var view = GameEngine.Project(_game, _state.RootElement, "p1").RootElement;
        var pile = view.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "pile");
        Assert.Equal(5, pile.GetProperty("state").GetProperty("topPoints").GetInt32());
    }

    [Fact]
    public void Sweep_puts_the_pile_under_the_deck_and_draws()
    {
        Lay(["c1"], "c8", "c16");
        var first = Me;
        Assert.Null(Act("sweep"));
        Assert.Empty(TestKit.Zone(_state, "pile"));
        Assert.Equal(2, TestKit.Zone(_state, $"hand|{first}").Length);
        Assert.NotEqual(first, Me);
    }

    [Fact]
    public void The_sixth_card_laid_wins()
    {
        var first = Me;
        Lay(["c8"]);
        _state = TestKit.Edit(_state, s => TestKit.SetPlayerVar(s, first, "score", 5));
        Assert.Null(Act("lay", "c8"));
        Assert.Equal([first], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray());
    }

    [Fact]
    public void A_turn_that_starts_with_no_card_ends_it_with_the_most_score()
    {
        var first = Me;
        var other = Other;
        // The deck is empty and the other player holds nothing.
        _state = TestKit.Edit(_state, s =>
        {
            // Everything is in the hand of the player to move, so the pile they lay on is empty.
            TestKit.Arrange(s, $"hand|{first}", ($"hand|{other}", []), ("deck", []), ("pile", []));
            TestKit.SetPlayerVar(s, other, "score", 3);
        });
        Assert.Null(Act("lay", "c8"));
        Assert.Equal([other], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray());
    }
}

/// <summary>
/// Harvest (<c>__built__/harvest.json</c>): a button that picks a square and plants the top Crop of a Sack nobody can see into.
/// Crops <c>c1</c>-<c>c10</c> are worth 1, 2, 3, 4, 1, 2, 3, 4, 1, 2; squares 0,1 1,3 and 3,0 are Rich.
/// </summary>
public class StudioHarvestTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "harvest.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioHarvestTests() => _state = TestKit.Start(_game, 2, 1);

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
    private int Var(string player, string id) => GameEngine.Project(_game, _state.RootElement, player).RootElement.GetProperty("players").EnumerateArray()
        .Single(p => p.GetProperty("id").GetString() == player).GetProperty("vars").EnumerateArray()
        .Single(v => v.GetProperty("id").GetString() == id).GetProperty("value").GetInt32();

    private string? Plant(string square) =>
        TestKit.Do(_game, ref _state, Me, "plant", new Dictionary<string, object> { ["target"] = $"garden@{square}" }).Rejection;

    private string? Pick(string crop) =>
        TestKit.Do(_game, ref _state, Me, "pick", new Dictionary<string, object> { ["this"] = crop }).Rejection;

    [Fact]
    public void Plant_takes_the_top_of_the_sack_to_an_empty_square_and_passes_the_turn()
    {
        var (first, top) = (Me, TestKit.Zone(_state, "sack")[^1]);
        Assert.Null(Plant("2,2"));
        Assert.Equal([top], TestKit.Zone(_state, "garden@2,2"));
        Assert.Equal(9, TestKit.Zone(_state, "sack").Length);
        Assert.NotEqual(first, Me);
        Assert.NotNull(Plant("2,2"));
        var targets = GameEngine.GetLegalActions(_game, _state.RootElement, Me).Where(a => a.Type == "plant").ToList();
        Assert.Equal(15, targets.Count);
        Assert.All(targets, a => Assert.Equal(["target"], a.Params.Keys));
        Assert.All(targets, a => Assert.True(a.Input!.Button));
    }

    [Fact]
    public void Pick_waits_until_three_are_growing_and_a_rich_square_gives_a_bonus()
    {
        var one = TestKit.Zone(_state, "sack")[^1];
        Assert.Null(Plant("0,1"));
        Assert.Equal("Let it grow", Pick(one));
        Assert.Null(Plant("0,0"));
        Assert.Null(Plant("2,2"));
        var mover = Me;
        Assert.Null(Pick(one));
        Assert.Equal([one], TestKit.Zone(_state, $"basket|{mover}"));
        Assert.Equal(2, Var(mover, "bonus"));
        Assert.Equal((int.Parse(one[1..]) - 1) % 4 + 1, Var(mover, "score"));
        Assert.NotEqual(mover, Me);
    }

    [Fact]
    public void Once_the_sack_is_empty_the_last_pick_ends_it_with_the_most_score()
    {
        var first = Me;
        _state = TestKit.Edit(_state, s => TestKit.Arrange(s, "sack", ($"basket|{first}", []), ($"basket|{(first == "p1" ? "p2" : "p1")}", ["c1", "c2", "c3", "c5", "c6", "c7", "c9", "c10"]), ("garden@1,1", ["c4"]), ("garden@2,2", ["c8"]), ("sack", [])));
        Assert.Equal("Sack is empty", Plant("0,0"));
        Assert.Null(Pick("c4"));
        Assert.False(_state.RootElement.TryGetProperty("result", out var early) && early.ValueKind == JsonValueKind.Object);
        var last = Me;
        Assert.Null(Pick("c8"));
        // p2 of the two started with eight crops worth 15; 4 and 4 cannot catch up.
        Assert.Equal([first == "p1" ? "p2" : "p1"], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray());
    }
}

/// <summary>
/// Hop, the capture game (<c>__built__/hop.json</c>): spaces related to other spaces and a piece pointed to. Player one (rows 4
/// and 5 of Mat) goes up, player two goes down.
/// </summary>
public class StudioHopTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "hop.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioHopTests() => _state = TestKit.Start(_game, 2, 1);

    [Fact]
    public void Fifty_random_games_finish()
    {
        Assert.DoesNotContain(TestKit.Validate(Json).Diagnostics, d => d.Severity == Diagnostic.Error);
        var r = GameEngine.Simulate(_game, 2, 50, 1, CancellationToken.None);
        Assert.Empty(r.RuleErrors);
        Assert.Equal((50, 0, 0), (r.Completed, r.DeadEnds, r.LimitHits));
    }

    private string Me => TestKit.Current(_state);
    private string[] On(string square) => TestKit.Zone(_state, $"mat@{square}");
    private string At(string square) => Assert.Single(On(square));

    /// <summary>A stone of each side, taken from where it starts.</summary>
    private (string Mine, string Theirs) Two(int mine = 0, int theirs = 0)
    {
        var start = TestKit.Start(_game, 2, 1);
        string Stone(string square) => Assert.Single(TestKit.Zone(start, $"mat@{square}"));
        return (Stone(new[] { "4,1", "4,3", "4,5" }[mine]), Stone(new[] { "0,1", "0,3", "0,5" }[theirs]));
    }

    /// <summary>Only these stones are on the Mat; the rest are in the Box. It is <paramref name="current"/>'s turn.</summary>
    private void Lay(params (string Square, string Stone)[] stones) => _state = TestKit.Edit(_state, s =>
        TestKit.Arrange(s, "box", stones.Select(x => ($"mat@{x.Square}", new[] { x.Stone })).ToArray()));

    private string? Act(string type, string stone, string square) =>
        TestKit.Do(_game, ref _state, Me, type, new Dictionary<string, object> { ["this"] = stone, ["target"] = $"mat@{square}" }).Rejection;

    /// <summary>Format reference 41.4: the line a move writes reads as a sentence, the square a stone went to after an arrow, the mover's name not said twice.</summary>
    [Fact]
    public void A_move_is_logged_as_who_did_what_to_which_piece_and_where_it_went()
    {
        var (mine, _) = Two();
        Lay(("3,2", mine));
        var me = Me;
        var who = _state.RootElement.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == me).GetProperty("name").GetString();
        Assert.Null(Act("slide", mine, "2,1"));
        Assert.Equal($"{who}: Slide Stone \u2192 row 3, column 2", GameEngine.Project(_game, _state.RootElement, me).RootElement.GetProperty("log").EnumerateArray().Last().GetString());
        // Everyone else reads what they saw change, the mover's name not said twice there either.
        Assert.StartsWith($"{who}: Stone, row 4, column 3 \u2192 row 3, column 2", GameEngine.Project(_game, _state.RootElement, "").RootElement.GetProperty("log").EnumerateArray().Last().GetString());
    }

    private string[] Targets(string type, string stone) => GameEngine.GetLegalActions(_game, _state.RootElement, Me)
        .Where(a => a.Type == type && a.Params["this"].GetString() == stone)
        .Select(a => a.Params["target"].GetString()!.Replace("mat@", "")).Order().ToArray();

    [Fact]
    public void A_stone_slides_one_diagonal_step_forward_only()
    {
        var (mine, theirs) = Two();
        Lay(("3,2", mine), ("1,4", theirs));
        Assert.Equal(["2,1", "2,3"], Targets("slide", mine));
        Assert.Null(Act("slide", mine, "2,1"));
        Assert.Equal("p2", Me);
        Assert.Equal(["2,3", "2,5"], Targets("slide", theirs));
    }

    [Fact]
    public void A_jump_takes_the_stone_between_off_the_mat()
    {
        var (mine, theirs) = Two();
        var (second, spare) = Two(1, 1);
        Lay(("3,2", mine), ("2,3", theirs), ("5,0", second), ("0,1", spare));
        Assert.Equal(["1,4"], Targets("jump", mine));
        Assert.Null(Act("jump", mine, "1,4"));
        Assert.Equal(mine, At("1,4"));
        Assert.Empty(On("2,3"));
        Assert.Contains(theirs, TestKit.Zone(_state, "box"));
        Assert.Equal("p2", Me);
    }

    [Fact]
    public void There_is_no_jump_over_your_own_stone_or_backward()
    {
        var (mine, theirs) = Two();
        var (second, _) = Two(1);
        Lay(("3,2", mine), ("2,3", second), ("4,3", theirs));
        Assert.Empty(Targets("jump", mine));
    }

    [Fact]
    public void The_far_edge_crowns_a_stone_and_a_crowned_stone_goes_back()
    {
        var (mine, theirs) = Two();
        Lay(("1,2", mine), ("3,0", theirs));
        Assert.Null(Act("slide", mine, "0,3"));
        Assert.Null(Act("slide", theirs, "4,1"));
        Assert.Equal(["1,2", "1,4"], Targets("slide", mine));
        // The other side has not been crowned by getting this far: it still only goes down.
        Assert.Null(Act("slide", mine, "1,4"));
        Assert.Equal(["5,0", "5,2"], Targets("slide", theirs));
    }

    [Fact]
    public void Taking_the_last_stone_wins()
    {
        var (mine, theirs) = Two();
        Lay(("3,2", mine), ("2,3", theirs));
        Assert.Null(Act("jump", mine, "1,4"));
        Assert.Equal(["p1"], Winners());
    }

    [Fact]
    public void A_player_who_can_do_nothing_loses_to_the_one_with_more_stones()
    {
        var (mine, theirs) = Two();
        var (second, _) = Two(1);
        var (third, _) = Two(2);
        // Their one stone, in the corner of its path, is shut in by two of mine.
        Lay(("4,5", theirs), ("5,4", mine), ("3,0", second), ("5,0", third));
        Assert.Null(Act("slide", second, "2,1"));
        Assert.Equal(["p1"], Winners());
    }

    [Fact]
    public void The_game_ends_only_when_the_player_to_move_can_do_nothing()
    {
        var mine = new[] { Two(0).Mine, Two(1).Mine, Two(2).Mine };
        var theirs = new[] { Two(0, 0).Theirs, Two(0, 1).Theirs, Two(0, 2).Theirs };
        // Where the first newcomer's game ended 3-3: their three Stones still stand on the Mat, but none has a move.
        Lay(("1,2", mine[0]), ("5,0", mine[1]), ("5,4", mine[2]), ("4,1", theirs[0]), ("4,3", theirs[1]), ("5,2", theirs[2]));
        Assert.Null(Act("slide", mine[0], "0,1"));
        Assert.Equal(["p1", "p2"], Winners().Order());
        using var theirTurn = TestKit.Edit(_state, s => s["result"] = null);
        Assert.Empty(GameEngine.GetLegalActions(_game, theirTurn.RootElement, "p2"));
        using var myTurn = TestKit.Edit(_state, s => { s["result"] = null; s["current"] = "p1"; });
        Assert.NotEmpty(GameEngine.GetLegalActions(_game, myTurn.RootElement, "p1"));
    }

    /// <summary>The jump with its two moves written the other way round: the jumper first, then the Stone it passed.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_jump_takes_the_stone_between_in_either_order(bool jumperFirst)
    {
        var json = JsonNode.Parse(Json)!;
        var effect = json["actions"]!.AsArray().Single(a => a!["id"]!.GetValue<string>() == "jump")!["effect"]!.AsArray();
        Assert.Equal("var", effect[0]!["op"]!.GetValue<string>());
        if (jumperFirst)
        {
            var between = effect[1]!;
            effect.RemoveAt(1);
            effect.Insert(2, between);
        }
        var game = TestKit.Compile(json.ToJsonString());
        var (mine, theirs) = Two();
        Lay(("3,2", mine), ("2,3", theirs));
        Assert.Null(TestKit.Do(game, ref _state, Me, "jump", new Dictionary<string, object> { ["this"] = mine, ["target"] = "mat@1,4" }).Rejection);
        Assert.Contains(theirs, TestKit.Zone(_state, "box"));
        Assert.Equal(mine, At("1,4"));
    }

    private string[] Winners() =>
        _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray();
}

/// <summary>
/// The functions Studio writes for spaces related to other spaces (<c>__built__/spaces.json</c>), run on a 5 by 5 board with one
/// piece in the middle. Rows and columns count from 0; <c>[dr, dc]</c> is a way to go.
/// </summary>
public class StudioSpacesTests
{
    private static string At(string expr, string? board = null, string on = "2,2")
    {
        var d = TestKit.WithSections(File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "spaces.json")).Trim()[1..^1]);
        if (board is not null) d["boards"] = JsonNode.Parse(board);
        d["components"] = JsonNode.Parse($$"""[{ "id": "mark", "zone": "field@{{on}}", "count": 1 }]""");
        d["setup"] = $"r = {expr};";
        using var state = TestKit.Start(TestKit.Compile(d), 2);
        return state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r").GetRawText().Replace("\"", "");
    }

    private static string S(int row, int col) => $"space(field, {row}, {col})";

    [Theory]
    [InlineData("0,0", "2,2", "1,1")]
    [InlineData("2,0", "2,2", "2,1")]
    [InlineData("0,0", "1,2", null)]
    [InlineData("0,0", "3,3", null)]
    public void Between_is_only_for_two_apart_in_line(string a, string b, string? between)
    {
        var (x, y) = (a.Split(',').Select(int.Parse).ToArray(), b.Split(',').Select(int.Parse).ToArray());
        Assert.Equal(between is null ? "true" : "false", At($"spaceBetween({S(x[0], x[1])}, {S(y[0], y[1])}) == null"));
        if (between is not null) Assert.Equal(between, At($"spaceBetween({S(x[0], x[1])}, {S(y[0], y[1])}).id"));
    }

    [Fact]
    public void Steps_go_any_way_and_forward_and_back_depend_on_the_seat()
    {
        Assert.Equal("0,4", At($"spaceStep({S(2, 2)}, \"ne\", 2).id"));
        Assert.Equal("true", At($"spaceStep({S(0, 0)}, \"n\", 1) == null"));
        Assert.Equal("1,2", At($"spaceStep({S(2, 2)}, ahead_field(at(players, 0)), 1).id"));
        Assert.Equal("3,2", At($"spaceStep({S(2, 2)}, ahead_field(at(players, 1)), 1).id"));
        Assert.Equal("3,2", At($"spaceStep({S(2, 2)}, behind_field(at(players, 0)), 1).id"));
        Assert.Equal("true", At($"isAhead({S(1, 1)}, {S(2, 2)}, ahead_field(at(players, 0)))"));
        Assert.Equal("false", At($"isAhead({S(1, 0)}, {S(2, 2)}, ahead_field(at(players, 0)))"));
        Assert.Equal("false", At($"isAhead({S(3, 2)}, {S(2, 2)}, ahead_field(at(players, 0)))"));
    }

    /// <summary>A board drawn by hand: a, b, c, linked in that order.</summary>
    private const string Path3 = """
        [{ "id": "field", "spaces": [{ "id": "a" }, { "id": "b" }, { "id": "c" }],
           "links": [{ "from": "a", "to": "b" }, { "from": "b", "to": "c" }] }]
        """;

    [Theory]
    [InlineData("a", "out", 1, "b")]
    [InlineData("a", "out", 2, "c")]
    [InlineData("a", "out", 3, "c")] // a path's end stops it
    [InlineData("c", "out", 1, "c")]
    [InlineData("c", "in", 2, "a")]
    [InlineData("b", "out", 0, "b")]
    public void Along_drawn_links_goes_from_first_space_to_second(string from, string way, int steps, string to) =>
        Assert.Equal(to, At($"spaceAlong(space(field, \"{from}\"), \"{way}\", {steps}).id", Path3, "a"));

    private static string Clear(int r, int c, int r2, int c2) => $"isLine({S(r, c)}, {S(r2, c2)}, directions(field), 0, true)";

    [Fact]
    public void Next_to_edges_clear_lines_and_steps_along_the_sides()
    {
        Assert.Equal("true", At($"isNext({S(1, 1)}, {S(2, 2)})"));
        Assert.Equal("false", At($"isNext({S(0, 0)}, {S(2, 2)})"));
        Assert.Equal("4", At($"gridSteps({S(0, 0)}, {S(2, 2)})"));
        Assert.Equal("true", At($"onEdge({S(0, 3)}, [\"n\"])"));
        Assert.Equal("false", At($"onEdge({S(1, 3)}, [\"n\"])"));
        Assert.Equal("true", At($"onEdge({S(1, 4)}, [\"e\"])"));
        Assert.Equal("true", At($"isCorner({S(0, 4)}, [\"n\"], [\"s\"])"));
        Assert.Equal("false", At($"isCorner({S(0, 3)}, [\"n\"], [\"s\"])"));
        Assert.Equal("true", At(Clear(0, 0, 0, 4)));
        Assert.Equal("false", At(Clear(2, 0, 2, 4)));
        Assert.Equal("false", At(Clear(0, 0, 4, 4)));
        // What stands at either end does not block.
        Assert.Equal("true", At(Clear(2, 2, 4, 4)));
        Assert.Equal("true", At(Clear(0, 0, 2, 2)));
        Assert.Equal("false", At(Clear(0, 0, 1, 2)));
    }
}

/// <summary>
/// Lead (<c>__built__/lead.json</c>), a game of following a colour: what it remembers (the led colour, the best card and
/// who played it) decides who takes the Middle and leads next. Cards <c>c1</c>-<c>c8</c> are Red 1 to 8, then Blue, then Green.
/// </summary>
public class StudioLeadTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "lead.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioLeadTests() => _state = TestKit.Start(_game, 3, 1);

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

    private static string Red(int rank) => $"c{rank}";
    private static string Blue(int rank) => $"c{8 + rank}";
    private static string Green(int rank) => $"c{16 + rank}";

    /// <summary>The three hands, in seat order; the other cards are in the Deck. It is p1's turn to lead.</summary>
    private void Deal(string[] one, string[] two, string[] three) => _state = TestKit.Edit(_state, s =>
    {
        TestKit.Arrange(s, "deck", ("hand|p1", one), ("hand|p2", two), ("hand|p3", three));
        s["current"] = "p1";
    });

    private string Me => TestKit.Current(_state);
    private string? Play(string card) => TestKit.Do(_game, ref _state, Me, "play", new Dictionary<string, object> { ["this"] = card }).Rejection;
    /// <summary>Score is worked out, so it is read off a view.</summary>
    private int Score(string player)
    {
        using var view = GameEngine.Project(_game, _state.RootElement, player);
        return view.RootElement.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == player)
            .GetProperty("vars").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "score").GetProperty("value").GetInt32();
    }

    private string? Global(string id) => TestKit.GlobalVar(_state, id) is { ValueKind: JsonValueKind.String } v ? v.GetString() : null;

    [Fact]
    public void The_led_colour_must_be_followed_by_whoever_can()
    {
        Deal([Red(3), Green(1)], [Red(2), Blue(8)], [Blue(1), Green(2)]);
        Assert.Null(Play(Red(3)));
        Assert.Equal(("Red", "p1", Red(3)), (Global("ledColour"), Global("bestPlayer"), Global("bestCard")));
        Assert.Equal("Follow the colour", Play(Blue(8)));
        Assert.Null(Play(Red(2)));
        // The third player has no Red, so anything may be played.
        Assert.Null(Play(Green(2)));
    }

    [Fact]
    public void The_highest_card_of_the_led_colour_takes_the_middle_and_leads_next()
    {
        Deal([Red(3), Green(1)], [Red(7), Green(3)], [Blue(8), Green(2)]);
        Assert.Null(Play(Red(3)));
        Assert.Null(Play(Red(7)));
        Assert.Equal(("p2", Red(7)), (Global("bestPlayer"), Global("bestCard")));
        // A higher card of another colour does not count.
        Assert.Null(Play(Blue(8)));
        Assert.Equal((0, 3, 0), (Score("p1"), Score("p2"), Score("p3")));
        Assert.Equal(3, TestKit.Zone(_state, "won|p2").Length);
        Assert.Empty(TestKit.Zone(_state, "middle"));
        Assert.Null(Global("bestCard"));
        Assert.Equal("p2", Me);
    }

    [Fact]
    public void The_game_ends_when_the_hands_are_empty_and_the_biggest_Won_pile_wins()
    {
        Deal([Red(3)], [Red(2)], [Red(5)]);
        Assert.Null(Play(Red(3)));
        Assert.Null(Play(Red(2)));
        Assert.Null(Play(Red(5)));
        Assert.Equal(["p3"], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!));
    }

    [Fact]
    public void The_table_names_the_remembered_player_and_card()
    {
        Deal([Red(3), Green(1)], [Red(2), Blue(8)], [Blue(1), Green(2)]);
        Assert.Null(Play(Red(3)));
        using var view = GameEngine.Project(_game, _state.RootElement, "p2");
        string Shown(string id) => view.RootElement.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == id).GetProperty("valueLabel").GetString()!;
        Assert.Equal(("Player 1", "Red 3"), (Shown("bestPlayer"), Shown("bestCard")));
    }
}

/// <summary>
/// Keeper (<c>__built__/keeper.json</c>): the heaviest shelf and its player are remembered, and anyone else may raid it.
/// Tokens <c>c1</c>-<c>c6</c> weigh 1 to 6, and so do <c>c7</c>-<c>c12</c>.
/// </summary>
public class StudioKeeperTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "keeper.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioKeeperTests() => _state = TestKit.Start(_game, 3, 1);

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
    private string? Take(string token) => TestKit.Do(_game, ref _state, Me, "take", new Dictionary<string, object> { ["this"] = token }).Rejection;
    private string? Raid() => TestKit.Do(_game, ref _state, Me, "raid", null).Rejection;
    private string? Keeper => TestKit.GlobalVar(_state, "keeper") is { ValueKind: JsonValueKind.String } v ? v.GetString() : null;

    [Fact]
    public void Nothing_is_guarded_until_somebody_takes()
    {
        Assert.Equal("Nothing guarded", Raid());
        Assert.Null(Take("c3"));
        Assert.Equal("p1", Keeper);
        Assert.Equal("p2", Me);
    }

    [Fact]
    public void Only_a_heavier_shelf_takes_over_and_the_keeper_cannot_raid_it()
    {
        Assert.Null(Take("c3"));
        Assert.Null(Take("c2"));
        Assert.Equal("p1", Keeper);
        Assert.Null(Take("c4"));
        Assert.Equal("p3", Keeper);
        Assert.Null(Take("c1"));
        Assert.Null(Take("c7"));
        Assert.Null(Take("c8"));
        // p3 keeps with 6 (4 and 2); p1 has 4 and p2 has 3.
        Assert.Equal("p1", Me);
        Assert.Equal("p3", Keeper);
    }

    [Fact]
    public void A_raid_takes_the_heaviest_token_and_passes_to_the_player_after_the_keeper()
    {
        Assert.Null(Take("c2"));
        Assert.Null(Take("c6"));
        Assert.Null(Take("c1"));
        Assert.Equal(("p2", "p1"), (Keeper, Me));
        Assert.Null(Raid());
        Assert.Contains("c6", TestKit.Zone(_state, "shelf|p1"));
        Assert.Empty(TestKit.Zone(_state, "shelf|p2"));
        Assert.Equal("p3", Me);
    }

    [Fact]
    public void The_keeper_is_refused_their_own_shelf()
    {
        Assert.Null(Take("c6"));
        Assert.Null(Take("c1"));
        Assert.Null(Take("c2"));
        Assert.Equal("Your own shelf", Raid());
    }

    [Fact]
    public void The_empty_pool_ends_it_and_the_lightest_shelf_wins()
    {
        _state = TestKit.Edit(_state, s => TestKit.Arrange(s, "shelf|p3", ("pool", ["c2"]), ("shelf|p1", ["c1"]), ("shelf|p2", ["c6", "c12"])));
        Assert.Null(Take("c2"));
        Assert.Equal(["p1"], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!));
    }
}

/// <summary>Offer: a method asks for a number, players drop out, the last one in takes the Item and pays.</summary>
public class StudioOfferTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "offer.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioOfferTests() => _state = TestKit.Start(_game, 3, 1);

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
    private string Item => TestKit.Zone(_state, "stand").Single();
    private int Coins(string player) => TestKit.PlayerVar(_state, player, "coins").GetInt32();
    private bool Out(string player) => TestKit.PlayerVar(_state, player, "out").GetBoolean();
    private string? Raise(long number) => TestKit.Do(_game, ref _state, Me, "raise", new Dictionary<string, object> { ["askNumber"] = number }).Rejection;
    private string? Drop() => TestKit.Do(_game, ref _state, Me, "drop").Rejection;

    [Fact]
    public void Raise_asks_for_a_number_from_one_more_than_the_high_one_to_my_coins()
    {
        LegalAction Listed() => GameEngine.GetLegalActions(_game, _state.RootElement, Me).Single(a => a.Type == "raise");
        var asked = Assert.Single(Listed().Inputs!);
        Assert.Equal(("askNumber", 1L, 12L), (asked.Name, asked.Min, asked.Max));
        Assert.NotNull(Raise(0));
        Assert.NotNull(Raise(13));
        var first = Me;
        Assert.Null(Raise(4));
        Assert.NotEqual(first, Me);
        Assert.Equal((5L, 12L), (Listed().Inputs![0].Min, Listed().Inputs![0].Max));
        Assert.NotNull(Raise(4));
    }

    [Fact]
    public void Those_who_drop_are_skipped_and_the_last_one_in_takes_the_item_and_pays()
    {
        var (first, item) = (Me, Item);
        Assert.Null(Raise(2));
        var second = Me;
        Assert.Null(Drop());
        var third = Me;
        Assert.Null(Raise(5));
        // The one who dropped is passed over.
        Assert.Equal(first, Me);
        Assert.True(Out(second));
        Assert.Null(Drop());
        Assert.Equal([item], TestKit.Zone(_state, $"shelf|{third}"));
        Assert.Equal((12, 12, 7), (Coins(first), Coins(second), Coins(third)));
        Assert.All(new[] { first, second, third }, p => Assert.False(Out(p)));
        Assert.Equal(0, TestKit.GlobalVar(_state, "high").GetInt32());
        Assert.NotEqual(item, Item);
    }

    [Fact]
    public void When_everyone_drops_the_item_goes_to_the_bin()
    {
        var item = Item;
        Assert.Null(Drop());
        Assert.Null(Drop());
        Assert.Null(Drop());
        Assert.Equal([item], TestKit.Zone(_state, "bin"));
        Assert.NotEqual(item, Item);
    }

    [Fact]
    public void A_method_that_asks_for_a_number_says_why_it_is_refused()
    {
        var me = Me;
        Assert.Null(Raise(1));
        Assert.Null(Raise(2));
        Assert.Null(Raise(3));
        Assert.Equal(me, Me);
        Assert.Null(Raise(4));
        _state = TestKit.Edit(_state, s => TestKit.SetPlayerVar(s, Me, "out", true));
        Assert.Equal("You are out", Raise(5));
        string? Why() => GameEngine.Project(_game, _state.RootElement, Me).RootElement.GetProperty("refusedActions").EnumerateArray()
            .Single(a => a.GetProperty("type").GetString() == "raise").GetProperty("reason").GetString();
        Assert.Equal("You are out", Why());
        // The same when there is no number left to choose.
        _state = TestKit.Edit(_state, s => TestKit.SetPlayerVar(s, Me, "coins", 0));
        Assert.Equal("You are out", Why());
    }

    [Fact]
    public void Eight_offers_end_the_game_with_the_most_total_winning()
    {
        for (var i = 0; i < 8; i++)
        {
            Assert.Null(Raise(1));
            Assert.Null(Drop());
            Assert.Null(Drop());
        }
        Assert.True(_state.RootElement.TryGetProperty("result", out var result));
        var totals = new[] { "p1", "p2", "p3" }.ToDictionary(p => p, p => TestKit.Zone(_state, $"shelf|{p}").Sum(c => new[] { 3, 1, 6, 2, 4, 5, 2, 4 }[int.Parse(c[1..]) - 1]));
        Assert.Equal(totals.Where(t => t.Value == totals.Values.Max()).Select(t => t.Key).Order(),
            result.GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).Order());
    }
}

/// <summary>
/// Ring (<c>__built__/ring.json</c>): a race round a loop of ten spaces, each Marker going one to three spaces onwards.
/// Gains by space: 1 on spaces 1, 4, 7; 2 on 3 and 8; 3 on 6.
/// </summary>
public class StudioRingTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "ring.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioRingTests() => _state = TestKit.Start(_game, 2, 1);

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
    private int Coins(string player) => TestKit.PlayerVar(_state, player, "coins").GetInt32();
    private string Marker(int space) => TestKit.Zone(_state, $"loop@{space}").Single();

    private string? Go(string marker, long steps) =>
        TestKit.Do(_game, ref _state, Me, "go", new Dictionary<string, object> { ["this"] = marker, ["askNumber"] = steps }).Rejection;

    [Fact]
    public void A_marker_goes_onwards_takes_what_the_space_gives_and_the_turn_passes()
    {
        var first = Me;
        var mine = Marker(0);
        Assert.NotNull(Go(mine, 4));
        Assert.Null(Go(mine, 3));
        Assert.Equal(mine, Marker(3));
        Assert.Equal(2, Coins(first));
        Assert.NotEqual(first, Me);
    }

    [Fact]
    public void It_goes_round_past_the_last_space_and_ten_coins_wins()
    {
        var me = Me;
        var mine = Marker(0);
        _state = TestKit.Edit(_state, s =>
        {
            s["zones"]!["loop@0"] = new JsonArray();
            s["zones"]!["loop@9"] = new JsonArray(mine);
            s["vars"]!["p"]![me]!["coins"] = 9;
        });
        Assert.Null(Go(mine, 2));
        Assert.Equal(mine, Marker(1));
        Assert.Equal([me], _state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).ToArray());
    }
}

/// <summary>Reveal: everyone commits a face-down chip at once; then all are shown and the highest scores (tie: nobody).</summary>
public class StudioRevealTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "reveal.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioRevealTests() => _state = TestKit.Start(_game, 3, 1);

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

    // The pieces are numbered player by player, Power 1 to 5.
    private static string Chip(int player, int power) => $"c{(player - 1) * 5 + power}";

    private void Commit(int player, int power) => Assert.Null(TestKit.Do(_game, ref _state, $"p{player}", "commit",
        new Dictionary<string, object> { ["this"] = Chip(player, power) }).Rejection);

    private int Score(int player) => TestKit.PlayerVar(_state, $"p{player}", "score").GetInt32();

    private string View(int player)
    {
        using var view = GameEngine.Project(_game, _state.RootElement, $"p{player}");
        return view.RootElement.GetRawText();
    }

    [Fact]
    public void A_chip_stays_hidden_until_everyone_has_chosen_then_the_highest_scores()
    {
        Commit(1, 2);
        Commit(2, 4);
        // Nothing about what was chosen reaches another player before the last one has chosen.
        Assert.DoesNotContain($"\"{Chip(1, 2)}\"", View(3));
        Assert.DoesNotContain($"\"{Chip(2, 4)}\"", View(3));
        Assert.Contains($"\"{Chip(3, 1)}\"", View(3));
        Commit(3, 1);
        Assert.Equal((0, 1, 0), (Score(1), Score(2), Score(3)));
        Assert.Equal(new[] { Chip(1, 2), Chip(2, 4), Chip(3, 1) }.Order(), TestKit.Zone(_state, "used").Order());
        Assert.Contains($"\"{Chip(1, 2)}\"", View(3));
    }

    [Fact]
    public void A_tie_for_the_highest_scores_nothing()
    {
        Commit(1, 5);
        Commit(2, 5);
        Commit(3, 1);
        Assert.Equal((0, 0, 0), (Score(1), Score(2), Score(3)));
    }

    [Theory]
    [InlineData(2, true)]
    [InlineData(3, false)]
    public void Rounds_to_win_is_chosen_before_play(int rounds, bool over)
    {
        var def = JsonNode.Parse(Json)!;
        def["options"]![0]!["default"] = rounds;
        var game = TestKit.Compile(def);
        var state = TestKit.Start(game, 2, 1);
        foreach (var (mine, theirs) in new[] { (5, 1), (4, 2) })
        {
            TestKit.Do(game, ref state, "p1", "commit", new Dictionary<string, object> { ["this"] = Chip(1, mine) });
            TestKit.Do(game, ref state, "p2", "commit", new Dictionary<string, object> { ["this"] = Chip(2, theirs) });
        }
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.Equal(over, view.RootElement.TryGetProperty("result", out var result) && result.ValueKind == JsonValueKind.Object);
    }
}

/// <summary>Swap: offer one of your goods for one of another player's; only the player asked can say yes or no.</summary>
public class StudioSwapTests
{
    private static readonly string Json = File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), "swap.json"));
    private readonly CompiledGame _game = TestKit.Compile(Json);
    private JsonDocument _state;

    public StudioSwapTests() => _state = TestKit.Start(_game, 3, 1);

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

    // Goods are c1..c12; their Kind goes Red, Green, Blue in turn.
    private void Hold() => _state = TestKit.Edit(_state, s => TestKit.Arrange(s, "deck",
        ("stock|p1", ["c1", "c2", "c3"]), ("stock|p2", ["c4", "c5", "c6"]), ("stock|p3", ["c7", "c8", "c9"])));

    private string? Act(string player, string type, object? args = null) => TestKit.Do(_game, ref _state, player, type, args).Rejection;

    private static object Offer(string mine, string player, string theirs) =>
        new Dictionary<string, object> { ["askPiece_good"] = mine, ["askPlayer"] = player, ["askPiece2_good"] = theirs };

    [Fact]
    public void Only_the_player_asked_answers_and_yes_swaps_the_two()
    {
        Hold();
        Assert.Null(Act("p1", "propose", Offer("c1", "p3", "c8")));
        Assert.Equal("answer", TestKit.Phase(_state));
        Assert.NotNull(Act("p1", "accept"));
        Assert.NotNull(Act("p2", "accept"));
        Assert.Null(Act("p3", "accept"));
        Assert.Equal(["c2", "c3", "c8"], TestKit.Zone(_state, "stock|p1").Order());
        Assert.Equal(["c1", "c7", "c9"], TestKit.Zone(_state, "stock|p3").Order());
        Assert.Equal(("play", "p2"), (TestKit.Phase(_state), TestKit.Current(_state)));
    }

    [Fact]
    public void No_leaves_both_and_passes_the_turn()
    {
        Hold();
        Assert.Null(Act("p1", "propose", Offer("c1", "p2", "c4")));
        Assert.Null(Act("p2", "decline"));
        Assert.Equal(["c1", "c2", "c3"], TestKit.Zone(_state, "stock|p1"));
        Assert.Equal(("play", "p2"), (TestKit.Phase(_state), TestKit.Current(_state)));
    }

    [Fact]
    public void Three_of_a_kind_at_the_start_of_your_turn_wins()
    {
        _state = TestKit.Edit(_state, s => TestKit.Arrange(s, "deck",
            ("stock|p1", ["c2", "c3", "c5"]), ("stock|p2", ["c1", "c4", "c7"]), ("stock|p3", ["c8", "c9", "c11"])));
        Assert.Null(Act("p1", "pass"));
        using var view = GameEngine.Project(_game, _state.RootElement, "p1");
        Assert.Equal("p2", view.RootElement.GetProperty("result").GetProperty("winners")[0].GetString());
    }
}
