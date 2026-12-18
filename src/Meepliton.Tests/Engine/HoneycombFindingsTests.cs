using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Fixes from the honeycomb-hollow author: false recursion, leaking warnings, owner modifiers, map subjects, sample logs.</summary>
public class HoneycombFindingsTests
{
    [Fact]
    public void A_derived_variable_may_share_its_name_with_a_piece_property()
    {
        const string sections = """
            "components": [ { "id": "lots", "zone": "table", "count": 2, "props": { "points": 3 } } ],
            "zones": [ { "id": "table", "scope": "shared" }, { "id": "lots", "scope": "player" } ],
            "vars": [ { "id": "ribbons", "scope": "player", "initial": 1 },
                      { "id": "points", "scope": "player", "compute": "player.ribbons + sum(player.lots, b => b.points)" } ]
            """;
        var d = WithSections(sections);
        Assert.Null(Diagnose(d));
    }

    [Fact]
    public void A_derived_variable_that_really_calls_itself_is_still_an_error()
    {
        var d = WithSections("""
            "vars": [ { "id": "a", "scope": "player", "compute": "player.b + 1" }, { "id": "b", "scope": "player", "compute": "player.a + 1" } ]
            """);
        Assert.Contains("calls itself", Diagnose(d)!);
    }

    [Fact]
    public void A_local_only_hides_the_parameter_of_its_own_action()
    {
        var sections = """
            "phases": [ { "id": "main", "actions": ["a", "b"] } ],
            "actions": [
              { "id": "a", "params": [ { "name": "goods", "from": "[1, 2]" } ], "effect": "log(str(goods));" },
              { "id": "b", "effect": "var goods = 3; log(str(goods));" } ]
            """;
        Assert.Null(Diagnose(WithSections(sections), "warning"));

        var same = sections.Replace("\"effect\": \"var goods = 3;", "\"params\": [ { \"name\": \"goods\", \"from\": \"[1]\" } ], \"effect\": \"var goods = 3;");
        Assert.Contains("hides the action parameter", Diagnose(WithSections(same), "warning")!);
    }

    private const string Charms = """
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "hand", "scope": "player", "visibility": "owner", "live": true } ],
        "components": [ { "id": "charm", "zone": "deck", "count": 2,
          "modifiers": { "bonus": { "apply": "v => v + 1", "owner": true }, "any": "v => v + 10", "fields": "v => v + subject.bonus" } } ],
        "vars": [ { "id": "mine", "initial": null }, { "id": "theirs", "initial": null }, { "id": "nobody", "initial": null },
                  { "id": "anyone", "initial": null }, { "id": "viaMap", "initial": null } ],
        "setup": "move(at(deck, 0), first(players).hand); move(at(deck, 0), at(players, 1).hand); mine = modified(\"bonus\", 0, first(players)); theirs = modified(\"bonus\", 0, at(players, 1)); nobody = modified(\"bonus\", 0); anyone = modified(\"any\", 0); viaMap = modified(\"fields\", 0, put(map(), \"bonus\", 5));"
        """;

    [Fact]
    public void An_owner_modifier_only_applies_to_the_player_who_holds_the_piece()
    {
        var game = Game(Charms, 2, 2);
        var state = Start(game);
        Assert.Equal(1, GlobalVar(state, "mine").GetInt32());
        Assert.Equal(1, GlobalVar(state, "theirs").GetInt32());
        Assert.Equal(0, GlobalVar(state, "nobody").GetInt32());
        Assert.Equal(20, GlobalVar(state, "anyone").GetInt32());
    }

    [Fact]
    public void A_modifier_subject_can_be_a_map_with_named_fields()
    {
        var game = Game(Charms, 2, 2);
        Assert.Equal(10, GlobalVar(Start(game), "viaMap").GetInt32()); // two charms, each adds subject.bonus
    }

    [Fact]
    public void An_owner_modifier_is_kept_by_the_normalized_definition()
    {
        var result = Validate(WithSections(Charms));
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => d.Message)));
        var text = result.Normalized!.RootElement.GetRawText();
        Assert.Contains("\"owner\":true", text);
        var again = Validate(text);
        Assert.True(again.IsValid);
        Assert.Equal(text, again.Normalized!.RootElement.GetRawText());
        // modifiers that are plain lambdas stay as they were written
        Assert.DoesNotContain("\"apply\":{\"op\":\"lambda\",\"param\":\"v\",\"body\":{\"op\":\"binary\",\"operator\":\"+\",\"left\":{\"op\":\"ref\",\"name\":\"v\"},\"right\":10", text);
    }

    [Fact]
    public void A_modifier_object_with_a_wrong_owner_or_unknown_key_is_reported()
    {
        var wrong = Charms.Replace("\"owner\": true", "\"owner\": \"yes\"");
        Assert.Contains("'owner' must be true or false", Diagnose(WithSections(wrong))!);
        var unknown = Charms.Replace("\"owner\": true", "\"owner\": true, \"colour\": 1");
        Assert.Contains("colour", Validate(WithSections(unknown)).Diagnostics.Single(x => x.Message.Contains("colour")).Message);
    }

    [Fact]
    public void The_simulation_report_gives_the_whole_first_game_and_what_ended_each_game()
    {
        var game = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["step"] } ],
            "actions": [ { "id": "step", "effect": "n += 1; log(\"step \" + str(n));" } ],
            "rules": [ { "id": "done", "on": "always", "if": "n >= 80", "do": "endGame(players);" } ]
            """, 1, 2);
        var report = GameEngine.Simulate(game, 1, 3, 1, CancellationToken.None);
        Assert.Equal(80, report.FirstGameLog!.Count);                 // the engine keeps only the last 50 lines
        Assert.Equal(50, report.SampleLog.Count);
        Assert.Equal("step 1", report.FirstGameLog[0]);
        Assert.Equal("step 80", report.FirstGameLog[^1]);
        Assert.Equal(3, report.EndReasons!["rule 'done'"]);
    }

    [Fact]
    public void End_reasons_name_actions_and_phase_scripts_too()
    {
        var game = Game("""
            "phases": [ { "id": "main", "actions": ["quit"] } ],
            "actions": [ { "id": "quit", "effect": "endGame(players);" } ]
            """, 1, 2);
        Assert.Equal(5, GameEngine.Simulate(game, 1, 5, 1, CancellationToken.None).EndReasons!["action 'quit'"]);
        var entered = Game("""
            "phases": [ { "id": "main", "rules": [ { "on": "entered", "do": "endGame(players);" } ], "actions": ["noop"] } ]
            """, 1, 2);
        Assert.Equal(2, GameEngine.Simulate(entered, 1, 2, 1, CancellationToken.None).EndReasons!["phase script 'main'"]);
    }
}
