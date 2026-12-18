using System.Text.Json;
using Meepliton.Api.Identity;
using Meepliton.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Data;

public class PlatformDbContext(DbContextOptions<PlatformDbContext> options)
    : IdentityDbContext<ApplicationUser>(options)
{
    public DbSet<Room>       Rooms       => Set<Room>();
    public DbSet<RoomPlayer> RoomPlayers => Set<RoomPlayer>();
    public DbSet<ActionLog>  ActionLog   => Set<ActionLog>();
    public DbSet<Game>       Games       => Set<Game>();
    public DbSet<GameDefinition> GameDefinitions => Set<GameDefinition>();
    public DbSet<GameDefinitionMember> GameDefinitionMembers => Set<GameDefinitionMember>();
    public DbSet<GameAsset> GameAssets => Set<GameAsset>();
    public DbSet<GameResultRecord> GameResults => Set<GameResultRecord>();
    public DbSet<PersonalAccessToken> PersonalAccessTokens => Set<PersonalAccessToken>();
    public DbSet<McpAuditEntry> McpAudit => Set<McpAuditEntry>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder); // MUST be called first — sets up all Identity tables

        // Rename Identity tables to snake_case
        builder.Entity<ApplicationUser>().ToTable("users");
        builder.Entity<IdentityRole>().ToTable("roles");
        builder.Entity<IdentityUserRole<string>>().ToTable("user_roles");
        builder.Entity<IdentityUserClaim<string>>().ToTable("user_claims");
        builder.Entity<IdentityUserLogin<string>>().ToTable("user_logins");
        builder.Entity<IdentityUserToken<string>>().ToTable("user_tokens");
        builder.Entity<IdentityRoleClaim<string>>().ToTable("role_claims");

        builder.Entity<Room>(e =>
        {
            e.ToTable("rooms");
            e.Property(r => r.Status)
             .HasConversion<string>()
             .HasDefaultValue(RoomStatus.Waiting);
            // state_version is incremented on every write so the action log has a monotonic
            // sequence number. Serialization is handled by SELECT FOR UPDATE in GameDispatcher,
            // not by an optimistic concurrency token.
            // Value converters let the InMemory provider (used in tests) handle JsonDocument.
            // Npgsql still stores the value as JSONB; it just receives/returns a JSON string.
            e.Property(r => r.GameState)
             .HasColumnType("jsonb")
             .HasConversion(
                 v => v == null ? null : v.RootElement.GetRawText(),
                 v => v == null ? null : JsonDocument.Parse(v));
            e.HasIndex(r => r.DefinitionId);
            e.Property(r => r.GameOptions)
             .HasColumnType("jsonb")
             .HasConversion(
                 v => v == null ? null : v.RootElement.GetRawText(),
                 v => v == null ? null : JsonDocument.Parse(v));
        });
        builder.Entity<RoomPlayer>(e =>
        {
            e.ToTable("room_players");
            e.HasIndex(rp => new { rp.RoomId, rp.UserId }).IsUnique();
            e.HasIndex(rp => new { rp.RoomId, rp.SeatIndex }).IsUnique();
        });
        builder.Entity<ActionLog>(e =>
        {
            e.ToTable("action_log");
            e.Property(a => a.Action)
             .HasColumnType("jsonb")
             .HasConversion(
                 v => v.RootElement.GetRawText(),
                 v => JsonDocument.Parse(v));
        });
        builder.Entity<Game>().ToTable("games");
        builder.Entity<GameResultRecord>(e =>
        {
            e.ToTable("game_results");
            e.HasIndex(r => new { r.RoomId, r.PlayerId }).IsUnique();
            e.HasIndex(r => r.PlayerId);
            e.HasIndex(r => r.GameKey);
        });
        builder.Entity<GameDefinition>(e =>
        {
            e.ToTable("game_definitions");
            e.HasIndex(d => d.OwnerId);
            e.HasIndex(d => d.ExtendsId);
            e.Property(d => d.Visibility).HasDefaultValue("private");
            e.Property(d => d.AllowCopy).HasDefaultValue(false);
            // Optimistic concurrency: a stale PUT must not overwrite a newer revision.
            e.Property(d => d.Revision).IsConcurrencyToken();
            e.Property(d => d.Content)
             .HasColumnType("jsonb")
             .HasConversion(
                 v => v.RootElement.GetRawText(),
                 v => JsonDocument.Parse(v));
        });
        builder.Entity<GameDefinitionMember>(e =>
        {
            e.ToTable("game_definition_members");
            e.HasIndex(m => new { m.DefinitionId, m.UserId }).IsUnique();
            e.HasIndex(m => m.UserId);
        });
        builder.Entity<PersonalAccessToken>(e =>
        {
            e.ToTable("personal_access_tokens");
            e.Property(t => t.Name).HasMaxLength(60);
            e.Property(t => t.Prefix).HasMaxLength(12);
            e.Property(t => t.TokenHash).HasMaxLength(64);
            e.Property(t => t.Scope).HasMaxLength(20);
            e.HasIndex(t => t.TokenHash).IsUnique();
            e.HasIndex(t => t.UserId);
            // App-enforced link to the user, with cascade so deleting an account removes its tokens.
            e.HasOne<ApplicationUser>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<McpAuditEntry>(e =>
        {
            e.ToTable("mcp_audit");
            e.Property(a => a.Tool).HasMaxLength(40);
            e.Property(a => a.Outcome).HasMaxLength(40);
            e.HasIndex(a => new { a.UserId, a.CreatedAt });
        });
        builder.Entity<GameAsset>(e =>
        {
            e.ToTable("game_assets");
            e.HasIndex(a => a.DefinitionId);
            e.Property(a => a.Data).HasColumnType("bytea");
        });
    }
}
