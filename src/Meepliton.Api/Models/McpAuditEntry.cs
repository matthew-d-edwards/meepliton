namespace Meepliton.Api.Models;

/// <summary>One row per MCP tool call. Holds who, what and how much; never any game content.</summary>
public class McpAuditEntry
{
    public long   Id           { get; set; }
    public string UserId       { get; set; } = string.Empty;
    public string TokenId      { get; set; } = string.Empty;
    public string Tool         { get; set; } = string.Empty;
    public string? DefinitionId { get; set; }
    /// <summary>"ok" or the error code.</summary>
    public string Outcome      { get; set; } = "ok";
    public int    DurationMs   { get; set; }
    public int    InputBytes   { get; set; }
    public int    OutputBytes  { get; set; }
    /// <summary>Games simulated, preview actions run, or 1 per save or test room; the daily budgets are counted from this.</summary>
    public int    Units        { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
