using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Rules that live on pieces: abilities, piece rules, modifiers and items (format reference, 15.2).</summary>
public class PieceRuleTests
{
    /// <summary>
    /// One piece type with five items. p1 starts holding c1 and c2 (plain), c3 (banker), c4 (tax) and c5 (frost); c6 (spare)
    /// stays in the deck. The table is the only live place.
    /// </summary>
    private const string Bazaar = """
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "table", "scope": "shared", "visibility": "public", "live": true } ],
        "components": [ { "id": "cards", "zone": "deck",
          "abilities": { "onPlay": "me.coins += 1;", "worth": "1" },
          "items": [
            { "id": "plain", "count": 2, "rules": [ { "on": "acted", "do": "trail += self + \",\";" } ] },
            { "id": "banker", "abilities": { "onPlay": "me.coins += 2;", "worth": "count(me.hand)" },
              "rules": [ { "on": "acted", "do": "gold += 1;" } ], "modifiers": { "cost": "v => v - 1" } },
            { "id": "tax", "modifiers": { "cost": "v => v + 2" } },
            { "id": "frost", "rules": [ { "on": "check", "action": "draw", "if": "true", "deny": "Frozen." } ] },
            { "id": "spare", "count": 1 } ] } ],
        "vars": [ { "id": "gold", "initial": 0 }, { "id": "trail", "initial": "" }, { "id": "turns", "initial": 0 },
                  { "id": "worthSeen", "initial": null }, { "id": "quoted", "initial": null }, { "id": "owned", "initial": "unset" },
                  { "id": "coins", "scope": "player", "initial": 0, "show": true } ],
        "setup": "foreach (c in filter(deck, x => x.item != \"spare\")) { move(c, first(players).hand); }",
        "phases": [ { "id": "play", "actions": ["play", "pass", "draw", "appraise", "quote", "tuck"] } ],
        "actions": [
          { "id": "play", "params": [ { "name": "card", "from": "me.hand" } ], "effect": "move(card, table); run(card, \"onPlay\"); turns += 1;" },
          { "id": "pass", "effect": "turns += 1;" },
          { "id": "draw", "require": [ { "when": "count(deck) > 0", "message": "Empty." } ], "effect": "move(top(deck), me.hand); turns += 1;" },
          { "id": "appraise", "params": [ { "name": "card", "from": "me.hand" } ], "effect": "worthSeen = ask(card, \"worth\"); turns += 1;" },
          { "id": "quote", "effect": "quoted = modified(\"cost\", 5); turns += 1;" },
          { "id": "tuck", "params": [ { "name": "card", "from": "me.hand" }, { "name": "base", "from": "me.hand" } ],
            "require": [ { "when": "card != base", "message": "Pick two cards." } ],
            "effect": "move(card, on(base)); owned = holderPlayer(card); turns += 1;" } ],
        "rules": [ { "id": "end", "on": "always", "if": "turns >= 8", "do": "endGame(players);" } ]
        """;

    private static JsonDocument View(CompiledGame game, JsonDocument state, string player) => GameEngine.Project(game, state.RootElement, player);

