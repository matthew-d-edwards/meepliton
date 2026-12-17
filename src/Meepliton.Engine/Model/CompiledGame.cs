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

    /// <summary>The normalized definition (every text slot as AST) as UTF-8 JSON.</summary>
    internal byte[] NormalizedBytes { get; }

    public string Name => Model.Meta.Name;
    public string Description => Model.Meta.Description;
    public int MinPlayers => Model.Meta.MinPlayers;
    public int MaxPlayers => Model.Meta.MaxPlayers;

    /// <summary>SHA-256 of the normalized definition, as lowercase hex.</summary>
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
