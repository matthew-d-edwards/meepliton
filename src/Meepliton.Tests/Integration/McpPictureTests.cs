using System.Text;
using System.Text.Json.Nodes;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>The picture tools: what they accept, who may use them, and that a picture in use is not lost.</summary>
public class McpPictureTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private Task<McpPerson> PersonAsync() => McpTestUsers.CreateAsync(factory, "pictures");
    private static string B64(byte[] data) => Convert.ToBase64String(data);

    private static async Task<string> NewGameAsync(McpPerson p) =>
        (await p.CallAsync("create_game", new { name = "Pictures" })).Ok().Body.GetProperty("id").GetString()!;

    private static Task<McpReply> UploadAsync(McpPerson p, string id, int revision, string name, string data) =>
        p.CallAsync("upload_picture", new { game_id = id, revision, name, data });

    private int Rows(McpPerson p, string id)
    {
        using var scope = p.Services.CreateScope();
        return scope.ServiceProvider.GetRequiredService<PlatformDbContext>().GameAssets.Count(x => x.DefinitionId == id);
    }

    [Fact]
    public async Task Upload_NamesThePictureInTheGame_FromBase64OrADataUrl_AndIsAudited()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "cover", B64(TestImages.Png()))).Ok().Body.GetProperty("revision").GetInt32().Should().Be(2);
        // The declared type of a data URL is not believed: these are WebP bytes.
        var second = (await UploadAsync(p, id, 2, "felt", "data:image/png;base64," + B64(TestImages.WebpLossy()))).Ok();
        second.Body.GetProperty("picture").GetProperty("contentType").GetString().Should().Be("image/webp");

        var list = (await p.CallAsync("list_pictures", new { game_id = id })).Ok().Body.GetProperty("pictures");
        list.EnumerateArray().Select(x => x.GetProperty("name").GetString()).Should().Equal("cover", "felt");
        var assets = (await p.CallAsync("get_game", new { game_id = id, paths = new[] { "/assets" } })).Ok().Body.GetProperty("content").GetProperty("/assets");
        assets.GetArrayLength().Should().Be(2);

        using var scope = p.Services.CreateScope();
        var audit = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().McpAudit
            .Where(a => a.UserId == p.Id && a.Tool == "upload_picture").ToListAsync();
        audit.Should().HaveCount(2).And.OnlyContain(a => a.Outcome == "ok" && a.DefinitionId == id && a.Units == 1);
    }

    [Fact]
    public async Task Upload_RefusesWhatIsNotAPngJpegOrWebp_TooMuch_AndPathLikeNames()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        var svg = B64(Encoding.UTF8.GetBytes("<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>"));
        (await UploadAsync(p, id, 1, "a", svg)).Fails("invalid_input");
        (await UploadAsync(p, id, 1, "a", "data:image/png;base64," + svg)).Fails("invalid_input");
        (await UploadAsync(p, id, 1, "a", B64(TestImages.Gif()))).Fails("invalid_input");
        (await UploadAsync(p, id, 1, "a", "not base64 !!")).Fails("invalid_input");
        (await UploadAsync(p, id, 1, "a", "data:image/png,abc")).Fails("invalid_input");
        (await UploadAsync(p, id, 1, "a", B64(TestImages.Png(AssetService.MaxAssetBytes + 1)))).Fails("too_large");
        (await UploadAsync(p, id, 1, "a", B64(TestImages.Png(width: AssetService.MaxPixels + 1)))).Fails("invalid_input");
        foreach (var name in new[] { "../../etc/passwd", "a/b", "a\\b", "..", "A", "x.png", "", new string('a', 41) })
            (await UploadAsync(p, id, 1, name, B64(TestImages.Png()))).Fails("invalid_input");
        Rows(p, id).Should().Be(0);
        (await p.CallAsync("get_game", new { game_id = id })).Ok().Body.GetProperty("revision").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task Upload_HoldsToTheEditorsQuota_AndToTheRevision()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 7, "a", B64(TestImages.Png()))).Fails("conflict");
        Rows(p, id).Should().Be(0);
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            // As if the game's 40 MB were already used.
            db.GameAssets.Add(new GameAsset { DefinitionId = id, OwnerId = p.Id, Name = "big", ContentType = "image/png", Size = AssetService.MaxAssetBytesPerGame, Data = [1], Hash = "x" });
            await db.SaveChangesAsync();
        }
        (await UploadAsync(p, id, 1, "a", B64(TestImages.Png()))).Fails("conflict");
        Rows(p, id).Should().Be(1);
    }

    [Fact]
    public async Task AnotherPersonsGame_IsNotThere_AndAViewerCannotChangeIt()
    {
        var owner = await PersonAsync();
        var other = await PersonAsync();
        var id = await NewGameAsync(owner);
        (await UploadAsync(owner, id, 1, "back", B64(TestImages.Png()))).Ok();

        (await other.CallAsync("list_pictures", new { game_id = id })).Fails("not_found");
        (await UploadAsync(other, id, 2, "a", B64(TestImages.Png()))).Fails("not_found");
        (await other.CallAsync("rename_picture", new { game_id = id, revision = 2, name = "back", new_name = "b" })).Fails("not_found");
        (await other.CallAsync("delete_picture", new { game_id = id, revision = 2, name = "back" })).Fails("not_found");

        (await owner.Session.PostAsync($"/api/designer/definitions/{id}/members",
            System.Net.Http.Json.JsonContent.Create(new { email = other.Email, role = "tester" }))).EnsureSuccessStatusCode();
        (await UploadAsync(other, id, 2, "a", B64(TestImages.Png()))).Fails("forbidden");
        (await other.CallAsync("delete_picture", new { game_id = id, revision = 2, name = "back" })).Fails("forbidden");
        Rows(owner, id).Should().Be(1);
    }

    [Fact]
    public async Task ARenamedPictureIsFollowed_AndOneInUseIsNotDeleted()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "back", B64(TestImages.Png()))).Ok();
        (await UploadAsync(p, id, 2, "spare", B64(TestImages.Png()))).Ok();
        (await p.CallAsync("patch_game", new { game_id = id, revision = 3, ops = new[] { new { op = "add", path = "/style", value = new JsonObject { ["cardBackImage"] = "back" } } } })).Ok();

        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 4, name = "back" })).Fails("conflict");
        refused.Body.GetProperty("usedIn")[0].GetString().Should().Be("style.cardBackImage");
        (await p.CallAsync("rename_picture", new { game_id = id, revision = 4, name = "back", new_name = "spare" })).Fails("conflict");
        (await p.CallAsync("rename_picture", new { game_id = id, revision = 4, name = "back", new_name = "../x" })).Fails("invalid_input");

        (await p.CallAsync("rename_picture", new { game_id = id, revision = 4, name = "back", new_name = "rear" })).Ok();
        var style = (await p.CallAsync("get_game", new { game_id = id, paths = new[] { "/style/cardBackImage" } })).Ok().Body;
        style.GetProperty("content").GetProperty("/style/cardBackImage").GetString().Should().Be("rear");
        var list = (await p.CallAsync("list_pictures", new { game_id = id })).Ok().Body.GetProperty("pictures");
        list.EnumerateArray().Select(x => x.GetProperty("name").GetString()).Should().Equal("rear", "spare");

        (await p.CallAsync("delete_picture", new { game_id = id, revision = 5, name = "spare" })).Ok();
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 6, name = "spare" })).Fails("not_found");
        Rows(p, id).Should().Be(1);
    }

    private static Task<McpReply> PatchAsync(McpPerson p, string id, int revision, params object[] ops) =>
        p.CallAsync("patch_game", new { game_id = id, revision, ops });

    [Fact]
    public async Task APictureRenamedInTheEditor_IsKnownByItsNewName_AndIsNotLost()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "back", B64(TestImages.Png()))).Ok();
        // What the editor does: the definition's list and its uses get the new name; the stored row is not touched.
        (await PatchAsync(p, id, 2, new { op = "replace", path = "/assets/0/name", value = "rear" },
            new { op = "add", path = "/style", value = new JsonObject { ["cardBackImage"] = "rear" } })).Ok();

        var listed = (await p.CallAsync("list_pictures", new { game_id = id })).Ok().Body.GetProperty("pictures")[0];
        listed.GetProperty("name").GetString().Should().Be("rear");
        listed.GetProperty("usedIn").GetArrayLength().Should().Be(1);
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "back" })).Fails("not_found");
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "rear" })).Fails("conflict");
        (await UploadAsync(p, id, 3, "back", B64(TestImages.Png()))).Ok(); // the old name is free again
        Rows(p, id).Should().Be(2);

        var assetId = listed.GetProperty("id").GetString();
        var rest = await p.Session.DeleteAsync($"/api/designer/definitions/{id}/assets/{assetId}");
        rest.StatusCode.Should().Be(System.Net.HttpStatusCode.Conflict);
        Rows(p, id).Should().Be(2);
    }

    [Theory]
    [InlineData("/table", """{ "widgets": [ { "id": "w", "type": "picture", "image": "mat", "x": 1, "y": 1, "w": 2, "h": 2 } ] }""")]
    [InlineData("/style", """{ "icons": { "kind": "mat" } }""")]
    [InlineData("/actions", """[ { "id": "a", "label": "A", "effect": "log(\"mat\");" } ]""")]
    [InlineData("/view", """{ "card": { "image": { "op": "binary", "operator": "+", "left": { "op": "lit", "value": "ma" }, "right": { "op": "ref", "name": "x" } } } }""")]
    public async Task APictureSaidAnywhere_OrPutTogetherByARule_IsNotDeleted(string path, string value)
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await PatchAsync(p, id, 2, new { op = "add", path, value = JsonNode.Parse(value) })).Ok();
        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "mat" })).Fails("conflict");
        refused.Body.GetProperty("usedIn").GetArrayLength().Should().BeGreaterThan(0);
        Rows(p, id).Should().Be(1);
    }

    // ---- a name said in a cell, a part of a rule, or by somebody else's expansion ----

    [Theory]
    [InlineData("""{ "p": [ { "choices": [ { "value": "a", "image": "mat#coin" } ] } ] }""")]
    [InlineData("""{ "setup": [ { "op": "do", "fn": "addSpace", "args": [ { "op": "lit", "value": "mat#coin" } ] } ] }""")]
    [InlineData("""{ "rules": [ { "do": { "op": "binary", "operator": "+", "left": { "op": "lit", "value": "mat#" }, "right": { "op": "ref", "name": "n" } } } ] }""")]
    [InlineData("""{ "rules": [ { "do": "me.shown = \"mat#\" + n;" } ] }""")]
    [InlineData("""{ "view": { "card": { "image": "card.n > 1 ? \"mat\" : \"\"" } } }""")]
    [InlineData("""{ "view": { "card": { "image": "\"mat#coin\"" } } }""")]
    public void APictureNamedInACellOrARule_IsInUse(string game) =>
        PictureRefs.Uses(JsonNode.Parse(game)!.AsObject(), "mat").Should().NotBeEmpty();

    [Fact]
    public void AGameThatOnlyListsAPicture_OrLabelsAPlaceLikeIt_DoesNotUseIt() =>
        PictureRefs.Uses(JsonNode.Parse("""{ "assets": [ { "name": "mat", "id": "1" } ], "zones": [ { "id": "mat", "label": "mat" } ], "rules": [ { "do": { "op": "ref", "name": "mat" } } ] }""")!.AsObject(), "mat")
            .Should().BeEmpty();

    private static async Task<string> AddDefinitionAsync(PlatformDbContext db, string owner, string extends, string content)
    {
        var def = new GameDefinition { OwnerId = owner, ExtendsId = extends, Name = "More", Content = System.Text.Json.JsonDocument.Parse(content) };
        db.GameDefinitions.Add(def);
        await db.SaveChangesAsync();
        return def.Id;
    }

    private static string AssetId(PlatformDbContext db, string game) => db.GameAssets.Single(x => x.DefinitionId == game).Id;

    [Fact]
    public async Task APictureAnotherPersonsExpansionUses_IsNotDeleted()
    {
        var p = await PersonAsync();
        var other = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        using (var scope = p.Services.CreateScope())
            await AddDefinitionAsync(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), other.Id, id, """{ "style": { "cover": "mat#coin" } }""");
        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 2, name = "mat" })).Fails("conflict");
        refused.Body.GetProperty("usedIn")[0].GetString().Should().Be("an expansion: style.cover");
        Rows(p, id).Should().Be(1);
    }

    [Fact]
    public async Task AnExpansionsPicture_IsKeptWhileARoomPlaysIt()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        var expansion = await NewGameAsync(p);
        (await UploadAsync(p, expansion, 1, "mat", B64(TestImages.Png()))).Ok();
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            (await db.GameDefinitions.SingleAsync(d => d.Id == expansion)).ExtendsId = id;
            db.Rooms.Add(new Room
            {
                GameId = "custom", HostId = p.Id, JoinCode = Guid.NewGuid().ToString("N")[..6], DefinitionId = id,
                GameOptions = System.Text.Json.JsonDocument.Parse($$"""{ "expansionIds": [ "{{expansion}}" ] }"""),
            });
            await db.SaveChangesAsync();
        }
        using (var scope = p.Services.CreateScope())
        {
            var assetId = AssetId(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), expansion);
            var rest = await p.Session.DeleteAsync($"/api/designer/definitions/{expansion}/assets/{assetId}");
            rest.StatusCode.Should().Be(System.Net.HttpStatusCode.Conflict);
        }
        Rows(p, expansion).Should().Be(1);
    }

    [Fact]
    public async Task APictureListedUnderTwoNames_IsKeptWhileEitherIsUsed()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        using (var scope = p.Services.CreateScope())
        {
            var assetId = AssetId(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), id);
            (await PatchAsync(p, id, 2, new { op = "add", path = "/assets/-", value = new { name = "rug", id = assetId } },
                new { op = "add", path = "/style", value = new { cover = "rug" } })).Ok();
            var rest = await p.Session.DeleteAsync($"/api/designer/definitions/{id}/assets/{assetId}");
            rest.StatusCode.Should().Be(System.Net.HttpStatusCode.Conflict);
        }
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "mat" })).Fails("conflict");
        var listed = (await p.CallAsync("list_pictures", new { game_id = id })).Ok().Body.GetProperty("pictures")[0];
        listed.GetProperty("usedIn").GetArrayLength().Should().Be(1);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ASaveBetweenTheCheckAndTheDelete_RefusesTheDelete(bool savedByAnExpansion)
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await PatchAsync(p, id, 2, new { op = "remove", path = "/assets/0" })).Ok();
        using var deleting = p.Services.CreateScope();
        var db = deleting.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var saved = savedByAnExpansion ? await AddDefinitionAsync(db, p.Id, id, "{}") : id;
        var assetId = AssetId(db, id);
        await db.GameDefinitions.Where(d => d.Id == id || d.Id == saved).ToListAsync(); // what the delete has read
        using (var saving = p.Services.CreateScope())
        {
            var other = saving.ServiceProvider.GetRequiredService<PlatformDbContext>();
            (await other.GameDefinitions.SingleAsync(d => d.Id == saved)).Revision++;
            await other.SaveChangesAsync();
        }
        var result = await deleting.ServiceProvider.GetRequiredService<AssetService>().DeleteAssetAsync(id, assetId, new DesignerCaller(p.Id, false), default);
        ((Microsoft.AspNetCore.Http.IStatusCodeHttpResult)result).StatusCode.Should().Be(409);
        Rows(p, id).Should().Be(1);
    }

    [Fact]
    public async Task APictureWhoseSaveFails_IsNotLeftBehind_EvenWhileARoomIsOpen()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var def = await db.GameDefinitions.SingleAsync(d => d.Id == id);
            // A public game that would still have problems after the save is not saved over this connection.
            (def.Visibility, def.Content) = ("public", System.Text.Json.JsonDocument.Parse("{}"));
            db.Rooms.Add(new Room { GameId = "custom", HostId = p.Id, JoinCode = Guid.NewGuid().ToString("N")[..6], DefinitionId = id });
            await db.SaveChangesAsync();
        }
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Fails("conflict");
        Rows(p, id).Should().Be(0);
    }
}
