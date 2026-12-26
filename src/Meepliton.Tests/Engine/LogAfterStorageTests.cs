using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Nothing the engine decides may depend on how stored JSON happens to be spelled. A table's state goes through the database,
/// which writes <c>"fn": "reveal"</c> where the engine wrote <c>"fn":"reveal"</c> and puts keys in an order of its own; the game
/// read back from it must behave, and above all hide, exactly as before (format reference, 41.4).
/// </summary>
public class LogAfterStorageTests
{
    /// <summary>JSON as PostgreSQL's jsonb gives it back: a space after every colon and comma, keys by length and then by bytes.</summary>
    private static string AsStored(JsonNode? node) => node switch
    {
        JsonObject o => "{" + string.Join(", ", o.OrderBy(k => Encoding.UTF8.GetByteCount(k.Key)).ThenBy(k => k.Key, StringComparer.Ordinal)
            .Select(k => JsonSerializer.Serialize(k.Key) + ": " + AsStored(k.Value))) + "}",
        JsonArray a => "[" + string.Join(", ", a.Select(AsStored)) + "]",
        null => "null",
        _ => node.ToJsonString(),
    };

    internal static JsonDocument Stored(JsonDocument state) => JsonDocument.Parse(AsStored(JsonNode.Parse(state.RootElement.GetRawText())));

    private static string[] Log(CompiledGame game, JsonDocument state, string viewer) =>
        AutoLogTests.View(game, state, viewer).GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToArray();

    private static string Normal(JsonElement view) => AsStored(JsonNode.Parse(view.GetRawText()));

    // ---- every pinned game ----

    [Theory]
    [MemberData(nameof(AutoLogTests.Pinned), MemberType = typeof(AutoLogTests))]
    public void Every_pinned_game_plays_and_reads_the_same_after_its_state_has_been_through_the_database(string file)
    {
        var fresh = Compile(File.ReadAllText(Path.Combine(StudioGamesTests.Dir(), file)));
        var made = 0;
        foreach (var seats in new[] { fresh.MinPlayers, fresh.MaxPlayers }.Distinct())
            for (ulong seed = 1; seed <= 2; seed++)
            {
                var state = Start(fresh, seats, seed);
                var kept = Stored(state);
                var dice = new Random((int)seed);
                for (var tries = 0; tries < 150 && !(state.RootElement.TryGetProperty("result", out var result) && result.ValueKind == JsonValueKind.Object); tries++)
                {
                    var moves = Players(seats).SelectMany(p => GameEngine.GetLegalActions(fresh, state.RootElement, p.Id)
                        .Where(a => a.Type != "$undo").Select(a => (p.Id, Action: a))).ToList();
                    if (moves.Count == 0) break;
                    var (mover, action) = moves[dice.Next(moves.Count)];
                    if (AutoLogTests.Filled(action, dice) is not { } args) continue;
                    var request = Action(action.Type, args);
                    var plain = GameEngine.Apply(fresh, state.RootElement, mover, request);
                    // The other table: read back from the database before every move, the game loaded from what was stored.
                    var loaded = GameEngine.LoadFromState(kept.RootElement);
                    var other = GameEngine.Apply(loaded, kept.RootElement, mover, request);
                    Assert.Equal(plain.Rejection, other.Rejection);
                    if (plain.NewState is null) continue;
                    state = plain.NewState;
                    kept = Stored(other.NewState!);
                    loaded = GameEngine.LoadFromState(kept.RootElement);
                    foreach (var viewer in Players(seats).Select(p => p.Id).Append(AutoLogTests.Onlooker))
                        Assert.Equal(Normal(AutoLogTests.View(fresh, state, viewer)), Normal(AutoLogTests.View(loaded, kept, viewer)));
                    made++;
                }
            }
        Assert.True(made > 10, $"{file}: only {made} moves were made");
    }

    // ---- the attacks ----

