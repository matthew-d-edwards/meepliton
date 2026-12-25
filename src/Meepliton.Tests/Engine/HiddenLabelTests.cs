using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>An action that picks from another player's hand or a face-down pile must not name or identify pieces the viewer cannot see.</summary>
public class HiddenLabelTests
{
    private static JsonObject Def()
    {
        var d = WithSections("""
            "zones": [
              { "id": "deck", "scope": "shared", "visibility": "hidden" },
              { "id": "pile", "scope": "shared", "visibility": "hidden" },
              { "id": "hand", "scope": "player", "visibility": "owner" } ],
            "components": [ { "id": "cards", "zone": "deck", "product": { "word": ["ZEBRA", "YAK", "XERUS", "WOLF", "VOLE", "UAKARI"] } } ],
            "actions": [
              { "id": "noop", "effect": "log(\"x\");" },
              { "id": "steal", "label": "Steal", "params": [ { "name": "card", "label": "Card", "from": "first(filter(players, q => q != me)).hand" } ], "effect": "move(card, me.hand);" },
              { "id": "peek", "label": "Peek", "params": [ { "name": "card", "label": "Card", "from": "pile" } ], "effect": "log(\"peek\");" } ]
            """);
        d["setup"] = "foreach (p in players) { move(take(reverse(deck), 2), p.hand); } move(take(reverse(deck), 2), pile);";
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "noop", "steal", "peek" ] } ]""");
        return d;
    }

    [Fact]
    public void Candidates_for_pieces_the_viewer_cannot_see_reveal_nothing_about_them()
    {
        var game = Compile(Def());
        using var state = Start(game);
        using var mine = GameEngine.Project(game, state.RootElement, "p1");
        var json = mine.RootElement.GetRawText();

        var theirs = state.RootElement.GetProperty("zones").EnumerateObject().First(z => z.Name == "hand|p2").Value
            .EnumerateArray().Select(x => x.GetString()!).ToList();
        var pile = state.RootElement.GetProperty("zones").GetProperty("pile").EnumerateArray().Select(x => x.GetString()!).ToList();
        var words = new[] { "ZEBRA", "YAK", "XERUS", "WOLF", "VOLE", "UAKARI" };
        var myCards = mine.RootElement.GetProperty("zones").EnumerateArray().First(z => z.GetProperty("key").GetString() == "hand|p1")
            .GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("label").GetString()!).ToList();

        // Not a single word of a card in the opponent's hand or the pile may appear anywhere in p1's view.
        var hiddenWords = words.Where(w => !myCards.Contains(w)).ToList();
        foreach (var w in hiddenWords)
            Assert.DoesNotContain(w, json, StringComparison.OrdinalIgnoreCase);

        // ...and neither may the identifier of such a piece (ids follow definition order, so they name the card).
        foreach (var id in theirs.Concat(pile))
            Assert.DoesNotContain($"\"{id}\"", json);

        // The action is still offered, described by place.
        var actions = mine.RootElement.GetProperty("legalActions").EnumerateArray().Where(a => a.GetProperty("type").GetString() is "steal" or "peek").ToList();
        Assert.Equal(2 + 2, actions.Count);
    }

    [Fact]
    public void A_hidden_candidate_can_still_be_played_by_the_value_it_was_offered_under()
    {
        var game = Compile(Def());
        using var state = Start(game);
        using var mine = GameEngine.Project(game, state.RootElement, "p1");
        var steal = mine.RootElement.GetProperty("legalActions").EnumerateArray().First(a => a.GetProperty("type").GetString() == "steal");
        var offered = steal.GetProperty("params").GetProperty("card").GetString()!;

        var action = JsonSerializer.SerializeToElement(new { type = "steal", @params = new { card = offered } });
        var result = GameEngine.Apply(game, state.RootElement, "p1", action);
        Assert.True(result.Accepted, result.Rejection);
        var hand = result.NewState!.RootElement.GetProperty("zones").GetProperty("hand|p1").GetArrayLength();
        Assert.Equal(3, hand);
    }

    [Fact]
    public void A_guessed_raw_id_of_a_hidden_piece_is_not_accepted()
    {
        var game = Compile(Def());
        using var state = Start(game);
        var theirs = state.RootElement.GetProperty("zones").GetProperty("hand|p2").EnumerateArray().First().GetString()!;
        var action = JsonSerializer.SerializeToElement(new { type = "steal", @params = new { card = theirs } });
        Assert.False(GameEngine.Apply(game, state.RootElement, "p1", action).Accepted);
        var pile = state.RootElement.GetProperty("zones").GetProperty("pile").EnumerateArray().First().GetString()!;
        Assert.False(GameEngine.Apply(game, state.RootElement, "p1", JsonSerializer.SerializeToElement(new { type = "peek", @params = new { card = pile } })).Accepted);
    }

    [Fact]
    public void Euchre_views_never_contain_the_ids_of_cards_the_viewer_cannot_see()
    {
        var game = Example("euchre");
        using var state = Start(game, 4);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var json = view.RootElement.GetRawText();
        var shown = System.Text.RegularExpressions.Regex.Matches(json, "\"id\":\"(c\\d+)\"").Select(m => m.Groups[1].Value).ToHashSet();
        var all = state.RootElement.GetProperty("zones").EnumerateObject().Where(z => z.Value.ValueKind == JsonValueKind.Array)
            .SelectMany(z => z.Value.EnumerateArray().Select(x => x.GetString()!)).ToList();
        Assert.True(shown.Count is > 0 and < 24 && all.Count - shown.Count >= 10);
        foreach (var id in all.Where(id => !shown.Contains(id)))
            Assert.DoesNotContain($"\"{id}\"", json);
    }

    // ---- ids in values written the old way, with no declared type ----

    private static CompiledGame Leaky() => TestGames.Game("""
        "meta": { "name": "Leaky", "minPlayers": 2, "maxPlayers": 2 },
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4] } },
                        { "id": "pawns", "zone": "table", "count": 1, "vars": [ { "id": "aim", "initial": null } ] } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "table", "scope": "shared", "visibility": "public", "vars": [ { "id": "mark", "initial": null } ] },
                   { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "vars": [ { "id": "hint", "initial": null, "show": true }, { "id": "hints", "initial": null, "show": true }, { "id": "book", "initial": null, "show": true },
                  { "id": "mine", "scope": "player", "initial": null, "show": true } ],
        "phases": [ { "id": "main", "actions": ["peek"] } ],
        "actions": [ { "id": "peek", "label": "Peek",
          "effect": "move(take(reverse(deck), 1), me.hand); hint = last(deck); hints = [last(deck), first(me.hand)]; book = put(put(map(), \"a\", last(deck)), last(deck), 1); me.mine = first(deck); first(table).aim = last(deck); table.mark = last(deck);" } ]
        """, 2, 2);

    [Fact]
    public void A_choice_of_a_hidden_piece_says_which_places_back_stands_for_it()
    {
        var game = Compile(Def());
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var actions = view.RootElement.GetProperty("legalActions").EnumerateArray().ToList();
        Assert.All(actions.Where(a => a.GetProperty("type").GetString() == "peek"),
            a => Assert.Equal("pile", a.GetProperty("backs").GetProperty("card").GetString()));
        Assert.All(actions.Where(a => a.GetProperty("type").GetString() == "steal"),
            a => Assert.Equal("hand|p2", a.GetProperty("backs").GetProperty("card").GetString()));
        Assert.All(actions.Where(a => a.GetProperty("type").GetString() == "noop"), a => Assert.False(a.TryGetProperty("backs", out _)));
    }

    [Fact]
    public void A_hidden_piece_kept_in_an_undeclared_value_is_never_sent_by_its_id()
    {
        var game = Leaky();
        var state = Start(game);
        var done = Do(game, ref state, "p1", "peek");
        Assert.True(done.Accepted, done.Rejection);
        var top = Zone(state, "deck")[^1];
        var bottom = Zone(state, "deck")[0];
        var drawn = Zone(state, "hand|p1")[0];
        Assert.Equal(top, GlobalVar(state, "hint").GetString()); // the stored state keeps the real id

        foreach (var viewer in new[] { "p1", "p2" })
        {
            using var view = GameEngine.Project(game, state.RootElement, viewer);
            var text = view.RootElement.GetRawText();
            // Ids follow the order of the definition, so the id of a card in the hidden deck names the card.
            Assert.DoesNotContain($"\"{top}\"", text);
            Assert.DoesNotContain($"\"{bottom}\"", text);
            var hint = view.RootElement.GetProperty("globals").EnumerateArray().First(v => v.GetProperty("id").GetString() == "hint").GetProperty("value").GetString();
            Assert.StartsWith("~", hint);
        }
        // A piece the viewer can see keeps its id, in the same list: p1 drew it, p2 cannot see it.
        using var own = GameEngine.Project(game, state.RootElement, "p1");
        var hints = own.RootElement.GetProperty("globals").EnumerateArray().First(v => v.GetProperty("id").GetString() == "hints").GetProperty("value");
        Assert.StartsWith("~", hints[0].GetString());
        Assert.Equal(drawn, hints[1].GetString());
        using var other = GameEngine.Project(game, state.RootElement, "p2");
        Assert.DoesNotContain($"\"{drawn}\"", other.RootElement.GetRawText());
    }

    /// <summary>A walk whose <c>next</c> gives pieces names them as positions (29.2): the route of the input is masked like candidates.</summary>
    private static JsonObject Chain()
    {
        var d = Def();
        d["actions"]!.AsArray().Add(JsonNode.Parse("""
            { "id": "chain", "label": "Chain", "params": [ { "name": "cards", "label": "Cards", "kind": "order", "start": "\"table\"", "min": 2, "max": 2,
                "next": "c => first(filter(players, q => q != me)).hand" } ], "effect": "foreach (c in cards) { move(c, me.hand); }" }
            """));
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "chain" ] } ]""");
        return d;
    }

    [Fact]
    public void The_route_of_a_walk_over_hidden_pieces_names_none_of_them_and_can_be_sent_back()
    {
        var game = Compile(Chain());
        using var state = Start(game);
        using var mine = GameEngine.Project(game, state.RootElement, "p1");
        var theirs = Zone(state, "hand|p2");
        var json = mine.RootElement.GetRawText();
        Assert.All(theirs, id => Assert.DoesNotContain($"\"{id}\"", json));
        var myCards = mine.RootElement.GetProperty("zones").EnumerateArray().First(z => z.GetProperty("key").GetString() == "hand|p1")
            .GetProperty("cards").EnumerateArray().Select(c => c.GetProperty("label").GetString()!);
        Assert.All(new[] { "ZEBRA", "YAK", "XERUS", "WOLF", "VOLE", "UAKARI" }.Except(myCards), word => Assert.DoesNotContain(word, json));

        var input = mine.RootElement.GetProperty("legalActions").EnumerateArray().Single(a => a.GetProperty("type").GetString() == "chain").GetProperty("inputs")[0];
        var steps = input.GetProperty("steps").EnumerateArray().ToList();
        Assert.Equal("table", input.GetProperty("from").GetString());
        Assert.All(steps, s =>
        {
            Assert.StartsWith("~", s.GetProperty("link").GetString());
            Assert.Equal(s.GetProperty("link").GetString(), s.GetProperty("to").GetString());
            Assert.Equal("a hidden piece in Player 2's hand", s.GetProperty("label").GetString());
        });
        var picks = steps.Select(s => s.GetProperty("link").GetString()!).Distinct().ToArray();
        Assert.Equal(2, picks.Length);

        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("chain", new { cards = picks }));
        Assert.True(result.Accepted, result.Rejection);
        Assert.Equal(4, Zone(result.NewState!, "hand|p1").Length);
        // a guessed id is no better than any other value that was not on offer
        Assert.Equal("That is not a valid choice for 'Cards'.", GameEngine.Apply(game, state.RootElement, "p1", Action("chain", new { cards = theirs })).Rejection);
    }
}
