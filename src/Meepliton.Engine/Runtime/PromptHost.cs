namespace Meepliton.Engine;

/// <summary>Opening questions and the values they carry (format reference, 20.5). Answering lives in <c>EvaluationCycle.Prompts.cs</c>.</summary>
internal static class PromptHost
{
    public const int MaxPerPlayer = 20;
    public const int MaxInRoom = 200;

    /// <summary>The command <c>prompt(players, "id", values...)</c>.</summary>
    public static void Ask(Interpreter it, object? who, object? id, object?[] values)
    {
        if (id is not string promptId || !it.Model.PromptById.TryGetValue(promptId, out var def))
            throw new RuleException($"prompt(): there is no prompt '{Values.Str(id)}'.");
        var players = who is string single ? [single] : it.PlayersOf(who, "prompt() players");
        if (values.Length != def.Params.Count)
            throw new RuleException($"prompt(): '{promptId}' takes {def.Params.Count} value(s) ({string.Join(", ", def.Params)}) but {values.Length} were given.");
        foreach (var player in players)
        {
            if (!it.State.PlayerById.ContainsKey(player)) throw new RuleException("prompt() can only ask players.");
            Open(it.Model, it.State, it.Budget, it, player, def, values, held: null);
        }
    }

    /// <summary>The commands <c>resume()</c>, <c>cancel()</c> and <c>endTurnNow()</c>: noted now, done by the cycle once the answer's script is finished.</summary>
    public static void Request(Interpreter it, string what)
    {
        if (it.State.PromptRequest is not null) throw new RuleException($"{what}(): an answer can only do one of resume(), cancel() and endTurnNow().");
        it.State.PromptRequest = what;
    }

    /// <summary>The names a prompt's expressions see: its parameters, bound to the values handed over.</summary>
    public static Scope ArgScope(PromptDef def, IReadOnlyDictionary<string, object?> args)
    {
        var scope = new Scope(null);
        foreach (var name in def.Params) scope.Declare(name, args.GetValueOrDefault(name));
        return scope;
    }

    /// <summary>
    /// Puts a question to a player. Returns null when it was closed at once because nothing could be answered (a pick with nothing
    /// to pick from): its <c>onEmpty</c> script ran instead, with <paramref name="runner"/>.
    /// </summary>
    public static PromptInstance? Open(
        GameModel model, GameState state, Budget budget, IRuleEvaluator runner, string player, PromptDef def, IReadOnlyList<object?> values, HeldAction? held)
    {
        if (state.Prompts.Count(p => p.Player == player) >= MaxPerPlayer)
            throw new RuleLimitException($"Rule limit exceeded: a player can have at most {MaxPerPlayer} open questions.");
        if (state.Prompts.Count >= MaxInRoom)
            throw new RuleLimitException($"Rule limit exceeded: at most {MaxInRoom} questions can be open at once.");

        var args = new Dictionary<string, object?>();
        for (var i = 0; i < def.Params.Count; i++)
        {
            if (!Values.IsStorable(values[i] is ZoneRef or LinkRef ? Values.Wire(values[i]) : values[i]))
                throw new RuleException($"prompt(): the value for '{def.Params[i]}' cannot be kept with the question.");
            args[def.Params[i]] = Values.Wire(values[i]);
        }
        var scope = ArgScope(def, args);
        var asker = RuleEvaluators.Create(model, state, budget, player, allowRandom: false);
        if (def.Input is { } input && ActionInputs.Domain(input, asker, model, state, budget, scope).IsEmpty)
        {
            if (def.OnEmpty is { } onEmpty) runner.Execute(onEmpty.Statements, new Scope(scope));
            return null;
        }
        var text = Values.Str(asker.Evaluate(def.Text.Node, scope));
        var instance = new PromptInstance(NextId(state), def.Id, player, args, text, def.Blocks, def.Public, DueAt(state, def, asker, scope), held);
        state.Prompts.Add(instance);
        return instance;
    }

    /// <summary>A built-in question (a confirmation, or the end of turn): no declaration, the text is given.</summary>
    public static PromptInstance OpenBuiltIn(GameState state, string kind, string player, string text, bool isPublic, HeldAction? held)
    {
        if (state.Prompts.Count(p => p.Player == player) >= MaxPerPlayer)
            throw new RuleLimitException($"Rule limit exceeded: a player can have at most {MaxPerPlayer} open questions.");
        if (state.Prompts.Count >= MaxInRoom)
            throw new RuleLimitException($"Rule limit exceeded: at most {MaxInRoom} questions can be open at once.");
        var instance = new PromptInstance(NextId(state), kind, player, new Dictionary<string, object?>(), text, Blocks: true, isPublic, null, held);
        state.Prompts.Add(instance);
        return instance;
    }

    private static string NextId(GameState state) => "pr" + ++state.PromptSeq;

    private static long? DueAt(GameState state, PromptDef def, IRuleEvaluator asker, Scope scope)
    {
        if (def.TimeLimit is null) return null;
        var seconds = asker.Evaluate(def.TimeLimit.Node, scope);
        if (seconds is null) return null;
        if (seconds is not long n || n < Commands.MinTimerSeconds || n > Commands.MaxTimerSeconds)
            throw new RuleException($"The time limit of prompt '{def.Id}' must be a whole number of seconds from {Commands.MinTimerSeconds} to {Commands.MaxTimerSeconds:N0}.");
        return state.Now is { } now
            ? now + n * 1000
            : throw new RuleException($"Prompt '{def.Id}' has a time limit, so the host must tell the engine the current time (Apply and CreateInitialState take it).");
    }
}
