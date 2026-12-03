using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Features.Trainers.GetCoachOverview;

/// <summary>
/// The coach overview page summary: what needs attention across the caller's clients, and the setup checklist.
/// </summary>
public class GetCoachOverviewResponse
{
    /// <summary>
    /// Requested payments past their due date. Null when the coach's plan does not include payments.
    /// </summary>
    public CoachOverviewPaymentRow? OverduePayments { get; set; }

    /// <summary>
    /// Submitted onboarding and questionnaire answers the coach has not marked as reviewed.
    /// </summary>
    public CoachOverviewClientRow UnseenFormAnswers { get; set; } = new();

    /// <summary>
    /// Offline-sync conflicts on the caller's plans that nobody has reviewed yet.
    /// </summary>
    public CoachOverviewClientRow OfflineSyncConflicts { get; set; } = new();

    /// <summary>
    /// The coach's setup checklist.
    /// </summary>
    public CoachOverviewChecklist Checklist { get; set; } = new();
}

/// <summary>
/// One overview row counting items and the clients behind them, with the longest-waiting clients listed.
/// </summary>
public class CoachOverviewClientRow
{
    /// <summary>
    /// How many items are waiting.
    /// </summary>
    public int Count { get; set; }

    /// <summary>
    /// How many distinct clients those items belong to.
    /// </summary>
    public int ClientCount { get; set; }

    /// <summary>
    /// Up to three clients, the longest-waiting first, one entry per client.
    /// </summary>
    public List<CoachOverviewClientItem> Items { get; set; } = [];
}

/// <summary>
/// A client listed in an overview row.
/// </summary>
public class CoachOverviewClientItem
{
    /// <summary>
    /// Public id of the client profile.
    /// </summary>
    public Guid ClientId { get; set; }

    /// <summary>
    /// The client's display name.
    /// </summary>
    public string Name { get; set; } = string.Empty;
}

/// <summary>
/// The overdue-payments row: like <see cref="CoachOverviewClientRow"/>, with the payment behind each client.
/// </summary>
public class CoachOverviewPaymentRow
{
    /// <summary>
    /// How many payments are overdue.
    /// </summary>
    public int Count { get; set; }

    /// <summary>
    /// How many distinct clients those payments belong to.
    /// </summary>
    public int ClientCount { get; set; }

    /// <summary>
    /// Up to three clients, the longest-overdue first, one entry per client.
    /// </summary>
    public List<CoachOverviewPaymentItem> Items { get; set; } = [];
}

/// <summary>
/// A client's longest-overdue payment.
/// </summary>
public class CoachOverviewPaymentItem
{
    /// <summary>
    /// Public id of the client profile.
    /// </summary>
    public Guid ClientId { get; set; }

    /// <summary>
    /// The client's display name.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// The amount requested.
    /// </summary>
    public decimal Amount { get; set; }

    /// <summary>
    /// The payment currency.
    /// </summary>
    public PaymentCurrency Currency { get; set; }

    /// <summary>
    /// The date the payment fell due.
    /// </summary>
    public DateOnly DueDate { get; set; }
}

/// <summary>
/// The coach's setup checklist.
/// </summary>
public class CoachOverviewChecklist
{
    /// <summary>
    /// Whether the avatar, bio and specializations are all filled in.
    /// </summary>
    public bool ProfileComplete { get; set; }

    /// <summary>
    /// Whether the coach has set a bank account (IBAN and account holder).
    /// </summary>
    public bool BankAccountSet { get; set; }

    /// <summary>
    /// Whether the coach has at least one package that is not archived.
    /// </summary>
    public bool HasPackage { get; set; }

    /// <summary>
    /// Whether the coach has ever had a client, including ended collaborations.
    /// </summary>
    public bool HasAnyClient { get; set; }
}
