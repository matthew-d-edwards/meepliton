using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Format reference, section 40: what a face shows, the extra shapes, surfaces, typefaces and the cover.</summary>
public class FaceShowsTests
{
    private static JsonElement Card(JsonDocument view, int index) =>
        view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("id").GetString() == "box").GetProperty("cards")[index];

    private const string Shown = """
        "assets": [ { "name": "coin", "id": "a-coin" }, { "name": "pic-2", "id": "a-two" } ],
        "view": { "card": {
          "shape": "card.n == 1 ? \"die\" : card.n == 2 ? \"pawn\" : \"nonsense\"",
          "shows": [
            { "at": "top-left", "as": "badge", "value": "card.n" },
            { "at": "top", "value": "card.n == 2 ? \"Two\" : \"\"" },
            { "at": "center", "as": "symbols", "value": "card.n - 1", "image": "\"coin\"" },
            { "at": "face", "as": "color", "value": "card.n == 3 ? \"#abc\" : card.n == 2 ? \"gold\" : \"mauve\"" },
            { "at": "bottom", "as": "image", "value": "\"pic-\" + str(card.n)" } ] } }
        """;

    [Fact]
    public void A_face_shows_only_the_entries_that_have_something_to_show()
    {
        var game = Compile(WithSections(Shown));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        string Line(JsonElement card) => string.Join(" | ", card.GetProperty("shows").EnumerateArray().Select(s =>
            $"{s.GetProperty("at").GetString()} {s.GetProperty("as").GetString()}"
            + (s.TryGetProperty("text", out var t) ? $" '{t.GetString()}'" : "")
            + (s.TryGetProperty("count", out var c) ? $" x{c.GetInt32()}" : "")
            + (s.TryGetProperty("color", out var k) ? $" {k.GetString()}" : "")
            + (s.TryGetProperty("image", out var i) ? $" {i.GetProperty("id").GetString()}" : "")));

        // 1: no top text, no symbols (0), not a colour, no such picture.
        Assert.Equal("top-left badge '1'", Line(Card(view, 0)));
        Assert.Equal("top-left badge '2' | top text 'Two' | center symbols '1' x1 a-coin | face color gold | bottom image 'pic 2' a-two", Line(Card(view, 1)));
        Assert.Equal("top-left badge '3' | center symbols '2' x2 a-coin | face color #abc", Line(Card(view, 2)));
    }

    [Fact]
    public void A_known_shape_is_projected_by_name_with_its_outline_and_aspect()
    {
        var game = Compile(WithSections(Shown));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.Equal("die", Card(view, 0).GetProperty("shape").GetString());
        Assert.Equal(100, Card(view, 0).GetProperty("aspect").GetInt32());
        Assert.Equal("pawn", Card(view, 1).GetProperty("shape").GetString());
        Assert.Equal(75, Card(view, 1).GetProperty("aspect").GetInt32());
        Assert.False(Card(view, 2).TryGetProperty("shape", out _));
        Assert.Equal(70, Card(view, 2).GetProperty("aspect").GetInt32());
    }

    [Fact]
    public void A_game_without_shows_projects_none_and_many_symbols_are_capped()
    {
        using (var plain = Start(Compile(MinimalDefinition())))
        using (var view = GameEngine.Project(Compile(MinimalDefinition()), plain.RootElement, "p1"))
            Assert.False(Card(view, 0).TryGetProperty("shows", out _));

        var game = Compile(WithSections("""
            "view": { "card": { "shows": [ { "as": "symbols", "value": "card.n * 50" } ] } }
            """));
        using var state = Start(game);
        using var capped = GameEngine.Project(game, state.RootElement, "p1");
        var shown = Card(capped, 0).GetProperty("shows")[0];
        Assert.Equal("center", shown.GetProperty("at").GetString());
        Assert.Equal(20, shown.GetProperty("count").GetInt32());
        Assert.Equal("50", shown.GetProperty("text").GetString());
    }

    [Fact]
    public void Shows_are_checked_and_kept_in_the_normalized_definition()
    {
        string? Err(string shows)
        {
            var d = WithSections($$"""
                "view": { "card": { "shows": {{shows}} } }
                """);
            return Diagnose(d);
        }
        Assert.Contains("view.card.shows[0].at", Err("""[ { "at": "middle", "value": "card.n" } ]"""));
        Assert.Contains("view.card.shows[0].as", Err("""[ { "as": "sticker", "value": "card.n" } ]"""));
        Assert.Contains("view.card.shows[0].value", Err("""[ { "at": "top" } ]"""));
        Assert.Contains("view.card.shows", Err("""{ "at": "top" }"""));
        Assert.Contains("at most 12", Err("[" + string.Join(",", Enumerable.Repeat("""{ "value": "card.n" }""", 13)) + "]"));
        Assert.Contains("nope", Err("""[ { "value": "card.nope + nope" } ]"""));

        var result = GameEngine.Validate(JsonSerializer.SerializeToElement(WithSections(Shown)));
        var shows = result.Normalized!.RootElement.GetProperty("view").GetProperty("card").GetProperty("shows");
        Assert.Equal(5, shows.GetArrayLength());
        Assert.Equal("symbols", shows[2].GetProperty("as").GetString());
        Assert.Equal("lit", shows[2].GetProperty("image").GetProperty("op").GetString());
    }

    [Fact]
    public void The_theme_takes_surfaces_and_more_typefaces_and_the_style_a_cover()
    {
        var d = WithSections("""
            "assets": [ { "name": "box-art", "id": "a-cover" } ],
            "style": { "theme": { "background": "#204030", "pattern": "felt", "backPattern": "diamonds", "font": "slab" }, "cover": "box-art" }
            """);
        var game = Compile(d);
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var theme = view.RootElement.GetProperty("style").GetProperty("theme");
        Assert.Equal("felt", theme.GetProperty("pattern").GetString());
        Assert.Equal("diamonds", theme.GetProperty("backPattern").GetString());
        Assert.Equal("slab", theme.GetProperty("font").GetString());
        Assert.False(view.RootElement.GetProperty("style").TryGetProperty("cover", out _));
        var normal = GameEngine.Validate(JsonSerializer.SerializeToElement(d)).Normalized!.RootElement.GetProperty("style");
        Assert.Equal("box-art", normal.GetProperty("cover").GetString());

        d["style"]!["theme"]!["pattern"] = "tartan";
        Assert.Contains("style.theme.pattern", Diagnose(d));
        d["style"]!["theme"]!["pattern"] = "felt";
        d["style"]!["cover"] = "nope";
        Assert.Contains("style.cover: There is no asset named 'nope'", Diagnose(d));
    }
}
