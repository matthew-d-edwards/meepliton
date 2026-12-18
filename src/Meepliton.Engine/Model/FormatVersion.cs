namespace Meepliton.Engine;

/// <summary>The one <c>schemaVersion</c> the engine reads and the normalized form is written in (format reference, 32).</summary>
internal static class FormatVersion
{
    public const int Current = 5;

    /// <summary>The error for a definition written in a format before this one; null when the version is not one of those.</summary>
    public static string? Older(int version) => version >= 1 && version < Current
        ? $"This game was written in an older format (schemaVersion {version}). This build reads schemaVersion {Current} only."
        : null;
}
