using System.Text.Json;
using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>
/// Reads a definition document into a <see cref="GameModel"/>, reporting structural problems.
/// Name resolution and rule checks are done afterwards by <see cref="Binder"/>.
/// </summary>
internal sealed partial class DefinitionLoader
{
    public const int MaxPlayersCap = 8;

    private static readonly string[] Visibilities = ["public", "owner", "hidden", "top"];
    private static readonly string[] Layouts = ["pile", "row", "fan"];

    private readonly DiagnosticBag _bag;
    private readonly AstReader _ast;
    private readonly EngineLimits _limits;

    private DefinitionLoader(DiagnosticBag bag, EngineLimits limits)
    {
        _bag = bag;
        _ast = new AstReader(bag);
        _limits = limits;
    }

    [GeneratedRegex("^[A-Za-z_][A-Za-z0-9_]*$")]
    private static partial Regex IdentifierPattern();

    private static string BadName(string id, string what) =>
        TextParser.Reserved.Contains(id)
            ? $"'{id}' is a reserved word and cannot be used as a name."
            : $"'{id}' is not a valid {what}: use letters, digits and underscores, starting with a letter.";

    public static bool IsIdentifier(string s) => IdentifierPattern().IsMatch(s) && !TextParser.Reserved.Contains(s);

    /// <summary>Loads a model; returns null when there are errors (see the bag).</summary>
    public static GameModel? Load(JsonElement root, DiagnosticBag bag, EngineLimits limits)
    {
        var loader = new DefinitionLoader(bag, limits);
        var model = loader.LoadRoot(root);
        return bag.HasErrors ? null : model;
    }

    private GameModel? LoadRoot(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("", "A game definition must be a JSON object.");
            return null;
        }
        WarnUnknown(root, "", "schemaVersion", "meta", "assets", "style", "components", "zones", "boards", "vars", "functions", "procedures", "setup", "phases", "rules", "actions", "view", "result");

        if (!root.TryGetProperty("schemaVersion", out var sv) || sv.ValueKind != JsonValueKind.Number || !sv.TryGetInt32(out var version) || version != 1)
            _bag.Error("schemaVersion", "schemaVersion must be 1.");

        var meta = LoadMeta(root);
        var assets = LoadAssets(root);
        var sets = LoadComponentSets(root, meta?.MaxPlayers ?? 1);
        var zones = LoadZones(root);
        var boards = LoadBoards(root);
        var style = LoadStyle(root, assets, boards);
        var vars = LoadVars(root);
        var functions = LoadFunctions(root);
        var procedures = LoadProcedures(root);
        var setup = root.TryGetProperty("setup", out var setupEl) && setupEl.ValueKind != JsonValueKind.Null
            ? LoadScript(setupEl, "setup")
            : null;
        var phases = LoadPhases(root);
        var rules = LoadRules(root);
        var actions = LoadActions(root);
        var view = LoadView(root);
        var score = LoadScore(root);

        if (_bag.HasErrors || meta is null) return null;

