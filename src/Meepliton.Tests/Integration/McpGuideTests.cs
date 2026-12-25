using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using FluentAssertions;
using Meepliton.Api.Services;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>
/// Every example in the guide an assistant reads (docs/mcp-guide.md) is run through the tools: each must be a valid game
/// that the editor opens with nothing shown as Advanced, so the guide cannot rot.
/// </summary>
public class McpGuideTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private static IEnumerable<JsonNode> Blocks(string kind) =>
        Regex.Matches(McpDocs.BuildGuide.ReplaceLineEndings("\n"), $"```json {kind}\n(.*?)\n```", RegexOptions.Singleline)
            .Select(m => JsonNode.Parse(m.Groups[1].Value)!);

    private static void Clean(McpReply r, string what)
    {
        r.Body.GetProperty("valid").GetBoolean().Should().BeTrue($"{what}: {r.Text}");
        var editor = r.Body.GetProperty("editor");
        editor.GetProperty("opens").GetBoolean().Should().BeTrue($"{what}: {editor}");
        editor.GetProperty("advanced").GetArrayLength().Should().Be(0, $"{what}: {editor}");
        editor.GetProperty("notShown").GetArrayLength().Should().Be(0, $"{what}: {editor}");
    }

    private static async Task<(string Id, int Revision)> StartAsync(McpPerson p)
    {
        var id = (await p.CallAsync("create_game", new { name = "Guide" })).Ok().Body.GetProperty("id").GetString()!;
        var revision = 1;
        foreach (var name in new[] { "cover", "back", "mat", "coin", "gem" })
            revision = (await p.CallAsync("upload_picture", new { game_id = id, revision, name, data = Convert.ToBase64String(TestImages.Png()) })).Ok()
                .Body.GetProperty("revision").GetInt32();
        // The guide's game, keeping the pictures this one has.
        var game = Blocks("game").Single();
        game["assets"] = JsonNode.Parse((await p.CallAsync("get_game", new { game_id = id, paths = new[] { "/assets" } })).Ok().Body.GetProperty("content").GetProperty("/assets").GetRawText());
        revision = (await p.CallAsync("update_game", new { game_id = id, revision, content = game })).Ok().Body.GetProperty("revision").GetInt32();
        return (id, revision);
    }

    [Fact]
    public async Task TheGameAndEveryRecipe_AreValid_AndOpenInTheEditor()
    {
        var p = await McpTestUsers.CreateAsync(factory, "guide");
        var recipes = Blocks("ops").ToList();
        recipes.Count.Should().BeGreaterThanOrEqualTo(12);

        var (id, _) = await StartAsync(p);
        Clean((await p.CallAsync("validate_game", new { game_id = id })).Ok(), "the game");
        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 20 })).Ok()
            .Body.GetProperty("deadEnds").GetInt32().Should().Be(0);

        // Stored as trees, so the editor reads the rules.
        (await p.CallAsync("get_game", new { game_id = id, paths = new[] { "/setup" } })).Ok()
            .Body.GetProperty("content").GetProperty("/setup").ValueKind.Should().Be(JsonValueKind.Array);

        for (var i = 0; i < recipes.Count; i++)
        {
            // Each recipe has a designer of its own, within the calls one may make a minute.
            p = await McpTestUsers.CreateAsync(factory, "guide");
            var (game, revision) = await StartAsync(p);
            var saved = (await p.CallAsync("patch_game", new { game_id = game, revision, ops = recipes[i] })).Ok();
            saved.Body.GetProperty("valid").GetBoolean().Should().BeTrue($"recipe {i + 1}: {saved.Text}");
            Clean((await p.CallAsync("validate_game", new { game_id = game })).Ok(), $"recipe {i + 1}");
            var players = saved.Text.Length > 0 && recipes[i].ToJsonString().Contains("minPlayers") ? 4 : 2;
            var report = (await p.CallAsync("simulate_games", new { game_id = game, players, games = 10 })).Ok().Body;
            report.GetProperty("deadEnds").GetInt32().Should().Be(0, $"recipe {i + 1}: {report}");
        }
    }

    [Fact]
    public async Task ARuleTheEditorCannotSay_IsReportedAsRuleText()
    {
        var p = await McpTestUsers.CreateAsync(factory, "guide");
        var (id, revision) = await StartAsync(p);
        var action = new { id = "odd", label = "Odd", require = new[] { new { when = "count(players) > 1", message = "Alone" } }, effect = "finishTurn();" };
        (await p.CallAsync("patch_game", new { game_id = id, revision, ops = new[] { new { op = "add", path = "/actions/-", value = action } } })).Ok();

        var advanced = (await p.CallAsync("validate_game", new { game_id = id })).Ok().Body.GetProperty("editor").GetProperty("advanced");

        advanced.EnumerateArray().Select(a => a.GetProperty("code").GetString()).Should().Contain("count(players) > 1");
    }
}
