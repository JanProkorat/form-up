using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Identity;

namespace FormUp.Application.Domain.Entities;

/// <summary>
/// Application user extending ASP.NET Identity with Form Up-specific properties.
/// </summary>
public class ApplicationUser : IdentityUser<Guid>
{
    /// <summary>
    /// User's first name.
    /// </summary>
    [MaxLength(50)]
    public string FirstName { get; set; } = string.Empty;

    /// <summary>
    /// User's last name.
    /// </summary>
    [MaxLength(50)]
    public string LastName { get; set; } = string.Empty;

    /// <summary>
    /// Date and time when the user account was created.
    /// </summary>
    public DateTime DateCreated { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Date and time when the user account was last updated.
    /// </summary>
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// Indicates whether the user account is active.
    /// </summary>
    public bool IsActive { get; set; } = true;

    /// <summary>
    /// Indicates whether the user has given GDPR consent for personal data processing (Art. 6 GDPR).
    /// Required for all roles.
    /// </summary>
    public bool GdprConsent { get; set; }

    /// <summary>
    /// Date and time when the user gave GDPR personal-data consent.
    /// </summary>
    public DateTime? GdprConsentDate { get; set; }

    /// <summary>
    /// Indicates whether the user has given explicit consent for processing health data under GDPR Art. 9.
    /// Null for coach roles (not applicable); true for clients who have consented.
    /// </summary>
    public bool? HealthDataConsent { get; set; }

    /// <summary>
    /// Date and time when the user gave Art. 9 health-data consent. Set only when HealthDataConsent is true.
    /// </summary>
    public DateTime? HealthDataConsentDate { get; set; }

    /// <summary>
    /// Navigation property to the user's professional profile (if the user is a trainer or nutritionist).
    /// </summary>
    public ProfessionalProfile? ProfessionalProfile { get; set; }

    /// <summary>
    /// Navigation property to the user's client profile (if the user is a client).
    /// </summary>
    public ClientProfile? ClientProfile { get; set; }

    /// <summary>Lifetime cap on verification emails per account, including the original.</summary>
    public const int MaxVerificationEmails = 4;

    /// <summary>
    /// Number of verification emails sent to this user (including the original). Max 4.
    /// </summary>
    public int VerificationEmailsSent { get; set; }

    /// <summary>
    /// User's IANA time zone identifier (e.g. "Europe/Prague"). Defaults to "Europe/Prague".
    /// </summary>
    [MaxLength(100)]
    public string TimeZone { get; set; } = "Europe/Prague";

    /// <summary>
    /// URL of the user's avatar blob in storage (null if no avatar has been set).
    /// </summary>
    [MaxLength(500)]
    public string? AvatarBlobUrl { get; set; }

    /// <summary>
    /// The user's UI locale ("cs", "en", or "de"), captured opportunistically from the
    /// <c>Accept-Language</c> header on authenticated requests (see
    /// <see cref="Middleware.LocaleCaptureMiddleware"/>). Null until the user's first
    /// authenticated request after this column was introduced; callers that need to
    /// localize content for this user should fall back to "en" when null (#788).
    /// </summary>
    [MaxLength(2)]
    public string? Language { get; set; }

    /// <summary>
    /// UTC time of the last password change or reset. Null if the password was never changed after registration.
    /// </summary>
    public DateTime? PasswordChangedAt { get; set; }

    /// <summary>
    /// Collection of refresh tokens issued to this user.
    /// </summary>
    public ICollection<RefreshToken> RefreshTokens { get; set; } = [];
}
