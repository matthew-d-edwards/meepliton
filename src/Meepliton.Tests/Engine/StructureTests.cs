using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Section 14: pieces holding pieces, creating and destroying pieces, sets, piece parts and races.</summary>
public class StructureTests
{
    private static JsonDocument Run(string setup, int players = 2) => Start(Game(StructureWith(setup)), players);

    private static string? Fails(string setup)
    {
        try
        {
            Run(setup).Dispose();
            return null;
        }
        catch (InvalidOperationException e)
        {
            return e.Message;
        }
    }

    private static JsonElement Var(JsonDocument state, string name) => GlobalVar(state, name);

    // ---- 14.1 a piece is a place ----

    [Fact]
    public void Pieces_can_be_stacked_and_travel_with_what_they_carry()
    {
        using var state = Run("move(c2, on(c1)); move(c3, on(c2)); move(c1, camp);");
        Assert.Equal(["c1"], Zone(state, "camp"));
        Assert.Equal(["c2"], Zone(state, "on@c1"));
        Assert.Equal(["c3"], Zone(state, "on@c2"));
        Assert.False(state.RootElement.GetProperty("zones").TryGetProperty("on@c3", out _)); // nothing on c3: no entry
    }

    [Fact]
    public void Places_on_pieces_work_like_any_place_and_holder_names_the_piece_below()
    {
        var game = Game(StructureWith("move(c2, on(c1)); move(c3, on(c1)); r = [holder(c2), holder(c1), count(on(c1)), last(on(c1)), str(zoneOf(c2))];"));
        using var state = Start(game);
        Assert.Equal("""["c1",null,2,"c3","on@c1"]""", Var(state, "r").GetRawText().Replace(" ", ""));
    }

    [Fact]
    public void Move_top_shuffle_and_move_all_accept_places_on_pieces()
    {
        using var stacked = Run("move(take(reverse(pool), 3), on(c1)); shuffle(on(c1));");
        Assert.Equal(["c7", "c8", "c9"], Zone(stacked, "on@c1").OrderBy(x => x).ToArray());
        using var emptied = Run("move(take(reverse(pool), 3), on(c1)); move(on(c1), camp);");
        Assert.Equal(["c9", "c8", "c7"], Zone(emptied, "camp"));
        Assert.False(emptied.RootElement.GetProperty("zones").TryGetProperty("on@c1", out _));
    }

    [Theory]
    [InlineData("move(c1, on(c1));")]
    [InlineData("move(c2, on(c1)); move(c1, on(c2));")]
    [InlineData("move(c2, on(c1)); move(c3, on(c2)); move(c1, on(c3));")]
    public void A_piece_cannot_carry_itself(string setup)
    {
        Assert.Contains("on itself or on something it carries", Fails(setup));
    }

    [Fact]
    public void Nesting_is_limited_to_eight_pieces_deep()
    {
        string Chain(int top) => "foreach (i in range(2, " + top + ")) { move(\"c\" + str(i), on(\"c\" + str(i - 1))); }";
        Assert.Null(Fails(Chain(8)));
        Assert.Contains("at most 8 deep", Fails(Chain(9)));
        // Moving a tall stack onto another piece counts everything it carries.
        Assert.Contains("at most 8 deep", Fails(Chain(8) + " move(c1, on(c9));"));
    }

