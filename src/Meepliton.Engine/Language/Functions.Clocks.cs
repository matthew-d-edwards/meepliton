namespace Meepliton.Engine;

/// <summary>Timers (format reference, 15.3): reading them.</summary>
internal static partial class Functions
{
    private static List<FunctionSpec> ClockFunctions() =>
    [
        new("timeLeft", "Clocks",
            "Whole seconds left on a named timer, or nothing when it is not running. Measured at the last moment the game was told the time (the last action or clock check).",
            [E("name")],
            (it, a, _) =>
            {
                var name = Commands.TimerName(a[0], "timeLeft");
                if (!it.State.Timers.TryGetValue(name, out var timer)) return null;
                var left = timer.Due - (it.State.Now ?? timer.Due);
                return Math.Max(0, (left + 999) / 1000);
            }),
    ];
}
