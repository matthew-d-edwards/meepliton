using System.ComponentModel;
using System.Text.Json;
using Meepliton.Engine;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Meepliton.Api.Services;

/// <summary>Resources: the same text the tools return, for clients that read resources.</summary>
[McpServerResourceType]
public sealed class McpResources
{
    [McpServerResource(UriTemplate = "meepliton://format/{section}", Name = "format_section", MimeType = "text/markdown")]
    [Description("A section of the game format reference by number (2, 13.2, ...), \"index\", or \"build\" (how to build a game).")]
    public static string FormatSection(string section) =>
        McpDocs.FormatSection(section) ?? throw new McpException($"There is no section '{section}'. Use \"index\" to list them.");

    [McpServerResource(UriTemplate = "meepliton://designer-guide", Name = "designer_guide", MimeType = "text/markdown")]
    [Description("A plain-English guide to building games.")]
    public static string DesignerGuide() => McpDocs.DesignerGuide;

    [McpServerResource(UriTemplate = "meepliton://catalog", Name = "catalog", MimeType = "application/json")]
    [Description("Every value, operator, event, function and command a rule can use.")]
    public static string Catalog()
    {
        using var doc = GameEngine.Catalog();
        return doc.RootElement.GetRawText();
    }
}

/// <summary>Prompts that walk an assistant through the loop the tools are built for.</summary>
[McpServerPromptType]
public sealed class McpPrompts
{
    [McpServerPrompt(Name = "make_game")]
    [Description("Build a new game from a description.")]
    public static string MakeGame(
        [Description("What the game is like.")] string description,
        [Description("How many players.")] int players) => $"""
        Build a Meepliton game for {players} players: {description}

        Work in small, checked steps:
        1. Read get_format_section with "build" and follow it; get_catalog and the numbered sections say what rules can use.
        2. create_game with a name.
        3. Build the game with several small patch_game calls (use @id paths such as /actions/@playCard/effect, and "-" to append). Use dry_run first when unsure. Always pass the revision from the last answer.
        4. validate_game: fix every error in problems, and everything under editor, so the person can go on editing.
        5. simulate_games with {players} players. Dead ends, rule errors and a lopsided winsBySeat mean the rules need work.
        6. preview_actions with a few actions to see what each player sees; check the log reads well.
        7. upload_picture for a cover, backs and a board or two, set a theme, faces and a table layout, and validate again.
        8. create_test_room and give the person the joinUrl to try it.
        """;

    [McpServerPrompt(Name = "fix_game")]
    [Description("Find and fix problems in a game.")]
    public static string FixGame([Description("The game's id.")] string game_id) => $"""
        Fix the Meepliton game {game_id}. Repeat at most 5 times:
        1. get_game, then validate_game; fix every error with patch_game (pass the current revision).
        2. simulate_games; read deadEnds, ruleErrors and endReasons. Use preview_actions with explain to see why an action is unavailable.
        3. Patch the cause and go round again.
        Stop when validate_game is clean and simulate_games shows no dead ends, or after 5 rounds, and say what is left.
        """;
}
