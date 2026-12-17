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
        d["setup"] = "foreach (p in players) { moveTop(deck, p.hand, 2); } moveTop(deck, pile, 2);";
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
}
