using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace Meepliton.Engine;

/// <summary>
/// A validated, immutable game definition ready to run. Safe to share between threads and requests.
/// </summary>
public sealed class CompiledGame
{
    private readonly VariantSource? _source;
    private readonly ConcurrentDictionary<int, CompiledGame> _bySize = new();

    internal CompiledGame(GameModel model, byte[] normalized, VariantSource? source = null)
    {
        Model = model;
        NormalizedBytes = normalized;
        _source = source;
        ContentHash = Convert.ToHexString(SHA256.HashData(normalized)).ToLowerInvariant();
    }

    internal GameModel Model { get; }

    private bool? _writesLog;
    /// <summary>True when a rule of the game writes in the log itself; such a game's log is left to it (format reference 41.4).</summary>
    internal bool WritesLog => _writesLog ??= NormalizedBytes.AsSpan().IndexOf("\"op\":\"do\",\"fn\":\"log\""u8) >= 0;

    private bool? _open;
    /// <summary>
    /// True when the game has no hidden information of any kind, read from the definition alone (format reference 41.4): every
    /// value, place and count is public, no piece starts face down, nothing is revealed, hidden or asked about sight, no back says
    /// anything, no stage has everyone choose at once, and no question is asked in private. When in doubt, false.
    /// </summary>
    public bool Open => _open ??= !Model.HasHidden
        && Model.Containers.All(c => c.Visibility == "public")
        && !Model.ComponentSets.Any(s => s.FaceDown)
        && Model.View.CardBackLabel is null
        && !Model.PhaseById.Values.Any(p => p.Simultaneous)
        && Model.PromptById.Values.All(p => p.Public)
        && !SightCalls.Any(fn => NormalizedBytes.AsSpan().IndexOf(fn) >= 0);

    private static readonly byte[][] SightCalls = [.. new[] { "reveal", "canSee" }.Select(fn => System.Text.Encoding.UTF8.GetBytes($"\"fn\":\"{fn}\""))];

    /// <summary>
    /// The same game keeping <paramref name="stored"/> as its definition: a saved game hands its definition on exactly as it was
    /// stored, even if a later build would write it out differently.
    /// </summary>
    internal CompiledGame Pinned(byte[] stored) => stored.AsSpan().SequenceEqual(NormalizedBytes) ? this : new CompiledGame(Model, stored);

    /// <summary>The definition a table of this game stores, as UTF-8 JSON: the normalized form (every text slot as AST), or for a game loaded from a saved state the definition that state held.</summary>
    internal byte[] NormalizedBytes { get; }

    public string Name => Model.Meta.Name;
    public string Description => Model.Meta.Description;
    public int MinPlayers => Model.Meta.MinPlayers;
    public int MaxPlayers => Model.Meta.MaxPlayers;

    /// <summary>SHA-256 of the definition a table stores (see <see cref="NormalizedBytes"/>), as lowercase hex.</summary>
    public string ContentHash { get; }

    /// <summary>
    /// True when some <c>when</c> of the game reads <c>playerCount</c>, so the game differs by table size and its normalized form
    /// is only for the smallest table. A table for a given size is made by <see cref="GameEngine.CreateInitialState(CompiledGame, IReadOnlyList{EnginePlayer}, ulong)"/>.
    /// </summary>
    public bool DependsOnPlayerCount => _source is not null;

    /// <summary>
    /// The game for a table of this size. A game whose <c>when</c>s read <c>playerCount</c> is a different game for
    /// different table sizes; every other game is the same one whatever the size.
    /// </summary>
    internal CompiledGame ForPlayerCount(int players)
    {
        if (_source is null || players == _source.BuiltFor || players < MinPlayers || players > MaxPlayers) return this;
        return _bySize.GetOrAdd(players, n =>
        {
            var bag = new DiagnosticBag();
            return DefinitionCompiler.ForPlayers(_source, n, EngineLimits.Default, bag)
                   ?? throw new ArgumentException($"The game cannot be set up for {n} players: " + (bag.Items.FirstOrDefault(d => d.Severity == Diagnostic.Error)?.Message ?? "unknown error"));
        });
    }
}
