namespace Meepliton.Api.Models;

/// <summary>
/// A personal access token that lets a designer's own AI assistant use the MCP endpoint as that designer.
/// Only the SHA-256 of the secret is stored; the secret itself is shown once, at creation.
/// </summary>
public class PersonalAccessToken
{
    public const string DesignerScope = "designer";
    public const int MaxActivePerUser = 5;

    public string Id          { get; set; } = Guid.NewGuid().ToString();
    public string UserId      { get; set; } = string.Empty;
    public string Name        { get; set; } = string.Empty;
    /// <summary>The first 12 characters of the secret, so a person can tell their tokens apart.</summary>
    public string Prefix      { get; set; } = string.Empty;
    /// <summary>SHA-256 of the secret, lower-case hex.</summary>
    public string TokenHash   { get; set; } = string.Empty;
    public string Scope       { get; set; } = DesignerScope;
    public DateTimeOffset  CreatedAt  { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset  ExpiresAt  { get; set; }
    public DateTimeOffset? LastUsedAt { get; set; }
    public DateTimeOffset? RevokedAt  { get; set; }
}
