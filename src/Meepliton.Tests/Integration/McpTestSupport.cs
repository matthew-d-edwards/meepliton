using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using Meepliton.Api.Data;
using Meepliton.Api.Identity;
using Meepliton.Api.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Meepliton.Tests.Integration;

/// <summary>A signed-in designer in a test: a cookie-style client (session JWT) and a personal access token for /mcp.</summary>
public sealed class McpPerson(WebApplicationFactory<Program> factory, string id, string email, string pat, HttpClient session)
{
    public IServiceProvider Services { get; } = factory.Services;
    public string Id { get; } = id;
    public string Email { get; } = email;
    /// <summary>The token secret, generated at test time.</summary>
    public string Pat { get; } = pat;
    /// <summary>Authenticated with the session JWT (as the browser would be).</summary>
    public HttpClient Session { get; } = session;

    private HttpClient? _mcp;
    /// <summary>Authenticated with the personal access token.</summary>
    public HttpClient Mcp => _mcp ??= WithBearer(Pat);

    public HttpClient WithBearer(string token)
    {
        var c = factory.CreateClient();
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return c;
    }

    public Task<McpReply> CallAsync(string tool, object? args = null) => McpRpc.CallToolAsync(Mcp, tool, args);
}

/// <summary>A tool answer: <c>isError</c> and the JSON the tool wrote.</summary>
public sealed record McpReply(bool IsError, JsonElement Body, string Text)
{
    public string Code => Body.GetProperty("code").GetString()!;
    public McpReply Ok()
    {
        IsError.Should().BeFalse(Text);
        return this;
    }
    public McpReply Fails(string code)
    {
        IsError.Should().BeTrue(Text);
        Code.Should().Be(code, Text);
        return this;
    }
}

public static class McpRpc
{
    private static int _id;

    public static async Task<(int Status, JsonElement Message)> PostAsync(HttpClient client, string method, object? parameters)
    {
        var body = JsonSerializer.Serialize(new { jsonrpc = "2.0", id = Interlocked.Increment(ref _id), method, @params = parameters ?? new { } });
        var req = new HttpRequestMessage(HttpMethod.Post, "/mcp") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        req.Headers.Accept.ParseAdd("application/json");
        req.Headers.Accept.ParseAdd("text/event-stream");
        var res = await client.SendAsync(req);
        var text = await res.Content.ReadAsStringAsync();
        if (!res.IsSuccessStatusCode || string.IsNullOrWhiteSpace(text)) return ((int)res.StatusCode, default);
        var json = res.Content.Headers.ContentType?.MediaType == "text/event-stream"
            ? string.Join("", text.Split('\n').Where(l => l.StartsWith("data:")).Select(l => l[5..].Trim()).Take(1))
            : text;
        return ((int)res.StatusCode, JsonDocument.Parse(json).RootElement.Clone());
    }

    public static async Task<McpReply> CallToolAsync(HttpClient client, string tool, object? args)
    {
        var (status, msg) = await PostAsync(client, "tools/call", new { name = tool, arguments = args ?? new { } });
        status.Should().Be(200, $"tools/call {tool} returned {status}");
        msg.TryGetProperty("error", out var error).Should().BeFalse(error.ToString());
        var result = msg.GetProperty("result");
        var text = result.GetProperty("content")[0].GetProperty("text").GetString()!;
        var isError = result.TryGetProperty("isError", out var e) && e.GetBoolean();
        JsonElement body;
        try { body = JsonDocument.Parse(text).RootElement.Clone(); }
        catch (JsonException) { body = JsonDocument.Parse(JsonSerializer.Serialize(new { text })).RootElement.Clone(); }
        return new McpReply(isError, body, text);
    }
}

public static class McpTestUsers
{
    public static async Task<McpPerson> CreateAsync(WebApplicationFactory<Program> factory, string name, int days = 90)
    {
        var email = $"{name}-{Guid.NewGuid():N}@test.com";
        using var scope = factory.Services.CreateScope();
        var user = await AuthTestHelpers.CreateUserAsync(scope, email, name);
        var pats = scope.ServiceProvider.GetRequiredService<PatService>();
        var (_, created) = await pats.CreateAsync(user.Id, "test", days, default);
        var session = factory.CreateClient();
        AuthTestHelpers.SetBearer(session, AuthTestHelpers.MintToken(scope, user));
        return new McpPerson(factory, user.Id, email, created!.Secret, session);
    }
}
