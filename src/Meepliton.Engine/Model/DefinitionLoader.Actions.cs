using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Loading of actions: their parameters (format reference, 15.1), requirements and effect.</summary>
internal sealed partial class DefinitionLoader
{

    private List<ActionDef> LoadActions(JsonElement root)
    {
        var actions = new List<ActionDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "actions"))
        {
            WarnUnknown(el, path, "id", "label", "params", "require", "effect", "stale", "confirm", "undo", "input");
            var id = Id(el, path, seen, forExpressions: false);
            var ps = LoadParams(el, path);
            var requires = LoadRequires(el, path);

            CompiledScript? effect = null;
            if (el.TryGetProperty("effect", out var ef) && ef.ValueKind != JsonValueKind.Null) effect = LoadScript(ef, Join(path, "effect"));
            else _bag.Error(Join(path, "effect"), "'effect' is required.");

            var (confirmAlways, confirmText) = LoadConfirm(el, path);
            var noUndo = el.TryGetProperty("undo", out _) && !OptBool(el, "undo", path, true);
            var input = LoadInput(el, path, ps);
            if (id is not null && effect is not null)
                actions.Add(new ActionDef(id, OptString(el, "label", path, id), ps, requires, effect,
                    el.TryGetProperty("stale", out var st) && st.ValueKind == JsonValueKind.String ? st.GetString() : null, confirmAlways, confirmText, noUndo, input, NoConfirm: el.TryGetProperty("confirm", out var cf) && cf.ValueKind == JsonValueKind.False));
        }
        return actions;
    }

    /// <summary>
    /// An action's <c>input</c> (format reference, 21.3): a drag, a key and a gesture. Which parameters, places and keys are allowed
    /// is checked by the binder; here only the shape is read. A drag's <c>to</c> is a parameter when it names one, else a place.
    /// </summary>
    private InputDef? LoadInput(JsonElement el, string path, List<ActionParamDef> ps)
    {
        if (!el.TryGetProperty("input", out var inp) || inp.ValueKind == JsonValueKind.Null) return null;
        var ipath = Join(path, "input");
        if (inp.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(ipath, "'input' must be an object like { \"drag\": { \"piece\": \"card\", \"to\": \"discard\" }, \"key\": \"e\" }.");
            return null;
        }
        WarnUnknown(inp, ipath, "drag", "key", "gesture", "button");
        DragDef? drag = null;
        if (inp.TryGetProperty("drag", out var d) && d.ValueKind != JsonValueKind.Null)
        {
            var dpath = Join(ipath, "drag");
            if (d.ValueKind != JsonValueKind.Object) _bag.Error(dpath, "'drag' must be an object like { \"piece\": \"card\", \"to\": \"discard\" }.");
            else
            {
                WarnUnknown(d, dpath, "piece", "to");
                var piece = ReqString(d, "piece", dpath);
                var to = ReqString(d, "to", dpath);
                if (piece is not null && to is not null)
                    drag = ps.Any(p => p.Name == to) ? new DragDef(piece, to, null) : new DragDef(piece, null, to);
            }
        }
        var key = OptionalText(inp, "key", ipath);
        var gesture = OptionalText(inp, "gesture", ipath);
        var button = inp.TryGetProperty("button", out var b) && b.ValueKind == JsonValueKind.True;
        return drag is null && key is null && gesture is null && !button ? null : new InputDef(drag, key, gesture, button);
    }

    private string? OptionalText(JsonElement el, string prop, string path)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return null;
        if (v.ValueKind == JsonValueKind.String) return v.GetString();
        _bag.Error(Join(path, prop), $"'{prop}' must be text.");
        return null;
    }

    /// <summary>An action's <c>confirm</c>: <c>true</c> (a standard question) or a text expression with the parameters bound (format reference, 20.5).</summary>
    private (bool Always, CompiledExpr? Text) LoadConfirm(JsonElement el, string path)
    {
        if (!el.TryGetProperty("confirm", out var c) || c.ValueKind is JsonValueKind.Null or JsonValueKind.False) return (false, null);
        if (c.ValueKind == JsonValueKind.True) return (true, null);
        return (false, LoadExpr(c, Join(path, "confirm")));
    }

    private List<RequireDef> LoadRequires(JsonElement action, string path)
    {
        var requires = new List<RequireDef>();
        if (action.TryGetProperty("require", out var rq) && rq.ValueKind == JsonValueKind.Array)
        {
            var i = 0;
            foreach (var x in rq.EnumerateArray())
            {
                var rpath = $"{path}.require[{i++}]";
                if (x.ValueKind != JsonValueKind.Object) { _bag.Error(rpath, "Each requirement must be an object."); continue; }
                WarnUnknown(x, rpath, "when", "message");
                var when = LoadExprProp(x, "when", rpath, required: true);
                var message = OptString(x, "message", rpath, "That action isn't allowed right now.");
                if (when is not null) requires.Add(new RequireDef(when, message));
            }
        }
        else if (rq.ValueKind != JsonValueKind.Undefined && rq.ValueKind != JsonValueKind.Null)
            _bag.Error(Join(path, "require"), "'require' must be an array.");
        return requires;
    }

    private List<ActionParamDef> LoadParams(JsonElement action, string path)
    {
        var ps = new List<ActionParamDef>();
        if (!action.TryGetProperty("params", out var pa) || pa.ValueKind == JsonValueKind.Null) return ps;
        if (pa.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(Join(path, "params"), "'params' must be an array.");
            return ps;
        }
        if (pa.GetArrayLength() > ActionParamDef.MaxPerAction)
            _bag.Error(Join(path, "params"), $"An action can have at most {ActionParamDef.MaxPerAction} parameters.");
        var i = 0;
        var names = new HashSet<string>();
        foreach (var x in pa.EnumerateArray())
        {
            var ppath = $"{path}.params[{i++}]";
            if (x.ValueKind != JsonValueKind.Object) { _bag.Error(ppath, "Each parameter must be an object."); continue; }
            if (LoadParam(x, ppath, names) is { } param) ps.Add(param);
        }
        return ps;
    }

    /// <param name="asked">For a prompt's input: its kind. It has no name, label or kind of its own; it is called <c>picked</c>.</param>
    private ActionParamDef? LoadParam(JsonElement x, string ppath, HashSet<string> names, string? asked = null)
    {
        WarnUnknown(x, ppath, "name", "label", "kind", "from", "start", "min", "max", "maxLength", "oneOf", "via", "next", "stop", "end", "revisit", "each");
        var name = asked is null ? ReqString(x, "name", ppath) : PromptDef.InputName;
        if (name is not null && !IsIdentifier(name))
        {
            _bag.Error(Join(ppath, "name"), BadName(name, "parameter name"));
            name = null;
        }
        if (name is not null && !names.Add(name))
            _bag.Error(Join(ppath, "name"), $"Two parameters of one action are both called '{name}'.");

        var kindName = asked ?? Choice(x, "kind", ppath, ActionParamDef.Kinds, "pick");
        var kind = (ParamKind)Array.IndexOf(ActionParamDef.Kinds, kindName);
        // An order with a 'start' is walked (a route, 29): each pick follows from the one before, so it has steps and no candidates.
        var walked = kind == ParamKind.Order && x.TryGetProperty("start", out var st) && st.ValueKind != JsonValueKind.Null;
        var start = walked ? LoadExprProp(x, "start", ppath, required: true) : null;
        if (!walked && x.TryGetProperty("start", out _)) _bag.Warning(Join(ppath, "start"), $"'start' only applies to an 'order' parameter and is ignored.");
        var from = LoadExprProp(x, "from", ppath, required: !walked && kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order or ParamKind.Amounts);
        if (walked && from is not null) _bag.Error(Join(ppath, "from"), "An order has either 'from' (the things to put in order) or 'start' (where a route begins), not both.");
        var min = LoadExprProp(x, "min", ppath, required: kind == ParamKind.Number);
        var max = LoadExprProp(x, "max", ppath, required: kind == ParamKind.Number);
        var oneOf = LoadExprProp(x, "oneOf", ppath, required: false);
        if (kind == ParamKind.Number) CheckNumberSpan(min, max, ppath);
        var maxLength = Int(x, "maxLength", ppath, ActionParamDef.DefaultMaxLength) ?? ActionParamDef.DefaultMaxLength;
        if (kind == ParamKind.Text && maxLength is < 1 or > 80)
            _bag.Error(Join(ppath, "maxLength"), "'maxLength' must be from 1 to 80.");

        if (from is not null && kind is ParamKind.Number or ParamKind.Text) _bag.Warning(Join(ppath, "from"), $"'from' does not apply to a '{kindName}' parameter and is ignored.");
        if (min is not null && kind is ParamKind.Pick or ParamKind.Text) _bag.Warning(Join(ppath, "min"), $"'min' does not apply to a '{kindName}' parameter and is ignored.");
        if (max is not null && kind is ParamKind.Pick or ParamKind.Text) _bag.Warning(Join(ppath, "max"), $"'max' does not apply to a '{kindName}' parameter and is ignored.");
        if (oneOf is not null && kind != ParamKind.Text) _bag.Warning(Join(ppath, "oneOf"), $"'oneOf' only applies to a 'text' parameter and is ignored.");
        if (x.TryGetProperty("maxLength", out _) && kind != ParamKind.Text) _bag.Warning(Join(ppath, "maxLength"), "'maxLength' only applies to a 'text' parameter and is ignored.");

        var route = LoadRouteSlots(x, ppath, walked);
        var each = LoadAmountSlots(x, ppath, kind == ParamKind.Amounts, max);
        return name is null ? null : new ActionParamDef(name, asked is null ? OptString(x, "label", ppath, name) : name, kind, from, min, max, maxLength, oneOf,
            route.Via, route.Stop, route.End, route.Revisit, each.Min, each.Max, start, route.Next);
    }

    /// <summary>
    /// The slots only a walked order has (format reference, 29.2): the lambdas <c>via</c> (over a link) or <c>next</c> (what may be
    /// picked from a position), <c>stop</c> and <c>end</c> (over a position), and <c>revisit</c>. Elsewhere they are ignored with a warning.
    /// </summary>
    private (CompiledExpr? Via, CompiledExpr? Next, CompiledExpr? Stop, CompiledExpr? End, bool Revisit) LoadRouteSlots(JsonElement x, string ppath, bool isRoute)
    {
        CompiledExpr? Test(string prop)
        {
            if (!x.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return null;
            if (!isRoute)
            {
                _bag.Warning(Join(ppath, prop), $"'{prop}' only applies to an order with a 'start' and is ignored.");
                return null;
            }
            var loaded = LoadExpr(v, Join(ppath, prop), allowLambda: true);
            if (loaded is null || loaded.Node is LambdaExpr) return loaded;
            _bag.Error(Join(ppath, prop), prop == "next"
                ? "'next' is written as a lambda that gives what may be picked from a position, like s => linked(s)."
                : $"'{prop}' is a test written as a lambda, like {(prop == "via" ? "l => l.built" : "s => count(s) == 0")}.");
            return null;
        }
        var via = Test("via");
        var next = Test("next");
        if (via is not null && next is not null) _bag.Error(Join(ppath, "next"), "A walked order follows the board's links ('via') or the game's own 'next', not both.");
        var stop = Test("stop");
        var end = Test("end");
        var revisit = false;
        if (x.TryGetProperty("revisit", out _))
        {
            if (isRoute) revisit = OptBool(x, "revisit", ppath, false);
            else _bag.Warning(Join(ppath, "revisit"), "'revisit' only applies to an order with a 'start' and is ignored.");
        }
        return (via, next, stop, end, revisit);
    }

    /// <summary>
    /// The slot only an <c>amounts</c> has (format reference, 30.1): <c>each</c>, how many of one kind. It is the most of a kind
    /// (one value for all, or a lambda over the kind), or <c>{ "min": ..., "max": ... }</c> with either written the same way.
    /// An amount needs a ceiling: <c>each</c>, or else <c>max</c>, the most they may add up to.
    /// </summary>
    private (CompiledExpr? Min, CompiledExpr? Max) LoadAmountSlots(JsonElement x, string ppath, bool isAmounts, CompiledExpr? max)
    {
        var has = x.TryGetProperty("each", out var each) && each.ValueKind != JsonValueKind.Null;
        if (!isAmounts)
        {
            if (has) _bag.Warning(Join(ppath, "each"), "'each' only applies to an 'amounts' parameter and is ignored.");
            return (null, null);
        }
        CompiledExpr? eachMin = null, eachMax = null;
        if (has && each.ValueKind == JsonValueKind.Object && !each.TryGetProperty("op", out _))
        {
            var epath = Join(ppath, "each");
            WarnUnknown(each, epath, "min", "max");
            eachMin = LoadExprProp(each, "min", epath, required: false, allowLambda: true);
            eachMax = LoadExprProp(each, "max", epath, required: false, allowLambda: true);
        }
        else if (has) eachMax = LoadExpr(each, Join(ppath, "each"), allowLambda: true);
        if (max is null && eachMax is null)
            _bag.Error(ppath, "An 'amounts' parameter needs an 'each' (the most of one kind) or a 'max' (the most they may add up to).");
        return (eachMin, eachMax);
    }

    /// <summary>A number range written with plain numbers must not span more than a million (format reference, 15.1).</summary>
    private void CheckNumberSpan(CompiledExpr? min, CompiledExpr? max, string path)
    {
        if (Plain(min?.Node) is { } lo && Plain(max?.Node) is { } hi && hi >= lo && (decimal)hi - lo > ActionInputs.MaxNumberSpan)
            _bag.Error(path, $"A number range can be at most {ActionInputs.MaxNumberSpan:N0} wide, but this one runs from {lo:N0} to {hi:N0}.");
    }

    private static long? Plain(Expr? e) => e switch
    {
        LiteralExpr { Value: long n } => n,
        UnaryExpr { Operator: "-", Operand: LiteralExpr { Value: long n } } when n != long.MinValue => -n,
        _ => null,
    };
}
