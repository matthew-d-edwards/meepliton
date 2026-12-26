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
    public string Outcome { get; set; } = "ok";
    /// <summary>The audit row written before a budgeted tool did its work, and the units it holds. Set by <see cref="McpBudgets.ReserveAsync"/>.</summary>
    public long? ReservationId { get; set; }
    public int ReservedUnits { get; set; }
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
        if (code == "conflict")
            foreach (var key in new[] { "revision", "usedIn", "usedInCount", "mayBeUsedByRules" })
                if (body?[key] is { } said) (extra ??= [])[key] = said.DeepClone();
        if (code == "invalid_input" && body?["diagnostics"] is { } diag)
        {
            extra = new JsonObject();
            if (diag is JsonArray list && list.Count > McpProblems.MaxProblems)
            {
                var kept = new JsonArray();
                foreach (var d in list.Take(McpProblems.MaxProblems)) kept.Add(d?.DeepClone());
                extra["diagnostics"] = kept;
                extra["omitted"] = list.Count - McpProblems.MaxProblems;
            }
            else extra["diagnostics"] = diag.DeepClone();
            message = "The game has problems that stop this from running; see problems.";
        }
        return new McpToolException(code, message, extra);
    }

    public static CallToolResult Success(JsonNode value, int maxBytes)
    {
        var text = value.ToJsonString(Json);
        if (Utf8Bytes(text) > maxBytes) text = Truncated(text, maxBytes);
        return new CallToolResult { Content = [new TextContentBlock { Text = text }] };
    }

    private static int Utf8Bytes(string s) => System.Text.Encoding.UTF8.GetByteCount(s);

    /// <summary>
    /// The cut answer, measured in UTF-8 bytes of the final serialised text (escaping included), so it never passes the cap whatever
    /// the language of the content. Never splits a surrogate pair.
    /// </summary>
    private static string Truncated(string text, int maxBytes)
    {
        string Build(int keepBytes) => new JsonObject
        {
            ["truncated"] = true,
            ["message"] = "The answer was too large and has been cut. Ask for less: use get_game with paths, or fewer games or actions.",
            ["partial"] = CutUtf8(text, keepBytes),
        }.ToJsonString(Json);

        var keep = Math.Max(0, maxBytes / 2);
        for (var i = 0; i < 24; i++)
        {
            var built = Build(keep);
            var size = Utf8Bytes(built);
            if (size <= maxBytes) return built;
            keep = keep == 0 ? 0 : (int)Math.Min(keep - 1, keep * (maxBytes / (double)size) * 0.9);
        }
        var bare = new JsonObject { ["truncated"] = true }.ToJsonString(Json);
        return Utf8Bytes(bare) <= maxBytes ? bare : "";
    }

    /// <summary>The longest prefix of <paramref name="s"/> that is at most <paramref name="maxBytes"/> bytes as UTF-8, ending between characters.</summary>
    public static string CutUtf8(string s, int maxBytes)
    {
        var bytes = 0;
        var index = 0;
        foreach (var rune in s.EnumerateRunes())
        {
            bytes += rune.Utf8SequenceLength;
            if (bytes > maxBytes) break;
            index += rune.Utf16SequenceLength;
        }
        return s[..index];
    }

    /// <summary>Plain text (Markdown) as the answer; too long and it is cut like any other answer.</summary>
    public static CallToolResult SuccessText(string text, int maxBytes) =>
        System.Text.Encoding.UTF8.GetByteCount(text) <= maxBytes
            ? new CallToolResult { Content = [new TextContentBlock { Text = text }] }
            : Success(new JsonObject { ["text"] = text }, maxBytes);

    private const int MaxFailureBytes = 16 * 1024;
    private const int MaxFailureMessageChars = 1000;

    public static CallToolResult Failure(string code, string message, JsonObject? extra = null)
    {
        if (message.Length > MaxFailureMessageChars) message = CutUtf8(message, MaxFailureMessageChars * 3) is { Length: > MaxFailureMessageChars } m ? m[..MaxFailureMessageChars] : message;
        var body = new JsonObject { ["code"] = code, ["message"] = message };
        if (extra is not null)
            foreach (var (k, v) in extra) body[k] = v?.DeepClone();
        var text = body.ToJsonString(Json);
        if (Utf8Bytes(text) > MaxFailureBytes)
        {
            // Keep the small facts a caller acts on; drop the bulk and say so.
            var small = new JsonObject { ["code"] = code, ["message"] = message, ["truncated"] = true };
            foreach (var key in new[] { "revision", "resetsAt", "omitted" })
                if (body[key] is { } v) small[key] = v.DeepClone();
            text = small.ToJsonString(Json);
        }
        return new CallToolResult { IsError = true, Content = [new TextContentBlock { Text = text }] };
    }
}

