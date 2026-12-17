using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Services;
using Meepliton.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>Test module: hides "secret" from everyone except the caller; start fails for bad setups.</summary>
public sealed class PlatformTestModule : IGameModule
{
    public string GameId => "platform-test";
    public string Name => "Platform Test";
    public string Description => "";
    public int MinPlayers => 1;
    public int MaxPlayers => 4;
    public bool AllowLateJoin => false;
    public bool SupportsAsync => false;
    public bool SupportsUndo => false;
    public string? ThumbnailUrl => null;
    public bool HasStateProjection => true;

    public JsonDocument CreateInitialState(IReadOnlyList<PlayerInfo> players, JsonDocument? options)
    {
        if (options is not null && options.RootElement.TryGetProperty("bad", out _))
            throw new ArgumentException("Bad setup.");
        return JsonDocument.Parse("""{"secret":"s3cret","public":1}""");
    }

    public JsonDocument? ProjectStateForPlayer(JsonDocument fullState, string playerId) =>
        JsonDocument.Parse("""{"public":1}""");
}

public sealed class ThrowingHandler(Exception ex) : IGameHandler
{
    public string GameId => "platform-test";
    public GameResult Handle(GameContext context) => throw ex;
}

public class PlatformApiFactory : AuthApiFactory
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureTestServices(s => s.AddSingleton<IGameModule, PlatformTestModule>());
    }
}

