using System.Net;
using System.Text.Json;
using Meepliton.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

namespace Meepliton.Tests.Integration;

/// <summary>Simulating has no HTTP route of its own (the MCP tool calls the service), so tests call the service as one user.</summary>
internal static class SimulateHelper
{
    public static async Task<HttpResponseMessage> SimulateAsync(this AuthApiFactory factory, string userId, object request)
    {
        var body = JsonSerializer.SerializeToElement(request, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        JsonElement Get(string name) => body.TryGetProperty(name, out var v) ? v : default;
        using var scope = factory.Services.CreateScope();
        var result = await scope.ServiceProvider.GetRequiredService<TryOutService>().SimulateAsync(
            new DesignerCaller(userId, false), Get("content"), Get("players").GetInt32(), Get("games").GetInt32(), Get("options"),
            body.TryGetProperty("expansions", out var e) ? e.EnumerateArray().Select(x => x.GetString()!).ToList() : null, CancellationToken.None);
        var http = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
        using var written = new MemoryStream();
        http.Response.Body = written;
        await result.ExecuteAsync(http);
        return new HttpResponseMessage((HttpStatusCode)http.Response.StatusCode) { Content = new ByteArrayContent(written.ToArray()) };
    }
}
