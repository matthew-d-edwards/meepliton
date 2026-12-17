using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Meepliton.Api.Migrations
{
    /// <inheritdoc />
    public partial class UniqueRoomPlayers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Double-submitted joins left one user seated twice. Keep each user's lowest seat, then close the gaps per room.
            migrationBuilder.Sql("""
                DELETE FROM room_players rp
                USING room_players other
                WHERE rp."RoomId" = other."RoomId" AND rp."UserId" = other."UserId"
                  AND (other."SeatIndex" < rp."SeatIndex" OR (other."SeatIndex" = rp."SeatIndex" AND other."Id" < rp."Id"));
                """);
            migrationBuilder.Sql("""
                UPDATE room_players rp
                SET "SeatIndex" = ranked.seat
                FROM (SELECT "Id", (ROW_NUMBER() OVER (PARTITION BY "RoomId" ORDER BY "SeatIndex", "JoinedAt", "Id") - 1)::integer AS seat
                      FROM room_players) ranked
                WHERE rp."Id" = ranked."Id";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_room_players_RoomId_SeatIndex",
                table: "room_players",
                columns: new[] { "RoomId", "SeatIndex" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_room_players_RoomId_UserId",
                table: "room_players",
                columns: new[] { "RoomId", "UserId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(name: "IX_room_players_RoomId_SeatIndex", table: "room_players");
            migrationBuilder.DropIndex(name: "IX_room_players_RoomId_UserId", table: "room_players");
        }
    }
}
