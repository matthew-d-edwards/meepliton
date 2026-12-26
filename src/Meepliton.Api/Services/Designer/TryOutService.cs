using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Registered by tests to shorten the simulation time budget.</summary>
public sealed record SimulationBudgetOverride(TimeSpan Value);

/// <summary>
/// Heavy work asked for by a user, one gate per host and kind of work: a few at once over everybody, and for each user one
/// running and at most one waiting behind it. A further call of the same user is refused at once, so nobody can pile up
/// requests (and their bodies) waiting for themselves. The one that waits does so for its own earlier call and then for a slot,
/// together at most the queue time. Waiting holds no thread and polls nothing.
/// </summary>
public class WorkGate(int slots)
{
    private readonly SemaphoreSlim _slots = new(slots, slots);

    /// <summary>A user with a call in the gate; <c>Next</c> is their one call waiting behind it, if any.</summary>
    private sealed class Person { public TaskCompletionSource? Next; }

    private readonly Dictionary<string, Person> _people = [];

    public enum Refusal { None, AlreadyRunning, Busy }

    /// <summary>Runs <paramref name="work"/> in a slot, waiting at most <paramref name="queue"/> for one. Null work result on refusal.</summary>
    public async Task<(Refusal Refused, T? Result)> RunAsync<T>(string userId, TimeSpan queue, Func<Task<T>> work, CancellationToken ct) where T : class
    {
        var waited = System.Diagnostics.Stopwatch.StartNew();
        TaskCompletionSource? turn = null;
        lock (_people)
        {
            if (!_people.TryGetValue(userId, out var person)) _people[userId] = new Person();
            else if (person.Next is not null || queue <= TimeSpan.Zero) return (Refusal.AlreadyRunning, null);
            else person.Next = turn = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        }
        if (turn is not null)
        {
            try
            {
                await turn.Task.WaitAsync(queue, ct);
            }
            catch (Exception e) when (e is TimeoutException or OperationCanceledException)
            {
                lock (_people)
                {
                    if (!turn.Task.IsCompleted)
                    {
                        _people[userId].Next = null; // gave up waiting: the place behind the running call is free again
                        if (e is TimeoutException) return (Refusal.AlreadyRunning, null);
                        throw;
                    }
                }
                // The turn came at the very moment the wait ended: it is this call's now, to use or to hand on.
                if (e is OperationCanceledException)
                {
                    Leave(userId);
                    throw;
                }
            }
        }
        try
        {
            var left = queue - waited.Elapsed;
            if (!await _slots.WaitAsync(left > TimeSpan.Zero ? left : TimeSpan.Zero, ct)) return (Refusal.Busy, null);
            try { return (Refusal.None, await work()); }
            finally { _slots.Release(); }
        }
        finally { Leave(userId); }
    }

    /// <summary>The user's running call is over: the one waiting, if any, is the running one now.</summary>
    private void Leave(string userId)
    {
        lock (_people)
        {
            var person = _people[userId];
            if (person.Next is { } next)
            {
                person.Next = null;
                next.SetResult();
            }
            else _people.Remove(userId);
        }
    }
}

/// <summary>Simulations: at most 4 at once.</summary>
public sealed class SimulationGate() : WorkGate(4);

/// <summary>Checking or compiling a definition on request (engine checks and the editor's reader), from the editor or an assistant: a few at once.</summary>
public sealed class CheckGate(Microsoft.Extensions.Options.IOptions<McpOptions> options) : WorkGate(options.Value.ValidationsAtOnce);

/// <summary>Starting a room. Its own slots, shared with no check of a game being designed.</summary>
public sealed class PlayGate(Microsoft.Extensions.Options.IOptions<McpOptions> options) : WorkGate(options.Value.RoomsAtOnce);

/// <summary>"Try it" previews: compiling the game and replaying the actions.</summary>
public sealed class PreviewGate(Microsoft.Extensions.Options.IOptions<McpOptions> options) : WorkGate(options.Value.PreviewsAtOnce)
{
    /// <summary>How long a preview waits for the same person's earlier one and then for a slot: the editor sends them close together.</summary>
    public TimeSpan Queue { get; } = TimeSpan.FromMilliseconds(options.Value.ValidationQueueMilliseconds * 5);
}

