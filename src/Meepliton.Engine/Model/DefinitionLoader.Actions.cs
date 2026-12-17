using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Loading of actions: their parameters (format reference, 15.1), requirements and effect.</summary>
internal sealed partial class DefinitionLoader
{
    private static readonly string[] ParamKinds = ["pick", "pickMany", "order", "number", "text"];

    private List<ActionDef> LoadActions(JsonElement root)
    {
        var actions = new List<ActionDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "actions"))
        {
            WarnUnknown(el, path, "id", "label", "params", "require", "effect", "stale", "confirm", "undo");
            var id = Id(el, path, seen, forExpressions: false);
            var ps = LoadParams(el, path);
            var requires = LoadRequires(el, path);

            CompiledScript? effect = null;
            if (el.TryGetProperty("effect", out var ef) && ef.ValueKind != JsonValueKind.Null) effect = LoadScript(ef, Join(path, "effect"));
            else _bag.Error(Join(path, "effect"), "'effect' is required.");

            var (confirmAlways, confirmText) = LoadConfirm(el, path);
            var noUndo = el.TryGetProperty("undo", out _) && !OptBool(el, "undo", path, true);
            if (id is not null && effect is not null)
                actions.Add(new ActionDef(id, OptString(el, "label", path, id), ps, requires, effect,
                    el.TryGetProperty("stale", out var st) && st.ValueKind == JsonValueKind.String ? st.GetString() : null, confirmAlways, confirmText, noUndo));
        }
        return actions;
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

    private ActionParamDef? LoadParam(JsonElement x, string ppath, HashSet<string> names)
    {
        WarnUnknown(x, ppath, "name", "label", "kind", "from", "min", "max", "maxLength", "oneOf");
        var name = ReqString(x, "name", ppath);
        if (name is not null && !IsIdentifier(name))
        {
            _bag.Error(Join(ppath, "name"), BadName(name, "parameter name"));
            name = null;
        }
        if (name is not null && !names.Add(name))
            _bag.Error(Join(ppath, "name"), $"Two parameters of one action are both called '{name}'.");

        var kindName = Choice(x, "kind", ppath, ParamKinds, "pick");
        var kind = (ParamKind)Array.IndexOf(ParamKinds, kindName);
        var chooses = kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order;
        var from = LoadExprProp(x, "from", ppath, required: chooses);
        var min = LoadExprProp(x, "min", ppath, required: kind == ParamKind.Number);
        var max = LoadExprProp(x, "max", ppath, required: kind == ParamKind.Number);
        var oneOf = LoadExprProp(x, "oneOf", ppath, required: false);
        var maxLength = Int(x, "maxLength", ppath, ActionParamDef.DefaultMaxLength) ?? ActionParamDef.DefaultMaxLength;
        if (kind == ParamKind.Text && maxLength is < 1 or > 80)
            _bag.Error(Join(ppath, "maxLength"), "'maxLength' must be from 1 to 80.");

        if (from is not null && !chooses) _bag.Warning(Join(ppath, "from"), $"'from' does not apply to a '{kindName}' parameter and is ignored.");
        if (min is not null && kind is ParamKind.Pick or ParamKind.Text) _bag.Warning(Join(ppath, "min"), $"'min' does not apply to a '{kindName}' parameter and is ignored.");
        if (max is not null && kind is ParamKind.Pick or ParamKind.Text) _bag.Warning(Join(ppath, "max"), $"'max' does not apply to a '{kindName}' parameter and is ignored.");
        if (oneOf is not null && kind != ParamKind.Text) _bag.Warning(Join(ppath, "oneOf"), $"'oneOf' only applies to a 'text' parameter and is ignored.");
        if (x.TryGetProperty("maxLength", out _) && kind != ParamKind.Text) _bag.Warning(Join(ppath, "maxLength"), "'maxLength' only applies to a 'text' parameter and is ignored.");

        return name is null ? null : new ActionParamDef(name, OptString(x, "label", ppath, name), kind, from, min, max, maxLength, oneOf);
    }
}
