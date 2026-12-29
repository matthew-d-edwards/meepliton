using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Format reference, section 41.6: what a move showed and hid again. A face is kept for exactly the readers it was shown to,
/// until the next move.
/// </summary>
public class GlimpseTests
{
    private const string Cards = """
        "zones": [ { "id": "grid", "scope": "shared", "visibility": "hidden" } ],
        "components": [ { "id": "star", "zone": "grid", "count": 2, "props": { "face": "Sun" } } ],
        "view": { "card": { "label": "card.face" } },
        "phases": [ { "id": "main", "actions": ["flip", "peek", "wait"] } ],
        "actions": [
          { "id": "flip", "label": "Flip", "effect": "reveal(grid, players); reveal(grid, \"nobody\");" },
          { "id": "peek", "label": "Peek", "effect": "reveal(grid, me); reveal(grid, \"nobody\");" },
          { "id": "wait", "label": "Wait", "effect": "" } ]
        """;

    private static readonly string[] Readers = ["p1", "p2"];

    private static (CompiledGame Game, JsonDocument State) Table(ulong seed = 1)
    {
        var game = Compile(WithSections(Cards));
        return (game, Start(game, 2, seed));
    }

    private static JsonElement View(CompiledGame game, JsonDocument state, string viewer) => AutoLogTests.View(game, state, viewer);

    private static string[] Shown(JsonElement view) => view.TryGetProperty("glimpsed", out var glimpsed)
        ? glimpsed.GetProperty("pieces").EnumerateArray().Select(p => p.GetProperty("card").GetProperty("label").GetString()!).ToArray() : [];

    private static string LastLine(JsonElement view) => view.GetProperty("log").EnumerateArray().Last().GetString()!;

    [Fact]
    public void A_face_shown_to_all_and_turned_down_again_is_shown_and_said_to_everyone()
    {
        var (game, state) = Table();
        AutoLogTests.Move(game, ref state, "p1", "flip");
        // Someone watching from outside is shown nothing by reveal.
        Assert.False(View(game, state, "onlooker").TryGetProperty("glimpsed", out _));
        foreach (var reader in Readers)
        {
            var view = View(game, state, reader);
            Assert.Equal(["Sun", "Sun"], Shown(view));
            Assert.All(view.GetProperty("glimpsed").GetProperty("pieces").EnumerateArray(), p =>
            {
                Assert.Equal("grid", p.GetProperty("at").GetString());
                Assert.DoesNotContain(p.GetProperty("card").GetProperty("id").GetString(), new[] { "c1", "c2" });
            });
            Assert.Contains("turned Sun, Sun face up, then face down", LastLine(view));
        }
    }

    [Fact]
    public void A_face_shown_to_one_player_is_not_given_to_anyone_else()
    {
        var (game, state) = Table();
        var before = new[] { "p2", "onlooker" }.ToDictionary(r => r, r => View(game, state, r).GetRawText());
        AutoLogTests.Move(game, ref state, "p1", "peek");

        Assert.Equal(["Sun", "Sun"], Shown(View(game, state, "p1")));
        Assert.Contains("Sun", LastLine(View(game, state, "p1")));
        foreach (var reader in before.Keys)
        {
            var view = View(game, state, reader);
            Assert.False(view.TryGetProperty("glimpsed", out _));
            Assert.DoesNotContain("Sun", view.GetRawText());
            Assert.Equal("Player 1 acted", LastLine(view));
        }
    }

    [Fact]
    public void A_face_already_in_sight_is_not_shown_again_and_the_next_move_forgets_the_last()
    {
        var (game, state) = Table();
        Do(game, ref state, "p1", "flip");
        Assert.NotEmpty(Shown(View(game, state, "p2")));
        Do(game, ref state, "p1", "wait");
        foreach (var reader in Readers.Append("onlooker")) Assert.False(View(game, state, reader).TryGetProperty("glimpsed", out _));
        Assert.DoesNotContain("Sun", state.RootElement.GetProperty("log").EnumerateArray().Last().GetString());
    }

    [Fact]
    public void Each_move_that_shows_something_counts_one_on()
    {
        var (game, state) = Table();
        Do(game, ref state, "p1", "flip");
        var first = View(game, state, "p2").GetProperty("glimpsed").GetProperty("seq").GetInt64();
        Do(game, ref state, "p1", "flip");
        Assert.Equal(first + 1, View(game, state, "p2").GetProperty("glimpsed").GetProperty("seq").GetInt64());
    }

