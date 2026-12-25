using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>What a player sees of their undo: the words on the button and how many moves they can go back.</summary>
internal sealed record UndoInfo(string Label, int Steps);

/// <summary>
/// Taking back moves (format reference, 20.2). Before each of the acting player's moves the state is kept as a mark; <c>$undo</c> goes
/// back to the last one. A mark (and every earlier one) is thrown away as soon as going back would not be honest, which is worked out
/// by comparing the state before and after the move, and by noting what its scripts looked at: randomness used, something
/// newly seen by the player or moved from where they could not see, a hidden piece or variable read by a script, another player acting or being asked, the turn changing hands, a timer, the end of the game, or an action
/// marked <c>"undo": false</c>.
/// </summary>
internal static class Undo
{
    /// <summary>The most marks kept for one turn.</summary>
    public const int MaxMarks = 30;

    private static readonly string[] NeverRecorded = [EvaluationCycle.TickAction, EvaluationCycle.EndTurnAction];

    // ---- what the player may do ----

    /// <summary>What <paramref name="viewer"/> can take back right now, or null.</summary>
    public static UndoInfo? For(GameModel model, GameState state, string viewer)
    {
        if (model.Meta.Undo == "none" || state.IsOver) return null;
        try
        {
            var active = EvaluationCycle.ActivePlayers(model, state, new Budget(EngineLimits.Default));
            if (model.PhaseById[state.Phase].Simultaneous)
            {
                if (!active.Contains(viewer) || !state.Submissions.TryGetValue(viewer, out var sub) || model.ActionById[sub.Type].NoUndo) return null;
                return new UndoInfo($"Take back: {model.ActionById[sub.Type].Label}", 1);
            }
            if (state.Undo is not { Marks.Count: > 0 } log || log.Player != viewer || active.Count != 1 || active[0] != viewer) return null;
            return new UndoInfo("Take back: " + log.Marks[^1].Label, log.Marks.Count);
        }
        catch (RuleException)
        {
            return null;
        }
    }

    /// <summary>The <c>$undo</c> legal action, when there is something to take back.</summary>
    public static IEnumerable<RunnableAction> Offer(CompiledGame game, GameState state, string player)
    {
        if (For(game.Model, state, player) is { } info) yield return new RunnableAction(EvaluationCycle.UndoAction, info.Label, [], []);
    }

    // ---- going back ----

    /// <summary>Handles <c>$undo</c>: the state of the last mark, or a withdrawn submission in a simultaneous phase.</summary>
    public static Outcome Take(CompiledGame game, GameState state, string player, TraceSink? sink)
    {
        var model = game.Model;
        Outcome Refuse(string why)
        {
            sink?.Add("check", "refused", "Refused: " + why);
            return new Outcome(null, why, false, sink?.Entries);
        }
        if (model.Meta.Undo == "none") return Refuse("Taking back moves is not switched on for this game.");
        if (state.IsOver) return Refuse("The game is over.");
        if (!state.PlayerById.ContainsKey(player)) return Refuse("You are not a player in this game.");
        if (For(model, state, player) is null) return Refuse("There is nothing to take back.");

        GameState restored;
        if (model.PhaseById[state.Phase].Simultaneous)
        {
            restored = state.Clone();
            restored.Submissions.Remove(player);
            sink?.Add("do", "undo", $"{state.PlayerById[player].Name} took back their locked-in choice.");
        }
        else
        {
            var log = state.Undo!;
            var mark = log.Marks[^1];
            using var doc = JsonDocument.Parse(mark.Snapshot);
            restored = StateJson.Read(model, doc.RootElement);
            restored.Undo = log.Marks.Count > 1 ? new UndoLog(player, log.Marks[..^1]) : null;
            restored.AddLog($"{state.PlayerById[player].Name} took back: {mark.PublicLabel}");
            sink?.Add("do", "undo", $"{state.PlayerById[player].Name} took back: {mark.Label}.");
        }
        // Time and numbering never go backwards; the random stream does (it was not used since the mark, or the mark would be gone).
        restored.Now = state.Now;
        restored.LogTotal = Math.Max(restored.LogTotal, state.LogTotal);
        restored.PromptSeq = Math.Max(restored.PromptSeq, state.PromptSeq);
        restored.Turn = state.Turn + 1;
        return new Outcome(restored, null, false, sink?.Entries);
    }

    // ---- keeping marks ----

