using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>
/// What a player's view says about questions and taking back (format reference, 20.5 and 20.2). A player sees their own open questions
/// with their answers; everyone else only sees who is being waited on, and what is asked when the prompt is marked <c>public</c>.
/// </summary>
internal static class PromptView
{
    /// <summary>Writes <c>prompts</c> and <c>waitingOn</c> (games that ask questions) and <c>undo</c> (games with undo).</summary>
    public static void Write(
        Utf8JsonWriter w, GameModel model, GameState state, string viewer, IReadOnlyList<RunnableAction> legal, CardAppearance look,
        HiddenIds hidden, Budget budget, Action<Utf8JsonWriter, IReadOnlyList<RunnableInput>> writeInputs)
    {
        if (model.UsesPrompts)
        {
            w.WriteStartArray("prompts");
            foreach (var open in state.Prompts.Where(p => p.Player == viewer).Reverse())
                WritePrompt(w, model, state, open, legal, look, hidden, budget, writeInputs);
            w.WriteEndArray();

            w.WriteStartArray("waitingOn");
            foreach (var open in state.Prompts.Where(p => p.Player != viewer))
            {
                w.WriteStartObject();
                w.WriteString("player", open.Player);
                var text = WaitingText(state, open);
                if (text is not null) w.WriteString("text", text);
                w.WriteEndObject();
            }
            w.WriteEndArray();
        }
        if (model.Meta.Undo != "none")
        {
            var info = Undo.For(model, state, viewer);
            if (info is null && !IsActing(model, state, viewer)) w.WriteNull("undo");
            else
            {
                w.WriteStartObject("undo");
                w.WriteBoolean("available", info is not null);
                if (info is null) w.WriteNull("label"); else w.WriteString("label", info.Label);
                w.WriteNumber("steps", info?.Steps ?? 0);
                w.WriteEndObject();
            }
        }
    }

    /// <summary>True for a player whose move it is (they get an unavailable button rather than none).</summary>
    private static bool IsActing(GameModel model, GameState state, string viewer)
    {
        try
        {
            return !state.IsOver && EvaluationCycle.ActivePlayers(model, state, new Budget(EngineLimits.Default)).Contains(viewer);
        }
        catch (RuleException)
        {
            return false;
        }
    }

    /// <summary>What others may read of a question: nothing, unless it is public (the end of a turn is always said in the same words).</summary>
    private static string? WaitingText(GameState state, PromptInstance open) =>
        open.PromptId == PromptInstance.EndTurn ? $"{state.PlayerById[open.Player].Name} is finishing their turn" : open.Public ? open.Text : null;

    private static void WritePrompt(
        Utf8JsonWriter w, GameModel model, GameState state, PromptInstance open, IReadOnlyList<RunnableAction> legal, CardAppearance look,
        HiddenIds hidden, Budget budget, Action<Utf8JsonWriter, IReadOnlyList<RunnableInput>> writeInputs)
    {
        var def = model.PromptById.GetValueOrDefault(open.PromptId);
        w.WriteStartObject();
        w.WriteString("id", open.Id);
        w.WriteString("promptId", open.PromptId);
        w.WriteString("text", open.PromptId == PromptInstance.EndTurn && open.Text.Length == 0 ? "Your turn is done." : open.Text);
        if (open.DueAt is { } due) w.WriteString("dueAt", ClockView.Iso(due));
        WriteShow(w, model, state, open, def, look, hidden, budget);

        var answers = state.Prompts.Last(p => p.Player == open.Player) == open ? legal.Where(a => a.Type == EvaluationCycle.AnswerAction && (string?)a.Params["prompt"] == open.Id).ToList() : [];
        // "param" names the answer parameter that carries the chosen id: "choice" for buttons, "picked" for pieces and values.
        w.WriteString("param", def?.Input is null ? "choice" : PromptDef.InputName);
        if (def?.Input is not null && def.Input.Kind != ParamKind.Pick)
        {
            if (answers.FirstOrDefault()?.Inputs is { } inputs) writeInputs(w, inputs);
        }
        else
        {
            w.WriteStartArray("choices");
            var images = def?.Choices.ToDictionary(c => c.Id, c => c.Image) ?? [];
            foreach (var a in answers)
            {
                w.WriteStartObject();
                var id = Values.Str(Values.Wire(a.Params.TryGetValue("choice", out var c) ? c : a.Params[PromptDef.InputName]));
                w.WriteString("id", id);
                w.WriteString("label", a.Label);
                if (images.GetValueOrDefault(id) is { } image && Images.Resolve(model.AssetByName, image) is { } resolved) resolved.Write(w, "image");
                w.WriteEndObject();
            }
            w.WriteEndArray();
        }
        w.WriteEndObject();
    }

    /// <summary>The piece or place drawn beside the question, only when the player may see it.</summary>
    private static void WriteShow(Utf8JsonWriter w, GameModel model, GameState state, PromptInstance open, PromptDef? def, CardAppearance look, HiddenIds hidden, Budget budget)
    {
        if (def?.Show is not { } show) return;
        object? value;
        try
        {
            value = RuleEvaluators.Create(model, state, budget, open.Player, allowRandom: false).Evaluate(show.Node, PromptHost.ArgScope(def, open.Args));
        }
        catch (RuleException)
        {
            return;
        }
        if (value is string id && state.Components.ContainsKey(id))
        {
            if (hidden.IsHiddenPiece(id)) return;
            var appearance = look.Of(id);
            w.WriteStartObject("show");
            w.WriteString("id", id);
            w.WriteString("label", appearance.Label);
            ImageRef.Write(w, "image", appearance.Image);
            w.WriteEndObject();
        }
        else if (value is ZoneRef zone)
        {
            w.WriteStartObject("show");
            w.WriteString("zone", zone.Key);
            w.WriteString("label", LegalActions.Describe(zone, model, state, look));
            w.WriteEndObject();
        }
    }
}
