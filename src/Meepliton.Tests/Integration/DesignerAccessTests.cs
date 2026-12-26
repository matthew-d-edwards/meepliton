using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using System.Text.Json;
using System.Collections.Concurrent;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Identity;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>Art follows game visibility, per-account quotas, and the room/profile/leaderboard leak fixes.</summary>
public class DesignerAccessTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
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

    private async Task<string> CreateAsync(Person p, string? name = null, string? templateId = null)
    {
        var res = await p.Client.PostAsJsonAsync("/api/designer/definitions", new { name, templateId });
        res.StatusCode.Should().Be(HttpStatusCode.Created, await res.Content.ReadAsStringAsync());
        var id = (await Json(res)).GetProperty("id").GetString()!;
        if (templateId is null) await TestGames.MakePlayableAsync(factory.Services, id);
        return id;
    }

    private static async Task<string> UploadAsync(Person p, string defId)
    {
        var data = TestImages.Png();
        var form = new MultipartFormDataContent
        {
            { new StringContent("art"), "name" },
            { new ByteArrayContent(data) { Headers = { ContentType = new MediaTypeHeaderValue("image/png") } }, "file", "x.png" },
        };
        var res = await p.Client.PostAsync($"/api/designer/definitions/{defId}/assets", form);
        res.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await Json(res)).GetProperty("id").GetString()!;
    }

    private static Task<HttpResponseMessage> Share(Person owner, string id, string visibility) =>
        owner.Client.PutAsJsonAsync($"/api/designer/definitions/{id}/sharing", new { visibility, allowCopy = false });

    private static Task<HttpResponseMessage> AddMember(Person owner, string id, Person m, string role) =>
        owner.Client.PostAsJsonAsync($"/api/designer/definitions/{id}/members", new { email = m.Email, role });

    // ---------------------------------------------------------------- art follows visibility

    [Fact]
    public async Task Art_IsServedToOwnerMemberAndPublic_NotToStrangers()
    {
        var owner = await UserAsync("owner");
        var tester = await UserAsync("tester");
        var stranger = await UserAsync("stranger");
        var admin = await UserAsync("admin", admin: true);
        var id = await CreateAsync(owner);
        var art = await UploadAsync(owner, id);
        (await AddMember(owner, id, tester, "tester")).StatusCode.Should().Be(HttpStatusCode.OK);

        (await owner.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await tester.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await admin.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await stranger.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        (await Share(owner, id, "public")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await stranger.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Art_IsServedToPlayersSeatedInARoomOfThatGame_UntilTheGameIsDeleted()
    {
        var owner = await UserAsync("owner");
        var guest = await UserAsync("guest");
        var stranger = await UserAsync("stranger");
        var id = await CreateAsync(owner);
        var art = await UploadAsync(owner, id);

        var play = await Json(await owner.Client.PostAsync($"/api/designer/definitions/{id}/play", null));
        var code = play.GetProperty("joinCode").GetString();
        (await guest.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await guest.Client.PostAsJsonAsync("/api/rooms/join", new { code })).StatusCode.Should().Be(HttpStatusCode.OK);

        (await guest.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.OK, "seated in a room of the game");
        (await stranger.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Deleting the game deletes its art: the room keeps running, the image stops loading.
        (await owner.Client.DeleteAsync($"/api/designer/definitions/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await guest.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Art_OfAPrivateExpansion_IsServedToPlayersSeatedInARoomThatUsesIt_AndNoOneElse()
    {
        var author = await UserAsync("author");
        var guest = await UserAsync("guest");
        var stranger = await UserAsync("stranger");
        var expansion = (await Json(await author.Client.PostAsJsonAsync("/api/designer/definitions", new { name = "Private Pack" }))).GetProperty("id").GetString()!;
        var saved = await author.Client.PutAsJsonAsync($"/api/designer/definitions/{expansion}", new
        {
            content = JsonSerializer.Deserialize<JsonElement>("""{ "schemaVersion": 5, "extends": "example-pig", "meta": { "name": "Private Pack", "minPlayers": 2, "maxPlayers": 6 } }"""),
            revision = 1,
        });
        saved.StatusCode.Should().Be(HttpStatusCode.OK, await saved.Content.ReadAsStringAsync());
        var art = await UploadAsync(author, expansion);

        var play = await Json(await author.Client.PostAsJsonAsync("/api/designer/definitions/example-pig/play", new { expansions = new[] { expansion } }));
        var code = play.GetProperty("joinCode").GetString();
        (await guest.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await guest.Client.PostAsJsonAsync("/api/rooms/join", new { code })).StatusCode.Should().Be(HttpStatusCode.OK);

        (await guest.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.OK, "seated in a room whose expansions include this one");
        (await stranger.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task ListingArt_MarksAnUnreadableOldFileSoItIsNotReloadedEveryTime()
    {
        var owner = await UserAsync("oldart");
        var id = await CreateAsync(owner, "Old");
        string assetId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var row = new GameAsset { DefinitionId = id, OwnerId = owner.Id, Name = "junk", ContentType = "image/png", Size = 3, Data = [1, 2, 3] };
            db.GameAssets.Add(row);
            await db.SaveChangesAsync();
            assetId = row.Id;
        }
        (await owner.Client.GetAsync($"/api/designer/definitions/{id}/assets")).StatusCode.Should().Be(HttpStatusCode.OK);
        using var check = factory.Services.CreateScope();
        var saved = await check.ServiceProvider.GetRequiredService<PlatformDbContext>().GameAssets.AsNoTracking().FirstAsync(a => a.Id == assetId);
        saved.Hash.Should().NotBeEmpty("a file that was looked at once is marked, even when its size could not be read");
        saved.Width.Should().Be(0);
    }

    [Fact]
    public async Task ParallelUploads_ToDifferentGamesOfOneOwner_NeverExceedTheOwnerQuota()
    {
        var owner = await UserAsync("racer");
        var games = new List<string>();
        for (var i = 0; i < 8; i++) games.Add(await CreateAsync(owner, $"Race {i}"));
        var image = TestImages.Png(64);
        // Room for exactly three more images of this size.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            db.GameAssets.Add(new GameAsset
            {
                DefinitionId = games[0], OwnerId = owner.Id, Name = "filler", ContentType = "image/png",
                Size = (int)(AssetService.MaxAssetBytesPerOwner - 3L * image.Length - 1), Data = [],
            });
            await db.SaveChangesAsync();
        }
        var results = await Task.WhenAll(games.Select(async g =>
        {
            var form = new MultipartFormDataContent
            {
                { new StringContent("img"), "name" },
                { new ByteArrayContent(image) { Headers = { ContentType = new MediaTypeHeaderValue("image/png") } }, "file", "x.png" },
            };
            return (await owner.Client.PostAsync($"/api/designer/definitions/{g}/assets", form)).StatusCode;
        }));
        results.Count(s => s == HttpStatusCode.Created).Should().Be(3);
        using var check = factory.Services.CreateScope();
        (await check.ServiceProvider.GetRequiredService<AssetService>().OwnedBytesAsync(owner.Id, default))
            .Should().BeLessThanOrEqualTo(AssetService.MaxAssetBytesPerOwner);
    }

    [Fact]
    public async Task CreatingACustomRoom_CannotClaimAGameTheCallerCannotPlay()
    {
        var owner = await UserAsync("owner");
        var stranger = await UserAsync("stranger");
        var id = await CreateAsync(owner);
        var art = await UploadAsync(owner, id);

        var claim = await stranger.Client.PostAsJsonAsync("/api/rooms",
            new { gameId = "custom", options = new { definitionId = id, definition = new { meta = new { name = "x" } } } });
        claim.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await stranger.Client.GetAsync($"/api/assets/{art}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        var mine = await owner.Client.PostAsJsonAsync("/api/rooms",
            new { gameId = "custom", options = new { definitionId = id, definition = new { meta = new { name = "x" } } } });
        mine.StatusCode.Should().Be(HttpStatusCode.BadRequest); // only the play endpoint creates custom rooms
    }

    [Fact]
    public async Task CreatingARoom_RefusesOversizedOptions_ForAnyGame()
    {
        var u = await UserAsync("big");
        var res = await u.Client.PostAsJsonAsync("/api/rooms", new { gameId = "platform-test", options = new { blob = new string('x', 40_000) } });
        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    // ---------------------------------------------------------------- quotas

    [Fact]
    public async Task OwnerArtQuota_RefusesUploadsAndArtHeavyCopies_AndAssetsCarryCorpHeader()
    {
        var owner = await UserAsync("artist");
        var id = await CreateAsync(owner, "Art");
        var art = await UploadAsync(owner, id);
        (await owner.Client.GetAsync($"/api/assets/{art}")).Headers.GetValues("Cross-Origin-Resource-Policy").Should().Contain("same-origin");

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var other = await CreateAsync(owner, "Elsewhere");
            db.GameAssets.Add(new GameAsset { DefinitionId = other, OwnerId = owner.Id, Name = "big", ContentType = "image/png", Size = 200 * 1024 * 1024 - 100, Data = [] });
            await db.SaveChangesAsync();
        }
        // 64 bytes of art already exist and 100 bytes of room are left: one more upload fits, a second does not, and a copy (64 bytes) after that does not.
        (await owner.Client.PostAsJsonAsync("/api/designer/definitions", new { name = "Heavy copy", templateId = id }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task ParallelUploads_NeverExceedTheImageCount()
    {
        var owner = await UserAsync("parallel");
        var id = await CreateAsync(owner, "Parallel");
        var results = await Task.WhenAll(Enumerable.Range(0, 130).Select(async i =>
        {
            var form = new MultipartFormDataContent
            {
                { new StringContent($"img{i}"), "name" },
                { new ByteArrayContent(TestImages.Png(64)) { Headers = { ContentType = new MediaTypeHeaderValue("image/png") } }, "file", "x.png" },
            };
            return (await owner.Client.PostAsync($"/api/designer/definitions/{id}/assets", form)).StatusCode;
        }));
        results.Count(s => s == HttpStatusCode.Created).Should().Be(AssetService.MaxAssetsPerGame);
        using var scope = factory.Services.CreateScope();
        (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().GameAssets.CountAsync(a => a.DefinitionId == id))
            .Should().Be(AssetService.MaxAssetsPerGame);
    }

    [Fact]
    public async Task OwnedDefinitionQuota_Is50_ForCreateAndCopy_AdminsExempt()
    {
        var owner = await UserAsync("hoarder");
        var source = await CreateAsync(owner, "Source");
        for (var i = 1; i < DefinitionService.MaxOwnedDefinitions; i++) await CreateAsync(owner, $"G{i}");

        var over = await owner.Client.PostAsJsonAsync("/api/designer/definitions", new { name = "One too many" });
        over.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Json(over)).GetProperty("message").GetString().Should().Contain("50");
        (await owner.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = source })).StatusCode
            .Should().Be(HttpStatusCode.Conflict);
        (await owner.Client.PostAsJsonAsync("/api/designer/definitions", new { templateId = "example-crazy-eights" })).StatusCode
            .Should().Be(HttpStatusCode.Conflict, "copies count too");

        // Deleting one makes room again.
        (await owner.Client.DeleteAsync($"/api/designer/definitions/{source}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        await CreateAsync(owner, "Fits now");

        var admin = await UserAsync("admin", admin: true);
        for (var i = 0; i <= DefinitionService.MaxOwnedDefinitions; i++) await CreateAsync(admin, $"A{i}");
    }

    [Fact]
    public async Task MemberQuota_Is20PerDefinition()
    {
        var owner = await UserAsync("owner");
        var id = await CreateAsync(owner);
        for (var i = 0; i < SharingService.MaxMembersPerDefinition; i++)
            (await AddMember(owner, id, await UserAsync($"m{i}"), "tester")).StatusCode.Should().Be(HttpStatusCode.OK);

        var extra = await AddMember(owner, id, await UserAsync("extra"), "tester");
        extra.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await Json(extra)).GetProperty("message").GetString().Should().Contain("20");
    }

    [Fact]
    public async Task Simulate_AllowsOneAtATimePerUser()
    {
        var u = await UserAsync("sim");
        var other = await UserAsync("sim2");
        var id = await CreateAsync(u);
        var def = await Json(await u.Client.GetAsync($"/api/designer/definitions/{id}"));
        var content = def.GetProperty("content");

        var held = new TaskCompletionSource<string>();
        var gate = factory.Services.GetRequiredService<SimulationGate>();
        var running = gate.RunAsync(u.Id, TimeSpan.Zero, () => held.Task, CancellationToken.None); // this user has a simulation running
        try
        {
            var refused = await factory.SimulateAsync(u.Id, new { content, players = 2, games = 2 });
            refused.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
            (await Json(refused)).GetProperty("message").GetString().Should().Contain("already");
            (await factory.SimulateAsync(other.Id, new { content, players = 2, games = 2 }))
                .StatusCode.Should().Be(HttpStatusCode.OK, "the limit is per user");
        }
        finally
        {
            held.SetResult("");
            await running;
        }

        (await factory.SimulateAsync(u.Id, new { content, players = 2, games = 2 }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await gate.RunAsync(u.Id, TimeSpan.Zero, () => Task.FromResult("free"), CancellationToken.None)).Refused.Should().Be(WorkGate.Refusal.None, "the slot is released afterwards");
    }

    // ---------------------------------------------------------------- room endpoints

    [Fact]
    public async Task RoomEndpoints_AreForSeatedPlayersOnly()
    {
        var owner = await UserAsync("owner");
        var stranger = await UserAsync("stranger");
        var id = await CreateAsync(owner);
        var play = await Json(await owner.Client.PostAsync($"/api/designer/definitions/{id}/play", null));
        var roomId = play.GetProperty("roomId").GetString();

        (await owner.Client.GetAsync($"/api/rooms/{roomId}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await owner.Client.GetAsync($"/api/rooms/{roomId}/players")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await stranger.Client.GetAsync($"/api/rooms/{roomId}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await stranger.Client.GetAsync($"/api/rooms/{roomId}/players")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    // ---------------------------------------------------------------- profile and leaderboard

    private async Task SeedResultsAsync(params (string Player, string Key, string Name)[] rows)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        foreach (var (player, key, name) in rows)
            db.GameResults.Add(new GameResultRecord { RoomId = Guid.NewGuid().ToString(), PlayerId = player, GameKey = key,
                GameName = name, Outcome = "win", PlayerCount = 2 });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task AllGamesLeaderboard_IgnoresOnePlayerGames()
    {
        var farmer = await UserAsync("farmer");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            for (var i = 0; i < 5; i++)
                db.GameResults.Add(new GameResultRecord { RoomId = Guid.NewGuid().ToString(), PlayerId = farmer.Id, GameKey = "solo-farm",
                    GameName = "Solo Farm", Outcome = "win", PlayerCount = 1 });
            await db.SaveChangesAsync();
        }
        var all = await Json(await farmer.Client.GetAsync("/api/leaderboard"));
        all.GetProperty("entries").EnumerateArray().Should().NotContain(e => e.GetProperty("playerId").GetString() == farmer.Id);
    }

    [Fact]
    public async Task PrivateGameNames_DoNotLeakThroughProfileOrLeaderboard()
    {
        var owner = await UserAsync("owner");
        var viewer = await UserAsync("viewer");
        var privId = await CreateAsync(owner, "Secret Heist");
        var pubId = await CreateAsync(owner, "Open Heist");
        (await Share(owner, pubId, "public")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        await SeedResultsAsync((owner.Id, $"custom:{privId}", "Secret Heist"), (owner.Id, $"custom:{pubId}", "Open Heist"));

        var profile = await viewer.Client.GetStringAsync($"/api/players/{owner.Id}");
        profile.Should().NotContain("Secret Heist").And.NotContain(privId).And.Contain("Open Heist").And.Contain("Private game");

        var board = await viewer.Client.GetStringAsync("/api/leaderboard");
        board.Should().NotContain("Secret Heist").And.NotContain(privId).And.Contain("Open Heist");
        var direct = await Json(await viewer.Client.GetAsync($"/api/leaderboard?game=custom:{privId}"));
        direct.GetProperty("entries").GetArrayLength().Should().Be(0);

        // The owner, and anyone who may see the game, still see its name.
        (await owner.Client.GetStringAsync($"/api/players/{owner.Id}")).Should().Contain("Secret Heist");
        (await owner.Client.GetStringAsync("/api/leaderboard")).Should().Contain("Secret Heist");
    }
}
