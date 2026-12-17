using System.Security.Cryptography;
using System.Text;

namespace Meepliton.Engine;

/// <summary>
/// Piece ids follow the order of the definition, which a public definition lets anyone read: an id is the card's identity.
/// So an id the viewer is not allowed to see is never sent to them. A choice that offers such a piece (an action that picks
/// from another player's hand, or a face-down pile) carries an opaque token instead, derived from the game's secret seed,
/// and is described by where the piece is, not what it is. <see cref="Unmask"/> turns tokens back on the way in, and
/// refuses raw ids of pieces the player cannot see so a guessed id cannot probe a hidden place.
/// </summary>
internal sealed class HiddenIds
{
    public const string TokenPrefix = "~";

    private readonly GameModel _model;
    private readonly GameState _state;
    private readonly HashSet<string> _visible;

    public HiddenIds(GameModel model, GameState state, string viewer)
    {
        _model = model;
        _state = state;
        _visible = VisibleTo(model, state, viewer);
    }

    /// <summary>The pieces this viewer may see, by the same rules the projection uses to list a place's pieces.</summary>
    public static HashSet<string> VisibleTo(GameModel model, GameState state, string viewer)
    {
        var visible = new HashSet<string>();
        foreach (var (key, cards) in state.Zones)
        {
            if (GameState.IsOnKey(key)) continue; // carried pieces follow the piece that carries them
            string visibility;
            string? owner = null;
            if (state.PlaceOf(model, key) is not null) visibility = "public";
            else
            {
                var bar = key.IndexOf('|');
                var zoneId = bar < 0 ? key : key[..bar];
                if (!model.ZoneById.TryGetValue(zoneId, out var zone)) continue;
                visibility = zone.Visibility;
                if (bar >= 0) owner = key[(bar + 1)..];
            }
            for (var i = 0; i < cards.Count; i++)
            {
                var info = state.Pieces.GetValueOrDefault(cards[i]);
                if (info?.Hidden == true) continue;
                var byPlace = visibility switch
                {
                    "public" => true,
                    "top" => i == cards.Count - 1,
                    "owner" => owner == viewer,
                    _ => false,
                };
                if (byPlace || info?.Reveal.Contains(viewer) == true) AddWithCarried(cards[i], byPlace);
            }
        }
        return visible;

        void AddWithCarried(string id, bool open)
        {
            visible.Add(id);
            foreach (var c in state.Zones.GetValueOrDefault(GameState.OnKey(id)) ?? [])
            {
                var info = state.Pieces.GetValueOrDefault(c);
                if (info?.Hidden != true && (open || info?.Reveal.Contains(viewer) == true)) AddWithCarried(c, open);
            }
        }
    }

    internal bool IsHiddenPiece(object? v) => v is string s && _state.Components.ContainsKey(s) && !_visible.Contains(s);

    internal string Token(string id)
    {
        var key = Encoding.UTF8.GetBytes("meepliton-hidden-piece:" + _state.Seed);
        return TokenPrefix + Convert.ToHexString(HMACSHA256.HashData(key, Encoding.UTF8.GetBytes(id)))[..20].ToLowerInvariant();
    }

    /// <summary>
    /// The value as it may be sent to this viewer: pieces they cannot see are replaced by tokens, also inside lists and maps (as
    /// values and as keys). A value that holds none comes back as it is.
    /// </summary>
    public object? Mask(object? value) => value switch
    {
        string s when IsHiddenPiece(s) => Token(s),
        List<object?> list when HoldsHidden(list) => list.Select(Mask).ToList(),
        MapValue map when HoldsHidden(map) => map.Entries.Aggregate(MapValue.Empty, (masked, e) => masked.Put(Mask(e.Key), Mask(e.Value))),
        _ => value,
    };

    private bool HoldsHidden(object? value) => value switch
    {
        string s => IsHiddenPiece(s),
        List<object?> list => list.Any(HoldsHidden),
        MapValue map => map.Entries.Any(e => HoldsHidden(e.Key) || HoldsHidden(e.Value)),
        _ => false,
    };

