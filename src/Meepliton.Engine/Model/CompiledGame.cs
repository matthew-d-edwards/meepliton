using System.Security.Cryptography;

namespace Meepliton.Engine;

/// <summary>
/// A validated, immutable game definition ready to run. Safe to share between threads and requests.
/// </summary>
public sealed class CompiledGame
{
    internal CompiledGame(GameModel model, byte[] normalized)
    {
        Model = model;
        NormalizedBytes = normalized;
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
}
