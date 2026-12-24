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
    private static string Dir([CallerFilePath] string here = "") =>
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