    // ---- what a glimpse must not tell (41.6) ----

    private static readonly DateTimeOffset T0 = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>Two Suns in a hidden grid, fourteen Moons in a hidden side place, and moves that show them to some and hide them again.</summary>
    private static CompiledGame Den(string setup = "", string rules = "") => Compile(WithSections($$"""
        "meta": { "name": "Den", "minPlayers": 2, "maxPlayers": 2, "undo": "turn" },
        "zones": [ { "id": "grid", "scope": "shared", "visibility": "hidden" }, { "id": "side", "scope": "shared", "visibility": "hidden" },
                   { "id": "vault", "scope": "shared", "visibility": "hidden" } ],
        "components": [ { "id": "star", "zone": "grid", "count": 2, "props": { "face": "Sun" }, "vars": [ { "id": "mate", "type": "piece", "kind": "star" } ] },
                        { "id": "moon", "zone": "side", "count": 14, "props": { "face": "Moon" } } ],
        "view": { "card": { "label": "card.face" } },
        "setup": "{{setup}}",
        "rules": [ {{rules}} ],
        "phases": [ { "id": "main", "actions": ["flip", "peek", "whisper", "both", "away", "wide", "look", "lift", "wait"] } ],
        "actions": [
          { "id": "flip", "label": "Flip", "effect": "reveal(grid, players); reveal(grid, \"nobody\");" },
          { "id": "peek", "label": "Peek", "effect": "reveal(grid, me); reveal(grid, \"nobody\");" },
          { "id": "whisper", "label": "Whisper", "effect": "reveal(side, next(me)); reveal(side, \"nobody\");" },
          { "id": "both", "label": "Both", "effect": "reveal(side, next(me)); reveal(side, \"nobody\"); reveal(grid, players); reveal(grid, \"nobody\");" },
          { "id": "away", "label": "Away", "effect": "reveal(grid, players); reveal(grid, \"nobody\"); move(grid, vault);" },
          { "id": "wide", "label": "Wide", "effect": "reveal(side, players); reveal(side, \"nobody\");" },
          { "id": "look", "label": "Look", "effect": "reveal(grid, me);" },
          { "id": "lift", "label": "Lift", "effect": "reveal(allOn(first(grid)), players); reveal(allOn(first(grid)), \"nobody\");" },
          { "id": "wait", "label": "Wait", "effect": "" } ]
        """));

    private static JsonElement[] Pieces(JsonElement view) => view.TryGetProperty("glimpsed", out var glimpsed) ? glimpsed.GetProperty("pieces").EnumerateArray().ToArray() : [];

    private static string Raw(JsonElement view) => view.TryGetProperty("glimpsed", out var glimpsed) ? glimpsed.GetRawText() : "";

    private static bool CanUndo(CompiledGame game, JsonDocument state) => PromptTests.LegalTypes(game, state, "p1").Contains("$undo");

    [Fact]
    public void A_move_that_showed_the_mover_a_face_and_hid_it_cannot_be_taken_back_nor_the_moves_before_it()
    {
        var game = Den();
        var state = Start(game);
        Do(game, ref state, "p1", "wait");
        Assert.True(CanUndo(game, state));
        Do(game, ref state, "p1", "peek");
        Assert.Equal(["Sun", "Sun"], Shown(View(game, state, "p1")));
        Assert.False(CanUndo(game, state));
        Assert.False(Do(game, ref state, "p1", "$undo").Accepted);
    }

    [Fact]
    public void Where_a_face_went_after_it_was_hidden_is_not_told()
    {
        var (stay, go) = (Den(), Den());
        var (one, two) = (Start(stay), Start(go));
        AutoLogTests.Move(stay, ref one, "p1", "flip");
        AutoLogTests.Move(go, ref two, "p1", "away");
        foreach (var reader in Readers)
        {
            var (here, gone) = (View(stay, one, reader), View(go, two, reader));
            Assert.Equal(Raw(here), Raw(gone));
            Assert.All(Pieces(gone), p => Assert.Equal(["at", "card"], p.EnumerateObject().Select(k => k.Name)));
            Assert.Contains("turned Sun, Sun face up, then face down", LastLine(gone));
        }
    }

