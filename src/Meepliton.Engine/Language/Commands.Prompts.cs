namespace Meepliton.Engine;

/// <summary>Prompts (format reference, 20.5): asking a player a question, holding an action behind one, and answering.</summary>
internal static partial class Commands
{
    private static List<CommandSpec> PromptCommands()
    {
        const string prompts = "Prompts";
        return
        [
            new("prompt", prompts,
                "Ask a player (or a list of players, each answering their own) a question declared under \"prompts\". The values after the prompt's name are handed over in the order of the prompt's \"params\". The rest of the script keeps running; the answer's own script does the work later. Until a player answers, their only actions are the answers.",
                [E("players"), E("prompt"), new ParamSpec("values", Optional: true, Variadic: true)],
                (it, a) => PromptHost.Ask(it, a[0], a[1], [.. a.Skip(2)])),
            new("hold", prompts,
                "Written as the very first statement of an action's effect: when a player takes the action, nothing happens yet and the named prompt is asked instead. Its answers decide with resume() (do the action now) or cancel() (drop it).",
                [E("prompt"), new ParamSpec("values", Optional: true, Variadic: true)],
                (_, _) => throw new RuleException("hold() must be the first statement of an action's effect.")),
            new("resume", prompts, "In an answer to a held action: do the held action now, as if it had just been taken (it is checked again first).", [],
                (it, _) => PromptHost.Request(it, "resume")),
            new("cancel", prompts, "In an answer to a held action: drop it; nothing happens.", [],
                (it, _) => PromptHost.Request(it, "cancel")),
            new("endTurnNow", prompts, "In an answer to a manual end-of-turn prompt of your own: hand the turn on now (the change that was being held is applied).", [],
                (it, _) => PromptHost.Request(it, "endTurn")),
        ];
    }
}