/// <summary>Language tools (catalog, validate, parse, format), the simulator and "play this game".</summary>
public class TryOutService(
    DefinitionAccess access, RoomService rooms, TableSetup setup, DefinitionValidation validation, SimulationGate gate,
    SimulationBudgetOverride? budgetOverride = null)
{
    private TimeSpan Budget => budgetOverride?.Value ?? SimulationBudget;
    public const int MaxSimulatedGames = 200;
    public static readonly TimeSpan SimulationBudget = TimeSpan.FromSeconds(10);

    public static IResult Catalog() => Results.Ok(GameEngine.Catalog());

    /// <summary>Checks a definition. An expansion is checked together with the game it extends.</summary>
    public async Task<IResult> ValidateAsync(DesignerCaller caller, JsonElement content, CancellationToken ct)
    {
        var result = await validation.ValidateAsync(content, caller, ct);
        return Results.Ok(new { diagnostics = Diagnostics(result.Diagnostics), normalized = result.Normalized });
    }

    public static IResult Parse(string? text, string? kind)
    {
        if (text is null || !IsKind(kind)) return Results.BadRequest(new { message = "text and kind (\"expr\" or \"script\") are required." });
        var result = GameEngine.ParseText(text, kind!);
        return Results.Ok(new { node = result.Node, diagnostics = Diagnostics(result.Diagnostics) });
    }

    public static IResult Format(JsonElement node, string? kind)
    {
        if (!IsKind(kind) || node.ValueKind == JsonValueKind.Undefined)
            return Results.BadRequest(new { message = "node and kind (\"expr\" or \"script\") are required." });
        try
        {
            return Results.Ok(new { text = GameEngine.FormatText(node, kind!) });
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or JsonException or KeyNotFoundException or FormatException)
        {
            return Results.BadRequest(new { message = "That node cannot be written as text: " + ex.Message });
        }
    }

    /// <summary>
    /// Plays random games of a definition that may not be saved. <paramref name="options"/> and <paramref name="expansionIds"/> set up
    /// the table like <see cref="PlayAsync"/> does; a definition that is itself an expansion is merged onto the game it extends.
    /// </summary>
    public async Task<IResult> SimulateAsync(
        DesignerCaller caller, JsonElement content, int players, int games, JsonElement options, IReadOnlyList<string>? expansionIds, CancellationToken ct)
    {
        if (games < 1 || games > MaxSimulatedGames)
            return Results.BadRequest(new { message = $"games must be between 1 and {MaxSimulatedGames}." });

        // The slot comes first: preparing the game (compiling and checking it under every setting) is the costly part.
        var (refused, answer) = await gate.RunAsync<IResult>(caller.UserId, TimeSpan.Zero,
            () => SimulateInSlotAsync(caller, content, players, games, options, expansionIds, ct), ct);
        return refused switch
        {
            WorkGate.Refusal.AlreadyRunning => Results.Json(new { message = "You already have a simulation running. Wait for it to finish." },
                statusCode: StatusCodes.Status429TooManyRequests),
            WorkGate.Refusal.Busy => Results.Json(new { message = "The simulator is busy. Try again in a moment." },
                statusCode: StatusCodes.Status429TooManyRequests),
            _ => answer!,
        };
    }

    private async Task<IResult> SimulateInSlotAsync(
        DesignerCaller caller, JsonElement content, int players, int games, JsonElement options, IReadOnlyList<string>? expansionIds, CancellationToken ct)
    {
        var (baseContent, baseId, last, baseError) = await setup.TryOutBaseAsync(caller, content, ct);
        if (baseError is not null) return baseError;
        var (table, error) = await setup.PrepareAsync(caller, baseContent, baseId, expansionIds, options, last, ct);
        if (error is not null) return error;
        var game = table!.Game;
        if (players < game.MinPlayers || players > game.MaxPlayers)
            return Results.BadRequest(new { message = $"{game.Name} needs {game.MinPlayers}-{game.MaxPlayers} players." });

        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        // No time at all is said at once: a timer of zero is still a timer, and may fire after a short simulation is done.
        if (Budget <= TimeSpan.Zero) cts.Cancel();
        else cts.CancelAfter(Budget);
        var seed = BitConverter.ToUInt64(System.Security.Cryptography.RandomNumberGenerator.GetBytes(8));
        try
        {
            var report = await Task.Run(() => GameEngine.Simulate(game, players, games, seed, cts.Token), cts.Token);
            return Results.Ok(report);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return Results.Json(new { message = $"The simulation took longer than {Budget.TotalSeconds:0.#} seconds. Try fewer games." },
                statusCode: StatusCodes.Status408RequestTimeout);
        }
    }

    /// <summary>
    /// Creates a room for a game. <paramref name="options"/> holds the host's values for the game's options and
    /// <paramref name="expansionIds"/> the expansions to play with; the room keeps <c>{ definitionId, expansionIds, options, definition }</c>
    /// and never looks at the game again (format reference, 16.1 and 16.4).
    /// </summary>
    public async Task<IResult> PlayAsync(
        string id, DesignerCaller caller, JsonElement options, IReadOnlyList<string>? expansionIds, CancellationToken ct)
    {
        var a = await access.LoadAsync(id, caller, ct);
        if (a is null) return NotFound();
        if (!a.CanPlay) return Forbidden("You do not have access to play this game.");
        if (a.Def.ExtendsId is not null)
            return Results.BadRequest(new { message = "This is an expansion, which cannot be played alone. Play the game it extends and choose this expansion there." });

        var (table, error) = await setup.PrepareAsync(caller, a.Def.Content.RootElement, a.Def.Id, expansionIds, options, null, ct);
        if (error is not null) return error;

        var roomOptions = new JsonObject
        {
            ["definitionId"] = a.Def.Id,
            ["expansionIds"] = new JsonArray((expansionIds ?? []).Distinct().Select(e => (JsonNode)JsonValue.Create(e)!).ToArray()),
            ["options"] = TableSetup.EffectiveOptions(table!.Merged.RootElement),
            ["definition"] = JsonNode.Parse(table.Resolved.RootElement.GetRawText()),
        };
        var room = await rooms.CreateRoomAsync(caller.UserId, "custom", JsonDocument.Parse(roomOptions.ToJsonString()), ct);
        return Results.Ok(new { roomId = room.Id, joinCode = room.JoinCode });
    }

    private static bool IsKind(string? kind) => kind is "expr" or "script";
}
