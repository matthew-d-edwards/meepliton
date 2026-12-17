using System.Buffers;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Writes a model back out as a definition document with every text slot replaced by AST.</summary>
internal static class Normalizer
{
    public static byte[] Write(GameModel m)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var w = new Utf8JsonWriter(buffer))
        {
            w.WriteStartObject();
            w.WriteNumber("schemaVersion", 1);

            w.WriteStartObject("meta");
            w.WriteString("name", m.Meta.Name);
            w.WriteString("description", m.Meta.Description);
            w.WriteNumber("minPlayers", m.Meta.MinPlayers);
            w.WriteNumber("maxPlayers", m.Meta.MaxPlayers);
            w.WriteString("teams", m.Meta.SeatParityTeams ? "seatParity" : "none");
            w.WriteEndObject();

            w.WriteStartArray("components");
            foreach (var c in m.ComponentSets)
            {
                w.WriteStartObject();
                w.WriteString("id", c.Id);
                w.WriteString("zone", c.Zone);
                if (c.Product.Count > 0)
                {
                    w.WriteStartObject("product");
                    foreach (var (key, values) in c.Product)
                    {
                        w.WriteStartArray(key);
                        foreach (var v in values) WriteValue(w, v);
                        w.WriteEndArray();
                    }
                    w.WriteEndObject();
                }
                if (c.Props.Count > 0)
                {
                    w.WriteStartObject("props");
                    foreach (var (key, value) in c.Props)
                    {
                        w.WritePropertyName(key);
                        WriteValue(w, value);
                    }
                    w.WriteEndObject();
                }
                w.WriteNumber("count", c.Count);
                if (c.PerPlayer) w.WriteBoolean("perPlayer", true);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            if (m.Boards.Count > 0)
            {
                w.WriteStartArray("boards");
                foreach (var b in m.Boards)
                {
                    w.WriteStartObject();
                    w.WriteString("id", b.Id);
                    w.WriteString("label", b.Label);
                    w.WriteString("type", "grid");
                    w.WriteNumber("rows", b.Rows);
                    w.WriteNumber("cols", b.Cols);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }

            w.WriteStartArray("zones");
            foreach (var z in m.Zones)
            {
                w.WriteStartObject();
                w.WriteString("id", z.Id);
                w.WriteString("label", z.Label);
                w.WriteString("scope", z.PerPlayer ? "player" : "shared");
                w.WriteString("visibility", z.Visibility);
                w.WriteString("layout", z.Layout);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("vars");
            foreach (var v in m.Vars)
            {
                w.WriteStartObject();
                w.WriteString("id", v.Id);
                w.WriteString("scope", v.PerPlayer ? "player" : "global");
                w.WritePropertyName("initial");
                WriteValue(w, v.Initial);
                w.WriteString("label", v.Label);
                w.WriteBoolean("show", v.Show);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("functions");
            foreach (var f in m.Functions)
            {
                w.WriteStartObject();
                w.WriteString("id", f.Id);
                w.WriteStartArray("params");
                foreach (var p in f.Params) w.WriteStringValue(p);
                w.WriteEndArray();
                w.WritePropertyName("body");
                AstWriter.WriteExpr(w, f.Body.Node);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            if (m.Setup is not null)
            {
                w.WritePropertyName("setup");
                AstWriter.WriteScript(w, m.Setup.Statements);
            }

            w.WriteStartArray("phases");
            foreach (var p in m.Phases)
            {
                w.WriteStartObject();
                w.WriteString("id", p.Id);
                w.WriteString("label", p.Label);
                w.WriteString("active", p.ActiveAll ? "all" : "current");
                if (p.Prompt is not null) w.WriteString("prompt", p.Prompt);
                if (p.OnEnter is not null)
                {
                    w.WritePropertyName("onEnter");
                    AstWriter.WriteScript(w, p.OnEnter.Statements);
                }
                w.WriteStartArray("actions");
                foreach (var a in p.Actions) w.WriteStringValue(a);
                w.WriteEndArray();
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartArray("actions");
            foreach (var a in m.Actions)
            {
                w.WriteStartObject();
                w.WriteString("id", a.Id);
                w.WriteString("label", a.Label);
                w.WriteStartArray("params");
                foreach (var p in a.Params)
                {
                    w.WriteStartObject();
                    w.WriteString("name", p.Name);
                    w.WriteString("label", p.Label);
                    w.WritePropertyName("from");
                    AstWriter.WriteExpr(w, p.From.Node);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
                w.WriteStartArray("require");
                foreach (var r in a.Require)
                {
                    w.WriteStartObject();
                    w.WritePropertyName("when");
                    AstWriter.WriteExpr(w, r.When.Node);
                    w.WriteString("message", r.Message);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
                w.WritePropertyName("effect");
                AstWriter.WriteScript(w, a.Effect.Statements);
                w.WriteEndObject();
            }
            w.WriteEndArray();

            w.WriteStartObject("view");
            if (m.View.CardLabel is not null || m.View.CardColor is not null || m.View.CardShape is not null)
            {
                w.WriteStartObject("card");
                if (m.View.CardLabel is not null) { w.WritePropertyName("label"); AstWriter.WriteExpr(w, m.View.CardLabel.Node); }
                if (m.View.CardColor is not null) { w.WritePropertyName("color"); AstWriter.WriteExpr(w, m.View.CardColor.Node); }
                if (m.View.CardShape is not null) { w.WritePropertyName("shape"); AstWriter.WriteExpr(w, m.View.CardShape.Node); }
                w.WriteEndObject();
            }
            if (m.View.Status is not null) { w.WritePropertyName("status"); AstWriter.WriteExpr(w, m.View.Status.Node); }
            w.WriteEndObject();

            w.WriteEndObject();
        }
        return buffer.WrittenSpan.ToArray();
    }

    public static void WriteValue(Utf8JsonWriter w, object? v)
    {
        switch (v)
        {
            case null: w.WriteNullValue(); break;
            case bool b: w.WriteBooleanValue(b); break;
            case long n: w.WriteNumberValue(n); break;
            case string s: w.WriteStringValue(s); break;
            case List<object?> l:
                w.WriteStartArray();
                foreach (var x in l) WriteValue(w, x);
                w.WriteEndArray();
                break;
            default: throw new InvalidOperationException("Value cannot be written as JSON.");
        }
    }
}
