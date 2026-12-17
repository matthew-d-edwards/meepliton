namespace Meepliton.Engine;

/// <summary>
/// Static checks on a loaded model: names, references, arity, lambda placement, where
/// <c>random</c> is allowed, function recursion, phase wiring and visibility rules.
/// </summary>
internal sealed class Binder
{
    internal static readonly string[] BuiltinValues = ["me", "current", "players", "phase"];
    private static readonly string[] PlayerProps = ["name", "seat", "team"];

    private readonly GameModel _model;
    private readonly DiagnosticBag _bag;
    private readonly Dictionary<string, string> _globalNames = new();   // name -> kind, for collisions and shadowing
    private readonly Dictionary<string, HashSet<string>> _callGraph = new();

    private Binder(GameModel model, DiagnosticBag bag)
    {
        _model = model;
        _bag = bag;
    }

    public static void Check(GameModel model, DiagnosticBag bag) => new Binder(model, bag).Run();

    private void Run()
    {
        CheckNamespace();
        CheckStructure();
        CheckRules();
        CheckFunctionCycles();
    }

    // ---- namespace ----

    private void Claim(string name, string kind, string path)
    {
        if (_globalNames.TryGetValue(name, out var existing))
            _bag.Error(path, $"'{name}' is already used by a {existing}; variables, zones, functions, parameters and built-ins share one namespace.");
        else _globalNames[name] = kind;
    }

    private void CheckNamespace()
    {
        foreach (var b in BuiltinValues) _globalNames[b] = "built-in value";
        foreach (var f in Functions.All) _globalNames[f.Name] = "built-in function";
        foreach (var c in Commands.All) _globalNames[c.Name] = "built-in command";

        for (var i = 0; i < _model.Zones.Count; i++)
        {
            Claim(_model.Zones[i].Id, "zone", $"zones[{i}].id");
            if (_model.Zones[i].PerPlayer && PlayerProps.Contains(_model.Zones[i].Id))
                _bag.Error($"zones[{i}].id", $"'{_model.Zones[i].Id}' is a built-in player property and cannot name a player zone.");
        }
        for (var i = 0; i < _model.Boards.Count; i++) Claim(_model.Boards[i].Id, "board", $"boards[{i}].id");
        for (var i = 0; i < _model.Vars.Count; i++)
        {
            Claim(_model.Vars[i].Id, _model.Vars[i].PerPlayer ? "player variable" : "global variable", $"vars[{i}].id");
            if (_model.Vars[i].PerPlayer && PlayerProps.Contains(_model.Vars[i].Id))
                _bag.Error($"vars[{i}].id", $"'{_model.Vars[i].Id}' is a built-in player property and cannot name a player variable.");
        }
        for (var i = 0; i < _model.Functions.Count; i++)
            Claim(_model.Functions[i].Id, "function", $"functions[{i}].id");

        var paramNames = new HashSet<string>();
        for (var i = 0; i < _model.Actions.Count; i++)
            for (var j = 0; j < _model.Actions[i].Params.Count; j++)
            {
                var name = _model.Actions[i].Params[j].Name;
                if (paramNames.Add(name)) Claim(name, "action parameter", $"actions[{i}].params[{j}].name");
                else if (_globalNames.TryGetValue(name, out var kind) && kind != "action parameter")
                    _bag.Error($"actions[{i}].params[{j}].name", $"'{name}' is already used by a {kind}.");
            }
    }

    // ---- structure ----

    private void CheckStructure()
    {
        for (var i = 0; i < _model.ComponentSets.Count; i++)
        {
            var set = _model.ComponentSets[i];
            var zone = set.Zone;
            if (!_model.ZoneById.TryGetValue(zone, out var z))
                _bag.Error($"components[{i}].zone", $"Unknown zone '{zone}'.");
            else if (set.PerPlayer && !z.PerPlayer)
                _bag.Error($"components[{i}].zone", $"Per-player pieces must start in a player zone, but '{zone}' is a shared zone.");
            else if (!set.PerPlayer && z.PerPlayer)
                _bag.Error($"components[{i}].zone", $"Components must start in a shared zone, but '{zone}' is a player zone.");
        }
        if (_model.Components.Count == 0)
            _bag.Warning("components", "The game has no components.");

        var referenced = new HashSet<string>();
        for (var i = 0; i < _model.Phases.Count; i++)
        {
            var phase = _model.Phases[i];
            foreach (var a in phase.Actions)
            {
                if (!_model.ActionById.ContainsKey(a)) _bag.Error($"phases[{i}].actions", $"Unknown action '{a}'.");
                else referenced.Add(a);
            }
            if (phase.Actions.Count == 0 && (phase.OnEnter is null || !Leaves(phase.OnEnter.Statements)))
                _bag.Error($"phases[{i}]", $"Phase '{phase.Id}' has no actions, so its onEnter must go to another phase with goto(...) or end the game.");
        }
        for (var i = 0; i < _model.Actions.Count; i++)
            if (!referenced.Contains(_model.Actions[i].Id))
                _bag.Warning($"actions[{i}]", $"Action '{_model.Actions[i].Id}' is not listed in any phase, so it can never be played.");
    }

