namespace Meepliton.Contracts;

/// <summary>A game module will not work on a state just now (too much is being loaded for this person). Ask again shortly.</summary>
public sealed class GameBusyException() : InvalidOperationException(Text)
{
    public const string Text = "The game is being loaded. Try again in a moment.";
}