    /// <summary>Called after every accepted action: keeps, extends or throws away the acting player's marks on <paramref name="after"/>.</summary>
    /// <param name="readHidden">True when the move's scripts looked at something the player cannot see (see <see cref="HiddenWatch"/>).</param>
    public static void Record(CompiledGame game, GameState before, GameState after, string player, ActionRequest request, bool onlyAsked, bool readHidden = false)
    {
        var model = game.Model;
        if (model.Meta.Undo == "none") return;
        if (readHidden)
        {
            // What was read may now be in a value, a log line or the words of a question (even one that was only asked): the player
            // has learned something, so neither this move nor the ones before it can be taken back.
            after.Undo = null;
            return;
        }
        if (onlyAsked || IsDeclined(before, request))
        {
            after.Undo = before.Undo; // a question was only asked, or turned down: nothing changed
            return;
        }
        if (!Honest(model, before, after, player, request, out var action))
        {
            after.Undo = null;
            return;
        }
        var marks = before.Undo is { } log && log.Player == player ? [.. log.Marks] : new List<Checkpoint>();
        marks.Add(Mark(game, before, player, request, action));
        if (model.Meta.Undo == "step") marks.RemoveRange(0, marks.Count - 1);
        if (marks.Count > MaxMarks) marks.RemoveRange(0, marks.Count - MaxMarks);
        after.Undo = new UndoLog(player, marks);
    }

    /// <summary>
    /// A move that wrote nothing in the log gets one line: who did it, the action's name and what was chosen for it, as a short
    /// sentence ("Bob: Plant Carrot → row 2, column 3", "Bob: Claim Harbour – Mill"). A place chosen after something else is where
    /// that went, so it follows an arrow; a link is named by its two ends; the player's own name is not repeated on their pieces.
    /// It is written for someone who sees only what everyone sees: a piece that is hidden after the move is not named, numbers and
    /// typed text are left out, and a phase where everyone chooses at once says only that the player chose.
    /// </summary>
    public static void Say(GameModel model, GameState before, GameState after, string player, ActionRequest request)
    {
        if (after.LogTotal != before.LogTotal || IsDeclined(before, request) || !after.PlayerById.TryGetValue(player, out var who)) return;
        if (ActionOf(model, before, request) is not { } action) return;
        var held = request.Type == EvaluationCycle.AnswerAction ? before.Prompts.FirstOrDefault(p => p.Id == request.Params.GetValueOrDefault("prompt") as string)?.Held : null;
        var parameters = held?.Params ?? request.Params;
        var line = new System.Text.StringBuilder($"{who.Name}: {action.Label}");
        if (!(model.PhaseById.TryGetValue(before.Phase, out var phase) && phase.Simultaneous))
        {
            var look = new CardAppearance(model, after, new Budget(EngineLimits.Default), "");
            var hidden = new HiddenIds(model, after, "");
            var said = 0;
            foreach (var p in action.Params.Where(p => p.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order && parameters.ContainsKey(p.Name)))
            {
                var chosen = parameters[p.Name] is List<object?> many ? many : [parameters[p.Name]];
                foreach (var c in chosen.OfType<string>().Where(c => !hidden.IsHiddenPiece(c)))
                {
                    var words = Words(model, after, hidden, look, c);
                    if (words.StartsWith(who.Name + "'s ", StringComparison.Ordinal)) words = words[(who.Name.Length + 3)..];
                    if (words.Length == 0 || said == 6) continue;
                    line.Append(said == 0 ? " " : IsPlace(model, after, c) ? " \u2192 " : ", ").Append(words);
                    said++;
                }
            }
        }
        after.AddLog(line.ToString());
    }

    /// <summary>"No" to a confirmation changes nothing.</summary>
    private static bool IsDeclined(GameState before, ActionRequest request) =>
        request.Type == EvaluationCycle.AnswerAction && request.Params.GetValueOrDefault("choice") as string == "no"
        && before.Prompts.Any(p => p.Id == request.Params.GetValueOrDefault("prompt") as string && p.PromptId == PromptInstance.Confirm);

    /// <summary>True when the move can honestly be taken back (the rules of 20.2).</summary>
    private static bool Honest(GameModel model, GameState before, GameState after, string player, ActionRequest request, out ActionDef? action)
    {
        action = ActionOf(model, before, request);
        if (NeverRecorded.Contains(request.Type) || after.IsOver || action?.NoUndo == true) return false;
        if (model.PhaseById[before.Phase].Simultaneous) return false; // a submission is withdrawn, not rewound
        if (after.Counter != before.Counter) return false;            // randomness was used
        if (after.Prompts.Any(p => p.Player != player)) return false; // someone else was asked something
        if (StartedAClock(before, after)) return false;               // going back and doing it again would start the time afresh
        try
        {
            var budget = new Budget(EngineLimits.Default);
            if (EvaluationCycle.ActivePlayers(model, before, budget) is not [var b] || b != player) return false;
            if (EvaluationCycle.ActivePlayers(model, after, budget) is not [var a] || a != player) return false;
        }
        catch (RuleException)
        {
            return false;
        }
        return !LearnedSomething(model, before, after, player);
    }

