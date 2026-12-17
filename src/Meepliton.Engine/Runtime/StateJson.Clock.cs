using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Writing and reading the clock part of the state (format reference, 15.3).</summary>
internal static partial class StateJson
{
    /// <summary>
    /// <c>"clock": { "now", "phaseDue", "phaseActive", "timers": [ { "name", "due", "label" } ] }</c>, times in milliseconds
    /// since 1970. Written only while a timer or a phase limit is running, so the state of other games is unchanged.
    /// </summary>
    public static void WriteClock(Utf8JsonWriter w, GameState s)
    {
        if (s.Timers.Count == 0 && s.PhaseDue is null) return;
        w.WriteStartObject("clock");
        if (s.Now is { } now) w.WriteNumber("now", now);
        if (s.PhaseDue is { } due)
        {
            w.WriteNumber("phaseDue", due);
            w.WriteStartArray("phaseActive");
            foreach (var id in s.PhaseActive) w.WriteStringValue(id);
            w.WriteEndArray();
        }
        w.WriteStartArray("timers");
        foreach (var (name, timer) in s.Timers.OrderBy(kv => kv.Value.Due).ThenBy(kv => kv.Key, StringComparer.Ordinal))
        {
            w.WriteStartObject();
            w.WriteString("name", name);
            w.WriteNumber("due", timer.Due);
            w.WriteString("label", timer.Label);
            w.WriteEndObject();
        }
        w.WriteEndArray();
        w.WriteEndObject();
    }

    private static void ReadClock(GameState state, JsonElement root)
    {
        if (!root.TryGetProperty("clock", out var clock) || clock.ValueKind != JsonValueKind.Object) return;
        if (clock.TryGetProperty("now", out var now)) state.Now = now.GetInt64();
        if (clock.TryGetProperty("phaseDue", out var due))
        {
            state.PhaseDue = due.GetInt64();
            state.PhaseActive = [.. OptionalStrings(clock, "phaseActive")];
        }
        if (clock.TryGetProperty("timers", out var timers) && timers.ValueKind == JsonValueKind.Array)
            foreach (var t in timers.EnumerateArray())
                state.Timers[Prop(t, "name").GetString()!] = new TimerState(Prop(t, "due").GetInt64(), Prop(t, "label").GetString()!);
    }

    /// <summary>The seed a stored state was created with.</summary>
    public static ulong ReadSeed(JsonElement root) =>
        root.ValueKind == JsonValueKind.Object && root.TryGetProperty("rng", out var rng) && rng.TryGetProperty("seed", out var seed)
        && ulong.TryParse(seed.GetString(), System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var value)
            ? value
            : throw new ArgumentException("The state does not hold a seed.", nameof(root));
}
