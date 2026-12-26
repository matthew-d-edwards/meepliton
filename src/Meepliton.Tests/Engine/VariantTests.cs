using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Options, <c>when</c> and expansions (format reference, 15.4 and 16.2-16.3).</summary>
public class VariantTests
{
    /// <summary>A small game that changes with its options and the number of players.</summary>
    internal const string Harbour = """
        {
          "schemaVersion": 5,
          "meta": { "name": "Harbour", "minPlayers": 2, "maxPlayers": 4 },
          "options": [
            { "id": "harbour", "label": "Harbour buildings", "kind": "toggle", "default": false },
            { "id": "length", "label": "Game length", "kind": "choice", "default": "short",
              "choices": [ { "value": "short", "label": "Short" }, { "value": "long", "label": "Long" } ] },
            { "id": "goal", "label": "Goal", "kind": "number", "min": 2, "max": 9, "default": 3 }
          ],
          "zones": [ { "id": "town", "scope": "shared" } ],
          "components": [
            { "id": "buildings", "zone": "town", "count": 0, "items": [
                { "id": "mill", "count": 2 },
                { "id": "lighthouse", "count": 1, "when": "option.harbour" } ] },
            { "id": "tokens", "zone": "town", "count": "option.goal" },
            { "id": "spare", "zone": "town", "count": 1, "when": "playerCount > 2" } ],
          "vars": [ { "id": "score", "scope": "player", "initial": 0, "show": true } ],
          "phases": [ { "id": "play", "actions": [ "gain", "harbourBonus", "rest" ] } ],
          "rules": [
            { "id": "win", "on": "always", "if": "any(players, p => p.score >= option.goal)",
              "do": "endGame(filter(players, p => p.score >= option.goal));" },
            { "id": "tide", "when": "option.length == \"long\"", "on": "turn", "do": "log(\"tide\");" } ],
          "actions": [
            { "id": "gain", "label": "Gain", "effect": "me.score += 1; current = next(me);" },
            { "id": "harbourBonus", "when": "option.harbour", "label": "Bonus", "effect": "me.score += 2; current = next(me);" },
            { "id": "rest", "when": "not option.harbour", "label": "Rest", "effect": "current = next(me);" } ]
        }
        """;

    private static JsonElement El(string json)
    {
        using var doc = JsonDocument.Parse(json);
        return doc.RootElement.Clone();
    }

    private static JsonElement Chosen(string json = "{}") => El(json);

    private static JsonElement[] Many(params string[] json) => json.Select(El).ToArray();

    private static string Message(IEnumerable<Diagnostic> d) => string.Join("; ", d.Select(x => $"{x.Path}: {x.Message}"));

    private static JsonElement Resolved(string baseJson, string options, int players = 2, params string[] expansions)
    {
        var r = GameEngine.Resolve(El(baseJson), Many(expansions), Chosen(options), players);
        Assert.True(r.IsValid, Message(r.Diagnostics));
        return r.Normalized!.RootElement.Clone();
    }

    private static string[] Ids(JsonElement root, string section) =>
        root.GetProperty(section).EnumerateArray().Select(e => e.GetProperty("id").GetString()!).ToArray();

    // ---- options ----

    // ---- a table: its options are chosen, so only the numbers of players are still to be checked ----

    [Fact]
    public void A_table_is_checked_with_its_options_as_chosen_for_every_number_of_players_and_no_other_setting()
    {
        // Wrong only when the toggle is on (a rule names something that is not there), and wrong only for four players.
        var onlyWhenOn = Harbour.Replace("\"rules\": [", "\"rules\": [ { \"id\": \"bad\", \"when\": \"option.harbour\", \"on\": \"turn\", \"do\": \"nothing = 1;\" },");
        var onlyForFour = Harbour.Replace("\"rules\": [", "\"rules\": [ { \"id\": \"bad\", \"when\": \"playerCount == 4\", \"on\": \"turn\", \"do\": \"nothing = 1;\" },");
        Assert.NotEqual(Harbour, onlyWhenOn);
        Assert.False(Validate(onlyWhenOn).IsValid);

        JsonElement Table(string game, string options)
        {
            var merged = GameEngine.Merge(El(game), [], Chosen(options));
            Assert.NotNull(merged.Definition);
            return merged.Definition!.RootElement;
        }
        // The table left the toggle off: what would be wrong with it on is another table's problem.
        Assert.True(GameEngine.ValidateTable(Table(onlyWhenOn, "{}")).IsValid);
        // Chosen on, it is this table's.
        Assert.False(GameEngine.ValidateTable(Table(onlyWhenOn, "{ \"harbour\": true }")).IsValid);
        // Every number of players the table may seat is still checked, whatever was chosen.
        var four = GameEngine.ValidateTable(Table(onlyForFour, "{}"));
        Assert.False(four.IsValid);
        Assert.Contains(four.Diagnostics, d => d.Setting == "4 players");
    }

