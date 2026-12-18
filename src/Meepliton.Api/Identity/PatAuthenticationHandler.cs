using System.Security.Claims;
using System.Text.Encodings.Web;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Meepliton.Api.Identity;

/// <summary>
/// Authenticates a personal access token sent as <c>Authorization: Bearer mpl_pat_...</c>. Used only by the policy on <c>/mcp</c>;
/// it is not a default scheme, so a token never authenticates any other route, and it never reads the session cookie.
/// The principal carries the user id, <c>scope=designer</c> and <c>pat_id</c>, and never a role (so never <c>Admin</c>).
/// </summary>
public sealed class PatAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    PlatformDbContext db,
    IServiceScopeFactory scopes,
    UserManager<ApplicationUser> users,
    TimeProvider clock)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string Scheme = "Pat";
    public const string PolicyName = "McpDesigner";
    public const string ScopeClaim = "scope";
    public const string TokenIdClaim = "pat_id";

    private static readonly TimeSpan LastUsedGranularity = TimeSpan.FromMinutes(1);

    /// <summary>Records last use in a scope of its own; leaves nothing pending on the request's context and never fails authentication.</summary>
    private async Task TouchAsync(string tokenId, DateTimeOffset now)
    {
        try
        {
            using var scope = scopes.CreateScope();
            var own = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var row = await own.PersonalAccessTokens.FirstOrDefaultAsync(t => t.Id == tokenId);
            if (row is null) return;
            row.LastUsedAt = now;
            await own.SaveChangesAsync();
        }
        catch (Exception e)
        {
            Logger.LogWarning(e, "Could not record when a token was last used");
        }
    }

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return AuthenticateResult.NoResult();
        var secret = header["Bearer ".Length..].Trim();
        if (!PatService.LooksLikeToken(secret)) return AuthenticateResult.Fail("Not a personal access token.");

        var hash = PatService.Hash(secret);
        var token = await db.PersonalAccessTokens.AsNoTracking().FirstOrDefaultAsync(t => t.TokenHash == hash, Context.RequestAborted);
        var now = clock.GetUtcNow();
        if (token is null || token.RevokedAt is not null || token.ExpiresAt <= now || token.Scope != PersonalAccessToken.DesignerScope)
            return AuthenticateResult.Fail("The token is not valid.");

        var user = await users.FindByIdAsync(token.UserId);
        // A failed-login lockout protects the password form; it does not disable tokens. The user model has no other disabled flag.
        if (user is null)
            return AuthenticateResult.Fail("The token is not valid.");

        if (token.LastUsedAt is null || now - token.LastUsedAt >= LastUsedGranularity)
        {
            await TouchAsync(token.Id, now);
        }

        var identity = new ClaimsIdentity(
        [
            new Claim(ClaimTypes.NameIdentifier, token.UserId),
            new Claim(ScopeClaim, token.Scope),
            new Claim(TokenIdClaim, token.Id),
        ], Scheme);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme));
    }
}
