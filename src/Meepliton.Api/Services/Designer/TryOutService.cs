using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using static Meepliton.Api.Services.DesignerResults;

namespace Meepliton.Api.Services;

/// <summary>Language tools (catalog, validate, parse, format), the simulator and "play this game".</summary>
/// <summary>Registered by tests to shorten the simulation time budget.</summary>
public sealed record SimulationBudgetOverride(TimeSpan Value);

public class TryOutService(DefinitionAccess access, RoomService rooms, TableSetup setup, DefinitionValidation validation, SimulationBudgetOverride? budgetOverride = null)
{
    private TimeSpan Budget => budgetOverride?.Value ?? SimulationBudget;
    public const int MaxSimulatedGames = 200;
    public static readonly TimeSpan SimulationBudget = TimeSpan.FromSeconds(10);

    /// <summary>At most 4 simulations at once per process, and 1 at a time per user.</summary>
    private static readonly SemaphoreSlim SimulationSlots = new(4, 4);
    private static readonly ConcurrentDictionary<string, byte> UsersSimulating = new();

    public static IResult Catalog() => Results.Ok(GameEngine.Catalog());

    /// <summary>Checks a definition. An expansion is checked together with the game it extends.</summary>
    public async Task<IResult> ValidateAsync(DesignerCaller caller, JsonElement content, CancellationToken ct)
    {
        var result = await validation.ValidateAsync(content, caller, ct);
        return Results.Ok(new { diagnostics = Diagnostics(result.Diagnostics), normalized = result.Normalized });
    }

    /// <summary>A definition of an older schemaVersion as its author would write it today. Reads nothing but the body.</summary>
    public static IResult Upgrade(JsonElement definition)
    {
        var result = GameEngine.UpgradeDefinition(definition);
        return result.Definition is null
            ? Results.BadRequest(new { message = "That definition cannot be brought up to date.", diagnostics = Diagnostics(result.Diagnostics) })
            : Results.Ok(new { definition = result.Definition, from = result.From, to = result.To });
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
        if (!UsersSimulating.TryAdd(caller.UserId, 0))
            return Results.Json(new { message = "You already have a simulation running. Wait for it to finish." },
                statusCode: StatusCodes.Status429TooManyRequests);
        var gotSlot = false;
        try
        {
            gotSlot = await SimulationSlots.WaitAsync(0, ct);
            if (!gotSlot)
                return Results.Json(new { message = "The simulator is busy. Try again in a moment." }, statusCode: StatusCodes.Status429TooManyRequests);

            var (baseContent, baseId, last, baseError) = await setup.TryOutBaseAsync(caller, content, ct);
            if (baseError is not null) return baseError;
            var (table, error) = await setup.PrepareAsync(caller, baseContent, baseId, expansionIds, options, last, ct);
            if (error is not null) return error;
            var game = table!.Game;
            if (players < game.MinPlayers || players > game.MaxPlayers)
                return Results.BadRequest(new { message = $"{game.Name} needs {game.MinPlayers}-{game.MaxPlayers} players." });

            using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            cts.CancelAfter(Budget);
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
        finally
        {
            if (gotSlot) SimulationSlots.Release();
            UsersSimulating.TryRemove(caller.UserId, out _);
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
