using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// One place container (format reference, 32.2): a zone and a board take the same two settings, whose it is (<c>scope</c>) and
/// who sees into it (<c>visibility</c>). The throwaway game below gives each player a private grid of their own, which before
/// the merge needed a hand-drawn board for every seat.
/// </summary>
public class PlaceContainerTests
{
    /// <summary>
    /// "Secret Squares": each player has three numbered tiles and a 2 by 2 mat only they can look into. In turn each puts a tile
    /// face down on an empty space of their own mat. When every tile is down, the highest tile in the top-left space wins.
    /// </summary>
    private const string SecretSquares = """
        {
          "schemaVersion": 5,
          "meta": { "name": "Secret Squares", "minPlayers": 2, "maxPlayers": 4 },
          "components": [ { "id": "tiles", "zone": "hand", "scope": "player", "product": { "n": [1, 2, 3] } } ],
          "zones": [ { "id": "hand", "scope": "player", "visibility": "owner" } ],
          "boards": [ { "id": "mat", "label": "Mat", "scope": "player", "visibility": "owner",
                        "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
          "vars": [ { "id": "lastOwner", "scope": "shared", "initial": null },
                    { "id": "lastPlace", "scope": "shared", "initial": "" } ],
          "phases": [ { "id": "play", "actions": ["place"] } ],
          "actions": [ { "id": "place",
            "params": [ { "name": "tile", "from": "me.hand" },
                        { "name": "space", "from": "filter(spaces(me.mat), s => count(s) == 0)" } ],
            "effect": "move(tile, space); lastOwner = owner(tile); lastPlace = zoneOf(tile); current = next(current);" } ],
          "rules": [ { "id": "done", "on": "always", "if": "all(players, p => count(p.hand) == 0)",
                       "do": "endGame([maxBy(players, p => count(space(p.mat, 0, 0)) == 0 ? 0 : last(space(p.mat, 0, 0)).n)]);" } ]
        }
        """;

    private static JsonObject Game() => JsonNode.Parse(SecretSquares)!.AsObject();

    private static JsonElement View(CompiledGame game, JsonDocument state, string player) =>
        GameEngine.Project(game, state.RootElement, player).RootElement;

    private static JsonElement Mat(JsonElement view, string owner) =>
        view.GetProperty("boards").EnumerateArray().Single(b => b.GetProperty("owner").GetString() == owner);

    private static JsonElement Space(JsonElement board, string id) =>
        board.GetProperty("spaces").EnumerateArray().Single(s => s.GetProperty("id").GetString() == id);

    [Fact]
    public void Each_player_has_their_own_board_under_their_own_keys()
    {
        var game = Compile(Game());
        using var state = Start(game, 3);
        var zones = state.RootElement.GetProperty("zones");
        foreach (var p in new[] { "p1", "p2", "p3" })
            foreach (var space in new[] { "0,0", "0,1", "1,0", "1,1" })
                Assert.True(zones.TryGetProperty($"mat|{p}@{space}", out _), $"no place mat|{p}@{space}");
        Assert.False(zones.TryGetProperty("mat@0,0", out _));

        var boards = View(game, state, "p1").GetProperty("boards").EnumerateArray().ToList();
        Assert.Equal(["mat|p1", "mat|p2", "mat|p3"], boards.Select(b => b.GetProperty("key").GetString()));
        Assert.All(boards, b => Assert.Equal("mat", b.GetProperty("id").GetString()));
        Assert.All(boards, b => Assert.Equal("owner", b.GetProperty("visibility").GetString()));
        Assert.Equal("mat|p2@1,0", Space(boards[1], "1,0").GetProperty("key").GetString());
    }

