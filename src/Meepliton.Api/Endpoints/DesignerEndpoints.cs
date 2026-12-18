using System.Text.Json;
using Meepliton.Api.Services;

namespace Meepliton.Api.Endpoints;

/// <summary>Designer API for data-driven games. Endpoints only bind and cap the request; logic lives in the designer services and every permission decision in <see cref="DefinitionAccess"/>.</summary>
public static class DesignerEndpoints
{
    /// <summary>Definition content is capped at 256 KB; the rest is room for the JSON envelope.</summary>
    public const int MaxBodyBytes = 256 * 1024 + 2048;
    /// <summary>One image (512 KB) plus the multipart envelope.</summary>
    public const int MaxUploadBytes = AssetService.MaxAssetBytes + 16 * 1024;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void MapDesignerEndpoints(this WebApplication app)
    {
        var g = app.MapGroup("/api/designer").RequireAuthorization();

        g.MapGet("/catalog", () => TryOutService.Catalog());

        g.MapGet("/definitions", (HttpContext ctx, DefinitionService svc, bool? all, CancellationToken ct) =>
            svc.ListAsync(Caller(ctx), all == true, ct));

        g.MapPost("/definitions", async (HttpContext ctx, DefinitionService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<CreateDefinitionRequest>(ctx.Request, MaxBodyBytes, new CreateDefinitionRequest(), ct);
            return error ?? await svc.CreateAsync(Caller(ctx), body!.Name, body.TemplateId, ct);
        });

        g.MapGet("/definitions/{id}", (string id, HttpContext ctx, DefinitionService svc, CancellationToken ct) =>
            svc.GetAsync(id, Caller(ctx), ct));

        g.MapPut("/definitions/{id}", async (string id, HttpContext ctx, DefinitionService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<SaveDefinitionRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? await svc.SaveAsync(id, Caller(ctx), body!.Content, body.Revision, ct);
        });

        g.MapDelete("/definitions/{id}", (string id, HttpContext ctx, DefinitionService svc, CancellationToken ct) =>
            svc.DeleteAsync(id, Caller(ctx), ct));

        g.MapPost("/validate", async (HttpContext ctx, TryOutService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<ContentRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? await svc.ValidateAsync(Caller(ctx), body!.Content, ct);
        });

        g.MapPost("/upgrade", async (HttpContext ctx, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<UpgradeRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? TryOutService.Upgrade(body!.Definition);
        });

        g.MapPost("/parse", async (HttpContext ctx, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<ParseRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? TryOutService.Parse(body!.Text, body.Kind);
        });

        g.MapPost("/format", async (HttpContext ctx, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<FormatRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? TryOutService.Format(body!.Node, body.Kind);
        });

        g.MapPost("/simulate", async (HttpContext ctx, TryOutService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<SimulateRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? await svc.SimulateAsync(Caller(ctx), body!.Content, body.Players, body.Games, body.Options, body.Expansions, ct);
        });

        g.MapPost("/preview", async (HttpContext ctx, PreviewService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<PreviewService.PreviewRequest>(ctx.Request, MaxBodyBytes, null, ct);
            return error ?? await svc.RunAsync(Caller(ctx), body!, ct);
        });

        g.MapPost("/definitions/{id}/play", async (string id, HttpContext ctx, TryOutService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<PlayRequest>(ctx.Request, 16 * 1024, new PlayRequest(), ct);
            return error ?? await svc.PlayAsync(id, Caller(ctx), body!.Options, body.Expansions, ct);
        });

        g.MapPut("/definitions/{id}/sharing", async (string id, HttpContext ctx, SharingService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<SharingRequest>(ctx.Request, 4096, null, ct);
            return error ?? await svc.SetSharingAsync(id, Caller(ctx), body!.Visibility, body.AllowCopy, ct);
        });

        g.MapGet("/definitions/{id}/members", (string id, HttpContext ctx, SharingService svc, CancellationToken ct) =>
            svc.ListMembersAsync(id, Caller(ctx), ct));

        g.MapPost("/definitions/{id}/members", async (string id, HttpContext ctx, SharingService svc, CancellationToken ct) =>
        {
            var (body, error) = await ReadBodyAsync<AddMemberRequest>(ctx.Request, 4096, null, ct);
            return error ?? await svc.AddMemberAsync(id, Caller(ctx), body!.Email, body.Role, ct);
        });

        g.MapDelete("/definitions/{id}/members/{userId}", (string id, string userId, HttpContext ctx, SharingService svc, CancellationToken ct) =>
            svc.RemoveMemberAsync(id, userId, Caller(ctx), ct));

        g.MapGet("/definitions/{id}/assets", (string id, HttpContext ctx, AssetService svc, CancellationToken ct) =>
            svc.ListAssetsAsync(id, Caller(ctx), ct));

        // The form is read by hand rather than bound as IFormFile: it avoids the antiforgery
        // requirement of form binding (the session cookie is SameSite=Strict) and lets the size be capped first.
        g.MapPost("/definitions/{id}/assets", async (string id, HttpContext ctx, AssetService svc, CancellationToken ct) =>
        {
            var (form, bytes, error) = await ReadImageFormAsync(ctx, ct);
            return error ?? await svc.UploadAssetAsync(id, Caller(ctx), form!["name"].ToString(), bytes!, ct);
        });

        g.MapPut("/definitions/{id}/assets/{assetId}", async (string id, string assetId, HttpContext ctx, AssetService svc, CancellationToken ct) =>
        {
            var (_, bytes, error) = await ReadImageFormAsync(ctx, ct);
            return error ?? await svc.ReplaceAssetAsync(id, assetId, Caller(ctx), bytes!, ct);
        });

        g.MapDelete("/definitions/{id}/assets/{assetId}", (string id, string assetId, HttpContext ctx, AssetService svc, CancellationToken ct) =>
            svc.DeleteAssetAsync(id, assetId, Caller(ctx), ct));

        app.MapGet("/api/assets/{assetId}", (string assetId, HttpContext ctx, AssetService svc, CancellationToken ct) =>
            svc.GetAssetAsync(assetId, Caller(ctx), ctx, ct)).RequireAuthorization();
    }

