using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

public class GameResultRecorderTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.UtcNow;

    [Fact]
    public void SingleWinner_OthersLose()
    {
        var rows = GameResultRecorder.BuildRows("r1", "chess", "Chess", ["a", "b", "c"], ["b"], Now);
        rows.Select(r => (r.PlayerId, r.Outcome)).Should().Equal(("a", "loss"), ("b", "win"), ("c", "loss"));
        rows.Should().OnlyContain(r => r.PlayerCount == 3 && r.RoomId == "r1" && r.GameKey == "chess");
    }

    [Fact]
    public void SeveralWinners_AllWin()
    {
        var rows = GameResultRecorder.BuildRows("r1", "k", "K", ["a", "b", "c"], ["a", "c"], Now);
        rows.Select(r => r.Outcome).Should().Equal("win", "loss", "win");
    }

    [Fact]
    public void NoWinners_IsDrawForEveryone()
    {
        var rows = GameResultRecorder.BuildRows("r1", "k", "K", ["a", "b"], [], Now);
        rows.Should().OnlyContain(r => r.Outcome == "draw");
    }

    [Fact]
    public void CustomRoom_UsesDefinitionKeyAndName()
    {
        var room = new Room
        {
            GameId = "custom",
            GameOptions = JsonDocument.Parse("""{"definitionId":"def-1","definition":{"meta":{"name":"My Game"}}}"""),
        };
        GameResultRecorder.ResolveGame(room, "Custom Game").Should().Be(("custom:def-1", "My Game"));
    }

    [Fact]
    public void CustomRoom_WithoutName_FallsBackToModuleName()
    {
        var room = new Room { GameId = "custom", GameOptions = JsonDocument.Parse("""{"definitionId":"d"}""") };
        GameResultRecorder.ResolveGame(room, "Custom Game").Should().Be(("custom:d", "Custom Game"));
    }

    [Fact]
    public void BuiltInRoom_UsesGameIdAndModuleName() =>
        GameResultRecorder.ResolveGame(new Room { GameId = "chess" }, "Chess").Should().Be(("chess", "Chess"));
}

