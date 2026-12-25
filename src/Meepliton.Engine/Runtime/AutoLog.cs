namespace Meepliton.Engine;

/// <summary>
/// The line the engine writes for a move that wrote none (format reference, 41.4). Each seat reads only what that seat's own view
/// shows. Another player reads the action's name only when every part of what the move changed is visible to them, and, so that
/// nothing is learned by elimination, only where no action of the phase can ever change something they are not shown; otherwise
/// they read only that the player chose something. A chosen thing is further named only when something they see about it changed.
/// </summary>
internal static class AutoLog
{
    private const string Something = "chose something";

    public static void Say(GameModel model, GameState before, GameState after, string player, ActionRequest request, ActionDef action)
    {
        if (!after.PlayerById.TryGetValue(player, out var who)) return;
        var held = request.Type == EvaluationCycle.AnswerAction ? before.Prompts.FirstOrDefault(p => p.Id == request.Params.GetValueOrDefault("prompt") as string)?.Held : null;
        var parameters = held?.Params ?? request.Params;
        var full = $"{who.Name}: {action.Label}";

        // Where everyone chooses at once, only that they chose, and which only to them.
        var phase = model.PhaseById[before.Phase];
        if (phase.Simultaneous)
        {
            var others = phase.Actions.Count > 1 ? $"{who.Name}: {Something}" : full;
            after.AddLog(new LogLine(others, others == full ? null : new Dictionary<string, string> { [player] = full }));
            return;
        }

        var picks = action.Params.Where(p => p.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order && parameters.ContainsKey(p.Name))
            .SelectMany(p => parameters[p.Name] is List<object?> many ? many : [parameters[p.Name]]).OfType<string>().ToList();
        var move = new Change(model, before, after);
        var conceals = Concealment.Phase(model, phase);

        string For(string viewer)
        {
            var own = viewer == player;
            var sight = new Sighted(move, viewer);
            if (!own && (conceals || sight.NameIsSecret(phase))) return $"{who.Name}: {Something}";
            var look = new CardAppearance(model, after, new Budget(EngineLimits.Default), viewer);
            var line = new System.Text.StringBuilder(full);
            int said = 0, withheld = 0;
            foreach (var c in picks)
            {
                if (sight.Now.IsHiddenPiece(c) || (!own && !sight.Shows(c))) { withheld++; continue; }
                var words = Undo.Words(model, after, sight.Now, look, c);
                if (words.StartsWith(who.Name + "'s ", StringComparison.Ordinal)) words = words[(who.Name.Length + 3)..];
                if (words.Length == 0 || said == 6) continue;
                line.Append(said == 0 ? " " : Undo.IsPlace(model, after, c) ? " \u2192 " : ", ").Append(words);
                said++;
            }
            if (said == 0 && withheld > 0) line.Append(" (").Append(Something).Append(')');
            return line.ToString();
        }

        var onlooker = For("");
        var seats = after.Players.Select(p => (p.Id, Line: For(p.Id))).Where(s => s.Line != onlooker).ToDictionary(s => s.Id, s => s.Line);
        after.AddLog(new LogLine(onlooker, seats.Count > 0 ? seats : null));
    }

    /// <summary>True when some other player must not be told which move this was (so a take-back cannot name it either).</summary>
    public static bool NameIsSecret(GameModel model, GameState before, GameState after, string player)
    {
        if (!model.PhaseById.TryGetValue(before.Phase, out var phase)) return false;
        var move = new Change(model, before, after);
        if (Concealment.Phase(model, phase)) return after.Players.Any(p => p.Id != player);
        return after.Players.Select(p => p.Id).Append("").Where(v => v != player).Any(v => new Sighted(move, v).NameIsSecret(phase));
    }

    /// <summary>What a move changed or wrote, whoever is looking: the stored values and the places.</summary>
    private sealed class Change
    {
        public readonly GameModel Model;
        public readonly GameState Before, After;
        public readonly List<(Owner Owner, VarDef Var, object? Value)> Values = [];
        public readonly List<string> Places;

