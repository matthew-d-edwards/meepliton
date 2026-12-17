using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Builds the catalog document: the single source for the validator, block palette and tooling.</summary>
internal static class CatalogBuilder
{
    private static readonly (string Name, string Doc)[] Values =
    [
        ("me", "The acting or viewing player; nothing in setup and phase onEnter."),
        ("current", "The current player. Assign to it to change whose turn it is: current = next(current);"),
        ("players", "All players in seat order."),
        ("phase", "The id of the current phase."),
    ];

    private static readonly (string Op, string Kind, string Doc)[] Operators =
    [
        ("+", "binary", "Add numbers, or join text when either side is text."),
        ("-", "binary", "Subtract numbers."),
        ("*", "binary", "Multiply numbers."),
        ("/", "binary", "Divide numbers, rounding down (floor division). Dividing by zero is an error."),
        ("%", "binary", "Remainder that is never negative (Euclidean modulo)."),
        ("==", "binary", "Equal (also written 'is'). Compares whole values."),
        ("!=", "binary", "Not equal (also written 'is not')."),
        ("<", "binary", "Less than, for two numbers or two texts."),
        ("<=", "binary", "Less than or equal."),
        (">", "binary", "Greater than."),
        (">=", "binary", "Greater than or equal."),
        ("&&", "binary", "Both true (also written 'and'). The right side is skipped when the left is false."),
        ("||", "binary", "Either true (also written 'or'). The right side is skipped when the left is true."),
        ("!", "unary", "Not (also written 'not')."),
        ("-", "unary", "Negative of a number."),
        ("?:", "conditional", "condition ? valueIfTrue : valueIfFalse"),
    ];

    public static JsonDocument Build()
    {
        var buffer = new ArrayBufferWriter<byte>(8192);
        using (var w = new Utf8JsonWriter(buffer))
        {
            w.WriteStartObject();
            w.WriteStartArray("values");
            foreach (var (name, doc) in Values)
            {
                w.WriteStartObject();
                w.WriteString("name", name);
                w.WriteString("doc", doc);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("operators");
            foreach (var (op, kind, doc) in Operators)
            {
                w.WriteStartObject();
                w.WriteString("operator", op);
                w.WriteString("kind", kind);
                w.WriteString("doc", doc);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("functions");
            foreach (var f in Functions.All) WriteEntry(w, f.Name, f.Category, f.Doc, f.Params);
            w.WriteEndArray();

            w.WriteStartArray("commands");
            foreach (var c in Commands.All) WriteEntry(w, c.Name, c.Category, c.Doc, c.Params);
            w.WriteEndArray();
            w.WriteEndObject();
        }
        return JsonDocument.Parse(buffer.WrittenMemory);
    }

    private static void WriteEntry(Utf8JsonWriter w, string name, string category, string doc, ParamSpec[] ps)
    {
        w.WriteStartObject();
        w.WriteString("name", name);
        w.WriteString("category", category);
        w.WriteString("doc", doc);
        w.WriteStartArray("params");
        foreach (var p in ps)
        {
            w.WriteStartObject();
            w.WriteString("name", p.Name);
            w.WriteString("kind", p.Kind);
            w.WriteEndObject();
        }
        w.WriteEndArray();
        w.WriteEndObject();
    }
}