    private static bool Leaves(IEnumerable<Stmt> script) => script.Any(s => s switch
    {
        DoStmt d => d.Fn is "goto" or "endGame",
        IfStmt i => Leaves(i.Then) || (i.Else is not null && Leaves(i.Else)),
        ForeachStmt f => Leaves(f.Do),
        _ => false,
    });

    // ---- rules ----

    private enum LocalKind { Local, Parameter }

    private sealed class RuleContext
    {
        public required Slot Slot { get; init; }
        public required bool AllowRandom { get; init; }
        public string? Function { get; init; }
        public List<Dictionary<string, LocalKind>> Scopes { get; } = [new()];

        public void Push() => Scopes.Add(new Dictionary<string, LocalKind>());
        public void Pop() => Scopes.RemoveAt(Scopes.Count - 1);
        public bool TryGet(string name, out LocalKind kind)
        {
            for (var i = Scopes.Count - 1; i >= 0; i--)
                if (Scopes[i].TryGetValue(name, out kind)) return true;
            kind = default;
            return false;
        }
    }

    private void CheckRules()
    {
        if (_model.Setup is { } setup)
            CheckScript(setup, new RuleContext { Slot = setup.Slot, AllowRandom = true });

        foreach (var phase in _model.Phases)
            if (phase.OnEnter is { } oe) CheckScript(oe, new RuleContext { Slot = oe.Slot, AllowRandom = true });

        foreach (var f in _model.Functions)
        {
            var ctx = new RuleContext { Slot = f.Body.Slot, AllowRandom = false, Function = f.Id };
            _callGraph[f.Id] = [];
            foreach (var p in f.Params) DeclareParameter(ctx, p, f.Body.Node);
            CheckExpr(f.Body.Node, ctx);
        }

        foreach (var action in _model.Actions)
        {
            var seen = new List<string>();
            foreach (var p in action.Params)
            {
                var ctx = new RuleContext { Slot = p.From.Slot, AllowRandom = false };
                foreach (var s in seen) ctx.Scopes[0][s] = LocalKind.Parameter;
                CheckExpr(p.From.Node, ctx);
                seen.Add(p.Name);
            }
            foreach (var r in action.Require)
            {
                var ctx = new RuleContext { Slot = r.When.Slot, AllowRandom = false };
                foreach (var s in seen) ctx.Scopes[0][s] = LocalKind.Parameter;
                CheckExpr(r.When.Node, ctx);
            }
            var effectCtx = new RuleContext { Slot = action.Effect.Slot, AllowRandom = true };
            foreach (var s in seen) effectCtx.Scopes[0][s] = LocalKind.Parameter;
            CheckScript(action.Effect, effectCtx);
        }

        foreach (var (names, exprs) in new[] { ("card", _model.View.CardExprs), ("link", _model.View.LinkExprs) })
            foreach (var e in exprs)
            {
                var ctx = new RuleContext { Slot = e.Slot, AllowRandom = false };
                ctx.Scopes[0][names] = LocalKind.Parameter;
                CheckExpr(e.Node, ctx);
            }
        if (_model.View.Status is { } status)
            CheckExpr(status.Node, new RuleContext { Slot = status.Slot, AllowRandom = false });
    }

    private void DeclareParameter(RuleContext ctx, string name, Node at)
    {
        WarnShadow(ctx, name, at);
        ctx.Scopes[^1][name] = LocalKind.Parameter;
    }

    private void WarnShadow(RuleContext ctx, string name, Node? at)
    {
        if (_globalNames.TryGetValue(name, out var kind))
            _bag.Warning(ctx.Slot, at, $"'{name}' hides the {kind} with the same name inside this rule.");
    }

    private void CheckScript(CompiledScript script, RuleContext ctx)
    {
        foreach (var s in script.Statements) CheckStmt(s, ctx);
    }

    private void CheckBlock(IEnumerable<Stmt> block, RuleContext ctx, string? declare = null, Node? at = null)
    {
        ctx.Push();
        if (declare is not null)
        {
            WarnShadow(ctx, declare, at);
            ctx.Scopes[^1][declare] = LocalKind.Local;
        }
        foreach (var s in block) CheckStmt(s, ctx);
        ctx.Pop();
    }