        public Change(GameModel model, GameState before, GameState after)
        {
            (Model, Before, After) = (model, before, after);
            void Look(Owner owner, IEnumerable<VarDef> vars)
            {
                foreach (var v in vars)
                {
                    if (v.Compute is not null) continue;
                    var now = after.Value(model, owner, v.Id);
                    if (after.Written.Contains((owner, v.Id)) || !Meepliton.Engine.Values.Equal(before.Value(model, owner, v.Id), now))
                        Values.Add((owner, v, now));
                }
            }
            Look(Owner.TheGame, model.Vars.Where(v => !v.PerPlayer));
            foreach (var p in after.Players) Look(new Owner(Owner.Player, p.Id), model.Vars.Where(v => v.PerPlayer));
            foreach (var id in before.Pieces.Keys.Union(after.Pieces.Keys))
                if (before.Components.ContainsKey(id) && after.Components.TryGetValue(id, out var piece))
                    Look(new Owner(Owner.Piece, id), model.SetById[piece.Set].Vars);
            foreach (var key in before.PlaceState.Keys.Union(after.PlaceState.Keys).Where(k => after.PlaceOf(model, k) is not null || after.Zones.ContainsKey(k)))
                Look(new Owner(Owner.Place, key), model.PlaceVars(key));
            Places = before.Zones.Keys.Union(after.Zones.Keys)
                .Where(k => !(before.Zones.GetValueOrDefault(k) ?? []).SequenceEqual(after.Zones.GetValueOrDefault(k) ?? [])).ToList();
        }
    }

    /// <summary>The same change as one viewer's two views of it, before and after, would show it.</summary>
    private sealed class Sighted
    {
        private readonly Change _move;
        private readonly string _viewer;
        private readonly HiddenIds _was;
        public readonly HiddenIds Now;
        private readonly List<(Owner Owner, VarDef Var, object? Value)> _seen = [], _unseen = [];

        public Sighted(Change move, string viewer)
        {
            (_move, _viewer) = (move, viewer);
            _was = new HiddenIds(move.Model, move.Before, viewer);
            Now = new HiddenIds(move.Model, move.After, viewer);
            foreach (var v in move.Values) (Now.SeesValue(v.Owner, v.Var) ? _seen : _unseen).Add(v);
        }

        /// <summary>True when the viewer's view of a place (its pieces or its count) is not what it was.</summary>
        private bool Differs(string key)
        {
            var before = _move.Before.Zones.GetValueOrDefault(key) ?? [];
            var after = _move.After.Zones.GetValueOrDefault(key) ?? [];
            if (!before.Where(_was.Sees).SequenceEqual(after.Where(Now.Sees))) return true;
            if (GameState.IsOnKey(key)) return false;
            var (container, owner) = _move.Model.Where(key);
            if (container is null) return false;
            return before.Count != after.Count && Now.SeesCount(container, owner);
        }

        /// <summary>Which button was pressed is a secret when the phase offers several and part of what the move changed is not shown.</summary>
        public bool NameIsSecret(PhaseDef phase) => Offered(phase).Skip(1).Any() && !SeesAll();

