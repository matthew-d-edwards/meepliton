using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestGames;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The automatic log (format reference, 41.4). What anyone but the mover reads of a move is a function of their own two views
/// and the mover's name, so two tables that look alike to a reader stay alike to them.
/// </summary>
public class AutoLogTests
{
    internal const string Onlooker = "onlooker";

    internal static JsonElement View(CompiledGame game, JsonDocument state, string viewer) => GameEngine.Project(game, state.RootElement, viewer).RootElement;

    [Fact]
    public void A_piece_turned_over_where_it_lies_is_said_to_turn()
    {
        static JsonElement Table(string id, string label) => JsonDocument.Parse(
            $$$"""{"zones":[{"key":"z","label":"Grid","cards":[{"id":"{{{id}}}","label":"{{{label}}}"}]}]}""").RootElement;
        Assert.Equal("Ann: Sun turned face down", GameEngine.SeenChange(Table("c1", "Sun"), Table("h1", "a hidden piece"), "Ann"));
        Assert.Equal("Ann: Sun turned face up", GameEngine.SeenChange(Table("h1", "a hidden piece"), Table("c1", "Sun"), "Ann"));
    }

    private static long Total(JsonElement view) => view.TryGetProperty("logTotal", out var total) ? total.GetInt64() : view.GetProperty("log").GetArrayLength();

    /// <summary>The lines a reader was given between two of their views.</summary>
    internal static string[] Fresh(JsonElement before, JsonElement after) =>
        after.GetProperty("log").EnumerateArray().Select(l => l.GetString()!).TakeLast((int)(Total(after) - Total(before))).ToArray();

    private static IEnumerable<string> Readers(JsonDocument state, string mover) =>
        state.RootElement.GetProperty("players").EnumerateArray().Select(p => p.GetProperty("id").GetString()!).Where(p => p != mover).Append(Onlooker);

    /// <summary>
    /// Makes a move and holds the engine to the rule, in every game: everyone but the mover reads exactly one line, the one worked
    /// out from their own two views. Returns the mover's new lines.
    /// </summary>
    internal static string[] Move(CompiledGame game, ref JsonDocument state, string mover, string type, object? args = null)
    {
        var name = state.RootElement.GetProperty("players").EnumerateArray().Single(p => p.GetProperty("id").GetString() == mover).GetProperty("name").GetString()!;
        var readers = Readers(state, mover).ToList();
        var table = state;
        var before = readers.ToDictionary(r => r, r => View(game, table, r));
        var mine = View(game, table, mover);
        var result = Do(game, ref state, mover, type, args);
        Assert.Null(result.Rejection);
        var own = Fresh(mine, View(game, state, mover));
        foreach (var reader in readers)
        {
            var after = View(game, state, reader);
            // The one thing a reader is told besides: that their own choice was skipped, and why.
            var fresh = Fresh(before[reader], after).Where(l => !(l.Contains("' was skipped: ") && reader != Onlooker)).ToArray();
            // Where the move was the last of choices made together, locking it in shows nothing and what came of it is nobody's.
            string[] expected = fresh.Length == 2 && fresh[1].StartsWith("Everyone chose", StringComparison.Ordinal)
                ? [$"{name} acted", GameEngine.SeenChange(before[reader], after, null, together: true)]
                : [GameEngine.SeenChange(before[reader], after, name)];
            Assert.Equal(expected, fresh);
            foreach (var line in fresh) Assert.DoesNotMatch(@"\bp\d+\b|@", line);
        }
        return own;
    }

    /// <summary>
    /// Two tables that look the same to each reader; the mover does one thing on the first and another on the second. Each
    /// reader's whole view, log included, is still the same on both.
    /// </summary>
    private static void LooksTheSame(CompiledGame game, ref JsonDocument one, ref JsonDocument two, string mover, (string Type, object? Args) first, (string Type, object? Args) second, params string[] readers)
    {
        var (was, also) = (one, two);
        foreach (var reader in readers) Assert.Equal(View(game, was, reader).GetRawText(), View(game, also, reader).GetRawText());
        Move(game, ref one, mover, first.Type, first.Args);
        Move(game, ref two, mover, second.Type, second.Args);
        var (now, too) = (one, two);
        foreach (var reader in readers) Assert.Equal(View(game, now, reader).GetRawText(), View(game, too, reader).GetRawText());
    }

