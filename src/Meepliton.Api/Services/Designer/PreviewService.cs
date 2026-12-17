using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Meepliton.Engine;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>
/// Stateless "Try it" preview: compiles an unsaved definition, replays an action list from a seed and returns
/// every seat's view. Touches no database and keeps nothing between calls.
/// <para>
/// Time in a preview is virtual (format reference, 15.3): the game starts at the moment of the request and each action may say how
/// many seconds passed since the one before (<c>afterSeconds</c>, default 0). A <c>$tick</c> action therefore fires a timer exactly
/// when the replay says enough time has passed, however fast the request is made.
/// </para>
/// </summary>
public class PreviewService(TableSetup setup, TimeProvider? clock = null)
{
    public const int MaxActions = 500;
    public static readonly TimeSpan Budget = TimeSpan.FromSeconds(2);

    private const int PerUserLimit = 2;
    private const int PerProcessLimit = 8;
    /// <summary>Seeds stay below 2^53 so a JavaScript number carries them exactly.</summary>
    private const long MaxGeneratedSeed = 1L << 53;

    private static readonly SemaphoreSlim Slots = new(PerProcessLimit, PerProcessLimit);
    private static readonly ConcurrentDictionary<string, int> UserCounts = new();

    /// <param name="AfterSeconds">Seconds that passed since the previous action (or the start of the game for the first); 0 to 604,800.</param>
    public sealed record PreviewAction(int Seat, JsonElement Action, double? AfterSeconds = null);

    private const double MaxAfterSeconds = 7 * 86_400;

    /// <param name="Options">The host's values for the game's options, like <c>{ "length": "short" }</c>.</param>
    /// <param name="Expansions">Ids of saved expansions to play with; a definition that is itself an expansion is merged onto its base game.</param>
    public sealed record PreviewRequest(
        JsonElement Content, int? Players, JsonElement Seed, List<PreviewAction>? Actions, int? ViewSeat,
        JsonElement Options = default, List<string>? Expansions = null);

    public async Task<IResult> RunAsync(DesignerCaller caller, PreviewRequest request, CancellationToken ct)
    {
        if (request.Actions is { Count: > MaxActions })
            return Results.BadRequest(new { message = $"At most {MaxActions} actions can be replayed in one preview." });
        if (request.Content.ValueKind != JsonValueKind.Object)
            return Results.BadRequest(new { message = "content must be a game definition object." });
        if (!TryReadSeed(request.Seed, out var seed, out var seedEcho))
            return Results.BadRequest(new { message = "seed must be a whole number or text." });

        // The slot comes first: preparing the game (compiling and checking it under every setting) is the costly part.
        var count = UserCounts.AddOrUpdate(caller.UserId, 1, (_, n) => n + 1);
        var gotSlot = false;
        try
        {
            if (count > PerUserLimit)
                return Busy("You already have previews running. Try again in a moment.");
            gotSlot = await Slots.WaitAsync(0, ct);
            if (!gotSlot) return Busy("The preview is busy. Try again in a moment.");

            var (baseContent, baseId, last, baseError) = await setup.TryOutBaseAsync(caller, request.Content, ct);
            if (baseError is not null) return baseError;
            var (table, tableError) = await setup.PrepareAsync(caller, baseContent, baseId, request.Expansions, request.Options, last, ct);
            if (tableError is not null) return tableError;

            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(Budget);
            try
            {
                return await Task.Run(() => Run(request, table!, seed, seedEcho, (clock ?? TimeProvider.System).GetUtcNow(), cts.Token), CancellationToken.None);
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                return Results.Json(new { message = $"The preview took longer than {Budget.TotalSeconds:0} seconds. Try fewer actions." },
                    statusCode: StatusCodes.Status408RequestTimeout);
            }
        }
        finally
        {
            if (gotSlot) Slots.Release();
            UserCounts.AddOrUpdate(caller.UserId, 0, (_, n) => Math.Max(0, n - 1));
            if (UserCounts.TryGetValue(caller.UserId, out var left) && left == 0)
                UserCounts.TryRemove(new KeyValuePair<string, int>(caller.UserId, 0));
        }

        static IResult Busy(string message) => Results.Json(new { message }, statusCode: StatusCodes.Status429TooManyRequests);
    }