    /// <summary>Reads the <c>file</c> field of an image upload, refusing a body or file over the limit before it is buffered.</summary>
    private static async Task<(IFormCollection? Form, byte[]? Bytes, IResult? Error)> ReadImageFormAsync(HttpContext ctx, CancellationToken ct)
    {
        var request = ctx.Request;
        if (request.ContentLength > MaxUploadBytes || !request.HasFormContentType)
            return (null, null, request.HasFormContentType
                ? Results.Json(new { message = "Each image can be at most 3 MB." }, statusCode: StatusCodes.Status413PayloadTooLarge)
                : Results.BadRequest(new { message = "Send the image as multipart form data with fields \"file\" and \"name\"." }));

        var sizeLimit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (sizeLimit is { IsReadOnly: false }) sizeLimit.MaxRequestBodySize = MaxUploadBytes;

        IFormCollection form;
        try { form = await request.ReadFormAsync(ct); }
        catch (Exception ex) when (ex is InvalidDataException or BadHttpRequestException or IOException)
        {
            return (null, null, Results.Json(new { message = "The upload is too large or malformed." }, statusCode: StatusCodes.Status413PayloadTooLarge));
        }

        var file = form.Files.GetFile("file");
        if (file is null) return (null, null, Results.BadRequest(new { message = "The form needs a \"file\" field." }));
        if (file.Length > AssetService.MaxAssetBytes)
            return (null, null, Results.Json(new { message = "Each image can be at most 3 MB." }, statusCode: StatusCodes.Status413PayloadTooLarge));

        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer, ct);
        return (form, buffer.ToArray(), null);
    }

    private static DesignerCaller Caller(HttpContext ctx) => DesignerCaller.From(ctx.User);

    /// <summary>Reads a JSON body with a hard size cap (413 when exceeded, 400 when malformed).</summary>
    private static async Task<(T? Body, IResult? Error)> ReadBodyAsync<T>(HttpRequest request, int cap, T? whenEmpty, CancellationToken ct)
        where T : class
    {
        if (request.ContentLength > cap) return (null, TooLarge());
        using var buffer = new MemoryStream();
        var chunk = new byte[8192];
        int read;
        while ((read = await request.Body.ReadAsync(chunk, ct)) > 0)
        {
            buffer.Write(chunk, 0, read);
            if (buffer.Length > cap) return (null, TooLarge());
        }
        if (buffer.Length == 0)
            return whenEmpty is not null ? (whenEmpty, null) : (null, Results.BadRequest(new { message = "A JSON body is required." }));
        try
        {
            var body = JsonSerializer.Deserialize<T>(buffer.ToArray(), Json);
            return body is null ? (null, Results.BadRequest(new { message = "A JSON body is required." })) : (body, null);
        }
        catch (JsonException)
        {
            return (null, Results.BadRequest(new { message = "The request body is not valid JSON of the expected shape." }));
        }

        static IResult TooLarge() =>
            Results.Json(new { message = "The request is too large (256 KB limit)." }, statusCode: StatusCodes.Status413PayloadTooLarge);
    }

    public sealed record CreateDefinitionRequest(string? Name = null, string? TemplateId = null);
    public sealed record SaveDefinitionRequest(JsonElement Content, int Revision);
    public sealed record ContentRequest(JsonElement Content);
    public sealed record UpgradeRequest(JsonElement Definition);
    public sealed record ParseRequest(string? Text, string? Kind);
    public sealed record FormatRequest(JsonElement Node, string? Kind);
    public sealed record SimulateRequest(JsonElement Content, int Players, int Games, JsonElement Options = default, List<string>? Expansions = null);

    /// <summary>What the host chose when starting a table: option values by option id, and the ids of the expansions to play with.</summary>
    public sealed record PlayRequest(JsonElement Options = default, List<string>? Expansions = null);
    public sealed record SharingRequest(string? Visibility, bool AllowCopy);
    public sealed record AddMemberRequest(string? Email, string? Role);
}
