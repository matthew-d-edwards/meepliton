using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Meepliton.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddRoomDefinitionId : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(name: "CustomName", table: "rooms", type: "text", nullable: true);
            migrationBuilder.AddColumn<string>(name: "DefinitionId", table: "rooms", type: "text", nullable: true);

            // Copy the two values out of the options of existing custom rooms.
            migrationBuilder.Sql("""
                UPDATE rooms
                SET "DefinitionId" = "GameOptions"->>'definitionId',
                    "CustomName"   = "GameOptions"->'definition'->'meta'->>'name'
                WHERE "GameId" = 'custom' AND "GameOptions" IS NOT NULL;
                """);

            migrationBuilder.CreateIndex(name: "IX_rooms_DefinitionId", table: "rooms", column: "DefinitionId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(name: "IX_rooms_DefinitionId", table: "rooms");
            migrationBuilder.DropColumn(name: "DefinitionId", table: "rooms");
            migrationBuilder.DropColumn(name: "CustomName", table: "rooms");
        }
    }
}
