using System.Text.RegularExpressions;

namespace Meepliton.Engine;

/// <summary>Checks of input mappings: drags, keys and gestures that take an action (format reference, 21.3).</summary>
internal sealed partial class Binder
{
    [GeneratedRegex("^[a-z0-9]\\z")]
    private static partial Regex PlainKey();

    private static readonly string[] NamedKeys = ["Enter", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    private static readonly string[] Gestures = ["doubleClick", "longPress"];

    /// <summary>The keys the table keeps for itself, with what each is for.</summary>
    private static readonly Dictionary<string, string> ReservedKeys = new()
    {
        ["z"] = "\"Take back\"",
        ["Escape"] = "closing and cancelling",
        ["Tab"] = "moving between buttons",
        ["?"] = "the list of keys",
    };

    private void CheckInputs()
    {
        for (var i = 0; i < _model.Actions.Count; i++)
        {
            var action = _model.Actions[i];
            if (action.Input is not { } input) continue;
            var path = $"actions[{i}].input";
            if (input.Key is { } key) CheckKey(key, path + ".key");
            if (input.Drag is { } drag) CheckDrag(action, drag, path + ".drag");
            if (input.Gesture is { } gesture) CheckGesture(action, gesture, path + ".gesture");
        }
        CheckSharedKeys();
    }

    private void CheckKey(string key, string path)
    {
        if (ReservedKeys.TryGetValue(key, out var reserved))
            _bag.Error(path, key == "z" ? $"'z' is kept for {reserved}; choose another key." : $"'{key}' is kept for {reserved}; choose another key.");
        else if (key.Length == 1 && char.IsAsciiLetterUpper(key[0]))
            _bag.Error(path, $"Write letter keys in lower case: '{char.ToLowerInvariant(key[0])}'.");
        else if (!PlainKey().IsMatch(key) && !NamedKeys.Contains(key))
            _bag.Error(path, $"'{key}' cannot be a key: use one letter or digit, Enter, Space or an arrow key.");
    }

    private void CheckDrag(ActionDef action, DragDef drag, string path)
    {
        var picks = action.Params.Where(p => p.Kind == ParamKind.Pick).Select(p => p.Name).ToList();
        if (!picks.Contains(drag.Piece)) _bag.Error(path + ".piece", "'drag.piece' must name one of this action's pick parameters.");
        var ok = drag.ToParam is { } param
            ? param != drag.Piece && picks.Contains(param)
            : IsSharedPlace(drag.ToPlace!);
        if (!ok) _bag.Error(path + ".to", "'drag.to' must name another pick parameter, a shared zone, or a space written board@space.");
    }

    private bool IsSharedPlace(string place)
    {
        return _model.Where(place).Container switch
        {
            { PerPlayer: true } or null => false,
            BoardDef board => place.IndexOf('@') is var at && at > 0 && board.SpaceById.ContainsKey(place[(at + 1)..]),
            var zone => place == zone.Id,
        };
    }

    private void CheckGesture(ActionDef action, string gesture, string path)
    {
        if (!Gestures.Contains(gesture))
        {
            _bag.Error(path, "'gesture' must be doubleClick or longPress.");
            return;
        }
        if (action.Params.Count == 0 || action.Params[0].Kind != ParamKind.Pick)
            _bag.Error(path, $"A gesture acts on the piece chosen by the first parameter, but '{action.Id}' has no pick parameter first.");
    }

    /// <summary>Two actions of one phase that both want a key: the key does nothing when both are possible at once.</summary>
    private void CheckSharedKeys()
    {
        foreach (var phase in _model.Phases)
        {
            var used = new Dictionary<string, string>();
            foreach (var id in phase.Actions)
            {
                if (!_model.ActionById.TryGetValue(id, out var action) || action.Input?.Key is not { } key) continue;
                if (used.TryGetValue(key, out var first) && first != id)
                {
                    var index = _model.Actions.ToList().FindIndex(a => a.Id == id);
                    _bag.Warning($"actions[{index}].input.key", $"Actions '{first}' and '{id}' both use '{key}' in phase '{phase.Id}'; the key does nothing when both are possible.");
                }
                else used[key] = id;
            }
        }
    }
}
