namespace Meepliton.Engine;

/// <summary>Checks of prompts, confirmations and the end of turn (format reference, section 20).</summary>
internal sealed partial class Binder
{
    private void CheckPrompts()
    {
        foreach (var prompt in _model.Prompts)
        {
            RuleContext Context(Slot slot, bool allowRandom, params string[] extra)
            {
                var ctx = new RuleContext { Slot = slot, AllowRandom = allowRandom };
                foreach (var name in prompt.Params.Concat(extra)) ctx.Scopes[0][name] = LocalKind.Parameter;
                return ctx;
            }
            CheckExpr(prompt.Text.Node, Context(prompt.Text.Slot, false));
            if (prompt.Show is { } show) CheckExpr(show.Node, Context(show.Slot, false));
            if (prompt.TimeLimit is { } limit) CheckExpr(limit.Node, Context(limit.Slot, false));
            if (prompt.Input is { } input)
                foreach (var e in input.Expressions) CheckExpr(e.Node, Context(e.Slot, false));
            foreach (var script in prompt.Choices.Select(c => c.Do).Append(prompt.OnTimeout).Append(prompt.OnEmpty))
                if (script is not null) CheckScript(script, Context(script.Slot, true, "answer"));
            if (prompt.Do is { } doScript) CheckScript(doScript, Context(doScript.Slot, true, PromptDef.InputName));
        }
        foreach (var phase in _model.Phases)
        {
            if (phase.EndTurn is not { } end) continue;
            if (end.Do is { } script) CheckScript(script, new RuleContext { Slot = script.Slot, AllowRandom = true });
            if (end.Prompt is { } id && !_model.PromptById.ContainsKey(id))
                _bag.Error($"phases[{_model.Phases.ToList().IndexOf(phase)}].endTurn.prompt", $"There is no prompt '{id}'.");
        }
    }

    /// <summary>An action's <c>confirm</c> text sees the action's parameters, like a requirement.</summary>
    private void CheckConfirm(ActionDef action, List<string> parameters)
    {
        if (action.ConfirmText is not { } text) return;
        var ctx = new RuleContext { Slot = text.Slot, AllowRandom = false, ActionParams = [.. parameters] };
        foreach (var s in parameters) ctx.Scopes[0][s] = LocalKind.Parameter;
        CheckExpr(text.Node, ctx);
    }

    /// <summary><c>hold(...)</c> only makes sense as the very first statement of an action's effect.</summary>
    private void CheckHoldPlacement(ActionDef action)
    {
        for (var i = 0; i < action.Effect.Statements.Count; i++)
            if (ContainsHold(action.Effect.Statements[i], allowed: i == 0))
                _bag.Error(action.Effect.Slot, action.Effect.Statements[i], "hold() must be the first statement of an action's effect: it asks the question before anything else happens.");
    }

    private static bool ContainsHold(Stmt s, bool allowed) => s switch
    {
        DoStmt { Fn: "hold" } => !allowed,
        IfStmt i => i.Then.Any(x => ContainsHold(x, false)) || (i.Else?.Any(x => ContainsHold(x, false)) ?? false),
        ForeachStmt f => f.Do.Any(x => ContainsHold(x, false)),
        _ => false,
    };

    /// <summary>Static checks of <c>prompt(...)</c> and <c>hold(...)</c> when the prompt is named in quotes.</summary>
    private void CheckPromptCommand(DoStmt d, RuleContext ctx)
    {
        var (idArg, argCount) = d.Fn switch { "prompt" => (1, d.Args.Count - 2), "hold" => (0, d.Args.Count - 1), _ => (-1, 0) };
        if (idArg < 0 || d.Args.Count <= idArg) return;
        if (d.Args[idArg] is not LiteralExpr { Value: string id }) return;
        if (id is "$confirm") return;
        if (!_model.PromptById.TryGetValue(id, out var prompt))
        {
            _bag.Error(ctx.Slot, d, $"{d.Fn}(): there is no prompt '{id}'.");
            return;
        }
        if (argCount != prompt.Params.Count)
            _bag.Error(ctx.Slot, d, $"{d.Fn}(): prompt '{id}' takes {prompt.Params.Count} value(s) ({string.Join(", ", prompt.Params)}) but {argCount} were given.");
    }
}