    /// <summary>
    /// The most a table's check can cost: a definition as large as one may be, different for every number of players, with a dozen
    /// options (which a table no longer multiplies by). Measured here at about 0.15 s for the eight compiles, against 0.5 s under every setting (debug build, one
    /// core); the bound is generous so a slow machine does not fail it, and tight enough to catch the check growing by a factor.
    /// </summary>
    [Fact]
    public void The_largest_table_check_is_at_most_one_compile_for_each_number_of_players()
    {
        var d = MinimalDefinition();
        d["meta"]!["maxPlayers"] = GameEngine.MaxTableSizes;
        d["options"] = new JsonArray([.. Enumerable.Range(0, 12).Select(i => (JsonNode)new JsonObject { ["id"] = "opt" + i, ["label"] = "o", ["kind"] = "number", ["min"] = 0, ["max"] = 9, ["default"] = 0 })]);
        var vars = d["vars"]!.AsArray();
        for (var i = 0; i < 12; i++) vars.Add(new JsonObject { ["id"] = $"zz{i}", ["initial"] = 0, ["when"] = $"option.opt{i} != 5" });
        for (var n = 1; n <= GameEngine.MaxTableSizes; n++) vars.Add(new JsonObject { ["id"] = $"for{n}", ["initial"] = 0, ["when"] = $"playerCount == {n}" });
        var functions = new JsonArray();
        // Written out in full a game may be 256 KB too, and a rule written as text is several times that long as a tree.
        for (var i = 0; i < 150; i++)
            functions.Add(new JsonObject { ["id"] = "f" + i, ["params"] = new JsonArray("a"), ["body"] = string.Join(" + ", Enumerable.Repeat("a", 20)) });
        d["functions"] = functions;
        var json = d.ToJsonString();

        var merged = GameEngine.Merge(El(json), [], Chosen("{}")).Definition!.RootElement;
        var warm = GameEngine.ValidateTable(merged); // once to warm up
        Assert.True(warm.IsValid, Message(warm.Diagnostics));
        Assert.InRange(warm.Normalized!.RootElement.GetRawText().Length, 200 * 1024, 256 * 1024); // as large as a game may be
        var watch = System.Diagnostics.Stopwatch.StartNew();
        var table = GameEngine.ValidateTable(merged);
        var forTable = watch.Elapsed;
        watch.Restart();
        var every = Validate(json);
        var forEvery = watch.Elapsed;
        Assert.True(table.IsValid, Message(table.Diagnostics));
        Assert.True(every.IsValid, Message(every.Diagnostics));
        Assert.True(forTable < TimeSpan.FromSeconds(15), $"the table's check took {forTable.TotalSeconds:0.0} s");
        Assert.True(forTable < forEvery, $"a table ({forTable.TotalMilliseconds:0} ms) is checked under fewer settings than the game ({forEvery.TotalMilliseconds:0} ms)");
    }

    [Fact]
    public void A_game_with_options_validates_under_every_setting_and_keeps_its_defaults()
    {
        var r = Validate(Harbour);
        Assert.True(r.IsValid, Message(r.Diagnostics));
        var options = r.Normalized!.RootElement.GetProperty("options");
        Assert.Equal(["harbour", "length", "goal"], options.EnumerateArray().Select(o => o.GetProperty("id").GetString()).ToArray());
        Assert.False(options[0].GetProperty("default").GetBoolean());
        Assert.Equal(3, options[2].GetProperty("default").GetInt32());
    }

