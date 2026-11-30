using FormUp.Application.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FormUp.Application.Infrastructure.Data.Configurations;

/// <summary>
/// EF Core configuration for <see cref="ExpoPushReceipt"/>.
/// </summary>
public class ExpoPushReceiptConfiguration : IEntityTypeConfiguration<ExpoPushReceipt>
{
    /// <inheritdoc />
    public void Configure(EntityTypeBuilder<ExpoPushReceipt> builder)
    {
        builder.HasKey(r => r.Id);

        builder.Property(r => r.ReceiptId)
            .IsRequired()
            .HasMaxLength(64);

        builder.HasIndex(r => r.ReceiptId)
            .IsUnique()
            .HasDatabaseName("ix_expo_push_receipts_receipt_id");

        builder.HasIndex(r => r.DevicePushTokenId)
            .HasDatabaseName("ix_expo_push_receipts_device_push_token_id");

        // The poller filters and orders by age.
        builder.HasIndex(r => r.DateCreated)
            .HasDatabaseName("ix_expo_push_receipts_date_created");

        // Deleting a token (user logout, pruning) removes its pending receipts.
        builder.HasOne(r => r.DevicePushToken)
            .WithMany()
            .HasForeignKey(r => r.DevicePushTokenId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
