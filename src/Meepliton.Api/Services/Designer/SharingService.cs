using Meepliton.Api.Data;
using Meepliton.Api.Helpers;
using Meepliton.Api.Models;
using Microsoft.EntityFrameworkCore;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Visibility, copy permission and the member list of a definition.</summary>
public class SharingService(PlatformDbContext db, DefinitionAccess access)
{
    /// <summary>People (editors and testers) one game can be shared with.</summary>
    public const int MaxMembersPerDefinition = 20;

    public async Task<IResult> SetSharingAsync(string id, DesignerCaller caller, string? visibility, bool allowCopy, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (visibility is not ("private" or "public"))
            return Results.BadRequest(new { message = "visibility must be \"private\" or \"public\"." });
        if (a.Def.IsExample) return Forbidden("Example games are always public.");
        if (!a.CanChangeSharing) return Forbidden("Only the owner can change sharing.");

        if (!a.CanPublish)
        {
            // An admin who is not the owner may only take a game down.
            if (visibility != "private") return Forbidden("Admins can only make a game private.");
            a.Def.Visibility = "private";
        }
        else
        {
            if (visibility == "public" && !a.Def.IsValid)
                return Results.BadRequest(new { message = "A game can only be made public while it is valid." });
            a.Def.Visibility = visibility;
            a.Def.AllowCopy = allowCopy;
        }
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    public async Task<IResult> ListMembersAsync(string id, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanListMembers)
            return Forbidden("Only the owner, editors and admins can see who a game is shared with.");

        var rows = await db.GameDefinitionMembers.AsNoTracking()
            .Where(m => m.DefinitionId == id)
            .Join(db.Users, m => m.UserId, u => u.Id,
                (m, u) => new { m.UserId, u.DisplayName, u.AvatarUrl, u.Email, m.Role, m.AddedAt })
            .OrderBy(x => x.AddedAt)
            .ToListAsync(ct);
        return Results.Ok(rows.Select(x => MemberDto(x.UserId, x.DisplayName, x.AvatarUrl, x.Email, x.Role)));
    }

    public async Task<IResult> AddMemberAsync(string id, DesignerCaller caller, string? email, string? role, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanManageMembers) return Forbidden("Only the owner can add people to a game.");
        if (role is not ("editor" or "tester")) return Results.BadRequest(new { message = "role must be \"editor\" or \"tester\"." });
        if (string.IsNullOrWhiteSpace(email)) return Results.BadRequest(new { message = "email is required." });

        var normalized = email.Trim().ToUpperInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized, ct);
        if (user is null) return Results.NotFound(new { message = "No account uses that email address." });
        if (user.Id == a.Def.OwnerId) return Conflict("That person owns this game.");
        if (await db.GameDefinitionMembers.AnyAsync(m => m.DefinitionId == id && m.UserId == user.Id, ct))
            return Conflict("That person already has access to this game.");
        if (await db.GameDefinitionMembers.CountAsync(m => m.DefinitionId == id, ct) >= MaxMembersPerDefinition)
            return Conflict($"A game can be shared with at most {MaxMembersPerDefinition} people.");

        db.GameDefinitionMembers.Add(new GameDefinitionMember { DefinitionId = id, UserId = user.Id, Role = role });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException) // lost a race with the unique (DefinitionId, UserId) index
        {
            return Conflict("That person already has access to this game.");
        }
        return Results.Ok(MemberDto(user.Id, user.DisplayName, user.AvatarUrl, user.Email, role));
    }

    public async Task<IResult> RemoveMemberAsync(string id, string userId, DesignerCaller caller, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanRemoveMember(userId))
            return Forbidden("Only the owner can remove other people.");

        var member = await db.GameDefinitionMembers.FirstOrDefaultAsync(m => m.DefinitionId == id && m.UserId == userId, ct);
        if (member is null) return Results.NotFound(new { message = "That person is not a member of this game." });
        db.GameDefinitionMembers.Remove(member);
        await db.SaveChangesAsync(ct);
        return Results.NoContent();
    }

    private static object MemberDto(string userId, string displayName, string? avatarUrl, string? email, string role) => new
    {
        userId, displayName, avatarUrl = AvatarHelper.ResolveAvatarUrl(avatarUrl, email), role,
    };
}
