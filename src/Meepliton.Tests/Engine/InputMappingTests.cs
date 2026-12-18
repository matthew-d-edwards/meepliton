using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.3: input mappings (drag, key, gesture) on actions.</summary>
public class InputMappingTests
{
    private const string Sections = """
        "zones": [ { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "discard", "scope": "shared", "visibility": "public" },
                   { "id": "mine", "scope": "player", "visibility": "public" } ],
        "components": [ { "id": "cards", "zone": "hand", "scope": "player", "count": 2 } ],
        "boards": [ { "id": "map", "spaces": [ { "id": "a" }, { "id": "b" } ] } ],
        "vars": [ { "id": "r", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["play", "swap", "draw", "pass", "walk"] } ],
        "actions": [
          { "id": "play", "params": [ { "name": "card", "from": "me.hand" } ], "effect": "move(card, discard);",
            "input": { "drag": { "piece": "card", "to": "discard" }, "key": "p", "gesture": "doubleClick" } },
          { "id": "swap", "params": [ { "name": "card", "from": "me.hand" }, { "name": "other", "from": "me.hand" } ],
            "require": [ { "when": "card != other", "message": "Two cards." } ], "effect": "r += 1;",
            "input": { "drag": { "piece": "card", "to": "other" } } },
          { "id": "draw", "effect": "r += 1;", "input": { "key": "ArrowUp" } },
          { "id": "pass", "effect": "r += 1;" },
          { "id": "walk", "params": [ { "name": "card", "from": "me.hand" } ], "effect": "move(card, space(map, \"a\"));",
            "input": { "drag": { "piece": "card", "to": "map@b" }, "gesture": "longPress" } } ]
        """;

    private static JsonObject Def() => WithSections(Sections);

    private static CompiledGame Game() => Compile(Def());

    private static JsonObject WithInput(string actionId, string inputJson)
    {
        var d = Def();
        foreach (var a in d["actions"]!.AsArray())
            if (a!["id"]!.GetValue<string>() == actionId) a["input"] = JsonNode.Parse(inputJson);
        return d;
    }

    private static Diagnostic? Find(JsonNode d, string severity, string path) =>
        Validate(d).Diagnostics.FirstOrDefault(x => x.Severity == severity && x.Path == path);

    [Fact]
    public void A_key_must_be_one_the_table_can_use()
    {
        Assert.Equal("'Ctrl+S' cannot be a key: use one letter or digit, Enter, Space or an arrow key.",
            Find(WithInput("pass", """{ "key": "Ctrl+S" }"""), "error", "actions[3].input.key")!.Message);
        Assert.Equal("Write letter keys in lower case: 'e'.", Find(WithInput("pass", """{ "key": "E" }"""), "error", "actions[3].input.key")!.Message);
        Assert.Equal("'z' is kept for \"Take back\"; choose another key.", Find(WithInput("pass", """{ "key": "z" }"""), "error", "actions[3].input.key")!.Message);
        Assert.NotNull(Find(WithInput("pass", """{ "key": "Escape" }"""), "error", "actions[3].input.key"));
        Assert.NotNull(Find(WithInput("pass", """{ "key": "Tab" }"""), "error", "actions[3].input.key"));
        Assert.NotNull(Find(WithInput("pass", """{ "key": "?" }"""), "error", "actions[3].input.key"));
        foreach (var good in new[] { "e", "7", "Enter", "Space", "ArrowLeft", "ArrowRight", "ArrowDown" })
            Assert.Null(Find(WithInput("pass", $$"""{ "key": "{{good}}" }"""), "error", "actions[3].input.key"));
    }

    [Fact]
    public void Two_actions_of_a_phase_with_the_same_key_are_a_warning()
    {
        var d = WithInput("pass", """{ "key": "p" }""");
        var warning = Validate(d).Diagnostics.Single(x => x.Severity == "warning" && x.Message.Contains("both use"));
        Assert.Equal("Actions 'play' and 'pass' both use 'p' in phase 'main'; the key does nothing when both are possible.", warning.Message);
        Assert.True(Validate(d).IsValid);
    }

    [Fact]
    public void A_drag_must_name_pick_parameters_and_a_place_that_exists()
    {
        Assert.Equal("'drag.piece' must name one of this action's pick parameters.",
            Find(WithInput("play", """{ "drag": { "piece": "nope", "to": "discard" } }"""), "error", "actions[0].input.drag.piece")!.Message);
        const string to = "'drag.to' must name another pick parameter, a shared zone, or a space written board@space.";
        Assert.Equal(to, Find(WithInput("swap", """{ "drag": { "piece": "card", "to": "card" } }"""), "error", "actions[1].input.drag.to")!.Message);
        Assert.Equal(to, Find(WithInput("play", """{ "drag": { "piece": "card", "to": "mine" } }"""), "error", "actions[0].input.drag.to")!.Message);   // a player zone
        Assert.Equal(to, Find(WithInput("play", """{ "drag": { "piece": "card", "to": "nowhere" } }"""), "error", "actions[0].input.drag.to")!.Message);
        Assert.Equal(to, Find(WithInput("walk", """{ "drag": { "piece": "card", "to": "map@zzz" } }"""), "error", "actions[4].input.drag.to")!.Message);
        Assert.Null(Find(WithInput("walk", """{ "drag": { "piece": "card", "to": "map@a" } }"""), "error", "actions[4].input.drag.to"));
    }

