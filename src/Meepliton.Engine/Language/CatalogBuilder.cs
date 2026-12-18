using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Builds the catalog document: the single source for the validator, block palette and tooling.</summary>
internal static class CatalogBuilder
{
    private static readonly (string Name, string Doc)[] Values =
    [
        ("me", "The acting or viewing player; nothing in setup and in the rules of a phase."),
        ("current", "The current player. Assign to it to change whose turn it is: current = next(current);"),
        ("players", "All players in seat order."),
        ("order", "The players still taking part, in turn order. Starts as seat order; assign to it to re-order players or eliminate one: order = without(order, p);"),
        ("phase", "The id of the current phase."),
        ("option", "The settings the host chose when the table was made, read as option.name (for example option.length). Only games that declare options have it."),
    ];

    /// <summary>Rule events and the names each binds for the rule's 'if' and 'do' (section 13.4).</summary>
    private static readonly (string On, string Doc)[] Events =
    [
        ("moved", "After a piece changes place."),
        ("changed", "After the value named in 'of' changes: a variable (game.x, player.x), a property of every piece of a type (units.wounded), of a zone or of a board's spaces (market.open), or an expression such as count(deck) that is worked out again after things happen. thing is what changed (the piece, place or player), with old and new; player is bound for player variables. 'var' is the short way to name a variable. Changes made by setup do not count."),
        ("acted", "After an action's effect; set 'action' to react to one action only. me is the acting player."),
        ("turn", "After the current player changes."),
        ("timer", "When the timer named in 'timer' runs out (see startTimer). The name is bound as timer."),
        (RuleDef.Check, "Not a reaction: it refuses an action. The action is refused with the 'deny' message when 'if' is true; action is bound, and set 'action' to guard one action only."),
        (RuleDef.Always, "Whenever its 'if' is true once everything else has finished (win, lose, clean-up). It must make its own condition false."),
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

            w.WriteStartArray("events");
            foreach (var (on, doc) in Events)
            {
                w.WriteStartObject();
                w.WriteString("on", on);
                w.WriteString("doc", doc);
                w.WriteStartArray("names");
                foreach (var name in on == "changed" ? ["thing", "player", "old", "new"] : Binder.EventNames(on, playerVariable: false)) w.WriteStringValue(name);
                w.WriteEndArray();
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("functions");
            foreach (var f in Functions.All) WriteEntry(w, f.Name, f.Category, f.Doc, f.Params);
            w.WriteEndArray();

            w.WriteStartArray("commands");
            foreach (var c in Commands.All) WriteEntry(w, c.Name, c.Category, c.Doc, c.Params);
            w.WriteEndArray();

            // Built-in names an older schemaVersion had, and how each is written now (format reference, 34).
            w.WriteStartArray("respelled");
            foreach (var r in RuleSpelling.Rows)
            {
                w.WriteStartObject();
                w.WriteString("name", r.Old);
                w.WriteString("kind", r.Command ? "command" : "function");
                w.WriteNumber("until", r.Until);
                w.WriteString("now", r.Now);
                w.WriteEndObject();
            }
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
            if (p.Optional) w.WriteBoolean("optional", true);
            if (p.Variadic) w.WriteBoolean("variadic", true);
            w.WriteEndObject();
        }
        w.WriteEndArray();
        w.WriteEndObject();
    }
}