    private void CheckStmt(Stmt stmt, RuleContext ctx)
    {
        switch (stmt)
        {
            case VarStmt v:
                CheckExpr(v.Value, ctx);
                if (ctx.Scopes[^1].ContainsKey(v.Name))
                    _bag.Error(ctx.Slot, v, $"'{v.Name}' is already declared in this block.");
                WarnShadow(ctx, v.Name, v);
                ctx.Scopes[^1][v.Name] = LocalKind.Local;
                break;
            case AssignStmt a:
                CheckExpr(a.Value, ctx);
                CheckAssignTarget(a, ctx);
                break;
            case IfStmt i:
                CheckExpr(i.Cond, ctx);
                CheckBlock(i.Then, ctx);
                if (i.Else is not null) CheckBlock(i.Else, ctx);
                break;
            case ForeachStmt f:
                CheckExpr(f.In, ctx);
                CheckBlock(f.Do, ctx, f.Var, f);
                break;
            case DoStmt d:
                CheckCommand(d, ctx);
                break;
        }
    }

    private void CheckAssignTarget(AssignStmt a, RuleContext ctx)
    {
        switch (a.Target)
        {
            case RefExpr r:
                if (ctx.TryGet(r.Name, out var kind))
                {
                    if (kind == LocalKind.Parameter) _bag.Error(ctx.Slot, r, $"'{r.Name}' is a parameter and cannot be assigned to.");
                }
                else if (r.Name != "current" && !_model.GlobalVarById.ContainsKey(r.Name))
                    _bag.Error(ctx.Slot, r, _model.PlayerVarById.ContainsKey(r.Name)
                        ? $"'{r.Name}' is a player variable; write it as player.{r.Name}, for example me.{r.Name}."
                        : $"Cannot assign to '{r.Name}': only local variables, global variables, 'current' and player variables can be assigned.");
                break;
            case GetExpr g:
                CheckExpr(g.Target, ctx);
                if (!_model.PlayerVarById.ContainsKey(g.Prop) && !_model.ComponentSets.Any(set => set.State.Any(st => st.Key == g.Prop)))
                    _bag.Error(ctx.Slot, g, _model.ComponentSets.Any(set => set.Props.Any(p => p.Key == g.Prop) || set.Product.Any(p => p.Key == g.Prop) || (set.PerPlayer && g.Prop == "owner"))
                        ? $"'{g.Prop}' is a fixed property of a piece and cannot be assigned; declare it under the set's \"state\" to make it changeable."
                        : $"'{g.Prop}' is not a player variable or piece state, so it cannot be assigned.");
                break;
        }
    }

    private void CheckCommand(DoStmt d, RuleContext ctx)
    {
        if (!Commands.ByName.TryGetValue(d.Fn, out var spec))
        {
            _bag.Error(ctx.Slot, d, Functions.ByName.ContainsKey(d.Fn) || _model.FunctionById.ContainsKey(d.Fn)
                ? $"'{d.Fn}' is a function that returns a value; it cannot be used as a command."
                : $"Unknown command '{d.Fn}'.");
            return;
        }
        if (d.Args.Count < spec.Params.MinArgs() || d.Args.Count > spec.Params.Length)
            _bag.Error(ctx.Slot, d, $"{d.Fn}() takes {Arity(spec.Params)} argument(s) ({string.Join(", ", spec.Params.Select(p => p.Name))}) but {d.Args.Count} were given.");
        foreach (var arg in d.Args)
        {
            if (arg is LambdaExpr) _bag.Error(ctx.Slot, arg, "Commands do not take lambdas (x => ...).");
            else CheckExpr(arg, ctx);
        }
        if (d.Fn == "goto" && d.Args is [LiteralExpr { Value: string id }] && !_model.PhaseById.ContainsKey(id))
            _bag.Error(ctx.Slot, d, $"goto(): there is no phase '{id}'.");
    }

    private void CheckExpr(Expr e, RuleContext ctx)
    {
        switch (e)
        {
            case LiteralExpr:
                break;
            case RefExpr r:
                CheckRef(r, ctx);
                break;
            case GetExpr g:
                CheckExpr(g.Target, ctx);
                break;
            case BinaryExpr b:
                CheckExpr(b.Left, ctx);
                CheckExpr(b.Right, ctx);
                break;
            case UnaryExpr u:
                CheckExpr(u.Operand, ctx);
                break;
            case CondExpr c:
                CheckExpr(c.If, ctx);
                CheckExpr(c.Then, ctx);
                CheckExpr(c.Else, ctx);
                break;
            case ListExpr l:
                foreach (var item in l.Items) CheckExpr(item, ctx);
                break;
            case CallExpr c:
                CheckCall(c, ctx);
                break;
            case LambdaExpr l:
                _bag.Error(ctx.Slot, l, "A lambda (x => ...) is only allowed as an argument to a function that expects one.");
                break;
        }
    }

