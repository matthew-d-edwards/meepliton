// Checks a game definition file: validates it, then plays random games and reports problems.
// Usage: dotnet run --project tools/gamecheck -- <definition.json> [games=100] [seed=1] [--log]
//          [--expansion <expansion.json>]... [--option name=value]...
// --log prints the whole log of the first game of each player count even when everything passed (otherwise only the last
// 25 lines of the log as the first game ended, and only when something failed). The report also counts what ended the games:
// the rule, action or phase that called endGame.
// When a player's list of moves was cut short, or longestTrail() stopped at its search bound, a "note:" line says how often;
// neither makes the check fail.
// --expansion merges an expansion onto the game (repeat it for several, in order); --option sets an option's value
// (true, false, a whole number, or text).
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;

var showLog = args.Contains("--log");
var expansionFiles = new List<string>();
var chosen = new JsonObject();
var rest = new List<string>();
for (var i = 0; i < args.Length; i++)
{
    if (args[i] == "--log") continue;
    if (args[i] == "--expansion" && i + 1 < args.Length) expansionFiles.Add(args[++i]);
    else if (args[i] == "--option" && i + 1 < args.Length && args[++i].Split('=', 2) is [var name, var value])
        chosen[name] = bool.TryParse(value, out var b) ? b : long.TryParse(value, out var n) ? n : value;
    else rest.Add(args[i]);
}
args = [.. rest];
if (args.Length == 0)
{
    Console.Error.WriteLine("Usage: gamecheck <definition.json> [games=100] [seed=1] [--log] [--expansion <file>]... [--option name=value]...");
    return 2;
}

var games = args.Length > 1 ? int.Parse(args[1]) : 100;
var seed = args.Length > 2 ? ulong.Parse(args[2]) : 1UL;

using var doc = JsonDocument.Parse(File.ReadAllText(args[0]));
var expansions = expansionFiles.Select(f => JsonDocument.Parse(File.ReadAllText(f))).ToList();
var validation = GameEngine.Validate(doc.RootElement, expansions.Select(e => e.RootElement).ToList());
foreach (var d in validation.Diagnostics)
    Console.WriteLine($"{d.Severity.ToUpperInvariant()} {d.Path}: {d.Message}");
if (validation.Diagnostics.Any(d => d.Severity == Diagnostic.Error))
    return 1;

using var options = JsonDocument.Parse(chosen.ToJsonString());
var merged = GameEngine.Merge(doc.RootElement, expansions.Select(e => e.RootElement).ToList(), options.RootElement);
if (merged.Definition is null)
{
    foreach (var d in merged.Diagnostics) Console.WriteLine($"{d.Severity.ToUpperInvariant()} {d.Path}: {d.Message}");
    return 1;
}
var game = GameEngine.Compile(merged.Definition.RootElement);
Console.WriteLine($"{game.Name}: {(expansions.Count > 0 ? expansions.Count + " expansion(s), " : "")}options {chosen.ToJsonString()}");
var failed = false;
for (var players = game.MinPlayers; players <= game.MaxPlayers; players++)
{
    using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(60));
    SimulationReport r;
    try
    {
        r = GameEngine.Simulate(game, players, games, seed, cts.Token);
    }
    catch (OperationCanceledException)
    {
        Console.WriteLine($"{players} players: stopped after 60 seconds before {games} games finished. Try fewer games, or check whether the game is very slow or never ends.");
        return 1;
    }
    Console.WriteLine($"{players} players: {r.Completed}/{r.Games} finished, {r.DeadEnds} dead ends, {r.LimitHits} limit hits, " +
                      $"{r.RuleErrors.Count} rule errors, {r.AverageActions:F1} actions on average, wins by seat [{string.Join(", ", r.WinsBySeat)}], {r.Draws} draws");
    if (r.EndReasons is { Count: > 0 })
        Console.WriteLine($"  games ended by: {string.Join(", ", r.EndReasons.Select(kv => $"{kv.Key} x{kv.Value}"))}");
    foreach (var e in r.RuleErrors.Distinct().Take(5)) Console.WriteLine($"  rule error: {e}");
    // Not failures, but worth knowing (format reference, 24.1 and 25.4). Printed only when they happened.
    if (r.ListingCuts > 0)
        Console.WriteLine($"  note: a player's list of moves was cut short {r.ListingCuts} time(s) (more than 500 moves); the moves left out could still be played, but nobody was offered them.");
    if (r.SearchCuts > 0)
        Console.WriteLine($"  note: longestTrail() stopped at its search bound {r.SearchCuts} time(s) and gave the best trail it had found, which may be short of the longest.");
    var bad = r.Completed != r.Games || r.DeadEnds > 0 || r.LimitHits > 0 || r.RuleErrors.Count > 0;
    failed |= bad;
    if (bad || showLog)
    {
        var lines = showLog ? r.FirstGameLog ?? r.SampleLog : r.SampleLog.TakeLast(25).ToList();
        Console.WriteLine(showLog ? "  whole log of the first game:" : "  end of the log of the first game:");
        foreach (var line in lines) Console.WriteLine($"    {line}");
    }
}
return failed ? 1 : 0;
