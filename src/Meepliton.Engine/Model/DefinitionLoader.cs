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

    /// <summary>Whose a thing is: one for everybody, or one for each player. The same two words on zones, boards, values and pieces.</summary>
    private static readonly string[] Scopes = ["shared", "player"];
    private static readonly string[] Visibilities = ["public", "owner", "hidden", "top"];
    private static readonly string[] Layouts = ["pile", "row", "fan"];
    private static readonly string[] Displays = ["pieces", "count", "none"];

    private readonly DiagnosticBag _bag;
    private readonly AstReader _ast;
    private readonly EngineLimits _limits;
    private Dictionary<string, AssetDef> _assetByName = [];

    private DefinitionLoader(DiagnosticBag bag, EngineLimits limits)
    {
        _bag = bag;
        _ast = new AstReader(bag);
        _limits = limits;
    }

    [GeneratedRegex("^[A-Za-z_][A-Za-z0-9_]*\\z")]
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
        var found = 0;
        if (root.TryGetProperty("schemaVersion", out var sv) && sv.ValueKind == JsonValueKind.Number && sv.TryGetInt32(out found) && FormatVersion.Older(found) is { } older)
        {
            _bag.Error("schemaVersion", older);
            return null;
        }
        WarnUnknown(root, "", "schemaVersion", "meta", "options", "assets", "style", "components", "zones", "boards", "vars", "functions", "procedures", "setup", "phases", "rules", "actions", "view", "result", "table", "prompts", "builder");
        CheckBuilder(root);

        if (found != FormatVersion.Current)
            _bag.Error("schemaVersion", $"schemaVersion must be {FormatVersion.Current}.");

        var meta = LoadMeta(root);
        var options = OptionReader.Read(root, _bag);
        var assets = LoadAssets(root);
        _assetByName = ToLookup(assets, a => a.Name, "assets");
        var sets = LoadComponentSets(root, meta?.MaxPlayers ?? 1);
        CheckDeclKinds(sets);
        var zones = LoadZones(root);
        var boards = LoadBoards(root);
        var style = LoadStyle(root, boards, zones);
        var vars = LoadVars(root, "", VarDef.Game);
        var functions = LoadFunctions(root);
        var procedures = LoadProcedures(root);
        var setup = root.TryGetProperty("setup", out var setupEl) && setupEl.ValueKind != JsonValueKind.Null
            ? LoadScript(setupEl, "setup")
            : null;
        var phases = LoadPhases(root);
        var rules = LoadRules(root);
        var actions = LoadActions(root);
        var prompts = LoadPrompts(root);
        var view = LoadView(root);
        var score = LoadScore(root);
        var table = LoadTable(root, zones, boards, vars, actions);
        var changes = ResolveChangeTargets(sets, zones, boards, vars, rules); // last: piece rules are read before zones and variables

        if (_bag.HasErrors || meta is null) return null;

        var components = ComponentLayout.Shared(sets);
        var containers = zones.Cast<PlaceContainer>().Concat(boards).ToList();
        var allVars = vars.Concat(sets.SelectMany(s => s.Vars)).Concat(containers.SelectMany(c => c.Vars)).ToList();
        var stored = allVars.Where(v => v.Compute is null).ToList();
        return new GameModel
        {
            Meta = meta,
            Assets = assets,
            Options = options,
            OptionValues = new OptionBag(options.ToDictionary(o => o.Id, o => o.Default)),
            Style = style,
            ComponentSets = sets,
            Zones = zones,
            Boards = boards,
            BoardById = ToLookup(boards, b => b.Id, "boards"),
            ContainerById = ToLookup(zones.Cast<PlaceContainer>().Concat(boards), c => c.Id, "zones"),
            HasPlayerBoards = boards.Any(b => b.PerPlayer),
            PlaceByKey = BuildPlaces(boards.Where(b => !b.PerPlayer)),
            AssetByName = _assetByName,
            Vars = vars,
            DeclsByName = stored.Select(v => v.Declaration).GroupBy(d => d.Name).ToDictionary(g => g.Key, g => (IReadOnlyList<PropertyDecl>)g.ToList()),
            HasPlaceDecls = stored.Any(v => v.Declaration.HoldsPlaces),
            HasPlaceState = containers.Any(c => c.Vars.Count > 0),
            HasHidden = allVars.Any(v => v.Visibility != "public") || containers.Any(c => c.CountVisibility != "public"),
            SetById = ToLookup(sets, s => s.Id, "components"),
            Functions = functions,
            Procedures = procedures,
            Rules = rules,
            Changes = changes,
            Score = score,
            Setup = setup,
            Phases = phases,
            Actions = actions,
            View = view,
            Table = table,
            Components = components,
            ComponentById = components.ToDictionary(c => c.Id),
            ZoneById = ToLookup(zones, z => z.Id, "zones"),
            GlobalVarById = ToLookup(vars.Where(v => !v.PerPlayer), v => v.Id, "vars"),
            PlayerVarById = ToLookup(vars.Where(v => v.PerPlayer), v => v.Id, "vars"),
            FunctionById = ToLookup(functions, f => f.Id, "functions"),
            ProcedureById = ToLookup(procedures, f => f.Id, "procedures"),
            PieceRules = sets.SelectMany(s => s.RuleList.Concat(s.ItemList.SelectMany(i => i.Rules))).ToList(),
            HasCountExpressions = sets.Any(s => s.CountExpr is not null || s.ItemList.Any(i => i.CountExpr is not null)),
            HasLivePieces = sets.Any(s => s.Kind is { } k && (k.Rules.Count > 0 || k.Modifiers.Count > 0)
                                          || s.ItemList.Any(i => i.Kind is { } ik && (ik.Rules.Count > 0 || ik.Modifiers.Count > 0))),
            StandingRules = rules.Where(r => r.IsStanding).ToList(),
            CheckRules = rules.Where(r => r.IsCheck).ToList(),
            TriggeredRules = phases.SelectMany(p => p.Rules).Concat(rules.Where(r => !r.IsStanding && !r.IsCheck)).GroupBy(r => r.On).ToDictionary(g => g.Key, g => (IReadOnlyList<RuleDef>)g.ToList()),
            PhaseById = ToLookup(phases, p => p.Id, "phases"),
            ActionById = ToLookup(actions, a => a.Id, "actions"),
            Prompts = prompts,
            PromptById = ToLookup(prompts, p => p.Id, "prompts"),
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

    /// <summary>
    /// <c>builder</c> is free-form data for the no-code builder (format reference, 22). The engine never reads inside it; it only
    /// checks that it is an object and not too big or too deeply nested.
    /// </summary>
    private void CheckBuilder(JsonElement root)
    {
        if (!root.TryGetProperty("builder", out var b)) return;
        if (b.ValueKind != JsonValueKind.Object)
        {
            _bag.Error("builder", "builder must be an object (it holds what the block builder remembers about this game).");
            return;
        }
        if (System.Text.Encoding.UTF8.GetByteCount(b.GetRawText()) > _limits.MaxBuilderBytes)
            _bag.Error("builder", $"The builder notes are larger than {_limits.MaxBuilderBytes / 1024} KB. Remove some blocks.");
        else if (JsonDepth(b, 1) > AstReader.MaxDepth)
            _bag.Error("builder", $"The builder notes are nested too deeply (limit {AstReader.MaxDepth} levels).");
    }

    private static int JsonDepth(JsonElement el, int depth)
    {
        if (depth > AstReader.MaxDepth) return depth;
        var deepest = depth;
        if (el.ValueKind == JsonValueKind.Object)
            foreach (var p in el.EnumerateObject()) deepest = Math.Max(deepest, JsonDepth(p.Value, depth + 1));
        else if (el.ValueKind == JsonValueKind.Array)
            foreach (var i in el.EnumerateArray()) deepest = Math.Max(deepest, JsonDepth(i, depth + 1));
        return deepest;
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
        if (arr.GetArrayLength() > _limits.MaxItemsPerSection)
        {
            _bag.Error(prop, $"'{prop}' can have at most {_limits.MaxItemsPerSection} entries.");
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
        WarnUnknown(m, "meta", "name", "description", "minPlayers", "maxPlayers", "teams", "undo", "confirm");
        var name = ReqString(m, "name", "meta");
        var min = Int(m, "minPlayers", "meta", null);
        var max = Int(m, "maxPlayers", "meta", null);
        var teams = Choice(m, "teams", "meta", ["none", "seatParity"], "none");
        var undo = Choice(m, "undo", "meta", ["none", "step", "turn"], "none");
        var confirm = Choice(m, "confirm", "meta", ["none", "last"], "none");
        if (min is not null && max is not null && (min < 1 || max < min || max > MaxPlayersCap))
            _bag.Error("meta", $"Player counts must satisfy 1 <= minPlayers <= maxPlayers <= {MaxPlayersCap}.");
        if (teams == "seatParity" && max is not null && max % 2 != 0 && min is not null && min % 2 != 0 && min == max)
            _bag.Warning("meta.teams", "Seat-parity teams work best with an even number of players.");
        return name is null || min is null || max is null
            ? null
            : new MetaDef(name, OptString(m, "description", "meta", ""), min.Value, max.Value, teams == "seatParity", undo, confirm);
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
            WarnUnknown(el, path, [.. ContainerKeys, "layout"]);
            var id = Id(el, path, seen);
            var (perPlayer, visibility, live, display, state, count) = LoadContainer(el, path, "zones");
            var layout = Choice(el, "layout", path, Layouts, "pile");
            if (id is not null) zones.Add(new ZoneDef(id, OptString(el, "label", path, id), perPlayer, visibility, layout, live, display, state, count));
        }
        return zones;
    }

    /// <summary>The keys every container takes, a zone and a board alike (format reference, 32.2).</summary>
    private static readonly string[] ContainerKeys = ["id", "label", "scope", "visibility", "counts", "live", "display", "vars"];

    /// <summary>
    /// What every container says about itself: whose it is (<c>scope</c>), who sees into it (<c>visibility</c>), whether pieces in
    /// who is told how many pieces its places hold (<c>counts</c>), whether pieces in it are in play (<c>live</c>), how it is
    /// drawn (<c>display</c>) and the values of its places (<c>vars</c>).
    /// </summary>
    /// <param name="noun">"zones" or "boards", for the one message that names the kind.</param>
    private (bool PerPlayer, string Visibility, bool Live, string Display, List<VarDef> Vars, string Count) LoadContainer(JsonElement el, string path, string noun)
    {
        var perPlayer = Choice(el, "scope", path, Scopes, PlaceContainer.Shared) == PlaceContainer.Player;
        var visibility = Choice(el, "visibility", path, Visibilities, "public");
        if (visibility == "owner" && !perPlayer)
            _bag.Error(Join(path, "visibility"), $"Only player {noun} can have 'owner' visibility.");
        var counts = Choice(el, "counts", path, ["public", "owner", "hidden"], "public");
        if (counts == "owner" && !perPlayer)
            _bag.Error(Join(path, "counts"), $"Only player {noun} can show their counts to the 'owner' only.");
        return (perPlayer, visibility, OptBool(el, "live", path, false), Choice(el, "display", path, Displays, "pieces"),
            LoadVars(el, path, noun == "zones" ? VarDef.Zone : VarDef.Space, perPlayer), counts);
    }

    /// <summary>
    /// The one reader of value declarations (format reference, 33.1): the <c>vars</c> of the definition (the game's and each
    /// player's), of a piece type, of a zone and of a board (its spaces' and its links'). An entry is its <c>id</c> with a bare
    /// <c>initial</c> (any value) or a declaration holding <c>type</c>, and who sees it.
    /// </summary>
    /// <param name="on">Whose the values are when an entry does not say: the definition's say with <c>scope</c>, a board's with <c>on</c>.</param>
    /// <param name="owned">True when each thing that has the value belongs to a player, so "owner" visibility means something.</param>
    /// <param name="clash">Gives the error for a name that is taken by something else on the same thing.</param>
    private List<VarDef> LoadVars(JsonElement owner, string ownerPath, string on, bool owned = false, Func<string, string?>? clash = null)
    {
        var vars = new List<VarDef>();
        var top = on == VarDef.Game;
        var onBoard = on == VarDef.Space;
        foreach (var (el, path) in top ? Items(owner, "vars") : Items(owner, ownerPath, "vars"))
        {
            WarnUnknown(el, path, ["id", top ? "scope" : onBoard ? "on" : "id", "initial", "label", "show", "compute", "visibility", "display", "icon", .. DeclKeys]);
            var id = ReqString(el, "id", path);
            if (id is not null && !IsIdentifier(id))
            {
                _bag.Error(Join(path, "id"), BadName(id, "name"));
                id = null;
            }
            var whose = top ? (Choice(el, "scope", path, Scopes, "shared") == "player" ? VarDef.Player : VarDef.Game)
                : onBoard ? Choice(el, "on", path, [VarDef.Space, VarDef.Link], VarDef.Space) : on;
            var visibility = Choice(el, "visibility", path, ["public", "owner", "hidden"], "public");
            if (visibility == "owner" && !(owned || whose is VarDef.Player or VarDef.Piece))
                _bag.Error(Join(path, "visibility"), top ? "Only player variables can have 'owner' visibility."
                    : "Only a value of a player's zone or board can have 'owner' visibility.");
            if (!top && id is not null)
            {
                if (vars.Any(v => v.Id == id)) _bag.Error(Join(path, "id"), $"Duplicate id '{id}'.");
                var built = whose is VarDef.Zone or VarDef.Space or VarDef.Link && id is "id" or "label" or "kind" or "state"
                    ? $"'{id}' is a built-in property of {(whose == VarDef.Link ? "links" : "places")} and cannot be a changeable value." : null;
                if ((built ?? clash?.Invoke(id)) is { } problem) _bag.Error(Join(path, "id"), problem);
            }
            object? initial = null;
            PropertyDecl? decl = null;
            if (IsDeclaration(el)) decl = LoadDecl(el, path, id ?? "?");
            if (decl is not null) initial = decl.Initial;
            else if (el.TryGetProperty("initial", out var iv)) initial = Initial(iv, Join(path, "initial"));
            var compute = LoadExprProp(el, "compute", path, required: false);
            if (compute is not null && whose == VarDef.Link)
            {
                _bag.Error(Join(path, "compute"), "A link's value cannot be worked out with 'compute'.");
                compute = null;
            }
            if (compute is not null && el.TryGetProperty("initial", out _))
                _bag.Warning(Join(path, "initial"), "A derived variable (with 'compute') has no starting value; 'initial' is ignored.");
            // 'type' on a worked-out value says what it gives, for editors: nothing is stored, so nothing is held to it.
            if (compute is not null) decl = null;
            if (id is not null)
                vars.Add(new VarDef(id, whose, compute is null ? initial : null, OptString(el, "label", path, id),
                    OptBool(el, "show", path, false), compute, visibility, Choice(el, "display", path, ["value", "none", "die", "track", "tokens"], "value"),
                    ImageLiteral(el, "icon", path), decl ?? PropertyDecl.Plain(id, compute is null ? initial : null)));
        }
        return vars;
    }

    /// <summary>
    /// A space's or link's own <c>initial</c>: starting values for the values its board declares, where they differ from the
    /// board's; null when it gives none.
    /// </summary>
    private Dictionary<string, object?>? LoadStarts(JsonElement el, string path, IReadOnlyList<VarDef> vars, string what)
    {
        if (!el.TryGetProperty("initial", out var st) || st.ValueKind == JsonValueKind.Null) return null;
        if (st.ValueKind != JsonValueKind.Object)
        {
            _bag.Error(Join(path, "initial"), "'initial' must be an object of starting values.");
            return null;
        }
        var starts = new Dictionary<string, object?>();
        foreach (var prop in st.EnumerateObject())
        {
            var spath = Join(path, "initial." + prop.Name);
            var decl = vars.FirstOrDefault(v => v.Id == prop.Name)?.Declaration;
            if (decl is null)
            {
                _bag.Error(spath, $"'initial' on a {what} gives starting values for the board's values; '{prop.Name}' is not one of the board's 'vars' on a {what}.");
                continue;
            }
            var value = Initial(prop.Value, spath);
            if (InitialProblem(decl, value) is not null)
            {
                _bag.Error(spath, $"The starting value {PropertyDecl.Show(value)} is not allowed for '{prop.Name}': it must be {decl.Expectation()}.");
                continue;
            }
            starts[prop.Name] = value;
        }
        return starts.Count == 0 ? null : starts;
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
            WarnUnknown(c, "view.card", "label", "color", "image", "outline", "aspect", "rotation", "shape", "parts", "partLabel", "partImage", "detail", "face", "back", "backLabel", "size", "mark", "shows");
        if (v.TryGetProperty("link", out var l) && l.ValueKind == JsonValueKind.Object)
            WarnUnknown(l, "view.link", "color", "label");
        var face = Look("card", "face");
        var size = Look("card", "size");
        CheckWord(face, "face", ["plain", "framed", "art"]);
        CheckWord(size, "size", ["s", "m", "l", "xl"]);
        return new ViewDef(
            Look("card", "label"), Look("card", "color"), Look("card", "image"), Look("card", "outline"),
            Look("card", "aspect"), Look("card", "rotation"), Look("card", "shape"),
            Look("card", "parts"), Look("card", "partLabel", lambda: true), Look("card", "partImage", lambda: true),
            Look("link", "color"), Look("link", "label"),
            LoadExprProp(v, "status", "view", required: false), Look("card", "detail"),
            face, Look("card", "back"), size, Look("card", "mark"), Look("card", "backLabel"),
            v.TryGetProperty("card", out var cs) && cs.ValueKind == JsonValueKind.Object ? LoadShows(cs) : null);
    }

    /// <summary>Where on a face something may be shown, and how (format reference, 40.1).</summary>
    internal static readonly string[] ShowPlaces = ["face", "top", "center", "bottom", "top-left", "top-right", "bottom-left", "bottom-right"];
    internal static readonly string[] ShowKinds = ["text", "badge", "symbols", "color", "image"];

    /// <summary>Most slots on one face.</summary>
    public const int MaxShows = 12;

    /// <summary><c>view.card.shows</c>: what a face shows, each with where, how and the value.</summary>
    private List<ShowDef>? LoadShows(JsonElement card)
    {
        if (!card.TryGetProperty("shows", out var arr) || arr.ValueKind == JsonValueKind.Null) return null;
        if (arr.ValueKind != JsonValueKind.Array)
        {
            _bag.Error("view.card.shows", "'shows' must be a list.");
            return null;
        }
        if (arr.GetArrayLength() > MaxShows)
        {
            _bag.Error("view.card.shows", $"A face has at most {MaxShows} entries in shows.");
            return null;
        }
        var shows = new List<ShowDef>();
        var i = 0;
        foreach (var el in arr.EnumerateArray())
        {
            var path = $"view.card.shows[{i++}]";
            if (el.ValueKind != JsonValueKind.Object)
            {
                _bag.Error(path, "Each entry must be an object.");
                continue;
            }
            WarnUnknown(el, path, "at", "as", "value", "image");
            var at = Choice(el, "at", path, ShowPlaces, "center");
            var kind = Choice(el, "as", path, ShowKinds, "text");
            var value = LoadExprProp(el, "value", path, required: true);
            var image = LoadExprProp(el, "image", path, required: false);
            if (value is not null) shows.Add(new ShowDef(at, kind, value, image));
        }
        return shows;
    }

    /// <summary>A literal word in a <c>view.card</c> slot that takes one of a few words must be one of them.</summary>
    private void CheckWord(CompiledExpr? expr, string key, string[] allowed)
    {
        if (expr?.Node is LiteralExpr { Value: string word } && !allowed.Contains(word))
            _bag.Error("view.card." + key, $"'{key}' must be {string.Join(", ", allowed[..^1])} or {allowed[^1]}, not '{word}'.");
    }
}