    [Fact]
    public void What_one_reader_is_given_tells_nothing_of_what_another_was_shown()
    {
        // Player 2 alone is shown the side place, then everyone the grid: player 1 is given exactly what the grid alone gives.
        var game = Den();
        var (mixed, plain) = (Start(game), Start(game));
        Do(game, ref mixed, "p1", "both");
        Do(game, ref plain, "p1", "flip");
        Assert.Equal(Raw(View(game, plain, "p1")), Raw(View(game, mixed, "p1")));
        Assert.Equal(["glimpsed-0", "glimpsed-1"], Pieces(View(game, mixed, "p1")).Select(p => p.GetProperty("card").GetProperty("id").GetString()));
        Assert.Equal(1, View(game, mixed, "p1").GetProperty("glimpsed").GetProperty("seq").GetInt64());

        // A move that showed only the other player something does not count on for this one.
        var (after, fresh) = (Start(game), Start(game));
        Do(game, ref after, "p1", "peek");
        Do(game, ref after, "p1", "flip");
        Do(game, ref fresh, "p1", "wait");
        Do(game, ref fresh, "p1", "flip");
        Assert.Equal(Raw(View(game, fresh, "p2")), Raw(View(game, after, "p2")));
        Assert.Equal(2, View(game, after, "p1").GetProperty("glimpsed").GetProperty("seq").GetInt64());
    }

    [Fact]
    public void Each_reader_is_kept_at_most_twelve_faces_of_their_own()
    {
        var game = Den();
        var state = Start(game);
        Do(game, ref state, "p1", "wide");
        foreach (var reader in Readers)
            Assert.Equal(Enumerable.Range(0, 12).Select(n => $"glimpsed-{n}"), Pieces(View(game, state, reader)).Select(p => p.GetProperty("card").GetProperty("id").GetString()));
        // Twelve shown to player 2 alone leave player 1's own faces whole.
        Do(game, ref state, "p1", "both");
        Assert.Equal(Enumerable.Repeat("Moon", 12), Shown(View(game, state, "p2")));
        Assert.Equal(["Sun", "Sun"], Shown(View(game, state, "p1")));
    }

    [Fact]
    public void A_face_shown_on_another_piece_is_put_at_the_place_and_names_no_piece()
    {
        // The carrier is in everyone's sight; what lies on it is shown and hidden again.
        var game = Den("reveal(first(grid), players); move(last(side), on(first(grid)));");
        var state = Start(game);
        Assert.Equal("on@c1", state.RootElement.GetProperty("zones").EnumerateObject().Single(z => z.Value.EnumerateArray().Any(c => c.GetString() == "c16")).Name);
        Do(game, ref state, "p1", "lift");
        foreach (var reader in Readers)
        {
            var piece = Assert.Single(Pieces(View(game, state, reader)));
            Assert.Equal("grid", piece.GetProperty("at").GetString());
            Assert.Equal("Moon", piece.GetProperty("card").GetProperty("label").GetString());
        }
    }

