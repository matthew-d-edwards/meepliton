namespace Meepliton.Engine;

/// <summary>
/// Budgeted tree-walking interpreter. Every node costs one step, and steps are the only limit: no clock is read.
/// There is no reflection and no way to reach .NET: names resolve only to rule values.
/// </summary>
internal sealed partial class Interpreter : IRuleEvaluator
{
    private readonly Budget _budget;

    public Interpreter(GameModel model, GameState state, Budget budget, string? me, bool allowRandom)
    {
        Model = model;
        State = state;
        _budget = budget;
        Me = me;
        AllowRandom = allowRandom;
    }

    private Interpreter? _pure;

    /// <summary>The same context with <c>random</c> forbidden: this very interpreter when it already forbids it.</summary>
    private Interpreter Pure => AllowRandom ? _pure ??= new Interpreter(Model, State, _budget, Me, allowRandom: false) : this;

    public bool CanAct(string playerId) => LegalActions.CanAct(Model, State, playerId, _budget);

    public GameModel Model { get; }
    public GameState State { get; }
    public string? Me { get; }
    public bool AllowRandom { get; }

    // ---- statements ----

    /// <summary>Set by <c>stop()</c>: the rest of the ruleset now running is skipped. Its changes are kept.</summary>
    private bool _stopped;

    public void Stop() => _stopped = true;

    /// <summary>
    /// Runs one ruleset (an effect, a rule, setup, a procedure, an ability). A <c>stop()</c> inside it ends here, so a caller
    /// carries on.
    /// </summary>
    /// <summary>With <paramref name="where"/>, a rule error says which of the script's statements it came from.</summary>
    public void Execute(IReadOnlyList<Stmt> script, Scope scope, string? where = null)
    {
        for (var i = 0; i < script.Count && !_stopped; i++)
        {
            try { ExecuteStmt(script[i], scope); }
            catch (RuleException e) when (where is not null && e.GetType() == typeof(RuleException))
            {
                throw new RuleException($"{e.Message} ({where}, line {i + 1})");
            }
        }
        _stopped = false;
    }

    private void Block(IReadOnlyList<Stmt> statements, Scope scope)
    {
        foreach (var stmt in statements)
        {
            ExecuteStmt(stmt, scope);
            if (_stopped) return;
        }
    }

    private void ExecuteStmt(Stmt stmt, Scope scope)
    {
        StackGuard.Check();
        _budget.Tick();
        if (State.IsOver) return; // endGame: nothing after it runs, in this script or its callers
        switch (stmt)
        {
            case VarStmt v:
                scope.Declare(v.Name, Evaluate(v.Value, scope));
                break;
            case AssignStmt a:
                Assign(a, scope);
                break;
            case IfStmt i:
                if (Condition(Evaluate(i.Cond, scope), "if") )
                    Block(i.Then, new Scope(scope));
                else if (i.Else is not null)
                    Block(i.Else, new Scope(scope));
                break;
            case ForeachStmt f:
                foreach (var item in AsList(Evaluate(f.In, scope)).ToArray())
                {
                    _budget.Tick();
                    var inner = new Scope(scope);
                    inner.Declare(f.Var, item);
                    Block(f.Do, inner);
                    if (_stopped) break;
                }
                break;
            case DoStmt d:
                RunCommand(d, scope);
                break;
            default:
                throw new RuleException("Unknown statement.");
        }
    }

    private static object? CheckStorable(object? v)
    {
        if (!Values.IsStorable(v)) throw new RuleException("A zone or board cannot be stored in a game variable; keep it in a local variable instead.");
        return v;
    }

    /// <summary>The value to store for a write to a property: checked against what it was declared to hold.</summary>
    private object? Store(PropertyDecl declaration, object? value) =>
        declaration.IsAny ? CheckStorable(value) : Declared.Accept(declaration, value, State, Model);