    [Fact]
    public void A_stack_survives_saving_and_loading()
    {
        var game = Game(StructureWith("move(c2, on(c1)); move(c3, on(c2)); move(c1, camp);"));
        using var state = Start(game);
        using var again = JsonDocument.Parse(state.RootElement.GetRawText());
        var reloaded = GameEngine.LoadFromState(again.RootElement);
        using var view = GameEngine.Project(reloaded, again.RootElement, "p1");
        var camp = view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "camp");
        var card = camp.GetProperty("cards")[0];
        Assert.Equal("c2", card.GetProperty("on")[0].GetProperty("id").GetString());
        Assert.Equal("c3", card.GetProperty("on")[0].GetProperty("on")[0].GetProperty("id").GetString());
        Assert.False(card.GetProperty("on")[0].GetProperty("on")[0].TryGetProperty("on", out _));
    }

    [Fact]
    public void Loading_a_state_with_pieces_stacked_in_a_loop_is_refused()
    {
        var game = Game(StructureWith("move(c2, on(c1));"));
        using var state = Start(game);
        using var broken = Edit(state, s => Arrange(s, "pool", ("on@c1", ["c2"]), ("on@c2", ["c1"])));
        Assert.Throws<ArgumentException>(() => GameEngine.Project(game, broken.RootElement, "p1"));
    }

    [Fact]
    public void What_lies_on_a_piece_follows_the_visibility_of_the_place_it_is_in()
    {
        var game = Game(StructureWith("move(c2, on(c1)); move(c1, vault); move(c4, on(c3)); move(c3, camp); move(c5, on(c3)); reveal(c5, \"nobody\");"));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var zones = view.RootElement.GetProperty("zones").EnumerateArray().ToDictionary(z => z.GetProperty("id").GetString()!);
        Assert.Equal(JsonValueKind.Null, zones["vault"].GetProperty("cards").ValueKind);
        var carried = zones["camp"].GetProperty("cards")[0].GetProperty("on");
        Assert.Equal(["c4"], carried.EnumerateArray().Select(c => c.GetProperty("id").GetString()!).ToArray()); // c5 is hidden
    }

    // ---- 14.2 create and destroy ----

    [Fact]
    public void Created_pieces_get_deterministic_ids_start_in_the_place_and_fire_moved_from_nowhere()
    {
        var game = Game(StructureWith("create(\"flag\", camp, 3); create(\"flag\", on(c1)); r = zoneOf(\"flag#4\");"));
        using var a = Start(game);
        using var b = Start(game);
        Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
        Assert.Equal(["flag#1", "flag#2", "flag#3"], Zone(a, "camp"));
        Assert.Equal(["flag#4"], Zone(a, "on@c1"));
        Assert.Equal(4, Var(a, "made").GetInt32());
        Assert.Equal(4, a.RootElement.GetProperty("supply").GetProperty("spawned").GetInt64());
    }

    [Fact]
    public void Created_pieces_have_their_declared_state_and_can_be_changed_and_saved()
    {
        var game = Game(StructureWith("create(\"flag\", camp); last(camp).hits += 2; r = last(camp).hits;"));
        using var state = Start(game);
        Assert.Equal(2, Var(state, "r").GetInt32());
        using var again = JsonDocument.Parse(state.RootElement.GetRawText());
        var reloaded = GameEngine.LoadFromState(again.RootElement);
        Assert.Equal(reloaded.ContentHash, game.ContentHash);
        using var view = GameEngine.Project(reloaded, again.RootElement, "p1");
        var camp = view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "camp");
        Assert.Equal(2, camp.GetProperty("cards")[0].GetProperty("props").GetProperty("hits").GetInt32());
    }

    [Fact]
    public void Destroying_a_piece_removes_everything_on_it_and_fires_no_moved()
    {
        var game = Game(StructureWith("move(c2, on(c1)); move(c3, on(c2)); destroy(c1); r = count(pool);"));
        using var state = Start(game);
        Assert.Equal(6, Var(state, "r").GetInt32());
        Assert.Equal(0, Var(state, "made").GetInt32());
        Assert.DoesNotContain("c1", Zone(state, "pool"));
        var destroyed = state.RootElement.GetProperty("supply").GetProperty("destroyed").EnumerateArray().Select(x => x.GetString()!).ToArray();
        Assert.Equal(["c1", "c2", "c3"], destroyed.OrderBy(x => x).ToArray());

        using var again = JsonDocument.Parse(state.RootElement.GetRawText());
        var reloaded = GameEngine.LoadFromState(again.RootElement); // the pieces stay gone after a reload
        Assert.True(GameEngine.Apply(reloaded, again.RootElement, "p1", Action("finish")).Accepted);
    }

    [Fact]
    public void Destroying_takes_each_of_a_list_and_nothing_at_all_is_allowed()
    {
        var game = Game(StructureWith("move(c2, on(c1)); destroy([c1, c2]); destroy(last(camp)); destroy(filter(pool, x => false)); r = count(pool);"));
        using var state = Start(game);
        Assert.Equal(7, Var(state, "r").GetInt32());
    }

    [Fact]
    public void Destroying_a_created_piece_leaves_no_trace_but_its_number_is_not_reused()
    {
        var game = Game(StructureWith("create(\"flag\", camp, 2); destroy(last(camp)); create(\"flag\", camp);"));
        using var state = Start(game);
        Assert.Equal(["flag#1", "flag#3"], Zone(state, "camp"));
        Assert.Empty(state.RootElement.GetProperty("supply").GetProperty("destroyed").EnumerateArray());
    }

    [Theory]
    [InlineData(1991, true)]   // the nine units plus these make exactly 2,000
    [InlineData(1992, false)]
    public void A_game_can_hold_at_most_the_piece_limit(int n, bool allowed)
    {
        var d = WithSections(StructureWith($"create(\"flag\", camp, {n});"));
        d.Remove("rules"); // each creation would otherwise fire the counting rule
        var game = Compile(d);
        if (allowed) Start(game).Dispose();
        else Assert.Contains("at most 2,000 pieces", Assert.Throws<InvalidOperationException>(() => Start(game)).Message);
        Assert.Contains("negative", Fails("create(\"flag\", camp, -1);"));
    }

    [Fact]
    public void Triggered_rules_see_every_created_piece()
    {
        Assert.Contains("triggered rules fired", Fails("create(\"flag\", camp, 250);"));
    }

    [Fact]
    public void Creating_checks_the_piece_type_in_the_validator()
    {
        var d = WithSections(Structure.Replace("\"setup\"", "\"x\""));
        d["setup"] = "create(\"nothing\", camp);";
        Assert.Contains("there is no piece type 'nothing'", Diagnose(d));
        d = WithSections("""
            "components": [ { "id": "grid", "zone": "box", "product": { "n": [1, 2] } }, { "id": "mine", "zone": "own", "scope": "player" } ],
            "zones": [ { "id": "box", "scope": "shared" }, { "id": "own", "scope": "player" } ]
            """);
        d["setup"] = "create(\"grid\", box);";
        Assert.Contains("cannot be made during play", Diagnose(d));
        d["setup"] = "create(\"mine\", box);";
        Assert.Contains("cannot be made during play", Diagnose(d));
    }

    // ---- 14.3 sets and list properties ----

    [Theory]
    [InlineData("intersect([1, 2, 3, 2], [3, 2, 5])", "[2,3]")]
    [InlineData("intersect([\"a\"], [])", "[]")]
    [InlineData("union([1, 2, 2], [2, 3, 1])", "[1,2,3]")]
    [InlineData("count([1, 2, 3, 4], x => x > 2)", "2")]
    [InlineData("count([], x => true)", "0")]
    public void Set_functions_keep_first_seen_order_without_repeats(string expression, string expected)
    {
        Assert.Equal(expected, Evaluate(expression).GetRawText().Replace(" ", ""));
    }

    [Fact]
    public void Piece_properties_may_be_lists()
    {
        var value = EvaluateWith("""
            "components": [ { "id": "k", "zone": "box", "props": { "symbols": ["a", "b"] } },
                            { "id": "m", "zone": "box", "props": { "symbols": ["b", "c"] } } ]
            """, "first(intersect(first(box).symbols, last(box).symbols))");
        Assert.Equal("b", value.GetString());
    }

    [Fact]
    public void A_list_property_must_hold_only_plain_values()
    {
        var d = WithSections("""
            "components": [ { "id": "k", "zone": "box", "props": { "symbols": [["a"]] } } ]
            """);
        Assert.NotNull(Diagnose(d));
    }

    // ---- 14.4 parts ----

    [Fact]
    public void A_face_made_of_parts_projects_each_part_with_its_label_and_image()
    {
        var game = Game(SymbolRace);
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var left = view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "left");
        var parts = left.GetProperty("cards")[0].GetProperty("parts").EnumerateArray().ToList();
        Assert.Equal(["sun", "key", "leaf"], parts.Select(p => p.GetProperty("value").GetString()!).ToArray());
        Assert.Equal(["sun", "key", "leaf"], parts.Select(p => p.GetProperty("label").GetString()!).ToArray());
        Assert.All(parts, p => Assert.Equal(JsonValueKind.Null, p.GetProperty("image").ValueKind)); // no asset by that name
    }

    [Fact]
    public void A_part_image_names_an_asset()
    {
        var d = WithSections(SymbolRace);
        d["assets"] = System.Text.Json.Nodes.JsonNode.Parse("""[ { "name": "sun", "id": "asset-sun" } ]""");
        var game = Compile(d);
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var left = view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "left");
        var sun = left.GetProperty("cards")[0].GetProperty("parts")[0];
        Assert.Equal("asset-sun", sun.GetProperty("image").GetProperty("id").GetString());
    }

    [Fact]
    public void Part_looks_must_be_lambdas_and_may_use_the_card()
    {
        var d = WithSections(SymbolRace);
        d["view"]!["card"]!["partLabel"] = "card.id";
        Assert.Contains("lambda", Diagnose(d));
        d["view"]!["card"]!["partLabel"] = "s => s + card.id + zzz";
        Assert.Contains("Unknown name 'zzz'", Diagnose(d));
        d["view"]!["card"]!["partLabel"] = "s => s + card.id";
        Assert.Null(Diagnose(d));
    }

    [Fact]
    public void A_lambda_is_still_refused_in_every_other_slot()
    {
        var d = MinimalDefinition();
        d["setup"] = "r = x => x;";
        Assert.NotNull(Diagnose(d));
        d = MinimalDefinition();
        d["vars"]![0]!["compute"] = "x => x";
        Assert.NotNull(Diagnose(d));
    }

    // ---- 14.5 races ----

    [Fact]
    public void Two_players_can_both_be_legal_and_only_the_first_claim_wins()
    {
        var game = Game(SymbolRace);
        var state = Start(game);
        foreach (var p in new[] { "p1", "p2" })
        {
            var legal = GameEngine.GetLegalActions(game, state.RootElement, p);
            Assert.Equal(["sun"], legal.Select(l => l.Params["symbol"].GetString()!).ToArray()); // the requirement narrows the list
        }

        Assert.True(Do(game, ref state, "p1", "claim", new { symbol = "sun" }).Accepted);
        var late = Do(game, ref state, "p2", "claim", new { symbol = "sun" });
        Assert.False(late.Accepted);
        Assert.Equal("Not the shared symbol.", late.Rejection);

        // The rejected claim changed nothing: p1 has the card, the next pair is on the table, p2 still may play.
        Assert.Equal(["c1"], Zone(state, "won|p1"));
        Assert.Empty(Zone(state, "won|p2"));
        Assert.Equal(["c3"], Zone(state, "left"));
        Assert.Equal("spot", Phase(state));
        Assert.Equal(["owl"], GameEngine.GetLegalActions(game, state.RootElement, "p2").Select(l => l.Params["symbol"].GetString()!).ToArray());

        var second = Do(game, ref state, "p2", "claim", new { symbol = "owl" });
        Assert.True(second.GameOver);
        Assert.Single(Zone(state, "won|p2"));
    }

    [Fact]
    public void The_same_claim_arriving_twice_is_settled_in_arrival_order_whoever_submits_first()
    {
        var game = Game(SymbolRace);
        var state = Start(game);
        Assert.True(Do(game, ref state, "p2", "claim", new { symbol = "sun" }).Accepted);
        Assert.False(Do(game, ref state, "p1", "claim", new { symbol = "sun" }).Accepted);
        Assert.Single(Zone(state, "won|p2"));
        Assert.Empty(Zone(state, "won|p1"));
    }

    // ---- everything together ----

    [Theory]
    [InlineData("symbol-race", 2)]
    [InlineData("structure", 2)]
    public void The_pressure_games_simulate_cleanly(string name, int players)
    {
        var (_, sections, _) = Finishable.Single(f => f.Name == name);
        var report = GameEngine.Simulate(Game(sections), players, 40, 7, CancellationToken.None);
        Assert.Equal(40, report.Completed);
        Assert.Equal(0, report.DeadEnds);
        Assert.Equal(0, report.LimitHits);
        Assert.Empty(report.RuleErrors);
    }

    [Fact]
    public void Existing_games_do_not_gain_state_keys()
    {
        using var state = Start(Example("euchre"), 4);
        Assert.False(state.RootElement.TryGetProperty("supply", out _));
    }
}
