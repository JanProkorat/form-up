using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace FormUp.Application.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddExpoPushReceipts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "expo_push_receipts",
                columns: table => new
                {
                    id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    receipt_id = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    device_push_token_id = table.Column<long>(type: "bigint", nullable: false),
                    date_created = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    date_updated = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_expo_push_receipts", x => x.id);
                    table.ForeignKey(
                        name: "fk_expo_push_receipts_device_push_tokens_device_push_token_id",
                        column: x => x.device_push_token_id,
                        principalTable: "device_push_tokens",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_expo_push_receipts_date_created",
                table: "expo_push_receipts",
                column: "date_created");

            migrationBuilder.CreateIndex(
                name: "ix_expo_push_receipts_device_push_token_id",
                table: "expo_push_receipts",
                column: "device_push_token_id");

            migrationBuilder.CreateIndex(
                name: "ix_expo_push_receipts_receipt_id",
                table: "expo_push_receipts",
                column: "receipt_id",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "expo_push_receipts");
        }
    }
}