    /// <summary>Whose values a rule value can hold: a player, a piece or a place. Null for anything else.</summary>
    private Owner? OwnerOf(object? target) => target switch
    {
        string id when State.PlayerById.ContainsKey(id) => new Owner(Owner.Player, id),
        string id when State.Components.ContainsKey(id) => new Owner(Owner.Piece, id),
        ZoneRef z => new Owner(Owner.Place, z.Key),
        LinkRef l => new Owner(Owner.Place, l.Key),
        _ => null,
    };

    /// <summary>
    /// When set, the rules run to draw the table for this viewer (a look): a value or a count the viewer is not shown reads as
    /// nothing, so a look cannot give away what the view itself withholds (format reference, 33.2).
    /// </summary>
    public HiddenIds? Viewer { get; init; }

    /// <summary>
    /// The one read of a value, whoever owns it: a stored place's key becomes the place again, a value the viewer is not shown
    /// reads as nothing in a look, and a value the acting player is not shown is noted (see <see cref="HiddenWatch"/>).
    /// </summary>
    private object? Read(Owner owner, string name, object? stored)
    {
        if (!Model.HasPlaceDecls && !Model.HasHidden) return stored;
        if (Model.Var(State, owner, name) is not { } v) return stored;
        if (v.Visibility != "public")
        {
            if (Viewer is { } sight && !sight.SeesValue(owner, v)) { _unseen = true; return null; }
            if (State.Watch is { Read: false } watch) watch.NoteValue(v.Visibility, Model.PlayerOf(State, owner));
        }
        return Model.HasPlaceDecls ? Declared.Read(v.Declaration, stored, State, Model) : stored;
    }

    /// <summary>True when a look asks how many pieces a place holds and its viewer is not told: they count only the pieces they see.</summary>
    private bool CountHidden(ZoneRef place)
    {
        if (!Model.HasHidden) return false;
        var (container, owner) = Model.Where(place.Key);
        if (container is null || container.CountVisibility == "public") return false;
        if (State.Watch is { Read: false } watch) watch.NoteValue(container.CountVisibility, owner);
        if (Viewer is not { } sight || sight.SeesCount(container, owner)) return false;
        return _unseen = true;
    }

    private void Assign(AssignStmt a, Scope scope)
    {
        // Whose property is asked first: on nothing, nothing is set, so there is nothing to work out (format reference, 38).
        object? held = null;
        if (a.Target is GetExpr of && (held = Evaluate(of.Target, scope)) is null) return;
        var value = Evaluate(a.Value, scope);
        switch (a.Target)
        {
            case RefExpr r:
                if (scope.TrySet(r.Name, value)) return;
                switch (r.Name)
                {
                    case "current":
                        if (value is null) State.SetCurrent(null);
                        else if (value is string p && State.PlayerById.ContainsKey(p)) State.SetCurrent(p);
                        else throw new RuleException($"'current' must be a player, not {Values.TypeName(value)}.");
                        // Saying who is next replaces a pending end of turn, also when it names the player already current.
                        State.Finishing = null;
                        State.TurnGiven = true;
                        return;
                    case "order":
                        State.Order = PlayersOf(value, "order");
                        return;
                }
                if (State.Globals.ContainsKey(r.Name))
                {
                    State.SetValue(Model, Owner.TheGame, r.Name, Store(Model.GlobalVarById[r.Name].Declaration, value));
                    return;
                }
                throw new RuleException(Model.GlobalVarById.TryGetValue(r.Name, out var derived) && derived.Compute is not null
                    ? $"'{r.Name}' is a derived variable (it has a 'compute') and cannot be assigned."
                    : $"Cannot assign to '{r.Name}'.");
            case GetExpr g:
                var target = held!;
                if (target is string pid && State.PlayerById.ContainsKey(pid))
                {
                    if (g.Prop == "team")
                    {
                        State.Teams[pid] = value as long? ?? (value is null ? null : throw new RuleException($"A team must be a number or nothing, not {Values.TypeName(value)}."));
                        return;
                    }
                }
                if (OwnerOf(target) is { } owner)
                {
                    if (target is LinkRef && Model.HasPlaceState && State.PlaceOf(Model, owner.Id) is null) throw new RuleException("That link is no longer on the board.");
                    if (Model.Var(State, owner, g.Prop) is { Compute: null } declared)
                    {
                        State.SetValue(Model, owner, g.Prop, Store(declared.Declaration, value));
                        return;
                    }
                    if (owner.Kind == Owner.Place && Model.HasPlaceState && Model.PlaceVars(owner.Id).Count > 0)
                        throw new RuleException($"Cannot assign to '{g.Prop}': this {(target is LinkRef ? "link" : "place")} has no changeable value of that name; declare it under 'vars'.");
                }
                throw new RuleException($"Cannot assign to '{g.Prop}': only player variables, 'team' and declared piece state can be assigned.");
            default:
                throw new RuleException("Only a name or a property can be assigned to.");
        }
    }

