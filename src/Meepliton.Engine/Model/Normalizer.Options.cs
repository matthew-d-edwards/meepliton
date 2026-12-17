using System.Text.Json;

namespace Meepliton.Engine;

internal static partial class Normalizer
{
    /// <summary>Written only when the game declares options, so every other definition normalizes exactly as before.</summary>
    private static void WriteOptions(Utf8JsonWriter w, IReadOnlyList<GameOptionDef> options)
    {
        if (options.Count == 0) return;
        w.WriteStartArray("options");
        foreach (var o in options)
        {
            w.WriteStartObject();
            w.WriteString("id", o.Id);
            w.WriteString("label", o.Label);
            w.WriteString("kind", o.Kind);
            if (o.Kind == GameOptionDef.Choice)
            {
                w.WriteStartArray("choices");
                foreach (var c in o.Choices)
                {
                    w.WriteStartObject();
                    w.WriteString("value", c.Value);
                    w.WriteString("label", c.Label);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }
            if (o.Kind == GameOptionDef.Number)
            {
                w.WriteNumber("min", o.Min!.Value);
                w.WriteNumber("max", o.Max!.Value);
            }
            w.WritePropertyName("default");
            switch (o.Default)
            {
                case bool b: w.WriteBooleanValue(b); break;
                case long n: w.WriteNumberValue(n); break;
                default: w.WriteStringValue((string)o.Default); break;
            }
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }
}