    private const string Trap = """
        "components": [ { "id": "trap", "zone": "row", "count": 3, "label": "Trap" } ],
        "zones": [ { "id": "row", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "n", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["bury"] } ],
        "actions": [ { "id": "bury", "label": "Bury", "params": [ { "name": "c", "from": "row" } ], "effect": "reveal(c, \"nobody\");" } ]
        """;

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_piece_hidden_by_a_move_is_not_named_to_others_whichever_way_the_state_is_spelled(bool stored)
    {
        var state = Start(Compile(WithSections(Trap)), 2);
        if (stored) state = Stored(state);
        var game = GameEngine.LoadFromState(state.RootElement);
        var before = AutoLogTests.View(game, state, "p2");
        var pick = GameEngine.GetLegalActions(game, state.RootElement, "p1").Where(a => a.Type == "bury").ElementAt(1);
        Assert.Null(Do(game, ref state, "p1", "bury", pick.Params).Rejection);
        var line = Assert.Single(Log(game, state, "p2"));
        Assert.Equal(GameEngine.SeenChange(before, AutoLogTests.View(game, state, "p2"), "Player 1"), line);
        Assert.DoesNotContain("Bury", line);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_peek_is_not_named_to_others_whichever_way_the_state_is_spelled(bool stored)
    {
        var state = Start(Compile(WithSections("""
            "components": [ { "id": "f", "zone": "row", "product": { "suit": ["ace", "king", "queen"] } } ],
            "zones": [ { "id": "row", "scope": "shared", "visibility": "public" } ],
            "setup": "shuffle(row); reveal(row, \"nobody\");", "view": { "card": { "label": "card.suit" } },
            "phases": [ { "id": "main", "actions": ["peek"] } ],
            "actions": [ { "id": "peek", "label": "Peek", "params": [ { "name": "c", "from": "row" } ], "effect": "reveal(c, me);" } ]
            """)), 2);
        if (stored) state = Stored(state);
        var game = GameEngine.LoadFromState(state.RootElement);
        var pick = AutoLogTests.View(game, state, "p1").GetProperty("legalActions")[0].GetProperty("params");
        Assert.Null(Do(game, ref state, "p1", "peek", pick).Rejection);
        Assert.Equal(["Player 1 acted"], Log(game, state, "p2"));
        Assert.Equal(["Player 1 acted"], Log(game, state, AutoLogTests.Onlooker));
    }

    [Fact]
    public void A_look_that_differs_by_who_is_looking_does_not_put_the_mover_s_words_in_another_s_log()
    {
        var game = Compile(WithSections("""
            "components": [ { "id": "c", "zone": "deck", "product": { "n": [1, 2, 3, 4] } } ],
            "zones": [ { "id": "deck", "scope": "shared" }, { "id": "hand", "scope": "player", "visibility": "public" } ],
            "setup": "foreach (p in players) { move(take(deck, 2), p.hand); }",
            "vars": [ { "id": "secret", "scope": "player", "initial": null } ],
            "view": { "card": { "label": "contains(me.hand, card) ? \"Card \" + str(card.n) : \"?\"" } },
            "phases": [ { "id": "main", "actions": ["choose"] } ],
            "actions": [ { "id": "choose", "label": "Choose", "params": [ { "name": "c", "from": "me.hand" } ], "effect": "me.secret = c;" } ]
            """));
        var state = Start(game, 2);
        var pick = GameEngine.GetLegalActions(game, state.RootElement, "p1").First(a => a.Type == "choose");
        var own = AutoLogTests.Move(game, ref state, "p1", "choose", pick.Params);
        Assert.StartsWith("Player 1: Choose Card ", Assert.Single(own));
        foreach (var reader in new[] { "p2", AutoLogTests.Onlooker })
            Assert.DoesNotContain(Log(game, state, reader), l => l.Contains("Card ") || l.Contains("Choose"));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_game_that_writes_its_own_log_is_left_to_it_whichever_way_the_state_is_spelled(bool stored)
    {
        var state = Start(Compile(MinimalDefinition()), 2);
        if (stored) state = Stored(state);
        var game = GameEngine.LoadFromState(state.RootElement);
        Assert.Null(Do(game, ref state, "p1", "noop").Rejection);
        foreach (var reader in new[] { "p1", "p2", AutoLogTests.Onlooker }) Assert.Equal(["x"], Log(game, state, reader));
    }

    [Fact]
    public void A_when_is_a_when_however_its_key_is_spelled()
    {
        var plain = MinimalDefinition();
        plain["vars"]!.AsArray().Add(new JsonObject { ["id"] = "big", ["initial"] = 0, ["when"] = "playerCount > 9" });
        var escaped = plain.ToJsonString().Replace("\"when\"", "\"wh\\u0065n\"");
        Assert.Contains("\\u0065", escaped);
        var (one, two) = (Compile(plain), Compile(escaped));
        Assert.Equal(one.ContentHash, two.ContentHash);
        Assert.False(Start(two, 2).RootElement.GetProperty("vars").GetProperty("g").TryGetProperty("big", out _));
    }

    // ---- time running out is nobody's move ----

    private const string Bomb = """
        "vars": [ { "id": "n", "initial": 0, "show": true } ],
        "timers": [ { "id": "bomb", "label": "Bomb" } ],
        "setup": "startTimer(\"bomb\", 5);",
        "rules": [ { "id": "boom", "on": "timer", "timer": "bomb", "do": "n += 1;" } ],
        "phases": [ { "id": "main", "actions": ["go"] } ], "actions": [ { "id": "go", "label": "Go", "effect": "n += 10;" } ]
        """;

    [Fact]
    public void Time_running_out_is_credited_to_nobody_not_to_whoever_s_clock_check_arrived()
    {
        var game = Compile(WithSections(Bomb));
        var t = DateTimeOffset.UnixEpoch;
        var state = GameEngine.CreateInitialState(game, Players(2), 1, t);
        var result = GameEngine.Apply(game, state.RootElement, "p2", Action("$tick"), t.AddSeconds(9));
        Assert.Null(result.Rejection);
        foreach (var reader in new[] { "p1", "p2", AutoLogTests.Onlooker })
            Assert.Equal(["Time ran out: n 0 \u2192 1"], Log(game, result.NewState!, reader));
    }

    [Fact]
    public void What_ran_out_before_a_move_is_told_apart_from_the_move()
    {
        var game = Compile(WithSections(Bomb));
        var t = DateTimeOffset.UnixEpoch;
        var state = GameEngine.CreateInitialState(game, Players(2), 1, t);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("go"), t.AddSeconds(9));
        Assert.Null(result.Rejection);
        Assert.Equal(["Time ran out: n 0 \u2192 1", "Player 1: Go"], Log(game, result.NewState!, "p1"));
        foreach (var reader in new[] { "p2", AutoLogTests.Onlooker })
            Assert.Equal(["Time ran out: n 0 \u2192 1", "Player 1: n 1 \u2192 11"], Log(game, result.NewState!, reader));
    }
}
