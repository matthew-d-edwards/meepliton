using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// Builds what one player's client receives. The definition, the generator state and hidden
/// cards are never included; counts are always public.
/// </summary>
internal static class Projection
{
    public static byte[] Project(CompiledGame game, GameState state, string viewer, EngineLimits limits)
    {
        var model = game.Model;
        var budget = new Budget(limits);
        var appearance = new CardAppearance(model, state, budget, viewer);
        var phase = model.PhaseById[state.Phase];
        var buffer = new ArrayBufferWriter<byte>(4096);
        using var w = new Utf8JsonWriter(buffer);

        w.WriteStartObject();
        w.WriteNumber("engine", StateJson.EngineVersion);
        w.WriteString("name", model.Meta.Name);
        w.WriteString("phase", phase.Id);
        w.WriteString("phaseLabel", phase.Label);
        if (phase.Prompt is null || state.IsOver) w.WriteNull("prompt"); else w.WriteString("prompt", phase.Prompt);
        var current = state.IsOver ? null : state.Current;
        if (current is null) w.WriteNull("currentPlayerId"); else w.WriteString("currentPlayerId", current);

        w.WriteStartArray("activePlayerIds");
        if (!state.IsOver)
        {
            if (phase.ActiveAll) foreach (var p in state.Players) w.WriteStringValue(p.Id);
            else if (state.Current is not null) w.WriteStringValue(state.Current);
        }
        w.WriteEndArray();

        var status = EvaluateStatus(model, state, budget, viewer);
        if (status is null) w.WriteNull("status"); else w.WriteString("status", status);

        w.WriteStartArray("players");
        foreach (var p in state.Players)
        {
            w.WriteStartObject();
            w.WriteString("id", p.Id);
            w.WriteString("name", p.Name);
            w.WriteNumber("seat", p.Seat);
            if (model.Meta.SeatParityTeams) w.WriteNumber("team", p.Seat % 2); else w.WriteNull("team");
            w.WriteStartArray("vars");
            foreach (var v in model.Vars.Where(v => v.PerPlayer && v.Show)) WriteVar(w, v, state.PlayerVars[p.Id][v.Id]);
            w.WriteEndArray();
            w.WriteEndObject();
        }
        w.WriteEndArray();

        w.WriteStartArray("globals");
        foreach (var v in model.Vars.Where(v => !v.PerPlayer && v.Show)) WriteVar(w, v, state.Globals[v.Id]);
        w.WriteEndArray();

        w.WriteStartArray("zones");
        foreach (var z in model.Zones)
        {
            if (!z.PerPlayer) WriteZone(w, z, z.Id, null);
            else foreach (var p in state.Players) WriteZone(w, z, GameState.ZoneKey(z.Id, p.Id), p.Id);
        }
        w.WriteEndArray();

        w.WriteStartArray("boards");
        foreach (var b in model.Boards)
        {
            w.WriteStartObject();
            w.WriteString("id", b.Id);
            w.WriteString("label", b.Label);
            w.WriteString("type", "grid");
            w.WriteNumber("rows", b.Rows);
            w.WriteNumber("cols", b.Cols);
            w.WriteStartArray("spaces");
            for (var r = 0; r < b.Rows; r++)
                for (var c = 0; c < b.Cols; c++)
                {
                    var key = SpaceInfo.Key(b.Id, r, c);
                    w.WriteStartObject();
                    w.WriteString("key", key);
                    w.WriteNumber("row", r);
                    w.WriteNumber("col", c);
                    w.WriteStartArray("cards");
                    foreach (var id in state.Zones[key]) WriteCard(w, id);
                    w.WriteEndArray();
                    w.WriteEndObject();
                }
            w.WriteEndArray();
            w.WriteEndObject();
        }
        w.WriteEndArray();

        w.WriteStartArray("legalActions");
        foreach (var a in GameRunner.Legal(game, state, viewer, limits))
        {
            w.WriteStartObject();
            w.WriteString("type", a.Type);
            w.WriteString("label", a.Label);
            w.WriteStartObject("params");
            foreach (var (name, value) in a.Params)
            {
                w.WritePropertyName(name);
                Normalizer.WriteValue(w, value is ZoneRef z ? z.Key : value);
            }
            w.WriteEndObject();
            w.WriteStartObject("paramLabels");
            foreach (var (name, label) in a.ParamLabels) w.WriteString(name, label);
            w.WriteEndObject();
            w.WriteEndObject();
        }
        w.WriteEndArray();

        w.WriteStartArray("log");
        foreach (var line in state.Log) w.WriteStringValue(line);
        w.WriteEndArray();

        w.WritePropertyName("result");
        if (state.Winners is null) w.WriteNullValue();
        else
        {
            w.WriteStartObject();
            w.WriteStartArray("winners");
            foreach (var id in state.Winners) w.WriteStringValue(id);
            w.WriteEndArray();
            w.WriteEndObject();
        }
        w.WriteEndObject();
        w.Flush();
        return buffer.WrittenSpan.ToArray();

        void WriteZone(Utf8JsonWriter writer, ZoneDef z, string key, string? owner)
        {
            var cards = state.Zones[key];
            writer.WriteStartObject();
            writer.WriteString("key", key);
            writer.WriteString("id", z.Id);
            writer.WriteString("label", z.Label);
            if (owner is null) writer.WriteNull("owner"); else writer.WriteString("owner", owner);
            writer.WriteString("layout", z.Layout);
            writer.WriteString("visibility", z.Visibility);
            writer.WriteNumber("count", cards.Count);
            IEnumerable<string>? visible = z.Visibility switch
            {
                "public" => cards,
                "top" => cards.Count == 0 ? [] : [cards[^1]],
                "owner" => owner == viewer ? cards : null,
                _ => null,
            };
            if (visible is null) writer.WriteNull("cards");
            else
            {
                writer.WriteStartArray("cards");
                foreach (var id in visible) WriteCard(writer, id);
                writer.WriteEndArray();
            }
            writer.WriteEndObject();
        }

        void WriteCard(Utf8JsonWriter writer, string id)
        {
            var (label, color, shape) = appearance.Of(id);
            writer.WriteStartObject();
            writer.WriteString("id", id);
            writer.WriteString("label", label);
            writer.WriteString("color", color);
            writer.WriteString("shape", shape);
            writer.WriteStartObject("props");
            foreach (var (k, v) in state.Components[id].Props)
            {
                writer.WritePropertyName(k);
                Normalizer.WriteValue(writer, v);
            }
            writer.WriteEndObject();
            writer.WriteEndObject();
        }
    }

    private static void WriteVar(Utf8JsonWriter w, VarDef v, object? value)
    {
        w.WriteStartObject();
        w.WriteString("id", v.Id);
        w.WriteString("label", v.Label);
        w.WritePropertyName("value");
        Normalizer.WriteValue(w, value);
        w.WriteEndObject();
    }

    private static string? EvaluateStatus(GameModel model, GameState state, Budget budget, string viewer)
    {
        if (model.View.Status is not { } status) return null;
        try
        {
            var v = RuleEvaluators.Create(model, state, budget, viewer, allowRandom: false).Evaluate(status.Node, new Scope(null));
            return v is null ? null : Values.Str(v);
        }
        catch (RuleException)
        {
            return null;
        }
    }
}