    /// <summary>Display text for a value: pieces the viewer cannot see are described by their place only.</summary>
    public string Describe(object? value, CardAppearance appearance) => value switch
    {
        string s when IsHiddenPiece(s) => Place(s),
        List<object?> list => string.Join(", ", list.Select(x => Describe(x, appearance))),
        _ => LegalActions.Describe(value, _model, _state, appearance),
    };

    private string Place(string id)
    {
        if (!_state.Location.TryGetValue(id, out var key) || GameState.IsOnKey(key)) return "a hidden piece";
        var bar = key.IndexOf('|');
        var zoneId = bar < 0 ? key : key[..bar];
        var zone = _model.ZoneById.TryGetValue(zoneId, out var z) ? z.Label : "a hidden place";
        if (bar >= 0 && _state.PlayerById.TryGetValue(key[(bar + 1)..], out var player)) return $"a hidden piece in {player.Name}'s {zone}";
        return $"a hidden piece in {zone}";
    }

    public RunnableAction Mask(RunnableAction a, CardAppearance appearance) => a with
    {
        // A pick answer is labelled by the piece itself, so the label is described like any other hidden piece.
        Label = a.Type == EvaluationCycle.AnswerAction && a.Params.TryGetValue(PromptDef.InputName, out var picked) ? Describe(picked, appearance) : a.Label,
        Params = a.Params.ToDictionary(kv => kv.Key, kv => Mask(kv.Value)),
        ParamLabels = a.ParamLabels.ToDictionary(kv => kv.Key, kv => a.Params.TryGetValue(kv.Key, out var v) ? Describe(v, appearance) : kv.Value),
        Inputs = a.Inputs?.Select(i => i with
        {
            Candidates = i.Candidates?.Select(c => (Mask(c.Value), Describe(c.Value, appearance))).ToList(),
        }).ToList(),
        Example = null,
    };

    /// <summary>
    /// Turns the tokens in a player's pick parameters back into piece ids. A raw id of a piece the player cannot see is replaced
    /// by a value that matches nothing, so it behaves like any other choice that was not on offer.
    /// </summary>
    public static ActionRequest Unmask(GameModel model, GameState state, string player, ActionRequest request)
    {
        HashSet<string> picks;
        if (request.Type == EvaluationCycle.AnswerAction)
        {
            // An answer that picks pieces (a "keep one of these" question) carries tokens like any other pick.
            var open = state.Prompts.FirstOrDefault(p => p.Id == request.Params.GetValueOrDefault("prompt") as string && p.Player == player);
            picks = open is not null && model.PromptById.TryGetValue(open.PromptId, out var def) && def.Input is { Kind: ParamKind.Pick or ParamKind.PickMany or ParamKind.Order }
                ? [PromptDef.InputName] : [];
        }
        else if (model.ActionById.TryGetValue(request.Type, out var action))
            picks = action.Params.Where(p => p.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order).Select(p => p.Name).ToHashSet();
        else return request;
        if (picks.Count == 0 || !request.Params.Keys.Any(picks.Contains)) return request;

        var hidden = new HiddenIds(model, state, player);
        Dictionary<string, string>? tokens = null;
        object? Fix(object? v)
        {
            switch (v)
            {
                case List<object?> list: return list.Select(Fix).ToList();
                case string s when s.StartsWith(TokenPrefix, StringComparison.Ordinal):
                    tokens ??= state.Components.Keys.ToDictionary(hidden.Token, id => id);
                    return tokens.TryGetValue(s, out var id) ? id : s;
                case string s when hidden.IsHiddenPiece(s): return TokenPrefix;
                default: return v;
            }
        }
        return request with { Params = request.Params.ToDictionary(kv => kv.Key, kv => picks.Contains(kv.Key) ? Fix(kv.Value) : kv.Value) };
    }
}