        var components = ComponentLayout.Shared(sets);
        return new GameModel
        {
            Meta = meta,
            Assets = assets,
            Style = style,
            ComponentSets = sets,
            Zones = zones,
            Boards = boards,
            BoardById = ToLookup(boards, b => b.Id, "boards"),
            PlaceByKey = BuildPlaces(boards),
            AssetIdByName = ToLookup(assets, a => a.Name, "assets").ToDictionary(kv => kv.Key, kv => kv.Value.Id),
            Vars = vars,
            Functions = functions,
            Procedures = procedures,
            Rules = rules,
            Score = score,
            Setup = setup,
            Phases = phases,
            Actions = actions,
            View = view,
            Components = components,
            ComponentById = components.ToDictionary(c => c.Id),
            ZoneById = ToLookup(zones, z => z.Id, "zones"),
            GlobalVarById = ToLookup(vars.Where(v => !v.PerPlayer), v => v.Id, "vars"),
            PlayerVarById = ToLookup(vars.Where(v => v.PerPlayer), v => v.Id, "vars"),
            FunctionById = ToLookup(functions, f => f.Id, "functions"),
            ProcedureById = ToLookup(procedures, f => f.Id, "procedures"),
            StandingRules = rules.Where(r => r.IsStanding).ToList(),
            TriggeredRules = rules.Where(r => !r.IsStanding).GroupBy(r => r.On).ToDictionary(g => g.Key, g => (IReadOnlyList<RuleDef>)g.ToList()),
            PhaseById = ToLookup(phases, p => p.Id, "phases"),
            ActionById = ToLookup(actions, a => a.Id, "actions"),
        };
    }

    private static Dictionary<string, Place> BuildPlaces(IEnumerable<BoardDef> boards)
    {
        var places = new Dictionary<string, Place>();
        foreach (var b in boards)
        {
            foreach (var sp in b.Spaces) places[b.KeyOf(sp)] = new Place(b, sp, null);
            foreach (var l in b.Links) places[b.KeyOf(l)] = new Place(b, null, l);
        }
        return places;
    }

    private static Dictionary<string, T> ToLookup<T>(IEnumerable<T> items, Func<T, string> key, string _)
    {
        var d = new Dictionary<string, T>();
        foreach (var item in items) d.TryAdd(key(item), item); // duplicates were reported while loading
        return d;
    }

    // ---- helpers ----

    private void WarnUnknown(JsonElement el, string path, params string[] known)
    {
        foreach (var p in el.EnumerateObject())
            if (!known.Contains(p.Name))
                _bag.Warning(Join(path, p.Name), $"Unknown property '{p.Name}' is ignored.");
    }

    private static string Join(string path, string name) => path.Length == 0 ? name : path + "." + name;

    private string? ReqString(JsonElement el, string prop, string path, bool allowEmpty = false)
    {
        if (el.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String)
        {
            var s = v.GetString()!;
            if (s.Length > 0 || allowEmpty) return s;
        }
        _bag.Error(Join(path, prop), $"'{prop}' is required and must be text.");
        return null;
    }

    private string OptString(JsonElement el, string prop, string path, string fallback)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return fallback;
        if (v.ValueKind == JsonValueKind.String) return v.GetString()!;
        _bag.Error(Join(path, prop), $"'{prop}' must be text.");
        return fallback;
    }

    private bool OptBool(JsonElement el, string prop, string path, bool fallback)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null) return fallback;
        if (v.ValueKind is JsonValueKind.True or JsonValueKind.False) return v.GetBoolean();
        _bag.Error(Join(path, prop), $"'{prop}' must be true or false.");
        return fallback;
    }

    private int? Int(JsonElement el, string prop, string path, int? fallback)
    {
        if (!el.TryGetProperty(prop, out var v) || v.ValueKind == JsonValueKind.Null)
        {
            if (fallback is null) _bag.Error(Join(path, prop), $"'{prop}' is required.");
            return fallback;
        }
        if (v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n)) return n;
        _bag.Error(Join(path, prop), $"'{prop}' must be a whole number.");
        return fallback;
    }

    private string Choice(JsonElement el, string prop, string path, string[] allowed, string fallback)
    {
        var s = OptString(el, prop, path, fallback);
        if (allowed.Contains(s)) return s;
        _bag.Error(Join(path, prop), $"'{prop}' must be one of: {string.Join(", ", allowed)}.");
        return fallback;
    }

    private IEnumerable<(JsonElement Item, string Path)> Items(JsonElement root, string prop, bool required = false)
    {
        if (!root.TryGetProperty(prop, out var arr) || arr.ValueKind == JsonValueKind.Null)
        {
            if (required) _bag.Error(prop, $"'{prop}' is required.");
            yield break;
        }
        if (arr.ValueKind != JsonValueKind.Array)
        {
            _bag.Error(prop, $"'{prop}' must be an array.");
            yield break;
        }
        var i = 0;
        foreach (var item in arr.EnumerateArray())
        {
            var path = $"{prop}[{i++}]";
            if (item.ValueKind != JsonValueKind.Object) _bag.Error(path, "Each entry must be an object.");
            else yield return (item, path);
        }
    }

    private string? Id(JsonElement el, string path, HashSet<string> seen, bool forExpressions = true)
    {
        var id = ReqString(el, "id", path);
        if (id is null) return null;
        var ok = forExpressions ? IsIdentifier(id) : IdentifierPattern().IsMatch(id);
        if (!ok)
        {
            _bag.Error(Join(path, "id"), TextParser.Reserved.Contains(id)
                ? $"'{id}' is a reserved word and cannot be used as a name."
                : $"'{id}' is not a valid name: use letters, digits and underscores, starting with a letter.");
            return null;
        }
        if (!seen.Add(id)) _bag.Error(Join(path, "id"), $"Duplicate id '{id}'.");
        return id;
    }

    private CompiledExpr? LoadExpr(JsonElement el, string path, bool allowLambda = false)
    {
        var node = _ast.ReadExprSlot(el, path, out var slot, allowLambda);
        return node is null ? null : new CompiledExpr(node, slot);
    }

    private CompiledExpr? LoadExprProp(JsonElement el, string prop, string path, bool required, bool allowLambda = false)
    {
        if (el.TryGetProperty(prop, out var v) && v.ValueKind != JsonValueKind.Null) return LoadExpr(v, Join(path, prop), allowLambda);
        if (required) _bag.Error(Join(path, prop), $"'{prop}' is required.");
        return null;
    }

    private CompiledScript? LoadScript(JsonElement el, string path)
    {
        var stmts = _ast.ReadScriptSlot(el, path, out var slot);
        return stmts is null ? null : new CompiledScript(stmts, slot);
    }

    // ---- sections ----

    private MetaDef? LoadMeta(JsonElement root)
    {
        if (!root.TryGetProperty("meta", out var m) || m.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("meta", "'meta' is required.");
            return null;
        }
        WarnUnknown(m, "meta", "name", "description", "minPlayers", "maxPlayers", "teams");
        var name = ReqString(m, "name", "meta");
        var min = Int(m, "minPlayers", "meta", null);
        var max = Int(m, "maxPlayers", "meta", null);
        var teams = Choice(m, "teams", "meta", ["none", "seatParity"], "none");
        if (min is not null && max is not null && (min < 1 || max < min || max > MaxPlayersCap))
            _bag.Error("meta", $"Player counts must satisfy 1 <= minPlayers <= maxPlayers <= {MaxPlayersCap}.");
        if (teams == "seatParity" && max is not null && max % 2 != 0 && min is not null && min % 2 != 0 && min == max)
            _bag.Warning("meta.teams", "Seat-parity teams work best with an even number of players.");
        return name is null || min is null || max is null
            ? null
            : new MetaDef(name, OptString(m, "description", "meta", ""), min.Value, max.Value, teams == "seatParity");
    }

    private List<ComponentSetDef> LoadComponentSets(JsonElement root, int maxPlayers)
    {
        var sets = new List<ComponentSetDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "components"))
        {
            WarnUnknown(el, path, "id", "zone", "product", "props", "count", "perPlayer", "state");
            var id = Id(el, path, seen, forExpressions: false);
            var zone = ReqString(el, "zone", path);
            var count = Int(el, "count", path, 1) ?? 1;
            if (count < 0) _bag.Error(Join(path, "count"), "'count' cannot be negative (0 declares a piece type that only create() makes).");

            var product = new List<(string, IReadOnlyList<object?>)>();
            if (el.TryGetProperty("product", out var p) && p.ValueKind != JsonValueKind.Null)
            {
                if (p.ValueKind != JsonValueKind.Object) _bag.Error(Join(path, "product"), "'product' must be an object of lists.");
                else
                    foreach (var prop in p.EnumerateObject())
                    {
                        var values = new List<object?>();
                        if (prop.Value.ValueKind != JsonValueKind.Array || prop.Value.GetArrayLength() == 0)
                            _bag.Error(Join(path, "product." + prop.Name), "Each product entry must be a non-empty list.");
                        else
                            foreach (var v in prop.Value.EnumerateArray())
                                values.Add(Scalar(v, Join(path, "product." + prop.Name), allowBool: false));
                        product.Add((prop.Name, values));
                    }
            }
            var props = new List<(string, object?)>();
            if (el.TryGetProperty("props", out var pr) && pr.ValueKind != JsonValueKind.Null)
            {
                if (pr.ValueKind != JsonValueKind.Object) _bag.Error(Join(path, "props"), "'props' must be an object.");
                else
                    foreach (var prop in pr.EnumerateObject())
                    {
                        if (product.Any(x => x.Item1 == prop.Name))
                            _bag.Error(Join(path, "props." + prop.Name), $"'{prop.Name}' is also a product key.");
                        props.Add((prop.Name, PropValue(prop.Value, Join(path, "props." + prop.Name))));
                    }
            }
            var perPlayer = OptBool(el, "perPlayer", path, false);
            var state = new List<(string, object?)>();
            if (el.TryGetProperty("state", out var st) && st.ValueKind != JsonValueKind.Null)
            {
                if (st.ValueKind != JsonValueKind.Object) _bag.Error(Join(path, "state"), "'state' must be an object of starting values.");
                else
                    foreach (var prop in st.EnumerateObject())
                    {
                        var spath = Join(path, "state." + prop.Name);
                        if (!IsIdentifier(prop.Name)) _bag.Error(spath, BadName(prop.Name, "state name"));
                        if (product.Any(x => x.Item1 == prop.Name) || props.Any(x => x.Item1 == prop.Name))
                            _bag.Error(spath, $"'{prop.Name}' is also a fixed property; a value is either fixed or changeable.");
                        state.Add((prop.Name, prop.Value.ValueKind == JsonValueKind.Null ? null : Scalar(prop.Value, spath, allowBool: true)));
                    }
            }
            if (perPlayer)
                foreach (var key in product.Select(x => x.Item1).Concat(props.Select(x => x.Item1)).Concat(state.Select(x => x.Item1)))
                    if (key == "owner") _bag.Error(path, "Per-player pieces already have a read-only 'owner'; do not define it yourself.");
            if (id is not null && zone is not null) sets.Add(new ComponentSetDef(id, zone, product, props, count, perPlayer, state));
        }

        long total = 0;
        foreach (var s in sets)
        {
            long perCopy = 1;
            foreach (var (_, values) in s.Product) perCopy = Math.Min(perCopy * Math.Max(values.Count, 1), _limits.MaxComponents + 1L);
            total += Math.Min(perCopy * s.Count * (s.PerPlayer ? maxPlayers : 1), _limits.MaxComponents + 1L);
        }
        if (total > _limits.MaxComponents)
            _bag.Error("components", $"The game has more than {_limits.MaxComponents} component instances.");
        return sets;
    }

    /// <summary>A fixed property: a scalar, or a flat list of scalars (such as the symbols on a card).</summary>
    private object? PropValue(JsonElement v, string path)
    {
        if (v.ValueKind != JsonValueKind.Array) return Scalar(v, path, allowBool: true);
        var list = new List<object?>();
        foreach (var item in v.EnumerateArray()) list.Add(Scalar(item, path, allowBool: true));
        return list;
    }

    private object? Scalar(JsonElement v, string path, bool allowBool)
    {
        switch (v.ValueKind)
        {
            case JsonValueKind.String: return v.GetString();
            case JsonValueKind.Number when v.TryGetInt64(out var n): return n;
            case JsonValueKind.True when allowBool: return true;
            case JsonValueKind.False when allowBool: return false;
        }
        _bag.Error(path, allowBool ? "Values must be text, whole numbers or true/false." : "Values must be text or whole numbers.");
        return null;
    }

    private List<ZoneDef> LoadZones(JsonElement root)
    {
        var zones = new List<ZoneDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "zones", required: true))
        {
            WarnUnknown(el, path, "id", "label", "scope", "visibility", "layout");
            var id = Id(el, path, seen);
            var scope = Choice(el, "scope", path, ["shared", "player"], "shared");
            var visibility = Choice(el, "visibility", path, Visibilities, "public");
            var layout = Choice(el, "layout", path, Layouts, "pile");
            if (visibility == "owner" && scope != "player")
                _bag.Error(Join(path, "visibility"), "Only player zones can have 'owner' visibility.");
            if (id is not null) zones.Add(new ZoneDef(id, OptString(el, "label", path, id), scope == "player", visibility, layout));
        }
        return zones;
    }

    private List<VarDef> LoadVars(JsonElement root)
    {
        var vars = new List<VarDef>();
        foreach (var (el, path) in Items(root, "vars"))
        {
            WarnUnknown(el, path, "id", "scope", "initial", "label", "show", "compute", "visibility");
            var id = ReqString(el, "id", path);
            if (id is not null && !IsIdentifier(id))
            {
                _bag.Error(Join(path, "id"), BadName(id, "name"));
                id = null;
            }
            var scope = Choice(el, "scope", path, ["global", "player"], "global");
            object? initial = null;
            if (el.TryGetProperty("initial", out var iv)) initial = Initial(iv, Join(path, "initial"));
            var visibility = Choice(el, "visibility", path, ["public", "owner", "hidden"], "public");
            if (visibility == "owner" && scope != "player")
                _bag.Error(Join(path, "visibility"), "Only player variables can have 'owner' visibility.");
            var compute = LoadExprProp(el, "compute", path, required: false);
            if (compute is not null && el.TryGetProperty("initial", out _))
                _bag.Warning(Join(path, "initial"), "A derived variable (with 'compute') has no starting value; 'initial' is ignored.");
            if (id is not null)
                vars.Add(new VarDef(id, scope == "player", compute is null ? initial : null, OptString(el, "label", path, id),
                    OptBool(el, "show", path, false), compute, visibility));
        }
        return vars;
    }

    private object? Initial(JsonElement v, string path)
    {
        if (v.ValueKind == JsonValueKind.Array)
            return v.EnumerateArray().Select(x => Initial(x, path)).ToList();
        if (v.ValueKind == JsonValueKind.Null) return null;
        return Scalar(v, path, allowBool: true);
    }

    private List<FunctionDef> LoadFunctions(JsonElement root)
    {
        var functions = new List<FunctionDef>();
        foreach (var (el, path) in Items(root, "functions"))
        {
            WarnUnknown(el, path, "id", "params", "body");
            var id = ReqString(el, "id", path);
            if (id is not null && !IsIdentifier(id))
            {
                _bag.Error(Join(path, "id"), BadName(id, "function name"));
                id = null;
            }
            var ps = new List<string>();
            if (el.TryGetProperty("params", out var pa) && pa.ValueKind == JsonValueKind.Array)
                foreach (var x in pa.EnumerateArray())
                {
                    if (x.ValueKind == JsonValueKind.String && IsIdentifier(x.GetString()!)) ps.Add(x.GetString()!);
                    else _bag.Error(Join(path, "params"), "Each parameter must be a valid name.");
                }
            else if (pa.ValueKind != JsonValueKind.Undefined) _bag.Error(Join(path, "params"), "'params' must be an array of names.");
            var body = LoadExprProp(el, "body", path, required: true);
            if (id is not null && body is not null) functions.Add(new FunctionDef(id, ps, body));
        }
        return functions;
    }

    private List<ActionDef> LoadActions(JsonElement root)
    {
        var actions = new List<ActionDef>();
        var seen = new HashSet<string>();
        foreach (var (el, path) in Items(root, "actions"))
        {
            WarnUnknown(el, path, "id", "label", "params", "require", "effect");
            var id = Id(el, path, seen, forExpressions: false);

            var ps = new List<ActionParamDef>();
            if (el.TryGetProperty("params", out var pa) && pa.ValueKind == JsonValueKind.Array)
            {
                if (pa.GetArrayLength() > 2) _bag.Error(Join(path, "params"), "An action can have at most 2 parameters.");
                var i = 0;
                foreach (var x in pa.EnumerateArray())
                {
                    var ppath = $"{path}.params[{i++}]";
                    if (x.ValueKind != JsonValueKind.Object) { _bag.Error(ppath, "Each parameter must be an object."); continue; }
                    WarnUnknown(x, ppath, "name", "label", "from");
                    var name = ReqString(x, "name", ppath);
                    if (name is not null && !IsIdentifier(name))
                    {
                        _bag.Error(Join(ppath, "name"), BadName(name, "parameter name"));
                        name = null;
                    }
                    var from = LoadExprProp(x, "from", ppath, required: true);
                    if (name is not null && from is not null) ps.Add(new ActionParamDef(name, OptString(x, "label", ppath, name), from));
                }
            }
            else if (pa.ValueKind != JsonValueKind.Undefined && pa.ValueKind != JsonValueKind.Null)
                _bag.Error(Join(path, "params"), "'params' must be an array.");

            var requires = new List<RequireDef>();
            if (el.TryGetProperty("require", out var rq) && rq.ValueKind == JsonValueKind.Array)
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

            CompiledScript? effect = null;
            if (el.TryGetProperty("effect", out var ef) && ef.ValueKind != JsonValueKind.Null) effect = LoadScript(ef, Join(path, "effect"));
            else _bag.Error(Join(path, "effect"), "'effect' is required.");

            if (id is not null && effect is not null)
                actions.Add(new ActionDef(id, OptString(el, "label", path, id), ps, requires, effect));
        }
        return actions;
    }

    private ViewDef LoadView(JsonElement root)
    {
        if (!root.TryGetProperty("view", out var v) || v.ValueKind == JsonValueKind.Null) return ViewDef.Empty;
        if (v.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("view", "'view' must be an object.");
            return ViewDef.Empty;
        }
        WarnUnknown(v, "view", "card", "link", "status");
        CompiledExpr? Look(string group, string key, bool lambda = false) =>
            v.TryGetProperty(group, out var g) && g.ValueKind == JsonValueKind.Object
                ? LoadExprProp(g, key, "view." + group, required: false, allowLambda: lambda)
                : null;

        if (v.TryGetProperty("card", out var c) && c.ValueKind == JsonValueKind.Object)
            WarnUnknown(c, "view.card", "label", "color", "image", "outline", "aspect", "rotation", "shape", "parts", "partLabel", "partImage");
        if (v.TryGetProperty("link", out var l) && l.ValueKind == JsonValueKind.Object)
            WarnUnknown(l, "view.link", "color", "label");
        return new ViewDef(
            Look("card", "label"), Look("card", "color"), Look("card", "image"), Look("card", "outline"),
            Look("card", "aspect"), Look("card", "rotation"), Look("card", "shape"),
            Look("card", "parts"), Look("card", "partLabel", lambda: true), Look("card", "partImage", lambda: true),
            Look("link", "color"), Look("link", "label"),
            LoadExprProp(v, "status", "view", required: false));
    }
}
