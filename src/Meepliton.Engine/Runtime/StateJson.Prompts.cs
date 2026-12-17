using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Writing and reading the questions, the held change of turn and the undo marks (format reference, section 20). Each is written only when present.</summary>
internal static partial class StateJson
{
    public static void WritePrompts(Utf8JsonWriter w, GameState s)
    {
        if (s.Prompts.Count > 0 || s.PromptSeq > 0)
        {
            w.WriteStartObject("prompts");
            w.WriteNumber("seq", s.PromptSeq);
            w.WriteStartArray("open");
            foreach (var p in s.Prompts)
            {
                w.WriteStartObject();
                w.WriteString("id", p.Id);
                w.WriteString("prompt", p.PromptId);
                w.WriteString("player", p.Player);
                w.WriteString("text", p.Text);
                if (!p.Blocks) w.WriteBoolean("blocks", false);
                if (p.Public) w.WriteBoolean("public", true);
                if (p.DueAt is { } due) w.WriteNumber("due", due);
                if (p.Args.Count > 0)
                {
                    w.WriteStartObject("args");
                    foreach (var (name, value) in p.Args)
                    {
                        w.WritePropertyName(name);
                        Normalizer.WriteValue(w, value);
                    }
                    w.WriteEndObject();
                }
                if (p.Held is { } held)
                {
                    w.WriteStartObject("held");
                    w.WriteString("action", held.Action);
                    w.WriteStartObject("params");
                    foreach (var (name, value) in held.Params)
                    {
                        w.WritePropertyName(name);
                        Normalizer.WriteValue(w, value);
                    }
                    w.WriteEndObject();
                    w.WriteEndObject();
                }
                w.WriteEndObject();
            }
            w.WriteEndArray();
            w.WriteEndObject();
        }
        if (s.Hold is { } hold)
        {
            w.WriteStartObject("hold");
            w.WriteString("player", hold.Player);
            if (hold.PromptId is not null) w.WriteString("prompt", hold.PromptId);
            if (hold.HasCurrent)
            {
                if (hold.Current is null) w.WriteNull("current"); else w.WriteString("current", hold.Current);
            }
            if (hold.Phase is { } phase)
            {
                w.WriteStartObject("phase");
                w.WriteString("kind", phase.Kind.ToString().ToLowerInvariant());
                if (phase.Target is not null) w.WriteString("target", phase.Target);
                w.WriteEndObject();
            }
            if (hold.Winners is { } winners)
            {
                w.WriteStartArray("winners");
                foreach (var id in winners) w.WriteStringValue(id);
                w.WriteEndArray();
            }
            w.WriteEndObject();
        }
    }

    public static void WriteUndo(Utf8JsonWriter w, GameState s)
    {
        if (s.Undo is not { Marks.Count: > 0 } undo) return;
        w.WriteStartObject("undo");
        w.WriteString("player", undo.Player);
        w.WriteStartArray("marks");
        foreach (var mark in undo.Marks)
        {
            w.WriteStartObject();
            w.WriteString("label", mark.Label);
            w.WriteString("public", mark.PublicLabel);
            w.WritePropertyName("state");
            w.WriteRawValue(mark.Snapshot, skipInputValidation: true);
            w.WriteEndObject();
        }
        w.WriteEndArray();
        w.WriteEndObject();
    }

    private static void ReadPrompts(GameState state, JsonElement root)
    {
        if (root.TryGetProperty("prompts", out var prompts) && prompts.ValueKind == JsonValueKind.Object)
        {
            state.PromptSeq = Prop(prompts, "seq").GetInt64();
            foreach (var p in Prop(prompts, "open").EnumerateArray())
            {
                var player = Prop(p, "player").GetString()!;
                if (!state.PlayerById.ContainsKey(player)) throw new ArgumentException("A question is open for an unknown player.");
                state.Prompts.Add(new PromptInstance(
                    Prop(p, "id").GetString()!, Prop(p, "prompt").GetString()!, player, ReadObject(p, "args"), Prop(p, "text").GetString()!,
                    !p.TryGetProperty("blocks", out var blocks) || blocks.ValueKind != JsonValueKind.False,
                    p.TryGetProperty("public", out var pub) && pub.ValueKind == JsonValueKind.True,
                    p.TryGetProperty("due", out var due) ? due.GetInt64() : null,
                    p.TryGetProperty("held", out var held) ? new HeldAction(Prop(held, "action").GetString()!, ReadObject(held, "params")) : null));
            }
        }
        if (root.TryGetProperty("hold", out var hold) && hold.ValueKind == JsonValueKind.Object)
        {
            var h = new TurnHold { Player = Prop(hold, "player").GetString()!, PromptId = hold.TryGetProperty("prompt", out var hp) ? hp.GetString() : null };
            if (hold.TryGetProperty("current", out var current))
            {
                h.HasCurrent = true;
                h.Current = current.ValueKind == JsonValueKind.String ? current.GetString() : null;
            }
            if (hold.TryGetProperty("phase", out var phase))
                h.Phase = new PhaseChange(Enum.Parse<PhaseChangeKind>(Prop(phase, "kind").GetString()!, ignoreCase: true),
                    phase.TryGetProperty("target", out var target) ? target.GetString() : null);
            if (hold.TryGetProperty("winners", out var winners)) h.Winners = winners.EnumerateArray().Select(x => x.GetString()!).ToList();
            state.Hold = h;
        }
        if (root.TryGetProperty("undo", out var undo) && undo.ValueKind == JsonValueKind.Object)
            state.Undo = new UndoLog(Prop(undo, "player").GetString()!, Prop(undo, "marks").EnumerateArray()
                .Select(m => new Checkpoint(Prop(m, "label").GetString()!, Prop(m, "public").GetString()!, System.Text.Encoding.UTF8.GetBytes(Prop(m, "state").GetRawText())))
                .ToList());
    }

    private static Dictionary<string, object?> ReadObject(JsonElement e, string name)
    {
        var result = new Dictionary<string, object?>();
        if (e.TryGetProperty(name, out var obj) && obj.ValueKind == JsonValueKind.Object)
            foreach (var kv in obj.EnumerateObject()) result[kv.Name] = ReadValue(kv.Value);
        return result;
    }
}
