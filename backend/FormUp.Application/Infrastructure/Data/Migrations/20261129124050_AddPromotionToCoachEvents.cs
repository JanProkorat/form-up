using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FormUp.Application.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddPromotionToCoachEvents : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<long>(
                name: "promotion_id",
                table: "coach_events",
                type: "bigint",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_coach_events_promotion_id",
                table: "coach_events",
                column: "promotion_id");

            migrationBuilder.AddForeignKey(
                name: "fk_coach_events_promotions_promotion_id",
                table: "coach_events",
                column: "promotion_id",
                principalTable: "promotions",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_coach_events_promotions_promotion_id",
                table: "coach_events");

            migrationBuilder.DropIndex(
                name: "ix_coach_events_promotion_id",
                table: "coach_events");

            migrationBuilder.DropColumn(
                name: "promotion_id",
                table: "coach_events");
        }
    }
}