    /// <summary>A list of distinct players, as ids.</summary>
    internal List<string> PlayersOf(object? value, string what)
    {
        if (value is not List<object?> list) throw new RuleException($"{what} must be a list of players, not {Values.TypeName(value)}.");
        var ids = new List<string>();
        foreach (var item in list)
        {
            if (item is not string id || !State.PlayerById.ContainsKey(id)) throw new RuleException($"{what} must hold only players.");
            if (ids.Contains(id)) throw new RuleException($"{what} lists a player twice.");
            ids.Add(id);
        }
        return ids;
    }

    private void RunCommand(DoStmt d, Scope scope)
    {
        if (Model.ProcedureById.TryGetValue(d.Fn, out var procedure))
        {
            CallProcedure(procedure, d, scope);
            return;
        }
        if (!Commands.ByName.TryGetValue(d.Fn, out var spec))
            throw new RuleException($"Unknown command '{d.Fn}'.");
        if (!spec.Params.Accepts(d.Args.Count))
            throw new RuleException($"{d.Fn}() takes {spec.Params.Arity()} argument(s), not {d.Args.Count}.");
        var args = new object?[d.Args.Count];
        for (var i = 0; i < args.Length; i++) args[i] = Evaluate(d.Args[i], scope);
        spec.Run(this, args);
    }

    private void CallProcedure(ProcedureDef procedure, DoStmt call, Scope scope)
    {
        if (call.Args.Count != procedure.Params.Count)
            throw new RuleException($"{call.Fn}() takes {procedure.Params.Count} argument(s), not {call.Args.Count}.");
        var inner = new Scope(null);
        for (var i = 0; i < procedure.Params.Count; i++) inner.Declare(procedure.Params[i], Evaluate(call.Args[i], scope));
        _budget.EnterCall();
        try
        {
            Execute(procedure.Body.Statements, inner);
        }
        finally
        {
            _budget.ExitCall();
        }
    }

    // ---- expressions ----

    public object? Evaluate(Expr expr, Scope scope)
    {
        var value = EvaluateNode(expr, scope);
        // A piece the acting player cannot see, held as a value: the script is looking at it (see HiddenWatch).
        if (State.Watch is { Read: false } watch)
        {
            if (value is string text) watch.Note(text);
            else if (expr is CallExpr && value is List<object?> list) watch.Note(list);
        }
        return value;
    }

    private object? EvaluateNode(Expr expr, Scope scope)
    {
        StackGuard.Check();
        _budget.Tick();
        switch (expr)
        {
            case LiteralExpr l: return l.Value;
            case RefExpr r:
                if (r.Fixed is { } constant && !scope.TryGet(r.Name, out _)) return constant;
                return Resolve(r, scope);
            case GetExpr g: return GetProperty(Evaluate(g.Target, scope), g.Prop);
            case BinaryExpr b: return EvaluateBinary(b, scope);
            case UnaryExpr u: return EvaluateUnary(u, scope);
            case CondExpr c:
                return Condition(Evaluate(c.If, scope), "?:") ? Evaluate(c.Then, scope) : Evaluate(c.Else, scope);
            case ListExpr l:
                var items = new List<object?>(l.Items.Count);
                foreach (var item in l.Items) items.Add(Evaluate(item, scope));
                return items;
            case CallExpr c: return Call(c, scope);
            default:
                throw new RuleException("A lambda (x => ...) is only allowed as a function argument.");
        }
    }

