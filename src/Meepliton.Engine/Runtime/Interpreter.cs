namespace Meepliton.Engine;

/// <summary>
/// Budgeted tree-walking interpreter. Every node costs one step; the wall clock is checked every
/// 1,024 steps. There is no reflection and no way to reach .NET: names resolve only to rule values.
/// </summary>
internal sealed class Interpreter : IRuleEvaluator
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

    public GameModel Model { get; }
    public GameState State { get; }
    public string? Me { get; }
    public bool AllowRandom { get; }

    // ---- statements ----

    public void Execute(IReadOnlyList<Stmt> script, Scope scope)
    {
        foreach (var stmt in script) ExecuteStmt(stmt, scope);
    }

    private void ExecuteStmt(Stmt stmt, Scope scope)
    {
        _budget.Tick();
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
                    Execute(i.Then, new Scope(scope));
                else if (i.Else is not null)
                    Execute(i.Else, new Scope(scope));
                break;
            case ForeachStmt f:
                foreach (var item in AsList(Evaluate(f.In, scope)).ToArray())
                {
                    _budget.Tick();
                    var inner = new Scope(scope);
                    inner.Declare(f.Var, item);
                    Execute(f.Do, inner);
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

    private void Assign(AssignStmt a, Scope scope)
    {
        var value = Evaluate(a.Value, scope);
        switch (a.Target)
        {
            case RefExpr r:
                if (scope.TrySet(r.Name, value)) return;
                if (r.Name != "current") CheckStorable(value);
                if (r.Name == "current")
                {
                    if (value is null) State.Current = null;
                    else if (value is string p && State.PlayerById.ContainsKey(p)) State.Current = p;
                    else throw new RuleException($"'current' must be a player, not {Values.TypeName(value)}.");
                    return;
                }
                if (State.Globals.ContainsKey(r.Name))
                {
                    State.Globals[r.Name] = value;
                    return;
                }
                throw new RuleException($"Cannot assign to '{r.Name}'.");
            case GetExpr g:
                var target = Evaluate(g.Target, scope);
                if (target is string pid && State.PlayerVars.TryGetValue(pid, out var vars) && vars.ContainsKey(g.Prop))
                {
                    vars[g.Prop] = CheckStorable(value);
                    return;
                }
                if (target is string cid && State.Components.TryGetValue(cid, out var piece) && piece.StateDefaults.ContainsKey(g.Prop))
                {
                    State.SetPieceValue(cid, g.Prop, CheckStorable(value));
                    return;
                }
                throw new RuleException($"Cannot assign to '{g.Prop}': only player variables and declared piece state can be assigned.");
            default:
                throw new RuleException("Only a name or a property can be assigned to.");
        }
    }

    private void RunCommand(DoStmt d, Scope scope)
    {
        if (!Commands.ByName.TryGetValue(d.Fn, out var spec))
            throw new RuleException($"Unknown command '{d.Fn}'.");
        if (d.Args.Count < spec.Params.MinArgs() || d.Args.Count > spec.Params.Length)
            throw new RuleException($"{d.Fn}() takes {spec.Params.Length} argument(s), not {d.Args.Count}.");
        var args = new object?[d.Args.Count];
        for (var i = 0; i < args.Length; i++) args[i] = Evaluate(d.Args[i], scope);
        spec.Run(this, args);
    }

    // ---- expressions ----

    public object? Evaluate(Expr expr, Scope scope)
    {
        _budget.Tick();
        switch (expr)
        {
            case LiteralExpr l: return l.Value;
            case RefExpr r: return Resolve(r.Name, scope);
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

    private object? Resolve(string name, Scope scope)
    {
        if (scope.TryGet(name, out var local)) return local;
        switch (name)
        {
            case "me": return Me;
            case "current": return State.Current;
            case "players": return State.Players.Select(p => (object?)p.Id).ToList();
            case "phase": return State.Phase;
        }
        if (State.Globals.TryGetValue(name, out var global)) return global;
        if (Model.ZoneById.TryGetValue(name, out var zone) && !zone.PerPlayer) return new ZoneRef(name);
        if (Model.BoardById.ContainsKey(name)) return new BoardRef(name);
        throw new RuleException($"Unknown name '{name}'.");
    }

    public object? GetProperty(object? target, string prop)
    {
        if (target is string id)
        {
            if (State.PlayerById.TryGetValue(id, out var player))
            {
                switch (prop)
                {
                    case "name": return player.Name;
                    case "seat": return (long)player.Seat;
                    case "team": return Model.Meta.SeatParityTeams ? (long)(player.Seat % 2) : null;
                }
                if (State.PlayerVars[id].TryGetValue(prop, out var v)) return v;
                if (Model.ZoneById.TryGetValue(prop, out var z) && z.PerPlayer)
                    return new ZoneRef(GameState.ZoneKey(prop, id));
                throw new RuleException($"Players have no property '{prop}'.");
            }
            if (State.Components.TryGetValue(id, out var component))
            {
                if (component.Props.TryGetValue(prop, out var value)) return value;
                return component.StateDefaults.ContainsKey(prop) ? State.PieceValue(id, prop) : null;
            }
        }
        if (target is ZoneRef or LinkRef && PlaceProperty(target, prop, out var placeValue)) return placeValue;
        throw new RuleException($"Cannot read '{prop}' of {Values.TypeName(target)}.");
    }

    /// <summary>Space and link properties: <c>id</c>, <c>label</c>, <c>kind</c>, then the declared props.</summary>
    private bool PlaceProperty(object target, string prop, out object? value)
    {
        value = null;
        var key = target is ZoneRef z ? z.Key : ((LinkRef)target).Key;
        if (!Model.PlaceByKey.TryGetValue(key, out var place)) return false;
        var (id, label, kind, props) = place.Space is { } s
            ? (s.Id, s.Label, "space", s.Props)
            : (place.Link!.Id, place.Link.Label, place.Link.Kind, place.Link.Props);
        value = prop switch
        {
            "id" => id,
            "label" => label,
            "kind" => kind,
            _ => props.GetValueOrDefault(prop),
        };
        return true;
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
        switch (b.Operator)
        {
            case "&&":
                if (!Condition(Evaluate(b.Left, scope), "'and'")) return false;
                return Condition(Evaluate(b.Right, scope), "'and'");
            case "||":
                if (Condition(Evaluate(b.Left, scope), "'or'")) return true;
                return Condition(Evaluate(b.Right, scope), "'or'");
        }
        var l = Evaluate(b.Left, scope);
        var r = Evaluate(b.Right, scope);
        switch (b.Operator)
        {
            case "==": return Values.Equal(l, r);
            case "!=": return !Values.Equal(l, r);
            case "<" or "<=" or ">" or ">=":
                int cmp;
                if (l is long x && r is long y) cmp = x.CompareTo(y);
                else if (l is string s && r is string t) cmp = string.CompareOrdinal(s, t);
                else throw new RuleException($"'{b.Operator}' compares two numbers or two texts, not {Values.TypeName(l)} and {Values.TypeName(r)}.");
                return b.Operator switch { "<" => cmp < 0, "<=" => cmp <= 0, ">" => cmp > 0, _ => cmp >= 0 };
            case "+" when l is string || r is string:
                return Values.Str(l) + Values.Str(r);
        }
        if (l is not long a || r is not long c)
            throw new RuleException($"'{b.Operator}' needs two numbers, not {Values.TypeName(l)} and {Values.TypeName(r)}.");
        try
        {
            return b.Operator switch
            {
                "+" => checked(a + c),
                "-" => checked(a - c),
                "*" => checked(a * c),
                "/" => FloorDivide(a, c),
                "%" => EuclideanModulo(a, c),
                _ => throw new RuleException($"Unknown operator '{b.Operator}'."),
            };
        }
        catch (OverflowException)
        {
            throw new RuleException("Number overflow.");
        }
    }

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
        if (Functions.ByName.TryGetValue(call.Fn, out var spec))
        {
            if (call.Args.Count < spec.Params.MinArgs() || call.Args.Count > spec.Params.Length)
                throw new RuleException($"{call.Fn}() takes {spec.Params.Length} argument(s), not {call.Args.Count}.");
            if (spec.UsesRandom && !AllowRandom)
                throw new RuleException("random() cannot be used in a condition, choice list or view.");
            var args = new object?[call.Args.Count];
            for (var i = 0; i < args.Length; i++)
            {
                args[i] = spec.Params[i].IsLambda
                    ? call.Args[i] as LambdaExpr ?? throw new RuleException($"{call.Fn}() needs a lambda (x => ...) for '{spec.Params[i].Name}'.")
                    : Evaluate(call.Args[i], scope);
            }
            return spec.Run(this, args, scope);
        }
        if (Model.FunctionById.TryGetValue(call.Fn, out var fn))
        {
            if (call.Args.Count != fn.Params.Count)
                throw new RuleException($"{call.Fn}() takes {fn.Params.Count} argument(s), not {call.Args.Count}.");
            var inner = new Scope(null);
            for (var i = 0; i < fn.Params.Count; i++) inner.Declare(fn.Params[i], Evaluate(call.Args[i], scope));
            return new Interpreter(Model, State, _budget, Me, allowRandom: false).Evaluate(fn.Body.Node, inner);
        }
        throw new RuleException($"Unknown function '{call.Fn}'.");
    }

    /// <summary>Charges extra steps for built-ins that loop over a list.</summary>
    public void Charge(int units) => _budget.Tick(units);

    /// <summary>Evaluates a lambda body with its parameter bound to <paramref name="arg"/>.</summary>
    public object? CallLambda(LambdaExpr lambda, Scope scope, object? arg)
    {
        var inner = new Scope(scope);
        inner.Declare(lambda.Param, arg);
        return Evaluate(lambda.Body, inner);
    }

    /// <summary>The components of a zone (bottom to top) or the items of a list.</summary>
    public List<object?> AsList(object? v) => Values.AsList(State, v);
}
