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

    /// <summary>The <see cref="AssetService.AddSpacesAsync"/> answer, or "busy" when no slot came free for reading the rules.</summary>
    private async Task<bool> AddSpacesAsync(DesignerCaller caller, IEnumerable<JsonObject> games, CancellationToken ct) =>
        await assets.AddSpacesAsync(caller, games, ct) ?? throw new McpToolException("busy", "Games are being checked already. Try again in a moment.");

    [McpServerTool(Name = "list_pictures", ReadOnly = true)]
    [Description("A game's pictures: name, type, size, pixels, where the game names each in words (usedIn, at most 20, and usedInCount). mayBeUsedByRules: the game's rules build picture names, so a picture no field names may still be shown.")]
    public Task<CallToolResult> ListPictures([Description("The game's id.")] string game_id, CancellationToken ct = default) =>
        RunAsync(async (caller, info) =>
        {
            info.DefinitionId = game_id;
            var a = await access.LoadAsync(game_id, caller, ct) ?? throw NotFound();
            var content = Node(a.Def.Content.RootElement).AsObject();
            var list = Ok(await assets.ListAssetsAsync(game_id, caller, ct))!.AsArray();
            var found = PictureRefs.Read(content);
            foreach (var p in list.OfType<JsonObject>())
            {
                // The game's own list names a picture; the name it was uploaded with stands only for one the game does not list.
                var names = PictureRefs.NamesOf(content, p["id"]!.GetValue<string>());
                if (names.Count > 0) p["name"] = names[0];
                var use = found.Of(names);
                p["usedIn"] = new JsonArray([.. use.Where.Select(u => (JsonNode)u)]);
                p["usedInCount"] = use.Count;
            }
            // Everything from the database has been read by now: only reading the rules takes a check's slot.
            var built = found.BuiltByLooks || await AddSpacesAsync(caller, [content], ct);
            return (object)new JsonObject { ["revision"] = a.Def.Revision, ["mayBeUsedByRules"] = built, ["pictures"] = list.DeepClone() };
        });

    [McpServerTool(Name = "upload_picture", Destructive = false)]
    [Description("Add a PNG, JPEG or WebP picture to a game, up to 3 MB and 4096 x 4096. The definition can then name it (style.cover, style.cardBackImage, view.card.shows, ...). Returns the game's new revision.")]
    public Task<CallToolResult> UploadPicture(
        [Description("The game's id.")] string game_id,
        [Description("The revision you last read.")] int revision,
        [Description("1-40 of a-z, 0-9, - and _.")] string name,
        [Description("The file as base64, or a data: URL.")] string data,
        CancellationToken ct = default) =>
        RunAsync(async (caller, info) =>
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
                // The picture is stored under the owner's lock with no check's slot held; the slot is taken for the save alone.
                var made = Ok(await assets.UploadAssetAsync(game_id, caller, name, bytes, ct))!;
                var id = made["id"]!.GetValue<string>();
                var entry = new JsonObject { ["name"] = name, ["id"] = id, ["width"] = made["width"]!.DeepClone(), ["height"] = made["height"]!.DeepClone() };
                if (list is null) content["assets"] = list = [];
                list.Add(entry);
                try
                {
                    var saved = (JsonObject)await CheckedAsync(caller, async () => await SaveAsync(a, caller, info, "upload_picture", Element(content), ct), ct);
                    saved["picture"] = made.DeepClone();
                    return (object)saved;
                }
                catch
                {
                    // Nothing names it, so it must not stay behind and count against the limits. Whatever becomes of that, the
                    // caller hears why the save failed.
                    try { await assets.DiscardUnsavedAsync(game_id, id, CancellationToken.None); }
                    catch (Exception cleanup) { log.LogError(cleanup, "Picture {AssetId} of game {GameId} could not be removed after its save failed", id, game_id); }
                    throw;
                }
            });

    [McpServerTool(Name = "rename_picture", Destructive = true)]
    [Description("Rename a picture; every field that names it follows, in this game and in the expansions of it you may edit. Returns the game's new revision, and mayBeUsedByRules: true when rules build picture names (those are not followed; check them).")]
    public Task<CallToolResult> RenamePicture(
        [Description("The game's id.")] string game_id,
        [Description("The revision you last read.")] int revision,
        [Description("The picture's name now.")] string name,
        [Description("Its new name: 1-40 of a-z, 0-9, - and _.")] string new_name,
        CancellationToken ct = default) =>
        RunAsync(async (caller, info) =>
            {
                info.DefinitionId = game_id;
                var (a, content, id) = await PictureAsync(caller, game_id, revision, name, ct);
                if (!AssetService.IsName(new_name)) throw Invalid("The name must be 1-40 characters: lowercase letters, digits, - or _.");
                if (content["assets"] is JsonArray list && list.Any(x => x?["name"]?.GetValue<string>() == new_name))
                    throw new McpToolException("conflict", $"This game already has a picture called \"{new_name}\".");

                var before = (JsonObject)content.DeepClone();
                PictureRefs.Rename(content, id, name, new_name);
                try
                {
                    // The expansions the caller may edit change with the game, in the one write of the save below.
                    var read = await assets.RenameInExpansionsAsync(a.Def, caller, id, name, new_name, ct);
                    var built = read.Prepend(before).Any(g => PictureRefs.Read(g).BuiltByLooks) || await AddSpacesAsync(caller, read.Prepend(before), ct);
                    var saved = (JsonObject)await CheckedAsync(caller, async () => await SaveAsync(a, caller, info, "rename_picture", Element(content), ct), ct);
                    saved["mayBeUsedByRules"] = built;
                    return (object)saved;
                }
                catch
                {
                    assets.Forget();
                    throw;
                }
            });

    [McpServerTool(Name = "delete_picture", Destructive = true)]
    [Description("Delete a picture no field names in the game or the expansions of it you may edit; refused, saying where in words (usedIn, at most 20, and usedInCount), while one does. When the game's rules build picture names the refusal says mayBeUsedByRules: true; check the rules, then call again with confirm: true. Returns the game's new revision.")]
    public Task<CallToolResult> DeletePicture(
        [Description("The game's id.")] string game_id,
        [Description("The revision you last read.")] int revision,
        [Description("The picture's name.")] string name,
        [Description("True to delete a picture that rules may still use.")] bool confirm = false,
        CancellationToken ct = default) =>
        RunAsync(async (caller, info) =>
            {
                info.DefinitionId = game_id;
                var (_, _, id) = await PictureAsync(caller, game_id, revision, name, ct);
                await budgets.ReserveAsync(caller.UserId, "delete_picture", McpBudgets.Kind.Saves, 1, info, ct);
                // One transaction: the picture's row, its entry in the game's list and the revisions of what was read.
                return (object)Ok(await assets.DeleteAssetAsync(game_id, id, caller, confirm, ct, revision, unlist: true))!;
            });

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
