using System.Security.Claims;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Services;

/// <summary>The signed-in user making a designer request.</summary>
public sealed record DesignerCaller(string UserId, bool IsAdmin)
{
    public static DesignerCaller From(ClaimsPrincipal user) =>
        new(user.FindFirst(ClaimTypes.NameIdentifier)?.Value!, user.IsInRole("Admin"));
}

/// <summary>
/// What one caller may do with one definition. Built only by <see cref="DefinitionAccess"/>, which
/// returns null (so the endpoint answers 404, never 403) when the caller may not even see the game.
/// </summary>
/// <remarks>
/// Role x operation (Y = allowed, - = refused). "Viewer" is any signed-in user looking at a public
/// game or an example. Examples are never editable, deletable or re-shareable by anyone.
/// <code>
/// Operation                         Owner  Editor  Tester  Viewer  Admin (not owner)
/// See / get / list art              Y      Y       Y       Y       Y   (viewer: only public or example)
/// Play (create a room)              Y      Y       Y       Y       -   (admin plays only as viewer, public games)
/// Edit content, upload/delete art   Y      Y       -       -       -
/// Copy (create from template)       Y      AllowCopy  AllowCopy  AllowCopy  AllowCopy  (examples: always)
/// Delete                            Y      -       -       -       Y
/// Make public / set AllowCopy       Y      -       -       -       -
/// Make private                      Y      -       -       -       Y
/// List members                      Y      Y       -       -       Y
/// Add member                        Y      -       -       -       -
/// Remove another member             Y      -       -       -       -
/// Remove self                       (n/a)  Y       Y       -       -
/// Read art bytes                    as "see", plus anyone seated in a custom room that names this game
/// </code>
/// </remarks>
public sealed record DefinitionPermissions(GameDefinition Def, DesignerCaller Caller, string? MemberRole)
{
    public bool IsOwner  => Def.OwnerId is not null && Def.OwnerId == Caller.UserId;
    public bool IsPublic => Def.IsExample || Def.Visibility == "public";
    public bool CanSee   => IsOwner || MemberRole is not null || Caller.IsAdmin || IsPublic;
    public bool CanEdit  => !Def.IsExample && (IsOwner || MemberRole == "editor");
    public bool CanPlay  => IsOwner || MemberRole is not null || IsPublic;
    public bool CanCopy  => CanSee && (IsOwner || Def.IsExample || Def.AllowCopy);
    public bool CanDelete => !Def.IsExample && (IsOwner || Caller.IsAdmin);
    /// <summary>Owner may set public/private and AllowCopy; an admin who is not the owner may only take a game down.</summary>
    public bool CanChangeSharing => !Def.IsExample && (IsOwner || Caller.IsAdmin);
    public bool CanPublish => !Def.IsExample && IsOwner;
    public bool CanListMembers => IsOwner || MemberRole == "editor" || Caller.IsAdmin;
    public bool CanManageMembers => IsOwner;
    public bool CanRemoveMember(string userId) => IsOwner || userId == Caller.UserId;
    public string Role => IsOwner ? "owner" : MemberRole ?? "viewer";
}

/// <summary>
/// The single place that answers "what may this caller do with this definition". Every designer,
/// sharing, art and try-out service asks it; none of them re-implements a rule.
/// </summary>
public class DefinitionAccess(PlatformDbContext db)
{
    /// <summary>
    /// Whether the owner of an expansion may build on <paramref name="parent"/> right now: the parent's owner always may, anyone else
    /// only when the parent is an example or allows copies. Checked when attaching, listing, revalidating and choosing expansions.
    /// </summary>
    public static bool MayExtend(GameDefinition parent, string? expansionOwnerId) =>
        parent.IsExample || parent.AllowCopy || (parent.OwnerId is not null && parent.OwnerId == expansionOwnerId);