    [Fact]
    public void A_carrier_shown_and_hidden_shows_what_it_carries_and_its_face_names_no_other_piece()
    {
        // What lies on the first Sun was shown to all, but is out of sight while the Sun is; the Sun also has a mate.
        var game = Den("move(last(side), on(first(grid))); reveal(allOn(first(grid)), players); first(grid).mate = last(grid);");
        var state = Start(game);
        Assert.Contains("\"mate\":\"c2\"", state.RootElement.GetRawText());
        Do(game, ref state, "p1", "flip");
        foreach (var reader in Readers)
        {
            var view = View(game, state, reader);
            Assert.Equal(["Sun", "Moon", "Sun"], Shown(view));
            Assert.DoesNotMatch(@"""c\d+""|on@", Raw(view));
            Assert.All(Pieces(view), p =>
            {
                Assert.Equal("grid", p.GetProperty("at").GetString());
                Assert.False(p.GetProperty("card").TryGetProperty("on", out _));
                Assert.False(p.GetProperty("card").GetProperty("props").TryGetProperty("mate", out _));
                Assert.Contains(p.GetProperty("card").GetProperty("props").GetProperty("face").GetString(), new[] { "Sun", "Moon" });
            });
        }
    }

    [Fact]
    public void A_take_back_never_counts_the_shown_moves_back()
    {
        var game = Den();
        var state = Start(game);
        Do(game, ref state, "p1", "look");
        Do(game, ref state, "p1", "flip"); // shows player 2 what player 1 already saw
        Assert.Empty(Pieces(View(game, state, "p1")));
        Assert.Equal(1, View(game, state, "p2").GetProperty("glimpsed").GetProperty("seq").GetInt64());
        Assert.True(Do(game, ref state, "p1", "$undo").Accepted);
        Assert.Empty(Pieces(View(game, state, "p2")));
        Do(game, ref state, "p1", "flip");
        Assert.Equal(2, View(game, state, "p2").GetProperty("glimpsed").GetProperty("seq").GetInt64());
    }

    [Fact]
    public void What_a_timer_showed_is_said_once_in_the_line_of_the_time_that_ran_out()
    {
        var game = Den("startTimer(\\\"bell\\\", 30, \\\"Bell\\\");",
            """{ "id": "ring", "on": "timer", "timer": "bell", "do": "reveal(grid, players); reveal(grid, \"nobody\");" }""");
        foreach (var move in new[] { "wait", "wide" })
        {
            var state = GameEngine.CreateInitialState(game, Players(2), 1, T0);
            var result = GameEngine.Apply(game, state.RootElement, "p1", Action(move), T0.AddSeconds(31));
            Assert.True(result.Accepted);
            foreach (var reader in Readers)
            {
                var view = GameEngine.Project(game, result.NewState!.RootElement, reader).RootElement;
                var lines = view.GetProperty("log").EnumerateArray().Select(l => l.GetString()!).TakeLast(2).ToArray();
                Assert.Equal("Time ran out: turned Sun, Sun face up, then face down", lines[0]);
                Assert.DoesNotContain("Sun", lines[1]);
                Assert.Equal(move == "wide", lines[1].Contains("turned Moon, ", StringComparison.Ordinal));
                // The table still shows all of it.
                Assert.Equal(move == "wide" ? 12 : 2, Pieces(view).Length);
            }
        }
    }

    [Fact]
    public void What_setting_up_showed_is_there_at_the_start_and_gone_after_the_first_move()
    {
        var game = Den("reveal(grid, players); reveal(grid, \\\"nobody\\\");");
        var state = Start(game);
        foreach (var reader in Readers)
        {
            Assert.Equal(["Sun", "Sun"], Shown(View(game, state, reader)));
            Assert.Equal(1, View(game, state, reader).GetProperty("glimpsed").GetProperty("seq").GetInt64());
        }
        Assert.Empty(Pieces(View(game, state, "onlooker")));
        Do(game, ref state, "p1", "wait");
        foreach (var reader in Readers) Assert.Empty(Pieces(View(game, state, reader)));
    }

    [Fact]
    public void Glimpses_are_kept_for_each_reader_through_storage()
    {
        var game = Den();
        var state = Start(game);
        Do(game, ref state, "p1", "both");
        var kept = state.RootElement.GetProperty("glimpses");
        Assert.Equal(2, kept.GetProperty("p1").GetArrayLength());
        Assert.Equal(12, kept.GetProperty("p2").GetArrayLength());
        // Back from the database: other spacing, keys in another order.
        var stored = new System.Text.Json.Nodes.JsonObject(System.Text.Json.Nodes.JsonNode.Parse(state.RootElement.GetRawText())!.AsObject().Reverse().Select(kv => KeyValuePair.Create(kv.Key, kv.Value?.DeepClone())));
        var back = JsonDocument.Parse(stored.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        foreach (var reader in Readers.Append("onlooker")) Assert.Equal(View(game, state, reader).GetRawText(), View(game, back, reader).GetRawText());
        Assert.Equal(12, Pieces(View(game, back, "p2")).Length);
    }

    [Fact]
    public void Locking_in_a_choice_does_not_say_again_what_the_move_before_showed()
    {
        var game = TestGames.Game("""
            "zones": [ { "id": "grid", "scope": "shared", "visibility": "hidden" } ],
            "components": [ { "id": "star", "zone": "grid", "count": 2, "props": { "face": "Sun" } } ],
            "view": { "card": { "label": "card.face" } },
            "phases": [ { "id": "main", "mode": "simultaneous", "active": "all", "actions": ["flip"] } ],
            "actions": [ { "id": "flip", "label": "Flip", "effect": "reveal(grid, players); reveal(grid, \"nobody\");" } ]
            """, 1);
        var state = Start(game, 1);
        Do(game, ref state, "p1", "flip");
        Do(game, ref state, "p1", "flip"); // the only chooser: this one arrives with the last one's faces still kept
        var lines = View(game, state, "p1").GetProperty("log").EnumerateArray().Select(l => l.GetString()!).TakeLast(2).ToArray();
        Assert.DoesNotContain("Sun", lines[0]);
        Assert.Equal("Everyone chose: turned Sun, Sun face up, then face down", lines[1]);
    }
}
