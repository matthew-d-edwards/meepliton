using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Meepliton.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddDefinitionExtends : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ExtendsId",
                table: "game_definitions",
                type: "text",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_game_definitions_ExtendsId",
                table: "game_definitions",
                column: "ExtendsId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_game_definitions_ExtendsId",
                table: "game_definitions");

            migrationBuilder.DropColumn(
                name: "ExtendsId",
                table: "game_definitions");
        }
    }
}