    /// <summary>Loads the (tracked) definition with the caller's permissions, or null if missing or not visible.</summary>
    public async Task<DefinitionPermissions?> LoadAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var def = await db.GameDefinitions.FirstOrDefaultAsync(d => d.Id == id, ct);
        if (def is null) return null;
        var role = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.DefinitionId == id && m.UserId == caller.UserId)
            .Select(m => m.Role).FirstOrDefaultAsync(ct);
        var access = new DefinitionPermissions(def, caller, role);
        return access.CanSee ? access : null;
    }

    /// <summary>
    /// True when the user is seated in a custom room whose stored options name this definition, so
    /// people invited by join code can see a private game's art. Only the platform writes
    /// <c>definitionId</c> (see <see cref="RoomService.CreateRoomAsync"/> callers), after a play check.
    /// </summary>
    public async Task<bool> IsSeatedInRoomOfAsync(string definitionId, string userId, CancellationToken ct)
    {
        var seatedInBase = await db.RoomPlayers.AsNoTracking()
            .Where(rp => rp.UserId == userId)
            .Join(db.Rooms.AsNoTracking().Where(r => r.DefinitionId == definitionId && r.Status != RoomStatus.Closed),
                rp => rp.RoomId, r => r.Id, (rp, r) => r.Id)
            .AnyAsync(ct);
        if (seatedInBase) return true;

        // An expansion's art is stored under the expansion's own id, while the room's DefinitionId is the base game. The room keeps the
        // chosen expansion ids in its options (validated when the room was made), so look there. The stored list is inside JSON, so it
        // cannot be indexed; the lookup is bounded by the rooms this one user is seated in that are not closed (the RoomPlayers.UserId
        // lookup narrows it first), and only the small options of custom rooms are read.
        var options = await db.RoomPlayers.AsNoTracking()
            .Where(rp => rp.UserId == userId)
            .Join(db.Rooms.AsNoTracking().Where(r => r.GameId == "custom" && r.Status != RoomStatus.Closed && r.DefinitionId != null),
                rp => rp.RoomId, r => r.Id, (rp, r) => r.GameOptions)
            .ToListAsync(ct);
        return options.Any(o => ReadExpansionIds(o).Contains(definitionId));
    }

    internal static IEnumerable<string> ReadExpansionIds(System.Text.Json.JsonDocument? options)
    {
        if (options?.RootElement is not { ValueKind: System.Text.Json.JsonValueKind.Object } root ||
            !root.TryGetProperty("expansionIds", out var ids) || ids.ValueKind != System.Text.Json.JsonValueKind.Array)
            yield break;
        foreach (var id in ids.EnumerateArray())
            if (id.ValueKind == System.Text.Json.JsonValueKind.String && id.GetString() is { } s) yield return s;
    }

    /// <summary>
    /// Of the given <c>custom:&lt;definitionId&gt;</c> game keys, the ones whose name the caller may see:
    /// games they can see, plus games they have played themselves (they were shown the name in the room).
    /// Keys that are not <c>custom:</c> keys are not judged here.
    /// </summary>
    public async Task<HashSet<string>> VisibleCustomKeysAsync(DesignerCaller caller, IEnumerable<string> gameKeys, CancellationToken ct)
    {
        var customKeys = gameKeys.Where(k => k.StartsWith("custom:", StringComparison.Ordinal)).Distinct().ToList();
        if (customKeys.Count == 0) return [];
        var ids = customKeys.Select(k => k["custom:".Length..]).ToList();

        var memberOf = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.UserId == caller.UserId && ids.Contains(m.DefinitionId))
            .Select(m => m.DefinitionId).ToListAsync(ct);
        var seeable = await db.GameDefinitions.AsNoTracking()
            .Where(d => ids.Contains(d.Id) &&
                        (caller.IsAdmin || d.OwnerId == caller.UserId || d.IsExample || d.Visibility == "public" || memberOf.Contains(d.Id)))
            .Select(d => d.Id).ToListAsync(ct);
        var played = await db.GameResults.AsNoTracking()
            .Where(r => r.PlayerId == caller.UserId && customKeys.Contains(r.GameKey))
            .Select(r => r.GameKey).Distinct().ToListAsync(ct);

        var visible = seeable.Select(id => "custom:" + id).ToHashSet();
        visible.UnionWith(played);
        return visible;
    }

    /// <summary>True when the user is seated in the room.</summary>
    public Task<bool> IsSeatedAsync(string roomId, string userId, CancellationToken ct) =>
        db.RoomPlayers.AsNoTracking().AnyAsync(rp => rp.RoomId == roomId && rp.UserId == userId, ct);
}