        /// <summary>
        /// True when every part of the change is in this viewer's sight: every value written; every piece that moved, was made or
        /// went (what arrived and where, and which place it left); the order of what stayed; and every reveal or hiding.
        /// </summary>
        private bool SeesAll()
        {
            var (model, before, after) = (_move.Model, _move.Before, _move.After);
            if (_unseen.Count > 0) return false;
            foreach (var id in before.Components.Keys.Union(after.Components.Keys))
            {
                var was = before.Location.GetValueOrDefault(id);
                var now = after.Location.GetValueOrDefault(id);
                var moved = was != now;
                if (moved)
                {
                    if (now is null ? !_was.Sees(id) : !Now.Sees(id)) return false;
                    if (was is not null && !_was.Sees(id) && !Counted(was)) return false;
                }
                if (now is null) continue;
                var old = moved ? null : before.Pieces.GetValueOrDefault(id);
                var info = after.Pieces.GetValueOrDefault(id);
                var had = old?.Reveal ?? [];
                var has = info?.Reveal ?? [];
                var lost = had.Except(has).Any() || (info?.Hidden == true && old?.Hidden != true);
                var gained = has.Except(had).ToList();
                if (!lost && gained.Count == 0 && (old?.Hidden == true) == (info?.Hidden == true)) continue;
                if (!Now.Sees(id)) return false;
                if (!after.Players.All(p => has.Contains(p.Id)) && (lost || gained.Any(p => p != _viewer))) return false;
            }
            foreach (var key in _move.Places)
            {
                var was = before.Zones.GetValueOrDefault(key) ?? [];
                var now = after.Zones.GetValueOrDefault(key) ?? [];
                var stayed = now.Where(id => before.Location.GetValueOrDefault(id) == key).ToList();
                if (!stayed.SequenceEqual(was.Where(id => after.Location.GetValueOrDefault(id) == key)) && !now.All(Now.Sees)) return false;
            }
            return true;

            bool Counted(string key) => model.Where(key) is ({ } container, var owner) && Now.SeesCount(container, owner);
        }

        /// <summary>True when the viewer can tell from their own view that this thing was chosen.</summary>
        public bool Shows(string chosen)
        {
            if (_unseen.Any(v => Holds(v.Value, chosen))) return false;
            var named = _seen.Any(v => Holds(v.Value, chosen) || v.Owner.Id == chosen);
            var (model, before, after) = (_move.Model, _move.Before, _move.After);
            if (after.Components.ContainsKey(chosen) || before.Components.ContainsKey(chosen))
                return Now.Sees(chosen) && (named || !_was.Sees(chosen) || before.Location.GetValueOrDefault(chosen) != after.Location.GetValueOrDefault(chosen));
            if (after.PlayerById.ContainsKey(chosen))
                return named || before.Order.Contains(chosen) != after.Order.Contains(chosen)
                    || before.Teams.GetValueOrDefault(chosen) != after.Teams.GetValueOrDefault(chosen)
                    || _move.Places.Any(k => model.Where(k).Owner == chosen && Differs(k));
            return named || (Undo.IsPlace(model, after, chosen) && _move.Places.Contains(chosen) && Differs(chosen));
        }

        private static bool Holds(object? value, string chosen) => value switch
        {
            string s => s == chosen,
            List<object?> list => list.Any(x => Holds(x, chosen)),
            MapValue map => map.Entries.Any(e => Holds(e.Key, chosen) || Holds(e.Value, chosen)),
            _ => false,
        };
    }

    private static IEnumerable<string> Offered(PhaseDef phase) => phase.Actions.Concat(phase.SideList.SelectMany(x => x.Actions)).Distinct();

    /// <summary>
    /// Read from the definition, never from the game in play: can any action of a phase change something that not everyone is
    /// shown? It writes a value that is not public, puts a piece into a place that is not fully public, takes one from a place
    /// whose pieces and count are both concealed, reorders a concealed place, or reveals to fewer than everyone. Names are
    /// followed through locals, parameters, procedures, functions, abilities and the rules for the action being taken.
    /// </summary>
    private static class Concealment
    {
        public static bool Phase(GameModel model, PhaseDef phase)
        {
            var offered = Offered(phase).ToList();
            return offered.Count > 1 && offered.Any(id => model.ActionById.TryGetValue(id, out var action) && Action(model, action));
        }

