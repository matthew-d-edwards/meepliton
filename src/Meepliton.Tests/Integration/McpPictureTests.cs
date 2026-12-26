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
        refused.Body.GetProperty("usedIn")[0].GetString().Should().Be("the backs");
        refused.Body.GetProperty("usedInCount").GetInt32().Should().Be(1);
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
    [InlineData("/table", """{ "widgets": [ { "id": "w", "type": "picture", "image": "mat", "x": 1, "y": 1, "w": 2, "h": 2 } ] }""", "the table layout")]
    [InlineData("/style", """{ "icons": { "kind": "mat" } }""", "the word kind")]
    [InlineData("/style", """{ "zones": { "box": { "image": "mat#2" } } }""", "box")]
    [InlineData("/view", """{ "card": { "image": { "op": "lit", "value": "mat" } } }""", "the faces of pieces")]
    [InlineData("/view", """{ "card": { "back": "\"mat#coin\"" } }""", "the faces of pieces")] // stored as a tree
    public async Task APictureAFieldNames_IsNotDeleted_EvenWhenConfirmed(string path, string value, string usedIn)
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await PatchAsync(p, id, 2, new { op = "add", path, value = JsonNode.Parse(value) })).Ok();
        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "mat", confirm = true })).Fails("conflict");
        refused.Body.GetProperty("usedIn")[0].GetString().Should().Be(usedIn);
        Rows(p, id).Should().Be(1);
    }

    // ---- only a field that holds the name outright uses a picture; what rules build is said once, for the whole game ----

    private static PictureRefs.Found Read(string game) => PictureRefs.Read(JsonNode.Parse(game)!.AsObject());

    /// <summary>What "mayBeUsedByRules" is made of: a look worked out by a rule, or a rule that adds spaces.</summary>
    private static bool Built(string game) => Read(game).BuiltByLooks || PictureRefs.AddsSpaces(JsonNode.Parse(game)!.AsObject());

    [Theory]
    [InlineData("""{ "prompts": [ { "choices": [ { "id": "a", "image": "mat#coin" } ] } ] }""")]
    [InlineData("""{ "boards": [ { "spaces": [ { "id": "a", "image": "mat" } ] } ] }""")]
    [InlineData("""{ "vars": [ { "id": "v", "icon": "mat" } ] }""")]
    [InlineData("""{ "view": { "card": { "shows": [ { "as": "image", "value": { "op": "lit", "value": "mat" } } ] } } }""")]
    [InlineData("""{ "view": { "card": { "image": "\"mat#coin\"" } } }""")]
    [InlineData("""{ "builder": { "studio": { "kinds": { "k": { "look": { "back": "mat", "shows": [ { "as": "image", "picture": "mat", "symbol": "mat", "pictures": { "a": "mat" } } ] }, "spaces": { "picture": { "of": "prize", "pictures": { "1": "mat" } } } } } } } }""")]
    public void APictureAFieldHoldsOutright_IsInUse_AndNothingIsBuilt(string game)
    {
        Read(game).Uses.Keys.Should().Equal("mat");
        Built(game).Should().BeFalse();
    }

    [Theory]
    [InlineData("""{ "setup": [ { "op": "do", "fn": "addSpace", "args": [ { "op": "lit", "value": "mat#coin" } ] } ] }""")]
    [InlineData("""{ "setup": "addSpace(b, \"s\", put(map(), \"image\", \"mat\"));" }""")]
    [InlineData("""{ "setup": "addSpace  (b, \"s\");" }""")]                                              // however it is spaced
    [InlineData("""{ "extends": "g", "actions": [ { "id": "a", "effect": "if (true) { addSpace(b, \"s\"); }" } ] }""")] // an expansion on its own
    [InlineData("""{ "view": { "card": { "image": { "op": "binary", "operator": "+", "left": { "op": "lit", "value": "ma" }, "right": { "op": "ref", "name": "x" } } } } }""")]
    [InlineData("""{ "view": { "card": { "image": "card.n > 1 ? \"mat\" : \"\"" } } }""")]
    [InlineData("""{ "view": { "card": { "partImage": "p => \"mat\"" } } }""")]
    [InlineData("""{ "boards": [ { "view": { "space": { "image": "space.art" } } } ] }""")]
    public void APictureNameARuleBuilds_IsNotGuessed_TheGameIsOnlySaidToBuildThem(string game)
    {
        Read(game).Uses.Should().BeEmpty();
        Built(game).Should().BeTrue();
    }

    [Theory]
    [InlineData("""{ "assets": [ { "name": "red", "id": "1" } ] }""")]
    [InlineData("""{ "zones": [ { "id": "red", "label": "red" } ], "components": [ { "id": "c", "props": { "image": "red", "colour": "red" }, "items": [ { "props": { "icon": "red" } } ] } ] }""")]
    [InlineData("""{ "rules": [ { "do": { "op": "ref", "name": "red" } }, { "do": "log(\"red\"); me.shown = \"red#\" + n; x = \"re\" + \"d\";" } ] }""")]
    [InlineData("""{ "actions": [ { "id": "red", "label": "red", "effect": [ { "op": "assign", "target": { "op": "ref", "name": "colour" }, "value": { "op": "lit", "value": "red" } } ] } ] }""")]
    [InlineData("""{ "meta": { "name": "red", "image": "red" }, "style": { "theme": { "accent": "red" } } }""")]
    public void AWordThatOnlyLooksLikeAPicturesName_IsNotAUse_NorAReasonToAsk(string game)
    {
        Read(game).Uses.Should().BeEmpty();
        Built(game).Should().BeFalse();
    }

    [Fact]
    public void AVeryLargeListOfTheSameWord_IsReadInOnePass()
    {
        var words = string.Join(",", Enumerable.Repeat("\"mat\"", 512 * 1024 / 6));
        var game = JsonNode.Parse($$"""{ "zones": [{{words}}], "style": { "icons": { "a": "mat" } } }""")!.AsObject();
        var watch = System.Diagnostics.Stopwatch.StartNew();
        PictureRefs.Read(game).Uses["mat"].Where.Should().Equal("the word a");
        watch.Elapsed.Should().BeLessThan(TimeSpan.FromSeconds(2));
    }

    [Fact]
    public async Task PictureUses_AnswersForAGameNotYetSaved_InWords_WithWhetherRulesBuildNames()
    {
        var p = await PersonAsync();
        var asked = await p.Session.PostAsync("/api/designer/picture-uses", System.Net.Http.Json.JsonContent.Create(new
        {
            name = "red",
            content = JsonNode.Parse("""{ "style": { "cover": "red", "theme": { "accent": "red" } }, "components": [ { "id": "c", "props": { "colour": "red" } } ], "view": { "card": { "image": "card.art" } } }"""),
        }));
        var body = JsonNode.Parse(await asked.Content.ReadAsStringAsync())!;
        body["uses"]!.AsArray().Select(u => u!.GetValue<string>()).Should().Equal("the cover");
        body["usesCount"]!.GetValue<int>().Should().Be(1);
        body["mayBeUsedByRules"]!.GetValue<bool>().Should().BeTrue();
    }

    [Fact]
    public async Task APictureRulesMayUse_IsDeletedOnlyWhenConfirmed_OverBothDoors()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await UploadAsync(p, id, 2, "rug", B64(TestImages.Png()))).Ok();
        (await PatchAsync(p, id, 3, new { op = "add", path = "/view", value = JsonNode.Parse("""{ "card": { "image": "card.art" } }""") })).Ok();
        var list = (await p.CallAsync("list_pictures", new { game_id = id })).Ok().Body;
        list.GetProperty("mayBeUsedByRules").GetBoolean().Should().BeTrue();
        list.GetProperty("pictures")[0].GetProperty("usedIn").GetArrayLength().Should().Be(0);

        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 4, name = "mat" })).Fails("conflict");
        refused.Body.GetProperty("mayBeUsedByRules").GetBoolean().Should().BeTrue();
        Rows(p, id).Should().Be(2);
        var done = (await p.CallAsync("delete_picture", new { game_id = id, revision = 4, name = "mat", confirm = true })).Ok().Body;
        done.GetProperty("revision").GetInt32().Should().Be(5);
        done.GetProperty("mayBeUsedByRules").GetBoolean().Should().BeTrue();
        Rows(p, id).Should().Be(1);

        string rug;
        using (var scope = p.Services.CreateScope()) rug = AssetId(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), id);
        (await PatchAsync(p, id, 5, new { op = "remove", path = "/assets/0" })).Ok(); // the editor takes it off the list, then deletes
        var rest = await p.Session.DeleteAsync($"/api/designer/definitions/{id}/assets/{rug}");
        rest.StatusCode.Should().Be(System.Net.HttpStatusCode.Conflict);
        JsonNode.Parse(await rest.Content.ReadAsStringAsync())!["mayBeUsedByRules"]!.GetValue<bool>().Should().BeTrue();
        rest = await p.Session.DeleteAsync($"/api/designer/definitions/{id}/assets/{rug}?confirm=true");
        rest.StatusCode.Should().Be(System.Net.HttpStatusCode.OK);
        JsonNode.Parse(await rest.Content.ReadAsStringAsync())!["revision"]!.GetValue<int>().Should().Be(7);
        Rows(p, id).Should().Be(0);
    }

    [Fact]
    public async Task ARename_FollowsTheOwnersOwnExpansions_InOneWrite_AndSaysWhenRulesBuildNames()
    {
        var p = await PersonAsync();
        var other = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        string mine, theirs, clash;
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var asset = AssetId(db, id);
            mine = await AddDefinitionAsync(db, p.Id, id, $$"""{ "assets": [ { "name": "mat", "id": "{{asset}}" } ], "style": { "cover": "mat#coin" }, "view": { "card": { "image": "card.art" } } }""");
            clash = await AddDefinitionAsync(db, p.Id, id, """{ "assets": [ { "name": "mat", "id": "its-own" } ], "style": { "cover": "mat" } }""");
            theirs = await AddDefinitionAsync(db, other.Id, id, """{ "style": { "cover": "mat" } }""");
        }
        var renamed = (await p.CallAsync("rename_picture", new { game_id = id, revision = 2, name = "mat", new_name = "rug" })).Ok().Body;
        renamed.GetProperty("mayBeUsedByRules").GetBoolean().Should().BeTrue(); // the expansion's look is a rule
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var own = await db.GameDefinitions.SingleAsync(d => d.Id == mine);
            own.Content.RootElement.GetProperty("style").GetProperty("cover").GetString().Should().Be("rug#coin");
            own.Content.RootElement.GetProperty("assets")[0].GetProperty("name").GetString().Should().Be("rug");
            own.Revision.Should().Be(2);
            // One that lists a picture of its own under the old name, and another person's, are left as they were.
            (await db.GameDefinitions.SingleAsync(d => d.Id == clash)).Content.RootElement.GetProperty("style").GetProperty("cover").GetString().Should().Be("mat");
            var untouched = await db.GameDefinitions.SingleAsync(d => d.Id == theirs);
            untouched.Content.RootElement.GetProperty("style").GetProperty("cover").GetString().Should().Be("mat");
            untouched.Revision.Should().Be(1);
        }
    }

    [Theory]
    [InlineData("""{ "assets": [ { "name": "zap", "id": "its-own" } ], "style": { "cover": "mat" } }""")]
    [InlineData("""{ "assets": [ { "name": "mat", "id": "MAT" }, { "name": "zap", "id": "its-own" } ] }""")]
    [InlineData("""{ "assets": [ { "name": "zap", "id": "its-own" } ] }""")] // only listed: the merge would keep this one alone
    public async Task ARenameOntoANameAnExpansionUsesForItsOwnPicture_IsRefused_AndNothingChanges(string expansion)
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        string first, clash;
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            first = await AddDefinitionAsync(db, p.Id, id, """{ "style": { "cover": "mat" } }""");
            clash = await AddDefinitionAsync(db, p.Id, id, expansion.Replace("MAT", AssetId(db, id)));
        }
        var before = new[] { await StoredAsync(p, id), await StoredAsync(p, first), await StoredAsync(p, clash) };
        var refused = (await p.CallAsync("rename_picture", new { game_id = id, revision = 2, name = "mat", new_name = "zap" })).Fails("conflict");
        refused.Text.Should().Contain("has its own picture called").And.Contain("More");
        new[] { await StoredAsync(p, id), await StoredAsync(p, first), await StoredAsync(p, clash) }.Should().Equal(before);
    }

    [Fact]
    public async Task APostedDefinitionThatWritesAKeyTwice_IsABadRequest()
    {
        var p = await PersonAsync();
        foreach (var (path, body) in new[]
        {
            ("picture-uses", """{ "name": "mat", "content": { "style": { "cover": "mat", "cover": "rug" } } }"""),
            ("picture-uses", """{ "name": "mat", "content": { "zones": [], "zones": [] } }"""),
            ("validate", """{ "content": { "meta": { "name": "a", "name": "b" } } }"""),
        })
        {
            var asked = await p.Session.PostAsync("/api/designer/" + path, new StringContent(body, Encoding.UTF8, "application/json"));
            asked.StatusCode.Should().Be(System.Net.HttpStatusCode.BadRequest, path);
            (await asked.Content.ReadAsStringAsync()).Should().Contain("twice");
        }
    }

    [Fact]
    public async Task ADefinitionThatWritesAKeyTwice_IsInvalidInput_OverMcpToo()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        static System.Text.Json.JsonElement Json(string text) => System.Text.Json.JsonDocument.Parse(text).RootElement;
        var twice = Json("""{ "meta": { "name": "a", "name": "b" } }""");
        foreach (var (tool, args) in new (string, object)[]
        {
            ("validate_game", new { content = twice }),
            ("simulate_games", new { players = 2, content = twice }),
            ("update_game", new { game_id = id, revision = 1, content = twice }),
            ("patch_game", new { game_id = id, revision = 1, ops = Json("""[ { "op": "add", "path": "/style", "value": { "cover": "a", "cover": "b" } } ]""") }),
        })
        {
            var refused = (await p.CallAsync(tool, args)).Fails("invalid_input");
            refused.Body.GetProperty("message").GetString().Should().Be("The game data writes the same key twice.", tool);
        }
    }

    [Fact]
    public void ANameWithALineBreakAtItsEnd_IsNoName()
    {
        AssetService.IsName("mat").Should().BeTrue();
        AssetService.IsName("mat\n").Should().BeFalse();
    }

    private static async Task<string> AddDefinitionAsync(PlatformDbContext db, string owner, string extends, string content)
    {
        var def = new GameDefinition { OwnerId = owner, ExtendsId = extends, Name = "More", Content = System.Text.Json.JsonDocument.Parse(content) };
        db.GameDefinitions.Add(def);
        await db.SaveChangesAsync();
        return def.Id;
    }

    private static string AssetId(PlatformDbContext db, string game) => db.GameAssets.Single(x => x.DefinitionId == game).Id;

    [Fact]
    public async Task OnlyTheOwnersOwnExpansions_KeepAPicture_AnotherPersonsIsNeitherReadNorTold()
    {
        var p = await PersonAsync();
        var other = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        string mine;
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            await AddDefinitionAsync(db, other.Id, id, """{ "style": { "cover": "mat#coin" }, "view": { "card": { "image": "card.secret" } } }""");
            mine = await AddDefinitionAsync(db, p.Id, id, """{ "style": { "cover": "mat#coin" } }""");
        }
        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 2, name = "mat" })).Fails("conflict");
        refused.Body.GetProperty("usedIn").EnumerateArray().Select(u => u.GetString()).Should().Equal("an expansion: the cover");
        using (var scope = p.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            db.GameDefinitions.Remove(await db.GameDefinitions.SingleAsync(d => d.Id == mine));
            await db.SaveChangesAsync();
        }
        // Only the other person's is left: it does not keep the picture, and its rules are no reason to ask.
        (await p.CallAsync("delete_picture", new { game_id = id, revision = 2, name = "mat" })).Ok().Body.GetProperty("mayBeUsedByRules").GetBoolean().Should().BeFalse();
        Rows(p, id).Should().Be(0);
    }

    /// <summary>
    /// A room may open at any moment, so "no room is open" could only ever be checked too early. It is not checked: a picture
    /// that is gone never stops a game (the engine's side of that is BoardGrowthTests), and the table asks for it and is told 404.
    /// </summary>
    [Fact]
    public async Task APictureNothingNames_IsDeleted_WhetherOrNotARoomIsOpen_AndTheTableIsToldItIsGone()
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
        string assetId;
        using (var scope = p.Services.CreateScope()) assetId = AssetId(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), expansion);
        (await p.Session.GetAsync($"/api/assets/{assetId}")).StatusCode.Should().Be(System.Net.HttpStatusCode.OK);
        (await PatchAsync(p, expansion, 2, new { op = "remove", path = "/assets/0" })).Ok();
        (await p.Session.DeleteAsync($"/api/designer/definitions/{expansion}/assets/{assetId}")).StatusCode.Should().Be(System.Net.HttpStatusCode.OK);
        Rows(p, expansion).Should().Be(0);
        (await p.Session.GetAsync($"/api/assets/{assetId}")).StatusCode.Should().Be(System.Net.HttpStatusCode.NotFound);
    }

    // ---- who is looking: a picture is answered for, and followed, only through what the caller may edit ----

    private static async Task MakeEditorAsync(McpPerson owner, string definition, McpPerson editor)
    {
        using var scope = owner.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        db.GameDefinitionMembers.Add(new GameDefinitionMember { DefinitionId = definition, UserId = editor.Id, Role = "editor" });
        await db.SaveChangesAsync();
    }

    private static async Task<(int Revision, string Content)> StoredAsync(McpPerson p, string definition)
    {
        using var scope = p.Services.CreateScope();
        var d = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().GameDefinitions.AsNoTracking().SingleAsync(d => d.Id == definition);
        return (d.Revision, d.Content.RootElement.GetRawText());
    }

    [Fact]
    public async Task AnEditor_IsToldNothingOfTheOwnersPrivateExpansion_AndCannotChangeIt()
    {
        var owner = await PersonAsync();
        var editor = await PersonAsync();
        var id = await NewGameAsync(owner);
        (await UploadAsync(owner, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await UploadAsync(owner, id, 2, "rug", B64(TestImages.Png()))).Ok();
        await MakeEditorAsync(owner, id, editor);
        string secret;
        using (var scope = owner.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            secret = await AddDefinitionAsync(db, owner.Id, id, """{ "style": { "zones": { "secret-ending-vault": { "image": "mat" } }, "cover": "rug" } }""");
        }
        var before = await StoredAsync(owner, secret);
        (await editor.CallAsync("get_game", new { game_id = secret })).Fails("not_found");

        // The owner is told, and held back, by their own expansion.
        var told = (await owner.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "mat" })).Fails("conflict");
        told.Body.GetProperty("usedIn")[0].GetString().Should().Be("an expansion: secret-ending-vault");

        // The editor's rename goes through the game alone; the expansion they cannot see is not rewritten, nor moved on.
        var renamed = (await editor.CallAsync("rename_picture", new { game_id = id, revision = 3, name = "mat", new_name = "zap" })).Ok();
        renamed.Body.ToString().Should().NotContain("secret");
        (await StoredAsync(owner, secret)).Should().Be(before);

        // Nor does it keep a picture from the editor, or show in what they are told.
        var listed = (await editor.CallAsync("list_pictures", new { game_id = id })).Ok().Body;
        listed.ToString().Should().NotContain("secret").And.NotContain("expansion");
        var deleted = (await editor.CallAsync("delete_picture", new { game_id = id, revision = 4, name = "rug" })).Ok();
        deleted.Body.ToString().Should().NotContain("secret");
        (await StoredAsync(owner, secret)).Should().Be(before);
        Rows(owner, id).Should().Be(1);
    }

    [Fact]
    public async Task AnEditorOfTheExpansionToo_IsToldOfIt_AndTheirRenameFollowsIntoIt()
    {
        var owner = await PersonAsync();
        var editor = await PersonAsync();
        var id = await NewGameAsync(owner);
        (await UploadAsync(owner, id, 1, "mat", B64(TestImages.Png()))).Ok();
        await MakeEditorAsync(owner, id, editor);
        string shared;
        using (var scope = owner.Services.CreateScope())
            shared = await AddDefinitionAsync(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), owner.Id, id, """{ "style": { "cover": "mat" } }""");
        await MakeEditorAsync(owner, shared, editor);

        var refused = (await editor.CallAsync("delete_picture", new { game_id = id, revision = 2, name = "mat" })).Fails("conflict");
        refused.Body.GetProperty("usedIn")[0].GetString().Should().Be("an expansion: the cover");
        (await editor.CallAsync("rename_picture", new { game_id = id, revision = 2, name = "mat", new_name = "zap" })).Ok();
        var (revision, content) = await StoredAsync(owner, shared);
        revision.Should().Be(2);
        JsonNode.Parse(content)!["style"]!["cover"]!.GetValue<string>().Should().Be("zap");
    }

    // ---- nothing a designer names can hide a picture, or pass for one ----

    public static TheoryData<string> Reserved() =>
        new("props", "initial", "options", "meta", "assets", "product", "view", "op", "fn", "icons", "pictures", "image", "icon", "value", "builder", "style", "vars", "table");

    [Theory]
    [MemberData(nameof(Reserved))]
    public void APlaceOrAWordNamedLikeAKeyOfTheFormat_StillShowsItsPicture(string word)
    {
        foreach (var game in new[]
        {
            $$"""{ "zones": [ { "id": "{{word}}" } ], "style": { "zones": { "{{word}}": { "image": "mat" } } } }""",
            $$"""{ "boards": [ { "id": "{{word}}", "label": "{{word}}" } ], "style": { "boards": { "{{word}}": { "image": "mat#2" } } } }""",
            $$"""{ "style": { "icons": { "{{word}}": "mat" } } }""",
            $$"""{ "vars": [ { "id": "{{word}}", "icon": "mat" } ] }""",
            $$"""{ "boards": [ { "id": "b", "spaces": [ { "id": "{{word}}", "image": "mat" } ] } ] }""",
            $$"""{ "builder": { "studio": { "kinds": { "{{word}}": { "look": { "back": "mat" } } } } } }""",
        })
        {
            var use = Read(game).Uses.Should().ContainKey("mat", game).WhoseValue;
            use.Count.Should().Be(1, game);
        }
    }

    [Fact]
    public async Task AZoneCalledProps_KeepsItsPicture_FromADeleteThatIsNotEvenAsked()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await PatchAsync(p, id, 2, new { op = "add", path = "/zones/-", value = new { id = "props", scope = "shared" } },
            new { op = "add", path = "/style", value = new { zones = new { props = new { image = "mat" } } } })).Ok();
        var refused = (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "mat", confirm = true })).Fails("conflict");
        refused.Body.GetProperty("usedIn")[0].GetString().Should().Be("props");
        Rows(p, id).Should().Be(1);
    }

    // ---- the work and the memory are in step with what was sent ----

    [Fact]
    public void ManyFieldsNamingOnePicture_AreCounted_AndOnlyAFewAreTold_InShortWords()
    {
        var label = new string('k', 100_000);
        var game = new JsonObject
        {
            ["vars"] = new JsonArray([.. Enumerable.Range(0, 2000).Select(i => (JsonNode)new JsonObject { ["id"] = "v" + i, ["label"] = i == 0 ? label : "Value " + i, ["icon"] = "a" })]),
        };
        var before = GC.GetAllocatedBytesForCurrentThread();
        var use = PictureRefs.Read(game).Uses["a"];
        var allocated = GC.GetAllocatedBytesForCurrentThread() - before;
        use.Count.Should().Be(2000);
        use.Where.Should().HaveCount(PictureRefs.MaxUsesTold).And.OnlyContain(w => w.Length <= PictureRefs.MaxWords);
        allocated.Should().BeLessThan(4 * 1024 * 1024, "nothing as long as the definition is kept for each use");
    }

    [Fact]
    public void AKeyNobodyKnows_HoweverLong_IsNotGoneInto()
    {
        var json = "{\"" + new string('k', 100_000) + "\":[" + string.Join(",", Enumerable.Repeat("{\"image\":\"a\"}", 2000)) + "]}";
        var game = JsonNode.Parse(json)!.AsObject();
        var before = GC.GetAllocatedBytesForCurrentThread();
        PictureRefs.Read(game).Uses.Should().BeEmpty();
        (GC.GetAllocatedBytesForCurrentThread() - before).Should().BeLessThan(1024 * 1024);
    }

    [Fact]
    public void ManyTimesThePlaces_TakeAboutAsManyTimesAsLong()
    {
        static JsonObject Game(int n) => JsonNode.Parse(new JsonObject
        {
            ["zones"] = new JsonArray([.. Enumerable.Range(0, n).Select(i => (JsonNode)new JsonObject { ["id"] = "z" + i, ["label"] = "Zone " + i })]),
            ["style"] = new JsonObject { ["zones"] = new JsonObject(Enumerable.Range(0, n).Select(i => KeyValuePair.Create("z" + i, (JsonNode?)new JsonObject { ["image"] = "a" }))) },
        }.ToJsonString())!.AsObject();
        static TimeSpan Time(JsonObject game)
        {
            // The quickest of several runs: what the work takes, not what else the machine was doing.
            var best = TimeSpan.MaxValue;
            for (var i = 0; i < 7; i++)
            {
                var watch = System.Diagnostics.Stopwatch.StartNew();
                PictureRefs.Read(game).Uses["a"].Count.Should().Be(game["zones"]!.AsArray().Count);
                if (watch.Elapsed < best) best = watch.Elapsed;
            }
            return best;
        }
        var (small, large) = (Time(Game(2000)), Time(Game(32000)));
        large.Should().BeLessThan(TimeSpan.FromSeconds(2), "32,000 places are several times what 256 KB holds");
        large.Should().BeLessThan(small * 64 + TimeSpan.FromMilliseconds(20), "sixteen times the places is about sixteen times the work, not two hundred and fifty-six");
    }

    [Fact]
    public async Task PictureUses_TakesNoMoreThanADefinitionMayBe()
    {
        var p = await PersonAsync();
        var big = new JsonObject { ["style"] = new JsonObject { ["cover"] = "red" }, ["meta"] = new JsonObject { ["description"] = new string('x', 260 * 1024) } };
        var asked = await p.Session.PostAsync("/api/designer/picture-uses", System.Net.Http.Json.JsonContent.Create(new { name = "red", content = big }));
        asked.StatusCode.Should().Be(System.Net.HttpStatusCode.RequestEntityTooLarge);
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
        var result = await deleting.ServiceProvider.GetRequiredService<AssetService>().DeleteAssetAsync(id, assetId, new DesignerCaller(p.Id, false), false, default);
        ((Microsoft.AspNetCore.Http.IStatusCodeHttpResult)result).StatusCode.Should().Be(409);
        Rows(p, id).Should().Be(1);
    }

    [Theory]
    [InlineData("delete")]
    [InlineData("replace")]
    [InlineData("rename")]
    public async Task ASaveThatReadTheGameBefore_LosesToADeleteAReplaceOrARename(string change)
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok();
        (await UploadAsync(p, id, 2, "rug", B64(TestImages.Png()))).Ok();
        using var saving = p.Services.CreateScope();
        var held = saving.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var read = await held.GameDefinitions.SingleAsync(d => d.Id == id); // a save in flight: it has read revision 3
        var assetId = held.GameAssets.Single(x => x.DefinitionId == id && x.Name == "mat").Id;

        if (change == "delete") (await p.CallAsync("delete_picture", new { game_id = id, revision = 3, name = "mat" })).Ok();
        else if (change == "rename") (await p.CallAsync("rename_picture", new { game_id = id, revision = 3, name = "mat", new_name = "felt" })).Ok();
        else
        {
            using var form = new MultipartFormDataContent { { new ByteArrayContent(TestImages.WebpLossy()), "file", "a.webp" } };
            var replaced = await p.Session.PutAsync($"/api/designer/definitions/{id}/assets/{assetId}", form);
            JsonNode.Parse(await replaced.Content.ReadAsStringAsync())!["revision"]!.GetValue<int>().Should().Be(4);
        }

        // The save names the picture; it must not land on top of the change.
        read.Content = System.Text.Json.JsonDocument.Parse("""{ "style": { "cover": "mat" } }""");
        read.Revision++;
        await FluentActions.Invoking(() => held.SaveChangesAsync()).Should().ThrowAsync<DbUpdateConcurrencyException>();
        (await p.CallAsync("get_game", new { game_id = id })).Ok().Body.GetProperty("revision").GetInt32().Should().Be(4);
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

    [Fact]
    public async Task AWebpLargerThanItsCanvasSays_IsNotStored()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        var hidden = TestImages.WebpOf(("VP8X", TestImages.ExtendedHeader(10, 10)), ("VP8L", TestImages.LosslessBits(16384, 16384)));
        (await UploadAsync(p, id, 1, "big", B64(hidden))).Fails("invalid_input").Text.Should().Contain("16384 x 16384");
        Rows(p, id).Should().Be(0);
    }

    [Fact]
    public async Task APictureIsServedToBeShown_UnderItsOwnName()
    {
        var p = await PersonAsync();
        var id = await NewGameAsync(p);
        var asset = (await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()))).Ok().Body.GetProperty("picture").GetProperty("id").GetString();
        var served = await p.Session.GetAsync($"/api/assets/{asset}");
        served.EnsureSuccessStatusCode();
        served.Content.Headers.ContentDisposition!.ToString().Should().Be("inline; filename=\"mat.png\"");
    }

    /// <summary>The pictures of a server where taking a picture away again does not work.</summary>
    private sealed class NothingRemoved(PlatformDbContext db, DefinitionAccess access, CheckGate checks, Microsoft.Extensions.Options.IOptions<McpOptions> limits)
        : AssetService(db, access, checks, limits)
    {
        public override Task DiscardUnsavedAsync(string id, string assetId, CancellationToken ct) => throw new IOException("the store is away");
    }

    private sealed class Heard : Microsoft.Extensions.Logging.ILoggerProvider, Microsoft.Extensions.Logging.ILogger
    {
        public readonly System.Collections.Concurrent.ConcurrentQueue<(Microsoft.Extensions.Logging.LogLevel Level, string Text, Exception? Error)> Lines = new();
        public Microsoft.Extensions.Logging.ILogger CreateLogger(string categoryName) => this;
        public void Dispose() { }
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(Microsoft.Extensions.Logging.LogLevel logLevel) => true;
        public void Log<TState>(Microsoft.Extensions.Logging.LogLevel logLevel, Microsoft.Extensions.Logging.EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Enqueue((logLevel, formatter(state, exception), exception));
    }

    [Fact]
    public async Task WhenASaveFails_AndTakingThePictureAwayFailsToo_TheCallerHearsWhyTheSaveFailed_AndTheRestIsLogged()
    {
        var heard = new Heard();
        var f = factory.WithWebHostBuilder(b => b
            .UseSetting("Mcp:ValidationsAtOnce", "1").UseSetting("Mcp:ValidationQueueMilliseconds", "0")
            .ConfigureServices(s =>
            {
                s.AddScoped<AssetService, NothingRemoved>();
                s.AddSingleton<Microsoft.Extensions.Logging.ILoggerProvider>(heard);
            }));
        var p = await McpTestUsers.CreateAsync(f, "cleanupfails");
        var id = await NewGameAsync(p);

        // The save cannot run: the one slot for checking is taken.
        var held = new TaskCompletionSource<string>();
        var holding = f.Services.GetRequiredService<CheckGate>().RunAsync("somebody", TimeSpan.Zero, () => held.Task, CancellationToken.None);
        var reply = await UploadAsync(p, id, 1, "mat", B64(TestImages.Png()));
        held.SetResult("");
        await holding;

        reply.Fails("busy"); // why the save failed, not that the store was away
        var line = heard.Lines.Should().ContainSingle(l => l.Text.Contains("could not be removed after its save failed")).Subject;
        line.Level.Should().Be(Microsoft.Extensions.Logging.LogLevel.Error);
        line.Error.Should().BeOfType<IOException>();
        line.Text.Should().Contain(id);
        (await p.CallAsync("get_game", new { game_id = id })).Ok().Body.GetProperty("revision").GetInt32().Should().Be(1);
    }
}