    private void CheckRef(RefExpr r, RuleContext ctx)
    {
        var name = r.Name;
        if (ctx.TryGet(name, out _) || BuiltinValues.Contains(name) || _model.GlobalVarById.ContainsKey(name) || _model.BoardById.ContainsKey(name)) return;
        if (_model.ZoneById.TryGetValue(name, out var zone))
        {
            if (zone.PerPlayer)
                _bag.Error(ctx.Slot, r, $"'{name}' is a player zone; say whose, for example me.{name}.");
            return;
        }
        var message = _model.PlayerVarById.ContainsKey(name)
            ? $"'{name}' is a player variable; say whose, for example me.{name}."
            : _model.FunctionById.ContainsKey(name) || Functions.ByName.ContainsKey(name)
                ? $"'{name}' is a function; call it like {name}(...)."
                : $"Unknown name '{name}'.";
        _bag.Error(ctx.Slot, r, message);
    }

    private void CheckCall(CallExpr c, RuleContext ctx)
    {
        if (Functions.ByName.TryGetValue(c.Fn, out var spec))
        {
            if (spec.UsesRandom && !ctx.AllowRandom)
                _bag.Error(ctx.Slot, c, "random() cannot be used in a requirement, choice list, view or function, because those must give the same answer every time.");
            if (c.Args.Count < spec.Params.MinArgs() || c.Args.Count > spec.Params.Length)
            {
                _bag.Error(ctx.Slot, c, $"{c.Fn}() takes {Arity(spec.Params)} argument(s) ({string.Join(", ", spec.Params.Select(p => p.Name))}) but {c.Args.Count} were given.");
                foreach (var a in c.Args.Where(a => a is not LambdaExpr)) CheckExpr(a, ctx);
                return;
            }
            for (var i = 0; i < c.Args.Count; i++)
            {
                var arg = c.Args[i];
                if (spec.Params[i].IsLambda)
                {
                    if (arg is LambdaExpr lambda) CheckLambda(lambda, ctx);
                    else
                    {
                        _bag.Error(ctx.Slot, arg, $"{c.Fn}() needs a lambda for '{spec.Params[i].Name}', written like x => expression.");
                        CheckExpr(arg, ctx);
                    }
                }
                else if (arg is LambdaExpr l)
                    _bag.Error(ctx.Slot, l, $"{c.Fn}() does not take a lambda for '{spec.Params[i].Name}'.");
                else CheckExpr(arg, ctx);
            }
            return;
        }

        if (_model.FunctionById.TryGetValue(c.Fn, out var fn))
        {
            if (ctx.Function is not null) _callGraph[ctx.Function].Add(c.Fn);
            if (c.Args.Count != fn.Params.Count)
                _bag.Error(ctx.Slot, c, $"{c.Fn}() takes {fn.Params.Count} argument(s) but {c.Args.Count} were given.");
            foreach (var a in c.Args)
            {
                if (a is LambdaExpr l) _bag.Error(ctx.Slot, l, $"{c.Fn}() does not take a lambda.");
                else CheckExpr(a, ctx);
            }
            return;
        }

        _bag.Error(ctx.Slot, c, Commands.ByName.ContainsKey(c.Fn)
            ? $"'{c.Fn}' is a command; use it as a statement ending in ';', not inside an expression."
            : $"Unknown function '{c.Fn}'.");
        foreach (var a in c.Args.Where(a => a is not LambdaExpr)) CheckExpr(a, ctx);
    }

    private static string Arity(ParamSpec[] ps) => ps.MinArgs() == ps.Length ? ps.Length.ToString() : $"{ps.MinArgs()}-{ps.Length}";

    private void CheckLambda(LambdaExpr lambda, RuleContext ctx)
    {
        ctx.Push();
        WarnShadow(ctx, lambda.Param, lambda);
        ctx.Scopes[^1][lambda.Param] = LocalKind.Parameter;
        CheckExpr(lambda.Body, ctx);
        ctx.Pop();
    }

    // ---- recursion ----

    private void CheckFunctionCycles()
    {
        for (var i = 0; i < _model.Functions.Count; i++)
        {
            var name = _model.Functions[i].Id;
            var seen = new HashSet<string>();
            var pending = new Stack<string>(_callGraph.GetValueOrDefault(name) ?? []);
            while (pending.Count > 0)
            {
                var next = pending.Pop();
                if (next == name)
                {
                    _bag.Error($"functions[{i}].body",
                        $"Function '{name}' calls itself (directly or through other functions); recursion is not allowed.");
                    break;
                }
                if (!seen.Add(next)) continue;
                foreach (var callee in _callGraph.GetValueOrDefault(next) ?? []) pending.Push(callee);
            }
        }
    }
}
