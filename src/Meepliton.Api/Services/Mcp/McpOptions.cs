namespace Meepliton.Api.Services;

/// <summary>Limits for the MCP endpoint. Defaults are the spec's; the <c>Mcp</c> configuration section can override them (tests do).</summary>
public sealed class McpOptions
{
    public const string Section = "Mcp";

    public int CallsPerMinute { get; set; } = 60;
    public int CallsPerDay { get; set; } = 1000;
    public int SimulatedGamesPerDay { get; set; } = 2000;
    public int PreviewActionsPerDay { get; set; } = 5000;
    public int SavesPerDay { get; set; } = 300;
    public int TestRoomsPerDay { get; set; } = 20;

    /// <summary>Request body cap: a definition (256 KB) plus the JSON-RPC envelope.</summary>
    public int MaxRequestBytes { get; set; } = 320 * 1024;
    public int MaxOutputBytes { get; set; } = 200 * 1024;
    public int AuditRetentionDays { get; set; } = 90;
}
