using Meepliton.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Meepliton.Api.Services;

/// <summary>Removes MCP audit rows older than <see cref="McpOptions.AuditRetentionDays"/>.</summary>
public static class McpAuditPurger
{
    public static async Task<int> PurgeAsync(PlatformDbContext db, int retentionDays, DateTimeOffset now, CancellationToken ct)
    {
        var cutoff = now.AddDays(-retentionDays);
        if (db.Database.IsRelational())
            return await db.McpAudit.Where(a => a.CreatedAt < cutoff).ExecuteDeleteAsync(ct);

        var old = await db.McpAudit.Where(a => a.CreatedAt < cutoff).ToListAsync(ct);
        db.McpAudit.RemoveRange(old);
        await db.SaveChangesAsync(ct);
        return old.Count;
    }
}

/// <summary>Purges old audit rows once a day while the app runs (the startup step covers the moment it starts).</summary>
public sealed class McpAuditPurgeService(IServiceScopeFactory scopes, IOptions<McpOptions> options, TimeProvider clock, ILogger<McpAuditPurgeService> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromDays(1));
        try
        {
            do
            {
                try
                {
                    using var scope = scopes.CreateScope();
                    var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
                    var removed = await McpAuditPurger.PurgeAsync(db, options.Value.AuditRetentionDays, clock.GetUtcNow(), stoppingToken);
                    if (removed > 0) log.LogInformation("Removed {Count} MCP audit rows past retention.", removed);
                }
                catch (Exception e) when (e is not OperationCanceledException)
                {
                    log.LogWarning(e, "Could not remove old MCP audit rows; will try again tomorrow.");
                }
            } while (await timer.WaitForNextTickAsync(stoppingToken));
        }
        catch (OperationCanceledException) { /* shutting down */ }
    }
}
