using System.ComponentModel;
using System.Text.Json;
using System.Text.Json.Nodes;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;

namespace Meepliton.Api.Services;

/// <summary>
/// A game's pictures. The bytes go through the same service as the editor's uploads, so its limits and permissions apply;
/// the game's <c>assets</c> list, by which the definition names them, is kept in step and saved like any other change.
/// </summary>
public sealed partial class McpTools
{
    private static readonly string[] PictureTypes = ["image/png", "image/jpeg", "image/webp"];

    [McpServerTool(Name = "list_pictures", ReadOnly = true)]
    [Description("A game's pictures: name, type, size, pixels, and where the game uses each.")]
    public Task<CallToolResult> ListPictures([Description("The game's id.")] string game_id, CancellationToken ct = default) =>
        RunAsync(async (caller, info) =>
        {
            info.DefinitionId = game_id;
            var a = await access.LoadAsync(game_id, caller, ct) ?? throw NotFound();
            var content = Node(a.Def.Content.RootElement).AsObject();
            var list = Ok(await assets.ListAssetsAsync(game_id, caller, ct))!.AsArray();
            // The game's own list names a picture; the name it was uploaded with stands only for one the game does not list.
            var named = list.OfType<JsonObject>().Select(p => (Picture: p, Names: PictureRefs.NamesOf(content, p["id"]!.GetValue<string>()))).ToList();
            var uses = PictureRefs.Uses(content, named.SelectMany(n => n.Names));
            foreach (var (p, names) in named)
            {
                if (names.Count > 0) p["name"] = names[0];
                p["usedIn"] = new JsonArray([.. names.SelectMany(n => uses[n]).Distinct().Select(u => (JsonNode)u)]);
            }
            return (object)new JsonObject { ["revision"] = a.Def.Revision, ["pictures"] = list.DeepClone() };
        });

    [McpServerTool(Name = "upload_picture", Destructive = false)]
    [Description("Add a PNG, JPEG or WebP picture to a game, up to 3 MB and 4096 x 4096. The definition can then name it (style.cover, style.cardBackImage, view.card.shows, ...). Returns the game's new revision.")]
    public Task<CallToolResult> UploadPicture(
        [Description("The game's id.")] string game_id,
        [Description("The revision you last read.")] int revision,
        [Description("1-40 of a-z, 0-9, - and _.")] string name,
        [Description("The file as base64, or a data: URL.")] string data,
        CancellationToken ct = default) =>
        RunAsync(async (caller, info) => await CheckedAsync(caller, async () =>
            {
                info.DefinitionId = game_id;
                var bytes = Decode(data);
                if (AssetService.SniffImage(bytes) is not { } type || !PictureTypes.Contains(type))
                    throw Invalid("Only PNG, JPEG and WebP pictures are allowed. The file's own bytes decide, not its name or declared type.");
                var a = await LoadForEditAsync(caller, game_id, revision, ct);
                var content = Node(a.Def.Content.RootElement).AsObject();
                var list = content["assets"] as JsonArray;
                if (list?.Any(x => x?["name"]?.GetValue<string>() == name) == true)
                    throw new McpToolException("conflict", $"This game already has a picture called \"{name}\".");

                // Paid for before the work, so a spent budget costs the server nothing.
                await budgets.ReserveAsync(caller.UserId, "upload_picture", McpBudgets.Kind.Saves, 1, info, ct);
                var made = Ok(await assets.UploadAssetAsync(game_id, caller, name, bytes, ct))!;
                var id = made["id"]!.GetValue<string>();
                var entry = new JsonObject { ["name"] = name, ["id"] = id, ["width"] = made["width"]!.DeepClone(), ["height"] = made["height"]!.DeepClone() };
                if (list is null) content["assets"] = list = [];
                list.Add(entry);
                try
                {
                    var saved = await SaveAsync(a, caller, info, "upload_picture", Element(content), ct);
                    saved["picture"] = made.DeepClone();
                    return (object)saved;
                }
                catch
                {
                    // Nothing names it, so it must not stay behind and count against the limits.
                    await assets.DeleteAssetAsync(game_id, id, caller, CancellationToken.None);
                    throw;
                }
            }, ct));

