using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.1 at run time: values written to declared properties are checked, places are stored as keys.</summary>
public class DeclaredRuntimeTests
{
    private static string Sections(string effect) => $$"""
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" },
                   { "id": "vault", "scope": "shared", "visibility": "hidden" },
                   { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "components": [
          { "id": "units", "zone": "box", "count": 2, "state": {
              "wounded": { "type": "toggle" },
              "facing": { "type": "choice", "values": ["n", "e", "s", "w"], "labels": { "n": "North" } },
              "target": { "type": "piece", "kind": "units" } } },
          { "id": "gems", "zone": "vault", "count": 2, "props": { "kind": "gem" } } ],
        "vars": [
          { "id": "weather", "scope": "global", "type": "choice", "values": ["sun", "rain", "storm"], "labels": { "rain": "Rainy" }, "show": true },
          { "id": "morale", "scope": "player", "type": "number", "min": 0, "max": 10, "initial": 5, "show": true },
          { "id": "tide", "scope": "global", "type": "number", "min": 0, "max": 9, "step": 3, "clamp": true },
          { "id": "dial", "scope": "global", "type": "number", "min": 1, "max": 3 },
          { "id": "note", "scope": "global", "type": "text", "maxLength": 5 },
          { "id": "flag", "scope": "global", "type": "toggle" },
          { "id": "boss", "scope": "global", "type": "player" },
          { "id": "pick", "scope": "global", "type": "piece", "show": true },
          { "id": "picks", "scope": "global", "type": "list", "of": "piece", "max": 2, "show": true },
          { "id": "spot", "scope": "global", "type": "place" },
          { "id": "spots", "scope": "global", "type": "list", "of": "place" },
          { "id": "hand7", "scope": "global", "type": "list", "of": "number", "max": 2 },
          { "id": "seen", "scope": "global", "initial": null },
          { "id": "dealer", "scope": "global", "initial": null },
          { "id": "old", "scope": "global", "initial": 0 } ],
        "setup": "dealer = first(players);",
        "phases": [ { "id": "main", "actions": ["go"] } ],
        "actions": [ { "id": "go", "effect": {{System.Text.Json.JsonSerializer.Serialize("var u1 = at(box, 0); var u2 = at(box, 1); var g1 = at(vault, 0); var g2 = at(vault, 1); var snow = \"snow\"; var up = \"up\"; var big = 11; var one = 1; var nobody = \"nobody\"; var zzz = \"zzz\"; var toolong = \"toolong\"; var nothing = null; " + effect)}} } ]
        """;

    private static CompiledGame GameOf(string effect) => Game(Sections(effect), 2, 3);

    private static string Rejection(string effect)
    {
        var game = GameOf(effect);
        var state = Start(game, 2);
        var result = Do(game, ref state, "p1", "go");
        Assert.False(result.Accepted);
        return result.Rejection!;
    }

    private static JsonDocument Run(string effect)
    {
        var game = GameOf(effect);
        var state = Start(game, 2);
        var result = Do(game, ref state, "p1", "go");
        Assert.True(result.Accepted, result.Rejection);
        return state;
    }

    [Theory]
    [InlineData("weather = snow;", "'weather' cannot be \"snow\": it must be one of sun, rain, storm.")]
    [InlineData("me.morale = big;", "'morale' must be a whole number from 0 to 10, not 11.")]
    [InlineData("flag = one;", "'flag' must be true or false.")]
    [InlineData("boss = nobody;", "'boss' must be a player.")]
    [InlineData("pick = zzz;", "'pick' must be a piece.")]
    [InlineData("note = toolong;", "'note' can be at most 5 characters.")]
    [InlineData("hand7 = [1, 2, 3];", "'hand7' can hold at most 2 values.")]
    [InlineData("hand7 = [1, \"x\"];", "'hand7' has a value that does not fit: 'hand7' must be a whole number, not \"x\".")]
    [InlineData("tide = 4;", "'tide' must go up in steps of 3 from 0, not 4.")]
    [InlineData("note = nothing;", "'note' cannot be empty.")]
    [InlineData("u1.facing = up;", "'facing' cannot be \"up\": it must be one of n, e, s, w.")]
    [InlineData("u1.target = g1;", "'target' must be a piece of type units.")]
    public void A_value_that_does_not_fit_is_rejected_in_plain_words(string effect, string message)
    {
        Assert.Contains(message, Rejection(effect));
    }

    [Fact]
    public void A_rejected_action_leaves_the_state_unchanged()
    {
        var game = GameOf("weather = \"rain\"; flag = true; weather = snow;");
        var state = Start(game, 2);
        var before = state.RootElement.GetRawText();
        Assert.False(Do(game, ref state, "p1", "go").Accepted);
        Assert.Equal(before, state.RootElement.GetRawText());
    }

    [Fact]
    public void Values_that_fit_are_stored()
    {
        using var state = Run("weather = \"rain\"; me.morale = 7; u1.wounded = true; u1.facing = \"e\"; u1.target = u2; picks = [u1, u2]; note = \"hey\"; boss = me;");
        Assert.Equal("rain", GlobalVar(state, "weather").GetString());
        Assert.Equal(7, PlayerVar(state, "p1", "morale").GetInt32());
        Assert.Equal("p1", GlobalVar(state, "boss").GetString());
        Assert.Equal(2, GlobalVar(state, "picks").GetArrayLength());
    }

