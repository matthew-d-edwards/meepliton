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
            WriteVars(w, c.Vars);
            WriteCount(w, c.Count, c.CountExpr, always: true);
            if (c.PerPlayer) w.WriteString("scope", "player");
            if (c.FaceDown) w.WriteBoolean("faceDown", true);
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
                    if (item.At is { } at)
                    {
                        w.WriteStartArray("at");
                        foreach (var key in at) w.WriteStringValue(key);
                        w.WriteEndArray();
                    }
                    WriteBehaviour(w, item.Abilities, item.Rules, item.Modifiers);
                    w.WriteEndObject();
                }
                w.WriteEndArray();
            }
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }

    /// <summary>
    /// The one writer of value declarations (format reference, 33.1). The definition's own list is always written, with every
    /// setting; a list on a piece type, a zone or a board is written only when it has something, and says only what is not the default.
    /// </summary>
    private static void WriteVars(Utf8JsonWriter w, IReadOnlyList<VarDef> vars, bool top = false)
    {
        if (!top && vars.Count == 0) return;
        w.WriteStartArray("vars");
        foreach (var v in vars)
        {
            w.WriteStartObject();
            w.WriteString("id", v.Id);
            if (top) w.WriteString("scope", v.PerPlayer ? "player" : "shared");
            else if (v.On == VarDef.Link) w.WriteString("on", v.On);
            if (v.Compute is null)
            {
                w.WritePropertyName("initial");
                WriteValue(w, v.Initial);
                if (v.Decl is { Declared: true } decl) WriteDeclKeys(w, decl);
            }
            else
            {
                w.WritePropertyName("compute");
                AstWriter.WriteExpr(w, v.Compute.Node);
            }
            if (top || v.Label != v.Id) w.WriteString("label", v.Label);
            if (top || v.Show) w.WriteBoolean("show", v.Show);
            if (top || v.Visibility != "public") w.WriteString("visibility", v.Visibility);
            if (v.Display != "value") w.WriteString("display", v.Display);
            if (v.Icon is not null) w.WriteString("icon", v.Icon);
            w.WriteEndObject();
        }
        w.WriteEndArray();
    }

    /// <summary>The keys of a declaration, in a fixed order: type, values, labels, min, max, step, clamp, maxLength, kind, of, then a list's max.</summary>
    internal static void WriteDeclKeys(Utf8JsonWriter w, PropertyDecl d, bool nested = false)
    {
        w.WriteString("type", d.Type);
        if (d.Values is not null)
        {
            w.WriteStartArray("values");
            foreach (var v in d.Values) WriteValue(w, v);
            w.WriteEndArray();
        }
        if (d.Labels is { Count: > 0 })
        {
            w.WriteStartObject("labels");
            foreach (var (value, label) in d.Labels) w.WriteString(DefinitionLoader.ValueKey(value), label);
            w.WriteEndObject();
        }
        if (d.Min is { } min) w.WriteNumber("min", min);
        if (d.Max is { } max) w.WriteNumber("max", max);
        if (d.Step is { } step) w.WriteNumber("step", step);
        if (d.Clamp) w.WriteBoolean("clamp", true);
        if (d.MaxLength is { } len) w.WriteNumber("maxLength", len);
        if (d.Kind is not null) w.WriteString("kind", d.Kind);
        if (d.Of is { } of)
        {
            w.WriteStartObject("of");
            WriteDeclKeys(w, of, nested: true);
            w.WriteEndObject();
        }
        if (d.MaxItems is { } items) w.WriteNumber("max", items);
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

    private static void WriteRule(Utf8JsonWriter w, RuleDef r, bool onPhase = false)
    {
        w.WriteStartObject();
        w.WriteString("id", r.Id);
        w.WriteString("on", r.On);
        if (r.Of is not null)
        {
            w.WritePropertyName("of");
            AstWriter.WriteExpr(w, r.Of.Node);
        }
        if (r.Action is not null) w.WriteString("action", r.Action);
        if (r.Phase is not null && !onPhase) w.WriteString("phase", r.Phase);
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