        private static bool Action(GameModel model, ActionDef action)
        {
            var secret = model.Vars.Concat(model.ComponentSets.SelectMany(s => model.SetById[s.Id].Vars))
                .Concat(model.Containers.SelectMany(c => model.PlaceVars(c.Id)))
                .Concat(model.Boards.SelectMany(b => b.SpaceVars.Concat(b.LinkVars)))
                .Where(v => v.Visibility != "public").Select(v => v.Id).ToHashSet();
            var into = model.Containers.Where(c => c.Visibility != "public").Select(c => c.Id).ToHashSet();
            var outOf = model.Containers.Where(c => c.Visibility != "public" && c.CountVisibility != "public").Select(c => c.Id).ToHashSet();
            var walked = new HashSet<object>();

            // What each local or parameter name may stand for.
            var meant = new Dictionary<string, List<Expr>>();
            void Means(string name, Expr? e)
            {
                if (e is null) return;
                if (!meant.TryGetValue(name, out var all)) meant[name] = all = [];
                all.Add(e);
            }
            foreach (var p in action.Params)
            {
                Means(p.Name, p.From?.Node);
                Means(p.Name, p.Start?.Node);
                Means(p.Name, p.Next?.Node);
            }

            bool Names(Expr? e, HashSet<string> places, HashSet<string> followed) => e switch
            {
                null => false,
                LiteralExpr { Value: string s } => places.Contains(s),
                RefExpr r => places.Contains(r.Name) || (followed.Add(r.Name) && meant.GetValueOrDefault(r.Name)?.ToList().Any(x => Names(x, places, followed)) == true),
                GetExpr g => places.Contains(g.Prop) || Names(g.Target, places, followed),
                BinaryExpr b => Names(b.Left, places, followed) || Names(b.Right, places, followed),
                UnaryExpr u => Names(u.Operand, places, followed),
                CondExpr c => Names(c.Then, places, followed) || Names(c.Else, places, followed),
                ListExpr l => l.Items.Any(x => Names(x, places, followed)),
                LambdaExpr f => Names(f.Body, places, followed),
                CallExpr c => c.Args.Any(x => Names(x, places, followed))
                    || (followed.Add(c.Fn + "()") && model.Functions.FirstOrDefault(f => f.Id == c.Fn) is { } fn && Names(fn.Body.Node, places, followed)),
                _ => false,
            };
            bool At(IReadOnlyList<Expr> args, int i, HashSet<string> places) => places.Count > 0 && i < args.Count && Names(args[i], places, []);

            bool Run(IReadOnlyList<Stmt> script) => script.Any(statement =>
            {
                switch (statement)
                {
                    case VarStmt v: Means(v.Name, v.Value); return false;
                    case AssignStmt a: return secret.Contains(a.Target is GetExpr g ? g.Prop : ((RefExpr)a.Target).Name);
                    case IfStmt i: return Run(i.Then) || (i.Else is { } other && Run(other));
                    case ForeachStmt f: Means(f.Var, f.In); return Run(f.Do);
                    case DoStmt d: return Do(d.Fn, d.Args);
                    default: return false;
                }
            });

            bool Do(string fn, IReadOnlyList<Expr> args) => fn switch
            {
                "move" or "moveAmounts" => At(args, 1, into) || At(args, 0, outOf),
                "create" => At(args, 1, into),
                "destroy" => At(args, 0, outOf),
                "shuffle" => At(args, 0, into),
                "reveal" => args.Count > 1 && args[1] is not RefExpr { Name: "players" },
                "run" => args.Count > 1 && model.ComponentSets
                    .SelectMany(s => (s.Abilities ?? []).Concat((s.Items ?? []).SelectMany(i => i.Abilities)))
                    .Any(a => a.Script is { } script && (args[1] is not LiteralExpr { Value: string named } || named == a.Name) && walked.Add(a) && Run(script.Statements)),
                _ => model.Procedures.FirstOrDefault(p => p.Id == fn) is { } procedure && Call(procedure, args),
            };

            bool Call(ProcedureDef procedure, IReadOnlyList<Expr> args)
            {
                for (var i = 0; i < args.Count && i < procedure.Params.Count; i++)
                    if (args[i] is not RefExpr r || r.Name != procedure.Params[i]) Means(procedure.Params[i], args[i]);
                return walked.Add(procedure) && Run(procedure.Body.Statements);
            }

            return Run(action.Effect.Statements)
                   || model.Rules.Any(r => r.Action == action.Id && !r.IsCheck && r.Do is { } script && Run(script.Statements));
        }
    }
}