public class RoomPlatformTests(PlatformApiFactory factory) : IClassFixture<PlatformApiFactory>
{
    private async Task<(HttpClient Client, string UserId)> SignInAsync(string email)
    {
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, email, "Tester");
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return (client, user.Id);
    }

    private static async Task<string> CreateRoomAsync(HttpClient c, object? options = null)
    {
        var res = await c.PostAsJsonAsync("/api/rooms", new { gameId = "platform-test", options });
        res.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("roomId").GetString()!;
    }

    [Fact]
    public async Task CreateRoom_CreatesRoomHostSeatAndJoinCode()
    {
        var (c, userId) = await SignInAsync("create@test.com");
        var roomId = await CreateRoomAsync(c, new { hello = 1 });

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var room = await db.Rooms.FindAsync(roomId);
        room!.HostId.Should().Be(userId);
        room.JoinCode.Should().MatchRegex("^[A-HJ-NP-Z2-9]{6}$");
        room.GameOptions!.RootElement.GetProperty("hello").GetInt32().Should().Be(1);
        (await db.RoomPlayers.CountAsync(rp => rp.RoomId == roomId && rp.SeatIndex == 0 && rp.UserId == userId))
            .Should().Be(1);
    }

    [Fact]
    public async Task GetRoom_ReturnsProjectedState_OmitsGameOptions_AndIncludesGameInfo()
    {
        var (c, _) = await SignInAsync("get@test.com");
        var roomId = await CreateRoomAsync(c, new { note = "x" });
        (await c.PostAsync($"/api/rooms/{roomId}/start", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);

        var body = await (await c.GetAsync($"/api/rooms/{roomId}")).Content.ReadFromJsonAsync<JsonElement>();

        body.TryGetProperty("gameOptions", out _).Should().BeFalse();
        body.GetProperty("gameState").TryGetProperty("secret", out _).Should().BeFalse();
        body.GetProperty("gameState").GetProperty("public").GetInt32().Should().Be(1);
        body.GetProperty("status").GetString().Should().Be("InProgress");
        body.GetProperty("gameName").GetString().Should().Be("Platform Test");
        body.GetProperty("minPlayers").GetInt32().Should().Be(1);
        body.GetProperty("maxPlayers").GetInt32().Should().Be(4);
        foreach (var f in new[] { "id", "gameId", "hostId", "joinCode", "stateVersion", "createdAt", "updatedAt", "expiresAt" })
            body.TryGetProperty(f, out _).Should().BeTrue(because: f);
    }

    [Fact]
    public async Task GetRoom_CustomRoom_ReadsMetaFromDefinitionOptions()
    {
        var (c, _) = await SignInAsync("custom@test.com");
        (await c.PostAsJsonAsync("/api/rooms", new { gameId = "custom", options = new { } })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        string roomId;
        using (var scope = factory.Services.CreateScope())
        {
            var host = (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Users.FirstAsync(u => u.Email == "custom@test.com")).Id;
            var options = JsonDocument.Parse("""{"definition":{"meta":{"name":"My Game","minPlayers":2,"maxPlayers":5}}}""");
            roomId = (await scope.ServiceProvider.GetRequiredService<RoomService>().CreateRoomAsync(host, "custom", options, CancellationToken.None)).Id;
        }

        var body = await (await c.GetAsync($"/api/rooms/{roomId}")).Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("gameName").GetString().Should().Be("My Game");
        body.GetProperty("minPlayers").GetInt32().Should().Be(2);
        body.GetProperty("maxPlayers").GetInt32().Should().Be(5);

        var lobby = await (await c.GetAsync("/api/lobby")).Content.ReadFromJsonAsync<JsonElement>();
        lobby.GetProperty("rooms").EnumerateArray()
            .Single(r => r.GetProperty("roomId").GetString() == roomId)
            .GetProperty("gameName").GetString().Should().Be("My Game");
    }

    [Fact]
    public async Task Start_WhenInitialStateThrowsArgumentException_Returns400AndRoomStaysWaiting()
    {
        var (c, _) = await SignInAsync("start@test.com");
        var roomId = await CreateRoomAsync(c, new { bad = true });

        var res = await c.PostAsync($"/api/rooms/{roomId}/start", null);

        res.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("message").GetString().Should().Be("Bad setup.");
        using var scope = factory.Services.CreateScope();
        var room = await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.FindAsync(roomId);
        room!.Status.ToString().Should().Be("Waiting");
        room.GameState.Should().BeNull();
    }

    [Theory]
    [InlineData(typeof(JsonException))]
    [InlineData(typeof(InvalidOperationException))]
    public void Dispatcher_ThrowingHandler_BecomesRejectionWithUnchangedState(Type exType)
    {
        var state = JsonDocument.Parse("""{"n":1}""");
        var ctx = new GameContext(state, JsonDocument.Parse("""{"type":"Nope"}"""), "p1", "r1", 3);
        var handler = new ThrowingHandler((Exception)Activator.CreateInstance(exType, "boom")!);

        var result = GameDispatcher.InvokeHandler(handler, ctx, NullLogger.Instance);

        result.RejectionReason.Should().Be("That action could not be processed.");
        result.NewState.Should().BeSameAs(state);
    }

    [Fact]
    public async Task ConcurrentJoinsByOneUser_SeatThemOnce_AndTheGameStarts()
    {
        var (host, _) = await SignInAsync("joinhost@test.com");
        var (guest, guestId) = await SignInAsync("joinguest@test.com");
        var roomId = await CreateRoomAsync(host, new { x = 1 });
        string code;
        using (var scope = factory.Services.CreateScope())
            code = (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.FindAsync(roomId))!.JoinCode;

        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => guest.PostAsJsonAsync("/api/rooms/join", new { code })));
        results.Should().OnlyContain(r => r.StatusCode == HttpStatusCode.OK);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            (await db.RoomPlayers.CountAsync(rp => rp.RoomId == roomId && rp.UserId == guestId)).Should().Be(1);
            (await db.RoomPlayers.Where(rp => rp.RoomId == roomId).Select(rp => rp.SeatIndex).OrderBy(x => x).ToListAsync())
                .Should().Equal(0, 1);
        }
        (await host.PostAsync($"/api/rooms/{roomId}/start", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task Join_RefusesAFullRoom_ForABuiltInAndACustomGame()
    {
        // built-in: platform-test allows 4
        var (host, _) = await SignInAsync("fullhost@test.com");
        var roomId = await CreateRoomAsync(host, new { x = 1 });
        string code;
        using (var scope = factory.Services.CreateScope())
            code = (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().Rooms.FindAsync(roomId))!.JoinCode;
        for (var i = 0; i < 3; i++)
        {
            var (g, _) = await SignInAsync($"fullguest{i}@test.com");
            (await g.PostAsJsonAsync("/api/rooms/join", new { code })).StatusCode.Should().Be(HttpStatusCode.OK);
        }
        var (late, _) = await SignInAsync("fulllate@test.com");
        (await late.PostAsJsonAsync("/api/rooms/join", new { code })).StatusCode.Should().Be(HttpStatusCode.Conflict);

        // custom: the definition says 2
        string customCode;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var hostId = (await db.Users.FirstAsync(u => u.Email == "fullhost@test.com")).Id;
            var options = JsonDocument.Parse("""{"definition":{"meta":{"name":"Duo","minPlayers":2,"maxPlayers":2}}}""");
            customCode = (await scope.ServiceProvider.GetRequiredService<RoomService>().CreateRoomAsync(hostId, "custom", options, CancellationToken.None)).JoinCode;
        }
        var (second, _) = await SignInAsync("fullsecond@test.com");
        (await second.PostAsJsonAsync("/api/rooms/join", new { code = customCode })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await late.PostAsJsonAsync("/api/rooms/join", new { code = customCode })).StatusCode.Should().Be(HttpStatusCode.Conflict);
    }
}
