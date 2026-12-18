using System.Text.Json;

namespace Meepliton.Engine;

internal static partial class Normalizer
{
    private static void WriteEndTurn(Utf8JsonWriter w, EndTurnDef e)
    {
        w.WriteStartObject("endTurn");
        w.WriteString("mode", e.Manual ? "manual" : "auto");
        if (e.Anytime) w.WriteBoolean("anytime", true);
        if (e.Do is not null) WriteScript(w, "do", e.Do);
        if (e.Prompt is not null) w.WriteString("prompt", e.Prompt);
        w.WriteEndObject();
    }

    /// <summary>A phase's side moves (31): always a list, each entry with <c>who</c> (when it has one) and then <c>actions</c>.</summary>
    private static void WriteSide(Utf8JsonWriter w, IReadOnlyList<SideDef> side)
    {
        w.WriteStartArray("also");
        foreach (var entry in side)
        {
            w.WriteStartObject();
            if (entry.Who is not null)
            {
                w.WritePropertyName("who");
                AstWriter.WriteExpr(w, entry.Who.Node);
            }
            w.WriteStartArray("actions");
            foreach (var a in entry.Actions) w.WriteStringValue(a);
            w.WriteEndArray();
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }

    private static void WritePrompts(Utf8JsonWriter w, IReadOnlyList<PromptDef> prompts)
    {
        if (prompts.Count == 0) return;
        w.WriteStartArray("prompts");
        foreach (var p in prompts)
        {
            w.WriteStartObject();
            w.WriteString("id", p.Id);
            if (p.Params.Count > 0)
            {
                w.WriteStartArray("params");
                foreach (var name in p.Params) w.WriteStringValue(name);
                w.WriteEndArray();
            }
            w.WritePropertyName("text");
            AstWriter.WriteExpr(w, p.Text.Node);
            if (p.Show is not null)
            {
                w.WritePropertyName("show");
                AstWriter.WriteExpr(w, p.Show.Node);
            }
            if (p.Choices.Count > 0)
            {
                w.WriteStartArray("choices");
                foreach (var c in p.Choices)
                {
                    w.WriteStartObject();
                    w.WriteString("id", c.Id);
                    w.WriteString("label", c.Label);
                    if (c.Image is not null) w.WriteString("image", c.Image);
                    if (c.Do is not null) WriteScript(w, "do", c.Do);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }
            if (p.Input is { } input) WriteInput(w, input);
            if (p.Do is not null) WriteScript(w, "do", p.Do);
            if (!p.Blocks) w.WriteBoolean("blocks", false);
            if (p.Public) w.WriteBoolean("public", true);
            if (p.TimeLimit is not null)
            {
                w.WritePropertyName("timeLimit");
                AstWriter.WriteExpr(w, p.TimeLimit.Node);
            }
            if (p.OnTimeoutChoice is not null) w.WriteString("onTimeout", p.OnTimeoutChoice);
            else if (p.OnTimeout is not null) WriteScript(w, "onTimeout", p.OnTimeout);
            if (p.OnEmpty is not null) WriteScript(w, "onEmpty", p.OnEmpty);
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }

    /// <summary>A prompt's input in the form the loader reads: <c>pick</c> / <c>order</c> / <c>number</c> / <c>entry</c>.</summary>
    private static void WriteInput(Utf8JsonWriter w, ActionParamDef p)
    {
        if (p.Kind == ParamKind.Amounts || p.Start is not null)
        {
            // written as the action parameter of that kind is, without its name, label and kind
            w.WriteStartObject(ActionParamDef.KindName(p.Kind));
            WriteParamSlots(w, p);
            w.WriteEndObject();
            return;
        }
        w.WriteStartObject(p.Kind switch { ParamKind.Text => "entry", ParamKind.Number => "number", ParamKind.Order => "order", _ => "pick" });
        foreach (var (name, expr) in new (string, CompiledExpr?)[] { ("from", p.From), ("min", p.Min), ("max", p.Max), ("oneOf", p.OneOf) })
        {
            if (expr is null) continue;
            w.WritePropertyName(name);
            AstWriter.WriteExpr(w, expr.Node);
        }
        if (p.Kind == ParamKind.Text) w.WriteNumber("maxLength", p.MaxLength);
        w.WriteEndObject();
    }
}