    [Fact]
    public void A_player_places_on_their_own_board_and_nobody_else_sees_what()
    {
        var game = Compile(Game());
        var state = Start(game, 2);
        var mine = View(game, state, "p1").GetProperty("legalActions").EnumerateArray().ToList();
        Assert.Equal(12, mine.Count); // three tiles, four spaces of my own mat
        Assert.All(mine, a => Assert.StartsWith("mat|p1@", a.GetProperty("params").GetProperty("space").GetString()));
        var tile = mine[0].GetProperty("params").GetProperty("tile").GetString()!;

        Assert.Null(Do(game, ref state, "p1", "place", new { tile, space = "mat|p1@0,1" }).Rejection);
        Assert.Equal([tile], Zone(state, "mat|p1@0,1"));
        Assert.Equal("p1", GlobalVar(state, "lastOwner").GetString());   // owner() looks through a board as it does a zone
        Assert.Equal("mat@0,1", GlobalVar(state, "lastPlace").GetString());

        // The owner sees the tile on their mat.
        var own = Space(Mat(View(game, state, "p1"), "p1"), "0,1");
        Assert.Equal(1, own.GetProperty("count").GetInt32());
        Assert.Equal(tile, own.GetProperty("cards")[0].GetProperty("id").GetString());

        // Another seat sees that something is there, and nothing about what: no piece, no id, no label.
        var theirs = View(game, state, "p2");
        var seen = Space(Mat(theirs, "p1"), "0,1");
        Assert.Equal(1, seen.GetProperty("count").GetInt32());
        Assert.Equal(JsonValueKind.Null, seen.GetProperty("cards").ValueKind);
        Assert.Equal(JsonValueKind.Null, Space(Mat(theirs, "p1"), "0,0").GetProperty("cards").ValueKind);
        Assert.DoesNotContain("\"" + tile + "\"", theirs.GetRawText());
        Assert.All(View(game, state, "p1").GetProperty("zones").EnumerateArray().Where(z => z.GetProperty("owner").GetString() == "p1"),
            z => Assert.All(z.GetProperty("cards").EnumerateArray(), c => Assert.DoesNotContain("\"" + c.GetProperty("id").GetString() + "\"", theirs.GetRawText())));

        // And they can only place on their own mat.
        var other = theirs.GetProperty("legalActions").EnumerateArray().ToList();
        Assert.All(other, a => Assert.StartsWith("mat|p2@", a.GetProperty("params").GetProperty("space").GetString()));
        var theirTile = other[0].GetProperty("params").GetProperty("tile").GetString()!;
        Assert.NotNull(Do(game, ref state, "p2", "place", new { tile = theirTile, space = "mat|p1@0,0" }).Rejection);
        Assert.NotNull(Do(game, ref state, "p2", "place", new { tile, space = "mat|p2@0,0" }).Rejection); // nor move a tile they cannot see
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void The_per_seat_board_game_plays_to_the_end_with_random_bots(int players)
    {
        var report = GameEngine.Simulate(Compile(Game()), players, 40, 11, CancellationToken.None);
        Assert.Equal(report.Games, report.Completed);
        Assert.Equal(0, report.DeadEnds);
        Assert.Equal(0, report.LimitHits);
        Assert.Empty(report.RuleErrors);
        Assert.Equal(players * 3, (int)report.AverageActions);
    }

    [Fact]
    public void The_normalized_form_keeps_the_two_settings_and_reads_back_the_same()
    {
        var first = Validate(Game());
        Assert.True(first.IsValid);
        var board = first.Normalized!.RootElement.GetProperty("boards")[0];
        Assert.Equal("player", board.GetProperty("scope").GetString());
        Assert.Equal("owner", board.GetProperty("visibility").GetString());
        var again = GameEngine.Validate(first.Normalized.RootElement);
        Assert.Equal(first.Normalized.RootElement.GetRawText(), again.Normalized!.RootElement.GetRawText());

        // A shared, public board writes neither, so a board that says nothing normalizes as it always did.
        var plain = Validate(WithSections("""  "boards": [ { "id": "grid", "generate": { "kind": "grid", "rows": 1, "cols": 2 } } ]  """));
        Assert.False(plain.Normalized!.RootElement.GetProperty("boards")[0].TryGetProperty("scope", out _));
        Assert.False(plain.Normalized.RootElement.GetProperty("boards")[0].TryGetProperty("visibility", out _));
    }

    [Fact]
    public void A_board_takes_the_same_visibility_words_as_a_zone()
    {
        // A shared board whose places show only their top piece, and one nobody can look into.
        var d = WithSections("""
            "boards": [ { "id": "stacks", "visibility": "top", "generate": { "kind": "track", "count": 2 } },
                        { "id": "vault", "visibility": "hidden", "generate": { "kind": "track", "count": 2 } } ]
            """);
        d["setup"] = "move(take(reverse(box), 2), space(stacks, \"0\")); move(take(reverse(box), 1), space(vault, \"1\"));";
        var game = Compile(d);
        using var state = Start(game);
        var boards = View(game, state, "p1").GetProperty("boards");
        var stack = Space(boards[0], "0");
        Assert.Equal(2, stack.GetProperty("count").GetInt32());
        Assert.Equal(1, stack.GetProperty("cards").GetArrayLength());
        Assert.Equal(Zone(state, "stacks@0")[1], stack.GetProperty("cards")[0].GetProperty("id").GetString());
        var vault = Space(boards[1], "1");
        Assert.Equal(1, vault.GetProperty("count").GetInt32());
        Assert.Equal(JsonValueKind.Null, vault.GetProperty("cards").ValueKind);
        Assert.False(boards[0].TryGetProperty("key", out _));   // a shared board has no key and no owner in the view, as before
        Assert.False(boards[0].TryGetProperty("owner", out _));
    }

    [Fact]
    public void A_per_player_board_can_grow_and_the_change_is_kept_for_that_player_only()
    {
        var d = Game();
        d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "grow", "effect": "addSpace(me.mat, \"extra\"); addLink(me.mat, \"0,0\", \"extra\");" }"""));
        d["phases"]![0]!["actions"]!.AsArray().Add("grow");
        var game = Compile(d);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "grow").Rejection);
        Assert.True(state.RootElement.GetProperty("boardEdits").TryGetProperty("mat|p1", out _));
        Assert.True(state.RootElement.GetProperty("zones").TryGetProperty("mat|p1@extra", out _));
        Assert.False(state.RootElement.GetProperty("zones").TryGetProperty("mat|p2@extra", out _));

        // The saved state reads back: p1 may now place on the new space, p2 has no such space.
        var tile = Zone(state, "hand|p1")[0];
        Assert.Null(Do(game, ref state, "p1", "place", new { tile, space = "mat|p1@extra" }).Rejection);
        Assert.Equal(5, Mat(View(game, state, "p1"), "p1").GetProperty("spaces").GetArrayLength());
        Assert.Equal(4, Mat(View(game, state, "p1"), "p2").GetProperty("spaces").GetArrayLength());
    }

    [Fact]
    public void The_same_mistakes_get_the_same_answers_on_a_board_as_on_a_zone()
    {
        var shared = Game();
        shared["boards"]![0]!["scope"] = "shared";
        Assert.Contains(Validate(shared).Diagnostics, x => x.Path == "boards[0].visibility" && x.Message.Contains("Only player boards"));

        var bare = Game();
        bare["actions"]![0]!["params"]![1]!["from"] = "spaces(mat)";
        Assert.Contains(Validate(bare).Diagnostics, x => x.Message.Contains("'mat' is a player board; say whose"));

        var word = Game();
        word["boards"]![0]!["scope"] = "global";
        Assert.Contains(Validate(word).Diagnostics, x => x.Path == "boards[0].scope" && x.Message.Contains("shared, player"));

        var named = Game();
        named["boards"]![0]!["id"] = "seat";
        Assert.Contains(Validate(named).Diagnostics, x => x.Path == "boards[0].id" && x.Message.Contains("built-in player property"));
    }

    [Fact]
    public void A_player_id_with_an_at_sign_does_not_confuse_the_key_reader()
    {
        var game = Compile(Game());
        var players = new List<EnginePlayer> { new("a@b.c", "Ann", 0), new("d|e", "Dee", 1) };
        var state = GameEngine.CreateInitialState(game, players, 3);
        var tile = Zone(state, "hand|a@b.c")[0];
        Assert.Null(Do(game, ref state, "a@b.c", "place", new { tile, space = "mat|a@b.c@1,1" }).Rejection);
        Assert.Equal("a@b.c", GlobalVar(state, "lastOwner").GetString());
        var other = Zone(state, "hand|d|e")[0];
        Assert.Null(Do(game, ref state, "d|e", "place", new { tile = other, space = "mat|d|e@0,0" }).Rejection);
        Assert.Equal("d|e", GlobalVar(state, "lastOwner").GetString());
    }
}
