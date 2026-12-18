using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// One value declaration with one visibility rule (format reference, 33): every thing declares its values in <c>vars</c>, and
/// who sees a value, a count or a piece is one question. The throwaway game below needs all of it: where a player's pieces
/// are is known to that player only (a private board whose counts are hidden), and what a piece is worth is known to its
/// owner only although everybody sees the piece.
/// </summary>
public class ValueVisibilityTests
{
    /// <summary>
    /// "Depth Charge": each player has two subs, lying in the open in their dock, and a sea of their own that nobody else can
    /// look into. First everyone sinks their subs, one a turn, onto their own sea; a sub gets a secret rank as it goes down and
    /// its space a secret depth. Then players take turns firing at a space of somebody else's sea: a miss marks the space, a hit
    /// marks it and shows the sub to everyone. When somebody has lost both subs, whoever scored most hits wins.
    /// </summary>
    private const string DepthCharge = """
        {
          "schemaVersion": 5,
          "meta": { "name": "Depth Charge", "minPlayers": 2, "maxPlayers": 4 },
          "components": [ { "id": "subs", "zone": "dock", "scope": "player", "count": 2,
                            "vars": [ { "id": "rank", "type": "number", "min": 0, "max": 9999, "visibility": "owner" } ] } ],
          "zones": [ { "id": "dock", "label": "Dock", "scope": "player" } ],
          "boards": [ { "id": "sea", "label": "Sea", "scope": "player", "visibility": "owner", "counts": "owner",
                        "generate": { "kind": "grid", "rows": 2, "cols": 3 },
                        "vars": [ { "id": "shot", "type": "choice", "values": ["none", "miss", "hit"] },
                                  { "id": "depth", "initial": 0, "visibility": "owner" } ],
                        "view": { "space": { "label": "count(space) == 0 ? \"open\" : \"sub at \" + str(space.depth)" } } } ],
          "vars": [ { "id": "hits", "scope": "player", "initial": 0, "show": true },
                    { "id": "heard", "scope": "shared", "initial": 0 } ],
          "phases": [ { "id": "sink", "actions": ["sink"] }, { "id": "fire", "actions": ["fire"] } ],
          "actions": [
            { "id": "sink",
              "params": [ { "name": "sub", "from": "me.dock" },
                          { "name": "space", "from": "filter(spaces(me.sea), s => count(s) == 0)" } ],
              "effect": "sub.rank = random(7001, 7009); space.depth = sub.rank + 1000; move(sub, space); current = next(current); if (all(players, p => count(p.dock) == 0)) { goto(\"fire\"); }" },
            { "id": "fire",
              "params": [ { "name": "who", "from": "opponents(me)" },
                          { "name": "space", "from": "filter(spaces(who.sea), s => s.shot == \"none\")" } ],
              "effect": "if (count(space) == 0) { space.shot = \"miss\"; } else { space.shot = \"hit\"; reveal(last(space), players); me.hits += 1; } current = next(current);" } ],
          "rules": [
            { "id": "ranked", "on": "changed", "of": "subs.rank", "do": "heard += 1;" },
            { "id": "sounded", "on": "changed", "of": "sea.depth", "do": "heard += 1;" },
            { "id": "down", "on": "moved", "if": "to.kind == \"space\"", "do": "heard += 1;" },
            { "id": "over", "on": "always", "if": "phase == \"fire\" and any(players, p => all(spaces(p.sea), s => count(s) == 0 or s.shot == \"hit\"))",
              "do": "endGame([maxBy(players, p => p.hits)]);" } ],
          "view": { "card": { "label": "\"Sub \" + str(card.rank)" } }
        }
        """;

    private static JsonObject Game() => JsonNode.Parse(DepthCharge)!.AsObject();

    private static JsonElement View(CompiledGame game, JsonDocument state, string player) =>
        GameEngine.Project(game, state.RootElement, player).RootElement;

    private static JsonElement Sea(JsonElement view, string owner) =>
        view.GetProperty("boards").EnumerateArray().Single(b => b.GetProperty("owner").GetString() == owner);

