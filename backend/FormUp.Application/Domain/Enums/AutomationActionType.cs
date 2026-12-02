namespace FormUp.Application.Domain.Enums;

/// <summary>
/// What an automation rule asks of the client.
/// </summary>
public enum AutomationActionType
{
    /// <summary>Send a questionnaire to fill in.</summary>
    SendForm = 0,

    /// <summary>Ask for progress photos.</summary>
    RequestProgressPhotos = 1,

    /// <summary>Ask for body measurements.</summary>
    RequestMeasurements = 2,

    /// <summary>Ask the client to pay (a payment event only).</summary>
    RequestPayment = 3,

    /// <summary>Tell the coach a client's payment is due or overdue (a payment event only).</summary>
    NotifyCoachPayment = 4,
}
