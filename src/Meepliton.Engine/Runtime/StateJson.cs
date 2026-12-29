using System.Buffers;
using System.Globalization;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Builds, writes and reads game state. Output is byte-stable: keys are written in a fixed order.</summary>
internal static partial class StateJson
{
    public const int EngineVersion = 1;

    /// <summary>A state with every zone and variable present but nothing placed yet.</summary>
    public static GameState Blank(GameModel model, IReadOnlyList<EnginePlayer> playersInSeatOrder, ulong seed)
    {
        var zones = new Dictionary<string, List<string>>();
        foreach (var key in ZoneKeys(model, playersInSeatOrder)) zones[key] = [];

        var playerVars = new Dictionary<string, Dictionary<string, object?>>();
        foreach (var p in playersInSeatOrder)
            playerVars[p.Id] = model.StoredPlayerVars.ToDictionary(v => v.Id, v => v.Initial);

        var list = model.Components;
        var byId = model.ComponentById;
        Func<ComponentSetDef, ItemDef?, int>? countOf = null;
        List<ComponentDef> owned;
        if (model.HasCountExpressions)
        {
            // How many pieces there are depends on the number of players: decide it now, for this table.
            var resolver = new CountResolver(model, playersInSeatOrder.Count, EngineLimits.Default);
            countOf = resolver.Of;
            try
            {
                list = ComponentLayout.Shared(model.ComponentSets, countOf);
                byId = list.ToDictionary(c => c.Id);
                owned = ComponentLayout.PerPlayer(model.ComponentSets, playersInSeatOrder, list.Count + 1, countOf, model.PlayerBoardIds);
            }
            catch (RuleException e)
            {
                throw new ArgumentException(e.Message);
            }
        }
        else owned = ComponentLayout.PerPlayer(model.ComponentSets, playersInSeatOrder, list.Count + 1, playerBoards: model.PlayerBoardIds);
        if (owned.Count > 0)
        {
            list = [.. list, .. owned];
            byId = list.ToDictionary(c => c.Id);
        }

        return new GameState
        {
            Players = [.. playersInSeatOrder],
            PlayerById = playersInSeatOrder.ToDictionary(p => p.Id),
            Components = byId,
            ComponentList = list,
            Zones = zones,
            Location = [],
            Globals = model.StoredGlobals.ToDictionary(v => v.Id, v => v.Initial),
            Order = playersInSeatOrder.Select(p => p.Id).ToList(),
            Teams = playersInSeatOrder.ToDictionary(p => p.Id, p => model.Meta.SeatParityTeams ? (long?)(p.Seat % 2) : null),
            PlayerVars = playerVars,
            Seed = seed,
            TracksEntry = model.HasLivePieces,
        };
    }

    /// <summary>All zone keys in canonical order: definition zones, with player zones expanded in seat order, then board places.</summary>
    public static IEnumerable<string> ZoneKeys(GameModel model, IReadOnlyList<EnginePlayer> players, GameState? state = null)
    {
        foreach (var container in model.Containers)
            foreach (var owner in container.PerPlayer ? players.Select(p => (string?)p.Id) : [null])
            {
                if (container is not BoardDef declared) yield return PlaceContainer.KeyOf(container.Id, owner);
                else
                {
                    var b = state?.Board(declared, owner) ?? (owner is null ? declared : declared.OwnedBy(owner));
                    foreach (var sp in b.Spaces) yield return b.KeyOf(sp);
                    foreach (var l in b.Links.Where(b.IsPlace)) yield return b.KeyOf(l);
                }
            }
    }

