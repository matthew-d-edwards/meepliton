using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>The component sets of the normalized definition, with the behaviour of their pieces (format reference, 15.2).</summary>
internal static partial class Normalizer
{
    private static void WriteComponents(Utf8JsonWriter w, IReadOnlyList<ComponentSetDef> sets)
    {
        w.WriteStartArray("components");
        foreach (var c in sets)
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
            WriteKeyed(w, "props", c.Props);
            WriteKeyed(w, "state", c.State.Select(s => (s.Key, s.Initial)).ToList());
            WriteCount(w, c.Count, c.CountExpr, always: true);
            if (c.PerPlayer) w.WriteBoolean("perPlayer", true);
            WriteBehaviour(w, c.AbilityList, c.RuleList, c.ModifierList);
            if (c.ItemList.Count > 0)
            {
                w.WriteStartArray("items");
                foreach (var item in c.ItemList)
                {
                    w.WriteStartObject();
                    w.WriteString("id", item.Id);
                    WriteCount(w, item.Count ?? 0, item.CountExpr, always: item.Count is not null);
                    WriteKeyed(w, "props", item.Props);
                    WriteBehaviour(w, item.Abilities, item.Rules, item.Modifiers);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }

    private static void WriteCount(Utf8JsonWriter w, int count, CompiledExpr? expr, bool always)
    {
        if (expr is not null)
        {
            w.WritePropertyName("count");
            AstWriter.WriteExpr(w, expr.Node);
        }
        else if (always) w.WriteNumber("count", count);
    }

    private static void WriteKeyed(Utf8JsonWriter w, string name, IReadOnlyList<(string Key, object? Value)> values)
    {
        if (values.Count == 0) return;
        w.WriteStartObject(name);
        foreach (var (key, value) in values)
        {
            w.WritePropertyName(key);
            WriteValue(w, value);
        }
        w.WriteEndObject();
    }

    /// <summary>Abilities (a script is an array, an expression an object), then rules, then modifiers; each only when there are some.</summary>
    private static void WriteBehaviour(
        Utf8JsonWriter w, IReadOnlyList<AbilityDef> abilities, IReadOnlyList<RuleDef> rules, IReadOnlyList<ModifierDef> modifiers)
    {
        if (abilities.Count > 0)
        {
            w.WriteStartObject("abilities");
            foreach (var a in abilities)
            {
                w.WritePropertyName(a.Name);
                if (a.Script is { } script) AstWriter.WriteScript(w, script.Statements);
                else AstWriter.WriteExpr(w, a.Expr!.Node);
            }
            w.WriteEndObject();
        }
        if (rules.Count > 0)
        {
            w.WriteStartArray("rules");
            foreach (var r in rules) WriteRule(w, r);
            w.WriteEndArray();
        }
        if (modifiers.Count > 0)
        {
            w.WriteStartObject("modifiers");
            foreach (var m in modifiers)
            {
                w.WritePropertyName(m.Name);
                if (!m.OwnerOnly)
                {
                    AstWriter.WriteExpr(w, m.Lambda.Node);
                    continue;
                }
                w.WriteStartObject();
                w.WritePropertyName("apply");
                AstWriter.WriteExpr(w, m.Lambda.Node);
                w.WriteBoolean("owner", true);
                w.WriteEndObject();
            }
            w.WriteEndObject();
        }
    }

    private static void WriteRule(Utf8JsonWriter w, RuleDef r)
    {
        w.WriteStartObject();
        w.WriteString("id", r.Id);
        w.WriteString("on", r.On);
        if (r.Var is not null) w.WriteString("var", r.Var);
        if (r.Action is not null) w.WriteString("action", r.Action);
        if (r.Timer is not null) w.WriteString("timer", r.Timer);
        if (r.If is not null)
        {
            w.WritePropertyName("if");
            AstWriter.WriteExpr(w, r.If.Node);
        }
        if (r.Do is not null) WriteScript(w, "do", r.Do);
        if (r.Deny is not null) w.WriteString("deny", r.Deny);
        if (r.TurnEnd) w.WriteString("settle", "turnEnd");
        w.WriteEndObject();
    }
}