public class PlayerEndpointTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private async Task<(HttpClient Client, string UserId)> SignInAsync(string email, string name = "Tester")
    {
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, email, name);
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return (client, user.Id);
    }

    private async Task SeedAsync(params GameResultRecord[] rows)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        db.GameResults.AddRange(rows);
        await db.SaveChangesAsync();
    }

    private static GameResultRecord Row(string player, string game, string outcome, DateTimeOffset? at = null, string? room = null) => new()
    {
        RoomId = room ?? Guid.NewGuid().ToString(), PlayerId = player, GameKey = game, GameName = game.ToUpperInvariant(),
        Outcome = outcome, PlayerCount = 2, FinishedAt = at ?? DateTimeOffset.UtcNow,
    };

    [Fact]
    public async Task Profile_ReturnsTotalsByGameAndRecentLimitedTo20_NewestFirst()
    {
        var (c, id) = await SignInAsync("prof@test.com", "Prof");
        var t0 = DateTimeOffset.UtcNow.AddDays(-1);
        var rows = new List<GameResultRecord>();
        for (var i = 0; i < 25; i++) rows.Add(Row(id, "pa", i % 5 == 0 ? "loss" : "win", t0.AddMinutes(i)));
        rows.Add(Row(id, "pb", "draw", t0.AddMinutes(100)));
        await SeedAsync(rows.ToArray());

        var res = await c.GetAsync($"/api/players/{id}");
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await res.Content.ReadAsStringAsync();
        body.Should().NotContain("prof@test.com");
        var j = JsonDocument.Parse(body).RootElement;

        j.GetProperty("displayName").GetString().Should().Be("Prof");
        var totals = j.GetProperty("totals");
        totals.GetProperty("played").GetInt32().Should().Be(26);
        totals.GetProperty("wins").GetInt32().Should().Be(20);
        totals.GetProperty("losses").GetInt32().Should().Be(5);
        totals.GetProperty("draws").GetInt32().Should().Be(1);

        var byGame = j.GetProperty("byGame").EnumerateArray().ToList();
        byGame.Should().HaveCount(2);
        byGame.Single(g => g.GetProperty("gameKey").GetString() == "pa").GetProperty("played").GetInt32().Should().Be(25);

        var recent = j.GetProperty("recent").EnumerateArray().ToList();
        recent.Should().HaveCount(20);
        recent[0].GetProperty("gameKey").GetString().Should().Be("pb");
        var times = recent.Select(r => r.GetProperty("finishedAt").GetDateTimeOffset()).ToList();
        times.Should().BeInDescendingOrder();
        j.GetProperty("designed").GetArrayLength().Should().Be(0);
        j.GetProperty("memberSince").ValueKind.Should().Be(JsonValueKind.String);
    }

    [Fact]
    public async Task Profile_UnknownPlayer_Returns404()
    {
        var (c, _) = await SignInAsync("nf@test.com");
        (await c.GetAsync("/api/players/nope")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Endpoints_RequireSignIn()
    {
        var anon = factory.CreateClient();
        (await anon.GetAsync("/api/players/x")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anon.GetAsync("/api/leaderboard")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Leaderboard_RanksByWinsThenWinRateThenFewerGames_AndFiltersByGame()
    {
        var (c, a) = await SignInAsync("lb-a@test.com", "A");
        var (_, b) = await SignInAsync("lb-b@test.com", "B");
        var (_, d) = await SignInAsync("lb-d@test.com", "D");
        var (_, e) = await SignInAsync("lb-e@test.com", "E");
        // A: 3 wins of 3. B: 2 wins of 2 (fewer wins). D: 2 wins of 4. E: 2 wins of 3. Order: A, B, E, D.
        var rows = new List<GameResultRecord>();
        for (var i = 0; i < 3; i++) rows.Add(Row(a, "lbg", "win"));
        for (var i = 0; i < 2; i++) rows.Add(Row(b, "lbg", "win"));
        for (var i = 0; i < 2; i++) { rows.Add(Row(d, "lbg", "win")); rows.Add(Row(d, "lbg", "loss")); }
        rows.Add(Row(e, "lbg", "win")); rows.Add(Row(e, "lbg", "win")); rows.Add(Row(e, "lbg", "loss"));
        rows.Add(Row(b, "lbother", "win")); rows.Add(Row(b, "lbother", "win")); rows.Add(Row(b, "lbother", "win"));
        await SeedAsync(rows.ToArray());

        var j = (await c.GetFromJsonAsync<JsonElement>("/api/leaderboard?game=lbg"));
        var entries = j.GetProperty("entries").EnumerateArray().ToList();
        entries.Select(x => x.GetProperty("playerId").GetString()).Should().Equal(a, b, e, d);
        entries.Select(x => x.GetProperty("rank").GetInt32()).Should().Equal(1, 2, 3, 4);
        entries[0].GetProperty("winRate").GetDouble().Should().Be(1.0);
        j.GetProperty("games").EnumerateArray().Select(g => g.GetProperty("gameKey").GetString())
            .Should().Contain(["lbg", "lbother"]);

        var all = await c.GetFromJsonAsync<JsonElement>("/api/leaderboard");
        all.GetProperty("entries").EnumerateArray()
            .Single(x => x.GetProperty("playerId").GetString() == b)
            .GetProperty("wins").GetInt32().Should().Be(5); // unfiltered counts every game
    }

    [Fact]
    public async Task Leaderboard_CapsAtFiftyAndNeverExposesEmail()
    {
        var (c, _) = await SignInAsync("cap@test.com", "Cap");
        var rows = new List<GameResultRecord>();
        using (var scope = factory.Services.CreateScope())
            for (var i = 0; i < 55; i++)
            {
                var u = await AuthTestHelpers.CreateUserAsync(scope, $"cap{i}@test.com", $"P{i}");
                rows.Add(Row(u.Id, "capg", "win"));
            }
        await SeedAsync(rows.ToArray());

        var res = await c.GetAsync("/api/leaderboard?game=capg");
        var body = await res.Content.ReadAsStringAsync();
        body.Should().NotContain("@test.com");
        JsonDocument.Parse(body).RootElement.GetProperty("entries").GetArrayLength().Should().Be(50);
    }
}