    private object? Resolve(RefExpr reference, Scope scope)
    {
        var name = reference.Name;
        if (scope.TryGet(name, out var local)) return local;
        switch (name)
        {
            case "me": return Me;
            case "actor": return State.Actor;
            case "current": return State.Current;
            case "players": return State.Players.Select(p => (object?)p.Id).ToList();
            case "phase": return State.Phase;
            case "order": return State.Order.Select(id => (object?)id).ToList();
            case "option" when Model.Options.Count > 0: return Model.OptionValues;
        }
        if (State.Globals.TryGetValue(name, out var global)) return Read(Owner.TheGame, name, global);
        if (Model.GlobalVarById.TryGetValue(name, out var derived) && derived.Compute is not null) return WorkedOut(derived, Owner.TheGame, null);
        if (Model.ContainerById.TryGetValue(name, out var container) && !container.PerPlayer) return reference.Fixed = ContainerValue(container, null);
        throw new RuleException($"Unknown name '{name}'.");
    }

    public object? GetProperty(object? target, string prop)
    {
        if (target is null) return null; // a piece or space that is not there has no values (format reference, 38)
        if (target is OptionBag options) return options.Get(prop);
        if (target is MapValue map) return map.Get(prop);
        if (target is string id)
        {
            if (State.Components.TryGetValue(id, out var component) || State.Gone.TryGetValue(id, out component))
            {
                State.Watch?.Note(id);
                if (Unseen(id)) return null; // in a look, a piece its viewer is not shown says nothing about itself
                if (component.Props.TryGetValue(prop, out var value)) return value;
                if (component.StateDefaults.ContainsKey(prop)) return Read(new Owner(Owner.Piece, id), prop, State.Value(Model, new Owner(Owner.Piece, id), prop));
                if (Worked(Model.SetById[component.Set].Vars, prop) is { } own) return WorkedOut(own, new Owner(Owner.Piece, id), id);
                return prop == "index" ? (long)component.Index : null;   // a property the designer declares wins over the built-in index
            }
            if (State.PlayerById.TryGetValue(id, out var player))
            {
                switch (prop)
                {
                    case "name": return player.Name;
                    case "seat": return (long)player.Seat;
                    case "team": return State.Teams[id];
                }
                if (State.PlayerVars[id].TryGetValue(prop, out var v)) return Read(new Owner(Owner.Player, id), prop, v);
                if (Model.PlayerVarById.TryGetValue(prop, out var derived) && derived.Compute is not null) return WorkedOut(derived, new Owner(Owner.Player, id), id);
                if (Model.ContainerById.TryGetValue(prop, out var own) && own.PerPlayer) return ContainerValue(own, id);
                throw new RuleException($"Players have no property '{prop}'.");
            }
        }
        if (target is ZoneRef or LinkRef && PlaceProperty(target, prop, out var placeValue)) return placeValue;
        throw new RuleException($"Cannot read '{prop}' of {Values.TypeName(target)}.");
    }

    /// <summary>What a container's name stands for in a rule: a zone is its one place, a board is the board. One player's copy when it has an owner.</summary>
    private static object ContainerValue(PlaceContainer container, string? owner) =>
        container is BoardDef ? new BoardRef(PlaceContainer.KeyOf(container.Id, owner)) : new ZoneRef(PlaceContainer.KeyOf(container.Id, owner));

    private static VarDef? Worked(IReadOnlyList<VarDef> vars, string name)
    {
        foreach (var v in vars)
            if (v.Compute is not null && v.Id == name) return v;
        return null;
    }

    /// <summary>What a look gives for a worked-out value whose working met something its viewer is not shown.</summary>
    private const string Unknown = "?";