    [Fact]
    public void Chosen_values_become_the_options_values_and_misfits_fall_back_to_the_default()
    {
        var root = Resolved(Harbour, """{ "harbour": true, "length": "huge", "goal": 99, "nonsense": 1 }""");
        var defaults = root.GetProperty("options").EnumerateArray().ToDictionary(o => o.GetProperty("id").GetString()!, o => o.GetProperty("default"));
        Assert.True(defaults["harbour"].GetBoolean());
        Assert.Equal("short", defaults["length"].GetString());
        Assert.Equal(3, defaults["goal"].GetInt32());

        var typed = Resolved(Harbour, """{ "harbour": "yes", "goal": "5" }""");
        Assert.False(typed.GetProperty("options")[0].GetProperty("default").GetBoolean());
        Assert.Equal(3, typed.GetProperty("options")[2].GetProperty("default").GetInt32());
    }

    [Fact]
    public void Rules_read_the_option_and_counts_can_use_it()
    {
        var game = GameEngine.Resolve(El(Harbour), [], Chosen("""{ "goal": 5 }"""), 2).Game!;
        var state = Start(game, 2);
        Assert.Equal(5 + 2, Zone(state, "town").Length); // tokens (the goal) and two mills

        for (var turns = 0; turns < 8; turns++) Assert.True(Do(game, ref state, Current(state), "gain").Accepted);
        Assert.False(state.RootElement.GetProperty("result").ValueKind == JsonValueKind.Object); // 4 points each: not yet
        Assert.True(Do(game, ref state, Current(state), "gain").Accepted);
        Assert.Equal(JsonValueKind.Object, state.RootElement.GetProperty("result").ValueKind);
    }

