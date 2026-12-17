using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Meepliton.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddDesignerAccessAndAssets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "AllowCopy",
                table: "game_definitions",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "Visibility",
                table: "game_definitions",
                type: "text",
                nullable: false,
                defaultValue: "private");

            migrationBuilder.CreateTable(
                name: "game_assets",
                columns: table => new
                {
                    Id = table.Column<string>(type: "text", nullable: false),
                    DefinitionId = table.Column<string>(type: "text", nullable: false),
                    OwnerId = table.Column<string>(type: "text", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    ContentType = table.Column<string>(type: "text", nullable: false),
                    Size = table.Column<int>(type: "integer", nullable: false),
                    Data = table.Column<byte[]>(type: "bytea", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_game_assets", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "game_definition_members",
                columns: table => new
                {
                    Id = table.Column<string>(type: "text", nullable: false),
                    DefinitionId = table.Column<string>(type: "text", nullable: false),
                    UserId = table.Column<string>(type: "text", nullable: false),
                    Role = table.Column<string>(type: "text", nullable: false),
                    AddedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_game_definition_members", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_game_assets_DefinitionId",
                table: "game_assets",
                column: "DefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_game_definition_members_DefinitionId_UserId",
                table: "game_definition_members",
                columns: new[] { "DefinitionId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_game_definition_members_UserId",
                table: "game_definition_members",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "game_assets");

            migrationBuilder.DropTable(
                name: "game_definition_members");

            migrationBuilder.DropColumn(
                name: "AllowCopy",
                table: "game_definitions");

            migrationBuilder.DropColumn(
                name: "Visibility",
                table: "game_definitions");
        }
    }
}