    /// <param name="snapshot">True for an undo mark: the definition and the marks themselves are left out.</param>
    public static byte[] Write(CompiledGame game, GameState s, bool snapshot = false)
    {
        var model = game.Model;
        var buffer = new ArrayBufferWriter<byte>(4096 + game.NormalizedBytes.Length);
        using (var w = new Utf8JsonWriter(buffer))
        {
            w.WriteStartObject();
            w.WriteNumber("engine", EngineVersion);
            if (!snapshot)
            {
                w.WritePropertyName("definition");
                w.WriteRawValue(game.NormalizedBytes, skipInputValidation: true);
            }

            w.WriteStartArray("players");
            foreach (var p in s.Players)
            {
                w.WriteStartObject();
                w.WriteString("id", p.Id);
                w.WriteString("name", p.Name);
                w.WriteNumber("seat", p.Seat);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteString("phase", s.Phase);
            w.WriteStartArray("stack");
            foreach (var phase in s.Stack) w.WriteStringValue(phase);
            w.WriteEndArray();
            if (s.Current is null) w.WriteNull("current"); else w.WriteString("current", s.Current);
            w.WriteStartArray("order");
            foreach (var id in s.Order) w.WriteStringValue(id);
            w.WriteEndArray();
            w.WriteStartObject("teams");
            foreach (var p in s.Players)
            {
                if (s.Teams[p.Id] is { } team) w.WriteNumber(p.Id, team); else w.WriteNull(p.Id);
            }
            w.WriteEndObject();

            w.WriteStartObject("zones");
            foreach (var key in ZoneKeys(model, s.Players, s))
            {
                w.WriteStartArray(key);
                foreach (var id in s.Zones[key]) w.WriteStringValue(id);
                w.WriteEndArray();
            }
            foreach (var c in s.ComponentList)
            {
                var key = GameState.OnKey(c.Id);
                if (!s.Zones.TryGetValue(key, out var carried) || carried.Count == 0) continue;
                w.WriteStartArray(key);
                foreach (var id in carried) w.WriteStringValue(id);
                w.WriteEndArray();
            }
            w.WriteEndObject();

            w.WriteStartObject("vars");
            w.WriteStartObject("g");
            foreach (var v in model.StoredGlobals)
            {
                w.WritePropertyName(v.Id);
                Normalizer.WriteValue(w, s.Globals[v.Id]);
            }
            w.WriteEndObject();
            w.WriteStartObject("p");
            foreach (var p in s.Players)
            {
                w.WriteStartObject(p.Id);
                foreach (var v in model.StoredPlayerVars)
                {
                    w.WritePropertyName(v.Id);
                    Normalizer.WriteValue(w, s.PlayerVars[p.Id][v.Id]);
                }
                w.WriteEndObject();
            }
            w.WriteEndObject();
            w.WriteEndObject();

            w.WriteStartObject("pieces");
            foreach (var c in s.ComponentList)
            {
                if (!s.Pieces.TryGetValue(c.Id, out var info)) continue;
                w.WriteStartObject(c.Id);
                if (info.State.Count > 0)
                {
                    w.WriteStartObject("state");
                    foreach (var key in c.StateDefaults.Keys)
                        if (info.State.TryGetValue(key, out var value))
                        {
                            w.WritePropertyName(key);
                            Normalizer.WriteValue(w, value);
                        }
                    w.WriteEndObject();
                }
                if (info.Reveal.Count > 0)
                {
                    w.WriteStartArray("reveal");
                    foreach (var p in s.Players.Where(p => info.Reveal.Contains(p.Id))) w.WriteStringValue(p.Id);
                    w.WriteEndArray();
                }
                if (info.Hidden) w.WriteBoolean("hidden", true);
                w.WriteEndObject();
            }
            w.WriteEndObject();

            if (s.Entered.Count > 0)
            {
                w.WriteStartObject("entered");
                foreach (var c in s.ComponentList)
                    if (s.Entered.TryGetValue(c.Id, out var seq)) w.WriteNumber(c.Id, seq);
                w.WriteEndObject();
            }

            if (s.Movers.Count > 0)
            {
                w.WriteStartObject("movers");
                foreach (var c in s.ComponentList)
                    if (s.Movers.TryGetValue(c.Id, out var by)) w.WriteString(c.Id, by);
                w.WriteEndObject();
            }

            WriteBoardEdits(w, model, s);
            WritePlaceState(w, model, s);
            WriteWatched(w, model, s);

            if (s.Spawned > 0 || s.Removed.Count > 0)
            {
                w.WriteStartObject("supply");
                w.WriteNumber("spawned", s.Spawned);
                w.WriteStartArray("created");
                foreach (var c in s.ComponentList.Where(c => c.Id.Contains('#')))
                {
                    w.WriteStartObject();
                    w.WriteString("id", c.Id);
                    w.WriteString("type", c.Set);
                    if (c.Item is not null) w.WriteString("item", c.Item);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
                w.WriteStartArray("destroyed");
                foreach (var id in s.Removed) w.WriteStringValue(id);
                w.WriteEndArray();
                w.WriteEndObject();
            }

            w.WriteStartObject("submissions");
            foreach (var p in s.Players)
            {
                if (!s.Submissions.TryGetValue(p.Id, out var sub)) continue;
                w.WriteStartObject(p.Id);
                w.WriteString("type", sub.Type);
                w.WriteStartObject("params");
                foreach (var (name, value) in sub.Params)
                {
                    w.WritePropertyName(name);
                    Normalizer.WriteValue(w, value);
                }
                w.WriteEndObject();
                w.WriteEndObject();
            }
            w.WriteEndObject();

            WriteClock(w, s);
            WritePrompts(w, s);
            if (!snapshot) WriteUndo(w, s);

            w.WriteStartObject("rng");
            w.WriteString("seed", s.Seed.ToString(CultureInfo.InvariantCulture));
            w.WriteNumber("counter", s.Counter);
            w.WriteEndObject();

            w.WriteStartArray("log");
            foreach (var line in s.Log) w.WriteStringValue(line.Text); // null: a line onlookers are not given
            w.WriteEndArray();
            if (s.LogTotal > s.Log.Count) w.WriteNumber("logTotal", s.LogTotal);
            if (s.LogUnread.Count > 0)
            {
                w.WriteStartObject("logUnread");
                foreach (var (reader, lines) in s.LogUnread.OrderBy(kv => kv.Key, StringComparer.Ordinal)) w.WriteNumber(reader, lines);
                w.WriteEndObject();
            }
            // The words of the players told more than an onlooker, by the line's place in the log above.
            if (s.Log.Any(l => l.Seats is not null))
            {
                w.WriteStartObject("logSeats");
                for (var i = 0; i < s.Log.Count; i++)
                    if (s.Log[i].Seats is { } seats)
                    {
                        w.WriteStartObject(i.ToString(CultureInfo.InvariantCulture));
                        foreach (var p in s.Players) if (seats.TryGetValue(p.Id, out var own)) w.WriteString(p.Id, own);
                        w.WriteEndObject();
                    }
                w.WriteEndObject();
            }
            w.WriteNumber("turn", s.Turn);
            if (s.GlimpseSeq.Count > 0)
            {
                w.WriteStartObject("glimpseSeq");
                foreach (var (reader, seq) in s.GlimpseSeq.OrderBy(kv => kv.Key, StringComparer.Ordinal)) w.WriteNumber(reader, seq);
                w.WriteEndObject();
            }
            if (s.Glimpses.Count > 0)
            {
                w.WriteStartObject("glimpses");
                foreach (var (reader, shown) in s.Glimpses.OrderBy(kv => kv.Key, StringComparer.Ordinal))
                {
                    w.WriteStartArray(reader);
                    foreach (var g in shown)
                    {
                        w.WriteStartObject();
                        w.WriteString("piece", g.Piece);
                        w.WriteString("at", g.At);
                        w.WriteString("card", g.Card);
                        w.WriteEndObject();
                    }
                    w.WriteEndArray();
                }
                w.WriteEndObject();
            }

            w.WritePropertyName("result");
            if (s.Winners is null) w.WriteNullValue();
            else
            {
                w.WriteStartObject();
                w.WriteStartArray("winners");
                foreach (var id in s.Winners) w.WriteStringValue(id);
                w.WriteEndArray();
                WriteScores(w, s);
                w.WriteEndObject();
            }
            w.WriteEndObject();
        }
        return buffer.WrittenSpan.ToArray();
    }

    /// <summary>Writes <c>"scores"</c>: each player's score in seat order, or null when the game records none.</summary>
    public static void WriteScores(Utf8JsonWriter w, GameState s)
    {
        if (s.Scores is null) { w.WriteNull("scores"); return; }
        w.WriteStartObject("scores");
        foreach (var p in s.Players) w.WriteNumber(p.Id, s.Scores[p.Id]);
        w.WriteEndObject();
    }

    /// <summary>Reads stored state; throws <see cref="ArgumentException"/> when it is malformed.</summary>
    public static GameState Read(GameModel model, JsonElement root)
    {
        try
        {
            if (root.ValueKind != JsonValueKind.Object || Prop(root, "engine").GetInt32() != EngineVersion)
                throw new ArgumentException("Not an engine state (or an unsupported engine version).");

            var players = Prop(root, "players").EnumerateArray()
                .Select(p => new EnginePlayer(Prop(p, "id").GetString()!, Prop(p, "name").GetString()!, Prop(p, "seat").GetInt32()))
                .OrderBy(p => p.Seat).ToList();

            var rng = Prop(root, "rng");
            var state = Blank(model, players, ulong.Parse(Prop(rng, "seed").GetString()!, CultureInfo.InvariantCulture));
            state.Counter = Prop(rng, "counter").GetInt64();
            state.Phase = Prop(root, "phase").GetString()!;
            if (state.Phase.Length == 0) state.Phase = model.Phases[0].Id; // saved by a game that ended during setup, before it rested on the first phase
            if (!model.PhaseById.ContainsKey(state.Phase)) throw new ArgumentException($"Unknown phase '{state.Phase}'.");
            state.Stack.AddRange(OptionalStrings(root, "stack"));
            if (state.Stack.Any(x => !model.PhaseById.ContainsKey(x))) throw new ArgumentException("Unknown phase in the phase stack.");
            state.InitCurrent(Prop(root, "current").GetString());
            if (state.Current is not null && !state.PlayerById.ContainsKey(state.Current))
                throw new ArgumentException("Unknown current player.");
            state.Turn = Prop(root, "turn").GetInt64();
            var seatLines = root.TryGetProperty("logSeats", out var logSeats) && logSeats.ValueKind == JsonValueKind.Object ? logSeats : default;
            foreach (var line in Prop(root, "log").EnumerateArray())
                state.Log.Add(new LogLine(line.GetString(),
                    seatLines.ValueKind == JsonValueKind.Object && seatLines.TryGetProperty(state.Log.Count.ToString(CultureInfo.InvariantCulture), out var seats)
                        ? seats.EnumerateObject().ToDictionary(s => s.Name, s => s.Value.GetString()) : null));
            if (root.TryGetProperty("glimpseSeq", out var glimpseSeq) && glimpseSeq.ValueKind == JsonValueKind.Object)
                foreach (var reader in glimpseSeq.EnumerateObject()) state.GlimpseSeq[reader.Name] = reader.Value.GetInt64();
            if (root.TryGetProperty("glimpses", out var glimpses) && glimpses.ValueKind == JsonValueKind.Object)
                foreach (var reader in glimpses.EnumerateObject())
                    state.Glimpses[reader.Name] = reader.Value.EnumerateArray().Select(g => new Glimpse(Prop(g, "piece").GetString()!, Prop(g, "at").GetString()!, Prop(g, "card").GetString()!)).ToList();
            state.LogTotal = root.TryGetProperty("logTotal", out var total) ? total.GetInt64() : state.Log.Count;
            if (root.TryGetProperty("logUnread", out var unread) && unread.ValueKind == JsonValueKind.Object)
                foreach (var reader in unread.EnumerateObject()) state.LogUnread[reader.Name] = reader.Value.GetInt64();

            if (root.TryGetProperty("supply", out var supply)) ReadSupply(model, state, supply);
            if (root.TryGetProperty("boardEdits", out var boardEdits) && boardEdits.ValueKind == JsonValueKind.Object)
                ReadBoardEdits(model, state, boardEdits);
            if (root.TryGetProperty("places", out var places) && places.ValueKind == JsonValueKind.Object)
                ReadPlaceState(model, state, places);
            if (root.TryGetProperty("watched", out var watched) && watched.ValueKind == JsonValueKind.Object)
                ReadWatched(model, state, watched);

            var zones = Prop(root, "zones");
            var keys = state.Zones.Keys.Concat(zones.EnumerateObject().Select(z => z.Name).Where(GameState.IsOnKey)).ToArray();
            foreach (var key in keys)
            {
                if (!zones.TryGetProperty(key, out var list)) continue;
                if (GameState.IsOnKey(key) && !state.Components.ContainsKey(key[GameState.OnPrefix.Length..]))
                    throw new ArgumentException($"Unknown place '{key}'.");
                foreach (var id in list.EnumerateArray())
                {
                    var c = id.GetString()!;
                    if (!state.Components.ContainsKey(c)) throw new ArgumentException($"Unknown component '{c}'.");
                    state.Zone(key).Add(c);
                    state.Location[c] = key;
                }
            }
            if (state.Location.Count != state.Components.Count)
                throw new ArgumentException("Every component must be in exactly one zone.");
            foreach (var piece in state.Location.Keys)
            {
                var depth = 1;
                for (var holder = state.Holder(piece); holder is not null; holder = state.Holder(holder))
                    if (++depth > GameState.MaxNesting || holder == piece) throw new ArgumentException("Pieces are stacked in a loop or too deep.");
            }

            var vars = Prop(root, "vars");
            var globals = Prop(vars, "g");
            foreach (var v in model.StoredGlobals)
                if (globals.TryGetProperty(v.Id, out var gv)) state.Globals[v.Id] = ReadValue(gv);
            var perPlayer = Prop(vars, "p");
            foreach (var p in players)
            {
                if (!perPlayer.TryGetProperty(p.Id, out var pv)) continue;
                foreach (var v in model.StoredPlayerVars)
                    if (pv.TryGetProperty(v.Id, out var x)) state.PlayerVars[p.Id][v.Id] = ReadValue(x);
            }

            if (root.TryGetProperty("pieces", out var pieces) && pieces.ValueKind == JsonValueKind.Object)
                foreach (var entry in pieces.EnumerateObject())
                {
                    if (!state.Components.ContainsKey(entry.Name)) throw new ArgumentException($"Unknown component '{entry.Name}'.");
                    var info = state.EditPiece(entry.Name);
                    if (entry.Value.TryGetProperty("state", out var ps))
                        foreach (var kv in ps.EnumerateObject()) info.State[kv.Name] = ReadValue(kv.Value);
                    if (entry.Value.TryGetProperty("reveal", out var rv))
                        foreach (var id in rv.EnumerateArray()) info.Reveal.Add(id.GetString()!);
                    info.Hidden = entry.Value.TryGetProperty("hidden", out var hv) && hv.ValueKind == JsonValueKind.True;
                }

            if (root.TryGetProperty("entered", out var entered) && entered.ValueKind == JsonValueKind.Object)
                foreach (var entry in entered.EnumerateObject())
                {
                    if (!state.Components.ContainsKey(entry.Name)) throw new ArgumentException($"Unknown component '{entry.Name}'.");
                    state.Entered[entry.Name] = entry.Value.GetInt64();
                    state.EnterSeq = Math.Max(state.EnterSeq, entry.Value.GetInt64());
                }

            if (root.TryGetProperty("movers", out var movers) && movers.ValueKind == JsonValueKind.Object)
                foreach (var entry in movers.EnumerateObject())
                {
                    if (!state.Components.ContainsKey(entry.Name)) throw new ArgumentException($"Unknown component '{entry.Name}'.");
                    state.Movers[entry.Name] = entry.Value.GetString()!;
                }

            if (root.TryGetProperty("order", out var order))
                state.Order = order.EnumerateArray().Select(x => x.GetString()!).ToList();
            if (state.Order.Any(id => !state.PlayerById.ContainsKey(id))) throw new ArgumentException("Unknown player in the turn order.");
            if (root.TryGetProperty("teams", out var teams))
                foreach (var p in players)
                    if (teams.TryGetProperty(p.Id, out var t)) state.Teams[p.Id] = t.ValueKind == JsonValueKind.Number ? t.GetInt64() : null;
            if (root.TryGetProperty("submissions", out var subs))
                foreach (var entry in subs.EnumerateObject())
                {
                    if (!state.PlayerById.ContainsKey(entry.Name)) throw new ArgumentException("Unknown player in the submissions.");
                    var args = new Dictionary<string, object?>();
                    foreach (var kv in Prop(entry.Value, "params").EnumerateObject()) args[kv.Name] = ReadValue(kv.Value);
                    state.Submissions[entry.Name] = new Submission(Prop(entry.Value, "type").GetString()!, args);
                }

            ReadClock(state, root);
            ReadPrompts(state, root);

            var result = Prop(root, "result");
            if (result.ValueKind == JsonValueKind.Object)
            {
                state.Winners = Prop(result, "winners").EnumerateArray().Select(x => x.GetString()!).ToList();
                if (result.TryGetProperty("scores", out var scores) && scores.ValueKind == JsonValueKind.Object)
                    state.Scores = scores.EnumerateObject().ToDictionary(x => x.Name, x => x.Value.GetInt64());
            }
            return state;
        }
        catch (Exception e) when (e is InvalidOperationException or KeyNotFoundException or FormatException or OverflowException)
        {
            throw new ArgumentException("The game state is malformed: " + e.Message, e);
        }
    }

    /// <summary>Re-creates the pieces that <c>create</c> made and drops those that <c>destroy</c> removed.</summary>
    private static void ReadSupply(GameModel model, GameState state, JsonElement supply)
    {
        state.Spawned = Prop(supply, "spawned").GetInt64();
        var removed = OptionalStrings(supply, "destroyed").ToList();
        var made = new List<ComponentDef>();
        foreach (var entry in Prop(supply, "created").EnumerateArray())
        {
            var type = model.ComponentSets.FirstOrDefault(s => s.Id == Prop(entry, "type").GetString())
                ?? throw new ArgumentException("A created piece has an unknown type.");
            var item = entry.TryGetProperty("item", out var itemId) && itemId.ValueKind == JsonValueKind.String
                ? type.ItemList.FirstOrDefault(i => i.Id == itemId.GetString()) ?? throw new ArgumentException("A created piece has an unknown item.")
                : null;
            made.Add(ComponentLayout.Spawn(type, item, Prop(entry, "id").GetString()!, ""));
        }
        var gone = removed.ToHashSet();
        if (gone.Any(id => !state.Components.ContainsKey(id))) throw new ArgumentException("Unknown component in the destroyed list.");
        var list = state.ComponentList.Where(c => !gone.Contains(c.Id)).Concat(made).ToList();
        state.ComponentList = list;
        state.Components = list.ToDictionary(c => c.Id);
        state.Removed.AddRange(removed);
    }

    private static IEnumerable<string> OptionalStrings(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? v.EnumerateArray().Select(x => x.GetString()!) : [];

    private static JsonElement Prop(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) ? v : throw new KeyNotFoundException($"missing '{name}'");

    private static MapValue ReadMap(JsonElement pairs)
    {
        var entries = new List<KeyValuePair<object, object?>>();
        foreach (var pair in pairs.EnumerateArray())
        {
            var key = ReadValue(pair[0]) ?? throw new InvalidOperationException("A map key cannot be empty.");
            entries.Add(new(MapValue.KeyOf(key), ReadValue(pair[1])));
        }
        try
        {
            return MapValue.FromSorted(entries);
        }
        catch (RuleException e)
        {
            throw new InvalidOperationException(e.Message);
        }
    }

    public static object? ReadValue(JsonElement v) => v.ValueKind switch
    {
        JsonValueKind.Null => null,
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Number => v.GetInt64(),
        JsonValueKind.String => v.GetString(),
        JsonValueKind.Array => v.EnumerateArray().Select(ReadValue).ToList(),
        JsonValueKind.Object when v.TryGetProperty(Normalizer.MapProperty, out var pairs) && pairs.ValueKind == JsonValueKind.Array =>
            ReadMap(pairs),
        _ => throw new InvalidOperationException("Unsupported value in state."),
    };
}
