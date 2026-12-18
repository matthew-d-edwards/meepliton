using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Loading of the flow of play: phases, procedures, rules and the result section.</summary>
internal sealed partial class DefinitionLoader
{
    private static readonly string[] RuleEvents = ["moved", "changed", "acted", "turn", "timer", .. RuleDef.PhaseEvents, RuleDef.Always, RuleDef.Check];

    private CompiledExpr Shorthand(string path, string name) => new(new RefExpr(name), new Slot(path, null));

    private List<PhaseDef> LoadPhases(JsonElement root)
    {
        var phases = new List<PhaseDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "phases", required: true))
        {
            WarnUnknown(el, path, "id", "label", "active", "mode", "prompt", "rules", "resolveOrder", "actions", "timeLimit", "confirm", "endTurn", "also");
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

            var rules = id is null ? [] : LoadPhaseRules(el, path, id);
            var resolveOrder = LoadExprProp(el, "resolveOrder", path, required: false);
            if (!simultaneous && (rules.Any(r => r.On == RuleDef.Resolved) || resolveOrder is not null))
                _bag.Error(path, "A 'resolved' rule and 'resolveOrder' belong to simultaneous phases (set \"mode\": \"simultaneous\").");

            var timeLimit = LoadExprProp(el, "timeLimit", path, required: false);
            if (timeLimit is null && rules.FirstOrDefault(r => r.On == RuleDef.Timeout) is { } late)
                _bag.Error(late.Path, "A 'timeout' rule needs the phase to have a 'timeLimit': the number of seconds before it runs.");
            if (timeLimit is not null && !rules.Any(r => r.On is RuleDef.Timeout or RuleDef.Resolved))
                _bag.Warning(Join(path, "timeLimit"), "This time limit has no 'timeout' rule, so nothing happens when it runs out except that the clock starts again.");

            var confirmMode = el.TryGetProperty("confirm", out _) ? Choice(el, "confirm", path, ["none", "last"], "none") : null;
            var endTurn = LoadEndTurn(el, path, simultaneous);
            var prompt = el.TryGetProperty("prompt", out var pr) && pr.ValueKind == JsonValueKind.String ? pr.GetString() : null;
            var side = LoadSide(el, path, simultaneous);
            if (id is not null)
                phases.Add(new PhaseDef(id, OptString(el, "label", path, id), active, simultaneous, prompt, rules, resolveOrder, actions, timeLimit, confirmMode, endTurn, side));
        }
        if (phases.Count == 0 && !_bag.HasErrors) _bag.Error("phases", "A game needs at least one phase.");
        return phases;
    }

    /// <summary>The rules written on a phase (35.3): the same rule as anywhere, hearing this phase's own events. An id is its event unless it gives one.</summary>
    private List<RuleDef> LoadPhaseRules(JsonElement phase, string path, string phaseId)
    {
        var rules = new List<RuleDef>();
        if (!phase.TryGetProperty("rules", out var list) || list.ValueKind == JsonValueKind.Null) return rules;
        if (list.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(Join(path, "rules"), "'rules' must be an array.");
            return rules;
        }
        var i = 0;
        foreach (var el in list.EnumerateArray())
        {
            var rpath = $"{path}.rules[{i++}]";
            if (el.ValueKind != JsonValueKind.Object) { _bag.Error(rpath, "Each rule must be an object."); continue; }
            var on = el.TryGetProperty("on", out var o) && o.ValueKind == JsonValueKind.String ? o.GetString()! : "";
            if (LoadRule(el, rpath, OptString(el, "id", rpath, $"{phaseId}.{on}"), phaseId) is not { } rule) continue;
            if (RuleDef.PhaseEvents.Contains(rule.On)) rules.Add(rule);
            else _bag.Error(Join(rpath, "on"), $"A rule written on a phase hears that phase's own events: {string.Join(", ", RuleDef.PhaseEvents)}. Put other rules in the game's 'rules'.");
        }
        return rules;
    }

    /// <summary>
    /// A phase's <c>also</c> (format reference, 31): a list of <c>{ who, actions }</c>. Null when the phase has none.
    /// </summary>
    private List<SideDef>? LoadSide(JsonElement phase, string path, bool simultaneous)
    {
        if (!phase.TryGetProperty("also", out var s) || s.ValueKind == JsonValueKind.Null) return null;
        var spath = Join(path, "also");
        if (s.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(spath, "'also' must be a list of entries like { \"who\": \"opponents(current)\", \"actions\": [\"offer\"] }.");
            return null;
        }
        if (simultaneous) _bag.Error(spath, "A simultaneous phase has no side moves: everybody who may choose is already active.");
        var entries = new List<SideDef>();
        var i = 0;
        foreach (var e in s.EnumerateArray())
        {
            var epath = $"{spath}[{i++}]";
            if (e.ValueKind != JsonValueKind.Object) { _bag.Error(epath, "Each entry of 'also' must be an object with 'actions'."); continue; }
            WarnUnknown(e, epath, "who", "actions");
            var who = LoadExprProp(e, "who", epath, required: false);
            var actions = new List<string>();
            if (e.TryGetProperty("actions", out var a) && a.ValueKind == JsonValueKind.Array)
                foreach (var x in a.EnumerateArray())
                {
                    if (x.ValueKind == JsonValueKind.String) actions.Add(x.GetString()!);
                    else _bag.Error(Join(epath, "actions"), "Each action must be given by its id.");
                }
            else _bag.Error(Join(epath, "actions"), "'actions' must be an array of action ids.");
            if (actions.Count == 0 && a.ValueKind == JsonValueKind.Array) _bag.Error(Join(epath, "actions"), "An entry of 'also' needs at least one action.");
            entries.Add(new SideDef(who, actions));
        }
        return entries.Count == 0 ? null : entries;
    }

    /// <summary>A phase's <c>endTurn</c>: <c>"auto"</c>, <c>"manual"</c> or <c>{ mode, anytime, do, prompt }</c> (format reference, 20.3).</summary>
    private EndTurnDef? LoadEndTurn(JsonElement phase, string path, bool simultaneous)
    {
        if (!phase.TryGetProperty("endTurn", out var e) || e.ValueKind == JsonValueKind.Null) return null;
        var epath = Join(path, "endTurn");
        bool manual, anytime = false;
        CompiledScript? doScript = null;
        string? prompt = null;
        if (e.ValueKind == JsonValueKind.String)
        {
            manual = Choice(phase, "endTurn", path, ["auto", "manual"], "auto") == "manual";
        }
        else if (e.ValueKind == JsonValueKind.Object)
        {
            WarnUnknown(e, epath, "mode", "anytime", "do", "prompt");
            manual = Choice(e, "mode", epath, ["auto", "manual"], "manual") == "manual";
            anytime = OptBool(e, "anytime", epath, false);
            if (e.TryGetProperty("do", out var d) && d.ValueKind != JsonValueKind.Null) doScript = LoadScript(d, Join(epath, "do"));
            prompt = e.TryGetProperty("prompt", out var pr) && pr.ValueKind == JsonValueKind.String ? pr.GetString() : null;
            if (anytime && doScript is null) _bag.Error(epath, "'anytime' needs a 'do': what ending the turn early does.");
            if (!anytime && doScript is not null) _bag.Warning(Join(epath, "do"), "'do' only runs when 'anytime' is true, and is ignored.");
            if (prompt is not null && !manual) _bag.Warning(Join(epath, "prompt"), "'prompt' only applies to a manual end of turn and is ignored.");
        }
        else
        {
            _bag.Error(epath, "'endTurn' must be \"auto\", \"manual\" or an object like { \"mode\": \"manual\", \"anytime\": true, \"do\": \"...\" }.");
            return null;
        }
        if (simultaneous && (manual || anytime))
            _bag.Error(epath, "A simultaneous phase has no turn to end; use undo to let players withdraw a locked-in choice.");
        return manual || anytime ? new EndTurnDef(manual, anytime, doScript, prompt) : null;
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
            var id = Id(el, path, seen, forExpressions: false);
            if (LoadRule(el, path, id) is { } rule) rules.Add(rule);
        }
        return rules;
    }

    /// <summary>One rule, wherever it is written: the definition's own <c>rules</c>, the rules of a piece or (<paramref name="phase"/>) of a phase.</summary>
    private RuleDef? LoadRule(JsonElement el, string path, string? id, string? phase = null)
    {
        WarnUnknown(el, path, "id", "when", "on", "of", "thing", "action", "timer", "phase", "if", "do", "deny", "settle");
        var on = Choice(el, "on", path, RuleEvents, "moved");
        if (!el.TryGetProperty("on", out _)) _bag.Error(Join(path, "on"), $"'on' is required: one of {string.Join(", ", RuleEvents)}.");
        if (el.TryGetProperty("phase", out var ph) && ph.ValueKind == JsonValueKind.String)
        {
            if (phase is not null) _bag.Error(Join(path, "phase"), "A rule written on a phase is about that phase; leave 'phase' out.");
            else if (!RuleDef.PhaseEvents.Contains(on)) _bag.Error(Join(path, "phase"), $"'phase' belongs to rules on a phase's events: {string.Join(", ", RuleDef.PhaseEvents)}.");
            else phase = ph.GetString();
        }
        var action = el.TryGetProperty("action", out var ac) && ac.ValueKind == JsonValueKind.String ? ac.GetString() : null;
        var timer = el.TryGetProperty("timer", out var tm) && tm.ValueKind == JsonValueKind.String ? tm.GetString() : null;
        var hasOf = el.TryGetProperty("of", out var ofEl) && ofEl.ValueKind != JsonValueKind.Null;
        var of = hasOf && on == "changed" ? LoadExprProp(el, "of", path, required: false) : null;
        if (on == "changed" && !hasOf) _bag.Error(Join(path, "of"), "A 'changed' rule names the variable or property it watches in 'of'.");
        if (on != "changed" && hasOf) _bag.Error(Join(path, "of"), "'of' belongs to 'changed' rules.");
        if (on is not ("acted" or RuleDef.Check) && action is not null) _bag.Error(Join(path, "action"), "'action' belongs to 'acted' and 'check' rules.");
        if (on == "timer" && timer is null) _bag.Error(Join(path, "timer"), "A 'timer' rule names the timer it watches in 'timer'.");
        if (on != "timer" && timer is not null) _bag.Error(Join(path, "timer"), "'timer' belongs to 'timer' rules.");
        var cond = LoadExprProp(el, "if", path, required: false);
        CompiledScript? doScript = null;
        var hasDo = el.TryGetProperty("do", out var d) && d.ValueKind != JsonValueKind.Null;
        string? deny = null;
        if (on == RuleDef.Check)
        {
            if (hasDo) _bag.Error(Join(path, "do"), "A 'check' rule denies an action and does nothing itself; use 'deny' for the message.");
            if (cond is null) _bag.Error(Join(path, "if"), "A 'check' rule needs an 'if': the action is denied when it is true.");
            deny = OptString(el, "deny", path, "That action isn't allowed right now.");
        }
        else
        {
            if (hasDo) doScript = LoadScript(d, Join(path, "do"));
            else _bag.Error(Join(path, "do"), "'do' is required.");
            if (el.TryGetProperty("deny", out _)) _bag.Error(Join(path, "deny"), "'deny' belongs to 'check' rules.");
            if (on == RuleDef.Always && cond is null) _bag.Error(Join(path, "if"), "A standing rule needs an 'if'; without one it would fire forever.");
        }
        var turnEnd = false;
        if (el.TryGetProperty("settle", out _))
        {
            turnEnd = Choice(el, "settle", path, ["always", "turnEnd"], "always") == "turnEnd";
            if (turnEnd && on != RuleDef.Always) _bag.Error(Join(path, "settle"), "'settle' belongs to standing rules (on: \"always\").");
        }
        return id is not null && (doScript is not null || on == RuleDef.Check) ? new RuleDef(id, on, action, cond, doScript, deny, timer, path, turnEnd, of, phase, OptBool(el, "thing", path, true)) : null;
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
