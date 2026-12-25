using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Meepliton.Tests.Integration;

/// <summary>Who can reach /mcp, and what a personal access token can reach.</summary>
public class McpAuthTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private static readonly object InitParams = new
    {
        protocolVersion = "2025-06-18", capabilities = new { }, clientInfo = new { name = "test", version = "1" },
    };

    [Fact]
    public async Task ValidToken_ReachesMcp()
    {
        var p = await McpTestUsers.CreateAsync(factory, "valid");
        var (status, msg) = await McpRpc.PostAsync(p.Mcp, "initialize", InitParams);
        status.Should().Be(200);
        msg.GetProperty("result").GetProperty("serverInfo").GetProperty("name").GetString().Should().Be("meepliton");
    }

    [Fact]
    public async Task NoHeader_BadToken_Malformed_AreRejected()
    {
        var p = await McpTestUsers.CreateAsync(factory, "badtok");
        (await McpRpc.PostAsync(factory.CreateClient(), "initialize", InitParams)).Status.Should().Be(401);
        (await McpRpc.PostAsync(p.WithBearer("mpl_pat_" + new string('A', 43)), "initialize", InitParams)).Status.Should().Be(401);
        (await McpRpc.PostAsync(p.WithBearer("not-a-token"), "initialize", InitParams)).Status.Should().Be(401);
        (await McpRpc.PostAsync(p.WithBearer("mpl_pat_"), "initialize", InitParams)).Status.Should().Be(401);
    }

    [Fact]
    public async Task SessionCookieOrJwt_IsRejectedOnMcp()
    {
        var p = await McpTestUsers.CreateAsync(factory, "cookie");
        (await McpRpc.PostAsync(p.Session, "initialize", InitParams)).Status.Should().Be(401);

        // The browser's cookie, with no Authorization header at all.
        var jwt = p.Session.DefaultRequestHeaders.Authorization!.Parameter!;
        var client = factory.CreateClient();
        var req = new HttpRequestMessage(HttpMethod.Post, "/mcp") { Content = JsonContent.Create(new { jsonrpc = "2.0", id = 1, method = "initialize", @params = InitParams }) };
        req.Headers.Add("Cookie", $"meepliton_session={jwt}");
        req.Headers.Accept.ParseAdd("application/json");
        req.Headers.Accept.ParseAdd("text/event-stream");
        (await client.SendAsync(req)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Token_IsRejectedOnEveryNonMcpRoute()
    {
        var p = await McpTestUsers.CreateAsync(factory, "scope");
        foreach (var path in new[]
                 {
                     "/api/designer/definitions", "/api/auth/me", "/api/auth/me/tokens",
                     "/api/lobby", "/api/games", "/api/rooms/abc", "/api/rooms/abc/players", "/api/players/abc", "/api/leaderboard", "/api/assets/x",
                 })
            (await p.Mcp.GetAsync(path)).StatusCode.Should().Be(HttpStatusCode.Unauthorized, path);

        (await p.Mcp.PostAsJsonAsync("/api/designer/definitions", new { name = "x" })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await p.Mcp.PostAsJsonAsync("/api/auth/me/tokens", new { name = "x", expiresInDays = 30 })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await p.Mcp.DeleteAsync("/api/auth/me/tokens/abc")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task RevokedAndExpiredTokens_AreRejected()
    {
        var p = await McpTestUsers.CreateAsync(factory, "revoke");
        (await McpRpc.PostAsync(p.Mcp, "initialize", InitParams)).Status.Should().Be(200);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var hash = PatService.Hash(p.Pat);
            (await db.PersonalAccessTokens.SingleAsync(t => t.TokenHash == hash)).RevokedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync();
        }
        (await McpRpc.PostAsync(p.Mcp, "initialize", InitParams)).Status.Should().Be(401);

        var q = await McpTestUsers.CreateAsync(factory, "expire");
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var hash = PatService.Hash(q.Pat);
            (await db.PersonalAccessTokens.SingleAsync(t => t.TokenHash == hash)).ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync();
        }
        (await McpRpc.PostAsync(q.Mcp, "initialize", InitParams)).Status.Should().Be(401);
    }

    [Fact]
    public async Task FailedLoginLockout_DoesNotDisableTokens()
    {
        var p = await McpTestUsers.CreateAsync(factory, "locked");
        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<Microsoft.AspNetCore.Identity.UserManager<Meepliton.Api.Identity.ApplicationUser>>();
            var user = (await users.FindByIdAsync(p.Id))!;
            await users.SetLockoutEnabledAsync(user, true);
            await users.SetLockoutEndDateAsync(user, DateTimeOffset.UtcNow.AddHours(1));
        }
        (await McpRpc.PostAsync(p.Mcp, "initialize", InitParams)).Status.Should().Be(200);
    }

    [Fact]
    public async Task OversizedBody_Gets413()
    {
        var p = await McpTestUsers.CreateAsync(factory, "big");
        var req = new HttpRequestMessage(HttpMethod.Post, "/mcp") { Content = new StringContent(new string(' ', new Meepliton.Api.Services.McpOptions().MaxRequestBytes + 1), System.Text.Encoding.UTF8, "application/json") };
        req.Headers.Accept.ParseAdd("application/json");
        req.Headers.Accept.ParseAdd("text/event-stream");
        (await p.Mcp.SendAsync(req)).StatusCode.Should().Be(HttpStatusCode.RequestEntityTooLarge);
    }

    [Fact]
    public async Task LastUsedAt_IsRecorded()
    {
        var p = await McpTestUsers.CreateAsync(factory, "lastused");
        await McpRpc.PostAsync(p.Mcp, "initialize", InitParams);
        using var scope = factory.Services.CreateScope();
        var hash = PatService.Hash(p.Pat);
        (await scope.ServiceProvider.GetRequiredService<PlatformDbContext>().PersonalAccessTokens.AsNoTracking().SingleAsync(t => t.TokenHash == hash))
            .LastUsedAt.Should().NotBeNull();
    }
}