    /// <summary>True once a look has met something its viewer is not shown: each worked-out value asks it of its own working.</summary>
    private bool _unseen;

    /// <summary>
    /// A worked-out value is evaluated like a function: it sees only globals, zones and built-ins, and what it is a value of
    /// (<c>player</c> for a player's, <c>self</c> for a piece's or a place's). In a look, one its viewer is not shown reads as
    /// nothing, like a stored value; one whose working met something they are not shown is <c>"?"</c>, never a total of the
    /// part they do see (33.2).
    /// </summary>
    public object? WorkedOut(VarDef variable, Owner owner, object? self)
    {
        var scope = new Scope(null);
        if (variable.PerPlayer) scope.Declare("player", self);
        else if (self is not null) scope.Declare("self", self);
        if (Viewer is not { } sight) return EvaluateIsolated(variable.Compute!.Node, scope);
        if (!sight.SeesValue(owner, variable)) { _unseen = true; return null; }
        // Nothing changes while a table is looked at, so a look works each one out once (every card may ask about one pile).
        if ((_derived ??= []).TryGetValue((variable, owner), out var known))
        {
            _unseen |= known is Unknown;
            return known;
        }
        var before = _unseen;
        _unseen = false;
        try
        {
            object? value;
            try { value = EvaluateIsolated(variable.Compute!.Node, scope); }
            catch (RuleException) when (_unseen) { value = Unknown; }
            if (_unseen) value = Unknown;
            _derived[(variable, owner)] = value;
            return value;
        }
        finally
        {
            _unseen |= before;
        }
    }

    private Dictionary<(VarDef, Owner), object?>? _derived;

    private object? EvaluateIsolated(Expr body, Scope inner)
    {
        _budget.EnterCall();
        try
        {
            return Pure.Evaluate(body, inner);
        }
        finally
        {
            _budget.ExitCall();
        }
    }

    /// <summary>
    /// Space and link properties: <c>id</c>, <c>label</c>, <c>kind</c>, then the declared props. An ordinary zone answers
    /// <c>id</c>, <c>label</c> and <c>kind</c> ("zone") too, and the place on a piece answers its piece's id with kind "piece",
    /// so a rule can ask what kind of place a piece moved to.
    /// </summary>
    private bool PlaceProperty(object target, string prop, out object? value)
    {
        value = null;
        var key = target is ZoneRef z ? z.Key : ((LinkRef)target).Key;
        string id, kind;
        string? label;
        IReadOnlyDictionary<string, object?>? props = null;
        if (GameState.IsOnKey(key))
            (id, label, kind) = (key[GameState.OnPrefix.Length..], null, "piece");
        else if (State.PlaceOf(Model, key) is { } place)
        {
            (id, label, kind, props) = place.Space is { } s
                ? (s.Id, s.Label, "space", s.Props)
                : (place.Link!.Id, place.Link.Label, place.Link.Kind, place.Link.Props);
        }
        else
        {
            if (Model.Where(key).Container is not ZoneDef zone) return false;
            (id, label, kind) = (zone.Id, zone.Label, "zone");
        }
        value = prop switch
        {
            "id" => id,
            "label" => label,
            "kind" => kind,
            _ => props is not null && props.TryGetValue(prop, out var fixedValue) ? fixedValue
                : ChangeableValue(target, key, prop) ?? (prop == "board" && props is not null ? new BoardRef(State.PlaceOf(Model, key)!.Board.Key) : null),
        };
        return true;
    }

    /// <summary>
    /// A value of a place (format reference, 33.1). <c>market.state</c> is the place itself, so <c>market.state.open</c> reads
    /// the same as <c>market.open</c>. Anything the place does not declare reads as nothing.
    /// </summary>
    private object? ChangeableValue(object target, string key, string prop)
    {
        if (!Model.HasPlaceState) return null;
        var vars = Model.PlaceVars(key);
        if (vars.Count == 0) return null;
        if (!vars.Any(v => v.Id == prop)) return prop == "state" ? target : null;
        var owner = new Owner(Owner.Place, key);
        if (Worked(vars, prop) is { } worked) return WorkedOut(worked, owner, target);
        return Read(owner, prop, State.Value(Model, owner, prop));
    }

