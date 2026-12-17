using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Meepliton.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddGameResults : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "game_results",
                columns: table => new
                {
                    Id = table.Column<string>(type: "text", nullable: false),
                    RoomId = table.Column<string>(type: "text", nullable: false),
                    GameKey = table.Column<string>(type: "text", nullable: false),
                    GameName = table.Column<string>(type: "text", nullable: false),
                    PlayerId = table.Column<string>(type: "text", nullable: false),
                    Outcome = table.Column<string>(type: "text", nullable: false),
                    PlayerCount = table.Column<int>(type: "integer", nullable: false),
                    FinishedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_game_results", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_game_results_GameKey",
                table: "game_results",
                column: "GameKey");

            migrationBuilder.CreateIndex(
                name: "IX_game_results_PlayerId",
                table: "game_results",
                column: "PlayerId");

            migrationBuilder.CreateIndex(
                name: "IX_game_results_RoomId_PlayerId",
                table: "game_results",
                columns: new[] { "RoomId", "PlayerId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "game_results");
        }
    }
}
