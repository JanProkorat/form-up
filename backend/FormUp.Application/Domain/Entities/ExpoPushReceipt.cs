using System.ComponentModel.DataAnnotations;
using FormUp.Application.Domain.Common;

namespace FormUp.Application.Domain.Entities;

/// <summary>
/// An Expo push ticket id waiting for its delivery receipt, kept so a late <c>DeviceNotRegistered</c> can prune the token.
/// </summary>
public class ExpoPushReceipt : TimestampableEntity
{
    /// <summary>
    /// The Expo ticket id the receipt is fetched by.
    /// </summary>
    [MaxLength(64)]
    public string ReceiptId { get; set; } = string.Empty;

    /// <summary>
    /// Internal id of the push token the message was sent to.
    /// </summary>
    public long DevicePushTokenId { get; set; }

    /// <summary>
    /// Navigation property to the push token.
    /// </summary>
    public DevicePushToken DevicePushToken { get; set; } = null!;
}
