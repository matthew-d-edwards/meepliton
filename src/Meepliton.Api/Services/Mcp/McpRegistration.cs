using System.Diagnostics;
using System.Text.Json;
using Meepliton.Api.Data;
using Meepliton.Api.Identity;
using Meepliton.Api.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using System.Threading.RateLimiting;

namespace Meepliton.Api.Services;

/// <summary>Wiring for the MCP endpoint: the token scheme and policy, the rate limiter, the SDK server and the audit filter.</summary>
public static class McpRegistration
{
    private static readonly HashSet<string> KnownTools =
    [
        "get_catalog", "get_format_section", "list_games", "get_game", "create_game", "update_game", "patch_game",
        "delete_game", "validate_game", "parse_rule_text", "format_rule", "simulate_games", "preview_actions", "create_test_room",
    ];

    public const string Instructions =
        "Read get_format_section with \"index\" and get_catalog first; prefer patch_game with @id paths over update_game.";

    public static AuthenticationBuilder AddPatScheme(this AuthenticationBuilder auth) =>
        auth.AddScheme<AuthenticationSchemeOptions, PatAuthenticationHandler>(PatAuthenticationHandler.Scheme, _ => { });

    public static IServiceCollection AddMcpPlatform(this IServiceCollection services, IConfiguration config)
    {
        services.Configure<McpOptions>(config.GetSection(McpOptions.Section));
        services.AddHttpContextAccessor();
        services.AddScoped<PatService>();
        services.AddScoped<McpBudgets>();

        services.AddAuthorizationBuilder().AddPolicy(PatAuthenticationHandler.PolicyName, p => p
            .AddAuthenticationSchemes(PatAuthenticationHandler.Scheme)
            .RequireAuthenticatedUser()
            .RequireClaim(PatAuthenticationHandler.ScopeClaim, PersonalAccessToken.DesignerScope));

        // 60 calls a minute and 1,000 a day per token. Runs after authorization so the token's id is known.
        services.AddRateLimiter(_ => { });
        services.AddOptions<RateLimiterOptions>().Configure<IOptions<McpOptions>>((limiter, mcp) =>
        {
            var o = mcp.Value;
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            limiter.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                Window(o.CallsPerMinute, TimeSpan.FromMinutes(1), "minute"),
                Window(o.CallsPerDay, TimeSpan.FromDays(1), "day"));
            limiter.OnRejected = async (context, ct) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
                    context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retry.TotalSeconds)).ToString();
                context.HttpContext.Response.ContentType = "application/json";
                await context.HttpContext.Response.WriteAsync(
                    JsonSerializer.Serialize(new { code = "rate_limited", message = "Too many calls. Wait a moment and try again." }), ct);
            };
        });

        services.AddMcpServer(server =>
            {
                server.ServerInfo = new Implementation { Name = "meepliton", Version = "1.0.0" };
                server.ServerInstructions = Instructions;
            })
            .WithHttpTransport(http => http.Stateless = true)
            .WithTools<McpTools>()
            .WithResources<McpResources>()
            .WithPrompts<McpPrompts>()
            .WithRequestFilters(filters => filters.AddCallToolFilter(AuditFilter));
        return services;
    }

    private static PartitionedRateLimiter<HttpContext> Window(int limit, TimeSpan window, string name) =>
        PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
        {
            var token = ctx.Request.Path.StartsWithSegments("/mcp") ? ctx.User.FindFirst(PatAuthenticationHandler.TokenIdClaim)?.Value : null;
            return token is null
                ? RateLimitPartition.GetNoLimiter(name)
                : RateLimitPartition.GetFixedWindowLimiter($"{name}:{token}", _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = limit, Window = window, QueueLimit = 0, AutoReplenishment = true,
                });
        });

    /// <summary>One audit row per tools/call: who, which token, tool, game id, outcome, time, sizes, units. Never any content.</summary>
    private static McpRequestHandler<CallToolRequestParams, CallToolResult> AuditFilter(McpRequestHandler<CallToolRequestParams, CallToolResult> next) =>
        async (request, ct) =>
        {
            var http = request.Services!.GetRequiredService<IHttpContextAccessor>().HttpContext;
            var watch = Stopwatch.StartNew();
            string? failure = null;
            CallToolResult? result = null;
            try
            {
                result = await next(request, ct);
                return result;
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                failure = "error";
                throw;
            }
            finally
            {
                if (http is not null) await WriteAuditAsync(http, request, result, failure, watch.ElapsedMilliseconds);
            }
        };

    private static async Task WriteAuditAsync(
        HttpContext http, RequestContext<CallToolRequestParams> request, CallToolResult? result, string? failure, long elapsedMs)
    {
        try
        {
            var info = http.Items[McpCallInfo.ItemKey] as McpCallInfo;
            var userId = http.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            var tokenId = http.User.FindFirst(PatAuthenticationHandler.TokenIdClaim)?.Value;
            if (userId is null || tokenId is null) return;

            var inputBytes = request.Params?.Arguments is { } args ? JsonSerializer.SerializeToUtf8Bytes(args).Length : 0;
            var outputBytes = result is null ? 0 : JsonSerializer.SerializeToUtf8Bytes(result.Content).Length;
            var tool = request.Params?.Name ?? "";
            // A scope of its own: the request's context may hold half-finished work from the tool.
            using var scope = http.RequestServices.GetRequiredService<IServiceScopeFactory>().CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();

            // Only the id of a game that exists: whatever else a caller typed as an id is not kept.
            var gameId = info?.DefinitionId;
            if (gameId is not null && (gameId.Length > 64 || !await db.GameDefinitions.AsNoTracking().AnyAsync(d => d.Id == gameId)))
                gameId = null;

            var entry = new McpAuditEntry
            {
                UserId = userId,
                TokenId = tokenId,
                Tool = KnownTools.Contains(tool) ? tool : "unknown", // what a caller typed as a tool name is not kept
                DefinitionId = gameId,
                Outcome = failure ?? (result?.IsError == true ? info?.Outcome ?? "error" : "ok"),
                DurationMs = (int)Math.Min(elapsedMs, int.MaxValue),
                InputBytes = inputBytes,
                OutputBytes = outputBytes,
                Units = result?.IsError == true || failure is not null ? 0 : info?.Units ?? 0,
                CreatedAt = http.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow(),
            };
            db.McpAudit.Add(entry);
            await db.SaveChangesAsync(CancellationToken.None);
        }
        catch (Exception e)
        {
            http.RequestServices.GetService<ILoggerFactory>()?.CreateLogger("Mcp.Audit").LogError(e, "Could not write an audit row");
        }
    }
}
