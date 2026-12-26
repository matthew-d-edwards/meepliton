namespace Meepliton.Engine;

/// <summary>Plays games with random bots to find dead ends, limit hits and rule errors.</summary>
internal static class Simulator
{
    public const int MaxActionsPerGame = 5_000;

    /// <summary>Where the virtual clock starts: 2030-01-01 UTC. Simulated games never look at the real time.</summary>
    private static readonly DateTimeOffset ClockStart = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>A bot's action takes between 1 and this many virtual seconds, drawn at random, while any clock is running.</summary>
    private const int MaxSecondsPerAction = 8;

    /// <summary>
    /// Side moves (format reference, 31.6): while a player whose turn it is can move, a bot takes a side move one time in this many,
    /// and never more than <see cref="MaxSideRun"/> in a row, so offers and counter-offers cannot go round for ever.
    /// </summary>
    private const int SideOdds = 4;

    private const int MaxSideRun = 3;

    /// <summary>The most lines kept of the first game's whole log.</summary>
    private const int MaxWholeLog = 5_000;

    public static SimulationReport Run(CompiledGame game, int playerCount, int games, ulong seed, EngineLimits limits, CancellationToken ct)
    {
        var model = game.Model;
        if (playerCount < model.Meta.MinPlayers || playerCount > model.Meta.MaxPlayers)
            throw new ArgumentException($"{model.Meta.Name} needs {model.Meta.MinPlayers}-{model.Meta.MaxPlayers} players, not {playerCount}.", nameof(playerCount));

        var players = Enumerable.Range(0, playerCount).Select(i => new EnginePlayer($"p{i + 1}", $"Player {i + 1}", i)).ToList();
        var bot = new SplitMix(seed);
        var errors = new List<string>();
        var wins = new int[playerCount];
        int completed = 0, deadEnds = 0, limitHits = 0, draws = 0, listingCuts = 0, searchCuts = 0;
        long totalActions = 0;
        IReadOnlyList<string> sampleLog = [];
        List<string> firstGame = [];
        var endReasons = new SortedDictionary<string, int>(StringComparer.Ordinal);

        void Note(string message)
        {
            if (!errors.Contains(message) && errors.Count < 20) errors.Add(message);
        }

        bool Tick(ref GameState current, string player, DateTimeOffset at)
        {
            var outcome = GameRunner.Apply(game, current, player, new ActionRequest(EvaluationCycle.TickAction, new Dictionary<string, object?>()), limits, at);
            if (outcome.State is null)
            {
                Note(outcome.Rejection ?? "A clock check was rejected.");
                if (outcome.LimitHit) limitHits++;
                return false;
            }
            current = outcome.State;
            return true;
        }

        for (var g = 0; g < games; g++)
        {
            ct.ThrowIfCancellationRequested();
            GameState state;
            var clock = ClockStart;
            try
            {
                state = GameRunner.Create(game, players, bot.Next(), limits, clock);
            }
            catch (InvalidOperationException e)
            {
                Note(e.Message);
                if (e.InnerException is RuleLimitException) limitHits++;
                if (e.InnerException is StuckException) deadEnds++;
                continue;
            }

            var actions = 0;
            var sideRun = 0; // side moves taken since the last move that was not one
            var aborted = false;
            var whole = g == 0 ? firstGame : null; // the whole log of the first game, not just the last 50 lines
            var seen = 0L;
            void Capture(GameState s)
            {
                if (whole is null || whole.Count >= MaxWholeLog) return;
                var fresh = (int)Math.Min(s.LogTotal - seen, s.Log.Count);
                whole.AddRange(s.Log.Skip(s.Log.Count - fresh).Select(l => l.Text).OfType<string>());
                seen = s.LogTotal;
            }
            while (!state.IsOver)
            {
                Capture(state);
                // Virtual time: while a clock is running each action takes a few seconds, and when something has run out the
                // first player "sends" the clock check, like a client would. Games without clocks never draw from the bots.
                if (state.NextDue is not null)
                {
                    clock = clock.AddSeconds(1 + (long)bot.Below(MaxSecondsPerAction));
                    if (state.NextDue <= clock.ToUnixTimeMilliseconds())
                    {
                        if (!Tick(ref state, players[0].Id, clock)) { aborted = true; break; }
                        actions++;
                        continue;
                    }
                }
                if (actions >= MaxActionsPerGame)
                {
                    deadEnds++;
                    Note($"A game did not finish within {MaxActionsPerGame:N0} actions.");
                    aborted = true;
                    break;
                }
                var candidates = new List<(string Player, RunnableAction Action)>();
                var problems = new List<(string Message, bool IsLimit)>();
                IEnumerable<string> active;
                try
                {
                    active = EvaluationCycle.ActivePlayers(model, state, new Budget(limits));
                }
                catch (RuleException e)
                {
                    active = [];
                    problems.Add((e.Message, e is RuleLimitException));
                }
                // In a simultaneous phase the bots lock in a choice for each player who has not yet; replacing
                // a choice is possible for real players but pointless for random bots.
                var waiting = active.Where(id => !state.Submissions.ContainsKey(id)).ToList();
                // Players who have been asked something answer it, whether or not it is their turn. Bots never take a move back.
                var askers = state.Prompts.Select(p => p.Player).Distinct().Where(id => !active.Contains(id));
                foreach (var id in (waiting.Count > 0 ? waiting : active).Concat(askers))
                {
                    var note = new ListingNote();
                    foreach (var a in LegalActions.For(game, state, id, limits, problems, note).Where(a => a.Type != EvaluationCycle.UndoAction))
                        candidates.Add((id, a));
                    if (note.Cut == ListingNote.Count) listingCuts++; // a list that ran out of steps is already a limit hit
                }
                // Side moves (31): what the players who are not active may do. They are kept apart from the moves of the players
                // whose turn it is, and nothing is drawn for them in a phase that has none, so other games play exactly as before.
                var sideMoves = new List<(string Player, RunnableAction Action)>();
                if (model.PhaseById[state.Phase].Side is not null && !state.Prompts.Any(p => p.Blocks))
                    foreach (var p in state.Players.Where(p => !active.Contains(p.Id) && !state.Prompts.Any(q => q.Player == p.Id)))
                    {
                        var note = new ListingNote();
                        foreach (var a in LegalActions.For(game, state, p.Id, limits, problems, note).Where(a => a.Side))
                            sideMoves.Add((p.Id, a));
                        if (note.Cut == ListingNote.Count) listingCuts++;
                    }
                foreach (var (message, isLimit) in problems)
                {
                    Note(message);
                    if (isLimit) limitHits++;
                }
                var takeSide = false;
                if (sideMoves.Count > 0)
                {
                    // With nothing else to do a side move is the only way on; otherwise it is the rarer choice, and only so many in a row.
                    takeSide = candidates.Count == 0 || (sideRun < MaxSideRun && bot.Below(SideOdds) == 0);
                    if (takeSide) candidates = sideMoves;
                }

                // Pick an action; one whose inputs cannot be filled in validly counts as not available, not as a dead end.
                string? who = null;
                RunnableAction? chosen = null;
                Dictionary<string, object?>? chosenParams = null;
                while (candidates.Count > 0 && chosen is null)
                {
                    var at = (int)bot.Below((ulong)candidates.Count);
                    var (player, action) = candidates[at];
                    candidates.RemoveAt(at);
                    var filled = action.Inputs is null
                        ? action.Params
                        : LegalActions.Complete(game, state, player, action, bot.Below, limits, null);
                    if (filled is null) continue;
                    (who, chosen, chosenParams) = (player, action, filled);
                }
                if (chosen is null && problems.Count == 0 && state.NextDue is { } due)
                {
                    // Nobody can act but a clock is running: time passes until it runs out.
                    clock = DateTimeOffset.FromUnixTimeMilliseconds(Math.Max(due, clock.ToUnixTimeMilliseconds()));
                    if (!Tick(ref state, players[0].Id, clock)) { aborted = true; break; }
                    actions++;
                    continue;
                }
                if (chosen is null)
                {
                    if (problems.Count == 0) { deadEnds++; Note($"Dead end in phase '{state.Phase}': no active player has a legal action."); }
                    aborted = true;
                    break;
                }

                var cutsBefore = state.SearchCuts;
                var outcome = GameRunner.Apply(game, state, who!, new ActionRequest(chosen.Type, chosenParams!), limits, clock);
                if (outcome.State is not null) searchCuts += (int)(outcome.State.SearchCuts - cutsBefore);
                if (outcome.State is null)
                {
                    // A move that would leave nobody to act is a dead end with its cause, not a rule error among others.
                    Note(outcome.Stuck ? $"Dead end after '{chosen.Type}': {outcome.Rejection!.Replace("Rule error: ", "")}" : outcome.Rejection ?? "An action was rejected.");
                    if (outcome.LimitHit) limitHits++;
                    if (outcome.Stuck) deadEnds++;
                    aborted = true;
                    break;
                }
                state = outcome.State;
                actions++;
                sideRun = takeSide ? sideRun + 1 : 0;
            }

            Capture(state);
            if (g == 0) sampleLog = state.Log.Select(l => l.Text).OfType<string>().ToList();
            if (aborted) continue;
            completed++;
            var reason = state.EndedBy ?? "unknown";
            endReasons[reason] = endReasons.GetValueOrDefault(reason) + 1;
            totalActions += actions;
            if (state.Winners!.Count == 0) draws++;
            foreach (var id in state.Winners) wins[state.PlayerById[id].Seat]++;
        }

        return new SimulationReport(games, completed, deadEnds, limitHits, errors, completed == 0 ? 0 : (double)totalActions / completed,
            wins, draws, sampleLog, firstGame, endReasons, listingCuts, searchCuts);
    }

    /// <summary>A small SplitMix64 stream for the bots, independent of any game's generator.</summary>
    private sealed class SplitMix(ulong seed)
    {
        private ulong _state = seed;

        public ulong Next()
        {
            var z = unchecked(_state += 0x9E3779B97F4A7C15UL);
            z = unchecked((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9UL);
            z = unchecked((z ^ (z >> 27)) * 0x94D049BB133111EBUL);
            return z ^ (z >> 31);
        }

        public ulong Below(ulong bound)
        {
            var threshold = unchecked(0UL - bound) % bound;
            while (true)
            {
                var r = Next();
                if (r >= threshold) return r % bound;
            }
        }
    }
}