    private static bool Condition(object? v, string where) =>
        v as bool? ?? throw new RuleException($"A condition in {where} must be true or false, not {Values.TypeName(v)}.");

    private object? EvaluateUnary(UnaryExpr u, Scope scope)
    {
        var v = Evaluate(u.Operand, scope);
        if (u.Operator == "!")
            return v as bool? is { } b ? !b : throw new RuleException($"'not' needs a true/false value, not {Values.TypeName(v)}.");
        if (v is long n)
            return n == long.MinValue ? throw new RuleException("Number overflow.") : -n;
        throw new RuleException($"'-' needs a number, not {Values.TypeName(v)}.");
    }

    private object? EvaluateBinary(BinaryExpr b, Scope scope)
    {
        switch (b.Code)
        {
            case BinOp.And:
                if (!Condition(Evaluate(b.Left, scope), "'and'")) return False;
                return Condition(Evaluate(b.Right, scope), "'and'") ? True : False;
            case BinOp.Or:
                if (Condition(Evaluate(b.Left, scope), "'or'")) return True;
                return Condition(Evaluate(b.Right, scope), "'or'") ? True : False;
        }
        var l = Evaluate(b.Left, scope);
        var r = Evaluate(b.Right, scope);
        switch (b.Code)
        {
            case BinOp.Eq: return Values.Equal(l, r) ? True : False;
            case BinOp.Ne: return Values.Equal(l, r) ? False : True;
            case BinOp.Lt or BinOp.Le or BinOp.Gt or BinOp.Ge:
                if (l is null || r is null) return False; // nothing is neither more nor less than anything
                int cmp;
                if (l is long x && r is long y) cmp = x.CompareTo(y);
                else if (l is string s && r is string t) cmp = string.CompareOrdinal(s, t);
                else throw new RuleException($"'{b.Operator}' compares two numbers or two texts, not {Values.TypeName(l)} and {Values.TypeName(r)}.");
                return b.Code switch { BinOp.Lt => cmp < 0, BinOp.Le => cmp <= 0, BinOp.Gt => cmp > 0, _ => cmp >= 0 } ? True : False;
            case BinOp.Add when l is string || r is string:
                return Values.Str(l) + Values.Str(r);
        }
        if (l is not long a || r is not long c)
            throw new RuleException($"'{b.Operator}' needs two numbers, not {Values.TypeName(l)} and {Values.TypeName(r)}.");
        try
        {
            return b.Code switch
            {
                BinOp.Add => checked(a + c),
                BinOp.Sub => checked(a - c),
                BinOp.Mul => checked(a * c),
                BinOp.Div => FloorDivide(a, c),
                BinOp.Mod => EuclideanModulo(a, c),
                _ => throw new RuleException($"Unknown operator '{b.Operator}'."),
            };
        }
        catch (OverflowException)
        {
            throw new RuleException("Number overflow.");
        }
    }

    // Boxed once: comparing and combining true/false is the commonest thing rules do.
    private static readonly object True = true, False = false;

    internal static long FloorDivide(long a, long b)
    {
        if (b == 0) throw new RuleException("Division by zero.");
        if (a == long.MinValue && b == -1) throw new RuleException("Number overflow.");
        var q = a / b;
        if (a % b != 0 && (a < 0) != (b < 0)) q--;
        return q;
    }

    internal static long EuclideanModulo(long a, long b)
    {
        if (b == 0) throw new RuleException("Division by zero.");
        if (b == -1) return 0;
        var r = a % b;
        return r < 0 ? r + Math.Abs(b) : r;
    }

    // ---- calls ----