    [McpServerTool(Name = "rename_picture", Destructive = true)]
    [Description("Rename a picture; every look that names it follows. Returns the game's new revision.")]
    public Task<CallToolResult> RenamePicture(
        [Description("The game's id.")] string game_id,
        [Description("The revision you last read.")] int revision,
        [Description("The picture's name now.")] string name,
        [Description("Its new name: 1-40 of a-z, 0-9, - and _.")] string new_name,
        CancellationToken ct = default) =>
        RunAsync(async (caller, info) => await CheckedAsync(caller, async () =>
            {
                info.DefinitionId = game_id;
                var (a, content, id) = await PictureAsync(caller, game_id, revision, name, ct);
                var inRules = PictureRefs.Uses(content, name)
                    .Where(u => u.StartsWith("components", StringComparison.Ordinal) || u.StartsWith("rules:", StringComparison.Ordinal)).ToList();
                if (inRules.Count > 0)
                    throw new McpToolException("conflict", $"Pieces or rules say \"{name}\" themselves ({string.Join(", ", inRules.Take(5))}). Change those with patch_game first.");
                if (!AssetService.IsName(new_name)) throw Invalid("The name must be 1-40 characters: lowercase letters, digits, - or _.");
                if (content["assets"] is JsonArray list && list.Any(x => x?["name"]?.GetValue<string>() == new_name))
                    throw new McpToolException("conflict", $"This game already has a picture called \"{new_name}\".");

                PictureRefs.Walk(content, name, (_, _) => new_name);
                foreach (var x in (content["assets"] as JsonArray)!.OfType<JsonObject>())
                    if (x["id"]?.GetValue<string>() == id && x["name"]?.GetValue<string>() == name) x["name"] = new_name;
                return (object)await SaveAsync(a, caller, info, "rename_picture", Element(content), ct);
            }, ct));

    [McpServerTool(Name = "delete_picture", Destructive = true)]
    [Description("Delete a picture no part of the game uses; refused, saying where, while one does. Returns the game's new revision.")]
    public Task<CallToolResult> DeletePicture(
        [Description("The game's id.")] string game_id,
        [Description("The revision you last read.")] int revision,
        [Description("The picture's name.")] string name,
        CancellationToken ct = default) =>
        RunAsync(async (caller, info) => await CheckedAsync(caller, async () =>
            {
                info.DefinitionId = game_id;
                var (a, content, id) = await PictureAsync(caller, game_id, revision, name, ct);
                var named = PictureRefs.NamesOf(content, id);
                var (uses, _) = await assets.UsesAsync(a.Def, id, [], ct);
                if (await assets.RoomsOpenAsync(a.Def, ct))
                    throw new McpToolException("conflict", "This game has open rooms, which show its pictures. Close them first.");
                if (uses.Count > 0)
                    throw new McpToolException("conflict", $"\"{name}\" is still used; change these with patch_game first.",
                        new JsonObject { ["usedIn"] = new JsonArray([.. uses.Take(20).Select(u => (JsonNode)u)]) });
                foreach (var x in (content["assets"] as JsonArray)?.OfType<JsonObject>().Where(x => x["id"]?.GetValue<string>() == id).ToList() ?? [])
                    x.Parent!.AsArray().Remove(x);
                var saved = await SaveAsync(a, caller, info, "delete_picture", Element(content), ct);
                Ok(await assets.DeleteAssetAsync(game_id, id, caller, ct, [.. named]));
                return (object)saved;
            }, ct));

    /// <summary>A picture of a game the caller may change: the game, a copy of its definition to edit, and the picture's id.</summary>
    private async Task<(DefinitionPermissions, JsonObject, string)> PictureAsync(DesignerCaller caller, string gameId, int revision, string name, CancellationToken ct)
    {
        var a = await LoadForEditAsync(caller, gameId, revision, ct);
        var content = Node(a.Def.Content.RootElement).AsObject();
        var rows = Ok(await assets.ListAssetsAsync(gameId, caller, ct))!.AsArray();
        var id = PictureRefs.IdOf(content, name)
            ?? rows.FirstOrDefault(p => p!["name"]!.GetValue<string>() == name && PictureRefs.NameOf(content, p["id"]!.GetValue<string>()) is null)?["id"]!.GetValue<string>();
        return id is not null && rows.Any(p => p!["id"]!.GetValue<string>() == id)
            ? (a, content, id)
            : throw new McpToolException("not_found", "This game has no picture of that name.");
    }

    private static byte[] Decode(string data)
    {
        var text = data ?? "";
        if (text.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            var comma = text.IndexOf(',');
            if (comma < 0 || !text[..comma].EndsWith(";base64", StringComparison.OrdinalIgnoreCase)) throw Invalid("A data: URL must be base64.");
            text = text[(comma + 1)..];
        }
        if (text.Length > AssetService.MaxAssetBytes / 3 * 4 + 1024) throw new McpToolException("too_large", "Each picture can be at most 3 MB.");
        try { return Convert.FromBase64String(text); }
        catch (FormatException) { throw Invalid("data must be base64."); }
    }
}