    [Fact]
    public void A_gesture_is_a_known_one_on_an_action_whose_first_parameter_is_a_pick()
    {
        Assert.Equal("'gesture' must be doubleClick or longPress.",
            Find(WithInput("play", """{ "gesture": "shake" }"""), "error", "actions[0].input.gesture")!.Message);
        Assert.Equal("A gesture acts on the piece chosen by the first parameter, but 'pass' has no pick parameter first.",
            Find(WithInput("pass", """{ "gesture": "doubleClick" }"""), "error", "actions[3].input.gesture")!.Message);
    }

    [Fact]
    public void The_view_carries_the_input_only_for_actions_that_declare_it()
    {
        var game = Game();
        var state = Start(game, 2);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var legal = view.RootElement.GetProperty("legalActions").EnumerateArray().ToList();
        var play = legal.First(a => a.GetProperty("type").GetString() == "play");
        Assert.Equal("""{"drag":{"piece":"card","place":"discard"},"key":"p","gesture":{"kind":"doubleClick","piece":"card"}}""",
            play.GetProperty("input").GetRawText());
        var swap = legal.First(a => a.GetProperty("type").GetString() == "swap");
        Assert.Equal("""{"drag":{"piece":"card","to":"other"}}""", swap.GetProperty("input").GetRawText());
        Assert.Equal("""{"key":"ArrowUp"}""", legal.First(a => a.GetProperty("type").GetString() == "draw").GetProperty("input").GetRawText());
        Assert.False(legal.First(a => a.GetProperty("type").GetString() == "pass").TryGetProperty("input", out _));
        var walk = legal.First(a => a.GetProperty("type").GetString() == "walk");
        Assert.Equal("map@b", walk.GetProperty("input").GetProperty("drag").GetProperty("place").GetString());
        Assert.Equal("longPress", walk.GetProperty("input").GetProperty("gesture").GetProperty("kind").GetString());
    }

    [Fact]
    public void The_public_legal_actions_carry_the_mapping()
    {
        var game = Game();
        var state = Start(game, 2);
        var play = GameEngine.GetLegalActions(game, state.RootElement, "p1").First(a => a.Type == "play");
        Assert.Equal(new LegalInputMap(new LegalDrag("card", null, "discard"), "p", new LegalGesture("doubleClick", "card")), play.Input);
        Assert.Null(GameEngine.GetLegalActions(game, state.RootElement, "p1").First(a => a.Type == "pass").Input);
    }

    [Fact]
    public void Legality_is_the_same_with_and_without_input()
    {
        var with = Game();
        var d = Def();
        foreach (var a in d["actions"]!.AsArray()) a!.AsObject().Remove("input");
        var without = Compile(d);
        foreach (var players in new[] { 2, 3 })
        {
            var a = GameEngine.GetLegalActions(with, Start(with, players, 5).RootElement, "p1");
            var b = GameEngine.GetLegalActions(without, Start(without, players, 5).RootElement, "p1");
            Assert.Equal(b.Select(Shape), a.Select(x => Shape(x with { Input = null })));
        }
    }

    private static string Shape(LegalAction a) =>
        a.Type + "|" + a.Label + "|" + string.Join(",", a.Params.Select(p => p.Key + "=" + p.Value.GetRawText())) + "|" + string.Join(",", a.ParamLabels.Select(p => p.Key + "=" + p.Value));

    [Fact]
    public void Hidden_pieces_stay_masked_in_an_action_with_an_input_mapping()
    {
        var d = WithSections("""
            "zones": [ { "id": "hand", "scope": "player", "visibility": "owner" }, { "id": "discard", "scope": "shared", "visibility": "public" } ],
            "components": [ { "id": "cards", "zone": "hand", "scope": "player", "count": 2 } ],
            "phases": [ { "id": "main", "actions": ["steal"] } ],
            "actions": [ { "id": "steal", "params": [ { "name": "card", "from": "first(opponents(me)).hand" } ], "effect": "move(card, discard);",
              "input": { "drag": { "piece": "card", "to": "discard" } } } ]
            """);
        var game = Compile(d);
        var state = Start(game, 2);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var steal = view.RootElement.GetProperty("legalActions").EnumerateArray().First();
        Assert.StartsWith("~", steal.GetProperty("params").GetProperty("card").GetString());
        Assert.Equal("discard", steal.GetProperty("input").GetProperty("drag").GetProperty("place").GetString());
    }

    [Fact]
    public void Input_is_written_back_by_the_normalizer_and_survives_a_second_pass()
    {
        var first = Validate(Def());
        var once = first.Normalized!.RootElement.GetRawText();
        var second = Validate(JsonNode.Parse(once)!);
        Assert.True(second.IsValid, string.Join("; ", second.Diagnostics.Select(x => x.Message)));
        Assert.Equal(once, second.Normalized!.RootElement.GetRawText());
        var play = JsonNode.Parse(once)!["actions"]![0]!["input"]!;
        Assert.Equal("discard", (string)play["drag"]!["to"]!);
        Assert.Equal("doubleClick", (string)play["gesture"]!);
    }

    [Fact]
    public void An_action_can_still_be_taken_with_its_input_ignored()
    {
        var game = Game();
        var state = Start(game, 2);
        var card = GameEngine.GetLegalActions(game, state.RootElement, "p1").First(a => a.Type == "play").Params["card"].GetString();
        var result = Do(game, ref state, "p1", "play", new { card });
        Assert.True(result.Accepted);
    }
}
