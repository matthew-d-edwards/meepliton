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
    UserManager<ApplicationUser> users,
    TimeProvider clock)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string Scheme = "Pat";
    public const string PolicyName = "McpDesigner";
    public const string ScopeClaim = "scope";
    public const string TokenIdClaim = "pat_id";

    private static readonly TimeSpan LastUsedGranularity = TimeSpan.FromMinutes(1);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return AuthenticateResult.NoResult();
        var secret = header["Bearer ".Length..].Trim();
        if (!PatService.LooksLikeToken(secret)) return AuthenticateResult.Fail("Not a personal access token.");

        var hash = PatService.Hash(secret);
        var token = await db.PersonalAccessTokens.FirstOrDefaultAsync(t => t.TokenHash == hash, Context.RequestAborted);
        var now = clock.GetUtcNow();
        if (token is null || token.RevokedAt is not null || token.ExpiresAt <= now || token.Scope != PersonalAccessToken.DesignerScope)
            return AuthenticateResult.Fail("The token is not valid.");

        var user = await users.FindByIdAsync(token.UserId);
        if (user is null || await users.IsLockedOutAsync(user))
            return AuthenticateResult.Fail("The token is not valid.");

        if (token.LastUsedAt is null || now - token.LastUsedAt >= LastUsedGranularity)
        {
            token.LastUsedAt = now;
            try { await db.SaveChangesAsync(Context.RequestAborted); }
            catch (DbUpdateException) { /* last-used is best effort */ }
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
