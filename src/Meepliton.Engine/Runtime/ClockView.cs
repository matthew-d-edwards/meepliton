using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>The clocks in a player's view (format reference, 15.3): every running timer and the phase limit are public.</summary>
internal static class ClockView
{
    /// <summary>Writes <c>timers</c> (when any run) and <c>phaseDueAt</c> (when the phase has a limit running); nothing otherwise.</summary>
    public static void Write(Utf8JsonWriter w, GameState state)
    {
        if (state.Timers.Count > 0)
        {
            w.WriteStartArray("timers");
            foreach (var (name, timer) in state.Timers.OrderBy(kv => kv.Value.Due).ThenBy(kv => kv.Key, StringComparer.Ordinal))
            {
                w.WriteStartObject();
                w.WriteString("name", name);
                w.WriteString("label", timer.Label);
                w.WriteString("dueAt", Iso(timer.Due));
                w.WriteEndObject();
            }
            w.WriteEndArray();
        }
        if (state.PhaseDue is { } due) w.WriteString("phaseDueAt", Iso(due));
    }

    /// <summary>A time as an ISO 8601 UTC string with milliseconds, like <c>2030-01-01T00:01:00.000Z</c>.</summary>
    public static string Iso(long unixMilliseconds) =>
        DateTimeOffset.FromUnixTimeMilliseconds(unixMilliseconds).UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", System.Globalization.CultureInfo.InvariantCulture);
}
