using System.Security.Claims;
using Meepliton.Api.Services;
using Microsoft.Extensions.Options;

namespace Meepliton.Api.Endpoints;

/// <summary>Personal access tokens for the MCP endpoint. Session-cookie auth only: a token can never manage tokens.</summary>
public static class TokenEndpoints
{
    public sealed record CreateTokenRequest(string? Name, int ExpiresInDays = PatService.DefaultLifetimeDays);

    public static void MapTokenEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/auth/me/tokens").RequireAuthorization();

        group.MapGet("/", async (HttpContext ctx, PatService pats, CancellationToken ct) =>
        {
            var rows = await pats.ListActiveAsync(UserId(ctx), ct);
            return Results.Ok(rows.Select(t => new
            {
                id = t.Id, name = t.Name, prefix = t.Prefix,
                createdAt = t.CreatedAt, expiresAt = t.ExpiresAt, lastUsedAt = t.LastUsedAt,
            }));
        });

        group.MapPost("/", async (CreateTokenRequest req, HttpContext ctx, PatService pats, CancellationToken ct) =>
        {
            var name = req.Name?.Trim();
            if (string.IsNullOrEmpty(name) || name.Length > 60)
                return Results.BadRequest(new { message = "Give the token a name of up to 60 characters." });
            if (!PatService.AllowedLifetimesDays.Contains(req.ExpiresInDays))
                return Results.BadRequest(new { message = "expiresInDays must be 30, 90 or 365." });

            var (outcome, created) = await pats.CreateAsync(UserId(ctx), name, req.ExpiresInDays, ct);
            if (outcome == PatService.CreateOutcome.LimitReached)
                return Results.Conflict(new { message = $"You can have at most 5 active tokens. Revoke one to make room." });

            var t = created!.Token;
            return Results.Created($"/api/auth/me/tokens/{t.Id}",
                new { id = t.Id, name = t.Name, prefix = t.Prefix, expiresAt = t.ExpiresAt, token = created.Secret });
        });

        group.MapGet("/info", (IOptions<McpOptions> options) =>
            Results.Ok(new { mcpUrl = string.IsNullOrWhiteSpace(options.Value.PublicUrl) ? null : options.Value.PublicUrl }));

        group.MapDelete("/", async (HttpContext ctx, PatService pats, CancellationToken ct) =>
        {
            await pats.RevokeAllAsync(UserId(ctx), ct);
            return Results.NoContent();
        });

        group.MapDelete("/{id}", async (string id, HttpContext ctx, PatService pats, CancellationToken ct) =>
            await pats.RevokeAsync(UserId(ctx), id, ct)
                ? Results.NoContent()
                : Results.NotFound(new { message = "Token not found." }));
    }

    private static string UserId(HttpContext ctx) => ctx.User.FindFirstValue(ClaimTypes.NameIdentifier)!;
}
