namespace FormUp.Application.Features.Auth.ChangeUnverifiedEmail;

/// <summary>
/// Request for changing the email address of an unverified account.
/// </summary>
public class ChangeUnverifiedEmailRequest
{
    /// <summary>The corrected email address.</summary>
    public string NewEmail { get; set; } = string.Empty;

    /// <summary>The account's current password, required to change the address.</summary>
    public string CurrentPassword { get; set; } = string.Empty;
}