    private object? Call(CallExpr call, Scope scope)
    {
        // A function the designer wrote wins over a built-in of the same name. What a name stands for never changes for a
        // given definition, so it is looked up once and remembered on the node.
        var target = call.Target ??= Model.FunctionById.TryGetValue(call.Fn, out var written) ? written
            : Functions.ByName.TryGetValue(call.Fn, out var builtin) ? builtin : null;
        switch (target)
        {
            case FunctionSpec spec:
                if (call.Args.Count == 1 && spec.Name is "next" or "prev" && TryCycle(spec.Name == "next" ? 1 : -1, call.Args[0], scope, out var cycled)) return cycled;
                if (!spec.Params.Accepts(call.Args.Count))
                    throw new RuleException($"{call.Fn}() takes {spec.Params.Arity()} argument(s), not {call.Args.Count}.");
                if (spec.UsesRandom && !AllowRandom)
                    throw new RuleException("random() cannot be used in a condition, choice list or view.");
                var args = new object?[call.Args.Count];
                for (var i = 0; i < args.Length; i++)
                {
                    args[i] = i < spec.Params.Length && spec.Params[i].IsLambda
                        ? spec.Params[i].Optional && call.Args[i] is LiteralExpr { Value: null } ? null
                        : spec.Params[i].OrValue && call.Args[i] is not LambdaExpr ? Evaluate(call.Args[i], scope)
                        : call.Args[i] as LambdaExpr ?? throw new RuleException($"{call.Fn}() needs a lambda (x => ...) for '{spec.Params[i].Name}'.")
                        : Evaluate(call.Args[i], scope);
                }
                return spec.Run(this, args, scope);
            case FunctionDef fn:
                if (call.Args.Count != fn.Params.Count)
                    throw new RuleException($"{call.Fn}() takes {fn.Params.Count} argument(s), not {call.Args.Count}.");
                var inner = new Scope(null);
                for (var i = 0; i < fn.Params.Count; i++) inner.Declare(fn.Params[i], Evaluate(call.Args[i], scope));
                return EvaluateIsolated(fn.Body.Node, inner);
            default:
                throw new RuleException($"Unknown function '{call.Fn}'.");
        }
    }

    /// <summary>True for a declared property whose values can be stepped through: a choice, or a number with both ends.</summary>
    private static bool CanCycle(PropertyDecl d) => d is { Declared: true } && (d.Type == "choice" || d is { Type: "number", Min: not null, Max: not null });

    /// <summary>
    /// <c>next(x)</c> / <c>prev(x)</c> where <c>x</c> is a declared choice or bounded number: the following (or preceding) value,
    /// wrapping around. Anything else is left to the built-in, which steps through players.
    /// </summary>
    private bool TryCycle(int step, Expr arg, Scope scope, out object? result)
    {
        result = null;
        PropertyDecl? decl;
        object? current;
        switch (arg)
        {
            case RefExpr r when !scope.TryGet(r.Name, out _):
                if (!Model.GlobalVarById.TryGetValue(r.Name, out var global) || !CanCycle(global.Declaration)) return false;
                decl = global.Declaration;
                current = Evaluate(arg, scope);
                break;
            case GetExpr g when Model.DeclsByName.TryGetValue(g.Prop, out var candidates) && candidates.Any(CanCycle):
                var target = Evaluate(g.Target, scope);
                decl = OwnerOf(target) is { } owner ? Model.Var(State, owner, g.Prop)?.Declaration : null;
                if (decl is null || !CanCycle(decl)) return false;
                current = GetProperty(target, g.Prop);
                break;
            default:
                return false;
        }
        result = Cycle(decl, current, step);
        return true;
    }

