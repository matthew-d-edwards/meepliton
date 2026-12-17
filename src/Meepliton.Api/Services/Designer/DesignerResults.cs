using Meepliton.Engine;

namespace Meepliton.Api.Services;

/// <summary>Shared HTTP answers for the designer services.</summary>
internal static class DesignerResults
{
    public static IResult NotFound() => Results.NotFound(new { message = "Game not found." });
    public static IResult Forbidden(string message) => Results.Json(new { message }, statusCode: StatusCodes.Status403Forbidden);
    public static IResult Conflict(string message) => Results.Conflict(new { message });

    public static object[] Diagnostics(IReadOnlyList<Diagnostic> diagnostics) =>
        diagnostics.Select(d => (object)new { severity = d.Severity, path = d.Path, message = d.Message, line = d.Line, column = d.Column, setting = d.Setting }).ToArray();
}