    [Fact]
    public void Clamp_pins_a_number_to_its_range()
    {
        using var state = Run("tide = 99;");
        Assert.Equal(9, GlobalVar(state, "tide").GetInt32());
    }

    [Fact]
    public void Pinning_to_the_value_it_already_has_is_not_a_change()
    {
        var game = Game(Sections("tide = 99;").Replace("\"phases\"", """
            "rules": [ { "id": "seen", "on": "changed", "var": "tide", "do": "log(\"tide changed\");" } ], "phases"
            """), 2, 3);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "go").Accepted);
        Assert.Equal(1, Log(game, state).Count(l => l == "tide changed"));
        Assert.True(Do(game, ref state, "p1", "go").Accepted);   // still 9: pinned to what it was
        Assert.Equal(1, Log(game, state).Count(l => l == "tide changed"));
    }

    private static string[] Log(CompiledGame game, JsonDocument state) =>
        GameEngine.Project(game, state.RootElement, "p1").RootElement.GetProperty("log").EnumerateArray().Select(x => x.GetString()!).ToArray();

    [Fact]
    public void A_place_is_stored_as_its_key_and_read_back_as_the_place()
    {
        using var state = Run("spot = vault; spots = [box, vault]; seen = [spot == vault, count(spot), count(spots), at(spots, 1) == vault];");
        Assert.Equal("vault", GlobalVar(state, "spot").GetString());
        Assert.Equal(["box", "vault"], GlobalVar(state, "spots").EnumerateArray().Select(x => x.GetString()).ToArray());
        var seen = GlobalVar(state, "seen");
        Assert.True(seen[0].GetBoolean());
        Assert.Equal(2, seen[1].GetInt32());
        Assert.Equal(2, seen[2].GetInt32());
        Assert.True(seen[3].GetBoolean());
        // The state survives being written and read again.
        var game = GameOf("spot = vault;");
        var again = GameEngine.Apply(game, state.RootElement, "p1", Action("go"));
        Assert.True(again.Accepted);
    }

    [Fact]
    public void Next_and_prev_wrap_around_a_choice()
    {
        using var state = Run("weather = \"storm\"; seen = [next(weather), prev(weather)]; weather = next(weather);");
        Assert.Equal("sun", GlobalVar(state, "weather").GetString());
        Assert.Equal("sun", GlobalVar(state, "seen")[0].GetString());
        Assert.Equal("rain", GlobalVar(state, "seen")[1].GetString());
    }

    [Fact]
    public void Next_and_prev_wrap_around_a_bounded_number_and_a_piece_choice()
    {
        using var state = Run("dial = 3; seen = [next(dial), prev(dial)]; u1.facing = \"w\"; u2.facing = prev(u1.facing); me.morale = next(me.morale);");
        Assert.Equal(1, GlobalVar(state, "seen")[0].GetInt32());
        Assert.Equal(2, GlobalVar(state, "seen")[1].GetInt32());
        Assert.Equal(6, PlayerVar(state, "p1", "morale").GetInt32());
    }

    [Fact]
    public void Next_of_a_player_is_unchanged()
    {
        using var state = Run("seen = [next(dealer), prev(dealer), next(me)];");
        Assert.Equal("p2", GlobalVar(state, "seen")[0].GetString());
        Assert.Equal("p2", GlobalVar(state, "seen")[1].GetString());   // two players: wraps to the other one
        Assert.Equal("p2", GlobalVar(state, "seen")[2].GetString());
    }

    [Fact]
    public void A_declared_choice_with_a_label_shows_it_in_the_view()
    {
        var game = GameOf("weather = \"rain\";");
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "go").Accepted);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var weather = view.RootElement.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "weather");
        Assert.Equal("Rainy", weather.GetProperty("valueLabel").GetString());
        state = Start(game, 2);   // sun has no label
        using var start = GameEngine.Project(game, state.RootElement, "p1");
        Assert.False(start.RootElement.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "weather").TryGetProperty("valueLabel", out _));
    }

    [Fact]
    public void A_hidden_piece_in_a_piece_value_is_masked_for_everyone_who_may_not_see_it()
    {
        // g1 and g2 are gems in the hidden vault.
        var game = GameOf("pick = g1; picks = [u1, g2]; move(u2, vault); u1.target = u2;");
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "go").Accepted);
        using var view = GameEngine.Project(game, state.RootElement, "p2");
        var raw = view.RootElement.GetRawText();
        var pick = view.RootElement.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "pick").GetProperty("value").GetString();
        Assert.StartsWith("~", pick);
        var picks = view.RootElement.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "picks").GetProperty("value");
        Assert.Equal("c1", picks[0].GetString());
        Assert.StartsWith("~", picks[1].GetString());
        var u1 = view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "box")
            .GetProperty("cards").EnumerateArray().Single(c => c.GetProperty("id").GetString() == "c1");
        Assert.StartsWith("~", u1.GetProperty("props").GetProperty("target").GetString());
        Assert.DoesNotContain("\"c3\"", raw);
        Assert.DoesNotContain("\"c4\"", raw);
        Assert.DoesNotContain("\"c2\"", raw);
    }
}