    /// <summary>
    /// True when the move started something that runs out: a timer (or started one again), the time limit of a phase, or a question
    /// with a time limit. Taken back and done again, each would get its full time once more, so a player could put a deadline off
    /// for ever. Stopping a timer is fine: going back brings it back with the time it always had.
    /// </summary>
    private static bool StartedAClock(GameState before, GameState after)
    {
        if (after.PhaseDue is { } phase && phase != before.PhaseDue) return true;
        foreach (var (name, timer) in after.Timers)
            if (!before.Timers.TryGetValue(name, out var was) || was.Due != timer.Due) return true;
        return after.Prompts.Any(p => p.DueAt is not null && !before.Prompts.Any(b => b.Id == p.Id));
    }

    /// <summary>The action a move was, looking through an answer to a confirmation to the action it held.</summary>
    private static ActionDef? ActionOf(GameModel model, GameState before, ActionRequest request)
    {
        if (request.Type != EvaluationCycle.AnswerAction) return model.ActionById.GetValueOrDefault(request.Type);
        var open = before.Prompts.FirstOrDefault(p => p.Id == request.Params.GetValueOrDefault("prompt") as string);
        return open?.Held is { } held ? model.ActionById.GetValueOrDefault(held.Action) : null;
    }

    /// <summary>True when the move showed the player something they could not see, or moved a piece out of a place they could not see into.</summary>
    internal static bool LearnedSomething(GameModel model, GameState before, GameState after, string player)
    {
        var seenBefore = HiddenIds.VisibleTo(model, before, player);
        foreach (var id in HiddenIds.VisibleTo(model, after, player))
            if (before.Components.ContainsKey(id) && !seenBefore.Contains(id)) return true;
        foreach (var (id, place) in before.Location)
            if (!seenBefore.Contains(id) && after.Location.TryGetValue(id, out var now) && now != place) return true;
        return false;
    }

    /// <summary>
    /// A move's parameter in the words the player knows it by: a piece by its view label, a place or space by its label, a player by name.
    /// A piece the player cannot see is only "a card", never where it is or what it is.
    /// </summary>
    private static string Words(GameModel model, GameState state, HiddenIds hidden, CardAppearance look, object? value) => value switch
    {
        List<object?> list => string.Join(", ", list.Select(x => Words(model, state, hidden, look, x))),
        string s when hidden.IsHiddenPiece(s) => "a card",
        string s when IsPlace(model, state, s)
            => LegalActions.Describe(s.IndexOf("@~", StringComparison.Ordinal) is var at and >= 0 ? new LinkRef(s[..at], s[(at + 2)..]) : new ZoneRef(s), model, state, look),
        _ => LegalActions.Describe(value, model, state, look),
    };

    /// <summary>True for the key of a zone, a space or a link (not a player or a piece).</summary>
    private static bool IsPlace(GameModel model, GameState state, string key) =>
        !state.PlayerById.ContainsKey(key) && !state.Components.ContainsKey(key)
        && (key.Contains("@~", StringComparison.Ordinal) || model.Where(key).Container is ZoneDef || state.PlaceOf(model, key) is not null);

    private static Checkpoint Mark(CompiledGame game, GameState before, string player, ActionRequest request, ActionDef? action)
    {
        var model = game.Model;
        var source = before;
        var held = request.Type == EvaluationCycle.AnswerAction && before.Prompts.FirstOrDefault(p => p.Id == request.Params.GetValueOrDefault("prompt") as string) is { Held: not null } open ? open : null;
        if (held is not null)
        {
            source = before.Clone();
            source.Prompts.Remove(held); // going back from a confirmed action returns to before it was asked about
            source.Undo = null;
        }
        var parameters = held?.Held!.Params ?? request.Params;
        var look = new CardAppearance(model, before, new Budget(EngineLimits.Default), player);
        var hidden = new HiddenIds(model, before, player);
        var words = action is null ? [] : action.Params.Where(p => parameters.ContainsKey(p.Name)).Select(p => Words(model, before, hidden, look, parameters[p.Name])).ToList();
        var label = action is null ? "answer" : words.Count == 0 ? action.Label : $"{action.Label} ({string.Join(", ", words)})";
        return new Checkpoint(label, action?.Label ?? "an answer", StateJson.Write(game, source, snapshot: true));
    }
}