    [Fact]
    public void Option_names_are_checked_and_the_word_option_is_free_in_games_without_options()
    {
        var d = MinimalDefinition();
        d["options"] = JsonNode.Parse("""[ { "id": "big", "kind": "toggle", "default": false } ]""");
        d["setup"] = "r = option.small;";
        Assert.Contains("no option called 'small'", Diagnose(d)!);

        d["setup"] = "r = option;";
        Assert.Contains("stands for the table's settings", Diagnose(d)!);

        var plain = MinimalDefinition();
        plain["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "option", "scope": "shared", "initial": 7 }"""));
        plain["setup"] = "r = option;";
        Assert.True(Validate(plain).IsValid);

        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "option", "scope": "shared", "initial": 7 }"""));
        d["setup"] = "";
        Assert.Contains("built-in value", Diagnose(d)!);
    }

    [Theory]
    [InlineData("""[ { "id": "a", "kind": "choice", "default": "x" } ]""", "options[0].choices")]
    [InlineData("""[ { "id": "a", "kind": "choice", "default": "z", "choices": [ { "value": "x" } ] } ]""", "options[0].default")]
    [InlineData("""[ { "id": "a", "kind": "number", "min": 5, "max": 2, "default": 3 } ]""", "options[0]")]
    [InlineData("""[ { "id": "a", "kind": "number", "min": 1, "max": 5, "default": 9 } ]""", "options[0].default")]
    [InlineData("""[ { "id": "a", "kind": "toggle", "default": "no" } ]""", "options[0].default")]
    [InlineData("""[ { "id": "a", "kind": "toggle" }, { "id": "a", "kind": "toggle" } ]""", "options[1].id")]
    [InlineData("""[ { "id": "a", "kind": "dial", "default": 1 } ]""", "options[0].kind")]
    public void Badly_written_options_are_reported_with_their_path(string options, string path)
    {
        var d = MinimalDefinition();
        d["options"] = JsonNode.Parse(options);
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == "error" && x.Path == path);
    }

    [Fact]
    public void Setup_reads_the_declared_options_without_compiling()
    {
        var setup = GameEngine.ReadSetup(El(Harbour));
        Assert.Null(setup.Extends);
        Assert.Equal(["harbour", "length", "goal"], setup.Options.Select(o => o.Id));
        Assert.Equal("Harbour buildings", setup.Options[0].Label);
        Assert.Equal(["short", "long"], setup.Options[1].Choices!.Select(c => c.Value));
        Assert.Equal((2, 9), (setup.Options[2].Min!.Value, setup.Options[2].Max!.Value));
        Assert.Equal(JsonValueKind.False, setup.Options[0].Default.ValueKind);

        Assert.Equal("example-pig", GameEngine.ReadSetup(El("""{ "extends": "example-pig" }""")).Extends);
        Assert.Empty(GameEngine.ReadSetup(El("[]")).Options);
    }

    // ---- when ----

    [Fact]
    public void An_element_is_left_out_when_its_when_is_false_and_phases_forget_dropped_actions()
    {
        var off = Resolved(Harbour, "{}");
        Assert.Equal(["mill"], off.GetProperty("components")[0].GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetString()));
        Assert.Equal(["gain", "rest"], Ids(off, "actions"));
        Assert.Equal(["gain", "rest"], off.GetProperty("phases")[0].GetProperty("actions").EnumerateArray().Select(a => a.GetString()));
        Assert.Equal(["win"], Ids(off, "rules"));
        Assert.DoesNotContain("\"when\"", off.GetRawText());

        var on = Resolved(Harbour, """{ "harbour": true, "length": "long" }""");
        Assert.Equal(["gain", "harbourBonus"], Ids(on, "actions"));
        Assert.Equal(["win", "tide"], Ids(on, "rules"));
        Assert.Equal(["mill", "lighthouse"], on.GetProperty("components")[0].GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetString()));
    }

    [Fact]
    public void A_when_can_depend_on_the_number_of_players_and_a_table_is_built_for_its_size()
    {
        var game = Compile(Harbour);
        foreach (var (players, spare) in new[] { (2, 0), (3, 1), (4, 1) })
        {
            using var state = Start(game, players);
            Assert.Equal(3 + 2 + spare, Zone(state, "town").Length); // tokens, mills, and a spare piece from three players up
            Assert.DoesNotContain("\"when\"", state.RootElement.GetProperty("definition").GetRawText());
            Assert.Equal(game.Name, GameEngine.LoadFromState(state.RootElement).Name);
        }

        var simulated = GameEngine.Simulate(game, 3, 5, 1, CancellationToken.None);
        Assert.Equal(5, simulated.Completed);
    }

    [Fact]
    public void A_when_that_gives_no_true_or_false_or_uses_other_names_is_reported_at_its_path()
    {
        var d = JsonNode.Parse(Harbour)!.AsObject();
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "dock", "when": "3" }"""));
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == "error" && x.Path == "zones[1].when" && x.Message.Contains("true or false"));

        d["zones"]![1]!["when"] = "score > 1";
        Assert.Contains(Validate(d).Diagnostics, x => x.Severity == "error" && x.Path == "zones[1].when" && x.Message.Contains("option.* values"));
    }

    [Fact]
    public void Checking_the_default_setting_only_compiles_once_and_does_not_look_under_the_others()
    {
        var d = JsonNode.Parse(Harbour)!.AsObject();
        d["rules"]!.AsArray().Add(JsonNode.Parse("""{ "id": "oops", "when": "option.harbour", "on": "turn", "do": "log(nothingLikeThis);" }"""));
        var el = El(d.ToJsonString());
        Assert.True(GameEngine.Validate(el, [], everySetting: false).IsValid); // what a save does for each expansion of the game saved
        Assert.False(GameEngine.Validate(el, []).IsValid);                      // what the expansion's own save, and a table, do
    }

    [Fact]
    public void A_problem_that_only_shows_under_one_setting_is_labelled_with_it_and_makes_the_game_invalid()
    {
        var d = JsonNode.Parse(Harbour)!.AsObject();
        d["rules"]!.AsArray().Add(JsonNode.Parse("""{ "id": "oops", "when": "option.harbour", "on": "turn", "do": "log(nothingLikeThis);" }"""));
        var r = Validate(d);
        Assert.False(r.IsValid);
        var problem = Assert.Single(r.Diagnostics, x => x.Severity == "error");
        Assert.Equal("Harbour buildings on", problem.Setting);
        Assert.StartsWith("With Harbour buildings on:", problem.Message);
        Assert.Contains("nothingLikeThis", problem.Message);
    }

    [Fact]
    public void The_check_also_covers_each_choice_and_each_end_of_a_number()
    {
        var d = JsonNode.Parse(Harbour)!.AsObject();
        d["rules"]!.AsArray().Add(JsonNode.Parse("""{ "id": "late", "when": "option.goal == 9", "on": "turn", "do": "log(missing);" }"""));
        Assert.Contains(Validate(d).Diagnostics, x => x.Setting == "Goal set to 9");

        d["rules"]![2]!["when"] = "playerCount == 4";
        d["rules"]![2]!["do"] = "log(missing);";
        Assert.Contains(Validate(d).Diagnostics, x => x.Setting == "4 players");
    }

    [Fact]
    public void A_when_on_a_hand_written_space_of_a_generated_board_drops_or_keeps_that_entry()
    {
        var d = MinimalDefinition();
        d["options"] = JsonNode.Parse("""[ { "id": "bridge", "kind": "toggle", "default": false } ]""");
        d["boards"] = JsonNode.Parse("""
            [ { "id": "map", "generate": { "kind": "grid", "rows": 2, "cols": 2 },
                "spaces": [ { "id": "0,0", "label": "Keep", "when": "option.bridge" } ],
                "links": [ { "id": "0,0-1,1", "from": "0,0", "to": "1,1", "kind": "bridge", "when": "option.bridge" } ] } ]
            """);
        var off = Resolved(d.ToJsonString(), "{}", 1);
        Assert.DoesNotContain("Keep", off.GetRawText());
        Assert.DoesNotContain("bridge\"", off.GetProperty("boards")[0].GetRawText().Replace("\"id\":\"bridge\"", ""));
        var on = Resolved(d.ToJsonString(), """{ "bridge": true }""", 1);
        Assert.Contains("Keep", on.GetRawText());
        Assert.Contains("\"kind\":\"bridge\"", on.GetRawText());
    }

    [Fact]
    public void Count_expressions_may_use_options()
    {
        var d = MinimalDefinition();
        d["options"] = JsonNode.Parse("""[ { "id": "n", "kind": "number", "min": 1, "max": 5, "default": 2 } ]""");
        d["components"] = JsonNode.Parse("""[ { "id": "chips", "zone": "box", "count": "option.n * playerCount" } ]""");
        d["setup"] = "r = count(box);";
        var game = Compile(d);
        using var state = Start(game, 3);
        Assert.Equal(6, GlobalVar(state, "r").GetInt32());

        var six = JsonNode.Parse(d.ToJsonString())!.AsObject();
        six["components"]![0]!["count"] = "option.gone";
        Assert.Contains("no option called 'gone'", Diagnose(six)!);
    }

    // ---- expansions ----

    private const string Cards = """
        {
          "schemaVersion": 5,
          "meta": { "name": "Cards", "minPlayers": 2, "maxPlayers": 3 },
          "assets": [ { "name": "art", "id": "a1" } ],
          "style": { "theme": { "accent": "#ff0000", "background": "#101010" } },
          "zones": [ { "id": "deck", "scope": "shared" }, { "id": "discard", "scope": "shared" } ],
          "components": [
            { "id": "plain", "zone": "deck", "count": 3 },
            { "id": "joker", "zone": "deck", "count": 1 } ],
          "vars": [ { "id": "hits", "initial": 0 } ],
          "setup": "log(\"base\");",
          "phases": [ { "id": "play", "actions": [ "draw" ] } ],
          "rules": [
            { "id": "noted", "on": "acted", "do": "hits += 1;" },
            { "id": "done", "on": "always", "if": "hits >= 100", "do": "endGame([first(players)]);" } ],
          "actions": [ { "id": "draw", "label": "Draw", "effect": "hits += 10; current = next(me);" } ]
        }
        """;

    private const string Tricks = """
        {
          "schemaVersion": 5, "extends": "cards",
          "meta": { "name": "Tricks", "minPlayers": 2, "maxPlayers": 3 },
          "assets": [ { "name": "trick", "id": "a2" } ],
          "style": { "theme": { "accent": "#00ff00" } },
          "zones": [ { "id": "table", "scope": "shared" } ],
          "components": [ { "id": "trump", "zone": "table", "count": 2 } ],
          "setup": "log(\"tricks\");",
          "phases": [ { "id": "play", "actions": [ "draw", "play" ] } ],
          "rules": [ { "id": "trumped", "on": "acted", "action": "play", "do": "hits += 100;" } ],
          "actions": [ { "id": "play", "label": "Play", "effect": "hits += 1000; current = next(me);" } ]
        }
        """;

    private const string Swap = """
        {
          "schemaVersion": 5, "extends": "cards",
          "meta": { "name": "Swap", "minPlayers": 2, "maxPlayers": 3 },
          "remove": [ "components/joker" ],
          "actions": [ { "id": "draw", "label": "Draw two", "effect": "hits += 20; current = next(me);" } ]
        }
        """;

    [Fact]
    public void An_expansion_adds_elements_after_the_base_and_merges_options_assets_style_and_setup()
    {
        var root = Resolved(Cards, "{}", 2, Tricks);
        Assert.Equal(["plain", "joker", "trump"], Ids(root, "components"));
        Assert.Equal(["deck", "discard", "table"], Ids(root, "zones"));
        Assert.Equal(["noted", "done", "trumped"], Ids(root, "rules"));
        Assert.Equal(["draw", "play"], root.GetProperty("phases")[0].GetProperty("actions").EnumerateArray().Select(a => a.GetString()));
        Assert.Equal(["art", "trick"], root.GetProperty("assets").EnumerateArray().Select(a => a.GetProperty("name").GetString()));
        var theme = root.GetProperty("style").GetProperty("theme");
        Assert.Equal("#00ff00", theme.GetProperty("accent").GetString());
        Assert.Equal("#101010", theme.GetProperty("background").GetString());
        Assert.Equal("Cards", root.GetProperty("meta").GetProperty("name").GetString());

        var game = GameEngine.Resolve(El(Cards), Many(Tricks), Chosen(), 2).Game!;
        using var state = Start(game, 2);
        Assert.Contains("base", state.RootElement.GetProperty("log").GetRawText());
        Assert.True(state.RootElement.GetProperty("log").GetRawText().IndexOf("base") < state.RootElement.GetProperty("log").GetRawText().IndexOf("tricks"));
    }

    [Fact]
    public void An_element_with_an_existing_id_replaces_it_whole_and_remove_takes_elements_out()
    {
        var root = Resolved(Cards, "{}", 2, Swap);
        Assert.Equal(["plain"], Ids(root, "components"));
        Assert.Contains("Draw two", root.GetProperty("actions")[0].GetRawText());
        Assert.Equal(["draw"], Ids(root, "actions"));
    }

    [Fact]
    public void Several_expansions_apply_in_order_and_a_second_one_cannot_add_an_id_the_first_added()
    {
        var both = Resolved(Cards, "{}", 2, Tricks, Swap);
        Assert.Equal(["plain", "trump"], Ids(both, "components"));
        Assert.Equal(["draw", "play"], Ids(both, "actions"));

        var twin = GameEngine.Merge(El(Cards), Many(Tricks, Tricks.Replace("\"extends\": \"cards\"", "\"extends\": \"cards\"")));
        Assert.False(twin.IsValid);
        Assert.Contains(twin.Diagnostics, d => d.Path == "expansions[1].zones[0].id" && d.Message.Contains("expansion 1") && d.Message.Contains("expansion 2"));
    }

    [Fact]
    public void Expansions_that_do_not_fit_are_refused_before_anything_is_built()
    {
        var gone = GameEngine.Merge(El(Cards), Many("""{ "extends": "cards", "remove": [ "zones/nowhere" ] }"""));
        Assert.Contains(gone.Diagnostics, d => d.Path == "expansions[0].remove[0]" && d.Message.Contains("Nothing to remove"));

        var odd = GameEngine.Merge(El(Cards), Many("""{ "extends": "cards", "remove": [ "zones" ] }"""));
        Assert.Contains(odd.Diagnostics, d => d.Path == "expansions[0].remove[0]");

        var noExtends = GameEngine.Merge(El(Cards), Many("""{ "zones": [] }"""));
        Assert.Contains(noExtends.Diagnostics, d => d.Path == "expansions[0].extends");

        var wrongBase = GameEngine.Merge(El(Cards), Many(Tricks), baseId: "other");
        Assert.Contains(wrongBase.Diagnostics, d => d.Path == "expansions[0].extends" && d.Message.Contains("'cards'"));
        Assert.True(GameEngine.Merge(El(Cards), Many(Tricks), baseId: "cards").IsValid);

        var chain = GameEngine.Merge(El(Tricks), Many(Swap));
        Assert.Contains(chain.Diagnostics, d => d.Path == "extends");

        var unnamed = GameEngine.Merge(El(Cards), Many("""{ "extends": "cards", "zones": [ { "label": "x" } ] }"""));
        Assert.Contains(unnamed.Diagnostics, d => d.Path == "expansions[0].zones[0]");
    }

    [Fact]
    public void An_expansion_cannot_be_checked_or_played_alone_but_is_checked_with_its_base()
    {
        var alone = Validate(Tricks);
        Assert.False(alone.IsValid);
        Assert.Contains(alone.Diagnostics, d => d.Path == "extends");

        Assert.True(GameEngine.Validate(El(Cards), Many(Tricks)).IsValid);

        var broken = Tricks.Replace("\"hits += 100;\"", "\"hits += missing;\"");
        var result = GameEngine.Validate(El(Cards), Many(broken));
        Assert.False(result.IsValid);
        Assert.Contains(result.Diagnostics, d => d.Message.Contains("missing"));
    }

    [Fact]
    public void An_expansion_can_remove_one_kind_of_piece_and_widen_the_player_range()
    {
        var withItems = JsonNode.Parse(Cards)!.AsObject();
        withItems["components"]![0]!["items"] = JsonNode.Parse("""[ { "id": "a" }, { "id": "b" } ]""");
        var expansion = """{ "extends": "cards", "meta": { "name": "More", "maxPlayers": 6 }, "remove": [ "components/plain/b" ] }""";
        var root = Resolved(withItems.ToJsonString(), "{}", 2, expansion);
        Assert.Equal(["a"], root.GetProperty("components")[0].GetProperty("items").EnumerateArray().Select(i => i.GetProperty("id").GetString()));
        Assert.Equal(6, root.GetProperty("meta").GetProperty("maxPlayers").GetInt32());
    }

    [Fact]
    public void Expansions_bring_their_own_options_and_when_applies_after_merging()
    {
        var expansion = """
            { "extends": "cards",
              "options": [ { "id": "wild", "label": "Wild", "kind": "toggle", "default": false } ],
              "components": [ { "id": "wildcard", "zone": "deck", "count": 2, "when": "option.wild" } ] }
            """;
        var off = Resolved(Cards, "{}", 2, expansion);
        Assert.Equal(["plain", "joker"], Ids(off, "components"));
        var on = Resolved(Cards, """{ "wild": true }""", 2, expansion);
        Assert.Equal(["plain", "joker", "wildcard"], Ids(on, "components"));
        Assert.True(GameEngine.Validate(El(Cards), Many(expansion)).IsValid);
    }

    [Fact]
    public void A_merged_table_definition_keeps_its_when_and_resolving_it_again_gives_the_same_game()
    {
        var merged = GameEngine.Merge(El(Harbour), [], Chosen("""{ "harbour": true }"""));
        Assert.True(merged.IsValid);
        Assert.Contains("\"when\"", merged.Definition!.RootElement.GetRawText());
        var game = GameEngine.Compile(merged.Definition.RootElement);
        var direct = GameEngine.Resolve(El(Harbour), [], Chosen("""{ "harbour": true }"""), 2).Game!;
        Assert.Equal(direct.ContentHash, game.ContentHash);

        using var state = Start(game, 3);
        Assert.Contains("harbourBonus", state.RootElement.GetProperty("definition").GetRawText());
        Assert.Throws<ArgumentException>(() => Start(game, 5));
    }

    [Fact]
    public void Resolve_reports_a_table_size_the_game_does_not_allow()
    {
        var r = GameEngine.Resolve(El(Harbour), [], Chosen(), 9);
        Assert.False(r.IsValid);
        Assert.Contains(r.Diagnostics, d => d.Message.Contains("2-4 players"));
    }

    [Fact]
    public void Simulation_takes_the_options_and_expansions()
    {
        var variant = GameEngine.Simulate(El(Harbour), [], Chosen("""{ "harbour": true, "goal": 6 }"""), 3, 20, 7, CancellationToken.None);
        Assert.Equal(20, variant.Completed);
        Assert.Empty(variant.RuleErrors);

        var withTricks = GameEngine.Simulate(El(Cards), Many(Tricks), Chosen(), 2, 3, 1, CancellationToken.None);
        Assert.Empty(withTricks.RuleErrors);
        Assert.Equal(3, withTricks.Completed);

        Assert.Throws<DefinitionException>(() =>
            GameEngine.Simulate(El(Cards), Many("""{ "remove": [ "zones/x" ] }"""), Chosen(), 2, 1, 1, CancellationToken.None));
    }

    [Fact]
    public void Games_without_variants_are_unchanged_by_the_new_checks()
    {
        var plain = Validate(MinimalDefinition());
        Assert.True(plain.IsValid);
        Assert.DoesNotContain("options", plain.Normalized!.RootElement.GetRawText().Split("\"vars\"")[0]);
    }
}