    private static JsonElement Space(JsonElement board, string id) =>
        board.GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == id);

    /// <summary>Player 1 sinks a sub at 0,1 and player 2 one at 1,2; gives the state and the trace of player 1's move.</summary>
    private static (CompiledGame Game, JsonDocument State, string Trace) AfterTwoSubs()
    {
        var game = Compile(Game());
        var state = Start(game, 2);
        var first = GameEngine.Apply(game, state.RootElement, "p1", Action("sink", new { sub = "c1", space = "sea|p1@0,1" }), DateTimeOffset.UnixEpoch, trace: true);
        Assert.Null(first.Rejection);
        state = first.NewState!;
        Assert.Null(Do(game, ref state, "p2", "sink", new { sub = "c3", space = "sea|p2@1,2" }).Rejection);
        return (game, state, string.Join("\n", first.Trace!.Select(t => t.ToString())));
    }

    private static (long Rank, long Depth) Secrets(JsonDocument state, string sub, string space) =>
        (state.RootElement.GetProperty("pieces").GetProperty(sub).GetProperty("state").GetProperty("rank").GetInt64(),
         state.RootElement.GetProperty("places").GetProperty(space).GetProperty("depth").GetInt64());

    [Fact]
    public void A_hidden_position_is_not_in_another_seats_view()
    {
        var (game, state, _) = AfterTwoSubs();
        var theirs = Sea(View(game, state, "p2"), "p1");
        Assert.All(theirs.GetProperty("spaces").EnumerateArray(), s =>
        {
            Assert.Equal(JsonValueKind.Null, s.GetProperty("count").ValueKind);
            Assert.Equal(JsonValueKind.Null, s.GetProperty("cards").ValueKind);
            Assert.Equal("open", s.GetProperty("label").GetString()); // the look is worked out for the viewer, who is not told
        });
        // Every space of the other sea reads the same to player 2: nothing tells the occupied one apart.
        string[] placed = ["key", "id", "x", "y"];
        Assert.Single(theirs.GetProperty("spaces").EnumerateArray()
            .Select(s => string.Join(",", s.EnumerateObject().Where(p => !placed.Contains(p.Name)).Select(p => p.Name + "=" + p.Value.GetRawText()))).Distinct());

        var mine = Sea(View(game, state, "p1"), "p1");
        Assert.Equal(1, Space(mine, "0,1").GetProperty("count").GetInt32());
        Assert.Equal("c1", Space(mine, "0,1").GetProperty("cards")[0].GetProperty("id").GetString());
        Assert.Equal(0, Space(mine, "0,0").GetProperty("count").GetInt32());
    }

    [Fact]
    public void A_hidden_value_is_not_in_another_seats_view_whoever_it_is_on()
    {
        var (game, state, _) = AfterTwoSubs();
        var (rank, depth) = Secrets(state, "c1", "sea|p1@0,1");
        Assert.InRange(rank, 7001, 7009);
        Assert.Equal(rank + 1000, depth);

        // Player 1's other sub lies in the open: everybody sees the piece, only player 1 its rank (here still 0).
        var dock = View(game, state, "p2").GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("key").GetString() == "dock|p1");
        var sub = dock.GetProperty("cards")[0];
        Assert.Equal("c2", sub.GetProperty("id").GetString());
        Assert.False(sub.GetProperty("props").TryGetProperty("rank", out _));
        Assert.Equal("Sub ", sub.GetProperty("label").GetString());
        var own = View(game, state, "p1").GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("key").GetString() == "dock|p1");
        Assert.Equal(0, own.GetProperty("cards")[0].GetProperty("props").GetProperty("rank").GetInt32());

        // The space keeps its public value and withholds the hidden one.
        var theirs = Space(Sea(View(game, state, "p2"), "p1"), "0,1").GetProperty("state");
        Assert.Equal("none", theirs.GetProperty("shot").GetString());
        Assert.False(theirs.TryGetProperty("depth", out _));
        var mine = Space(Sea(View(game, state, "p1"), "p1"), "0,1");
        Assert.Equal(depth, mine.GetProperty("state").GetProperty("depth").GetInt64());
        Assert.Equal(rank, mine.GetProperty("cards")[0].GetProperty("props").GetProperty("rank").GetInt64());
        Assert.Equal("sub at " + depth, mine.GetProperty("label").GetString());

        // Nowhere in player 2's whole view, legal actions included.
        var whole = View(game, state, "p2").GetRawText();
        Assert.DoesNotContain(rank.ToString(), whole);
        Assert.DoesNotContain(depth.ToString(), whole);
        Assert.DoesNotContain("\"c1\"", whole);
    }

    [Fact]
    public void The_trace_spells_out_neither_a_hidden_value_nor_a_hidden_position()
    {
        var (_, state, trace) = AfterTwoSubs();
        var (rank, depth) = Secrets(state, "c1", "sea|p1@0,1");
        Assert.Contains("subs c1's rank changed", trace);     // all three rules heard, in one shape
        Assert.Contains("'s depth changed", trace);
        Assert.Contains("moved from Dock of Player 1 to Sea of Player 1", trace);
        Assert.DoesNotContain(rank.ToString(), trace);
        Assert.DoesNotContain(depth.ToString(), trace);
        Assert.DoesNotContain("0,1", trace);
        Assert.Equal(6, GlobalVar(state, "heard").GetInt32()); // rank, depth and the move, for each of the two subs
    }

    [Fact]
    public void The_list_of_moves_offers_every_space_and_names_no_hidden_piece()
    {
        var (game, state, _) = AfterTwoSubs();
        Do(game, ref state, "p1", "sink", new { sub = "c2", space = "sea|p1@1,0" });
        Do(game, ref state, "p2", "sink", new { sub = "c4", space = "sea|p2@0,0" });
        Assert.Equal("fire", Phase(state));
        var shots = GameEngine.GetLegalActions(game, state.RootElement, "p1");
        Assert.Equal(6, shots.Count); // all six spaces of the other sea, empty or not
        Assert.All(shots, a => Assert.StartsWith("sea|p2@", JsonSerializer.Serialize(a.Params["space"]).Trim('"')));
        var listed = View(game, state, "p1").GetProperty("legalActions").GetRawText();
        Assert.DoesNotContain("c3", listed);
        Assert.DoesNotContain("c4", listed);
        Assert.DoesNotContain("sub at", listed);
    }

    [Fact]
    public void A_hit_shows_the_sub_and_its_rank_to_everyone_through_the_same_rule()
    {
        var (game, state, _) = AfterTwoSubs();
        Do(game, ref state, "p1", "sink", new { sub = "c2", space = "sea|p1@1,0" });
        Do(game, ref state, "p2", "sink", new { sub = "c4", space = "sea|p2@0,0" });
        Assert.Null(Do(game, ref state, "p1", "fire", new { who = "p2", space = "sea|p2@1,2" }).Rejection);
        Assert.Null(Do(game, ref state, "p2", "fire", new { who = "p1", space = "sea|p1@0,0" }).Rejection);

        var theirs = Sea(View(game, state, "p1"), "p2");
        var hit = Space(theirs, "1,2");
        Assert.Equal("hit", hit.GetProperty("state").GetProperty("shot").GetString());
        var shown = hit.GetProperty("cards")[0];
        Assert.Equal("c3", shown.GetProperty("id").GetString());
        Assert.InRange(shown.GetProperty("props").GetProperty("rank").GetInt64(), 7001, 7009); // reveal covers the piece and what is on it
        Assert.Equal(JsonValueKind.Null, hit.GetProperty("count").ValueKind);                  // the count is still the board's to tell
        Assert.Equal(JsonValueKind.Null, Space(theirs, "0,0").GetProperty("cards").ValueKind); // the other sub is still out of sight

        Assert.Equal("miss", Space(Sea(View(game, state, "p1"), "p1"), "0,0").GetProperty("state").GetProperty("shot").GetString());
        Assert.Equal(1, PlayerVar(state, "p1", "hits").GetInt32());
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void The_game_plays_to_the_end_with_random_bots(int players)
    {
        var report = GameEngine.Simulate(Compile(Game()), players, 40, 11, CancellationToken.None);
        Assert.Equal(report.Games, report.Completed);
        Assert.Equal(0, report.DeadEnds);
        Assert.Equal(0, report.LimitHits);
        Assert.Empty(report.RuleErrors);
    }

    [Fact]
    public void A_move_that_read_a_hidden_count_or_value_cannot_be_taken_back()
    {
        var def = Game();
        def["meta"]!["undo"] = "step";
        def["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "idle", "effect": "heard += 1;" }"""));
        def["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "ownDepth", "effect": "heard = space(me.sea, 0, 1).depth + count(space(me.sea, 0, 1));" }"""));
        def["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "count", "effect": "heard = count(space(next(me).sea, 0, 1));" }"""));
        def["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "depth", "effect": "heard = space(next(me).sea, 1, 2).depth;" }"""));
        def["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "rank", "effect": "heard = last(next(me).dock).rank;" }"""));
        def["phases"]![0]!["actions"] = JsonNode.Parse("""["sink", "idle", "ownDepth", "count", "depth", "rank"]""");
        var game = Compile(def);
        var state = Start(game, 2);
        Do(game, ref state, "p1", "sink", new { sub = "c1", space = "sea|p1@0,1" });
        Do(game, ref state, "p2", "sink", new { sub = "c3", space = "sea|p2@1,2" });
        bool CanUndo() => GameEngine.GetLegalActions(game, state.RootElement, "p1").Any(a => a.Type == "$undo");

        Assert.Null(Do(game, ref state, "p1", "idle").Rejection);
        Assert.True(CanUndo());                                                  // nothing hidden was read
        Assert.Null(Do(game, ref state, "p1", "ownDepth").Rejection);
        Assert.True(CanUndo());                                                  // their own secrets are no news to them
        Assert.Null(Do(game, ref state, "p1", "count").Rejection);
        Assert.False(CanUndo());                                                 // how many pieces are on a space of p2's sea
        Assert.Null(Do(game, ref state, "p1", "idle").Rejection);
        Assert.True(CanUndo());
        Assert.Null(Do(game, ref state, "p1", "depth").Rejection);
        Assert.False(CanUndo());                                                 // a hidden value of a place
        Assert.Null(Do(game, ref state, "p1", "idle").Rejection);
        Assert.Null(Do(game, ref state, "p1", "rank").Rejection);
        Assert.False(CanUndo());                                                 // a hidden value of a piece that lies in the open
    }

    // ---- the declaration ----

    [Fact]
    public void The_normalized_form_writes_every_owner_the_same_way_and_reads_back_the_same()
    {
        var first = Validate(Game());
        Assert.True(first.IsValid, Diagnose(Game()));
        var n = first.Normalized!.RootElement;
        Assert.Equal(5, n.GetProperty("schemaVersion").GetInt32());
        Assert.Equal("""[{"id":"rank","initial":0,"type":"number","min":0,"max":9999,"visibility":"owner"}]""",
            n.GetProperty("components")[0].GetProperty("vars").GetRawText());
        var sea = n.GetProperty("boards")[0];
        Assert.Equal("owner", sea.GetProperty("counts").GetString());
        Assert.Equal("""[{"id":"shot","initial":"none","type":"choice","values":["none","miss","hit"]},{"id":"depth","initial":0,"visibility":"owner"}]""",
            sea.GetProperty("vars").GetRawText());
        var second = Validate(n.GetRawText());
        Assert.Equal(n.GetRawText(), second.Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void The_spellings_of_version_2_give_the_same_game_and_are_refused_in_version_3()
    {
        var old = Game();
        old["schemaVersion"] = 2;
        var subs = old["components"]![0]!.AsObject();
        subs.Remove("vars");
        subs["state"] = JsonNode.Parse("""{ "rank": { "type": "number", "min": 0, "max": 9999, "visibility": "owner" } }""");
        var sea = old["boards"]![0]!.AsObject();
        sea.Remove("vars");
        sea["state"] = JsonNode.Parse("""{ "shot": { "type": "choice", "values": ["none", "miss", "hit"] }, "depth": { "type": "any", "initial": 0, "visibility": "owner" } }""");
        var two = Validate(old);
        Assert.True(two.IsValid, Diagnose(old));
        var asThree = Game();
        asThree["boards"]![0]!["vars"]![1]!["type"] = "any";
        Assert.Equal(Validate(asThree).Normalized!.RootElement.GetRawText(), two.Normalized!.RootElement.GetRawText());

        old["schemaVersion"] = 3;
        var errors = Validate(old).Diagnostics.Where(d => d.Severity == Diagnostic.Error).ToList();
        Assert.Contains(errors, d => d.Path == "components[0].state"
            && d.Message == "\"state\" is how schemaVersion 2 wrote this. Write a \"vars\" list of { \"id\", \"initial\" }, or set schemaVersion back to 2.");
        Assert.Contains(errors, d => d.Path == "boards[0].state");
    }

    [Theory]
    [InlineData("zones", """{ "id": "pool", "vars": [ { "id": "open", "visibility": "owner" } ] }""", "zones[1].vars[0].visibility", "Only a value of a player's zone or board can have 'owner' visibility.")]
    [InlineData("zones", """{ "id": "pool", "counts": "owner" }""", "zones[1].counts", "Only player zones can show their counts to the 'owner' only.")]
    [InlineData("zones", """{ "id": "pool", "vars": [ { "id": "open" }, { "id": "open" } ] }""", "zones[1].vars[1].id", "Duplicate id 'open'.")]
    [InlineData("zones", """{ "id": "pool", "vars": [ { "id": "n", "compute": "1" } ] }""", "zones[1].vars[0].compute", "Only a value of the game or of a player can be worked out with 'compute'.")]
    [InlineData("boards", """{ "id": "map", "spaces": [ { "id": "a" } ], "vars": [ { "id": "toll", "on": "road" } ] }""", "boards[1].vars[0].on", "one of")]
    public void A_mistake_in_a_declaration_is_reported_where_it_is(string section, string entry, string path, string message)
    {
        var def = Game();
        def[section]!.AsArray().Add(JsonNode.Parse(entry));
        Assert.Contains(Validate(def).Diagnostics, d => d.Severity == Diagnostic.Error && d.Path == path && d.Message.Contains(message));
    }

    /// <summary>One rule shape hears a change on any owner, and <c>next()</c> steps a declared value on any owner.</summary>
    [Fact]
    public void One_change_rule_and_one_way_to_step_a_value_for_every_owner()
    {
        var def = WithSections("""
            "components": [ { "id": "units", "zone": "pool", "count": 1, "vars": [ { "id": "mood", "type": "choice", "values": ["calm", "cross"] } ] } ],
            "zones": [ { "id": "pool", "vars": [ { "id": "tide", "type": "choice", "values": ["low", "high"] } ] } ],
            "boards": [ { "id": "map", "spaces": [ { "id": "a" }, { "id": "b" } ], "links": [ { "id": "ab", "from": "a", "to": "b" } ],
                          "vars": [ { "id": "light", "type": "choice", "values": ["off", "on"] },
                                    { "id": "gate", "on": "link", "type": "choice", "values": ["shut", "ajar"] } ] } ],
            "vars": [ { "id": "weather", "type": "choice", "values": ["sun", "rain"] },
                      { "id": "nerve", "scope": "player", "type": "choice", "values": ["steady", "shaky"] },
                      { "id": "seen", "initial": [] } ],
            "phases": [ { "id": "main", "actions": ["step"] } ],
            "actions": [ { "id": "step", "effect": "weather = next(weather); me.nerve = next(me.nerve); last(pool).mood = next(last(pool).mood); pool.tide = next(pool.tide); space(map, \"a\").light = next(space(map, \"a\").light); link(map, \"ab\").gate = next(link(map, \"ab\").gate);" } ],
            "rules": [
              { "id": "r1", "on": "changed", "of": "weather", "do": "seen = flatten([seen, [str(thing) + \":\" + old + \" to \" + new]]);" },
              { "id": "r2", "on": "changed", "of": "player.nerve", "do": "seen = flatten([seen, [thing + \":\" + old + \" to \" + new]]);" },
              { "id": "r3", "on": "changed", "of": "units.mood", "do": "seen = flatten([seen, [thing + \":\" + old + \" to \" + new]]);" },
              { "id": "r4", "on": "changed", "of": "pool.tide", "do": "seen = flatten([seen, [thing.id + \":\" + old + \" to \" + new]]);" },
              { "id": "r5", "on": "changed", "of": "map.light", "do": "seen = flatten([seen, [thing.id + \":\" + old + \" to \" + new]]);" },
              { "id": "r6", "on": "changed", "of": "map.gate", "do": "seen = flatten([seen, [thing.id + \":\" + old + \" to \" + new]]);" } ]
            """);
        var game = Compile(def);
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "step").Rejection);
        Assert.Equal("""[":sun to rain","p1:steady to shaky","c1:calm to cross","pool:low to high","a:off to on","ab:shut to ajar"]""", GlobalVar(state, "seen").GetRawText());
    }

    /// <summary>A built-in that was a second name for another is respelled when the rule is checked; a game's own function of that name is left alone.</summary>
    [Fact]
    public void An_old_function_name_is_respelled_unless_the_game_wrote_one_of_that_name()
    {
        const string board = """
            "schemaVersion": 3,
            "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 3, "cols": 3 } } ],
            "vars": [ { "id": "n", "initial": 0 } ], "phases": [ { "id": "main", "actions": ["go"] } ],
            "actions": [ { "id": "go", "effect": "n = count(neighbors(space(g, 1, 1)));" } ]
            """;
        var old = Validate(WithSections(board));
        Assert.True(old.IsValid);
        Assert.Contains("\"fn\":\"linked\"", old.Normalized!.RootElement.GetRawText());
        Assert.DoesNotContain("neighbors", old.Normalized.RootElement.GetRawText());
        var state = Start(old.Game!);
        Do(old.Game!, ref state, "p1", "go");
        Assert.Equal(4, GlobalVar(state, "n").GetInt32());

        var own = Validate(WithSections(board + """, "functions": [ { "id": "neighbors", "params": ["s"], "body": "[s]" } ]"""));
        Assert.True(own.IsValid);
        Assert.Contains("\"fn\":\"neighbors\"", own.Normalized!.RootElement.GetRawText());
        state = Start(own.Game!);
        Do(own.Game!, ref state, "p1", "go");
        Assert.Equal(1, GlobalVar(state, "n").GetInt32());
        Assert.DoesNotContain(GameEngine.Catalog().RootElement.GetProperty("functions").EnumerateArray(), f => f.GetProperty("name").GetString() == "neighbors");
    }

    /// <summary>The status line and worked-out values are looks (33.2): they cannot say what the view itself withholds.</summary>
    [Fact]
    public void The_status_line_and_a_derived_value_read_nothing_the_viewer_is_not_shown()
    {
        var d = Game();
        d["view"]!["status"] = "\"P1 sea \" + str(count(filter(spaces(first(players).sea), s => count(s) > 0))) + \" depth \" + str(space(first(players).sea, 0, 1).depth)";
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "sunk", "scope": "player", "show": true, "compute": "sum(spaces(player.sea), s => count(s))" }"""));
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "deepest", "scope": "shared", "show": true, "compute": "space(first(players).sea, 0, 1).depth" }"""));
        var game = Compile(d);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "sink", new { sub = "c1", space = "sea|p1@0,1" }).Rejection);
        var depth = Secrets(state, "c1", "sea|p1@0,1").Depth;

        string Var(JsonElement vars, string id) => vars.EnumerateArray().Single(v => v.GetProperty("id").GetString() == id).GetProperty("value").GetRawText();
        string Sunk(string viewer) => Var(View(game, state, viewer).GetProperty("players")[0].GetProperty("vars"), "sunk");

        Assert.Equal($"P1 sea 1 depth {depth}", View(game, state, "p1").GetProperty("status").GetString());
        Assert.Equal("1", Sunk("p1"));
        Assert.Equal(depth.ToString(), Var(View(game, state, "p1").GetProperty("globals"), "deepest"));

        var theirs = View(game, state, "p2");
        Assert.Equal("P1 sea 0 depth ", theirs.GetProperty("status").GetString());
        Assert.Equal("0", Sunk("p2"));
        Assert.Equal("null", Var(theirs.GetProperty("globals"), "deepest"));
        Assert.DoesNotContain(depth.ToString(), theirs.GetRawText());
    }
}
