using System.Text;
using System.Text.Json;

namespace Meepliton.Engine;

/// <summary>The full definition pipeline: size check, load, bind, normalize.</summary>
internal static class DefinitionCompiler
{
    public static ValidationResult Validate(JsonElement definition, EngineLimits limits)
    {
        var bag = new DiagnosticBag();
        try
        {
            var raw = definition.GetRawText();
            if (Encoding.UTF8.GetByteCount(raw) > limits.MaxDefinitionBytes)
            {
                bag.Error("", $"The definition is larger than {limits.MaxDefinitionBytes / 1024} KB.");
                return new ValidationResult(bag.Items, null, null);
            }

            var model = DefinitionLoader.Load(definition, bag, limits);
            if (model is not null) Binder.Check(model, bag);
            if (model is null || bag.HasErrors) return new ValidationResult(bag.Items, null, null);

            var bytes = Normalizer.Write(model);
            return new ValidationResult(bag.Items, JsonDocument.Parse(bytes), new CompiledGame(model, bytes));
        }
        catch (Exception e) when (e is not OutOfMemoryException)
        {
            bag.Error("", "The definition could not be checked: " + e.Message);
            return new ValidationResult(bag.Items, null, null);
        }
    }
}
