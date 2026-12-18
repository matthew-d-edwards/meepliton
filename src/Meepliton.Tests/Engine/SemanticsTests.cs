using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

public class SemanticsTests
{
    [Theory]
    [InlineData("7 / 2", 3)]
    [InlineData("-7 / 2", -4)]
    [InlineData("7 / -2", -4)]
    [InlineData("-7 / -2", 3)]
    [InlineData("6 / 3", 2)]
    [InlineData("-6 / 3", -2)]
    [InlineData("7 % 3", 1)]
    [InlineData("-7 % 3", 2)]
    [InlineData("7 % -3", 1)]
    [InlineData("-7 % -3", 2)]
    [InlineData("0 % 5", 0)]
    [InlineData("2 + 3 * 4 - 1", 13)]
    [InlineData("-(2 + 3)", -5)]
    [InlineData("9223372036854775807 - 1", 9223372036854775806)]
    public void Integer_arithmetic_uses_floor_division_and_euclidean_modulo(string expr, long expected)
    {
        Assert.Equal(expected, Evaluate(expr).GetInt64());
    }

    [Theory]
    [InlineData("1 / 0")]
    [InlineData("1 % 0")]
    [InlineData("9223372036854775807 + 1")]
    [InlineData("9223372036854775807 * 2")]
    [InlineData("1 + true")]
    [InlineData("\"a\" < 1")]
    [InlineData("1 and true")]
    [InlineData("not 1")]
    [InlineData("-\"a\"")]
    [InlineData("1 ? 2 : 3")]
    [InlineData("at([1, 2], 5)")]
    [InlineData("range(1, 5000)")]
    [InlineData("random(5, 1)")]
    public void Type_errors_and_overflow_are_rule_errors(string expr)
    {
        // random() is allowed in setup, so it reaches the runtime check; the rest fail at runtime too.
        Assert.NotNull(EvaluationError(expr));
    }

    [Fact]
    public void And_and_or_short_circuit()
    {
        Assert.False(Evaluate("false and (1 / 0 == 1)").GetBoolean());
        Assert.True(Evaluate("true or (1 / 0 == 1)").GetBoolean());
        Assert.NotNull(EvaluationError("true and (1 / 0 == 1)"));
        Assert.Equal(5, Evaluate("true ? 5 : 1 / 0").GetInt64());
    }

    [Fact]
    public void Plus_concatenates_when_either_side_is_text()
    {
        Assert.Equal("a1", Evaluate("\"a\" + 1").GetString());
        Assert.Equal("1a", Evaluate("1 + \"a\"").GetString());
        Assert.Equal("x: true", Evaluate("\"x: \" + true").GetString());
    }

    [Fact]
    public void Equality_is_structural_and_ordering_works_on_numbers_and_text()
    {
        Assert.True(Evaluate("[1, [2, \"a\"]] == [1, [2, \"a\"]]").GetBoolean());
        Assert.False(Evaluate("[1, 2] == [2, 1]").GetBoolean());
        Assert.False(Evaluate("1 == \"1\"").GetBoolean());
        Assert.True(Evaluate("null == null").GetBoolean());
        Assert.True(Evaluate("\"apple\" < \"banana\"").GetBoolean());
        Assert.True(Evaluate("\"B\" < \"a\"").GetBoolean());
    }

    [Fact]
    public void Zones_coerce_to_lists_of_component_ids_bottom_to_top()
    {
        Assert.Equal(3, Evaluate("count(box)").GetInt64());
        Assert.Equal("c1", Evaluate("first(box)").GetString());
        Assert.Equal("c3", Evaluate("last(box)").GetString());
        Assert.Equal("c3", Evaluate("last(box)").GetString());
        Assert.Equal("c1", Evaluate("first(box)").GetString());
        Assert.Equal(JsonValueKind.Array, Evaluate("filter(box, c => true)").ValueKind);
        Assert.Equal(2, Evaluate("sum(box, c => 1) - 1").GetInt64());
    }

    [Fact]
    public void Component_properties_resolve_and_missing_ones_are_null()
    {
        Assert.Equal(3, Evaluate("sum(box, c => c.n)").GetInt64() - 3);
        Assert.Equal(JsonValueKind.Null, Evaluate("first(box).missing").ValueKind);
        Assert.Equal("box", Evaluate("zoneOf(first(box))").GetString());
        Assert.Equal(JsonValueKind.Null, Evaluate("owner(first(box))").ValueKind);
    }