/// <summary>
/// The daily per-user budgets, counted from the audit table's <c>Units</c> over the last 24 hours. A budgeted tool first
/// <see cref="ReserveAsync">reserves</see> its units by writing its audit row (outcome "pending") under a per-user lock, so
/// parallel calls cannot pass a budget together and a call whose reservation cannot be written does not run.
/// </summary>
public class McpBudgets(IServiceScopeFactory scopes, IHttpContextAccessor http, IOptions<McpOptions> options, TimeProvider clock)
{
    public enum Kind { Simulation, PreviewActions, Saves, TestRooms }

    private static string[] Tools(Kind kind) => kind switch
    {
        Kind.Simulation => ["simulate_games", "validate_game"],
        Kind.PreviewActions => ["preview_actions"],
        Kind.Saves => ["create_game", "update_game", "patch_game", "upload_picture", "rename_picture", "delete_picture"],
        _ => ["create_test_room"],
    };

    private int Limit(Kind kind) => kind switch
    {
        Kind.Simulation => options.Value.SimulatedGamesPerDay,
        Kind.PreviewActions => options.Value.PreviewActionsPerDay,
        Kind.Saves => options.Value.SavesPerDay,
        _ => options.Value.TestRoomsPerDay,
    };

    public const string PendingOutcome = "pending";

    /// <summary>
    /// Holds <paramref name="units"/> of the day's budget for this call. Throws <c>budget_exhausted</c> when they would pass it, and
    /// <c>internal_error</c> (the tool does not run) when the reservation cannot be recorded.
    /// </summary>
    public async Task ReserveAsync(string userId, string tool, Kind kind, int units, McpCallInfo info, CancellationToken ct)
    {
        var tokenId = http.HttpContext?.User.FindFirst(Identity.PatAuthenticationHandler.TokenIdClaim)?.Value ?? "";
        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            var now = clock.GetUtcNow();
            var tools = Tools(kind);
            var entry = await UserLock.RunAsync(db, "budget", userId, async () =>
            {
                var since = now.AddHours(-24);
                var rows = await db.McpAudit.AsNoTracking()
                    .Where(a => a.UserId == userId && a.CreatedAt > since && a.Units > 0 && tools.Contains(a.Tool))
                    .Select(a => new { a.Units, a.CreatedAt })
                    .ToListAsync(ct);
                if (rows.Sum(r => (long)r.Units) + units > Limit(kind))
                {
                    var reset = rows.Count > 0 ? rows.Min(r => r.CreatedAt).AddHours(24) : now.AddHours(24);
                    throw new McpToolException("budget_exhausted",
                        $"The daily limit of {Limit(kind)} for this has been reached. It frees up from {reset:u}.",
                        new JsonObject { ["resetsAt"] = reset.ToString("o") });
                }
                var row = new McpAuditEntry { UserId = userId, TokenId = tokenId, Tool = tool, Outcome = PendingOutcome, Units = units, CreatedAt = now };
                db.McpAudit.Add(row);
                await db.SaveChangesAsync(ct);
                return row;
            }, ct);
            info.ReservationId = entry.Id;
            info.ReservedUnits = units;
        }
        catch (Exception e) when (e is not (McpToolException or OperationCanceledException))
        {
            http.HttpContext?.RequestServices.GetService<ILoggerFactory>()?.CreateLogger("Mcp.Budget").LogError(e, "Could not reserve budget");
            throw new McpToolException("internal_error", "This call could not be recorded, so it was not run. Try again.");
        }
    }
}
