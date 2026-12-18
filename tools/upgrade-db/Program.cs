// One-off: rewrites every stored game definition in the current schemaVersion and spelling (GameEngine.UpgradeDefinition,
// format reference 34.4): game_definitions."Content", and the definition pinned in each room's "GameState" and "GameOptions".
// Usage: MEEPLITON_CONNECTION_STRING="Host=...;Database=...;Username=...;Password=..." dotnet run --project tools/upgrade-db [-- --write]
// Without --write nothing is changed (the transaction is read only): it prints what would be. With --write everything that
// can be upgraded is written in one transaction. Exit code 0: all current afterwards; 1: could not run; 2: some rows cannot be upgraded.
// A definition's revision is left as it is: it is the same game (the same content hash).
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Npgsql;

var write = args.Contains("--write");
if (args.Any(a => a != "--write"))
{
    Console.Error.WriteLine("Usage: upgrade-db [--write]   (the database is named by the MEEPLITON_CONNECTION_STRING environment variable)");
    return 1;
}
var connectionString = Environment.GetEnvironmentVariable("MEEPLITON_CONNECTION_STRING");
if (string.IsNullOrWhiteSpace(connectionString))
{
    Console.Error.WriteLine("Set MEEPLITON_CONNECTION_STRING to the database to upgrade.");
    return 1;
}

var deep = new JsonDocumentOptions { MaxDepth = 1024 };
int changed = 0, current = 0, failed = 0;

await using var db = new NpgsqlConnection(connectionString);
await db.OpenAsync();
await using var tx = await db.BeginTransactionAsync();
if (!write) await Run("SET TRANSACTION READ ONLY");
Console.WriteLine($"{(write ? "Writing" : "Dry run (nothing is written; pass --write to write)")}: database '{db.Database}' on {db.Host}, to schemaVersion {GameEngine.SchemaVersion}.");

// What is stored, read whole before anything is written: (table, id, what it is called, column, json).
var rows = new List<(string Table, string Id, string Name, string Column, string Json)>();
await Read("""SELECT "Id", "Name", "Content"::text FROM game_definitions ORDER BY "Id" """, "game_definitions", "Content");
await Read("""SELECT "Id"::text, "GameId", "GameState"::text FROM rooms WHERE "GameState" ? 'definition' ORDER BY "Id" """, "rooms", "GameState");
await Read("""SELECT "Id"::text, "GameId", "GameOptions"::text FROM rooms WHERE "GameOptions" ? 'definition' ORDER BY "Id" """, "rooms", "GameOptions");

foreach (var row in rows)
{
    using var stored = JsonDocument.Parse(row.Json, deep);
    // A room keeps its definition inside its state and its options; a definition row is one itself.
    var holder = row.Table == "rooms";
    var definition = holder ? stored.RootElement.GetProperty("definition") : stored.RootElement;
    var result = GameEngine.UpgradeDefinition(definition);
    using var upgraded = result.Definition;
    var where = $"{row.Table} {row.Id} {row.Column} ('{row.Name}')";
    if (upgraded is null)
    {
        failed++;
        Console.WriteLine($"CANNOT UPGRADE {where}: {string.Join("; ", result.Diagnostics.Select(d => $"{d.Path}: {d.Message}"))}");
        continue;
    }
    if (result.From == result.To)
    {
        current++;
        continue;
    }
    changed++;
    var differs = definition.EnumerateObject()
        .Where(p => !upgraded.RootElement.TryGetProperty(p.Name, out var now) || !JsonElement.DeepEquals(p.Value, now)).Select(p => p.Name);
    Console.WriteLine($"{where}: schemaVersion {result.From} -> {result.To}; changes in: {string.Join(", ", differs)}");
    if (!write) continue;

    string json;
    if (holder)
    {
        var node = JsonNode.Parse(row.Json, documentOptions: deep)!;
        node["definition"] = JsonNode.Parse(upgraded.RootElement.GetRawText(), documentOptions: deep);
        json = node.ToJsonString(new JsonSerializerOptions { MaxDepth = 1024 });
    }
    else json = upgraded.RootElement.GetRawText();
    await using var update = new NpgsqlCommand($"""UPDATE {row.Table} SET "{row.Column}" = @json::jsonb WHERE "Id"::text = @id""", db, tx);
    update.Parameters.AddWithValue("json", json);
    update.Parameters.AddWithValue("id", row.Id);
    if (await update.ExecuteNonQueryAsync() != 1) throw new InvalidOperationException($"{where} was not there to write.");
}

if (write) await tx.CommitAsync();
Console.WriteLine($"{changed} {(write ? "upgraded" : "would be upgraded")}, {current} already current, {failed} cannot be upgraded.");
return failed > 0 ? 2 : 0;

async Task Run(string sql)
{
    await using var command = new NpgsqlCommand(sql, db, tx);
    await command.ExecuteNonQueryAsync();
}

async Task Read(string sql, string table, string column)
{
    await using var command = new NpgsqlCommand(sql, db, tx);
    await using var reader = await command.ExecuteReaderAsync();
    while (await reader.ReadAsync()) rows.Add((table, reader.GetString(0), reader.GetString(1), column, reader.GetString(2)));
}