    // ---- every pinned game, played at random ----

    public static TheoryData<string> Pinned() => new(Directory.GetFiles(StudioGamesTests.Dir(), "*.json").Select(Path.GetFileName).Where(f => f != "spaces.json").Order()!); // spaces.json is no game

    [Theory]
    [MemberData(nameof(Pinned))]
    public void In_every_pinned_game_what_others_read_is_worked_out_from_their_own_views_alone(string file)
    {
        var game = Compile(File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), file)));
        var made = 0;
        foreach (var seats in new[] { game.MinPlayers, game.MaxPlayers }.Distinct())
            for (ulong seed = 1; seed <= 3; seed++)
            {
                var state = Start(game, seats, seed);
                var dice = new Random((int)seed);
                for (var tries = 0; tries < 200 && !(state.RootElement.TryGetProperty("result", out var result) && result.ValueKind == JsonValueKind.Object); tries++)
                {
                    var moves = Players(seats).SelectMany(p => GameEngine.GetLegalActions(game, state.RootElement, p.Id)
                        .Where(a => a.Type != "$undo").Select(a => (p.Id, Action: a))).ToList();
                    if (moves.Count == 0) break;
                    var (mover, action) = moves[dice.Next(moves.Count)];
                    if (Filled(action, dice) is not { } args || GameEngine.Apply(game, state.RootElement, mover, Action(action.Type, args)).Rejection is not null) continue;
                    Move(game, ref state, mover, action.Type, args);
                    made++;
                }
            }
        Assert.True(made > 10, $"{file}: only {made} moves were made");
    }

    /// <summary>A listed move with whatever it still asks for filled in at random; null for one this test does not know how to fill in.</summary>
    internal static Dictionary<string, JsonElement>? Filled(LegalAction action, Random dice)
    {
        var args = action.Params.ToDictionary(kv => kv.Key, kv => kv.Value);
        foreach (var input in action.Inputs ?? [])
        {
            var some = input.Candidates is { Count: > 0 } offered
                ? offered.OrderBy(_ => dice.Next()).Take((int)Math.Max(input.Min ?? 1, 1)).Select(c => c.Value).ToList() : null;
            switch (input.Kind)
            {
                case "number": args[input.Name] = JsonSerializer.SerializeToElement(dice.NextInt64(input.Min ?? 0, (input.Max ?? 3) + 1)); break;
                case "text": args[input.Name] = JsonSerializer.SerializeToElement("x"); break;
                case "pick" when some is not null: args[input.Name] = some[0]; break;
                case "pickMany" or "order" when some is not null && input.Route is null: args[input.Name] = JsonSerializer.SerializeToElement(some); break;
                default: return null;
            }
        }
        return args;
    }

    // ---- the attacks that broke the rule's two predecessors ----

    private const string Armed = """
        "vars": [ { "id": "armed", "scope": "player", "type": "toggle", "initial": false, "visibility": "owner" },
                  { "id": "charge", "scope": "player", "type": "number", "initial": 0, "visibility": "owner" },
                  { "id": "plays", "scope": "shared", "type": "number", "initial": 0, "show": true } ],
        "components": [ { "id": "things", "zone": "box", "count": 3 RULES_ON_PIECES } ],
        "phases": [ { "id": "main", "actions": ["play"] } ],
        "actions": [ { "id": "play", "label": "Play", "effect": "plays += 1;" } ],
        "rules": [ RULES ]
        """;

    [Theory]
    [InlineData("""{ "id": "c", "on": "acted", "action": "play", "if": "me.armed", "do": "me.charge += 1;" }""", "")]
    [InlineData("""{ "id": "c", "on": "acted", "if": "me.armed", "do": "me.charge += 1;" }""", "")]                // no action named
    [InlineData("", """, "rules": [ { "on": "acted", "if": "me.armed", "do": "me.charge += 1;" } ]""")]            // on a piece
    public void A_rule_that_does_something_hidden_only_for_some_does_not_change_what_others_read(string rules, string onPieces)
    {
        var game = Game(Armed.Replace("RULES_ON_PIECES", onPieces).Replace("RULES", rules), 3);
        var plain = Start(game, 3);
        var armed = Edit(plain, s => s["vars"]!["p"]!["p1"]!["armed"] = true);
        LooksTheSame(game, ref plain, ref armed, "p1", ("play", null), ("play", null), "p2", "p3", Onlooker);
        Assert.Equal("Player 1: plays 0 \u2192 1", View(game, armed, "p2").GetProperty("log")[0].GetString());
        Assert.Equal("Player 1: Play", View(game, armed, "p1").GetProperty("log")[0].GetString());
    }

    [Fact]
    public void A_value_whose_piece_was_destroyed_is_never_written_as_an_id()
    {
        var game = Game("""
            "vars": [ { "id": "kept", "scope": "shared", "type": "piece", "initial": null, "show": true }, { "id": "also", "scope": "shared", "initial": null, "show": true },
                      { "id": "copy", "scope": "shared", "initial": null, "show": true } ],
            "phases": [ { "id": "main", "actions": ["keep", "crush", "pass"] } ],
            "actions": [
              { "id": "keep", "effect": "kept = first(box); also = first(box);" },
              { "id": "crush", "effect": "destroy(kept);" },
              { "id": "pass", "effect": "copy = also;" } ]
            """, 2);
        var state = Start(game);
        Move(game, ref state, "p1", "keep");
        var id = Zone(state, "box")[0];
        Move(game, ref state, "p1", "crush");
        Move(game, ref state, "p1", "pass"); // the piece was gone before this move, so neither view names it

        var lines = View(game, state, "p2").GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToList();
        Assert.DoesNotContain(lines, l => l.Contains(id));
        Assert.EndsWith("\u2192 a removed piece", lines[^1]);
    }

    private const string Hands = """
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "left", "scope": "shared", "visibility": "hidden", "counts": "hidden" }, { "id": "right", "scope": "shared", "visibility": "hidden", "counts": "hidden" } ],
        "vars": [ { "id": "note", "scope": "player", "type": "piece", "initial": null, "visibility": "owner" },
                  { "id": "seen", "scope": "shared", "type": "number", "initial": 0, "visibility": "hidden" } ],
        "phases": [ { "id": "main", "actions": ["buryLeft", "buryRight", "tuck", "keep", "show"] } ],
        "setup": "foreach (p in players) { move(take(box, 1), p.hand); }",
        "actions": [
          { "id": "buryLeft", "label": "Bury left", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "move(c, left);" },
          { "id": "buryRight", "label": "Bury right", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "move(c, right);" },
          { "id": "tuck", "label": "Tuck", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "move(c, me.hand, \"bottom\");" },
          { "id": "keep", "label": "Keep", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "me.note = c;" },
          { "id": "show", "label": "Show", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" }, { "name": "p", "kind": "pick", "from": "opponents(me)" } ], "effect": "reveal(c, p);" } ],
        "rules": [ { "id": "mv", "on": "moved", "do": "seen += 1;" } ]
        """;

    [Fact]
    public void Burying_left_or_right_reads_the_same_to_everyone_else()
    {
        var game = Game(Hands, 3);
        var state = Start(game, 3);
        var card = Zone(state, "hand|p1")[0];
        var other = state;
        LooksTheSame(game, ref state, ref other, "p1", ("buryLeft", new { c = card }), ("buryRight", new { c = card }), "p2", "p3", Onlooker);
    }

    [Fact]
    public void A_rule_for_a_piece_that_moved_does_not_tell_a_move_from_a_note()
    {
        var game = Game(Hands, 3);
        var state = Start(game, 3);
        var card = Zone(state, "hand|p1")[0];
        var other = state;
        LooksTheSame(game, ref state, ref other, "p1", ("tuck", new { c = card }), ("keep", new { c = card }), "p2", "p3", Onlooker);
    }

    [Fact]
    public void Showing_a_piece_to_one_player_tells_nobody_else_who_was_shown()
    {
        var game = Game(Hands, 3);
        var state = Start(game, 3);
        var card = Zone(state, "hand|p1")[0];
        var other = state;
        LooksTheSame(game, ref state, ref other, "p1", ("show", new { c = card, p = "p2" }), ("show", new { c = card, p = "p3" }), Onlooker);

        Assert.StartsWith("Player 1: Show ", View(game, state, "p1").GetProperty("log")[0].GetString());
        Assert.EndsWith("\u2192 hand", View(game, state, "p2").GetProperty("log")[0].GetString()); // Player 2 reads what Player 2 now sees: it is in the mover's hand
        Assert.Equal("Player 1 acted", View(game, state, "p3").GetProperty("log")[0].GetString());
    }

    private const string Asked = """
        "vars": [ { "id": "charge", "scope": "player", "type": "number", "initial": 0, "visibility": "owner" },
                  { "id": "plays", "scope": "shared", "type": "number", "initial": 0, "show": true } ],
        "phases": [ { "id": "main", "actions": ["play", "plain"] } ],
        "actions": [ { "id": "play", "label": "Play", "effect": "hold(\"how\"); plays += 1;" },
                     { "id": "plain", "label": "Plain", "effect": "plays += 1;" } ],
        "prompts": [ { "id": "how", "text": "\"How?\"", "choices": [
          { "id": "hard", "label": "Hard", "do": "me.charge += 1; resume();" }, { "id": "soft", "label": "Soft", "do": "resume();" }, { "id": "no", "label": "No", "do": "cancel();" } ] } ]
        """;

    [Fact]
    public void What_an_answer_to_a_held_action_does_in_secret_is_not_read_by_others()
    {
        var game = Game(Asked, 3);
        var state = Start(game, 3);
        Move(game, ref state, "p1", "play");
        var prompt = PromptTests.OpenPromptId(game, state, "p1");
        var other = state;
        LooksTheSame(game, ref state, ref other, "p1", ("$answer", new { prompt, choice = "hard" }), ("$answer", new { prompt, choice = "soft" }), "p2", "p3", Onlooker);
        Move(game, ref state, "p1", "play");
        Move(game, ref state, "p1", "$answer", new { prompt = PromptTests.OpenPromptId(game, state, "p1"), choice = "no" });
        Assert.DoesNotContain(View(game, state, "p2").GetProperty("log").EnumerateArray(), l => l.GetString()!.Contains(": Play") || l.GetString()!.Contains("How") || l.GetString()!.Contains("Hard"));
    }

    private const string TakeOrPass = """
        "vars": [ { "id": "stock", "initial": 1, "show": true }, { "id": "took", "scope": "player", "initial": 0, "visibility": "owner" } ],
        "phases": [ { "id": "grab", "mode": "simultaneous", "active": "all", "actions": ["take", "pass"] } ],
        "actions": [ { "id": "take", "label": "Take", "require": [ { "when": "stock > 0", "message": "Gone." } ], "effect": "stock -= 1; me.took += 1;" },
                     { "id": "pass", "label": "Pass", "effect": "me.took += 0;" } ]
        """;

    [Fact]
    public void A_choice_that_was_skipped_is_read_only_by_the_one_who_made_it()
    {
        var game = Game(TakeOrPass, 3);
        var took = Start(game, 3);
        var passed = Start(game, 3);
        Move(game, ref took, "p1", "take");
        Move(game, ref passed, "p1", "take");
        Move(game, ref took, "p2", "take");   // will find nothing left
        Move(game, ref passed, "p2", "pass");
        LooksTheSame(game, ref took, ref passed, "p3", ("pass", null), ("pass", null), "p1", Onlooker);
        Assert.Contains("Player 2's 'Take' was skipped: Gone.", View(game, took, "p2").GetProperty("log").EnumerateArray().Select(l => l.GetString()));
        foreach (var other in new[] { "p1", "p3", Onlooker })
            Assert.DoesNotContain(View(game, took, other).GetProperty("log").EnumerateArray(), l => l.GetString()!.Contains("skipped"));
    }

    // ---- what the line says ----

    [Fact]
    public void The_line_names_what_the_reader_saw_change_and_is_cut_short()
    {
        static JsonElement Table(int score, string at, int deck, string stage = "one", string turn = "a") => JsonSerializer.SerializeToElement(new
        {
            phase = stage, phaseLabel = stage == "one" ? "First" : "Second", currentPlayerId = turn,
            players = new[] { new { id = "a", name = "Ann", vars = new[] { new { id = "score", label = "Score", value = score } } }, new { id = "b", name = "Bob", vars = new[] { new { id = "score", label = "Score", value = 0 } } } },
            globals = Array.Empty<object>(),
            zones = new object[]
            {
                new { key = "deck", label = "Deck", owner = (string?)null, count = deck, cards = (object[]?)null },
                new { key = "hand|a", label = "Hand", owner = "a", count = at == "hand" ? 1 : 0, cards = at == "hand" ? new[] { new { id = "c1", label = "Fox" } } : [] },
                new { key = "table", label = "Table", owner = (string?)null, count = at == "table" ? 1 : 0, cards = at == "table" ? new[] { new { id = "c1", label = "Fox" } } : [] },
            },
            boards = Array.Empty<object>(),
        });
        Assert.Equal("Ann acted", GameEngine.SeenChange(Table(1, "hand", 9), Table(1, "hand", 9), "Ann"));
        // Someone else's thing is theirs by name; nobody's move (time ran out) names everyone's.
        Assert.Equal("Bob: Fox, Ann's Hand \u2192 Table; Ann's Score 1 \u2192 3", GameEngine.SeenChange(Table(1, "hand", 9), Table(3, "table", 9), "Bob"));
        Assert.Equal("Time ran out: Ann's Score 1 \u2192 3", GameEngine.SeenChange(Table(1, "hand", 9), Table(3, "hand", 9), null));
        Assert.Equal("Time ran out", GameEngine.SeenChange(Table(1, "hand", 9), Table(1, "hand", 9), null));
        Assert.Equal("Ann: Fox, Hand \u2192 Table", GameEngine.SeenChange(Table(1, "hand", 9), Table(1, "table", 9), "Ann"));
        Assert.Equal("Ann: Fox \u2192 Table", GameEngine.SeenChange(Table(1, "", 9), Table(1, "table", 9), "Ann"));
        Assert.Equal("Ann: Fox left Table", GameEngine.SeenChange(Table(1, "table", 9), Table(1, "", 9), "Ann"));
        Assert.Equal("Ann: Score 1 \u2192 3; Deck 9 \u2192 8; stage Second; Bob's turn", GameEngine.SeenChange(Table(1, "hand", 9), Table(3, "hand", 8, "two", "b"), "Ann"));
        Assert.Equal("Ann: Fox, Hand \u2192 Table; Score 1 \u2192 3; Deck 9 \u2192 8; stage Second; Bob's turn", GameEngine.SeenChange(Table(1, "hand", 9), Table(3, "table", 8, "two", "b"), "Ann"));
    }

    [Fact]
    public void A_value_is_told_by_the_name_the_reader_s_view_gives_it_never_by_an_id()
    {
        static JsonElement Table(string? who, string? piece, string? space, string? link) => JsonSerializer.SerializeToElement(new
        {
            phase = "one", currentPlayerId = "a",
            players = new[] { new { id = "a", name = "Ann", vars = Array.Empty<object>() }, new { id = "b", name = "Bob", vars = Array.Empty<object>() } },
            globals = new[] { new { id = "who", label = "Who", value = who }, new { id = "card", label = "Card", value = piece }, new { id = "at", label = "At", value = space }, new { id = "road", label = "Road", value = link } },
            zones = new object[] { new { key = "deck", label = "Deck", owner = (string?)null, count = 1, cards = new[] { new { id = "c-7", label = "Fox" } } } },
            boards = new object[] { new { id = "map", label = "Map",
                spaces = new[] { new { key = "map@s1", id = "s1", label = "Mill\n", count = 0, cards = Array.Empty<object>() }, new { key = "map@s2", id = "s2", label = "Cove", count = 0, cards = Array.Empty<object>() } },
                links = new[] { new { key = (string?)null, id = "l1", from = "s1", to = "s2", label = (string?)null, count = 0, cards = Array.Empty<object>() } } } },
        });
        Assert.Equal("Bob: Who nothing \u2192 Ann; Card nothing \u2192 Fox; At nothing \u2192 Mill; Road nothing \u2192 Mill \u2013 Cove",
            GameEngine.SeenChange(Table(null, null, null, null), Table("a", "c-7", "map@s1", "map@~l1"), "Bob"));
        Assert.Equal("Bob: Road nothing \u2192 Mill \u2013 Cove",
            GameEngine.SeenChange(Table(null, null, null, null), Table(null, null, null, "map@~l1"), "Bob"));
    }

    [Fact]
    public void A_long_line_drops_whole_clauses_and_counts_them()
    {
        static JsonElement Table(int n) => JsonSerializer.SerializeToElement(new
        {
            phase = "one", currentPlayerId = "a", players = Array.Empty<object>(),
            globals = Enumerable.Range(1, 20).Select(i => new { id = $"v{i}", label = new string((char)('a' + i), 24), value = n * 1000000000000L }),
            zones = Array.Empty<object>(), boards = Array.Empty<object>(),
        });
        var line = GameEngine.SeenChange(Table(1), Table(2), "Ann");
        Assert.True(line.Length <= 600, line);
        Assert.EndsWith("000000000000; +" + (20 - line.Split("; ").Length + 1) + " more", line);
    }

    [Fact]
    public void The_mover_s_own_line_names_a_piece_they_saw_even_when_the_move_hid_it()
    {
        var game = Game("""
            "components": [ { "id": "c", "zone": "deck", "product": { "n": [1, 2, 3, 4] } } ],
            "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
            "setup": "foreach (p in players) { move(take(deck, 2), p.hand); }",
            "view": { "card": { "label": "\"Card \" + str(card.n)" } },
            "phases": [ { "id": "main", "actions": ["bury", "draw"] } ],
            "actions": [ { "id": "bury", "label": "Bury", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "move(c, deck);" },
                         { "id": "draw", "label": "Steal", "params": [ { "name": "c", "kind": "pick", "from": "deck" } ], "effect": "move(c, deck);" } ]
            """, 2);
        var state = Start(game, 2);
        var bury = GameEngine.GetLegalActions(game, state.RootElement, "p1").First(a => a.Type == "bury");
        Assert.StartsWith("Player 1: Bury Card ", Assert.Single(Move(game, ref state, "p1", "bury", bury.Params)));
        // One they never saw, picked from the face-down pile, stays unnamed.
        var steal = View(game, state, "p1").GetProperty("legalActions").EnumerateArray().First(a => a.GetProperty("type").GetString() == "draw").GetProperty("params");
        Assert.Equal("Player 1: Steal (a hidden piece)", Assert.Single(Move(game, ref state, "p1", "draw", steal)));
    }

    [Fact]
    public void What_choices_made_together_bring_about_is_credited_to_nobody()
    {
        var game = Game(TakeOrPass, 3);
        var state = Start(game, 3);
        Move(game, ref state, "p1", "take");
        Move(game, ref state, "p2", "pass");
        var own = Move(game, ref state, "p3", "pass");
        Assert.Equal(["Player 3: Pass", "Everyone chose: stock 1 \u2192 0"], own);
        Assert.Equal(["Player 3 acted", "Everyone chose: stock 1 \u2192 0"], View(game, state, "p2").GetProperty("log").EnumerateArray().Select(l => l.GetString()!).TakeLast(2));
    }
}
