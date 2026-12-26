namespace Meepliton.Engine;

/// <summary>
/// Static checks on a loaded model: names, references, arity, lambda placement, where
/// <c>random</c> is allowed, function recursion, phase wiring and visibility rules.
/// </summary>
internal sealed partial class Binder
{
    internal static readonly string[] BuiltinValues = ["me", "actor", "current", "players", "phase", "order"];
    private const string OptionName = "option";
    private static readonly string[] PlayerProps = ["name", "seat", "team"];

    private readonly GameModel _model;
    private readonly DiagnosticBag _bag;
    private readonly Dictionary<string, string> _globalNames = new();   // name -> kind, for collisions and shadowing
    private readonly Dictionary<string, HashSet<string>> _callGraph = new();    // functions, derived variables and procedures
    private readonly Dictionary<string, string> _callPaths = new();             // where each node of the call graph is written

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
        CheckUndoCanBeUsed();
        CheckRules();
        CheckPieces();
        CheckInputs();
        CheckListingSize();
        CheckTimerRules();
        CheckPrompts();
        CheckCycles();
        CheckCountsPerPlayerCount();
    }

    // ---- undo ----

    private static readonly HashSet<string> TurnEndingCommands = ["endGame", "goto", "leave", "advance", "finish"];

    /// <summary>
    /// Warns when take back is switched on but every action hands the turn on by itself, so the chance to take a move back is gone
    /// the moment it is made (format reference, 20.2: undo never crosses a turn boundary). Deliberately lenient: an action counts as
    /// ending the turn only when every path through it gives the turn away, ends the game or sets a game-over flag to true.
    /// </summary>
    private void CheckUndoCanBeUsed()
    {
        if (_model.Meta.Undo == "none" || _model.Phases.Any(p => p.Simultaneous || p.EndTurn is { Manual: true })) return;
        var played = _model.Phases.SelectMany(p => p.Actions).Distinct().Select(a => _model.ActionById.GetValueOrDefault(a)).OfType<ActionDef>().ToList();
        if (played.Count == 0 || !played.All(a => AlwaysEndsTurn(a.Effect.Statements))) return;
        _bag.Warning("meta.undo",
            "Players will never get the chance to take a move back, because the turn passes as soon as they move. Let players end their turn themselves, or turn take-back off.");
    }

    private static bool AlwaysEndsTurn(IReadOnlyList<Stmt> statements) => statements.Any(st => st switch
    {
        AssignStmt { Target: RefExpr { Name: "current" } } => true,
        AssignStmt { Value: LiteralExpr { Value: true } } => true,
        DoStmt d => TurnEndingCommands.Contains(d.Fn),
        IfStmt { Else: not null } i => AlwaysEndsTurn(i.Then) && AlwaysEndsTurn(i.Else),
        _ => false,
    });

    // ---- namespace ----

    private const string BuiltinFunction = "built-in function";

    /// <summary>
    /// Takes a name for something the designer defines. A built-in function's name may be reused, because functions are
    /// only ever written with brackets; the designer's own thing then wins, so adding a built-in later never breaks a game.
    /// A function the designer writes with a built-in's name replaces it (with a warning); everything else is a clash.
    /// </summary>
    private void Claim(string name, string kind, string path)
    {
        // Functions and action parameters may also share a built-in command's name: commands only start statements and these
        // only appear in expressions, and this keeps commands added later from breaking existing games.
        if (_globalNames.TryGetValue(name, out var existing) && existing != BuiltinFunction
            && !(existing == "built-in command" && kind is "function" or "action parameter"))
        {
            _bag.Error(path, $"'{name}' is already used by a {existing}; variables, zones, functions, parameters and built-ins share one namespace.");
            return;
        }
        if (existing == "built-in command") return;
        if (existing == BuiltinFunction && kind == "function")
            _bag.Warning(path, $"'{name}' replaces the built-in function with the same name everywhere in this game.");
        _globalNames[name] = kind;
    }

    private void CheckNamespace()
    {
        foreach (var b in BuiltinValues) _globalNames[b] = "built-in value";
        if (_model.Options.Count > 0) _globalNames[OptionName] = "built-in value"; // only reserved in games that declare options
        foreach (var f in Functions.All) _globalNames[f.Name] = BuiltinFunction;
        foreach (var c in Commands.All) _globalNames[c.Name] = "built-in command";

        ClaimContainers(_model.Zones, "zone", "zones");
        ClaimContainers(_model.Boards, "board", "boards");
        for (var i = 0; i < _model.Vars.Count; i++)
        {
            Claim(_model.Vars[i].Id, _model.Vars[i].PerPlayer ? "player variable" : "shared variable", $"vars[{i}].id");
            if (_model.Vars[i].PerPlayer && PlayerProps.Contains(_model.Vars[i].Id))
                _bag.Error($"vars[{i}].id", $"'{_model.Vars[i].Id}' is a built-in player property and cannot name a player variable.");
        }
        for (var i = 0; i < _model.Functions.Count; i++)
            Claim(_model.Functions[i].Id, "function", $"functions[{i}].id");
        for (var i = 0; i < _model.Procedures.Count; i++)
            Claim(_model.Procedures[i].Id, "procedure", $"procedures[{i}].id");

        var paramNames = new HashSet<string>();
        for (var i = 0; i < _model.Actions.Count; i++)
            for (var j = 0; j < _model.Actions[i].Params.Count; j++)
            {
                var name = _model.Actions[i].Params[j].Name;
                if (paramNames.Add(name)) Claim(name, "action parameter", $"actions[{i}].params[{j}].name");
                else if (_globalNames.TryGetValue(name, out var kind) && kind is not ("action parameter" or "built-in command"))
                    _bag.Error($"actions[{i}].params[{j}].name", $"'{name}' is already used by a {kind}.");
            }
    }

    /// <summary>Zones and boards are named the same way: one namespace, and a per-player one is read as a property of its player.</summary>
    private void ClaimContainers(IReadOnlyList<PlaceContainer> containers, string kind, string section)
    {
        for (var i = 0; i < containers.Count; i++)
        {
            Claim(containers[i].Id, kind, $"{section}[{i}].id");
            if (containers[i].PerPlayer && PlayerProps.Contains(containers[i].Id))
                _bag.Error($"{section}[{i}].id", $"'{containers[i].Id}' is a built-in player property and cannot name a player {kind}.");
        }
    }

    // ---- structure ----

    /// <summary>Pieces start on a space of a board: one everyone shares, or (per-player pieces only) the owner's copy of one each player has (39.1).</summary>
    private void CheckSpace(string path, string key, bool perPlayer)
    {
        var at = key.IndexOf('@');
        if (at < 0 || !_model.BoardById.TryGetValue(key[..at], out var b) || !b.SpaceById.ContainsKey(key[(at + 1)..]))
            _bag.Error(path, $"'{key}' is not a space of a board.");
        else if (b.PerPlayer && !perPlayer)
            _bag.Error(path, $"'{key}' is a space of a board each player has, so only per-player pieces can start there (\"scope\": \"player\").");
    }

    private void CheckStructure()
    {
        for (var i = 0; i < _model.ComponentSets.Count; i++)
        {
            var set = _model.ComponentSets[i];
            var zone = set.Zone;
            foreach (var item in set.ItemList)
                foreach (var key in item.At ?? [])
                    CheckSpace($"components[{i}].items[{set.ItemList.ToList().IndexOf(item)}].at", key, set.PerPlayer);
            if (ComponentLayout.IsSpace(zone)) CheckSpace($"components[{i}].zone", zone, set.PerPlayer);
            else if (!_model.ZoneById.TryGetValue(zone, out var z))
                _bag.Error($"components[{i}].zone", $"Unknown zone '{zone}'.");
            else if (set.PerPlayer && !z.PerPlayer)
                _bag.Error($"components[{i}].zone", $"Per-player pieces must start in a player zone, but '{zone}' is a shared zone.");
            else if (!set.PerPlayer && z.PerPlayer)
                _bag.Error($"components[{i}].zone", $"Components must start in a shared zone, but '{zone}' is a player zone.");
        }
        var referenced = new HashSet<string>();
        for (var i = 0; i < _model.Phases.Count; i++)
        {
            var phase = _model.Phases[i];
            foreach (var a in phase.Actions)
            {
                if (!_model.ActionById.ContainsKey(a)) _bag.Error($"phases[{i}].actions", $"Unknown action '{a}'.");
                else referenced.Add(a);
            }
            for (var j = 0; j < phase.SideList.Count; j++)
                foreach (var a in phase.SideList[j].Actions)
                {
                    if (!_model.ActionById.TryGetValue(a, out var sideAction))
                    {
                        _bag.Error($"phases[{i}].also[{j}].actions", $"Unknown action '{a}'.");
                        continue;
                    }
                    referenced.Add(a);
                    if (sideAction.HasConfirm || sideAction.StartsWithHold)
                        _bag.Warning($"phases[{i}].also[{j}].actions", $"Side action '{a}' asks a question first, and nobody can move until it is answered: a player whose turn it is not could hold the game up.");
                }
            if (phase.Actions.Count == 0 && !Hearing(phase, RuleDef.Entered).Any(r => CanLeave(r.Do!.Statements)))
                _bag.Error($"phases[{i}]", $"Phase '{phase.Id}' has no actions, so its 'entered' rule must move on with goto(...), enter(...), leave() or end the game.");
            if (phase.Simultaneous && !SimultaneousPhaseCanEnd(phase))
                _bag.Warning($"phases[{i}]",
                    $"Simultaneous phase '{phase.Id}' has no 'resolved' rule, and no action or rule can leave it, so players would submit forever.");
        }
        for (var i = 0; i < _model.Actions.Count; i++)
            if (!referenced.Contains(_model.Actions[i].Id))
                _bag.Warning($"actions[{i}]", $"Action '{_model.Actions[i].Id}' is not listed in any phase, so it can never be played.");

        foreach (var rule in _model.Rules.Concat(_model.PieceRules))
        {
            if (rule.Action is not null && !_model.ActionById.ContainsKey(rule.Action))
                _bag.Error(rule.Path + ".action", $"Unknown action '{rule.Action}'.");
            if (rule.Phase is not null && !_model.PhaseById.ContainsKey(rule.Phase))
                _bag.Error(rule.Path + ".phase", $"Unknown phase '{rule.Phase}'.");
        }
        for (var i = 0; i < _model.Vars.Count; i++)
        {
            var v = _model.Vars[i];
            if (v.Compute is not null && v.Show is false && v.Visibility != "public")
                _bag.Warning($"vars[{i}]", $"Derived variable '{v.Id}' is neither shown nor public, so nothing displays it.");
        }
    }

    /// <summary>The rules that run when something happens to a phase: its own, and the game's that name it or name none.</summary>
    private IEnumerable<RuleDef> Hearing(PhaseDef phase, string happened) =>
        phase.On(happened).Concat(_model.Rules.Where(r => r.On == happened && (r.Phase ?? phase.Id) == phase.Id));

    /// <summary>True when something in the phase can end it: its 'resolved' rule, an action's effect, or any rule.</summary>
    private bool SimultaneousPhaseCanEnd(PhaseDef phase) =>
        Hearing(phase, RuleDef.Resolved).Any(r => CanLeave(r.Do!.Statements))
        || phase.Actions.Any(a => _model.ActionById.TryGetValue(a, out var action) && CanLeave(action.Effect.Statements))
        || _model.Rules.Concat(_model.PieceRules).Any(r => r.Do is { } body && CanLeave(body.Statements));

    /// <summary>True when the script can change phase or end the game, directly or through a procedure it calls.</summary>
    private bool CanLeave(IEnumerable<Stmt> script, HashSet<string>? visiting = null) => script.Any(s => s switch
    {
        DoStmt d when d.Fn is "goto" or "enter" or "leave" or "endGame" => true,
        DoStmt d when _model.ProcedureById.TryGetValue(d.Fn, out var procedure) =>
            (visiting ??= []).Add(d.Fn) && CanLeave(procedure.Body.Statements, visiting),
        IfStmt i => CanLeave(i.Then, visiting) || (i.Else is not null && CanLeave(i.Else, visiting)),
        ForeachStmt f => CanLeave(f.Do, visiting),
        _ => false,
    });

    // ---- rules ----

    /// <summary>Every worked-out value of a piece type, a zone or a board's spaces, with the id of what declares it.</summary>
    private IEnumerable<(string Holder, VarDef Var)> ThingsWorkedOut() =>
        _model.ComponentSets.SelectMany(s => s.Vars.Select(v => (s.Id, v)))
            .Concat(_model.Containers.SelectMany(c => c.Vars.Select(v => (c.Id, v))))
            .Where(x => x.v.Compute is not null);

    private enum LocalKind { Local, Parameter }

    private sealed class RuleContext
    {
        public required Slot Slot { get; init; }
        public required bool AllowRandom { get; init; }

        /// <summary>True where only the names declared in the context may be used (no variables, zones, boards or functions).</summary>
        public bool Isolated { get; init; }
        public string? Function { get; init; }

        /// <summary>The piece type or place whose worked-out value this is, when it is one.</summary>
        public string? Holder { get; init; }

        /// <summary>The action parameters this rule can see (those of its own action), so only a clash with those is a hidden name.</summary>
        public HashSet<string>? ActionParams { get; init; }

        /// <summary>The piece types a lambda's parameter is certainly one of, when the set it goes through names their kind.</summary>
        public Dictionary<string, string[]> Kinds { get; } = [];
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
        {
            foreach (var rule in phase.Rules) CheckRule(rule);
            CheckExpr(phase.Active.Node, new RuleContext { Slot = phase.Active.Slot, AllowRandom = false });
            if (phase.ResolveOrder is { } order) CheckExpr(order.Node, new RuleContext { Slot = order.Slot, AllowRandom = false });
            foreach (var who in phase.SideList.Select(s => s.Who).OfType<CompiledExpr>())
            {
                // who may act on the side belongs to the game, not to a viewer: 'me' has no meaning in it
                if (Find(who.Node, "me") is { } me) _bag.Error(who.Slot, me, "'me' cannot be used in a side move's 'who': it says who may act, so there is no acting player yet. Use 'current'.");
                CheckExpr(who.Node, new RuleContext { Slot = who.Slot, AllowRandom = false });
            }
            CheckPhaseClock(phase);
        }

        foreach (var p in _model.Procedures)
        {
            var ctx = new RuleContext { Slot = p.Body.Slot, AllowRandom = true, Function = p.Id };
            _callGraph[p.Id] = [];
            _callPaths[p.Id] = p.Body.Slot.Path;
            foreach (var name in p.Params) DeclareParameter(ctx, name, null);
            CheckScript(p.Body, ctx);
        }

        foreach (var v in _model.Vars.Where(v => v.Compute is not null))
        {
            var ctx = new RuleContext { Slot = v.Compute!.Slot, AllowRandom = false, Function = v.Id };
            _callGraph[v.Id] = [];
            _callPaths[v.Id] = v.Compute.Slot.Path;
            if (v.PerPlayer) DeclareParameter(ctx, "player", null);
            CheckExpr(v.Compute.Node, ctx);
        }

        // A piece's or place's worked-out value sees what it is a value of as 'self'. Two kinds may each have one of a name,
        // so the call graph knows them as kind.name.
        foreach (var (holder, v) in ThingsWorkedOut())
        {
            var name = $"{holder}.{v.Id}";
            var ctx = new RuleContext { Slot = v.Compute!.Slot, AllowRandom = false, Function = name, Holder = holder };
            _callGraph[name] = [];
            _callPaths[name] = v.Compute.Slot.Path;
            DeclareParameter(ctx, "self", null);
            CheckExpr(v.Compute.Node, ctx);
        }

        foreach (var rule in _model.Rules) CheckRule(rule);

        if (_model.Score is { } score)
        {
            var ctx = new RuleContext { Slot = score.Slot, AllowRandom = false };
            ctx.Scopes[0]["player"] = LocalKind.Parameter;
            CheckExpr(score.Node, ctx);
        }

        foreach (var f in _model.Functions)
        {
            var ctx = new RuleContext { Slot = f.Body.Slot, AllowRandom = false, Function = f.Id };
            _callGraph[f.Id] = [];
            _callPaths[f.Id] = f.Body.Slot.Path;
            foreach (var p in f.Params) DeclareParameter(ctx, p, f.Body.Node);
            CheckExpr(f.Body.Node, ctx);
        }

        foreach (var action in _model.Actions)
        {
            var seen = new List<string>();
            foreach (var p in action.Params)
            {
                foreach (var e in p.Expressions)
                {
                    var ctx = new RuleContext { Slot = e.Slot, AllowRandom = false, ActionParams = [.. seen] };
                    foreach (var s in seen) ctx.Scopes[0][s] = LocalKind.Parameter;
                    CheckSlot(e, ctx);
                }
                seen.Add(p.Name);
            }
            foreach (var r in action.Require)
            {
                var ctx = new RuleContext { Slot = r.When.Slot, AllowRandom = false, ActionParams = [.. seen] };
                foreach (var s in seen) ctx.Scopes[0][s] = LocalKind.Parameter;
                CheckExpr(r.When.Node, ctx);
            }
            CheckConfirm(action, seen);
            CheckHoldPlacement(action);
            var effectCtx = new RuleContext { Slot = action.Effect.Slot, AllowRandom = true, ActionParams = [.. seen] };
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
        foreach (var e in _model.Boards.Where(b => b.Look is not null).SelectMany(b => b.Look!.Expressions))
        {
            var ctx = new RuleContext { Slot = e.Slot, AllowRandom = false };
            ctx.Scopes[0]["space"] = LocalKind.Parameter;
            CheckExpr(e.Node, ctx);
        }
        foreach (var e in _model.View.PartLambdas)
        {
            if (e.Node is not LambdaExpr lambda)
            {
                _bag.Error(e.Slot, e.Node, "A part look is a lambda written like s => expression.");
                continue;
            }
            var ctx = new RuleContext { Slot = e.Slot, AllowRandom = false };
            ctx.Scopes[0]["card"] = LocalKind.Parameter;
            ctx.Scopes[0][lambda.Param] = LocalKind.Parameter;
            CheckExpr(lambda.Body, ctx);
        }
        if (_model.View.Status is { } status)
            CheckExpr(status.Node, new RuleContext { Slot = status.Slot, AllowRandom = false });
    }

    /// <summary>The names an event makes available to the rules that react to it (format reference, 13.4).</summary>
    internal static string[] EventNames(string on, bool playerVariable) => on switch
    {
        "moved" => ["piece", "from", "to"],
        "changed" => playerVariable ? ["player", "old", "new"] : ["old", "new"],
        "acted" => ["action"],
        "turn" => ["previous"],
        "timer" => ["timer"],
        RuleDef.Check => ["action"],
        _ => [],
    };

    /// <summary>
    /// The names a <c>changed</c> rule sees (format reference, 21.2): <c>old</c> and <c>new</c>, with <c>thing</c> when it is written
    /// with <c>of</c> and names a property, and <c>player</c> for a player variable.
    /// </summary>
    private string[] ChangeNames(RuleDef rule) => _model.Changes.Of(rule) switch
    {
        ValueTarget v => v.PerPlayer ? ["thing", "player", "old", "new"] : ["thing", "old", "new"],
        WatchTarget { PerPlayer: true } => ["thing", "player", "old", "new"],
        _ => ["old", "new"],
    };

    private void CheckRule(RuleDef rule, bool onPiece = false)
    {
        var names = rule.On == "changed" ? ChangeNames(rule) : EventNames(rule.On, playerVariable: false);
        RuleContext Context(CompiledScript? script, CompiledExpr? expr, bool allowRandom)
        {
            var checkedAction = rule.IsCheck && rule.Action is not null && _model.ActionById.TryGetValue(rule.Action, out var named) ? named : null;
            var ctx = new RuleContext
            {
                Slot = script?.Slot ?? expr!.Slot, AllowRandom = allowRandom,
                ActionParams = checkedAction is null ? null : [.. checkedAction.Params.Select(p => p.Name)],
            };
            foreach (var name in names) ctx.Scopes[0][name] = LocalKind.Parameter;
            if (onPiece) ctx.Scopes[0]["self"] = LocalKind.Parameter;
            return ctx;
        }
        RuleContext Condition(CompiledExpr e)
        {
            var ctx = Context(null, e, allowRandom: false);
            // A check rule that names its action sees that action's parameters too.
            if (rule.IsCheck && rule.Action is not null && _model.ActionById.TryGetValue(rule.Action, out var action))
                foreach (var p in action.Params) ctx.Scopes[0][p.Name] = LocalKind.Parameter;
            return ctx;
        }
        if (_model.Changes.Of(rule) is WatchTarget watched) CheckWatched(rule, watched);
        if (rule.If is { } condition) CheckExpr(condition.Node, Condition(condition));
        if (rule.Do is { } body) CheckScript(body, Context(body, null, allowRandom: true));
    }

    /// <summary>
    /// A watched expression belongs to the game, not to an event: no <c>random</c>, no <c>me</c>, no event names. One that
    /// speaks of <c>player</c> is worked out for each player.
    /// </summary>
    private void CheckWatched(RuleDef rule, WatchTarget watched)
    {
        var expression = watched.Expr;
        var ctx = new RuleContext { Slot = expression.Slot, AllowRandom = false };
        if (watched.PerPlayer) ctx.Scopes[0]["player"] = LocalKind.Parameter;
        CheckExpr(expression.Node, ctx);
        if (Find(expression.Node, "me") is { } me)
            _bag.Error(expression.Slot, me, "'me' cannot be used in a watched value: it is worked out for the game, not for the player who moved. Write 'player' to watch it for each player.");
    }

    /// <summary>True when an expression reads the name (and no lambda of its own gives it another meaning).</summary>
    internal static bool Mentions(Expr e, string name) => Find(e, name) is not null;

    private static RefExpr? Find(Expr e, string name) => e switch
    {
        RefExpr r when r.Name == name => r,
        GetExpr g => Find(g.Target, name),
        BinaryExpr b => Find(b.Left, name) ?? Find(b.Right, name),
        UnaryExpr u => Find(u.Operand, name),
        CondExpr c => Find(c.If, name) ?? Find(c.Then, name) ?? Find(c.Else, name),
        ListExpr l => l.Items.Select(i => Find(i, name)).FirstOrDefault(x => x is not null),
        CallExpr c => c.Args.Select(a => Find(a, name)).FirstOrDefault(x => x is not null),
        LambdaExpr l => l.Param == name ? null : Find(l.Body, name),
        _ => null,
    };

    private void DeclareParameter(RuleContext ctx, string name, Node? at)
    {
        WarnShadow(ctx, name, at);
        ctx.Scopes[^1][name] = LocalKind.Parameter;
    }

    private void WarnShadow(RuleContext ctx, string name, Node? at)
    {
        // An action parameter is only seen by its own action's rules; elsewhere (other actions, functions, derived variables,
        // procedures) nothing is hidden.
        if (_globalNames.TryGetValue(name, out var kind) && kind != BuiltinFunction && (kind != "action parameter" || ctx.ActionParams?.Contains(name) == true))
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
        System.Runtime.CompilerServices.RuntimeHelpers.EnsureSufficientExecutionStack();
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
                CheckDeclaredAssign(a, ctx);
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

    /// <summary>True when some zone or board declares a changeable value of this name (format reference, 21.1).</summary>
    private bool PlaceHasValue(string name) =>
        _model.HasPlaceState && _model.Containers.Any(c => c.Vars.Any(v => v.Id == name));

    private void CheckAssignTarget(AssignStmt a, RuleContext ctx)
    {
        switch (a.Target)
        {
            case RefExpr r:
                if (ctx.TryGet(r.Name, out var kind))
                {
                    if (kind == LocalKind.Parameter) _bag.Error(ctx.Slot, r, $"'{r.Name}' is a parameter and cannot be assigned to.");
                }
                else if (_model.GlobalVarById.TryGetValue(r.Name, out var global) && global.Compute is not null)
                    _bag.Error(ctx.Slot, r, $"'{r.Name}' is a derived variable (it has a 'compute') and cannot be assigned.");
                else if (r.Name is not ("current" or "order") && !_model.GlobalVarById.ContainsKey(r.Name))
                    _bag.Error(ctx.Slot, r, _model.PlayerVarById.ContainsKey(r.Name)
                        ? $"'{r.Name}' is a player variable; write it as player.{r.Name}, for example me.{r.Name}."
                        : $"Cannot assign to '{r.Name}': only local variables, shared variables, 'current' and player variables can be assigned.");
                break;
            case GetExpr g:
                CheckExpr(g.Target, ctx);
                if (g.Prop == "team") break;
                if (OnlyWorkedOut(g.Prop))
                {
                    _bag.Error(ctx.Slot, g, $"'{g.Prop}' is a worked-out value (it has a 'compute') and cannot be assigned.");
                    break;
                }
                if (_model.PlayerVarById.TryGetValue(g.Prop, out var playerVar) && playerVar.Compute is not null)
                    _bag.Error(ctx.Slot, g, $"'{g.Prop}' is a derived variable (it has a 'compute') and cannot be assigned.");
                else if (!_model.PlayerVarById.ContainsKey(g.Prop) && !_model.ComponentSets.Any(set => set.Vars.Any(v => v.Id == g.Prop))
                         && !PlaceHasValue(g.Prop))
                    _bag.Error(ctx.Slot, g, _model.ComponentSets.Any(set => set.Props.Any(p => p.Key == g.Prop) || set.Product.Any(p => p.Key == g.Prop) || (set.PerPlayer && g.Prop == "owner"))
                        ? $"'{g.Prop}' is a fixed property of a piece and cannot be assigned; declare it under the set's \"vars\" to make it changeable."
                        : $"'{g.Prop}' is not a player variable or piece state, so it cannot be assigned.");
                break;
        }
    }

    /// <summary>True when the name is a value of some thing and every declaration of it is worked out.</summary>
    private bool OnlyWorkedOut(string name) =>
        ThingsWorkedOut().Any(x => x.Var.Id == name)
        && !_model.Vars.Concat(_model.ComponentSets.SelectMany(s => s.Vars)).Concat(_model.Containers.SelectMany(c => c.Vars))
            .Any(v => v.Id == name && v.Compute is null);

    private void CheckCommand(DoStmt d, RuleContext ctx)
    {
        if (_model.ProcedureById.TryGetValue(d.Fn, out var procedure))
        {
            if (ctx.Function is not null) _callGraph[ctx.Function].Add(d.Fn);
            if (d.Args.Count != procedure.Params.Count)
                _bag.Error(ctx.Slot, d, $"{d.Fn}() takes {procedure.Params.Count} argument(s) ({string.Join(", ", procedure.Params)}) but {d.Args.Count} were given.");
            foreach (var arg in d.Args)
            {
                if (arg is LambdaExpr) _bag.Error(ctx.Slot, arg, "Procedures do not take lambdas (x => ...).");
                else CheckExpr(arg, ctx);
            }
            return;
        }
        if (d.Fn == "log") _model.WritesLog = true;
        if (!Commands.ByName.TryGetValue(d.Fn, out var spec))
        {
            _bag.Error(ctx.Slot, d, Functions.ByName.ContainsKey(d.Fn) || _model.FunctionById.ContainsKey(d.Fn)
                ? $"'{d.Fn}' is a function that returns a value; it cannot be used as a command."
                : $"Unknown command '{d.Fn}'.");
            return;
        }
        if (!spec.Params.Accepts(d.Args.Count))
            _bag.Error(ctx.Slot, d, $"{d.Fn}() takes {spec.Params.Arity()} argument(s) ({string.Join(", ", spec.Params.Select(p => p.Name))}) but {d.Args.Count} were given.");
        foreach (var arg in d.Args)
        {
            if (arg is LambdaExpr) _bag.Error(ctx.Slot, arg, "Commands do not take lambdas (x => ...).");
            else CheckExpr(arg, ctx);
        }
        if (d.Fn == "create") CheckCreate(d, ctx);
        CheckPieceCommand(d, ctx);
        CheckClockCommand(d, ctx);
        CheckPromptCommand(d, ctx);
        if (d.Fn is "goto" or "enter" && d.Args is [LiteralExpr { Value: string id }] && !_model.PhaseById.ContainsKey(id))
            _bag.Error(ctx.Slot, d, $"{d.Fn}(): there is no phase '{id}'.");
    }

    private void CheckExpr(Expr e, RuleContext ctx)
    {
        System.Runtime.CompilerServices.RuntimeHelpers.EnsureSufficientExecutionStack();
        switch (e)
        {
            case LiteralExpr:
                break;
            case RefExpr r:
                CheckRef(r, ctx);
                break;
            case GetExpr { Target: RefExpr { Name: OptionName } } o when _model.Options.Count > 0 && (ctx.Isolated || !ctx.TryGet(OptionName, out _)):
                if (_model.Options.All(x => x.Id != o.Prop))
                    _bag.Error(ctx.Slot, o, $"There is no option called '{o.Prop}'. The options are: {string.Join(", ", _model.Options.Select(x => x.Id))}.");
                break;
            case GetExpr g:
                CheckExpr(g.Target, ctx);
                if (ctx.Function is null) break;
                var holders = HoldersOf(g.Target, ctx).ToArray();
                // A property read like b.points is not a call to the derived variable when pieces have a property of that name,
                // nor when what it is read off is certainly a piece or a place.
                if (holders.Length == 0 && _model.PlayerVarById.TryGetValue(g.Prop, out var derived) && derived.Compute is not null
                    && !PieceHasProperty(g.Prop))
                    _callGraph[ctx.Function].Add(g.Prop);
                // Only a holder that is certain makes an edge, so same-named values of other things are no cycle. A loop through
                // a piece reached any other way is stopped in play by the limit on nested calls.
                foreach (var (holder, v) in ThingsWorkedOut())
                    if (v.Id == g.Prop && holders.Contains(holder)) _callGraph[ctx.Function].Add($"{holder}.{v.Id}");
                break;
            case BinaryExpr b:
                CheckExpr(b.Left, ctx);
                CheckExpr(b.Right, ctx);
                if (b.Code is BinOp.Eq or BinOp.Ne) CheckDeclaredCompare(b, ctx);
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
        if (ctx.TryGet(name, out _)) return;
        if (name == OptionName && _model.Options.Count > 0)
        {
            _bag.Error(ctx.Slot, r, "'option' stands for the table's settings; name one, for example option." + _model.Options[0].Id + ".");
            return;
        }
        if (ctx.Isolated)
        {
            _bag.Error(ctx.Slot, r, $"'{name}' cannot be used here: a count can only use playerCount and the built-in functions.");
            return;
        }
        if (_model.GlobalVarById.TryGetValue(name, out var variable))
        {
            if (variable.Compute is not null && ctx.Function is not null) _callGraph[ctx.Function].Add(name);
            return;
        }
        if (BuiltinValues.Contains(name)) return;
        if (_model.ContainerById.TryGetValue(name, out var container))
        {
            if (container.PerPlayer)
                _bag.Error(ctx.Slot, r, $"'{name}' is a player {(container is BoardDef ? "board" : "zone")}; say whose, for example me.{name}.");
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
        if (!_model.FunctionById.ContainsKey(c.Fn) && Functions.ByName.TryGetValue(c.Fn, out var spec))
        {
            if (spec.UsesRandom && !ctx.AllowRandom)
                _bag.Error(ctx.Slot, c, "random() cannot be used in a requirement, choice list, view or function, because those must give the same answer every time.");
            if (!spec.Params.Accepts(c.Args.Count))
            {
                _bag.Error(ctx.Slot, c, $"{c.Fn}() takes {spec.Params.Arity()} argument(s) ({string.Join(", ", spec.Params.Select(p => p.Name))}) but {c.Args.Count} were given.");
                foreach (var a in c.Args.Where(a => a is not LambdaExpr)) CheckExpr(a, ctx);
                return;
            }
            for (var i = 0; i < c.Args.Count; i++)
            {
                var arg = c.Args[i];
                var param = spec.Params[Math.Min(i, spec.Params.Length - 1)];
                if (param.IsLambda)
                {
                    if (arg is LambdaExpr lambda) CheckLambda(lambda, ctx, i == 0 ? [] : KindsOf(c.Args[0]));
                    else if (param.Optional && arg is LiteralExpr { Value: null }) { } // an optional test left out, to give one after it
                    else if (param.OrValue) CheckExpr(arg, ctx);
                    else
                    {
                        _bag.Error(ctx.Slot, arg, $"{c.Fn}() needs a lambda for '{param.Name}', written like x => expression.");
                        CheckExpr(arg, ctx);
                    }
                }
                else if (arg is LambdaExpr l)
                    _bag.Error(ctx.Slot, l, $"{c.Fn}() does not take a lambda for '{param.Name}'.");
                else CheckExpr(arg, ctx);
            }
            CheckPieceCall(c, ctx);
            return;
        }

        if (_model.FunctionById.TryGetValue(c.Fn, out var fn) && ctx.Isolated)
        {
            _bag.Error(ctx.Slot, c, $"{c.Fn}() cannot be used here: a count can only use playerCount and the built-in functions.");
            return;
        }
        if (_model.FunctionById.TryGetValue(c.Fn, out fn))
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
            : _model.ProcedureById.ContainsKey(c.Fn)
                ? $"'{c.Fn}' is a procedure; it does not return a value, so call it as a statement ending in ';'."
                : $"Unknown function '{c.Fn}'.");
        foreach (var a in c.Args.Where(a => a is not LambdaExpr)) CheckExpr(a, ctx);
    }

    /// <summary>A parameter's slot: an expression, or (the tests of a route, the amounts of a kind) a lambda written like <c>x =&gt; ...</c>.</summary>
    private void CheckSlot(CompiledExpr e, RuleContext ctx)
    {
        if (e.Node is LambdaExpr lambda) CheckLambda(lambda, ctx);
        else CheckExpr(e.Node, ctx);
    }

    /// <summary>What a name certainly is: <c>self</c>, a named place, a player's place, or a piece of a known type.</summary>
    private IEnumerable<string> HoldersOf(Expr target, RuleContext ctx) => target switch
    {
        RefExpr { Name: "self" } when ctx.Holder is not null => [ctx.Holder],
        RefExpr r when ctx.Kinds.TryGetValue(r.Name, out var kinds) => kinds,
        RefExpr r when !ctx.TryGet(r.Name, out _) && _model.ContainerById.ContainsKey(r.Name) => [r.Name],
        GetExpr g when _model.ContainerById.ContainsKey(g.Prop) => [g.Prop],
        _ => [],
    };

    /// <summary>The piece types in <c>pieces("k")</c>, or in a set filtered to <c>x.kind == "k"</c>; none when the set does not say.</summary>
    private string[] KindsOf(Expr set)
    {
        if (set is CallExpr { Fn: "pieces", Args: [LiteralExpr { Value: string type }] }) return [type];
        if (set is not CallExpr { Fn: "filter", Args: [var from, LambdaExpr test] }) return [];
        return KindIn(test.Body, test.Param) is { } kind
            ? [.. _model.ComponentSets.Where(s => s.Props.Any(p => p.Key == "kind" && p.Value as string == kind)).Select(s => s.Id)]
            : KindsOf(from);
    }

    private static string? KindIn(Expr test, string param) => test switch
    {
        BinaryExpr { Code: BinOp.And } b => KindIn(b.Left, param) ?? KindIn(b.Right, param),
        BinaryExpr { Code: BinOp.Eq, Left: GetExpr { Prop: "kind", Target: RefExpr r }, Right: LiteralExpr { Value: string kind } } when r.Name == param => kind,
        _ => null,
    };

    private void CheckLambda(LambdaExpr lambda, RuleContext ctx, string[]? kinds = null)
    {
        ctx.Push();
        WarnShadow(ctx, lambda.Param, lambda);
        ctx.Scopes[^1][lambda.Param] = LocalKind.Parameter;
        var outer = ctx.Kinds.GetValueOrDefault(lambda.Param);
        if (kinds is { Length: > 0 }) ctx.Kinds[lambda.Param] = kinds; else ctx.Kinds.Remove(lambda.Param);
        CheckExpr(lambda.Body, ctx);
        if (outer is null) ctx.Kinds.Remove(lambda.Param); else ctx.Kinds[lambda.Param] = outer;
        ctx.Pop();
    }

    // ---- recursion ----

    /// <summary>
    /// Functions, derived variables and procedures may not reach themselves, directly or through each other:
    /// there is no recursion in the rule language.
    /// </summary>
    private void CheckCycles()
    {
        foreach (var (name, path) in _callPaths)
        {
            var seen = new HashSet<string>();
            var pending = new Stack<string>(_callGraph.GetValueOrDefault(name) ?? []);
            while (pending.Count > 0)
            {
                var next = pending.Pop();
                if (next == name)
                {
                    _bag.Error(path, $"'{name}' calls itself (directly or through other functions, derived variables or procedures); recursion is not allowed.");
                    break;
                }
                if (!seen.Add(next)) continue;
                foreach (var callee in _callGraph.GetValueOrDefault(next) ?? []) pending.Push(callee);
            }
        }
    }
}
