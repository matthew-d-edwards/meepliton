using System.Text.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Meepliton.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>
/// What an assistant does, with the real C# MCP client over Streamable HTTP against the test host: a blank game, built into a
/// small playable one with patches, checked, simulated, previewed and put on a table.
/// </summary>
public class McpEndToEndTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private static JsonElement Result(CallToolResult r)
    {
        var text = r.Content.OfType<TextContentBlock>().Single().Text;
        r.IsError.Should().NotBe(true, text);
        return JsonDocument.Parse(text).RootElement.Clone();
    }

    private static async Task<JsonElement> CallAsync(McpClient client, string tool, object args) =>
        Result(await client.CallToolAsync(tool, JsonSerializer.Deserialize<Dictionary<string, object?>>(JsonSerializer.Serialize(args))!));

    [Fact]
    public async Task BuildASmallGame_FromBlankToTestRoom()
    {
        var p = await McpTestUsers.CreateAsync(factory, "assistant");
        var http = factory.CreateClient();
        http.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", p.Pat);
        await using var transport = new HttpClientTransport(
            new HttpClientTransportOptions { Endpoint = new Uri("http://localhost/mcp"), TransportMode = HttpTransportMode.StreamableHttp },
            http, ownsHttpClient: false);
        await using var client = await McpClient.CreateAsync(transport);

        client.ServerInfo.Name.Should().Be("meepliton");
        client.ServerInstructions.Should().Contain("patch_game");

        // initialize, tools/list
        var tools = await client.ListToolsAsync();
        tools.Select(t => t.Name).Should().BeEquivalentTo(
            "get_catalog", "get_format_section", "list_games", "get_game", "create_game", "update_game", "patch_game",
            "delete_game", "list_pictures", "upload_picture", "rename_picture", "delete_picture", "validate_game", "parse_rule_text", "format_rule", "simulate_games", "preview_actions", "create_test_room");
        tools.Single(t => t.Name == "patch_game").Description.Should().Contain("@id");

        // A blank game.
        var created = await CallAsync(client, "create_game", new { name = "Pairs" });
        var id = created.GetProperty("id").GetString()!;
        var revision = created.GetProperty("revision").GetInt32();

        // Patch it into a small card game: a table, a score, a deck, a hand, a "play" action and an end rule. The blank game has none of these.
        var ops = new object[]
        {
            new { op = "add", path = "/zones/-", value = new { id = "table", label = "Table", scope = "shared", visibility = "public", layout = "pile" } },
            new { op = "add", path = "/vars/-", value = new { id = "score", scope = "player", initial = 0, label = "Score", show = true } },
            new { op = "add", path = "/actions/-", value = new { id = "scorePoint", label = "Score a point", @params = Array.Empty<object>(), require = Array.Empty<object>(), effect = "me.score += 1; current = next(current);" } },
            new { op = "add", path = "/phases/@play/actions/-", value = "scorePoint" },
            new { op = "add", path = "/components/-", value = new { id = "cards", zone = "deck", product = new { suit = new[] { "sun", "moon" }, rank = new[] { "1", "2", "3", "4", "5", "6" } } } },
            new { op = "add", path = "/zones/-", value = new { id = "deck", label = "Deck", scope = "shared", visibility = "hidden", layout = "pile" } },
            new { op = "add", path = "/zones/-", value = new { id = "hand", label = "Hand", scope = "player", visibility = "owner", layout = "fan" } },
            new { op = "replace", path = "/setup", value = "shuffle(deck); foreach (p in players) { move(take(reverse(deck), 3), p.hand); } log(\"Cards dealt.\");" },
            new
            {
                op = "add", path = "/actions/-",
                value = new
                {
                    id = "play", label = "Play a card",
                    @params = new[] { new { name = "card", label = "Card", from = "me.hand" } },
                    require = Array.Empty<object>(),
                    effect = "move(card, table); me.score += 1; log(me.name + \" plays \" + str(card.rank) + \".\"); if (count(me.hand) == 0) { endGame([me]); } else { current = next(me); }",
                },
            },
            new { op = "add", path = "/phases/@play/actions/-", value = "play" },
            new { op = "add", path = "/rules", value = new object[] { new { id = "enough", on = "always", @if = "any(players, p => p.score >= 3)", @do = "log(\"Three cards played.\"); endGame(filter(players, p => p.score >= 3));" } } },
        };
        var patched = await CallAsync(client, "patch_game", new { game_id = id, revision, ops });
        patched.GetProperty("valid").GetBoolean().Should().BeTrue(patched.GetRawText());
        patched.GetProperty("revision").GetInt32().Should().Be(revision + 1);

        // validate: no errors.
        var checkedGame = await CallAsync(client, "validate_game", new { game_id = id });
        checkedGame.GetProperty("valid").GetBoolean().Should().BeTrue(checkedGame.GetRawText());
        checkedGame.GetProperty("problems").EnumerateArray().Where(x => x.GetProperty("severity").GetString() == "error").Should().BeEmpty();

        // simulate 20 games, 2 players: all complete, no dead ends.
        var sim = await CallAsync(client, "simulate_games", new { game_id = id, players = 2, games = 20 });
        sim.GetProperty("games").GetInt32().Should().Be(20);
        sim.GetProperty("completed").GetInt32().Should().Be(20, sim.GetRawText());
        sim.GetProperty("deadEnds").GetInt32().Should().Be(0, sim.GetRawText());

        // preview three actions: views for seat 0, a non-empty log.
        var action = new { seat = 0, action = new { type = "scorePoint", @params = new { } } };
        var preview = await CallAsync(client, "preview_actions", new
        {
            game_id = id, players = 2, seed = 11, view_seat = 0,
            actions = new object[] { action, new { seat = 1, action = new { type = "scorePoint", @params = new { } } }, action },
        });
        preview.GetProperty("applied").GetInt32().Should().Be(3, preview.GetRawText());
        preview.GetProperty("views").EnumerateObject().Select(v => v.Name).Should().Equal("0");
        preview.GetProperty("log").GetArrayLength().Should().BeGreaterThan(0);

        // a test room, with a join code, and the room knows its definition.
        var room = await CallAsync(client, "create_test_room", new { game_id = id });
        room.GetProperty("joinCode").GetString().Should().NotBeNullOrEmpty();
        room.GetProperty("joinUrl").GetString().Should().EndWith("/join/" + room.GetProperty("joinCode").GetString());
        using (var scope = factory.Services.CreateScope())
        {
            var roomId = room.GetProperty("roomId").GetString();
            (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.AsNoTracking().SingleAsync(r => r.Id == roomId))
                .DefinitionId.Should().Be(id);
        }

        // Resources and prompts.
        var format = await client.ReadResourceAsync("meepliton://format/2");
        format.Contents.OfType<TextResourceContents>().Single().Text.Should().Contain("Definition format");
        var catalog = await client.ReadResourceAsync("meepliton://catalog");
        catalog.Contents.OfType<TextResourceContents>().Single().Text.Should().Contain("functions");
        var guide = await client.ReadResourceAsync("meepliton://designer-guide");
        guide.Contents.OfType<TextResourceContents>().Single().Text.Should().NotBeNullOrWhiteSpace();

        var prompts = await client.ListPromptsAsync();
        prompts.Select(x => x.Name).Should().BeEquivalentTo("make_game", "fix_game");
        var make = await client.GetPromptAsync("make_game", new Dictionary<string, object?> { ["description"] = "a race", ["players"] = 3 });
        var text = ((TextContentBlock)make.Messages[0].Content).Text;
        text.Should().Contain("a race").And.Contain("3 players").And.Contain("patch_game").And.Contain("create_test_room");
        var fix = await client.GetPromptAsync("fix_game", new Dictionary<string, object?> { ["game_id"] = id });
        ((TextContentBlock)fix.Messages[0].Content).Text.Should().Contain(id).And.Contain("5");
    }
}