    private static IResult Run(PreviewRequest request, PreparedTable table, ulong seed, JsonElement seedEcho, DateTimeOffset startedAt, CancellationToken ct)
    {
        var game = table.Game;

        var players = request.Players ?? game.MinPlayers;
        if (players < game.MinPlayers || players > game.MaxPlayers)
            return Results.BadRequest(new { message = $"{game.Name} needs {game.MinPlayers}-{game.MaxPlayers} players." });
        var viewSeat = request.ViewSeat ?? 0;
        if (viewSeat < 0 || viewSeat >= players)
            return Results.BadRequest(new { message = $"viewSeat must be between 0 and {players - 1}." });

        var roster = Enumerable.Range(0, players).Select(i => new EnginePlayer(PlayerId(i), $"Player {i + 1}", i)).ToList();

        JsonDocument state;
        try
        {
            state = GameEngine.CreateInitialState(game, roster, seed, startedAt);
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            return Results.BadRequest(new { message = "The game could not be set up: " + ex.Message });
        }

        var actions = request.Actions ?? [];
        for (var i = 0; i < actions.Count; i++)
        {
            if (actions[i].Seat < 0 || actions[i].Seat >= players)
                return Results.BadRequest(new { message = $"actions[{i}].seat must be between 0 and {players - 1}." });
            if (actions[i].AfterSeconds is { } after && !(after >= 0 && after <= MaxAfterSeconds))
                return Results.BadRequest(new { message = $"actions[{i}].afterSeconds must be between 0 and {MaxAfterSeconds:N0}." });
        }

        var applied = 0;
        object? rejection = null;
        var trace = new List<object>();
        var now = startedAt;
        foreach (var (a, index) in actions.Select((a, i) => (a, i)))
        {
            ct.ThrowIfCancellationRequested();
            var at = now.AddSeconds(a.AfterSeconds ?? 0);
            var result = GameEngine.Apply(game, state.RootElement, PlayerId(a.Seat), a.Action, at, trace: true);
            trace.AddRange((result.Trace ?? []).Select(t => new
            {
                index, seat = a.Seat, step = t.Step, kind = t.Kind, ruleId = t.RuleId, path = t.Path, text = t.Text,
            }));
            if (!result.Accepted)
            {
                rejection = new { index, seat = a.Seat, reason = result.Rejection };
                break;
            }
            now = at;
            state.Dispose();
            state = result.NewState!;
            applied++;
        }

        var views = new Dictionary<string, JsonElement>();
        for (var seat = 0; seat < players; seat++)
        {
            ct.ThrowIfCancellationRequested();
            using var view = GameEngine.Project(game, state.RootElement, PlayerId(seat));
            views[seat.ToString(CultureInfo.InvariantCulture)] = view.RootElement.Clone();
        }

        var explain = new List<object>();
        for (var seat = 0; seat < players; seat++)
        {
            ct.ThrowIfCancellationRequested();
            explain.AddRange(GameEngine.Explain(game, state.RootElement, PlayerId(seat)).Select(e => new
            {
                seat, action = e.Action, label = e.Label, available = e.Available, kind = e.Kind, reason = e.Reason,
                path = e.Path, ruleId = e.RuleId, param = e.Param, text = ExplainText(seat, e),
            }));
        }
        state.Dispose();

        var own = views[viewSeat.ToString(CultureInfo.InvariantCulture)];
        var log = own.TryGetProperty("log", out var l) ? l : default;
        var over = own.TryGetProperty("result", out var r) && r.ValueKind == JsonValueKind.Object;

        return Results.Ok(new
        {
            seed = seedEcho,
            players,
            applied,
            now,
            rejection,
            views,
            log = log.ValueKind == JsonValueKind.Undefined ? JsonSerializer.SerializeToElement(Array.Empty<string>()) : log,
            over,
            result = over ? r : (JsonElement?)null,
            diagnostics = Diagnostics(table.Diagnostics),
            trace,
            explain,
        });
    }

    public static string PlayerId(int seat) => $"seat-{seat}";

    /// <summary>A number, a numeric string, or other text (hashed). Absent: the server picks one below 2^53.</summary>
    private static bool TryReadSeed(JsonElement seed, out ulong value, out JsonElement echo)
    {
        switch (seed.ValueKind)
        {
            case JsonValueKind.Undefined or JsonValueKind.Null:
                var picked = (ulong)(BitConverter.ToUInt64(RandomNumberGenerator.GetBytes(8)) % (ulong)MaxGeneratedSeed);
                value = picked;
                echo = JsonSerializer.SerializeToElement(picked);
                return true;
            case JsonValueKind.Number when seed.TryGetUInt64(out var n):
                value = n;
                echo = seed.Clone();
                return true;
            case JsonValueKind.String:
                var text = seed.GetString() ?? "";
                value = ulong.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var parsed)
                    ? parsed
                    : BitConverter.ToUInt64(SHA256.HashData(Encoding.UTF8.GetBytes(text)));
                echo = seed.Clone();
                return true;
            default:
                value = 0;
                echo = default;
                return false;
        }
    }

    private static string ExplainText(int seat, ActionExplanation e) =>
        e.Available ? $"Seat {seat + 1} can do '{e.Label}'." : $"Seat {seat + 1} cannot do '{e.Label}': {e.Reason}";
}
