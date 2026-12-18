using System.Security.Cryptography;
using System.Text;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Services;

/// <summary>Creates, lists, revokes and looks up personal access tokens for the MCP endpoint.</summary>
public class PatService(PlatformDbContext db, TimeProvider clock)
{
    public const string Prefix = "mpl_pat_";
    public static readonly int[] AllowedLifetimesDays = [30, 90, 365];
    public const int DefaultLifetimeDays = 90;

    public sealed record Created(PersonalAccessToken Token, string Secret);

    public enum CreateOutcome { Created, LimitReached }

    /// <summary>The SHA-256 of the secret as lower-case hex. A slow hash adds nothing: the secret has 256 bits of entropy.</summary>
    public static string Hash(string secret) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(secret)));

    public static bool LooksLikeToken(string? value) =>
        value is { Length: > 20 and < 128 } && value.StartsWith(Prefix, StringComparison.Ordinal);

    public async Task<(CreateOutcome Outcome, Created? Created)> CreateAsync(string userId, string name, int expiresInDays, CancellationToken ct)
    {
        return await UserLock.RunAsync(db, "pat", userId, () => CreateLockedAsync(userId, name, expiresInDays, ct), ct);
    }

    private async Task<(CreateOutcome Outcome, Created? Created)> CreateLockedAsync(string userId, string name, int expiresInDays, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var active = await db.PersonalAccessTokens
            .CountAsync(t => t.UserId == userId && t.RevokedAt == null && t.ExpiresAt > now, ct);
        if (active >= PersonalAccessToken.MaxActivePerUser) return (CreateOutcome.LimitReached, null);

        var secret = Prefix + Base64Url(RandomNumberGenerator.GetBytes(32));
        var token = new PersonalAccessToken
        {
            UserId = userId,
            Name = name,
            Prefix = secret[..12],
            TokenHash = Hash(secret),
            CreatedAt = now,
            ExpiresAt = now.AddDays(expiresInDays),
        };
        db.PersonalAccessTokens.Add(token);
        await db.SaveChangesAsync(ct);
        return (CreateOutcome.Created, new Created(token, secret));
    }

    public async Task<List<PersonalAccessToken>> ListActiveAsync(string userId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var rows = await db.PersonalAccessTokens.AsNoTracking()
            .Where(t => t.UserId == userId && t.RevokedAt == null && t.ExpiresAt > now)
            .ToListAsync(ct);
        return [.. rows.OrderByDescending(t => t.CreatedAt)];
    }

    /// <summary>Revokes one of the user's own tokens. False when it is not theirs or does not exist.</summary>
    public async Task<bool> RevokeAsync(string userId, string id, CancellationToken ct)
    {
        var token = await db.PersonalAccessTokens.FirstOrDefaultAsync(t => t.Id == id && t.UserId == userId, ct);
        if (token is null) return false;
        token.RevokedAt ??= clock.GetUtcNow();
        await db.SaveChangesAsync(ct);
        return true;
    }

    /// <summary>Revokes every active token of the user (a password reset or change, or "sign out everywhere"). Returns how many.</summary>
    public async Task<int> RevokeAllAsync(string userId, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var active = await db.PersonalAccessTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ToListAsync(ct);
        foreach (var t in active) t.RevokedAt = now;
        if (active.Count > 0) await db.SaveChangesAsync(ct);
        return active.Count;
    }

    private static string Base64Url(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
