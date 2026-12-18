using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Identity;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Meepliton.Engine;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

public class DesignerEndpointTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private sealed record Person(HttpClient Client, string Id, string Email);

    private async Task<Person> UserAsync(string name, bool admin = false)
    {
        var email = $"{name}-{Guid.NewGuid():N}@test.com";
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, email, name);
        if (admin)
        {
            var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>();
            if (!await roles.RoleExistsAsync("Admin")) await roles.CreateAsync(new IdentityRole("Admin"));
            (await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>().AddToRoleAsync(user, "Admin"))
                .Succeeded.Should().BeTrue();
        }
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return new Person(client, user.Id, email);
    }

    private static async Task<JsonElement> Json(HttpResponseMessage res) => await res.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<string> CreateAsync(Person p, string? name = null, string? templateId = null)
    {
        var res = await p.Client.PostAsJsonAsync("/api/designer/definitions", new { name, templateId });
        res.StatusCode.Should().Be(HttpStatusCode.Created, await res.Content.ReadAsStringAsync());
        return (await Json(res)).GetProperty("id").GetString()!;
    }

    private static async Task<JsonElement> GetAsync(Person p, string id) =>
        await Json(await p.Client.GetAsync($"/api/designer/definitions/{id}"));

    private static async Task ShareAsync(Person owner, string id, string visibility = "public", bool allowCopy = false) =>
        (await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility, allowCopy }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

    private static async Task AddMemberAsync(Person owner, string id, Person member, string role) =>
        (await owner.Client.PostAsJsonAsync($"/api/designer/definitions/{id}/members", new { email = member.Email, role }))
            .StatusCode.Should().Be(HttpStatusCode.OK);

    private static Task<HttpResponseMessage> PutAsync(Person p, string id, JsonElement content, int revision) =>
        p.Client.PutAsJsonAsync($"/api/designer/definitions/{id}", new { content, revision });

    private static byte[] Png(int size = 64) => TestImages.Png(size);

    private static async Task<HttpResponseMessage> ReplaceAsync(Person p, string id, string assetId, byte[] data)
    {
        var form = new MultipartFormDataContent
        {
            { new ByteArrayContent(data) { Headers = { ContentType = new MediaTypeHeaderValue("image/png") } }, "file", "x.png" },
        };
        return await p.Client.PutAsync($"/api/designer/definitions/{id}/assets/{assetId}", form);
    }

    private static Task<HttpResponseMessage> UploadAsync(Person p, string id, string name, byte[] data, string fileName = "x.png")
    {
        var form = new MultipartFormDataContent
        {
            { new StringContent(name), "name" },
            { new ByteArrayContent(data) { Headers = { ContentType = new MediaTypeHeaderValue("image/png") } }, "file", fileName },
        };
        return p.Client.PostAsync($"/api/designer/definitions/{id}/assets", form);
    }

    // ---------------------------------------------------------------- basics

    [Fact]
    public async Task Unauthenticated_IsRejected()
    {
        var anon = factory.CreateClient();
        (await anon.GetAsync("/api/designer/definitions")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anon.GetAsync("/api/designer/catalog")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anon.GetAsync("/api/assets/x")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Catalog_ListsFunctionsAndCommands()
    {
        var u = await UserAsync("cat");
        var body = await Json(await u.Client.GetAsync("/api/designer/catalog"));
        body.GetProperty("functions").GetArrayLength().Should().BeGreaterThan(10);
        body.GetProperty("commands").EnumerateArray().Select(c => c.GetProperty("name").GetString()).Should().Contain("move");
    }

    [Fact]
    public async Task List_IncludesSeededExamples_WithMetadata()
    {
        var u = await UserAsync("lister");
        var list = await Json(await u.Client.GetAsync("/api/designer/definitions"));
        var ce = list.EnumerateArray().Single(d => d.GetProperty("id").GetString() == "example-crazy-eights");
        ce.GetProperty("isExample").GetBoolean().Should().BeTrue();
        ce.GetProperty("isValid").GetBoolean().Should().BeTrue();
        ce.GetProperty("isMine").GetBoolean().Should().BeFalse();
        ce.GetProperty("visibility").GetString().Should().Be("public");
        ce.GetProperty("allowCopy").GetBoolean().Should().BeTrue();
        ce.GetProperty("myRole").GetString().Should().Be("viewer");
        ce.GetProperty("ownerName").GetString().Should().NotBeNullOrEmpty();
        ce.GetProperty("minPlayers").GetInt32().Should().Be(2);
        ce.TryGetProperty("updatedAt", out _).Should().BeTrue();
        list.EnumerateArray().Select(d => d.GetProperty("id").GetString()).Should().Contain("example-euchre");
    }

    [Fact]
    public async Task Create_Blank_ValidatesCleanlyAndIsPrivateToOwner()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner, "My Race");
        var d = await GetAsync(owner, id);

        d.GetProperty("name").GetString().Should().Be("My Race");
        d.GetProperty("revision").GetInt32().Should().Be(1);
        d.GetProperty("isMine").GetBoolean().Should().BeTrue();
        d.GetProperty("isExample").GetBoolean().Should().BeFalse();
        d.GetProperty("visibility").GetString().Should().Be("private");
        d.GetProperty("allowCopy").GetBoolean().Should().BeFalse();
        d.GetProperty("myRole").GetString().Should().Be("owner");
        d.GetProperty("content").GetProperty("meta").GetProperty("name").GetString().Should().Be("My Race");
        // a new game is written as the engine writes today, so it never passes through the upgrade
        d.GetProperty("content").GetProperty("schemaVersion").GetInt32().Should().Be(GameEngine.SchemaVersion);

        var check = await Json(await owner.Client.PostAsJsonAsync("/api/designer/validate", new { content = d.GetProperty("content") }));
        check.GetProperty("diagnostics").GetArrayLength().Should().Be(0, check.GetProperty("diagnostics").GetRawText());
        check.GetProperty("normalized").ValueKind.Should().Be(JsonValueKind.Object);

        var list = await Json(await owner.Client.GetAsync("/api/designer/definitions"));
        var mine = list.EnumerateArray().Single(x => x.GetProperty("id").GetString() == id);
        mine.GetProperty("isValid").GetBoolean().Should().BeTrue();
        mine.GetProperty("isMine").GetBoolean().Should().BeTrue();
    }

    [Fact]
    public async Task Create_WithNoBody_UsesDefaultName()
    {
        var u = await UserAsync("nobody");
        var res = await u.Client.PostAsync("/api/designer/definitions", null);
        res.StatusCode.Should().Be(HttpStatusCode.Created);
        var id = (await Json(res)).GetProperty("id").GetString()!;
        (await GetAsync(u, id)).GetProperty("name").GetString().Should().Be("Untitled game");
    }

    [Fact]
    public async Task Create_CopyOfExample_IsPrivateAndOwned()
    {
        var u = await UserAsync("copier");
        var id = await CreateAsync(u, "My Eights", "example-crazy-eights");
        var d = await GetAsync(u, id);
        d.GetProperty("name").GetString().Should().Be("My Eights");
        d.GetProperty("visibility").GetString().Should().Be("private");
        d.GetProperty("isExample").GetBoolean().Should().BeFalse();
        d.GetProperty("isValid").GetBoolean().Should().BeTrue();
        d.GetProperty("content").GetProperty("meta").GetProperty("name").GetString().Should().Be("My Eights");
        d.GetProperty("content").GetProperty("actions").GetArrayLength().Should().BeGreaterThan(2);
    }

    [Fact]
    public async Task Builder_Metadata_IsSavedReturnedAndCopiedVerbatim_AndOversizeIsRejected()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner, "Builder game");
        var content = JsonNode.Parse((await GetAsync(owner, id)).GetProperty("content").GetRawText())!.AsObject();
        var meta = """{ "v": 1, "blocks": [ { "id": "b1", "kind": "mech.deal", "sig": "5e1c90aa" } ] }""";
        content["builder"] = JsonNode.Parse(meta);
        var put = await PutAsync(owner, id, JsonSerializer.SerializeToElement(content), 1);
        put.StatusCode.Should().Be(HttpStatusCode.OK, await put.Content.ReadAsStringAsync());

        var saved = await GetAsync(owner, id);
        saved.GetProperty("isValid").GetBoolean().Should().BeTrue();
        JsonNode.DeepEquals(JsonNode.Parse(saved.GetProperty("content").GetProperty("builder").GetRawText()), JsonNode.Parse(meta)).Should().BeTrue();

        var copyId = await CreateAsync(owner, templateId: id);
        var copy = await GetAsync(owner, copyId);
        JsonNode.DeepEquals(JsonNode.Parse(copy.GetProperty("content").GetProperty("builder").GetRawText()), JsonNode.Parse(meta)).Should().BeTrue();

        content["builder"] = new JsonObject { ["blob"] = new string('x', 130 * 1024) };
        var big = await PutAsync(owner, id, JsonSerializer.SerializeToElement(content), 2);
        var after = await GetAsync(owner, id);
        after.GetProperty("isValid").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task Create_Copy_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var tester = await UserAsync("tester");
        var id = await CreateAsync(owner, "Template");

        // private: invisible to others
        (await other.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = id })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await other.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = "nope" })).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // tester member without allowCopy: may see, may not copy
        await AddMemberAsync(owner, id, tester, "tester");
        (await tester.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = id })).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // public without allowCopy: viewers may not copy
        await ShareAsync(owner, id, "public", allowCopy: false);
        (await other.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = id })).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // the owner may always copy their own; with allowCopy, anyone may
        (await owner.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = id })).StatusCode.Should().Be(HttpStatusCode.Created);
        await ShareAsync(owner, id, "public", allowCopy: true);
        var res = await other.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = id });
        res.StatusCode.Should().Be(HttpStatusCode.Created);
        var copyId = (await Json(res)).GetProperty("id").GetString()!;
        var copy = await GetAsync(other, copyId);
        copy.GetProperty("isMine").GetBoolean().Should().BeTrue();
        copy.GetProperty("visibility").GetString().Should().Be("private");
        copy.GetProperty("allowCopy").GetBoolean().Should().BeFalse();
        copy.GetProperty("name").GetString().Should().Be("Template (copy)");
    }

    [Fact]
    public async Task Copy_DuplicatesAssets_AndRewritesIdsInTheCopy()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var id = await CreateAsync(owner, "Art game");

        var up = await UploadAsync(owner, id, "red-disc", Png(200));
        up.StatusCode.Should().Be(HttpStatusCode.Created);
        var assetId = (await Json(up)).GetProperty("id").GetString()!;

        var content = JsonNode.Parse((await GetAsync(owner, id)).GetProperty("content").GetRawText())!;
        content["assets"] = new JsonArray(new JsonObject { ["name"] = "red-disc", ["id"] = assetId });
        var put = await PutAsync(owner, id, JsonSerializer.SerializeToElement(content), 1);
        put.StatusCode.Should().Be(HttpStatusCode.OK);
        (await Json(put)).GetProperty("diagnostics").EnumerateArray().Any(d => d.GetProperty("severity").GetString() == "error").Should().BeFalse();

        await ShareAsync(owner, id, "public", allowCopy: true);
        var copyId = await CreateAsync(other, null, id);

        var copyAssets = await Json(await other.Client.GetAsync($"/api/designer/definitions/{copyId}/assets"));
        copyAssets.GetArrayLength().Should().Be(1);
        var copied = copyAssets[0];
        copied.GetProperty("name").GetString().Should().Be("red-disc");
        copied.GetProperty("id").GetString().Should().NotBe(assetId);

        var copyContent = (await GetAsync(other, copyId)).GetProperty("content");
        copyContent.GetProperty("assets")[0].GetProperty("id").GetString().Should().Be(copied.GetProperty("id").GetString());

        // original untouched; copy's bytes are served
        (await Json(await owner.Client.GetAsync($"/api/designer/definitions/{id}/assets")))[0].GetProperty("id").GetString().Should().Be(assetId);
        var bytes = await other.Client.GetByteArrayAsync($"/api/assets/{copied.GetProperty("id").GetString()}");
        bytes.Length.Should().Be(200);
    }

    // ---------------------------------------------------------------- get / put

    [Fact]
    public async Task Get_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var tester = await UserAsync("tester");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateAsync(owner, "Secret");
        await AddMemberAsync(owner, id, editor, "editor");
        await AddMemberAsync(owner, id, tester, "tester");

        (await GetAsync(owner, id)).GetProperty("myRole").GetString().Should().Be("owner");
        (await GetAsync(editor, id)).GetProperty("myRole").GetString().Should().Be("editor");
        (await GetAsync(tester, id)).GetProperty("myRole").GetString().Should().Be("tester");
        (await GetAsync(admin, id)).GetProperty("myRole").GetString().Should().Be("viewer");
        (await other.Client.GetAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await other.Client.GetAsync("/api/designer/definitions/missing")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        await ShareAsync(owner, id);
        var asViewer = await GetAsync(other, id);
        asViewer.GetProperty("myRole").GetString().Should().Be("viewer");
        asViewer.GetProperty("isMine").GetBoolean().Should().BeFalse();
        asViewer.GetProperty("ownerName").GetString().Should().Be("owner");
    }

    [Fact]
    public async Task List_VisibilityRules()
    {
        var owner = await UserAsync("owner");
        var member = await UserAsync("member");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);
        var priv = await CreateAsync(owner, "Priv");
        var pub = await CreateAsync(owner, "Pub");
        await ShareAsync(owner, pub);
        await AddMemberAsync(owner, priv, member, "tester");

        static IEnumerable<string> Ids(JsonElement list) => list.EnumerateArray().Select(d => d.GetProperty("id").GetString()!);
        Ids(await Json(await owner.Client.GetAsync("/api/designer/definitions"))).Should().Contain([priv, pub]);
        var memberList = await Json(await member.Client.GetAsync("/api/designer/definitions"));
        Ids(memberList).Should().Contain([priv, pub]);
        memberList.EnumerateArray().Single(d => d.GetProperty("id").GetString() == priv).GetProperty("myRole").GetString().Should().Be("tester");
        var otherIds = Ids(await Json(await other.Client.GetAsync("/api/designer/definitions"))).ToList();
        otherIds.Should().Contain(pub).And.NotContain(priv);
        Ids(await Json(await admin.Client.GetAsync("/api/designer/definitions"))).Should().NotContain(priv);
        Ids(await Json(await admin.Client.GetAsync("/api/designer/definitions?all=true"))).Should().Contain(priv);
        Ids(await Json(await other.Client.GetAsync("/api/designer/definitions?all=true"))).Should().NotContain(priv);
    }

    [Fact]
    public async Task Put_HappyPath_BumpsRevisionAndRefreshesMetadata()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        var content = JsonNode.Parse((await GetAsync(owner, id)).GetProperty("content").GetRawText())!;
        content["meta"]!["name"] = "Renamed";
        content["meta"]!["description"] = "New text";
        content["meta"]!["minPlayers"] = 2;
        content["meta"]!["maxPlayers"] = 3;

        var res = await PutAsync(owner, id, JsonSerializer.SerializeToElement(content), 1);
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await Json(res);
        body.GetProperty("revision").GetInt32().Should().Be(2);
        body.GetProperty("diagnostics").GetArrayLength().Should().Be(0);

        var d = await GetAsync(owner, id);
        d.GetProperty("name").GetString().Should().Be("Renamed");
        d.GetProperty("description").GetString().Should().Be("New text");
        d.GetProperty("revision").GetInt32().Should().Be(2);
        var row = (await Json(await owner.Client.GetAsync("/api/designer/definitions"))).EnumerateArray().Single(x => x.GetProperty("id").GetString() == id);
        row.GetProperty("maxPlayers").GetInt32().Should().Be(3);
    }

    [Fact]
    public async Task Put_StaleRevision_Returns409AndChangesNothing()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner, "Keep");
        var content = (await GetAsync(owner, id)).GetProperty("content");
        (await PutAsync(owner, id, content, 1)).StatusCode.Should().Be(HttpStatusCode.OK);

        var node = JsonNode.Parse(content.GetRawText())!;
        node["meta"]!["name"] = "Stale write";
        var stale = await PutAsync(owner, id, JsonSerializer.SerializeToElement(node), 1);
        stale.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Json(stale)).GetProperty("revision").GetInt32().Should().Be(2);
        (await GetAsync(owner, id)).GetProperty("name").GetString().Should().Be("Keep");
    }

    [Fact]
    public async Task Put_InvalidContent_SavesAndReportsDiagnostics_AndPublicGameStaysPublicButInvalid()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var id = await CreateAsync(owner, "Going bad");
        await ShareAsync(owner, id);

        var node = JsonNode.Parse((await GetAsync(owner, id)).GetProperty("content").GetRawText())!;
        node["actions"]![0]!["effect"] = "me.score += ;";   // syntax error
        node["meta"]!["name"] = "Broken draft";
        var res = await PutAsync(owner, id, JsonSerializer.SerializeToElement(node), 1);
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var diags = (await Json(res)).GetProperty("diagnostics");
        diags.EnumerateArray().Should().Contain(d => d.GetProperty("severity").GetString() == "error");

        var row = (await Json(await other.Client.GetAsync("/api/designer/definitions"))).EnumerateArray().Single(x => x.GetProperty("id").GetString() == id);
        row.GetProperty("isValid").GetBoolean().Should().BeFalse();
        row.GetProperty("visibility").GetString().Should().Be("public");
        row.GetProperty("name").GetString().Should().Be("Broken draft");
        (await GetAsync(owner, id)).GetProperty("content").GetProperty("actions")[0].GetProperty("effect").GetString().Should().Be("me.score += ;");

        // it cannot be played while broken
        var play = await other.Client.PostAsync($"/api/designer/definitions/{id}/play", null);
        play.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Json(play)).GetProperty("diagnostics").GetArrayLength().Should().BeGreaterThan(0);
    }

    [Fact]
    public async Task Put_NonObjectContent_IsBadRequest()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        var res = await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{id}", new { content = "text", revision = 1 });
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Put_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var tester = await UserAsync("tester");
        var viewer = await UserAsync("viewer");
        var stranger = await UserAsync("stranger");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateAsync(owner, "Edit me");
        await AddMemberAsync(owner, id, editor, "editor");
        await AddMemberAsync(owner, id, tester, "tester");
        var content = (await GetAsync(owner, id)).GetProperty("content");

        (await PutAsync(stranger, id, content, 1)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await PutAsync(tester, id, content, 1)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await PutAsync(admin, id, content, 1)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await PutAsync(editor, id, content, 1)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await PutAsync(owner, id, content, 2)).StatusCode.Should().Be(HttpStatusCode.OK);

        await ShareAsync(owner, id);
        (await PutAsync(viewer, id, content, 3)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // examples are read-only for everyone, admins included
        var ex = (await GetAsync(admin, "example-crazy-eights")).GetProperty("content");
        (await PutAsync(admin, "example-crazy-eights", ex, 1)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Put_BodyOver256KB_Returns413()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        var node = JsonNode.Parse((await GetAsync(owner, id)).GetProperty("content").GetRawText())!;
        node["meta"]!["description"] = new string('x', 300 * 1024);
        var res = await PutAsync(owner, id, JsonSerializer.SerializeToElement(node), 1);
        res.StatusCode.Should().Be(HttpStatusCode.RequestEntityTooLarge);
    }

    // ---------------------------------------------------------------- delete

    [Fact]
    public async Task Delete_PermissionMatrix_AndCascade()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);

        var id = await CreateAsync(owner, "Doomed");
        await AddMemberAsync(owner, id, editor, "editor");
        (await UploadAsync(owner, id, "pic", Png())).StatusCode.Should().Be(HttpStatusCode.Created);

        (await other.Client.DeleteAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await editor.Client.DeleteAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await owner.Client.DeleteAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await owner.Client.GetAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            (await db.GameAssets.CountAsync(a => a.DefinitionId == id)).Should().Be(0);
            (await db.GameDefinitionMembers.CountAsync(m => m.DefinitionId == id)).Should().Be(0);
        }

        // admin may delete someone else's private game
        var id2 = await CreateAsync(owner, "Moderated");
        (await admin.Client.DeleteAsync($"/api/designer/definitions/{id2}")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        // examples cannot be deleted, not even by admins
        (await admin.Client.DeleteAsync("/api/designer/definitions/example-euchre")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    // ---------------------------------------------------------------- language tools

    [Fact]
    public async Task Validate_Parse_Format_HappyPathsAndErrors()
    {
        var u = await UserAsync("tools");

        var bad = await Json(await u.Client.PostAsJsonAsync("/api/designer/validate", new { content = new { schemaVersion = 1 } }));
        bad.GetProperty("normalized").ValueKind.Should().Be(JsonValueKind.Null);
        bad.GetProperty("diagnostics").GetArrayLength().Should().BeGreaterThan(0);

        var parsed = await Json(await u.Client.PostAsJsonAsync("/api/designer/parse", new { text = "count(me.hand) > 0", kind = "expr" }));
        parsed.GetProperty("node").GetProperty("op").GetString().Should().Be("binary");
        parsed.GetProperty("diagnostics").GetArrayLength().Should().Be(0);

        var broken = await Json(await u.Client.PostAsJsonAsync("/api/designer/parse", new { text = "1 +", kind = "expr" }));
        broken.GetProperty("node").ValueKind.Should().Be(JsonValueKind.Null);
        broken.GetProperty("diagnostics")[0].GetProperty("severity").GetString().Should().Be("error");

        var text = await Json(await u.Client.PostAsJsonAsync("/api/designer/format", new { node = parsed.GetProperty("node"), kind = "expr" }));
        text.GetProperty("text").GetString().Should().Be("count(me.hand) > 0");

        (await u.Client.PostAsJsonAsync("/api/designer/parse", new { text = "1", kind = "bogus" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await u.Client.PostAsJsonAsync("/api/designer/format", new { node = new { op = "nonsense" }, kind = "expr" })).StatusCode
            .Should().BeOneOf(HttpStatusCode.BadRequest, HttpStatusCode.OK);
    }

    [Fact]
    public async Task Simulate_HappyPath_AndValidation()
    {
        var u = await UserAsync("sim");
        var content = (await GetAsync(u, await CreateAsync(u, null, "example-crazy-eights"))).GetProperty("content");

        var ok = await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content, players = 3, games = 5 });
        ok.StatusCode.Should().Be(HttpStatusCode.OK);
        var report = await Json(ok);
        report.GetProperty("games").GetInt32().Should().Be(5);
        report.GetProperty("completed").GetInt32().Should().Be(5);
        report.GetProperty("winsBySeat").GetArrayLength().Should().Be(3);
        report.TryGetProperty("averageActions", out _).Should().BeTrue();
        report.TryGetProperty("sampleLog", out _).Should().BeTrue();

        (await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content, players = 3, games = 201 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content, players = 3, games = 0 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content, players = 9, games = 2 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content, players = 1, games = 2 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var invalid = await u.Client.PostAsJsonAsync("/api/designer/simulate", new { content = new { schemaVersion = 1 }, players = 2, games = 2 });
        invalid.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Json(invalid)).GetProperty("diagnostics").GetArrayLength().Should().BeGreaterThan(0);
    }

    // ---------------------------------------------------------------- play

    [Fact]
    public async Task Play_CreatesCustomRoomCarryingTheNormalizedDefinition()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner, "Playable");
        var res = await owner.Client.PostAsync($"/api/designer/definitions/{id}/play", null);
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await Json(res);
        var roomId = body.GetProperty("roomId").GetString()!;
        body.GetProperty("joinCode").GetString().Should().MatchRegex("^[A-HJ-NP-Z2-9]{6}$");

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var room = await db.Rooms.FindAsync(roomId);
        room!.GameId.Should().Be("custom");
        room.HostId.Should().Be(owner.Id);
        var options = room.GameOptions!.RootElement;
        options.GetProperty("definitionId").GetString().Should().Be(id);
        var def = options.GetProperty("definition");
        def.GetProperty("meta").GetProperty("name").GetString().Should().Be("Playable");
        // normalized: text rule slots are AST arrays
        def.GetProperty("actions")[0].GetProperty("effect").ValueKind.Should().Be(JsonValueKind.Array);
        GameEngine.Validate(def).IsValid.Should().BeTrue();
    }

    [Fact]
    public async Task Play_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var tester = await UserAsync("tester");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateAsync(owner, "Beta");
        await AddMemberAsync(owner, id, editor, "editor");
        await AddMemberAsync(owner, id, tester, "tester");

        async Task<HttpStatusCode> Play(Person p, string gid) => (await p.Client.PostAsync($"/api/designer/definitions/{gid}/play", null)).StatusCode;
        (await Play(owner, id)).Should().Be(HttpStatusCode.OK);
        (await Play(editor, id)).Should().Be(HttpStatusCode.OK);
        (await Play(tester, id)).Should().Be(HttpStatusCode.OK);
        (await Play(other, id)).Should().Be(HttpStatusCode.NotFound);
        (await Play(admin, id)).Should().Be(HttpStatusCode.Forbidden);
        (await Play(other, "missing")).Should().Be(HttpStatusCode.NotFound);

        await ShareAsync(owner, id);
        (await Play(other, id)).Should().Be(HttpStatusCode.OK);
        (await Play(other, "example-euchre")).Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Play_ThenJoinAndStart_RunsThroughTheCustomModule_AndRejectsWrongPlayerCounts()
    {
        var host = await UserAsync("host");
        var guest = await UserAsync("guest");
        var id = await CreateAsync(host, "Two players");
        var play = await Json(await host.Client.PostAsync($"/api/designer/definitions/{id}/play", null));
        var roomId = play.GetProperty("roomId").GetString()!;

        // one seated player: the blank game needs 2 -> 400 from the module's ArgumentException, room stays waiting
        var tooFew = await host.Client.PostAsync($"/api/rooms/{roomId}/start", null);
        tooFew.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await tooFew.Content.ReadAsStringAsync()).Should().Contain("2-4 players");

        (await guest.Client.PostAsJsonAsync("/api/rooms/join", new { code = play.GetProperty("joinCode").GetString() })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await host.Client.PostAsync($"/api/rooms/{roomId}/start", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        var room = await Json(await guest.Client.GetAsync($"/api/rooms/{roomId}"));
        room.GetProperty("gameName").GetString().Should().Be("Two players");
        room.GetProperty("minPlayers").GetInt32().Should().Be(2);
        room.TryGetProperty("gameOptions", out _).Should().BeFalse();
        var state = room.GetProperty("gameState");
        state.GetProperty("engine").GetInt32().Should().Be(1);
        state.TryGetProperty("definition", out _).Should().BeFalse();
        state.GetProperty("legalActions").GetArrayLength().Should().BeLessThanOrEqualTo(1);
    }

    // ---------------------------------------------------------------- sharing

    [Fact]
    public async Task Sharing_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateAsync(owner, "Shared");
        await AddMemberAsync(owner, id, editor, "editor");
        string Url(string i) => $"/api/designer/definitions/{i}/sharing";

        (await other.Client.PutAsJsonAsync(Url(id), new { visibility = "public", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await editor.Client.PutAsJsonAsync(Url(id), new { visibility = "public", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await owner.Client.PutAsJsonAsync(Url(id), new { visibility = "weird", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        await ShareAsync(owner, id, "public", allowCopy: true);
        var d = await GetAsync(owner, id);
        d.GetProperty("visibility").GetString().Should().Be("public");
        d.GetProperty("allowCopy").GetBoolean().Should().BeTrue();

        // admin (not the owner) may only take it down
        (await admin.Client.PutAsJsonAsync(Url(id), new { visibility = "public", allowCopy = true })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await admin.Client.PutAsJsonAsync(Url(id), new { visibility = "private", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await GetAsync(owner, id)).GetProperty("visibility").GetString().Should().Be("private");
        (await GetAsync(owner, id)).GetProperty("allowCopy").GetBoolean().Should().BeTrue("an admin takedown leaves the owner's copy setting alone");
        (await other.Client.GetAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // examples are always public
        (await admin.Client.PutAsJsonAsync(Url("example-euchre"), new { visibility = "private", allowCopy = false })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Sharing_CannotPublishAnInvalidGame()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        var node = JsonNode.Parse((await GetAsync(owner, id)).GetProperty("content").GetRawText())!;
        node["actions"]![0]!["effect"] = "me.score += ;";
        (await PutAsync(owner, id, JsonSerializer.SerializeToElement(node), 1)).StatusCode.Should().Be(HttpStatusCode.OK);

        var res = await owner.Client.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility = "public", allowCopy = false });
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await GetAsync(owner, id)).GetProperty("visibility").GetString().Should().Be("private");
    }

    // ---------------------------------------------------------------- members

    [Fact]
    public async Task Members_AddListRemove_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var tester = await UserAsync("tester");
        var other = await UserAsync("other");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateAsync(owner, "Team game");
        string Members() => $"/api/designer/definitions/{id}/members";

        var added = await owner.Client.PostAsJsonAsync(Members(), new { email = editor.Email, role = "editor" });
        added.StatusCode.Should().Be(HttpStatusCode.OK);
        var member = await Json(added);
        member.GetProperty("userId").GetString().Should().Be(editor.Id);
        member.GetProperty("role").GetString().Should().Be("editor");
        member.GetProperty("displayName").GetString().Should().Be("editor");
        member.TryGetProperty("avatarUrl", out _).Should().BeTrue();
        (await added.Content.ReadAsStringAsync()).Should().NotContain(editor.Email, "emails are never exposed");
        await AddMemberAsync(owner, id, tester, "tester");

        // validation and conflicts
        (await owner.Client.PostAsJsonAsync(Members(), new { email = "ghost@nowhere.test", role = "tester" })).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.Client.PostAsJsonAsync(Members(), new { email = editor.Email, role = "tester" })).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await owner.Client.PostAsJsonAsync(Members(), new { email = owner.Email, role = "tester" })).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await owner.Client.PostAsJsonAsync(Members(), new { email = other.Email, role = "boss" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await owner.Client.PostAsJsonAsync(Members(), new { email = editor.Email.ToUpperInvariant(), role = "tester" })).StatusCode.Should().Be(HttpStatusCode.Conflict, "email lookup ignores case");

        // who may add
        (await editor.Client.PostAsJsonAsync(Members(), new { email = other.Email, role = "tester" })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await other.Client.PostAsJsonAsync(Members(), new { email = other.Email, role = "tester" })).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // who may list
        (await Json(await owner.Client.GetAsync(Members()))).GetArrayLength().Should().Be(2);
        (await editor.Client.GetAsync(Members())).StatusCode.Should().Be(HttpStatusCode.OK);
        (await admin.Client.GetAsync(Members())).StatusCode.Should().Be(HttpStatusCode.OK);
        (await tester.Client.GetAsync(Members())).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await other.Client.GetAsync(Members())).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // who may remove
        (await tester.Client.DeleteAsync($"{Members()}/{editor.Id}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await other.Client.DeleteAsync($"{Members()}/{editor.Id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await tester.Client.DeleteAsync($"{Members()}/{tester.Id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await owner.Client.DeleteAsync($"{Members()}/{tester.Id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.Client.DeleteAsync($"{Members()}/{editor.Id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await editor.Client.GetAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    // ---------------------------------------------------------------- assets

    [Fact]
    public async Task Assets_UploadListServeDelete_WithHeaders()
    {
        var owner = await UserAsync("owner");
        var other = await UserAsync("other");
        var id = await CreateAsync(owner);
        var data = Png(300);

        var up = await UploadAsync(owner, id, "board-art", data);
        up.StatusCode.Should().Be(HttpStatusCode.Created);
        var meta = await Json(up);
        meta.GetProperty("name").GetString().Should().Be("board-art");
        meta.GetProperty("contentType").GetString().Should().Be("image/png");
        meta.GetProperty("size").GetInt32().Should().Be(300);
        var assetId = meta.GetProperty("id").GetString()!;

        (await Json(await owner.Client.GetAsync($"/api/designer/definitions/{id}/assets"))).GetArrayLength().Should().Be(1);
        (await other.Client.GetAsync($"/api/designer/definitions/{id}/assets")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        var served = await other.Client.GetAsync($"/api/assets/{assetId}");
        served.StatusCode.Should().Be(HttpStatusCode.NotFound, "art follows the game's visibility: a stranger cannot load a private game's image");
        await ShareAsync(owner, id);
        served = await other.Client.GetAsync($"/api/assets/{assetId}");
        served.StatusCode.Should().Be(HttpStatusCode.OK, "a public game's art is visible to any signed-in user");
        served.Content.Headers.ContentType!.MediaType.Should().Be("image/png");
        served.Headers.GetValues("X-Content-Type-Options").Should().Contain("nosniff");
        served.Headers.GetValues("Content-Security-Policy").Should().Contain("sandbox");
        var cache = served.Headers.CacheControl!;
        cache.NoCache.Should().BeTrue();
        cache.Private.Should().BeTrue();
        cache.ToString().Should().NotContain("immutable");
        (await served.Content.ReadAsByteArrayAsync()).Should().Equal(data);
        (await other.Client.GetAsync("/api/assets/nope")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        await ShareAsync(owner, id, "private");

        (await other.Client.DeleteAsync($"/api/designer/definitions/{id}/assets/{assetId}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.Client.DeleteAsync($"/api/designer/definitions/{id}/assets/{assetId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await owner.Client.DeleteAsync($"/api/designer/definitions/{id}/assets/{assetId}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await owner.Client.GetAsync($"/api/assets/{assetId}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Assets_Upload_PermissionMatrix()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var tester = await UserAsync("tester");
        var viewer = await UserAsync("viewer");
        var id = await CreateAsync(owner);
        await AddMemberAsync(owner, id, editor, "editor");
        await AddMemberAsync(owner, id, tester, "tester");

        (await UploadAsync(editor, id, "by-editor", Png())).StatusCode.Should().Be(HttpStatusCode.Created);
        (await UploadAsync(tester, id, "by-tester", Png())).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await UploadAsync(viewer, id, "by-viewer", Png())).StatusCode.Should().Be(HttpStatusCode.NotFound);
        await ShareAsync(owner, id);
        (await UploadAsync(viewer, id, "by-viewer", Png())).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Assets_Sniffing_RejectsNonImagesWhateverTheirNameOrDeclaredType()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);

        var text = Encoding.UTF8.GetBytes("this is definitely not a PNG file, just text renamed");
        var res = await UploadAsync(owner, id, "fake", text, "fake.png");
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Json(res)).GetProperty("message").GetString().Should().Contain("PNG");

        var svg = Encoding.UTF8.GetBytes("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
        (await UploadAsync(owner, id, "svg", svg, "x.svg")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await UploadAsync(owner, id, "empty", [], "e.png")).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        // each supported signature is accepted and reported with the sniffed type
        (string name, byte[] bytes, string type)[] ok =
        [
            ("jpg", TestImages.Jpeg(), "image/jpeg"),
            ("gif", TestImages.Gif(), "image/gif"),
            ("webp", TestImages.WebpLossy(), "image/webp"),
            ("png", Png(), "image/png"),
        ];
        foreach (var (name, bytes, type) in ok)
        {
            var r = await UploadAsync(owner, id, name, bytes, "whatever.bin");
            r.StatusCode.Should().Be(HttpStatusCode.Created, name);
            (await Json(r)).GetProperty("contentType").GetString().Should().Be(type);
        }
        (await Json(await owner.Client.GetAsync($"/api/designer/definitions/{id}/assets"))).GetArrayLength().Should().Be(4);
    }

    [Fact]
    public async Task Assets_NameAndSizeRules()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);

        foreach (var bad in new[] { "", "Upper", "has space", "dot.png", new string('a', 41), "../x" })
            (await UploadAsync(owner, id, bad, Png())).StatusCode.Should().Be(HttpStatusCode.BadRequest, $"name '{bad}'");

        (await UploadAsync(owner, id, "a-valid_name1", Png())).StatusCode.Should().Be(HttpStatusCode.Created);
        (await UploadAsync(owner, id, "a-valid_name1", Png())).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await UploadAsync(owner, id, new string('a', 40), Png())).StatusCode.Should().Be(HttpStatusCode.Created);

        (await UploadAsync(owner, id, "exactly-3mb", Png(3 * 1024 * 1024))).StatusCode.Should().Be(HttpStatusCode.Created);
        (await UploadAsync(owner, id, "too-big", Png(3 * 1024 * 1024 + 1))).StatusCode.Should().Be(HttpStatusCode.RequestEntityTooLarge);

        // no file field at all
        var form = new MultipartFormDataContent { { new StringContent("nofile"), "name" } };
        (await owner.Client.PostAsync($"/api/designer/definitions/{id}/assets", form)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        // not a form
        (await owner.Client.PostAsJsonAsync($"/api/designer/definitions/{id}/assets", new { name = "x" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Assets_HundredAndTwentyFilesPerGame()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        for (var i = 0; i < AssetService.MaxAssetsPerGame; i++)
            (await UploadAsync(owner, id, $"img-{i}", Png(100))).StatusCode.Should().Be(HttpStatusCode.Created, $"file {i}");
        var res = await UploadAsync(owner, id, "img-120", Png(100));
        res.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Json(res)).GetProperty("message").GetString().Should().Contain("120");
    }

    [Fact]
    public async Task Assets_FortyMegabytesPerGame()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        for (var i = 0; i < 13; i++)
            (await UploadAsync(owner, id, $"big-{i}", Png(3 * 1024 * 1024))).StatusCode.Should().Be(HttpStatusCode.Created, $"file {i}");
        (await UploadAsync(owner, id, "fits", Png(1024 * 1024))).StatusCode.Should().Be(HttpStatusCode.Created);   // 40 MB exactly
        var res = await UploadAsync(owner, id, "one-more", Png(1024));
        res.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Json(res)).GetProperty("message").GetString().Should().Contain("40 MB");
    }

    [Fact]
    public async Task Assets_SizeIsReadFromTheHeader_AndTooManyPixelsAreRefused()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        (string name, byte[] bytes, int w, int h)[] cases =
        [
            ("png", TestImages.Png(64, 300, 200), 300, 200), ("gif", TestImages.Gif(7, 9), 7, 9), ("jpg", TestImages.Jpeg(640, 480), 640, 480),
            ("lossy", TestImages.WebpLossy(120, 80), 120, 80), ("lossless", TestImages.WebpLossless(4096, 17), 4096, 17),
            ("extended", TestImages.WebpExtended(33, 4096), 33, 4096),
        ];
        foreach (var (name, bytes, w, h) in cases)
        {
            var meta = await Json(await UploadAsync(owner, id, name, bytes));
            (meta.GetProperty("width").GetInt32(), meta.GetProperty("height").GetInt32()).Should().Be((w, h), name);
        }
        var list = await Json(await owner.Client.GetAsync($"/api/designer/definitions/{id}/assets"));
        list.EnumerateArray().Single(a => a.GetProperty("name").GetString() == "png").GetProperty("width").GetInt32().Should().Be(300);

        foreach (var (name, bytes) in new[] { ("wide", TestImages.Png(64, 4097, 10)), ("tall", TestImages.Png(64, 10, 4097)), ("gifbig", TestImages.Gif(5000, 5000)) })
        {
            var res = await UploadAsync(owner, id, name, bytes);
            res.StatusCode.Should().Be(HttpStatusCode.BadRequest, name);
            (await Json(res)).GetProperty("message").GetString().Should().Contain("4096");
        }
        // a PNG signature with no header after it, a JPEG that ends before its frame, a zero-sized image
        foreach (var (name, bytes) in new[] { ("trunc", TestImages.Png(12)), ("nojpeg", new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0, 4, 0, 0, 0xFF, 0xDA, 0, 2 }), ("zero", TestImages.Png(64, 0, 5)) })
            (await UploadAsync(owner, id, name, bytes)).StatusCode.Should().Be(HttpStatusCode.BadRequest, name);
    }

    [Fact]
    public async Task Assets_ReplaceKeepsIdAndName_ChangesTheValidator_AndFollowsTheSamePermissionsAndLimits()
    {
        var owner = await UserAsync("owner");
        var editor = await UserAsync("editor");
        var tester = await UserAsync("tester");
        var id = await CreateAsync(owner);
        await AddMemberAsync(owner, id, editor, "editor");
        await AddMemberAsync(owner, id, tester, "tester");
        var up = await Json(await UploadAsync(owner, id, "deck", Png(100)));
        var assetId = up.GetProperty("id").GetString()!;
        var first = await owner.Client.GetAsync($"/api/assets/{assetId}");
        var firstTag = first.Headers.ETag!.Tag;

        var replaced = await ReplaceAsync(editor, id, assetId, TestImages.Jpeg(800, 600));
        replaced.StatusCode.Should().Be(HttpStatusCode.OK);
        var meta = await Json(replaced);
        (meta.GetProperty("id").GetString(), meta.GetProperty("name").GetString(), meta.GetProperty("contentType").GetString(), meta.GetProperty("width").GetInt32())
            .Should().Be((assetId, "deck", "image/jpeg", 800));
        var second = await owner.Client.GetAsync($"/api/assets/{assetId}");
        second.Headers.ETag!.Tag.Should().NotBe(firstTag);
        second.Content.Headers.ContentType!.MediaType.Should().Be("image/jpeg");

        (await ReplaceAsync(tester, id, assetId, Png())).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await ReplaceAsync(owner, id, "nope", Png())).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await ReplaceAsync(owner, id, assetId, Encoding.UTF8.GetBytes("not an image"))).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ReplaceAsync(owner, id, assetId, TestImages.Png(64, 5000, 5))).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ReplaceAsync(owner, id, assetId, Png(3 * 1024 * 1024 + 1))).StatusCode.Should().Be(HttpStatusCode.RequestEntityTooLarge);

        // The old file's room is given back before the check: with 13 x 3 MB beside it, the image may grow to exactly the 40 MB limit but not past it.
        for (var i = 0; i < 13; i++) (await UploadAsync(owner, id, $"big-{i}", Png(3 * 1024 * 1024))).StatusCode.Should().Be(HttpStatusCode.Created);
        (await ReplaceAsync(owner, id, assetId, Png(1024 * 1024 + 1))).StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await ReplaceAsync(owner, id, assetId, Png(1024 * 1024))).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Assets_AreServedWithAStrongETag_AndAnUnchangedOneIsA304()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        var assetId = (await Json(await UploadAsync(owner, id, "board-art", Png(300)))).GetProperty("id").GetString()!;

        var first = await owner.Client.GetAsync($"/api/assets/{assetId}");
        first.StatusCode.Should().Be(HttpStatusCode.OK);
        var tag = first.Headers.ETag!;
        tag.IsWeak.Should().BeFalse();
        first.Headers.CacheControl!.NoCache.Should().BeTrue();
        first.Headers.CacheControl.Private.Should().BeTrue();
        first.Headers.GetValues("X-Content-Type-Options").Should().Contain("nosniff");

        HttpRequestMessage Conditional(string value, HttpClient? client = null)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, $"/api/assets/{assetId}");
            request.Headers.TryAddWithoutValidation("If-None-Match", value);
            return request;
        }
        var same = await owner.Client.SendAsync(Conditional(tag.Tag));
        same.StatusCode.Should().Be(HttpStatusCode.NotModified);
        same.Headers.ETag!.Tag.Should().Be(tag.Tag);
        same.Headers.GetValues("Content-Security-Policy").Should().Contain("sandbox");
        (await same.Content.ReadAsByteArrayAsync()).Should().BeEmpty();
        (await owner.Client.SendAsync(Conditional($"\"other\", {tag.Tag}"))).StatusCode.Should().Be(HttpStatusCode.NotModified);
        (await owner.Client.SendAsync(Conditional("*"))).StatusCode.Should().Be(HttpStatusCode.NotModified);
        (await owner.Client.SendAsync(Conditional("\"stale\""))).StatusCode.Should().Be(HttpStatusCode.OK);

        // a stranger cannot learn anything from a validator: same 404 as for a missing image
        var stranger = await UserAsync("stranger");
        var denied = new HttpRequestMessage(HttpMethod.Get, $"/api/assets/{assetId}");
        denied.Headers.TryAddWithoutValidation("If-None-Match", tag.Tag);
        (await stranger.Client.SendAsync(denied)).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    // ---------------------------------------------------------------- seeder and profile

    [Fact]
    public async Task Seeder_StoresShippedArt_RewritesManifestIds_AndUpdatesChangedBytes_AndCopiesCarryTheArt()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var seeder = scope.ServiceProvider.GetRequiredService<DefinitionSeeder>();
        await seeder.SeedAsync();
        await seeder.SeedAsync();   // twice: still one row per picture

        foreach (var game in new[] { "crazy-eights", "hedgerows", "ridge-lines", "honeycomb-hollow" })
        {
            var id = DefinitionSeeder.IdFor(game);
            var art = ExampleDefinitions.ArtFor(game);
            art.Should().NotBeEmpty(game);
            var rows = await db.GameAssets.AsNoTracking().Where(a => a.DefinitionId == id).ToListAsync();
            rows.Select(r => r.Name).Should().BeEquivalentTo(art.Select(a => a.Name), game);
            rows.Should().OnlyContain(r => r.Width > 0 && r.Height > 0 && r.Hash.Length == 64 && r.Size <= AssetService.MaxAssetBytes && r.OwnerId == DefinitionSeeder.ArtOwner);

            var def = await db.GameDefinitions.AsNoTracking().SingleAsync(d => d.Id == id);
            def.IsValid.Should().BeTrue(game);
            var manifest = def.Content.RootElement.GetProperty("assets").EnumerateArray().ToList();
            manifest.Should().OnlyContain(m => rows.Any(r => r.Id == m.GetProperty("id").GetString() && r.Name == m.GetProperty("name").GetString()
                && r.Width == m.GetProperty("width").GetInt32() && r.Height == m.GetProperty("height").GetInt32()));
        }

        // A changed embedded file is written over the row (simulated by damaging the stored bytes and seeding again).
        var deck = await db.GameAssets.SingleAsync(a => a.Id == DefinitionSeeder.ArtIdFor(DefinitionSeeder.IdFor("crazy-eights"), "deck"));
        var good = deck.Hash;
        (deck.Hash, deck.Data, deck.Size) = ("stale", [1, 2, 3], 3);
        await db.SaveChangesAsync();
        await seeder.SeedAsync();
        await db.Entry(deck).ReloadAsync();
        (deck.Hash, deck.Size > 1000).Should().Be((good, true));

        // A copy of an example copies its art and keeps the sheet description, pointing at its own copies.
        var person = await UserAsync("art-copier");
        var copyId = await CreateAsync(person, null, DefinitionSeeder.IdFor("hedgerows"));
        var copied = await Json(await person.Client.GetAsync($"/api/designer/definitions/{copyId}/assets"));
        copied.GetArrayLength().Should().Be(ExampleDefinitions.ArtFor("hedgerows").Count);
        copied.EnumerateArray().Should().OnlyContain(a => a.GetProperty("width").GetInt32() > 0);
        var content = (await GetAsync(person, copyId)).GetProperty("content");
        var tiles = content.GetProperty("assets").EnumerateArray().Single(a => a.GetProperty("name").GetString() == "tiles");
        tiles.GetProperty("sheet").GetProperty("cols").GetInt32().Should().Be(4);
        copied.EnumerateArray().Select(a => a.GetProperty("id").GetString()).Should().Contain(tiles.GetProperty("id").GetString());
        tiles.GetProperty("id").GetString().Should().NotStartWith("example-");
    }

    [Fact]
    public async Task Seeder_IsIdempotent_UpdatesInPlace()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var expected = ExampleDefinitions.All.Select(e => DefinitionSeeder.IdFor(e.Id)).ToList();

        var before = await db.GameDefinitions.AsNoTracking().Where(d => d.IsExample).ToListAsync();
        before.Select(d => d.Id).Should().BeEquivalentTo(expected);
        before.Should().OnlyContain(d => d.IsValid && d.OwnerId == null && d.Visibility == "public" && d.AllowCopy);

        var seeder = scope.ServiceProvider.GetRequiredService<DefinitionSeeder>();
        await seeder.SeedAsync();
        await seeder.SeedAsync();

        using var fresh = factory.Services.CreateScope();
        var db2 = fresh.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var after = await db2.GameDefinitions.AsNoTracking().Where(d => d.IsExample).ToListAsync();
        after.Should().HaveCount(expected.Count);
        after.Select(d => d.Id).Should().BeEquivalentTo(expected);
        after.Select(d => d.Revision).Should().Equal(before.OrderBy(b => after.FindIndex(a => a.Id == b.Id)).Select(b => b.Revision), "unchanged content is not rewritten");
    }

    [Fact]
    public async Task Seeder_RefreshesChangedExampleInPlace_AndRestoresTampering()
    {
        string id = DefinitionSeeder.IdFor("euchre");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var row = await db.GameDefinitions.FirstAsync(d => d.Id == id);
            row.Visibility = "private";
            row.Name = "Tampered";
            row.Content = JsonDocument.Parse("""{"meta":{"name":"Tampered"}}""");
            await db.SaveChangesAsync();
            await scope.ServiceProvider.GetRequiredService<DefinitionSeeder>().SeedAsync();
        }
        using var check = factory.Services.CreateScope();
        var after = await check.ServiceProvider.GetRequiredService<PlatformDbContext>().GameDefinitions.AsNoTracking().SingleAsync(d => d.Id == id);
        after.Name.Should().Be("Euchre");
        after.Visibility.Should().Be("public");
        after.IsValid.Should().BeTrue();
    }

    [Fact]
    public async Task Seeder_LeavesAnExampleStoredByANewerBuildAlone()
    {
        string id = DefinitionSeeder.IdFor("pig-your-way");
        var newer = "{\"schemaVersion\":" + (GameEngine.SchemaVersion + 1) + ",\"meta\":{\"name\":\"From a newer build\"}}";
        try
        {
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var row = await db.GameDefinitions.FirstAsync(d => d.Id == id);
            var revision = row.Revision;
            row.Name = "From a newer build";
            row.Content = JsonDocument.Parse(newer);
            await db.SaveChangesAsync();
            await scope.ServiceProvider.GetRequiredService<DefinitionSeeder>().SeedAsync();

            using var check = factory.Services.CreateScope();
            var after = await check.ServiceProvider.GetRequiredService<PlatformDbContext>().GameDefinitions.AsNoTracking().SingleAsync(d => d.Id == id);
            after.Name.Should().Be("From a newer build");
            after.Content.RootElement.GetRawText().Should().Be(newer);
            after.Revision.Should().Be(revision);
        }
        finally
        {
            // Put this build's example back for the other tests: a row of this build's version or older is refreshed as before.
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var row = await db.GameDefinitions.FirstAsync(d => d.Id == id);
            row.Content = JsonDocument.Parse("""{"schemaVersion":1,"meta":{"name":"Older"}}""");
            await db.SaveChangesAsync();
            await scope.ServiceProvider.GetRequiredService<DefinitionSeeder>().SeedAsync();
            (await db.GameDefinitions.AsNoTracking().SingleAsync(d => d.Id == id)).Name.Should().Be("Pig, Your Way");
        }
    }

    [Fact]
    public async Task Upgrade_ReturnsTheDefinitionInTodaysSpelling_AndProblemsWith400()
    {
        var u = await UserAsync("upgrader");
        var old = JsonNode.Parse(ExampleDefinitions.All.Single(e => e.Id == "pig").Json)!.AsObject();
        old["schemaVersion"] = 3;
        old["setup"] = "// first\nlog(str(countWhere(players, p => true)));";

        var res = await u.Client.PostAsJsonAsync("/api/designer/upgrade", new { definition = old });
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await Json(res);
        body.GetProperty("from").GetInt32().Should().Be(3);
        body.GetProperty("to").GetInt32().Should().Be(GameEngine.SchemaVersion);
        var now = body.GetProperty("definition");
        now.GetProperty("schemaVersion").GetInt32().Should().Be(GameEngine.SchemaVersion);
        now.GetProperty("setup").GetString().Should().Be("// first\nlog(str(count(players, p => true)));");
        var check = await Json(await u.Client.PostAsJsonAsync("/api/designer/validate", new { content = now }));
        check.GetProperty("diagnostics").EnumerateArray().Should().NotContain(d => d.GetProperty("severity").GetString() == "error");

        // already current: the same definition, from == to
        var again = await Json(await u.Client.PostAsJsonAsync("/api/designer/upgrade", new { definition = now }));
        again.GetProperty("from").GetInt32().Should().Be(GameEngine.SchemaVersion);
        JsonNode.DeepEquals(JsonNode.Parse(again.GetProperty("definition").GetRawText()), JsonNode.Parse(now.GetRawText())).Should().BeTrue();

        var bad = await u.Client.PostAsJsonAsync("/api/designer/upgrade", new { definition = new { schemaVersion = 99 } });
        bad.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problems = await Json(bad);
        problems.GetProperty("message").GetString().Should().NotBeNullOrEmpty();
        problems.GetProperty("diagnostics")[0].GetProperty("path").GetString().Should().Be("schemaVersion");
        (await u.Client.PostAsJsonAsync("/api/designer/upgrade", new { })).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        using var anonymous = factory.CreateClient();
        (await anonymous.PostAsJsonAsync("/api/designer/upgrade", new { definition = old })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Profile_Designed_ListsOnlyPublicValidNonExampleGames()
    {
        var owner = await UserAsync("designer");
        var viewer = await UserAsync("viewer");

        var pub = await CreateAsync(owner, "Public one");
        var priv = await CreateAsync(owner, "Private one");
        var broken = await CreateAsync(owner, "Broken one");
        await ShareAsync(owner, pub);
        await ShareAsync(owner, broken);
        var node = JsonNode.Parse((await GetAsync(owner, broken)).GetProperty("content").GetRawText())!;
        node["actions"]![0]!["effect"] = "me.score += ;";
        (await PutAsync(owner, broken, JsonSerializer.SerializeToElement(node), 1)).StatusCode.Should().Be(HttpStatusCode.OK);

        var profile = await Json(await viewer.Client.GetAsync($"/api/players/{owner.Id}"));
        var designed = profile.GetProperty("designed");
        designed.GetArrayLength().Should().Be(1);
        designed[0].GetProperty("id").GetString().Should().Be(pub);
        designed[0].GetProperty("name").GetString().Should().Be("Public one");
        designed[0].TryGetProperty("description", out _).Should().BeTrue();

        var empty = await Json(await owner.Client.GetAsync($"/api/players/{viewer.Id}"));
        empty.GetProperty("designed").GetArrayLength().Should().Be(0);
        priv.Should().NotBeNull();
    }

    // ---------------------------------------------------------------- action log

    [Fact]
    public async Task ActionLog_HidesOtherPlayersActionsInUnfinishedCustomRooms()
    {
        var host = await UserAsync("host");
        var guest = await UserAsync("guest");
        var roomId = await SeedRoomAsync("custom", RoomStatus.InProgress, host, guest);

        var log = await Json(await host.Client.GetAsync($"/api/rooms/{roomId}/action-log"));
        log.GetArrayLength().Should().Be(2);
        var mine = log.EnumerateArray().Single(e => e.GetProperty("userId").GetString() == host.Id);
        mine.GetProperty("actionJson").GetProperty("type").GetString().Should().Be("pick");
        mine.GetProperty("actionJson").GetProperty("params").GetProperty("card").GetString().Should().Be("c1");
        var theirs = log.EnumerateArray().Single(e => e.GetProperty("userId").GetString() == guest.Id);
        theirs.GetProperty("actionJson").GetRawText().Should().NotContain("c2").And.NotContain("pick");
        theirs.GetProperty("actionJson").GetProperty("redacted").GetBoolean().Should().BeTrue();
        theirs.GetProperty("displayName").GetString().Should().Be("guest");

        (await guest.Client.GetAsync($"/api/rooms/{roomId}/action-log")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task ActionLog_IsFullOnceACustomGameIsFinished_AndForBuiltInGames()
    {
        var host = await UserAsync("host");
        var guest = await UserAsync("guest");

        var finished = await SeedRoomAsync("custom", RoomStatus.Finished, host, guest);
        var log = await Json(await host.Client.GetAsync($"/api/rooms/{finished}/action-log"));
        log.EnumerateArray().Single(e => e.GetProperty("userId").GetString() == guest.Id)
            .GetProperty("actionJson").GetProperty("type").GetString().Should().Be("pick");

        var builtIn = await SeedRoomAsync("liars-dice", RoomStatus.InProgress, host, guest);
        var log2 = await Json(await host.Client.GetAsync($"/api/rooms/{builtIn}/action-log"));
        log2.EnumerateArray().Single(e => e.GetProperty("userId").GetString() == guest.Id)
            .GetProperty("actionJson").GetProperty("type").GetString().Should().Be("pick");
    }

    private async Task<string> SeedRoomAsync(string gameId, RoomStatus status, Person host, Person guest)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var room = new Room { GameId = gameId, HostId = host.Id, JoinCode = Guid.NewGuid().ToString("N")[..6].ToUpperInvariant(), Status = status };
        db.Rooms.Add(room);
        db.ActionLog.Add(new ActionLog { RoomId = room.Id, PlayerId = host.Id, StateVersion = 2, CreatedAt = DateTimeOffset.UtcNow.AddSeconds(-2),
            Action = JsonDocument.Parse("""{"type":"pick","params":{"card":"c1"}}""") });
        db.ActionLog.Add(new ActionLog { RoomId = room.Id, PlayerId = guest.Id, StateVersion = 3, CreatedAt = DateTimeOffset.UtcNow.AddSeconds(-1),
            Action = JsonDocument.Parse("""{"type":"pick","params":{"card":"c2"}}""") });
        await db.SaveChangesAsync();
        return room.Id;
    }
}
