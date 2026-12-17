using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>The example games that ship art: every picture they point at exists, and what they show resolves to a picture.</summary>
public class ExampleArtTests
{
    private static readonly string[] ArtGames = ["crazy-eights", "hedgerows", "ridge-lines", "honeycomb-hollow"];

    private static IEnumerable<JsonElement> Walk(JsonElement e)
    {
        yield return e;
        if (e.ValueKind == JsonValueKind.Object) foreach (var p in e.EnumerateObject()) foreach (var x in Walk(p.Value)) yield return x;
        if (e.ValueKind == JsonValueKind.Array) foreach (var x in e.EnumerateArray()) foreach (var y in Walk(x)) yield return y;
    }

    [Theory]
    [InlineData("crazy-eights")]
    [InlineData("hedgerows")]
    [InlineData("ridge-lines")]
    [InlineData("honeycomb-hollow")]
    public void Every_asset_in_the_manifest_has_a_shipped_file_and_every_visible_piece_has_a_picture(string game)
    {
        var art = ExampleDefinitions.ArtFor(game).Select(a => a.Name).ToHashSet();
        using var doc = JsonDocument.Parse(ExampleJson(game));
        var names = doc.RootElement.GetProperty("assets").EnumerateArray().Select(a => a.GetProperty("name").GetString()!).ToList();
        Assert.Equal(names.OrderBy(n => n), art.OrderBy(n => n));

        var compiled = Example(game);
        foreach (var players in new[] { 2, 3 })
        {
            using var state = Start(compiled, players);
            using var view = GameEngine.Project(compiled, state.RootElement, "p1");
            var pieces = Walk(view.RootElement).Where(e => e.ValueKind == JsonValueKind.Object && e.TryGetProperty("outline", out _) && e.TryGetProperty("aspect", out _) && e.TryGetProperty("props", out _)).ToList();
            Assert.NotEmpty(pieces);
            foreach (var piece in pieces)
                Assert.True(piece.GetProperty("image").ValueKind == JsonValueKind.Object, $"{game}: {piece.GetProperty("id")} {piece.GetProperty("label")} has no picture");
            var ids = Walk(view.RootElement).Where(e => e.ValueKind == JsonValueKind.Object && e.TryGetProperty("id", out var i) && i.ValueKind == JsonValueKind.String && names.Contains(i.GetString()!)).Count();
            Assert.True(ids > 0);
        }
    }
}
