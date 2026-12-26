using System.ComponentModel.DataAnnotations;

namespace Meepliton.Api.Services;

/// <summary>
/// Limits for the MCP endpoint. Defaults are the spec's; the <c>Mcp</c> configuration section can override them (tests do).
/// Values outside the ranges stop the app at startup rather than silently disabling a limit.
/// </summary>
public sealed class McpOptions
{
    public const string Section = "Mcp";

    [Range(1, 10_000)] public int CallsPerMinute { get; set; } = 60;
    [Range(1, 1_000_000)] public int CallsPerDay { get; set; } = 1000;
    [Range(1, 10_000_000)] public int SimulatedGamesPerDay { get; set; } = 2000;
    [Range(1, 10_000_000)] public int PreviewActionsPerDay { get; set; } = 5000;
    [Range(1, 1_000_000)] public int SavesPerDay { get; set; } = 300;
    [Range(1, 100_000)] public int TestRoomsPerDay { get; set; } = 20;

    /// <summary>
    /// Calls that check or compile a definition running at once on this host (assistant and editor), and how long one waits for a
    /// slot before it is told to try again (the editor's own requests wait five times as long).
    /// </summary>
    [Range(1, 64)] public int ValidationsAtOnce { get; set; } = 2;
    [Range(0, 30_000)] public int ValidationQueueMilliseconds { get; set; } = 2000;

    /// <summary>
    /// Rooms being started at once on this host. Starting a room has its own slots: people checking games never take one, so
    /// they cannot keep anyone from playing. Taking a turn compiles nothing and waits for no slot at all.
    /// </summary>
    [Range(1, 256)] public int RoomsAtOnce { get; set; } = 8;

    /// <summary>"Try it" previews running at once on this host; one at a time per person, like every other gate.</summary>
    [Range(1, 256)] public int PreviewsAtOnce { get; set; } = 8;

    /// <summary>Failed or malformed authentication attempts a minute from one address before it is refused without any lookup.</summary>
    [Range(1, 100_000)] public int FailedAttemptsPerMinutePerIp { get; set; } = 30;

    /// <summary>Request body cap: the largest picture as base64 (3 MB becomes 4 MB) plus the JSON-RPC envelope. A definition is held to 256 KB by the tools.</summary>
    [Range(1024, 16 * 1024 * 1024)] public int MaxRequestBytes { get; set; } = AssetService.MaxAssetBytes / 3 * 4 + 64 * 1024;
    [Range(256, 8 * 1024 * 1024)] public int MaxOutputBytes { get; set; } = 200 * 1024;
    [Range(1, 3650)] public int AuditRetentionDays { get; set; } = 90;

    /// <summary>The address people paste into their assistant, shown in the profile page. Absolute https URL, or empty.</summary>
    public string? PublicUrl { get; set; }
}

/// <summary>Checks the parts of <see cref="McpOptions"/> that attributes cannot.</summary>
public sealed class McpOptionsValidator : Microsoft.Extensions.Options.IValidateOptions<McpOptions>
{
    public Microsoft.Extensions.Options.ValidateOptionsResult Validate(string? name, McpOptions o) =>
        string.IsNullOrWhiteSpace(o.PublicUrl) ||
        (Uri.TryCreate(o.PublicUrl, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps)
            ? Microsoft.Extensions.Options.ValidateOptionsResult.Success
            : Microsoft.Extensions.Options.ValidateOptionsResult.Fail("Mcp:PublicUrl must be an absolute https URL.");
}
