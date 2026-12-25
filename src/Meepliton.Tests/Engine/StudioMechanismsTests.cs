using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The made-up games that each prove a mechanism through Studio's general parts (<c>mechanisms.test.ts</c> pins them in
/// <c>studio/__built__/</c>): each is valid, finishes at every player count, and does what its rules say.
/// </summary>
public class StudioMechanismsTests
{
    private static string Json(string name) => File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), $"{name}.json"));

    private static JsonElement Options(string? json) => JsonDocument.Parse(json ?? "{}").RootElement;

    /// <summary>The game with these option values chosen before play (section 16).</summary>
    private static CompiledGame With(string name, string? options)
    {
        using var doc = JsonDocument.Parse(Json(name));
        var merged = GameEngine.Merge(doc.RootElement, [], Options(options));
        return TestKit.Compile(JsonNode.Parse(merged.Definition!.RootElement.GetRawText())!);
    }

    [Theory]
    [InlineData("mill", null)]
    [InlineData("trail", null)]
    [InlineData("trail", """{"longCards":true}""")]
    [InlineData("snatch", null)]
    [InlineData("rounds", null)]
    [InlineData("pairs", null)]
    [InlineData("patch", null)]
    [InlineData("reach", null)]
    [InlineData("plots", null)]
    [InlineData("lines", null)]
    [InlineData("spread", null)]
    public void Fifty_random_games_of_each_player_count_finish(string name, string? options)
    {
        Assert.DoesNotContain(TestKit.Validate(Json(name)).Diagnostics, d => d.Severity == Diagnostic.Error);
        var game = With(name, options);
        for (var players = game.MinPlayers; players <= game.MaxPlayers; players++)
        {
            var r = GameEngine.Simulate(game, players, 50, 1, CancellationToken.None);
            Assert.Empty(r.RuleErrors);
            Assert.Equal((50, 0, 0), (r.Completed, r.DeadEnds, r.LimitHits));
        }
    }

    /// <summary>A place nobody may see: no seat's view names a piece in it, at the start or after random play.</summary>
    [Theory]
    [InlineData("rounds", "stack")]
    [InlineData("patch", "stack")]
    [InlineData("plots", "bag")]
    [InlineData("spread", "stack")]
    [InlineData("snatch", null)]
    public void A_piece_in_a_place_nobody_sees_is_in_no_seats_view(string name, string? zone)
    {
        var state = Begin(name, out var game, players: 3);
        var rng = new Random(7);
        for (var step = 0; step < 30; step++)
        {
            var hidden = GameEngine.Project(game, state.RootElement, "p1").RootElement.GetProperty("zones").EnumerateArray()
                .Where(z => z.GetProperty("visibility").GetString() == "hidden" && z.GetProperty("owner").ValueKind == JsonValueKind.Null)
                .Select(z => z.GetProperty("id").GetString()!).Where(z => zone is null || z == zone).ToList();
            Assert.NotEmpty(hidden);
            var ids = hidden.SelectMany(z => state.RootElement.GetProperty("zones").GetProperty(z).EnumerateArray())
                .Select(c => c.ValueKind == JsonValueKind.String ? c.GetString()! : c.GetProperty("id").GetString()!).ToList();
            foreach (var seat in new[] { "p1", "p2", "p3" })
            {
                var view = GameEngine.Project(game, state.RootElement, seat).RootElement;
                foreach (var z in view.GetProperty("zones").EnumerateArray().Where(z => hidden.Contains(z.GetProperty("id").GetString()!)))
                    Assert.Equal(JsonValueKind.Null, z.GetProperty("cards").ValueKind);
                var text = view.GetRawText();
                Assert.All(ids, id => Assert.DoesNotContain($"\"{id}\"", text));
            }
            if (state.RootElement.TryGetProperty("result", out var over) && over.ValueKind == JsonValueKind.Object) break;
            var moves = new[] { "p1", "p2", "p3" }.SelectMany(p => GameEngine.GetLegalActions(game, state.RootElement, p).Select(a => (p, a))).ToList();
            if (moves.Count == 0) break;
            var (who, move) = moves[rng.Next(moves.Count)];
            // A move that still wants a number typed is refused and changes nothing: the next step picks again.
            TestKit.Do(game, ref state, who, move.Type, move.Params.ToDictionary(k => k.Key, k => (object)k.Value));
        }
    }

    private static JsonDocument Begin(string name, out CompiledGame game, string? options = null, int players = 2)
    {
        game = With(name, options);
        return TestKit.Start(game, players, 1);
    }

    private static string? Do(CompiledGame game, ref JsonDocument state, string player, string type, string? piece = null) =>
        TestKit.Do(game, ref state, player, type, piece is null ? null : new Dictionary<string, object> { ["this"] = piece }).Rejection;

    /// <summary>Puts these pieces in a place, last one on top, and leaves every other piece where it is.</summary>
    private static JsonDocument Put(JsonDocument state, string zone, params string[] pieces) => TestKit.Edit(state, s =>
    {
        var all = s["zones"]!.AsObject();
        foreach (var key in all.Select(z => z.Key).ToList())
            all[key] = new JsonArray(all[key]!.AsArray().Select(x => x!.GetValue<string>()).Where(x => !pieces.Contains(x)).Select(x => (JsonNode)JsonValue.Create(x)!).ToArray());
        foreach (var piece in pieces) all[zone]!.AsArray().Add(piece);
    });

    private static int Grain(JsonDocument s, string p) => TestKit.PlayerVar(s, p, "grain").GetInt32();

    // ── Mill ──

    [Fact]
    public void Mill_a_roll_pays_the_roller_and_every_farm_with_that_number()
    {
        var state = Begin("mill", out var game);
        // One plot of every number in the other player's farm: whatever is rolled, exactly one of them yields.
        state = Put(state, "farm|p2", "c1", "c2", "c3", "c4", "c5", "c6");
        Assert.Equal("Roll first", Do(game, ref state, "p1", "buy", TestKit.Zone(state, "lots")[0]));
        Assert.Null(Do(game, ref state, "p1", "roll"));
        Assert.InRange(TestKit.GlobalVar(state, "die").GetInt32(), 1, 6);
        Assert.Equal((3, 3), (Grain(state, "p1"), Grain(state, "p2")));
        Assert.Equal("Already rolled", Do(game, ref state, "p1", "roll"));
    }

    [Fact]
    public void Mill_the_price_rises_as_the_row_empties_and_falls_when_it_is_refilled()
    {
        var state = Begin("mill", out var game);
        state = Put(Put(state, "stack", TestKit.Zone(state, "lots")), "lots", "c1", "c2");
        state = TestKit.Edit(state, s => TestKit.SetPlayerVar(s, "p1", "grain", 3));
        Assert.Null(Do(game, ref state, "p1", "roll"));
        // Two plots on offer: 6 - 2 = 4, and the roll made it 4 grain.
        Assert.Null(Do(game, ref state, "p1", "buy", "c1"));
        Assert.Equal(0, Grain(state, "p1"));
        Assert.Equal(["c1"], TestKit.Zone(state, "farm|p1"));
        // The row is topped up by one, and the turn passes.
        Assert.Equal(2, TestKit.Zone(state, "lots").Length);
        Assert.Equal("p2", TestKit.Current(state));
        state = TestKit.Edit(state, s => TestKit.SetPlayerVar(s, "p2", "grain", 0));
        Assert.Null(Do(game, ref state, "p2", "roll"));
        Assert.Equal("Needs more grain", Do(game, ref state, "p2", "buy", TestKit.Zone(state, "lots")[0]));
    }

    // ── Trail ──

    [Fact]
    public void Trail_a_card_scores_its_steps_moves_the_marker_and_is_replaced_from_the_players_own_deck()
    {
        var state = Begin("trail", out var game);
        var card = TestKit.Zone(state, "hand|p1")[0];
        var steps = JsonNode.Parse(Json("trail"))!["components"]!.AsArray().Single(c => c!["id"]!.GetValue<string>() != "marker")!["items"]!
            .AsArray()[int.Parse(card[1..]) - 2]!["props"]!["steps"]!.GetValue<int>();
        var deck = TestKit.Zone(state, "deck|p1").Length;
        Assert.Null(Do(game, ref state, "p1", "play", card));
        Assert.Equal(steps, TestKit.PlayerVar(state, "p1", "score").GetInt32());
        Assert.Equal(["c1"], TestKit.Zone(state, $"path@{steps}"));
        Assert.Equal([card], TestKit.Zone(state, "discard|p1"));
        Assert.Equal((3, deck - 1), (TestKit.Zone(state, "hand|p1").Length, TestKit.Zone(state, "deck|p1").Length));
        Assert.Equal("p2", TestKit.Current(state));
    }

    [Fact]
    public void Trail_an_empty_deck_is_made_from_the_discards()
    {
        var state = Begin("trail", out var game);
        var hand = TestKit.Zone(state, "hand|p1");
        state = Put(state, "discard|p1", TestKit.Zone(state, "deck|p1"));
        Assert.Empty(TestKit.Zone(state, "deck|p1"));
        Assert.Null(Do(game, ref state, "p1", "play", hand[0]));
        Assert.Empty(TestKit.Zone(state, "discard|p1"));
        Assert.Equal((3, 3), (TestKit.Zone(state, "hand|p1").Length, TestKit.Zone(state, "deck|p1").Length));
        Assert.DoesNotContain(hand[0], TestKit.Zone(state, "hand|p1").Concat(TestKit.Zone(state, "deck|p1")).Where(c => c == hand[0]).Skip(1));
    }

    [Fact]
    public void Trail_the_setting_adds_the_long_cards_and_the_rule_that_fills_the_hand()
    {
        var plain = Begin("trail", out _);
        var longer = Begin("trail", out var game, """{"longCards":true}""");
        int Cards(JsonDocument s) => TestKit.Zone(s, "deck|p1").Length + TestKit.Zone(s, "hand|p1").Length;
        Assert.Equal((6, 8), (Cards(plain), Cards(longer)));
        // When the next turn starts, the rule the setting turns on fills that player's hand to four.
        Assert.Null(Do(game, ref longer, "p1", "play", TestKit.Zone(longer, "hand|p1")[0]));
        Assert.Equal(4, TestKit.Zone(longer, "hand|p2").Length);
        Assert.Null(Do(With("trail", null), ref plain, "p1", "play", TestKit.Zone(plain, "hand|p1")[0]));
        Assert.Equal(3, TestKit.Zone(plain, "hand|p2").Length);
    }

    // ── Snatch ──

    [Fact]
    public void Snatch_anyone_may_act_and_the_first_to_snatch_a_star_takes_the_pile()
    {
        var state = Begin("snatch", out var game);
        Assert.Equal("Nothing to snatch", Do(game, ref state, "p2", "snatch"));
        // Tiles are Sun, Moon, Star in turn: c3 is a star, c1 is not.
        state = Put(state, "middle", "c3", "c1");
        Assert.Equal("Not a star", Do(game, ref state, "p2", "snatch"));
        state = Put(state, "middle", "c3");
        // It is nobody's turn: the second seat is as free to take it as the first.
        Assert.Null(Do(game, ref state, "p2", "snatch"));
        Assert.Equal(["c1", "c3"], TestKit.Zone(state, "won|p2"));
        Assert.Equal("Nothing to snatch", Do(game, ref state, "p1", "snatch"));
        Assert.Null(Do(game, ref state, "p1", "turnOver"));
        Assert.Null(Do(game, ref state, "p2", "turnOver"));
    }

    // ── Rounds ──

    private static string? Offer(CompiledGame game, ref JsonDocument state, string player, int n) =>
        TestKit.Do(game, ref state, player, "offer", new Dictionary<string, object> { ["askNumber"] = n }).Rejection;

    [Fact]
    public void Rounds_the_bids_decide_who_buys_first_and_a_round_goes_through_its_three_stages()
    {
        var state = Begin("rounds", out var game, players: 3);
        Assert.Null(Offer(game, ref state, "p1", 2));
        Assert.Null(Offer(game, ref state, "p2", 5));
        Assert.Equal("play", TestKit.Phase(state));
        Assert.Null(Offer(game, ref state, "p3", 3));
        Assert.Equal(8, TestKit.PlayerVar(state, "p1", "coins").GetInt32());

        // Everyone has bid: buying starts with the highest bid, then the next highest of those still to buy.
        Assert.Equal(("buy", "p2"), (TestKit.Phase(state), TestKit.Current(state)));
        var bought = TestKit.Zone(state, "market")[0];
        Assert.Null(Do(game, ref state, "p2", "take", bought));
        Assert.Equal("p3", TestKit.Current(state));
        Assert.Null(Do(game, ref state, "p3", "take", TestKit.Zone(state, "market")[0]));
        Assert.Equal("p1", TestKit.Current(state));
        Assert.Null(Do(game, ref state, "p1", "take", TestKit.Zone(state, "market")[0]));

        Assert.Equal("build", TestKit.Phase(state));
        for (var i = 0; i < 3; i++) Assert.Null(Do(game, ref state, TestKit.Current(state), "build"));
        // Goods are worth 1 to 4 in turn (c1 is 1, c2 is 2, …): building scores what the store holds.
        var worth = (int.Parse(bought[1..]) - 1) % 4 + 1;
        Assert.Equal(worth, TestKit.PlayerVar(state, "p2", "score").GetInt32());
        Assert.Equal(7, TestKit.PlayerVar(state, "p2", "coins").GetInt32());

        // A new round: bids are gone, the row is four new goods and the old one is in the bin.
        Assert.Equal(("play", 2), (TestKit.Phase(state), TestKit.GlobalVar(state, "round").GetInt32()));
        Assert.Equal(0, TestKit.PlayerVar(state, "p2", "bid").GetInt32());
        Assert.Equal((4, 1), (TestKit.Zone(state, "market").Length, TestKit.Zone(state, "bin").Length));
    }

    // ── Pairs ──

    [Fact]
    public void Pairs_a_card_goes_to_the_partner_opposite_and_partners_win_together()
    {
        var state = Begin("pairs", out var game, players: 4);
        var card = TestKit.Zone(state, "hand|p1")[0];
        Assert.Null(Do(game, ref state, "p1", "give", card));
        // The partner of the first seat is the third.
        Assert.Equal([card], TestKit.Zone(state, "pile|p3"));
        Assert.Equal((int.Parse(card[1..]) - 1) % 6 + 1, TestKit.PlayerVar(state, "p1", "score").GetInt32());

        while (!state.RootElement.TryGetProperty("result", out var over) || over.ValueKind == JsonValueKind.Null)
        {
            var p = TestKit.Current(state);
            Assert.Null(Do(game, ref state, p, "give", TestKit.Zone(state, $"hand|{p}")[0]));
        }
        var winners = state.RootElement.GetProperty("result").GetProperty("winners").EnumerateArray().Select(w => w.GetString()!).Order().ToArray();
        Assert.Contains(string.Join(",", winners), new[] { "p1,p3", "p2,p4", "p1,p2,p3,p4" });
    }

    private static string? On(CompiledGame game, ref JsonDocument state, string player, string type, string piece, string space) =>
        TestKit.Do(game, ref state, player, type, new Dictionary<string, object> { ["this"] = piece, ["target"] = space }).Rejection;

    // ── Patch ──

    [Fact]
    public void Patch_a_tile_is_laid_beside_another_only_where_the_edges_match()
    {
        var state = Begin("patch", out var game);
        // Setup put one tile on the painted space.
        Assert.Single(TestKit.Zone(state, "land@2,2"));
        // c1 is all field; c2 has a road on its upper edge only.
        state = Put(state, "land@2,2", TestKit.Zone(state, "land@2,2")[0]);
        state = Put(state, "stack", TestKit.Zone(state, "land@2,2")[0]);
        state = Put(state, "land@2,2", "c1");
        state = Put(state, "row", "c2");

        // Below c1, its upper road would meet c1's field.
        Assert.Equal("Edges differ", On(game, ref state, "p1", "lay", "c2", "land@3,2"));
        // Not beside any tile: no such choice.
        Assert.NotNull(On(game, ref state, "p1", "lay", "c2", "land@0,0"));
        // Above c1 its lower edge is field, as c1's upper edge is.
        Assert.Null(On(game, ref state, "p1", "lay", "c2", "land@1,2"));
        Assert.Equal(["c2"], TestKit.Zone(state, "land@1,2"));
        Assert.Equal(1, TestKit.PlayerVar(state, "p1", "score").GetInt32());

        // c1 has a shrine and c2 has none: a worker settles on the one, once.
        var worker = TestKit.Zone(state, "camp|p2")[0];
        Assert.NotNull(On(game, ref state, "p2", "settle", worker, "land@1,2"));
        Assert.Null(On(game, ref state, "p2", "settle", worker, "land@2,2"));
        Assert.Equal(3, TestKit.PlayerVar(state, "p2", "score").GetInt32());
        Assert.NotNull(On(game, ref state, "p1", "settle", TestKit.Zone(state, "camp|p1")[0], "land@2,2"));
    }

    // ── Reach ──

    [Fact]
    public void Reach_going_along_a_link_costs_its_number_and_the_town_is_then_held()
    {
        var state = Begin("reach", out var game);
        var cart = "c1";
        var from = state.RootElement.GetProperty("zones").EnumerateObject().First(z => z.Value.EnumerateArray().Any(x => x.GetString() == cart)).Name;
        // Every town has one link that costs 1: s1-s2, s3-s4, s5-s6, s7-s8, s9-s1.
        var near = new Dictionary<string, string> { ["s1"] = "s2", ["s2"] = "s1", ["s3"] = "s4", ["s4"] = "s3", ["s5"] = "s6", ["s6"] = "s5", ["s7"] = "s8", ["s8"] = "s7", ["s9"] = "s1" };
        var to = $"map@{near[from.Split('@')[1]]}";

        Assert.Null(On(game, ref state, "p1", "go", cart, to));
        Assert.Equal(3, TestKit.PlayerVar(state, "p1", "coins").GetInt32());
        Assert.Equal([cart], TestKit.Zone(state, to).Where(x => x == cart).ToArray());

        Assert.Null(Do(game, ref state, "p2", "rest"));
        Assert.Equal(6, TestKit.PlayerVar(state, "p2", "coins").GetInt32());
        // A held town is no longer a choice, and with no coins every other town is too far.
        Assert.NotNull(On(game, ref state, "p1", "go", cart, to));
        state = TestKit.Edit(state, s => TestKit.SetPlayerVar(s, "p1", "coins", 0));
        Assert.Equal("Too far", On(game, ref state, "p1", "go", cart, from));
    }

    // ── Plots ──

    private static string[] Targets(CompiledGame game, JsonDocument state, string player, string type) =>
        GameEngine.GetLegalActions(game, state.RootElement, player).Where(a => a.Type == type).Select(a => a.Params["target"].ToString()!).Distinct().Order().ToArray();

    private static int Var(CompiledGame game, JsonDocument state, string player, string id) =>
        GameEngine.Project(game, state.RootElement, player).RootElement.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == player)
            .GetProperty("vars").EnumerateArray().Single(v => v.GetProperty("id").GetString() == id).GetProperty("value").GetInt32();

    [Fact]
    public void Plots_each_player_plants_on_a_board_of_their_own_and_like_seeds_side_by_side_score()
    {
        var state = Begin("plots", out var game);
        // Each player's post starts on the same square of their own plot.
        Assert.Equal(["c37"], TestKit.Zone(state, "plot|p1@0,0"));
        Assert.Equal(["c38"], TestKit.Zone(state, "plot|p2@0,0"));
        // c1 and c4 are corn, c2 is bean.
        state = Put(state, "bag", TestKit.Zone(state, "stall"));
        state = Put(state, "stall", "c1", "c4", "c2");

        // Only my own plot's empty squares can be chosen.
        Assert.All(Targets(game, state, "p1", "plant"), t => Assert.StartsWith("plot|p1@", t));
        Assert.Equal(8 * 3, GameEngine.GetLegalActions(game, state.RootElement, "p1").Count(a => a.Type == "plant"));
        Assert.NotNull(On(game, ref state, "p1", "plant", "c1", "plot|p2@1,1"));
        Assert.NotNull(On(game, ref state, "p1", "plant", "c1", "plot|p1@0,0"));

        // The middle square is painted rich on every player's plot.
        Assert.Null(On(game, ref state, "p1", "plant", "c1", "plot|p1@1,1"));
        Assert.Equal(2, TestKit.PlayerVar(state, "p1", "score").GetInt32());
        Assert.Null(On(game, ref state, "p2", "plant", "c2", "plot|p2@1,1"));
        // Corn beside my corn scores; the bean on the same square of the other plot is not beside it.
        Assert.Null(On(game, ref state, "p1", "plant", "c4", "plot|p1@1,2"));
        Assert.Equal(3, TestKit.PlayerVar(state, "p1", "score").GetInt32());

        // Everyone is shown both plots, each under its owner.
        var boards = GameEngine.Project(game, state.RootElement, "p2").RootElement.GetProperty("boards").EnumerateArray().ToList();
        Assert.Equal(["p1", "p2"], boards.Select(b => b.GetProperty("owner").GetString()).ToArray());
    }

    // ── Lines ──

    [Fact]
    public void Lines_a_link_is_claimed_for_its_cost_then_counted_in_a_chain_and_ridden_along()
    {
        var state = Begin("lines", out var game);
        string Link(string a, string b) => Targets(game, state, "p1", "claim").Concat(Targets(game, state, "p2", "claim")).First(t => t.Contains(a + "-" + b) || t.Contains(b + "-" + a));
        Assert.Equal(11, Targets(game, state, "p1", "claim").Length);
        var (first, second) = (Link("s1", "s2"), Link("s2", "s3"));

        Assert.Null(TestKit.Do(game, ref state, "p1", "claim", new Dictionary<string, object> { ["target"] = first }).Rejection);
        Assert.Equal(2, TestKit.PlayerVar(state, "p1", "coins").GetInt32());
        Assert.Equal(1, Var(game, state, "p1", "chain"));
        // A link that is owned is no longer a choice.
        Assert.DoesNotContain(first, Targets(game, state, "p2", "claim"));
        Assert.Null(Do(game, ref state, "p2", "rest"));
        Assert.Equal(4, TestKit.PlayerVar(state, "p2", "coins").GetInt32());

        Assert.Null(TestKit.Do(game, ref state, "p1", "claim", new Dictionary<string, object> { ["target"] = second }).Rejection);
        Assert.Equal(0, TestKit.PlayerVar(state, "p1", "coins").GetInt32());
        Assert.Equal(2, Var(game, state, "p1", "chain"));
        Assert.Equal(0, Var(game, state, "p2", "chain"));
        // With no coins, no link can be paid for.
        Assert.Empty(Targets(game, state, "p1", "claim"));
        // The table is told whose each link is.
        var links = GameEngine.Project(game, state.RootElement, "p2").RootElement.GetProperty("boards")[0].GetProperty("links").EnumerateArray()
            .Where(l => l.GetProperty("color").ValueKind == JsonValueKind.String).ToList();
        Assert.Equal(2, links.Count);
        Assert.All(links, l => Assert.Contains("Player 1", l.GetProperty("label").GetString()));

        // A rider goes only where its player's links lead.
        state = Put(state, "map@s5", "c2");
        state = Put(state, "map@s1", "c1");
        Assert.Null(Do(game, ref state, "p2", "rest"));
        Assert.Equal(["map@s2", "map@s3"], Targets(game, state, "p1", "ride"));
        Assert.Null(On(game, ref state, "p1", "ride", "c1", "map@s3"));
        Assert.Equal(2, TestKit.PlayerVar(state, "p1", "coins").GetInt32());
        Assert.Empty(Targets(game, state, "p2", "ride"));
    }

    // ── Spread ──

    [Fact]
    public void Spread_the_board_grows_where_a_tile_is_laid_and_a_turned_tile_shows_another_side()
    {
        var state = Begin("spread", out var game);
        // c1 is all field; c2 has a road on its upper side only.
        state = Put(state, "stack", TestKit.Zone(state, "land@0,0").Concat(TestKit.Zone(state, "row")).ToArray());
        state = Put(state, "land@0,0", "c1");
        state = Put(state, "row", "c2");

        // The board began as one space: the spaces round it were made when the first tile was put there.
        Assert.Equal(["land@-1,0", "land@0,-1", "land@0,1"], Targets(game, state, "p1", "lay"));
        Assert.Equal("Sides differ", On(game, ref state, "p1", "lay", "c2", "land@1,0"));
        // A quarter turn: the road now faces right, and field faces up.
        Assert.Null(Do(game, ref state, "p1", "turn", "c2"));
        Assert.Equal(["land@-1,0", "land@0,1", "land@1,0"], Targets(game, state, "p1", "lay"));
        Assert.Null(On(game, ref state, "p1", "lay", "c2", "land@1,0"));
        Assert.Equal(["c2"], TestKit.Zone(state, "land@1,0"));
        Assert.Equal(1, Var(game, state, "p1", "group"));

        // The board grew again: there is now a space two below the first.
        var tile = TestKit.Zone(state, "row")[0];
        state = Put(state, "stack", tile);
        state = Put(state, "row", "c17");
        Assert.Contains("land@2,0", Targets(game, state, "p2", "lay"));
        var view = GameEngine.Project(game, state.RootElement, "p2").RootElement.GetProperty("boards")[0];
        // Rows -1 to 2 and columns -1 to 1, laid out afresh: the first space is no longer the whole picture.
        Assert.Equal(12, view.GetProperty("spaces").GetArrayLength());
        var origin = view.GetProperty("spaces").EnumerateArray().Single(sp => sp.GetProperty("id").GetString() == "0,0");
        Assert.Equal("row 2, column 2", origin.GetProperty("label").GetString());
        Assert.InRange(origin.GetProperty("w").GetDouble(), 33, 34);
        // Four turns bring a tile back to where it was.
        for (var i = 0; i < 4; i++) Assert.Null(Do(game, ref state, "p2", "turn", "c17"));
        Assert.Null(Do(game, ref state, "p2", "toss", "c17"));
        Assert.Equal(["c17"], TestKit.Zone(state, "bin"));
    }

    /// <summary>A hex board grows the same way, with its odd rows still shifted half a cell when the rows above the first are added.</summary>
    [Fact]
    public void A_growing_hex_board_makes_the_six_cells_round_a_piece()
    {
        var def = JsonNode.Parse(Json("spread"))!;
        def["boards"]![0]!["generate"] = JsonNode.Parse("""{ "kind": "hex", "rows": 1, "cols": 1, "grows": true }""");
        var game = TestKit.Compile(def);
        var state = TestKit.Start(game, 2, 1);
        var board = GameEngine.Project(game, state.RootElement, "p1").RootElement.GetProperty("boards")[0];
        Assert.Equal(["-1,-1", "-1,0", "0,-1", "0,0", "0,1", "1,-1", "1,0"], board.GetProperty("spaces").EnumerateArray().Select(sp => sp.GetProperty("id").GetString()!).Order(StringComparer.Ordinal).ToArray());
        var r = GameEngine.Simulate(game, 2, 20, 1, CancellationToken.None);
        Assert.Empty(r.RuleErrors);
        Assert.Equal((20, 0, 0), (r.Completed, r.DeadEnds, r.LimitHits));
    }

    [Fact]
    public void A_board_only_grows_where_it_can_and_per_player_pieces_alone_start_on_a_players_own_board()
    {
        var track = JsonNode.Parse(Json("spread"))!;
        track["boards"]![0]!["generate"] = JsonNode.Parse("""{ "kind": "track", "count": 4, "grows": true }""");
        Assert.Contains(TestKit.Validate(track).Diagnostics, d => d.Severity == Diagnostic.Error && d.Message.Contains("Only grid and hex boards grow"));

        var shared = JsonNode.Parse(Json("plots"))!;
        shared["components"]![1]!.AsObject().Remove("scope");
        Assert.Contains(TestKit.Validate(shared).Diagnostics, d => d.Severity == Diagnostic.Error && d.Message.Contains("only per-player pieces can start there"));
    }
}