    [Fact]
    public void Player_properties_resolve_in_order_name_seat_team_vars_zones()
    {
        var d = MinimalDefinition();
        d["meta"]!["teams"] = "seatParity";
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "hand", "scope": "player", "visibility": "owner" }"""));
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "score", "scope": "player", "initial": 7 }"""));
        d["setup"] = "r = [at(players, 1).name, at(players, 1).seat, at(players, 1).team, at(players, 1).score, count(at(players, 1).hand)];";
        var v = Validate(d);
        Assert.True(v.IsValid, string.Join("; ", v.Diagnostics.Select(x => x.Message)));
        using var state = GameEngine.CreateInitialState(v.Game!, Players(2), 3);
        var r = state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r");
        Assert.Equal("[\"Player 2\",1,1,7,0]", r.GetRawText());
    }

    [Fact]
    public void Player_functions_follow_seat_order_and_teams()
    {
        var d = MinimalDefinition();
        d["meta"]!["teams"] = "seatParity";
        d["setup"] = "r = [next(at(players, 3)), prev(at(players, 0)), count(opponents(at(players, 0))), first(teammates(at(players, 0)))];";
        var v = Validate(d);
        using var state = GameEngine.CreateInitialState(v.Game!, Players(4), 3);
        Assert.Equal("[\"p1\",\"p4\",2,\"p3\"]", state.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r").GetRawText());
    }

    [Fact]
    public void List_and_query_functions_behave()
    {
        Assert.Equal("[3,2,1]", Evaluate("reverse([1, 2, 3])").GetRawText());
        Assert.Equal("[1,2,3]", Evaluate("distinct([1, 2, 1, 3, 2])").GetRawText());
        Assert.Equal("[1,2]", Evaluate("take([1, 2, 3], 2)").GetRawText());
        Assert.Equal("[1,2,3,4]", Evaluate("range(1, 4)").GetRawText());
        Assert.Equal("[]", Evaluate("range(4, 1)").GetRawText());
        Assert.Equal("[1,2,3]", Evaluate("flatten([[1], [2, 3]])").GetRawText());
        Assert.Equal(1, Evaluate("indexOf([5, 6, 7], 6)").GetInt64());
        Assert.Equal(-1, Evaluate("indexOf([5, 6, 7], 9)").GetInt64());
        Assert.True(Evaluate("contains([5, 6], 6)").GetBoolean());
        Assert.Equal("[2,4]", Evaluate("filter(range(1, 5), x => x % 2 == 0)").GetRawText());
        Assert.Equal("[2,4,6]", Evaluate("map([1, 2, 3], x => x * 2)").GetRawText());
        Assert.True(Evaluate("any([1, 2], x => x == 2)").GetBoolean());
        Assert.False(Evaluate("all([1, 2], x => x == 2)").GetBoolean());
        Assert.Equal(6, Evaluate("sum([1, 2, 3], x => x)").GetInt64());
        Assert.Equal("b", Evaluate("maxBy([\"a\", \"b\", \"c\"], x => x == \"b\" ? 9 : 1)").GetString());
        Assert.Equal("a", Evaluate("minBy([\"a\", \"b\"], x => 1)").GetString());
        Assert.Equal(JsonValueKind.Null, Evaluate("maxBy([], x => 1)").ValueKind);
        Assert.Equal("[\"c\",\"a\",\"b\"]", Evaluate("sortBy([\"a\", \"b\", \"c\"], x => x == \"c\" ? 0 : 1)").GetRawText());
        Assert.Equal(5, Evaluate("max(2, 5)").GetInt64());
        Assert.Equal(2, Evaluate("min(2, 5)").GetInt64());
        Assert.Equal(3, Evaluate("abs(-3)").GetInt64());
        Assert.Equal("[1, x]", Evaluate("str([1, \"x\"])").GetString());
    }

    [Fact]
    public void Locals_are_block_scoped_and_assignable()
    {
        var d = WithSetup("""
            var total = 0;
            foreach (i in range(1, 4)) {
              var sq = i * i;
              total += sq;
            }
            if (total > 10) {
              var note = "big";
              r = note + str(total);
            }
            """);
        var v = Validate(d);
        Assert.True(v.IsValid);
        using var state = GameEngine.CreateInitialState(v.Game!, Players(1), 1);
        Assert.Equal("big30", GlobalVar(state, "r").GetString());

        var leak = Validate(WithSetup("if (true) { var inner = 1; } r = inner;"));
        Assert.False(leak.IsValid);
    }

    [Fact]
    public void Random_matches_the_splitmix64_reference_stream()
    {
        // SplitMix64 seeded 0 starts 0xE220A8397B1DCDAF; the low 32 bits modulo a power of two bound are exact.
        var d = WithSetup("r = random(0, 4294967295);");
        using var state = GameEngine.CreateInitialState(Validate(d).Game!, Players(1), 0);
        Assert.Equal(0x7B1DCDAFL, GlobalVar(state, "r").GetInt64());
        Assert.Equal(1, state.RootElement.GetProperty("rng").GetProperty("counter").GetInt64());
        Assert.Equal("0", state.RootElement.GetProperty("rng").GetProperty("seed").GetString());
    }

    [Fact]
    public void Random_is_unbiased_and_in_range()
    {
        var d = WithSetup("""
            r = [0, 0, 0];
            var counts = [0, 0, 0];
            foreach (i in range(1, 300)) {
              var k = random(0, 2);
              counts = [counts.x, 0, 0];
            }
            """);
        // Statistical check done through many draws recorded in a list of three counters.
        d["setup"] = """
            var a = 0; var b = 0; var c = 0;
            foreach (i in range(1, 900)) {
              var k = random(0, 2);
              if (k == 0) { a += 1; } else if (k == 1) { b += 1; } else { c += 1; }
            }
            r = [a, b, c];
            """;
        var v = Validate(d);
        Assert.True(v.IsValid, string.Join("; ", v.Diagnostics.Select(x => x.Message)));
        using var state = GameEngine.CreateInitialState(v.Game!, Players(1), 99);
        var counts = GlobalVar(state, "r").EnumerateArray().Select(x => x.GetInt64()).ToArray();
        Assert.Equal(900, counts.Sum());
        Assert.All(counts, n => Assert.InRange(n, 230, 370));
    }

    [Fact]
    public void Shuffle_is_a_permutation_and_depends_on_the_seed()
    {
        var d = MinimalDefinition();
        d["setup"] = "shuffle(box);";
        var game = Validate(d).Game!;
        var orders = Enumerable.Range(1, 12).Select(seed =>
        {
            using var s = GameEngine.CreateInitialState(game, Players(1), (ulong)seed);
            return string.Join(",", Zone(s, "box"));
        }).ToList();
        Assert.All(orders, o => Assert.Equal("c1,c2,c3", string.Join(",", o.Split(',').OrderBy(x => x))));
        Assert.True(orders.Distinct().Count() >= 4);
    }

    [Fact]
    public void Commands_move_components_in_the_documented_order()
    {
        var d = MinimalDefinition();
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "a", "scope": "shared", "visibility": "public" }"""));
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "b", "scope": "shared", "visibility": "public" }"""));
        d["setup"] = """
            move(take(reverse(box), 2), a);
            move(first(a), b, "bottom");
            move(last(a), b);
            """;
        var v = Validate(d);
        Assert.True(v.IsValid);
        using var s = GameEngine.CreateInitialState(v.Game!, Players(1), 1);
        // moveTop moves c3 then c2 (one at a time), so a = [c3, c2]; then c3 goes to the bottom of b; then c2 on top of b.
        Assert.Equal(new[] { "c1" }, Zone(s, "box"));
        Assert.Empty(Zone(s, "a"));
        Assert.Equal(new[] { "c3", "c2" }, Zone(s, "b"));
    }

    [Fact]
    public void MoveAll_keeps_order()
    {
        var d = MinimalDefinition();
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "a", "scope": "shared", "visibility": "public" }"""));
        d["setup"] = "move(box, a);";
        using var s = GameEngine.CreateInitialState(Validate(d).Game!, Players(1), 1);
        Assert.Equal(new[] { "c1", "c2", "c3" }, Zone(s, "a"));
    }

    [Fact]
    public void EndGame_records_winners_and_ignores_pending_goto()
    {
        var d = MinimalDefinition();
        d["setup"] = "goto(\"main\"); endGame([at(players, 1)]);";
        using var s = GameEngine.CreateInitialState(Validate(d).Game!, Players(2), 1);
        Assert.Equal("p2", s.RootElement.GetProperty("result").GetProperty("winners")[0].GetString());
    }

    [Fact]
    public void Game_variables_cannot_hold_zones_but_locals_can()
    {
        Assert.Null(EvaluationError("count(box)"));
        var d = WithSetup("var z = box; r = count(z);");
        using var ok = GameEngine.CreateInitialState(Validate(d).Game!, Players(1), 1);
        Assert.Equal(3, GlobalVar(ok, "r").GetInt64());
        Assert.NotNull(EvaluationError("box"));
    }
}
