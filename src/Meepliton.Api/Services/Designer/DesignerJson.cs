using System.Text.Json;

namespace Meepliton.Api.Services;

/// <summary>
/// How posted JSON is read, by the editor's endpoints and the assistant's tools alike. A key written twice is refused at the
/// door: a definition read as a tree of nodes throws on one long after it was accepted.
/// </summary>
public static class DesignerJson
{
    public static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web) { AllowDuplicateProperties = false };

    /// <summary>True when an object anywhere in the value writes a key twice.</summary>
    public static bool WritesAKeyTwice(JsonElement value)
    {
        if (value.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array)) return false;
        try
        {
            using var read = JsonDocument.Parse(value.GetRawText(), new JsonDocumentOptions { AllowDuplicateProperties = false });
            return false;
        }
        catch (JsonException)
        {
            return true;
        }
    }
}