    private static object? Cycle(PropertyDecl d, object? current, int direction)
    {
        if (d.Type == "choice")
        {
            var values = d.Values!;
            var at = -1;
            for (var i = 0; i < values.Count; i++) if (PropertyDecl.Values_Equal(values[i], current)) at = i;
            if (at < 0) throw new RuleException($"'{d.Name}' does not hold one of its values ({PropertyDecl.Show(current)}), so it has no next or previous.");
            return values[((at + direction) % values.Count + values.Count) % values.Count];
        }
        if (current is not long n) throw new RuleException($"'{d.Name}' is not a number, so it has no next or previous.");
        var (min, max, step) = (d.Min!.Value, d.Max!.Value, d.Step ?? 1);
        var moved = direction > 0 ? n + step : n - step;
        return moved > max ? min : moved < min ? max : moved;
    }

    /// <summary>The limits this action runs under.</summary>
    public EngineLimits Limits => _budget.Limits;

    /// <summary>Charges extra steps for built-ins that loop over a list.</summary>
    public void Charge(int units) => _budget.Tick(units);

    /// <summary>
    /// A lambda ready to be called once per item of a list. Its scope is made once and reused: a lambda cannot outlive the
    /// built-in function it was written for, so nothing can keep hold of the scope.
    /// </summary>
    public sealed class LambdaCall(Interpreter it, LambdaExpr lambda, Scope scope)
    {
        private readonly Scope _inner = new(scope);

        public object? Invoke(object? arg)
        {
            _inner.Declare(lambda.Param, arg);
            return it.Evaluate(lambda.Body, _inner);
        }
    }

    /// <summary>Prepares a lambda for repeated calls (see <see cref="LambdaCall"/>).</summary>
    public LambdaCall Prepare(LambdaExpr lambda, Scope scope) => new(this, lambda, scope);

    /// <summary>Evaluates a lambda body with its parameter bound to <paramref name="arg"/>.</summary>
    public object? CallLambda(LambdaExpr lambda, Scope scope, object? arg)
    {
        var inner = new Scope(scope);
        inner.Declare(lambda.Param, arg);
        return Evaluate(lambda.Body, inner);
    }

    /// <summary>
    /// The pieces of a place, bottom to top, as this evaluation may know them: all of them for a rule, and in a look only those
    /// its viewer sees, whatever the place's counts say (format reference, 33.2). So nothing worked out for a viewer can depend
    /// on a piece they are not shown.
    /// </summary>
    public IReadOnlyList<string> PiecesOf(string key)
    {
        var pieces = State.Zone(key);
        if (Viewer is not { } sight || pieces.TrueForAll(sight.Sees)) return pieces;
        _unseen = true;
        return [.. pieces.Where(sight.Sees)];
    }

    /// <summary>True in a look for a piece its viewer is not shown: it reads as nothing.</summary>
    public bool Unseen(string piece)
    {
        if (Viewer is not { } sight || sight.Sees(piece)) return false;
        return _unseen = true;
    }

    /// <summary>The components of a zone (bottom to top) or the items of a list.</summary>
    public List<object?> AsList(object? v) =>
        v is null ? [] // a place that is not there holds nothing
        : v is ZoneRef z && Viewer is not null ? [.. PiecesOf(z.Key)]
        : v is BoardRef on && State.BoardAt(Model, on.Key) is { } b // a board is every piece on it: its spaces', then its links'
            ? [.. b.Spaces.Select(b.KeyOf).Concat(b.Links.Where(b.IsPlace).Select(b.KeyOf)).SelectMany(key => AsList(new ZoneRef(key)))]
        : Values.AsList(State, v);

    /// <summary>How many items a list or zone holds, without copying a zone's pieces. A viewer who is told the count of a place gets it, though they may not see every piece.</summary>
    public int CountOf(object? v) => v is ZoneRef z && !CountHidden(z) ? State.Zone(z.Key).Count : AsList(v).Count;

    /// <summary>The first or last item of a list or zone (nothing when empty), without copying a zone's pieces.</summary>
    public object? EndOf(object? v, bool last)
    {
        if (v is ZoneRef z)
        {
            var pieces = PiecesOf(z.Key);
            return pieces.Count == 0 ? null : last ? pieces[^1] : pieces[0];
        }
        var list = AsList(v);
        return list.Count == 0 ? null : last ? list[^1] : list[0];
    }
}
