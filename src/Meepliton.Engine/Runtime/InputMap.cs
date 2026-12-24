namespace Meepliton.Engine;

/// <summary>How an action may be taken other than by its button, resolved to parameter names (format reference, 21.3).</summary>
internal static class InputMap
{
    public static LegalInputMap? Of(GameModel model, RunnableAction action)
    {
        if (action.Input is not { } input) return null;
        var drag = input.Drag is { } d ? new LegalDrag(d.Piece, d.ToParam, d.ToPlace) : null;
        LegalGesture? gesture = null;
        if (input.Gesture is { } kind && model.ActionById.TryGetValue(action.Type, out var def) && def.Params.Count > 0)
            gesture = new LegalGesture(kind, def.Params[0].Name);
        return drag is null && input.Key is null && gesture is null && !input.Button ? null : new LegalInputMap(drag, input.Key, gesture, input.Button);
    }
}
