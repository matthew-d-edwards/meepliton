using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>Loading of prompts: the questions a game can ask a player (format reference, 20.5).</summary>
internal sealed partial class DefinitionLoader
{
    private List<PromptDef> LoadPrompts(JsonElement root)
    {
        var prompts = new List<PromptDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "prompts"))
        {
            WarnUnknown(el, path, "id", "when", "params", "text", "show", "choices", "pick", "order", "number", "entry", "amounts", "do", "blocks", "public",
                "timeLimit", "onTimeout", "onEmpty");
            var id = Id(el, path, seen, forExpressions: false);
            if (id is not null && id.StartsWith('$')) id = null;
            var ps = new List<string>();
            if (el.TryGetProperty("params", out var pa) && pa.ValueKind == JsonValueKind.Array)
                foreach (var x in pa.EnumerateArray())
                {
                    if (x.ValueKind == JsonValueKind.String && IsIdentifier(x.GetString()!)) ps.Add(x.GetString()!);
                    else _bag.Error(Join(path, "params"), "Each parameter must be a valid name.");
                }
            else if (pa.ValueKind != JsonValueKind.Undefined && pa.ValueKind != JsonValueKind.Null)
                _bag.Error(Join(path, "params"), "'params' must be an array of names.");

            var text = LoadExprProp(el, "text", path, required: true);
            var show = LoadExprProp(el, "show", path, required: false);
            var choices = LoadChoices(el, path);
            var input = LoadPromptInput(el, path);
            var doScript = el.TryGetProperty("do", out var d) && d.ValueKind != JsonValueKind.Null ? LoadScript(d, Join(path, "do")) : null;
            if (choices.Count == 0 && input is null) _bag.Error(path, "A prompt needs 'choices' (the buttons to press) or one of 'pick', 'order', 'number', 'entry'' or 'amounts'.");
            if (choices.Count > 0 && input is not null) _bag.Error(path, "A prompt has either 'choices' or an input ('pick', 'order', 'number', 'entry', 'amounts'), not both.");
            if (input is not null && doScript is null) _bag.Error(Join(path, "do"), "A prompt that asks for a value needs a 'do' to use it (the value is called 'picked').");
            if (input is null && doScript is not null) _bag.Warning(Join(path, "do"), "A prompt with 'choices' puts its scripts on the choices; this 'do' is ignored.");

            var timeLimit = LoadExprProp(el, "timeLimit", path, required: false);
            string? timeoutChoice = null;
            CompiledScript? onTimeout = null;
            if (el.TryGetProperty("onTimeout", out var ot) && ot.ValueKind != JsonValueKind.Null)
            {
                if (timeLimit is null) _bag.Error(Join(path, "onTimeout"), "'onTimeout' needs a 'timeLimit'.");
                else if (ot.ValueKind == JsonValueKind.String && choices.Any(c => c.Id == ot.GetString())) timeoutChoice = ot.GetString();
                else onTimeout = LoadScript(ot, Join(path, "onTimeout"));
            }
            else if (timeLimit is not null) _bag.Warning(Join(path, "timeLimit"), "This prompt has a time limit but no 'onTimeout', so it is simply closed when the time runs out.");
            var onEmpty = el.TryGetProperty("onEmpty", out var oe) && oe.ValueKind != JsonValueKind.Null ? LoadScript(oe, Join(path, "onEmpty")) : null;

            if (id is not null && text is not null)
                prompts.Add(new PromptDef(id, ps, text, show, choices, input, doScript, OptBool(el, "blocks", path, true), OptBool(el, "public", path, false),
                    timeLimit, timeoutChoice, onTimeout, onEmpty, path));
        }
        return prompts;
    }

    private List<PromptChoiceDef> LoadChoices(JsonElement prompt, string path)
    {
        var choices = new List<PromptChoiceDef>();
        if (!prompt.TryGetProperty("choices", out var arr) || arr.ValueKind == JsonValueKind.Null) return choices;
        if (arr.ValueKind != JsonValueKind.Array) { _bag.Error(Join(path, "choices"), "'choices' must be an array."); return choices; }
        var seen = new HashSet<string>();
        var i = 0;
        foreach (var c in arr.EnumerateArray())
        {
            var cpath = $"{path}.choices[{i++}]";
            if (c.ValueKind != JsonValueKind.Object) { _bag.Error(cpath, "Each choice must be an object."); continue; }
            WarnUnknown(c, cpath, "id", "label", "image", "do");
            var id = Id(c, cpath, seen, forExpressions: false);
            var script = c.TryGetProperty("do", out var d) && d.ValueKind != JsonValueKind.Null ? LoadScript(d, Join(cpath, "do")) : null;
            var image = c.TryGetProperty("image", out var im) && im.ValueKind == JsonValueKind.String ? im.GetString() : null;
            if (image is not null && !_assetByName.ContainsKey(image.Split('#')[0]))
                _bag.Error(Join(cpath, "image"), $"There is no asset '{image.Split('#')[0]}'.");
            if (id is not null) choices.Add(new PromptChoiceDef(id, OptString(c, "label", cpath, id), image, script));
        }
        return choices;
    }

    /// <summary>The one value a prompt may ask for, written as <c>pick</c>, <c>order</c>, <c>number</c> or <c>entry</c> (free text); it is called <c>picked</c> in the prompt's <c>do</c>.</summary>
    private ActionParamDef? LoadPromptInput(JsonElement prompt, string path)
    {
        var present = new[] { "pick", "order", "number", "amounts" }.Where(k => prompt.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Object).ToList();
        var asksText = prompt.TryGetProperty("entry", out var t) && t.ValueKind == JsonValueKind.Object;
        if (present.Count + (asksText ? 1 : 0) > 1) _bag.Error(path, "A prompt asks for one thing: use only one of 'pick', 'order', 'number', 'entry' or 'amounts'.");
        const string name = PromptDef.InputName;
        if (asksText)
        {
            var tp = Join(path, "entry");
            WarnUnknown(t, tp, "maxLength", "oneOf");
            var maxLength = Int(t, "maxLength", tp, ActionParamDef.DefaultMaxLength) ?? ActionParamDef.DefaultMaxLength;
            if (maxLength is < 1 or > 80) _bag.Error(Join(tp, "maxLength"), "'maxLength' must be from 1 to 80.");
            return new ActionParamDef(name, name, ParamKind.Text, MaxLength: maxLength, OneOf: LoadExprProp(t, "oneOf", tp, required: false));
        }
        if (present.Count == 0) return null;
        var kind = present[0];
        var spec = prompt.GetProperty(kind);
        var spath = Join(path, kind);
        if (kind == "number")
        {
            WarnUnknown(spec, spath, "min", "max");
            var lo = LoadExprProp(spec, "min", spath, required: true);
            var hi = LoadExprProp(spec, "max", spath, required: true);
            CheckNumberSpan(lo, hi, spath);
            return new ActionParamDef(name, name, ParamKind.Number, Min: lo, Max: hi);
        }
        if (kind == "amounts" || spec.TryGetProperty("start", out _))
        {
            // The same slots as the action parameter of that kind (a walked order 29.2, amounts 30.1), read by the same code.
            using var doc = JsonDocument.Parse("{\"name\":\"" + name + "\",\"kind\":\"" + kind + "\"}");
            var merged = new Dictionary<string, JsonElement> { ["name"] = doc.RootElement.GetProperty("name").Clone(), ["kind"] = doc.RootElement.GetProperty("kind").Clone() };
            foreach (var prop in spec.EnumerateObject())
            {
                if (prop.Name is "name" or "kind" or "label") _bag.Warning(Join(spath, prop.Name), $"Unknown property '{prop.Name}' is ignored.");
                else merged[prop.Name] = prop.Value;
            }
            return LoadParam(JsonSerializer.SerializeToElement(merged), spath, []);
        }
        WarnUnknown(spec, spath, "from", "count", "min", "max");
        var from = LoadExprProp(spec, "from", spath, required: true);
        var count = LoadExprProp(spec, "count", spath, required: false);
        var min = LoadExprProp(spec, "min", spath, required: false) ?? count;
        var max = LoadExprProp(spec, "max", spath, required: false) ?? count;
        var single = kind == "pick" && min is null && max is null || kind == "pick" && count?.Node is LiteralExpr { Value: 1L };
        if (single) return new ActionParamDef(name, name, ParamKind.Pick, from);
        return new ActionParamDef(name, name, kind == "order" ? ParamKind.Order : ParamKind.PickMany, from, min, max);
    }
}
