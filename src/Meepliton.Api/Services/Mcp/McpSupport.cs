using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Api.Data;
using Meepliton.Api.Models;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ModelContextProtocol.Protocol;

namespace Meepliton.Api.Services;

/// <summary>A tool failed in a way the caller should hear about. Becomes <c>isError: true</c> with <c>{ code, message }</c>.</summary>
public sealed class McpToolException(string code, string message, JsonObject? extra = null) : Exception(message)
{
    public string Code { get; } = code;
    public JsonObject? Extra { get; } = extra;
}

/// <summary>What one tool call reports to the audit filter: no content, only ids and counts.</summary>
public sealed class McpCallInfo
{
    public const string ItemKey = "mcp.call";
    public string? DefinitionId { get; set; }
    public int Units { get; set; }
    public string Outcome { get; set; } = "ok";
}

/// <summary>Reads the answers of the existing designer services (which return <see cref="IResult"/>) so the UI's paths stay untouched.</summary>
public static class McpResultMapper
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() },
    };

    public static JsonSerializerOptions JsonOptions => Json;

    public static JsonNode? ToNode(object? value) => value is null ? null : JsonSerializer.SerializeToNode(value, Json);

    /// <summary>The body of a service answer when it succeeded (2xx); otherwise throws the matching <see cref="McpToolException"/>.</summary>
    public static JsonNode? Unwrap(IResult result)
    {
        var status = (result as IStatusCodeHttpResult)?.StatusCode ?? 200;
        var body = ToNode((result as IValueHttpResult)?.Value);
        if (status is >= 200 and < 300) return body;
        throw Error(status, body);
    }

    /// <summary>The status and body of a service answer, for callers that want to look at failures (a 400 with diagnostics).</summary>
    public static (int Status, JsonNode? Body) Read(IResult result) =>
        ((result as IStatusCodeHttpResult)?.StatusCode ?? 200, ToNode((result as IValueHttpResult)?.Value));

    public static McpToolException Error(int status, JsonNode? body)
    {
        var message = body?["message"]?.GetValue<string>() ?? "The request could not be completed.";
        var code = status switch
        {
            400 => "invalid_input",
            403 => "forbidden",
            404 => "not_found",
            408 => "timeout",
            409 => "conflict",
            413 => "too_large",
            429 => "busy",
            _ => "internal_error",
        };
        JsonObject? extra = null;
        if (code == "conflict" && body?["revision"] is { } rev) extra = new JsonObject { ["revision"] = rev.DeepClone() };
        if (code == "invalid_input" && body?["diagnostics"] is { } diag)
        {
            extra = new JsonObject { ["diagnostics"] = diag.DeepClone() };
            message = "The game has problems that stop this from running; see problems.";
        }
        return new McpToolException(code, message, extra);
    }

    public static CallToolResult Success(JsonNode value, int maxBytes)
    {
        var text = value.ToJsonString(Json);
        if (System.Text.Encoding.UTF8.GetByteCount(text) > maxBytes)
        {
            // Cut on a character boundary well inside the cap, and say so.
            var keep = Math.Max(0, maxBytes / 2);
            var cut = new JsonObject
            {
                ["truncated"] = true,
                ["message"] = "The answer was too large and has been cut. Ask for less: use get_game with paths, or fewer games or actions.",
                ["partial"] = text[..Math.Min(text.Length, keep)],
            };
            text = cut.ToJsonString(Json);
        }
        return new CallToolResult { Content = [new TextContentBlock { Text = text }] };
    }

    /// <summary>Plain text (Markdown) as the answer; too long and it is cut like any other answer.</summary>
    public static CallToolResult SuccessText(string text, int maxBytes) =>
        System.Text.Encoding.UTF8.GetByteCount(text) <= maxBytes
            ? new CallToolResult { Content = [new TextContentBlock { Text = text }] }
            : Success(new JsonObject { ["text"] = text }, maxBytes);

    public static CallToolResult Failure(string code, string message, JsonObject? extra = null)
    {
        var body = new JsonObject { ["code"] = code, ["message"] = message };
        if (extra is not null)
            foreach (var (k, v) in extra) body[k] = v?.DeepClone();
        return new CallToolResult { IsError = true, Content = [new TextContentBlock { Text = body.ToJsonString(Json) }] };
    }
}

/// <summary>
/// The daily per-user budgets, counted from the audit table's <c>Units</c> over the last 24 hours.
/// </summary>
public class McpBudgets(PlatformDbContext db, IOptions<McpOptions> options, TimeProvider clock)
{
    public enum Kind { Simulation, PreviewActions, Saves, TestRooms }

    private static string[] Tools(Kind kind) => kind switch
    {
        Kind.Simulation => ["simulate_games"],
        Kind.PreviewActions => ["preview_actions"],
        Kind.Saves => ["create_game", "update_game", "patch_game"],
        _ => ["create_test_room"],
    };

    private int Limit(Kind kind) => kind switch
    {
        Kind.Simulation => options.Value.SimulatedGamesPerDay,
        Kind.PreviewActions => options.Value.PreviewActionsPerDay,
        Kind.Saves => options.Value.SavesPerDay,
        _ => options.Value.TestRoomsPerDay,
    };

    /// <summary>Throws <c>budget_exhausted</c> when <paramref name="requested"/> more units would pass the day's budget.</summary>
    public async Task EnsureAsync(string userId, Kind kind, int requested, CancellationToken ct)
    {
        var since = clock.GetUtcNow().AddHours(-24);
        var tools = Tools(kind);
        var rows = await db.McpAudit.AsNoTracking()
            .Where(a => a.UserId == userId && a.CreatedAt > since && a.Units > 0 && tools.Contains(a.Tool))
            .Select(a => new { a.Units, a.CreatedAt })
            .ToListAsync(ct);
        if (rows.Sum(r => (long)r.Units) + requested <= Limit(kind)) return;

        var reset = rows.Count > 0 ? rows.Min(r => r.CreatedAt).AddHours(24) : clock.GetUtcNow().AddHours(24);
        throw new McpToolException("budget_exhausted",
            $"The daily limit of {Limit(kind)} for this has been reached. It frees up from {reset:u}.",
            new JsonObject { ["resetsAt"] = reset.ToString("o") });
    }
}
