using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Loading of the flow of play: phases, procedures, rules and the result section.</summary>
internal sealed partial class DefinitionLoader
{
    private static readonly string[] RuleEvents = ["moved", "changed", "acted", "turn", RuleDef.Always];

    private CompiledExpr Shorthand(string path, string name) => new(new RefExpr(name), new Slot(path, null));

    private List<PhaseDef> LoadPhases(JsonElement root)
    {
        var phases = new List<PhaseDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "phases", required: true))
        {
            WarnUnknown(el, path, "id", "label", "active", "mode", "prompt", "onEnter", "onExit", "onResume", "afterAll", "resolveOrder", "actions");
            var id = Id(el, path, seen, forExpressions: false);
            var mode = Choice(el, "mode", path, ["turns", "simultaneous"], "turns");
            var simultaneous = mode == "simultaneous";

            // "all" is shorthand for `players`; "current" (the default) parses as the built-in value.
            var apath = Join(path, "active");
            var active = el.TryGetProperty("active", out var av) && av.ValueKind == JsonValueKind.String && av.GetString() == "all"
                ? Shorthand(apath, "players")
                : LoadExprProp(el, "active", path, required: false) ?? Shorthand(apath, "current");

            var actions = new List<string>();
            if (el.TryGetProperty("actions", out var a) && a.ValueKind == JsonValueKind.Array)
                foreach (var x in a.EnumerateArray())
                {
                    if (x.ValueKind == JsonValueKind.String) actions.Add(x.GetString()!);
                    else _bag.Error(Join(path, "actions"), "Each action must be given by its id.");
                }
            else if (a.ValueKind != JsonValueKind.Undefined) _bag.Error(Join(path, "actions"), "'actions' must be an array of action ids.");

            CompiledScript? Script(string name) =>
                el.TryGetProperty(name, out var sv) && sv.ValueKind != JsonValueKind.Null ? LoadScript(sv, Join(path, name)) : null;

            var afterAll = Script("afterAll");
            var resolveOrder = LoadExprProp(el, "resolveOrder", path, required: false);
            if (!simultaneous && (afterAll is not null || resolveOrder is not null))
                _bag.Error(path, "'afterAll' and 'resolveOrder' belong to simultaneous phases (set \"mode\": \"simultaneous\").");

            var prompt = el.TryGetProperty("prompt", out var pr) && pr.ValueKind == JsonValueKind.String ? pr.GetString() : null;
            if (id is not null)
                phases.Add(new PhaseDef(id, OptString(el, "label", path, id), active, simultaneous, prompt,
                    Script("onEnter"), Script("onExit"), Script("onResume"), afterAll, resolveOrder, actions));
        }
        if (phases.Count == 0 && !_bag.HasErrors) _bag.Error("phases", "A game needs at least one phase.");
        return phases;
    }

    private List<ProcedureDef> LoadProcedures(JsonElement root)
    {
        var procedures = new List<ProcedureDef>();
        foreach (var (el, path) in Items(root, "procedures"))
        {
            WarnUnknown(el, path, "id", "params", "body");
            var id = ReqString(el, "id", path);
            if (id is not null && !IsIdentifier(id))
            {
                _bag.Error(Join(path, "id"), BadName(id, "procedure name"));
                id = null;
            }
            var ps = new List<string>();
            if (el.TryGetProperty("params", out var pa) && pa.ValueKind == JsonValueKind.Array)
                foreach (var x in pa.EnumerateArray())
                {
                    if (x.ValueKind == JsonValueKind.String && IsIdentifier(x.GetString()!)) ps.Add(x.GetString()!);
                    else _bag.Error(Join(path, "params"), "Each parameter must be a valid name.");
                }
            else if (pa.ValueKind != JsonValueKind.Undefined && pa.ValueKind != JsonValueKind.Null)
                _bag.Error(Join(path, "params"), "'params' must be an array of names.");
            CompiledScript? body = null;
            if (el.TryGetProperty("body", out var b) && b.ValueKind != JsonValueKind.Null) body = LoadScript(b, Join(path, "body"));
            else _bag.Error(Join(path, "body"), "'body' is required.");
            if (id is not null && body is not null) procedures.Add(new ProcedureDef(id, ps, body));
        }
        return procedures;
    }

    private List<RuleDef> LoadRules(JsonElement root)
    {
        var rules = new List<RuleDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "rules"))
        {
            WarnUnknown(el, path, "id", "on", "var", "action", "if", "do");
            var id = Id(el, path, seen, forExpressions: false);
            var on = Choice(el, "on", path, RuleEvents, "moved");
            if (!el.TryGetProperty("on", out _)) _bag.Error(Join(path, "on"), $"'on' is required: one of {string.Join(", ", RuleEvents)}.");
            var variable = el.TryGetProperty("var", out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            var action = el.TryGetProperty("action", out var ac) && ac.ValueKind == JsonValueKind.String ? ac.GetString() : null;
            if (on == "changed" && variable is null) _bag.Error(Join(path, "var"), "A 'changed' rule names the variable it watches in 'var'.");
            if (on != "changed" && variable is not null) _bag.Error(Join(path, "var"), "'var' belongs to 'changed' rules.");
            if (on != "acted" && action is not null) _bag.Error(Join(path, "action"), "'action' belongs to 'acted' rules.");
            var cond = LoadExprProp(el, "if", path, required: false);
            CompiledScript? doScript = null;
            if (el.TryGetProperty("do", out var d) && d.ValueKind != JsonValueKind.Null) doScript = LoadScript(d, Join(path, "do"));
            else _bag.Error(Join(path, "do"), "'do' is required.");
            if (on == RuleDef.Always && cond is null) _bag.Error(Join(path, "if"), "A standing rule needs an 'if'; without one it would fire forever.");
            if (id is not null && doScript is not null) rules.Add(new RuleDef(id, on, variable, action, cond, doScript));
        }
        return rules;
    }

    private CompiledExpr? LoadScore(JsonElement root)
    {
        if (!root.TryGetProperty("result", out var r) || r.ValueKind == JsonValueKind.Null) return null;
        if (r.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("result", "'result' must be an object like { \"score\": \"player.score\" }.");
            return null;
        }
        WarnUnknown(r, "result", "score");
        return LoadExprProp(r, "score", "result", required: false);
    }
}
