using System.Text.Json;
using System.Text.Json.Nodes;

namespace Meepliton.Api.Services;

/// <summary>One operation of the JSON Patch subset the MCP tools accept.</summary>
public sealed record PatchOp(string Op, string Path, JsonElement? Value = null, string? From = null);

/// <summary>An operation could not be applied; the whole patch is abandoned.</summary>
public sealed class PatchException(int index, string message) : Exception($"Operation {index} failed: {message}")
{
    public int Index { get; } = index;
}

/// <summary>
/// A JSON Patch subset (add, remove, replace, move, test) over JSON Pointer paths where an array segment may be
/// <c>@id</c>, meaning the element whose <c>id</c> equals it. Operations apply in order to the tree given; the caller
/// passes a copy and drops it when any operation throws.
/// </summary>
public static class JsonPatchById
{
    public const string ProtectedRoot = "builder";

    public static JsonNode Apply(JsonNode root, IReadOnlyList<PatchOp> ops)
    {
        for (var i = 0; i < ops.Count; i++)
        {
            try { Apply(root, ops[i]); }
            catch (PatchException) { throw; }
            catch (Exception ex) when (ex is InvalidOperationException or ArgumentException or FormatException or JsonException)
            {
                throw new PatchException(i, ex.Message);
            }
            catch (PatchStep step)
            {
                throw new PatchException(i, step.Message);
            }
        }
        return root;
    }

    /// <summary>Reads the value at a path (used by get_game); throws <see cref="ArgumentException"/> when it does not exist.</summary>
    public static JsonNode? Read(JsonNode root, string path)
    {
        try
        {
            var node = root;
            foreach (var segment in Split(path)) node = Child(node, segment, path);
            return node;
        }
        catch (PatchStep step)
        {
            throw new ArgumentException(step.Message);
        }
    }

    private sealed class PatchStep(string message) : Exception(message);

    private static void Apply(JsonNode root, PatchOp op)
    {
        var name = op.Op?.ToLowerInvariant();
        if (name is not ("add" or "remove" or "replace" or "move" or "test"))
            throw new PatchStep($"op must be add, remove, replace, move or test (got '{op.Op}').");
        var path = Split(op.Path);
        if (path.Count == 0) throw new PatchStep("path must not be empty; point at a part of the game.");
        if (path[0] == ProtectedRoot) throw new PatchStep("/builder cannot be changed with patch_game; it is the Workshop's block layout.");

        switch (name)
        {
            case "add":
                Put(root, path, RequireValue(op), insert: true, op.Path);
                break;
            case "replace":
                Child(ParentOf(root, path, op.Path), path[^1], op.Path); // must exist
                Put(root, path, RequireValue(op), insert: false, op.Path);
                break;
            case "remove":
                Remove(root, path, op.Path);
                break;
            case "move":
                if (op.From is null) throw new PatchStep("move needs a from path.");
                var from = Split(op.From);
                if (from.Count == 0 || from[0] == ProtectedRoot) throw new PatchStep("from must point inside the game, not at /builder.");
                var moved = Child(ParentOf(root, from, op.From), from[^1], op.From)?.DeepClone();
                Remove(root, from, op.From);
                Put(root, path, moved, insert: true, op.Path);
                break;
            case "test":
                var actual = Child(ParentOf(root, path, op.Path), path[^1], op.Path);
                if (!JsonNode.DeepEquals(actual, RequireValue(op)))
                    throw new PatchStep($"the test at {op.Path} failed: the value there is not the one expected.");
                break;
        }
    }

    private static JsonNode? RequireValue(PatchOp op)
    {
        if (op.Value is not { } value || value.ValueKind == JsonValueKind.Null) throw new PatchStep($"{op.Op} needs a value.");
        return JsonNode.Parse(value.GetRawText());
    }

    private static List<string> Split(string? path)
    {
        if (string.IsNullOrEmpty(path)) return [];
        if (path[0] != '/') throw new PatchStep($"path '{path}' must start with /.");
        return [.. path[1..].Split('/').Select(s => s.Replace("~1", "/").Replace("~0", "~"))];
    }

    private static JsonNode ParentOf(JsonNode root, List<string> path, string text)
    {
        var node = root;
        for (var i = 0; i < path.Count - 1; i++) node = Child(node, path[i], text)
            ?? throw new PatchStep($"nothing to follow at '{path[i]}' in {text}.");
        return node;
    }

    private static JsonNode? Child(JsonNode? node, string segment, string text)
    {
        switch (node)
        {
            case JsonObject obj:
                return obj.TryGetPropertyValue(segment, out var v) ? v : throw new PatchStep($"there is no '{segment}' in {text}.");
            case JsonArray arr:
                return arr[IndexOf(arr, segment, text, allowEnd: false)];
            default:
                throw new PatchStep($"cannot step into a value at '{segment}' in {text}.");
        }
    }

    private static int IndexOf(JsonArray arr, string segment, string text, bool allowEnd)
    {
        if (segment.StartsWith('@'))
        {
            var id = segment[1..];
            for (var i = 0; i < arr.Count; i++)
                if (arr[i] is JsonObject o && o["id"] is JsonValue idv && idv.TryGetValue<string>(out var s) && s == id)
                    return i;
            throw new PatchStep($"no item with id '{id}' in {text}.");
        }
        if (segment == "-" && allowEnd) return arr.Count;
        if (!int.TryParse(segment, out var index) || index < 0) throw new PatchStep($"'{segment}' is not a valid array position in {text}.");
        if (index > arr.Count || (!allowEnd && index == arr.Count)) throw new PatchStep($"position {index} is out of range in {text}.");
        return index;
    }

    private static void Put(JsonNode root, List<string> path, JsonNode? value, bool insert, string text)
    {
        var parent = ParentOf(root, path, text);
        var last = path[^1];
        switch (parent)
        {
            case JsonObject obj:
                obj[last] = value;
                break;
            case JsonArray arr when insert:
                if (last.StartsWith('@')) throw new PatchStep($"to add to an array use '-' or a position, not '{last}'.");
                arr.Insert(IndexOf(arr, last, text, allowEnd: true), value);
                break;
            case JsonArray arr:
                arr[IndexOf(arr, last, text, allowEnd: false)] = value;
                break;
            default:
                throw new PatchStep($"cannot set a value inside a plain value at {text}.");
        }
    }

    private static void Remove(JsonNode root, List<string> path, string text)
    {
        var parent = ParentOf(root, path, text);
        var last = path[^1];
        switch (parent)
        {
            case JsonObject obj:
                if (!obj.Remove(last)) throw new PatchStep($"there is no '{last}' to remove in {text}.");
                break;
            case JsonArray arr:
                arr.RemoveAt(IndexOf(arr, last, text, allowEnd: false));
                break;
            default:
                throw new PatchStep($"nothing to remove at {text}.");
        }
    }
}
