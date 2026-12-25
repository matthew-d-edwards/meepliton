using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Identity;
using Meepliton.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>The MCP tools, called as JSON-RPC against the test host with a personal access token.</summary>
public class McpToolTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private Task<McpPerson> PersonAsync(string name) => McpTestUsers.CreateAsync(factory, name);

    private static async Task<string> NewGameAsync(McpPerson p, string name = "Test game")
    {
        var r = (await p.CallAsync("create_game", new { name })).Ok();
        var id = r.Body.GetProperty("id").GetString()!;
        await TestGames.MakePlayableAsync(p.Services, id);
        return id;
    }

    private static async Task<JsonElement> GetAsync(McpPerson p, string id, string[]? paths = null) =>
        (await p.CallAsync("get_game", new { game_id = id, paths })).Ok().Body;

    private static PatchBody Patch(params object[] ops) => new(ops);
    private sealed record PatchBody(object[] Ops);

    private static async Task<McpReply> PatchAsync(McpPerson p, string id, int revision, bool dry = false, params object[] ops) =>
        await p.CallAsync("patch_game", new { game_id = id, revision, ops, dry_run = dry });

    private static object Op(string op, string path, object? value = null, string? from = null) =>
        value is null ? new { op, path, from } : new { op, path, value, from };

    private async Task MakePublicAsync(McpPerson owner, string id, bool allowCopy = false) =>
        (await owner.Session.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility = "public", allowCopy }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

    private async Task AddMemberAsync(McpPerson owner, string id, McpPerson member, string role) =>
        (await owner.Session.PostAsJsonAsync($"/api/designer/definitions/{id}/members", new { email = member.Email, role }))
            .StatusCode.Should().Be(HttpStatusCode.OK);

    // ---------------------------------------------------------------- listing and reference

    [Fact]
    public async Task ToolsList_IsExactlyTheseTools()
    {
        var p = await PersonAsync("lister");
        var (status, msg) = await McpRpc.PostAsync(p.Mcp, "tools/list", null);
        status.Should().Be(200);
        msg.GetProperty("result").GetProperty("tools").EnumerateArray().Select(t => t.GetProperty("name").GetString())
            .Should().BeEquivalentTo("get_catalog", "get_format_section", "list_games", "get_game", "create_game", "update_game",
                "patch_game", "delete_game", "list_pictures", "upload_picture", "rename_picture", "delete_picture", "validate_game", "parse_rule_text", "format_rule", "simulate_games", "preview_actions", "create_test_room");
    }

    [Fact]
    public async Task Catalog_AllAndOneSection()
    {
        var p = await PersonAsync("catalog");
        var all = (await p.CallAsync("get_catalog")).Ok().Body;
        all.GetProperty("functions").GetArrayLength().Should().BeGreaterThan(10);
        var one = (await p.CallAsync("get_catalog", new { section = "commands" })).Ok().Body;
        one.EnumerateObject().Select(o => o.Name).Should().Equal("commands");
        (await p.CallAsync("get_catalog", new { section = "nope" })).Fails("invalid_input");
    }

    [Fact]
    public async Task FormatSection_IndexAndNumbers()
    {
        var p = await PersonAsync("format");
        var index = (await p.CallAsync("get_format_section", new { section = "index" })).Ok().Text;
        index.Should().Contain("2 Definition format").And.Contain("13.2 Phases");
        var two = (await p.CallAsync("get_format_section", new { section = "2" })).Ok().Text;
        two.Should().StartWith("## 2. Definition format").And.NotContain("## 3. Actions and state");
        var sub = (await p.CallAsync("get_format_section", new { section = "13.2" })).Ok().Text;
        sub.Should().StartWith("### 13.2").And.NotContain("### 13.3");
        (await p.CallAsync("get_format_section", new { section = "9999" })).Fails("invalid_input");
    }

    [Fact]
    public async Task ListGames_Kinds()
    {
        var owner = await PersonAsync("lk-owner");
        var other = await PersonAsync("lk-other");
        var mine = await NewGameAsync(owner, "Mine");
        var shared = await NewGameAsync(owner, "Shared with other");
        var pub = await NewGameAsync(owner, "Public one");
        await AddMemberAsync(owner, shared, other, "tester");
        await MakePublicAsync(owner, pub);

        static string[] Ids(McpReply r) => [.. r.Ok().Body.EnumerateArray().Select(g => g.GetProperty("id").GetString()!)];

        Ids(await owner.CallAsync("list_games")).Should().BeEquivalentTo([mine, shared, pub]);
        Ids(await other.CallAsync("list_games")).Should().BeEmpty();
        Ids(await other.CallAsync("list_games", new { kind = "shared" })).Should().BeEquivalentTo([shared]);
        Ids(await other.CallAsync("list_games", new { kind = "public" })).Should().Contain(pub).And.NotContain([mine, shared, "example-crazy-eights"]);
        Ids(await other.CallAsync("list_games", new { kind = "examples" })).Should().Contain("example-crazy-eights").And.NotContain(pub);
        Ids(await other.CallAsync("list_games", new { kind = "all" })).Should().Contain([shared, pub, "example-crazy-eights"]).And.NotContain(mine);
        (await owner.CallAsync("list_games", new { kind = "bogus" })).Fails("invalid_input");

        var row = (await owner.CallAsync("list_games")).Body.EnumerateArray().Single(g => g.GetProperty("id").GetString() == mine);
        row.GetProperty("revision").GetInt32().Should().Be(1);
        row.GetProperty("myRole").GetString().Should().Be("owner");
        row.GetProperty("isValid").GetBoolean().Should().BeTrue();
    }

    // ---------------------------------------------------------------- create and read

    [Fact]
    public async Task CreateGame_Blank_Copy_AndNameLimit()
    {
        var p = await PersonAsync("creator");
        var id = await NewGameAsync(p, "First");
        var game = await GetAsync(p, id);
        game.GetProperty("name").GetString().Should().Be("First");
        game.GetProperty("revision").GetInt32().Should().Be(1);
        game.GetProperty("isValid").GetBoolean().Should().BeTrue();
        game.GetProperty("myRole").GetString().Should().Be("owner");
        game.GetProperty("visibility").GetString().Should().Be("private");
        game.GetProperty("content").GetProperty("meta").GetProperty("name").GetString().Should().Be("First");

        var copy = (await p.CallAsync("create_game", new { name = "Copy", from_game_id = id })).Ok().Body.GetProperty("id").GetString();
        copy.Should().NotBe(id);

        var fromExample = (await p.CallAsync("create_game", new { from_game_id = "example-crazy-eights" })).Ok();
        fromExample.Body.GetProperty("id").GetString().Should().NotBeNullOrEmpty();

        (await p.CallAsync("create_game", new { name = new string('x', 81) })).Fails("invalid_input");
        (await p.CallAsync("create_game")).Ok(); // unnamed: "Untitled game"
    }

    [Fact]
    public async Task CreateGame_CopyOfSomeoneElsesGame_FollowsAllowCopy()
    {
        var owner = await PersonAsync("cp-owner");
        var other = await PersonAsync("cp-other");
        var id = await NewGameAsync(owner);
        (await other.CallAsync("create_game", new { from_game_id = id })).Fails("not_found");
        await MakePublicAsync(owner, id, allowCopy: false);
        (await other.CallAsync("create_game", new { from_game_id = id })).Fails("forbidden");
        await MakePublicAsync(owner, id, allowCopy: true);
        (await other.CallAsync("create_game", new { from_game_id = id })).Ok();
    }

    [Fact]
    public async Task GetGame_WithPaths_ReadsOnlyThose()
    {
        var p = await PersonAsync("paths");
        var id = await NewGameAsync(p);
        var game = await GetAsync(p, id, ["/actions/@scorePoint/label", "/meta/minPlayers", "/phases/0/id"]);
        var content = game.GetProperty("content");
        content.GetProperty("/actions/@scorePoint/label").GetString().Should().Be("Score a point");
        content.GetProperty("/meta/minPlayers").GetInt32().Should().Be(2);
        content.GetProperty("/phases/0/id").GetString().Should().Be("play");
        content.EnumerateObject().Should().HaveCount(3);
        game.GetProperty("revision").GetInt32().Should().Be(1);

        (await p.CallAsync("get_game", new { game_id = id, paths = new[] { "/nothing/here" } })).Fails("invalid_input");
        (await p.CallAsync("get_game", new { game_id = id, paths = Enumerable.Repeat("/meta", 21).ToArray() })).Fails("invalid_input");
    }

    // ---------------------------------------------------------------- privacy: not found for every tool taking a game id

    [Fact]
    public async Task AnotherUsersPrivateGame_IsNotFound_ForEveryToolThatTakesAGameId()
    {
        var owner = await PersonAsync("priv-owner");
        var snoop = await PersonAsync("priv-snoop");
        var id = await NewGameAsync(owner, "Secret");
        var content = (await GetAsync(owner, id)).GetProperty("content");

        (await snoop.CallAsync("get_game", new { game_id = id })).Fails("not_found");
        (await snoop.CallAsync("update_game", new { game_id = id, revision = 1, content })).Fails("not_found");
        (await snoop.CallAsync("patch_game", new { game_id = id, revision = 1, ops = new[] { Op("replace", "/meta/name", "x") } })).Fails("not_found");
        (await snoop.CallAsync("delete_game", new { game_id = id, confirm_name = "Secret" })).Fails("not_found");
        (await snoop.CallAsync("validate_game", new { game_id = id })).Fails("not_found");
        (await snoop.CallAsync("simulate_games", new { game_id = id, players = 2 })).Fails("not_found");
        (await snoop.CallAsync("preview_actions", new { game_id = id })).Fails("not_found");
        (await snoop.CallAsync("create_test_room", new { game_id = id })).Fails("not_found");
        (await snoop.CallAsync("create_game", new { from_game_id = id })).Fails("not_found");

        // An id that does not exist answers the same, so existence is never revealed.
        var missing = (await snoop.CallAsync("get_game", new { game_id = "no-such-game" }));
        missing.Fails("not_found");
        missing.Text.Should().Be((await snoop.CallAsync("get_game", new { game_id = id })).Text);

        // The owner still has it.
        (await GetAsync(owner, id)).GetProperty("name").GetString().Should().Be("Secret");
    }

    [Fact]
    public async Task AdminsToken_CannotSeeAnotherUsersPrivateGame()
    {
        var owner = await PersonAsync("adm-owner");
        var id = await NewGameAsync(owner, "Not for admins");

        var email = $"admin-{Guid.NewGuid():N}@test.com";
        string adminPat;
        using (var scope = factory.Services.CreateScope())
        {
            var user = await AuthTestHelpers.CreateUserAsync(scope, email, "admin");
            var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
            if (!await roles.RoleExistsAsync("Admin")) await roles.CreateAsync(new IdentityRole("Admin"));
            (await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>().AddToRoleAsync(user, "Admin")).Succeeded.Should().BeTrue();
            var (_, created) = await scope.ServiceProvider.GetRequiredService<Meepliton.Api.Services.PatService>().CreateAsync(user.Id, "admin token", 30, default);
            adminPat = created!.Secret;
        }
        var admin = owner.WithBearer(adminPat);

        // Through the UI route the admin does see it; through MCP never.
        var viaMcp = await McpRpc.CallToolAsync(admin, "get_game", new { game_id = id });
        viaMcp.Fails("not_found");
        (await McpRpc.CallToolAsync(admin, "delete_game", new { game_id = id, confirm_name = "Not for admins" })).Fails("not_found");
        (await McpRpc.CallToolAsync(admin, "list_games", new { kind = "all" })).Body.EnumerateArray()
            .Select(g => g.GetProperty("id").GetString()).Should().NotContain(id);
    }

    // ---------------------------------------------------------------- update_game

    [Fact]
    public async Task UpdateGame_SavesAndBumpsRevision_AndKeepsTheBuilder()
    {
        var p = await PersonAsync("update");
        var id = await NewGameAsync(p);
        var game = await GetAsync(p, id);
        var content = JsonNode.Parse(game.GetProperty("content").GetRawText())!.AsObject();
        content["builder"] = new JsonObject { ["workspace"] = "keep me" };
        content["meta"]!["description"] = "Changed";
        (await p.CallAsync("update_game", new { game_id = id, revision = 1, content })).Ok();

        content.Remove("builder");
        content["meta"]!["description"] = "Changed again";
        var r = (await p.CallAsync("update_game", new { game_id = id, revision = 2, content })).Ok();
        r.Body.GetProperty("revision").GetInt32().Should().Be(3);
        r.Body.GetProperty("valid").GetBoolean().Should().BeTrue();
        r.Body.GetProperty("problems").GetArrayLength().Should().Be(0);

        var after = (await GetAsync(p, id)).GetProperty("content");
        after.GetProperty("builder").GetProperty("workspace").GetString().Should().Be("keep me");
        after.GetProperty("meta").GetProperty("description").GetString().Should().Be("Changed again");
    }

    [Fact]
    public async Task UpdateGame_StaleRevision_IsAConflictWithTheCurrentRevision()
    {
        var p = await PersonAsync("stale");
        var id = await NewGameAsync(p);
        var content = (await GetAsync(p, id)).GetProperty("content");
        (await p.CallAsync("update_game", new { game_id = id, revision = 1, content })).Ok();
        var stale = await p.CallAsync("update_game", new { game_id = id, revision = 1, content });
        stale.Fails("conflict");
        stale.Body.GetProperty("revision").GetInt32().Should().Be(2);
    }

    [Fact]
    public async Task UpdateGame_RejectsNonObjectAndOversizedContent()
    {
        var p = await PersonAsync("sizes");
        var id = await NewGameAsync(p);
        (await p.CallAsync("update_game", new { game_id = id, revision = 1, content = "text" })).Fails("invalid_input");

        var big = JsonNode.Parse((await GetAsync(p, id)).GetProperty("content").GetRawText())!.AsObject();
        big["padding"] = new string('x', 260 * 1024);
        (await p.CallAsync("update_game", new { game_id = id, revision = 1, content = big })).Fails("too_large");
        (await GetAsync(p, id)).GetProperty("revision").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task EditRights_FollowTheRole()
    {
        var owner = await PersonAsync("rights-owner");
        var editor = await PersonAsync("rights-editor");
        var tester = await PersonAsync("rights-tester");
        var viewer = await PersonAsync("rights-viewer");
        var id = await NewGameAsync(owner, "Shared");
        await AddMemberAsync(owner, id, editor, "editor");
        await AddMemberAsync(owner, id, tester, "tester");
        await MakePublicAsync(owner, id);

        var rename = new[] { Op("replace", "/meta/description", "by someone") };
        (await tester.CallAsync("patch_game", new { game_id = id, revision = 1, ops = rename })).Fails("forbidden");
        (await viewer.CallAsync("patch_game", new { game_id = id, revision = 1, ops = rename })).Fails("forbidden");
        (await viewer.CallAsync("update_game", new { game_id = id, revision = 1, content = (await GetAsync(viewer, id)).GetProperty("content") })).Fails("forbidden");
        (await editor.CallAsync("patch_game", new { game_id = id, revision = 1, ops = rename })).Ok();

        // Seeing is enough for reading and trying out; only the owner deletes.
        (await viewer.CallAsync("get_game", new { game_id = id })).Ok();
        (await viewer.CallAsync("validate_game", new { game_id = id })).Ok();
        (await editor.CallAsync("delete_game", new { game_id = id, confirm_name = "Shared" })).Fails("forbidden");
        (await viewer.CallAsync("delete_game", new { game_id = id, confirm_name = "Shared" })).Fails("forbidden");
    }

    // ---------------------------------------------------------------- patch_game

    [Fact]
    public async Task Patch_ResolvesIdPaths_Appends_Removes_Moves()
    {
        var p = await PersonAsync("patcher");
        var id = await NewGameAsync(p);

        var r = (await PatchAsync(p, id, 1, false,
            Op("replace", "/actions/@scorePoint/label", "Score!"),
            Op("add", "/phases/@play/actions/-", "scorePoint2"),
            Op("add", "/actions/-", new { id = "scorePoint2", label = "Score two", @params = Array.Empty<object>(), require = Array.Empty<object>(), effect = "me.score += 2; current = next(current);" }),
            Op("add", "/vars/0/label", "Points"))).Ok();
        r.Body.GetProperty("revision").GetInt32().Should().Be(2);
        r.Body.GetProperty("valid").GetBoolean().Should().BeTrue(r.Text);

        var after = (await GetAsync(p, id)).GetProperty("content");
        after.GetProperty("actions").EnumerateArray().Select(a => a.GetProperty("id").GetString()).Should().Equal("scorePoint", "scorePoint2");
        after.GetProperty("actions")[0].GetProperty("label").GetString().Should().Be("Score!");
        after.GetProperty("phases")[0].GetProperty("actions").EnumerateArray().Select(a => a.GetString()).Should().Equal("scorePoint", "scorePoint2");
        after.GetProperty("vars")[0].GetProperty("label").GetString().Should().Be("Points");

        (await PatchAsync(p, id, 2, false,
            Op("move", "/actions/@scorePoint2/label", from: "/actions/@scorePoint/label"),
            Op("remove", "/vars/@score/label"))).Ok();
        var moved = (await GetAsync(p, id)).GetProperty("content");
        moved.GetProperty("actions")[1].GetProperty("label").GetString().Should().Be("Score!");
        moved.GetProperty("actions")[0].TryGetProperty("label", out _).Should().BeFalse();
        moved.GetProperty("vars")[0].TryGetProperty("label", out _).Should().BeFalse();
    }

    [Fact]
    public async Task Patch_AFailedOpAbortsEverything()
    {
        var p = await PersonAsync("abort");
        var id = await NewGameAsync(p);

        var bad = await PatchAsync(p, id, 1, false,
            Op("replace", "/meta/description", "changed"),
            Op("replace", "/actions/@noSuchAction/label", "x"));
        bad.Fails("invalid_input");
        bad.Body.GetProperty("message").GetString().Should().Contain("Operation 1");

        var failedTest = await PatchAsync(p, id, 1, false,
            Op("replace", "/meta/description", "changed"),
            Op("test", "/meta/minPlayers", 3));
        failedTest.Fails("invalid_input");
        failedTest.Body.GetProperty("message").GetString().Should().Contain("Operation 1");

        var after = await GetAsync(p, id);
        after.GetProperty("revision").GetInt32().Should().Be(1);
        after.GetProperty("content").GetProperty("meta").GetProperty("description").GetString().Should().NotBe("changed");

        // A passing test does not stop the rest.
        (await PatchAsync(p, id, 1, false, Op("test", "/meta/minPlayers", 2), Op("replace", "/meta/description", "changed"))).Ok();
    }

    [Fact]
    public async Task Patch_RefusesTheBuilder_AndBadShapes()
    {
        var p = await PersonAsync("builder");
        var id = await NewGameAsync(p);
        (await PatchAsync(p, id, 1, false, Op("add", "/builder", new { workspace = "x" }))).Fails("invalid_input");
        (await PatchAsync(p, id, 1, false, Op("move", "/meta/name", from: "/builder/x"))).Fails("invalid_input");
        (await PatchAsync(p, id, 1, false, Op("replace", "", new { }))).Fails("invalid_input");
        (await PatchAsync(p, id, 1, false, Op("copy", "/meta/name", "x"))).Fails("invalid_input");
        (await PatchAsync(p, id, 1, false, Op("replace", "/meta/name"))).Fails("invalid_input");
        (await PatchAsync(p, id, 1, false, Op("replace", "meta/name", "x"))).Fails("invalid_input");
        (await PatchAsync(p, id, 1, false)).Fails("invalid_input"); // no ops
        (await PatchAsync(p, id, 1, false, Enumerable.Repeat(Op("test", "/meta/minPlayers", 2), 201).ToArray())).Fails("invalid_input");
        (await GetAsync(p, id)).GetProperty("revision").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task Patch_DryRun_ChecksButSavesNothing()
    {
        var p = await PersonAsync("dry");
        var id = await NewGameAsync(p);
        var r = (await PatchAsync(p, id, 1, true, Op("replace", "/actions/@scorePoint/effect", "this is not ( valid"))).Ok();
        r.Body.GetProperty("revision").GetInt32().Should().Be(1);
        r.Body.GetProperty("valid").GetBoolean().Should().BeFalse();
        var problem = r.Body.GetProperty("problems").EnumerateArray().First(x => x.GetProperty("severity").GetString() == "error");
        problem.GetProperty("path").GetString().Should().Contain("actions[0]");
        problem.GetProperty("thing").GetString().Should().Be("Score a point");

        var after = await GetAsync(p, id);
        after.GetProperty("revision").GetInt32().Should().Be(1);
        after.GetProperty("isValid").GetBoolean().Should().BeTrue();
        after.GetProperty("content").GetProperty("actions")[0].GetProperty("effect").GetString().Should().NotContain("not ( valid");

        // A dry run is not a save: it uses no save budget and writes no save units.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        (await db.McpAudit.AsNoTracking().Where(a => a.UserId == p.Id && a.Tool == "patch_game").ToListAsync()).Should().OnlyContain(a => a.Units == 0);
    }

    [Fact]
    public async Task Patch_StaleRevision_IsAConflict()
    {
        var p = await PersonAsync("patchstale");
        var id = await NewGameAsync(p);
        (await PatchAsync(p, id, 1, false, Op("replace", "/meta/description", "one"))).Ok();
        var stale = await PatchAsync(p, id, 1, false, Op("replace", "/meta/description", "two"));
        stale.Fails("conflict");
        stale.Body.GetProperty("revision").GetInt32().Should().Be(2);
        (await GetAsync(p, id)).GetProperty("content").GetProperty("meta").GetProperty("description").GetString().Should().Be("one");
    }

    [Fact]
    public async Task Patch_RequestOver64KB_IsTooLarge()
    {
        var p = await PersonAsync("bigpatch");
        var id = await NewGameAsync(p);
        (await PatchAsync(p, id, 1, false, Op("replace", "/meta/description", new string('x', 70 * 1024)))).Fails("too_large");
        // Under the patch cap but the game would pass 256 KB.
        var steps = Enumerable.Range(0, 5).Select(i => Op("add", $"/pad{i}", new string('y', 60 * 1024))).ToArray();
        (await PatchAsync(p, id, 1, false, steps)).Fails("too_large");
    }

    // ---------------------------------------------------------------- invalid saves

    [Fact]
    public async Task PrivateGame_MaySaveInvalid_WithProblemsExplained()
    {
        var p = await PersonAsync("wip");
        var id = await NewGameAsync(p);
        var r = (await PatchAsync(p, id, 1, false, Op("replace", "/actions/@scorePoint/effect", "this is not ( valid"))).Ok();
        r.Body.GetProperty("revision").GetInt32().Should().Be(2);
        r.Body.GetProperty("valid").GetBoolean().Should().BeFalse();
        r.Body.GetProperty("problems").EnumerateArray().Should().Contain(x => x.GetProperty("thing").GetString() == "Score a point");
        (await GetAsync(p, id)).GetProperty("isValid").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task PublicGame_CannotBeSavedBroken_ButCanBeSavedValid()
    {
        var p = await PersonAsync("public");
        var id = await NewGameAsync(p);
        await MakePublicAsync(p, id);

        var broken = new[] { Op("replace", "/actions/@scorePoint/effect", "this is not ( valid") };
        var refused = await PatchAsync(p, id, 1, false, broken);
        refused.Fails("conflict");
        refused.Body.GetProperty("message").GetString().Should().Contain("This game is public");
        refused.Body.GetProperty("problems").GetArrayLength().Should().BeGreaterThan(0);

        var content = JsonNode.Parse((await GetAsync(p, id)).GetProperty("content").GetRawText())!.AsObject();
        content["actions"]![0]!["effect"] = "this is not ( valid";
        (await p.CallAsync("update_game", new { game_id = id, revision = 1, content })).Fails("conflict");

        var after = await GetAsync(p, id);
        after.GetProperty("revision").GetInt32().Should().Be(1);
        after.GetProperty("isValid").GetBoolean().Should().BeTrue();

        (await PatchAsync(p, id, 1, false, Op("replace", "/meta/description", "fine"))).Ok().Body.GetProperty("revision").GetInt32().Should().Be(2);
        // A dry run of a broken change on a public game is allowed: nothing is saved.
        (await PatchAsync(p, id, 2, true, broken)).Ok().Body.GetProperty("valid").GetBoolean().Should().BeFalse();
    }

    // ---------------------------------------------------------------- delete_game

    [Fact]
    public async Task Delete_Rules()
    {
        var p = await PersonAsync("deleter");
        var id = await NewGameAsync(p, "Doomed");

        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "doomed" })).Fails("invalid_input");
        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "" })).Fails("invalid_input");
        (await GetAsync(p, id)).GetProperty("name").GetString().Should().Be("Doomed");

        await MakePublicAsync(p, id);
        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "Doomed" })).Fails("conflict");
        (await p.Session.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility = "private", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.NoContent);

        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "Doomed" })).Ok().Body.GetProperty("deleted").GetBoolean().Should().BeTrue();
        (await p.CallAsync("get_game", new { game_id = id })).Fails("not_found");
        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "Doomed" })).Fails("not_found");

        (await p.CallAsync("delete_game", new { game_id = "example-crazy-eights", confirm_name = "Crazy Eights" })).Fails("forbidden");
    }

    [Fact]
    public async Task Delete_IsRefusedWhileRoomsAreOpen()
    {
        var p = await PersonAsync("openroom");
        var id = await NewGameAsync(p, "Has a room");
        (await p.CallAsync("create_test_room", new { game_id = id })).Ok();
        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "Has a room" })).Fails("conflict");

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            foreach (var room in db.Rooms.Where(r => r.DefinitionId == id)) room.Status = RoomStatus.Closed;
            await db.SaveChangesAsync();
        }
        (await p.CallAsync("delete_game", new { game_id = id, confirm_name = "Has a room" })).Ok();
    }

    // ---------------------------------------------------------------- validate, parse, format

    [Fact]
    public async Task Validate_SavedAndUnsaved()
    {
        var p = await PersonAsync("validate");
        var id = await NewGameAsync(p);
        var ok = (await p.CallAsync("validate_game", new { game_id = id })).Ok();
        ok.Body.GetProperty("valid").GetBoolean().Should().BeTrue();
        ok.Body.GetProperty("problems").GetArrayLength().Should().Be(0);

        var content = JsonNode.Parse((await GetAsync(p, id)).GetProperty("content").GetRawText())!.AsObject();
        content["actions"]![0]!["effect"] = "this is not ( valid";
        var bad = (await p.CallAsync("validate_game", new { content })).Ok();
        bad.Body.GetProperty("valid").GetBoolean().Should().BeFalse();
        var problem = bad.Body.GetProperty("problems")[0];
        problem.GetProperty("severity").GetString().Should().Be("error");
        problem.GetProperty("thing").GetString().Should().Be("Score a point");
        problem.GetProperty("message").GetString().Should().NotBeNullOrEmpty();

        (await p.CallAsync("validate_game", new { game_id = id, content })).Fails("invalid_input");
        (await p.CallAsync("validate_game")).Fails("invalid_input");
        (await p.CallAsync("validate_game", new { content = "nope" })).Fails("invalid_input");

        var huge = JsonNode.Parse(content.ToJsonString())!.AsObject();
        huge["padding"] = new string('x', 260 * 1024);
        (await p.CallAsync("validate_game", new { content = huge })).Fails("too_large");
    }

    [Fact]
    public async Task Validate_ChecksOptionsAndExpansionsToo()
    {
        var p = await PersonAsync("validate-exp");
        var id = await NewGameAsync(p);
        (await p.CallAsync("validate_game", new { game_id = id, options = new { }, expansions = new[] { "nope" } })).Fails("not_found");
        (await p.CallAsync("validate_game", new { game_id = id, options = new { } })).Ok();
    }

    [Fact]
    public async Task ParseAndFormat_RoundTrip()
    {
        var p = await PersonAsync("parser");
        var parsed = (await p.CallAsync("parse_rule_text", new { text = "me.score + 1", kind = "expr" })).Ok();
        parsed.Body.GetProperty("problems").GetArrayLength().Should().Be(0);
        var formatted = (await p.CallAsync("format_rule", new { node = parsed.Body.GetProperty("node"), kind = "expr" })).Ok();
        formatted.Body.GetProperty("text").GetString().Should().Be("me.score + 1");

        var bad = (await p.CallAsync("parse_rule_text", new { text = "me.score +", kind = "expr" })).Ok();
        bad.Body.GetProperty("problems")[0].GetProperty("severity").GetString().Should().Be("error");

        (await p.CallAsync("parse_rule_text", new { text = "x", kind = "other" })).Fails("invalid_input");
        (await p.CallAsync("parse_rule_text", new { text = new string('x', 17 * 1024), kind = "script" })).Fails("too_large");
        (await p.CallAsync("format_rule", new { node = new { nonsense = true }, kind = "expr" })).Fails("invalid_input");
    }

    // ---------------------------------------------------------------- simulate, preview, test room

    [Fact]
    public async Task Simulate_ReportsAndHidesTheFirstLogUnlessAsked()
    {
        var p = await PersonAsync("sim");
        var id = await NewGameAsync(p);
        var r = (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 10 })).Ok();
        r.Body.GetProperty("games").GetInt32().Should().Be(10);
        r.Body.GetProperty("completed").GetInt32().Should().Be(10);
        r.Body.GetProperty("deadEnds").GetInt32().Should().Be(0);
        r.Body.TryGetProperty("firstGameLog", out var hidden).Should().BeFalse(hidden.ToString());
        r.Body.GetProperty("winsBySeat").GetArrayLength().Should().Be(2);

        var withLog = (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 2, first_game_log = true })).Ok();
        withLog.Body.TryGetProperty("firstGameLog", out var log).Should().BeTrue();
        log.ValueKind.Should().Be(JsonValueKind.Array);

        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 0 })).Fails("invalid_input");
        (await p.CallAsync("simulate_games", new { game_id = id, players = 2, games = 201 })).Fails("invalid_input");
        (await p.CallAsync("simulate_games", new { game_id = id, players = 9, games = 5 })).Fails("invalid_input");

        var content = (await GetAsync(p, id)).GetProperty("content");
        (await p.CallAsync("simulate_games", new { content, players = 2, games = 3 })).Ok();
    }

    [Fact]
    public async Task Preview_ReturnsViewsOnlyForTheSeatsAsked()
    {
        var p = await PersonAsync("preview");
        var id = await NewGameAsync(p);
        var action = new { seat = 0, action = new { type = "scorePoint", @params = new { } } };

        var r = (await p.CallAsync("preview_actions", new { game_id = id, players = 2, seed = 7, actions = new[] { action } })).Ok().Body;
        r.GetProperty("applied").GetInt32().Should().Be(1);
        r.GetProperty("views").EnumerateObject().Select(v => v.Name).Should().Equal("0");
        r.GetProperty("log").ValueKind.Should().Be(JsonValueKind.Array);
        r.TryGetProperty("explain", out _).Should().BeTrue();
        r.TryGetProperty("trace", out _).Should().BeFalse();

        var both = (await p.CallAsync("preview_actions", new { game_id = id, players = 2, seats = new[] { 0, 1 }, include = new[] { "views", "trace" } })).Ok().Body;
        both.GetProperty("views").EnumerateObject().Select(v => v.Name).Should().BeEquivalentTo("0", "1");
        both.TryGetProperty("explain", out _).Should().BeFalse();
        both.TryGetProperty("log", out _).Should().BeFalse();
        both.TryGetProperty("trace", out _).Should().BeTrue();

        (await p.CallAsync("preview_actions", new { game_id = id, include = new[] { "everything" } })).Fails("invalid_input");
        var tooMany = Enumerable.Repeat(action, 501).ToArray();
        (await p.CallAsync("preview_actions", new { game_id = id, actions = tooMany })).Fails("invalid_input");
        (await p.CallAsync("preview_actions", new { game_id = id, view_seat = 5 })).Fails("invalid_input");
    }

    [Fact]
    public async Task TestRoom_ReturnsJoinCode_AndTheRoomKnowsItsGame()
    {
        var p = await PersonAsync("room");
        var id = await NewGameAsync(p, "Room game");
        var r = (await p.CallAsync("create_test_room", new { game_id = id })).Ok().Body;
        var code = r.GetProperty("joinCode").GetString()!;
        code.Should().HaveLength(6);
        r.GetProperty("joinUrl").GetString().Should().EndWith($"/join/{code}").And.StartWith("https://");
        var roomId = r.GetProperty("roomId").GetString();

        using var scope = factory.Services.CreateScope();
        var room = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.AsNoTracking().SingleAsync(x => x.Id == roomId);
        room.DefinitionId.Should().Be(id);
        room.HostId.Should().Be(p.Id);
        room.GameId.Should().Be("custom");

        (await p.CallAsync("create_test_room", new { game_id = id, expansions = new[] { "nope" } })).Fails("not_found");
    }

    [Fact]
    public async Task TestRoom_ForAPublicGameOfSomeoneElse_IsAllowed_ForAnExample_Too()
    {
        var owner = await PersonAsync("room-owner");
        var other = await PersonAsync("room-other");
        var id = await NewGameAsync(owner);
        await MakePublicAsync(owner, id);
        (await other.CallAsync("create_test_room", new { game_id = id })).Ok();
        (await other.CallAsync("create_test_room", new { game_id = "example-crazy-eights" })).Ok();
    }
}
