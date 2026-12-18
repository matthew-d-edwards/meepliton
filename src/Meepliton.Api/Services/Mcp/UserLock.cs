using System.Security.Cryptography;
using System.Text;
using Meepliton.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Services;

/// <summary>
/// Serialises a check-then-write per user. In one process a striped semaphore does it; across replicas, on Postgres, the work also
/// runs in a transaction that holds <c>pg_advisory_xact_lock</c> on a hash of the user id (a no-op on other providers, such as
/// the InMemory one in tests, where the semaphore alone covers a single process).
/// </summary>
public static class UserLock
{
    private static readonly SemaphoreSlim[] Stripes = Enumerable.Range(0, 256).Select(_ => new SemaphoreSlim(1, 1)).ToArray();

    /// <summary>Runs <paramref name="body"/> while holding the lock for (<paramref name="area"/>, <paramref name="userId"/>).</summary>
    public static async Task<T> RunAsync<T>(PlatformDbContext db, string area, string userId, Func<Task<T>> body, CancellationToken ct)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes($"{area}:{userId}"));
        var stripe = Stripes[hash[0]];
        await stripe.WaitAsync(ct);
        try
        {
            if (!db.Database.IsNpgsql()) return await body();

            // The retrying execution strategy refuses transactions it did not start, so the whole unit runs inside it.
            var strategy = db.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await db.Database.BeginTransactionAsync(ct);
                var key = BitConverter.ToInt64(hash, 8);
                await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock({0})", [key], ct);
                var result = await body();
                await tx.CommitAsync(ct);
                return result;
            });
        }
        finally
        {
            stripe.Release();
        }
    }
}