    [Fact]
    public void Item_abilities_override_the_types_and_missing_ones_do_nothing()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "play", new { card = "c1" }).Accepted);   // plain: the type's onPlay
        Assert.Equal(1, PlayerVar(state, "p1", "coins").GetInt32());
        Assert.True(Do(game, ref state, "p1", "play", new { card = "c3" }).Accepted);   // banker: its own onPlay
        Assert.Equal(3, PlayerVar(state, "p1", "coins").GetInt32());
        Assert.True(Do(game, ref state, "p1", "play", new { card = "c4" }).Accepted);   // tax: inherits the type's
        Assert.Equal(4, PlayerVar(state, "p1", "coins").GetInt32());
    }

    [Fact]
    public void Ask_reads_expression_abilities_with_the_piece_as_self()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "appraise", new { card = "c1" });
        Assert.Equal(1, GlobalVar(state, "worthSeen").GetInt32());
        Do(game, ref state, "p1", "appraise", new { card = "c3" });
        Assert.Equal(5, GlobalVar(state, "worthSeen").GetInt32());   // count(me.hand) with everything still in hand
    }

    [Fact]
    public void Pieces_made_from_items_know_which_item_they_are()
    {
        var game = Game(Bazaar, 2, 2);
        using var view = View(game, Start(game, 2), "p1");
        Assert.Contains("\"item\":\"banker\"", view.RootElement.GetRawText());
    }

    [Fact]
    public void Piece_rules_only_run_while_the_piece_is_in_a_live_place()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "pass");
        Assert.Equal(0, GlobalVar(state, "gold").GetInt32());                     // banker still in hand
        Do(game, ref state, "p1", "play", new { card = "c3" });
        Assert.Equal(1, GlobalVar(state, "gold").GetInt32());                     // in play: reacts to the very action that played it
        Do(game, ref state, "p1", "pass");
        Assert.Equal(2, GlobalVar(state, "gold").GetInt32());
    }

    [Fact]
    public void Piece_rules_run_in_the_order_the_pieces_entered_play()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "play", new { card = "c2" });
        Do(game, ref state, "p1", "play", new { card = "c1" });
        // c2 reacts to its own play, then c2 and c1 (in entry order) to c1's play.
        Assert.Equal("c2,c2,c1,", GlobalVar(state, "trail").GetString());
    }

    [Fact]
    public void Pieces_on_a_live_piece_are_live_and_the_holder_player_looks_through_stacks()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "tuck", new { card = "c2", @base = "c1" });
        Assert.Equal("p1", GlobalVar(state, "owned").GetString());
        Do(game, ref state, "p1", "play", new { card = "c1" });                  // c1 carries c2 onto the table
        Assert.Equal(JsonValueKind.Number, GlobalVar(state, "turns").ValueKind);
        Do(game, ref state, "p1", "pass");
        Assert.StartsWith("c2,c1,c2,", GlobalVar(state, "trail").GetString());   // c2 entered its place on c1 before c1 reached the table
    }

    [Fact]
    public void Modifiers_stack_in_the_order_pieces_entered_play()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "quote");
        Assert.Equal(5, GlobalVar(state, "quoted").GetInt32());                  // nothing in play
        Do(game, ref state, "p1", "play", new { card = "c3" });
        Do(game, ref state, "p1", "quote");
        Assert.Equal(4, GlobalVar(state, "quoted").GetInt32());                  // banker: -1
        Do(game, ref state, "p1", "play", new { card = "c4" });
        Do(game, ref state, "p1", "quote");
        Assert.Equal(6, GlobalVar(state, "quoted").GetInt32());                  // banker -1, then tax +2
    }

    [Fact]
    public void A_piece_in_play_can_forbid_an_action_with_a_check_rule()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Assert.True(GameEngine.Apply(game, state.RootElement, "p1", Action("draw")).Accepted);
        Do(game, ref state, "p1", "play", new { card = "c5" });
        Assert.Equal("Frozen.", GameEngine.Apply(game, state.RootElement, "p1", Action("draw")).Rejection);
        Assert.DoesNotContain(GameEngine.GetLegalActions(game, state.RootElement, "p1"), a => a.Type == "draw");
    }

    [Fact]
    public void Entry_order_is_stored_only_for_games_that_need_it_and_survives_a_round_trip()
    {
        var game = Game(Bazaar, 2, 2);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "play", new { card = "c2" });
        Do(game, ref state, "p1", "play", new { card = "c1" });
        Assert.True(state.RootElement.GetProperty("entered").GetProperty("c2").GetInt64() < state.RootElement.GetProperty("entered").GetProperty("c1").GetInt64());
        var reloaded = GameEngine.LoadFromState(state.RootElement);
        var again = GameEngine.Apply(reloaded, state.RootElement, "p1", Action("pass"));
        Assert.Equal("c2,c2,c1,c2,c1,", GlobalVar(again.NewState!, "trail").GetString());

        var plain = TestKit.Start(Compile(MinimalDefinition()));
        Assert.False(plain.RootElement.TryGetProperty("entered", out _));
    }

    [Fact]
    public void Same_state_and_action_always_give_the_same_result_and_the_view_shows_no_rules()
    {
        var game = Game(Bazaar, 2, 2);
        var a = Start(game, 2, 7);
        var b = Start(game, 2, 7);
        Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
        Assert.Equal(
            GameEngine.Apply(game, a.RootElement, "p1", Action("play", new { card = "c3" })).NewState!.RootElement.GetRawText(),
            GameEngine.Apply(game, b.RootElement, "p1", Action("play", new { card = "c3" })).NewState!.RootElement.GetRawText());
        using var view = View(game, a, "p2");
        var text = view.RootElement.GetRawText();
        Assert.DoesNotContain("onPlay", text);
        Assert.DoesNotContain("abilities", text);
        Assert.DoesNotContain("entered", text);
    }

    [Fact]
    public void Random_play_finishes_a_game_with_piece_rules()
    {
        var report = GameEngine.Simulate(Game(Bazaar, 2, 2), 2, 30, 3, CancellationToken.None);
        Assert.Equal(30, report.Completed);
        Assert.Empty(report.RuleErrors);
    }

    // ---- created pieces ----

    private const string Spawner = """
        "zones": [ { "id": "table", "scope": "shared", "live": true } ],
        "components": [ { "id": "tokens", "zone": "table", "count": 0, "items": [
            { "id": "gem", "rules": [ { "on": "acted", "do": "gold += 1;" } ] }, { "id": "stone" } ] } ],
        "vars": [ { "id": "gold", "initial": 0 }, { "id": "turns", "initial": 0 } ],
        "phases": [ { "id": "go", "actions": ["make", "pass"] } ],
        "actions": [ { "id": "make", "effect": "create(\"tokens/gem\", table); turns += 1;" }, { "id": "pass", "effect": "turns += 1;" } ],
        "rules": [ { "id": "end", "on": "always", "if": "turns >= 6", "do": "endGame(players);" } ]
        """;

    [Fact]
    public void Created_pieces_carry_their_items_behaviour_through_save_and_load()
    {
        var game = Game(Spawner, 1, 2);
        var state = Start(game, 1);
        Do(game, ref state, "p1", "make");
        Assert.Equal(1, GlobalVar(state, "gold").GetInt32());
        var reloaded = GameEngine.LoadFromState(state.RootElement);
        var next = GameEngine.Apply(reloaded, state.RootElement, "p1", Action("pass"));
        Assert.Equal(2, GlobalVar(next.NewState!, "gold").GetInt32());
        Assert.Contains("\"item\":\"gem\"", state.RootElement.GetProperty("supply").GetRawText());
    }

    [Fact]
    public void Creating_from_a_type_with_items_must_name_the_item()
    {
        var bad = Spawner.Replace("tokens/gem", "tokens");
        Assert.Contains("say which one", Diagnose(Definition(bad))!);
        Assert.Contains("no piece type", Diagnose(Definition(Spawner.Replace("tokens/gem", "tokens/nothing")))!);
    }

    // ---- validation ----

    [Fact]
    public void Abilities_may_be_text_parsed_trees_or_plain_numbers()
    {
        var d = Definition("""
            "components": [ { "id": "c", "zone": "box", "abilities": {
                "say": [ { "op": "do", "fn": "log", "args": [ { "op": "lit", "value": "hi" } ] } ],
                "worth": 3,
                "doubled": { "op": "binary", "operator": "*", "left": 2, "right": { "op": "ref", "name": "args" } }
            } } ],
            "setup": "var c = first(box); run(c, \"say\"); r = ask(c, \"worth\");"
            """);
        d["vars"] = JsonNode.Parse("""[ { "id": "r", "initial": null } ]""");
        var game = Compile(d);
        using var state = Start(game, 1);
        Assert.Equal(3, GlobalVar(state, "r").GetInt32());
        Assert.Contains("hi", state.RootElement.GetProperty("log").GetRawText());
        // The normalized form loads again to the same thing.
        Assert.True(Validate(Validate(d).Normalized!.RootElement.GetRawText()).IsValid);
    }

    [Fact]
    public void Piece_scripts_are_checked_like_any_other_rule()
    {
        string Set(string members) => Definition($$"""
            "components": [ { "id": "c", "zone": "box", {{members}} } ]
            """).ToJsonString();
        Assert.Contains("Unknown name", Diagnose(JsonNode.Parse(Set(""" "abilities": { "x": "nothing += 1;" } """))!)!);
        Assert.Contains("random() cannot", Diagnose(JsonNode.Parse(Set(""" "abilities": { "x": "random(1, 2)" } """))!)!);
        Assert.Contains("lambda", Diagnose(JsonNode.Parse(Set(""" "modifiers": { "cost": "5" } """))!)!);
        Assert.Contains("Unknown name", Diagnose(JsonNode.Parse(Set(""" "rules": [ { "on": "turn", "do": "log(other);" } ] """))!)!);
        Assert.Contains("'item' is set for you", Diagnose(JsonNode.Parse(Set(""" "items": [ { "id": "a", "props": { "item": 1 } } ] """))!)!);
        Assert.Contains("Duplicate id", Diagnose(JsonNode.Parse(Set(""" "items": [ { "id": "a" }, { "id": "a" } ] """))!)!);
        Assert.Contains("no piece type or item has a script ability called 'nope'", Diagnose(Definition(Bazaar.Replace("\"onPlay\\\")", "\"nope\\\")")))!);
    }

    [Fact]
    public void Naming_an_ability_that_nothing_declares_is_an_error_and_a_missing_modifier_is_a_warning()
    {
        var typo = Bazaar.Replace("ask(card, \\\"worth\\\")", "ask(card, \\\"wurth\\\")");
        Assert.Contains("expression ability called 'wurth'", Diagnose(Definition(typo))!);
        var modifier = Bazaar.Replace("modified(\\\"cost\\\", 5)", "modified(\\\"price\\\", 5)");
        Assert.Contains(Validate(Definition(modifier)).Diagnostics, x => x.Severity == "warning" && x.Message.Contains("'price'"));
    }

    [Fact]
    public void Run_and_ask_take_any_number_of_extra_values_as_args()
    {
        var d = Definition("""
            "components": [ { "id": "c", "zone": "box", "abilities": { "add": "me2 + sumOf(args)" } } ],
            "setup": "r = ask(first(box), \"add\", 1, 2, 3);"
            """);
        d["functions"] = JsonNode.Parse("""[]""");
        // 'me2' does not exist: the error proves the ability is checked; fix it and the sum of the extras comes out.
        Assert.Contains("Unknown name", Diagnose(d)!);
        d["components"]![0]!["abilities"]!["add"] = "sumOf(args)";
        Assert.Equal(6, EvaluateWith(d["components"]!.ToJsonString().Insert(0, "\"components\": "), "ask(first(box), \"add\", 1, 2, 3)").GetInt32());
    }

    [Fact]
    public void A_function_parameter_may_share_a_name_with_an_action_parameter_without_a_warning()
    {
        var d = Definition("""
            "functions": [ { "id": "double", "params": ["n"], "body": "n * 2" } ],
            "actions": [ { "id": "pick", "params": [ { "name": "n", "from": "[1, 2]" } ], "effect": "log(str(double(n)));" } ],
            "phases": [ { "id": "main", "actions": ["pick"] } ]
            """);
        Assert.DoesNotContain(Validate(d).Diagnostics, x => x.Message.Contains("hides"));
    }
}
