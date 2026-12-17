namespace Meepliton.Engine;

/// <summary>Plays games with random bots to find dead ends, limit hits and rule errors.</summary>
internal static class Simulator
{
    public const int MaxActionsPerGame = 5_000;

    public static SimulationReport Run(CompiledGame game, int playerCount, int games, ulong seed, EngineLimits limits, CancellationToken ct)
    {
        var model = game.Model;
        if (playerCount < model.Meta.MinPlayers || playerCount > model.Meta.MaxPlayers)
            throw new ArgumentException($"{model.Meta.Name} needs {model.Meta.MinPlayers}-{model.Meta.MaxPlayers} players, not {playerCount}.", nameof(playerCount));

        var players = Enumerable.Range(0, playerCount).Select(i => new EnginePlayer($"p{i + 1}", $"Player {i + 1}", i)).ToList();
        var bot = new SplitMix(seed);
        var errors = new List<string>();
        var wins = new int[playerCount];
        int completed = 0, deadEnds = 0, limitHits = 0, draws = 0;
        long totalActions = 0;
        IReadOnlyList<string> sampleLog = [];

        void Note(string message)
        {
            if (!errors.Contains(message) && errors.Count < 20) errors.Add(message);
        }

        for (var g = 0; g < games; g++)
        {
            ct.ThrowIfCancellationRequested();
            GameState state;
            try
            {
                state = GameRunner.Create(game, players, bot.Next(), limits);
            }
            catch (InvalidOperationException e)
            {
                Note(e.Message);
                if (e.InnerException is RuleLimitException) limitHits++;
                continue;
            }

            var actions = 0;
            var aborted = false;
            while (!state.IsOver)
            {
                if (actions >= MaxActionsPerGame)
                {
                    deadEnds++;
                    Note($"A game did not finish within {MaxActionsPerGame:N0} actions.");
                    aborted = true;
                    break;
                }
                var phase = model.PhaseById[state.Phase];
                var candidates = new List<(string Player, RunnableAction Action)>();
                var problems = new List<(string Message, bool IsLimit)>();
                foreach (var p in phase.ActiveAll ? state.Players : state.Players.Where(x => x.Id == state.Current))
                    foreach (var a in GameRunner.Legal(game, state, p.Id, limits, problems))
                        candidates.Add((p.Id, a));
                foreach (var (message, isLimit) in problems)
                {
                    Note(message);
                    if (isLimit) limitHits++;
                }
                if (candidates.Count == 0)
                {
                    if (problems.Count == 0) { deadEnds++; Note($"Dead end in phase '{state.Phase}': no active player has a legal action."); }
                    aborted = true;
                    break;
                }

                var (who, chosen) = candidates[(int)bot.Below((ulong)candidates.Count)];
                var outcome = GameRunner.Apply(game, state, who, new ActionRequest(chosen.Type, chosen.Params), limits);
                if (outcome.State is null)
                {
                    Note(outcome.Rejection ?? "An action was rejected.");
                    if (outcome.LimitHit) limitHits++;
                    aborted = true;
                    break;
                }
                state = outcome.State;
                actions++;
            }

            if (g == 0) sampleLog = state.Log.ToList();
            if (aborted) continue;
            completed++;
            totalActions += actions;
            if (state.Winners!.Count == 0) draws++;
            foreach (var id in state.Winners) wins[state.PlayerById[id].Seat]++;
        }

        return new SimulationReport(games, completed, deadEnds, limitHits, errors, completed == 0 ? 0 : (double)totalActions / completed,
            wins, draws, sampleLog);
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
