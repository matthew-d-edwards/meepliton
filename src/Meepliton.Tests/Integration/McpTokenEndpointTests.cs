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

public class McpTokenEndpointTests(AuthApiFactory factory) : IClassFixture<AuthApiFactory>
{
    private static async Task<JsonElement> Body(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private async Task<HttpClient> SessionAsync(string name)
    {
        var email = $"{name}-{Guid.NewGuid():N}@test.com";
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, email, name);
        var client = factory.CreateClient();
        AuthTestHelpers.SetBearer(client, AuthTestHelpers.MintToken(scope, user));
        return client;
    }

    [Fact]
    public async Task Unauthenticated_IsRejected()
    {
        var anon = factory.CreateClient();
        (await anon.GetAsync("/api/auth/me/tokens")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anon.PostAsJsonAsync("/api/auth/me/tokens", new { name = "x", expiresInDays = 30 })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await anon.DeleteAsync("/api/auth/me/tokens/x")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Create_ShowsSecretOnce_StoresOnlyTheHash()
    {
        var me = await SessionAsync("creator");
        var res = await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = "  Claude Desktop ", expiresInDays = 30 });
        res.StatusCode.Should().Be(HttpStatusCode.Created);
        var created = await Body(res);
        var secret = created.GetProperty("token").GetString()!;
        secret.Should().StartWith("mpl_pat_");
        secret.Length.Should().BeGreaterThan(40);
        created.GetProperty("prefix").GetString().Should().Be(secret[..12]);
        created.GetProperty("name").GetString().Should().Be("Claude Desktop");
        created.GetProperty("expiresAt").GetDateTimeOffset().Should().BeCloseTo(DateTimeOffset.UtcNow.AddDays(30), TimeSpan.FromMinutes(5));

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var id = created.GetProperty("id").GetString();
            var row = await db.PersonalAccessTokens.AsNoTracking().SingleAsync(t => t.Id == id);
            row.TokenHash.Should().Be(PatService.Hash(secret)).And.NotContain("mpl_pat");
            row.TokenHash.Should().HaveLength(64);
            row.Scope.Should().Be("designer");
            (await db.PersonalAccessTokens.AsNoTracking().Select(t => t.TokenHash).ToListAsync()).Should().NotContain(secret);
        }

        // Listed without the secret.
        var list = await Body(await me.GetAsync("/api/auth/me/tokens"));
        list.GetArrayLength().Should().Be(1);
        list[0].TryGetProperty("token", out _).Should().BeFalse();
        list[0].TryGetProperty("tokenHash", out _).Should().BeFalse();
        list[0].GetProperty("prefix").GetString().Should().Be(secret[..12]);
        list[0].GetProperty("lastUsedAt").ValueKind.Should().Be(JsonValueKind.Null);

        // And the new token works on /mcp.
        var mcp = factory.CreateClient();
        mcp.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", secret);
        var (status, _) = await McpRpc.PostAsync(mcp, "tools/list", null);
        status.Should().Be(200);
    }

    [Theory]
    [InlineData(null, 30)]
    [InlineData("", 30)]
    [InlineData("   ", 30)]
    [InlineData("ok", 7)]
    [InlineData("ok", 0)]
    public async Task Create_RejectsBadInput(string? name, int days)
    {
        var me = await SessionAsync("badinput");
        (await me.PostAsJsonAsync("/api/auth/me/tokens", new { name, expiresInDays = days })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Create_RejectsLongName_AndDefaultsExpiryTo90Days()
    {
        var me = await SessionAsync("defaults");
        (await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = new string('x', 61), expiresInDays = 30 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var created = await Body(await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = "d" }));
        created.GetProperty("expiresAt").GetDateTimeOffset().Should().BeCloseTo(DateTimeOffset.UtcNow.AddDays(90), TimeSpan.FromMinutes(5));
    }

    [Fact]
    public async Task SixthActiveToken_Gets409_AndRevokingMakesRoom()
    {
        var me = await SessionAsync("limit");
        var ids = new List<string>();
        for (var i = 0; i < 5; i++)
        {
            var r = await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = $"t{i}", expiresInDays = 90 });
            r.StatusCode.Should().Be(HttpStatusCode.Created);
            ids.Add((await Body(r)).GetProperty("id").GetString()!);
        }
        (await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = "t6", expiresInDays = 90 })).StatusCode.Should().Be(HttpStatusCode.Conflict);

        (await me.DeleteAsync($"/api/auth/me/tokens/{ids[0]}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = "t6", expiresInDays = 90 })).StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task ExpiredTokens_DoNotCountTowardsTheLimit_AndAreNotListed()
    {
        var me = await SessionAsync("expired");
        for (var i = 0; i < 5; i++)
            (await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = $"t{i}", expiresInDays = 30 })).StatusCode.Should().Be(HttpStatusCode.Created);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var userId = (await db.Users.AsNoTracking().SingleAsync(u => u.DisplayName == "expired")).Id;
            foreach (var t in db.PersonalAccessTokens.Where(t => t.UserId == userId)) t.ExpiresAt = DateTimeOffset.UtcNow.AddDays(-1);
            await db.SaveChangesAsync();
        }
        (await Body(await me.GetAsync("/api/auth/me/tokens"))).GetArrayLength().Should().Be(0);
        (await me.PostAsJsonAsync("/api/auth/me/tokens", new { name = "fresh", expiresInDays = 30 })).StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Revoke_StopsTheToken_AndIsPrivateToItsOwner()
    {
        var owner = await McpTestUsers.CreateAsync(factory, "owner");
        var other = await SessionAsync("other");

        var tokenId = (await Body(await owner.Session.GetAsync("/api/auth/me/tokens")))[0].GetProperty("id").GetString()!;

        (await other.DeleteAsync($"/api/auth/me/tokens/{tokenId}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await McpRpc.PostAsync(owner.Mcp, "tools/list", null)).Status.Should().Be(200);

        (await owner.Session.DeleteAsync($"/api/auth/me/tokens/{tokenId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await McpRpc.PostAsync(owner.Mcp, "tools/list", null)).Status.Should().Be(401);
        (await Body(await owner.Session.GetAsync("/api/auth/me/tokens"))).GetArrayLength().Should().Be(0);
        (await owner.Session.DeleteAsync("/api/auth/me/tokens/nope")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Lists_OnlyTheCallersTokens()
    {
        var a = await McpTestUsers.CreateAsync(factory, "lista");
        var b = await McpTestUsers.CreateAsync(factory, "listb");
        var listA = await Body(await a.Session.GetAsync("/api/auth/me/tokens"));
        var listB = await Body(await b.Session.GetAsync("/api/auth/me/tokens"));
        listA.GetArrayLength().Should().Be(1);
        listB.GetArrayLength().Should().Be(1);
        listA[0].GetProperty("prefix").GetString().Should().Be(a.Pat[..12]);
    }
}
