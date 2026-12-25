namespace Meepliton.Engine;

/// <summary>
/// The line the engine writes for a move that wrote none (format reference, 41.4). Each seat reads only what that seat's own view
/// shows: a chosen thing is named to a player when something they see about it changed in the move and nothing they cannot see now
/// holds it, and where the name of the move is itself the secret they read only that the player chose something.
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
        if (model.PhaseById.TryGetValue(before.Phase, out var phase) && phase.Simultaneous)
        {
            var others = phase.Actions.Count > 1 ? $"{who.Name}: {Something}" : full;
            after.AddLog(new LogLine(others, others == full ? null : new Dictionary<string, string> { [player] = full }));
            return;
        }

        var picks = action.Params.Where(p => p.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order && parameters.ContainsKey(p.Name))
            .SelectMany(p => parameters[p.Name] is List<object?> many ? many : [parameters[p.Name]]).OfType<string>().ToList();
        var move = new Change(model, before, after);

        string For(string viewer)
        {
            var own = viewer == player;
            var sight = new Sighted(move, viewer);
            if (!own && sight.NameIsSecret(phase)) return $"{who.Name}: {Something}";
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
        private readonly HiddenIds _was;
        public readonly HiddenIds Now;
        private readonly List<(Owner Owner, VarDef Var, object? Value)> _seen = [], _unseen = [];

        public Sighted(Change move, string viewer)
        {
            _move = move;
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

        /// <summary>
        /// Which button was pressed is a secret when the phase offers several and the move changed a value this viewer is not shown,
        /// or moved something where they cannot see and nothing they can.
        /// </summary>
        public bool NameIsSecret(PhaseDef phase) =>
            phase.Actions.Count > 1 && (_unseen.Count > 0 || (_move.Places.Count > 0 && _seen.Count == 0 && !_move.Places.Any(Differs)));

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
}
