using System.Collections.Concurrent;
using System.Text.Json;
using Meepliton.Api.Data;
using Meepliton.Api.Services;
using Meepliton.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Meepliton.Api.Hubs;

[Authorize]
public class GameHub(GameDispatcher dispatcher, PlatformDbContext db, DefinitionAccess access, ILogger<GameHub> logger) : Hub
{
    private static readonly ConcurrentDictionary<string, string> _connectionRooms = new();

    /// <summary>A connection may only join, read and act in rooms the user is seated in.</summary>
    private async Task<bool> IsSeatedAsync(string roomId) =>
        Context.UserIdentifier is { } userId && await access.IsSeatedAsync(roomId, userId, Context.ConnectionAborted);

    public async Task JoinRoom(string roomId)
    {
        if (!await IsSeatedAsync(roomId)) throw new HubException("Room not found.");
        await Groups.AddToGroupAsync(Context.ConnectionId, roomId);
        _connectionRooms[Context.ConnectionId] = roomId;

        var playerId = Context.UserIdentifier!;

        var busy = false;
        // Check if player has an existing seat (reconnect scenario)
        var room = await db.Rooms.FindAsync(roomId);
        if (room?.GameState is not null)
        {
            // Push current state to reconnecting client only (projected if module uses per-player state)
            var stateToSend = dispatcher.ProjectStateForPlayerOrFull(room.GameId, room.GameState, playerId);
            if (stateToSend is null) busy = true;
            else await Clients.Caller.SendAsync("StateUpdated", stateToSend);
        }

        // Notify other players this player connected
        await Clients.OthersInGroup(roomId).SendAsync("PlayerConnected", playerId);

        logger.LogInformation("Player {PlayerId} joined/rejoined room {RoomId}", playerId, roomId);

        // Joined, but with nothing to show yet: the caller is told to ask again.
        if (busy) throw new HubException(GameBusyException.Text);
    }

    /// <summary>
    /// Sends the caller their current projected game state without any side effects
    /// (no group join, no PlayerConnected broadcast). Called by clients when they
    /// receive a StateChanged notification after an action or game start.
    /// </summary>
    public async Task GetState(string roomId)
    {
        if (!await IsSeatedAsync(roomId)) return;
        var playerId = Context.UserIdentifier!;
        var room = await db.Rooms.FindAsync(roomId);
        if (room?.GameState is not null)
        {
            var stateToSend = dispatcher.ProjectStateForPlayerOrFull(room.GameId, room.GameState, playerId)
                ?? throw new HubException(GameBusyException.Text);
            await Clients.Caller.SendAsync("StateUpdated", stateToSend);
        }
    }

    public async Task LeaveRoom(string roomId)
    {
        _connectionRooms.TryRemove(Context.ConnectionId, out _);
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, roomId);
        logger.LogInformation("Player {PlayerId} left room {RoomId}", Context.UserIdentifier, roomId);
    }

    public async Task SendAction(string roomId, JsonDocument action)
    {
        var playerId = Context.UserIdentifier
            ?? throw new HubException("Unauthenticated.");
        if (!await IsSeatedAsync(roomId)) throw new HubException("Room not found.");

        var result = await dispatcher.DispatchAsync(roomId, playerId, action);

        if (result.RejectionReason is not null)
        {
            await Clients.Caller.SendAsync("ActionRejected", new { reason = result.RejectionReason });
        }
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var playerId = Context.UserIdentifier;
        if (_connectionRooms.TryRemove(Context.ConnectionId, out var roomId) && playerId is not null)
        {
            await Clients.OthersInGroup(roomId).SendAsync("PlayerDisconnected", playerId);
            logger.LogInformation("Player {PlayerId} disconnected from room {RoomId}", playerId, roomId);
        }
        await base.OnDisconnectedAsync(exception);
    }
}
