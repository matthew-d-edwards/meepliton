namespace Meepliton.Engine;

/// <summary>Timers (format reference, 15.3): the commands that start and stop them.</summary>
internal static partial class Commands
{
    /// <summary>The most timers that may run at once.</summary>
    public const int MaxTimers = 20;

    /// <summary>The longest timer name or label, in characters.</summary>
    public const int MaxTimerText = 40;

    public const long MinTimerSeconds = 1, MaxTimerSeconds = 86_400;

    private static List<CommandSpec> ClockCommands()
    {
        const string clocks = "Clocks";
        return
        [
            new("startTimer", clocks,
                "Start a countdown with a name, from 1 second up to a day. When it runs out, rules with on \"timer\" and that name run. Starting a timer that is already running restarts it. The optional label is what the table shows next to the countdown (default: the name).",
                [E("name"), E("seconds"), new ParamSpec("label", Optional: true)],
                (it, a) =>
                {
                    var name = TimerName(a[0], "startTimer");
                    var seconds = a[1] as long? ?? throw new RuleException("startTimer() needs a whole number of seconds.");
                    if (seconds < MinTimerSeconds || seconds > MaxTimerSeconds)
                        throw new RuleException($"startTimer(): seconds must be between {MinTimerSeconds} and {MaxTimerSeconds:N0}, not {seconds:N0}.");
                    var label = a.Length > 2 && a[2] is not null ? Values.Str(a[2]) : name;
                    if (label.Length > MaxTimerText) throw new RuleException($"startTimer(): the label can have at most {MaxTimerText} characters.");
                    if (it.State.Now is not { } now)
                        throw new RuleException("startTimer(): this game uses clocks, so the host must tell the engine the current time (Apply and CreateInitialState take it).");
                    if (!it.State.Timers.ContainsKey(name) && it.State.Timers.Count >= MaxTimers)
                        throw new RuleException($"Rule limit exceeded: at most {MaxTimers} timers can run at once.");
                    it.State.Timers[name] = new TimerState(now + seconds * 1000, label);
                }),
            new("cancelTimer", clocks, "Stop a named timer before it runs out. Nothing happens when it is not running.", [E("name")],
                (it, a) => it.State.Timers.Remove(TimerName(a[0], "cancelTimer"))),
        ];
    }

    /// <summary>A timer's name: non-empty text of at most <see cref="MaxTimerText"/> characters.</summary>
    public static string TimerName(object? v, string fn) =>
        v is string { Length: > 0 and <= MaxTimerText } name
            ? name
            : throw new RuleException($"{fn}() needs the timer's name as text of 1 to {MaxTimerText} characters.");
}
