using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Services;
using Microsoft.Extensions.Logging;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Turns a payment into a requested one: freezes its figures and the coach's bank details, picks the variable
/// symbol and due date, and audits it. Shared by the coach's request endpoint and the automation worker. It never
/// opens a transaction and never reads the HTTP context: the caller holds the transaction and the coach lock, and
/// tells the client only after it has committed.
/// </summary>
/// <param name="db">Application database context.</param>
/// <param name="audit">Audit logging service.</param>
/// <param name="emailService">Sends the request email.</param>
/// <param name="logger">Logger for a failed email.</param>
public sealed class ClientPaymentRequester(
    IApplicationDbContext db,
    IAuditService audit,
    IEmailService emailService,
    ILogger<ClientPaymentRequester> logger)
{
    /// <summary>
    /// Whether the coach has what a payment request needs: an IBAN and an account holder.
    /// </summary>
    /// <param name="settings">The coach's payment settings, if any.</param>
    public static bool HasBankAccount(CoachPaymentSettings? settings) =>
        settings is not null && !string.IsNullOrWhiteSpace(settings.Iban) && !string.IsNullOrWhiteSpace(settings.AccountHolder);

    /// <summary>
    /// Freezes the payment as Requested and writes the audit row. The caller owns the transaction and the coach
    /// lock and commits afterwards; on any result other than Requested nothing was changed.
    /// </summary>
    /// <param name="payment">The tracked payment with its assignment loaded.</param>
    /// <param name="settings">The coach's payment settings.</param>
    /// <param name="coachUserId">The coach's user id, recorded as the actor.</param>
    /// <param name="clientFirstName">The client's first name, for the payment message.</param>
    /// <param name="clientLastName">The client's last name, for the payment message.</param>
    /// <param name="remoteIp">The caller's IP address; null for an automation.</param>
    /// <param name="channels">Comma-separated channels recorded in the audit row.</param>
    /// <param name="amountOverride">An amount that replaces the payment's own; null keeps it.</param>
    /// <param name="dueDateOverride">A due date that replaces the default; null keeps the payment's own or the default.</param>
    /// <param name="now">The current instant (UTC).</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<ClientPaymentRequestResult> RequestAsync(
        ClientPayment payment,
        CoachPaymentSettings? settings,
        Guid coachUserId,
        string clientFirstName,
        string clientLastName,
        string? remoteIp,
        string channels,
        decimal? amountOverride,
        DateOnly? dueDateOverride,
        DateTime now,
        CancellationToken ct)
    {
        if (payment.Status == ClientPaymentStatus.Paid)
        {
            return ClientPaymentRequestResult.AlreadyPaid;
        }

        if (payment.Status == ClientPaymentStatus.Waived)
        {
            return ClientPaymentRequestResult.AlreadyWaived;
        }

        if (!HasBankAccount(settings))
        {
            return ClientPaymentRequestResult.BankAccountNotSet;
        }

        var today = ClientPaymentSchedule.Today(now);
        var terms = payment.PeriodStart is null
            ? []
            : await ClientPaymentSchedule.LoadTermsAsync(db, payment.ClientPaymentAssignmentId, ct);
        var recurringStarts = await ClientPaymentSchedule.LoadRecurringStartsAsync(
            db, payment.ClientPaymentAssignmentId, ct);
        var figures = ClientPaymentSchedule.FiguresOf(payment, terms, recurringStarts);
        var amount = amountOverride ?? figures.Amount;

        if (amount is not > 0m or > ClientPaymentSchedule.MaxAmount
            || (amountOverride is not null && amountOverride > CoachPackagePricing.MaxPrice(payment.Currency)))
        {
            return ClientPaymentRequestResult.AmountInvalid;
        }

        if (payment.Status == ClientPaymentStatus.Upcoming)
        {
            var reference = payment.PeriodStart ?? payment.DueDate;
            var variableSymbol = await PickVariableSymbolAsync(payment, settings!, reference, ct);

            if (variableSymbol is null)
            {
                return ClientPaymentRequestResult.VariableSymbolExhausted;
            }

            ClientPaymentSchedule.Freeze(payment, terms, recurringStarts);
            payment.VariableSymbol = variableSymbol;
            payment.Message = PaymentMessageComposer.Compose(
                settings!.MessageFormat,
                figures.PackageName ?? "Payment",
                clientFirstName,
                clientLastName,
                reference);
            payment.DueDate = dueDateOverride ?? DefaultDueDate(payment, terms, settings, today);
        }
        else if (dueDateOverride is { } dueDate)
        {
            payment.DueDate = dueDate;
        }

        payment.Amount = amount;
        payment.AccountIban = settings!.Iban;
        payment.AccountHolder = settings.AccountHolder;
        payment.Status = ClientPaymentStatus.Requested;
        payment.RequestedAt = now;
        await db.SaveChangesAsync(ct);

        await ClientPaymentAudit.LogAsync(
            audit,
            coachUserId,
            ClientPaymentAudit.Request,
            payment.ClientPaymentAssignment.PublicId,
            remoteIp,
            new
            {
                paymentId = payment.PublicId,
                period = payment.PeriodStart is { } start ? start.ToString("yyyy-MM") : payment.Title,
                amount = payment.Amount,
                currency = payment.Currency.ToString(),
                detail = payment.DueDate.ToString("yyyy-MM-dd"),
                channels,
            },
            ct);

        return ClientPaymentRequestResult.Requested;
    }

    /// <summary>
    /// Emails the client the request with its QR code. A failed email is logged and returns false; it never
    /// undoes the committed request.
    /// </summary>
    /// <param name="payment">The requested payment.</param>
    /// <param name="clientEmail">The client's address, when the account has one.</param>
    /// <param name="clientLanguage">The client's UI language, when known.</param>
    /// <param name="coachName">The coach's display name.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<bool> TrySendEmailAsync(
        ClientPayment payment, string? clientEmail, string? clientLanguage, string coachName, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(clientEmail))
        {
            return false;
        }

        try
        {
            var qrPayload = SpaydBuilder.Build(
                payment.AccountIban!,
                payment.Amount!.Value,
                payment.VariableSymbol,
                payment.Message,
                payment.DueDate,
                payment.AccountHolder,
                payment.Currency);

            await emailService.SendPaymentRequestEmailAsync(
                new PaymentRequestEmail(
                    clientEmail,
                    clientLanguage ?? "en",
                    coachName,
                    payment.PackageName ?? payment.Title ?? string.Empty,
                    payment.PeriodStart,
                    payment.PeriodEnd,
                    payment.Amount.Value,
                    payment.BasePrice,
                    payment.DiscountLabel,
                    payment.DueDate,
                    payment.AccountIban!,
                    payment.VariableSymbol ?? string.Empty,
                    payment.Message ?? string.Empty,
                    QrCodePngRenderer.Render(qrPayload),
                    PaymentMessageComposer.QrContentId,
                    payment.Currency,
                    payment.IsCustomPrice),
                ct);

            return true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // The log carries ids only: no IBAN, no QR payload, no address.
            logger.LogWarning(ex, "Payment request email failed for payment {PaymentId}", payment.PublicId);
            return false;
        }
    }

    /// <summary>
    /// The template values of the client's payment-requested notification.
    /// </summary>
    /// <param name="payment">The requested payment.</param>
    /// <param name="clientLanguage">The client's UI language, when known.</param>
    /// <param name="coachName">The coach's display name.</param>
    public static Dictionary<string, string> NotificationParameters(
        ClientPayment payment, string? clientLanguage, string coachName)
    {
        var language = clientLanguage ?? "en";

        return new Dictionary<string, string>
        {
            ["coachName"] = coachName,
            ["amount"] = PaymentMessageComposer.FormatAmount(payment.Amount!.Value, language, payment.Currency),
            ["dueDate"] = PaymentMessageComposer.FormatDate(payment.DueDate, language),
            ["paymentId"] = payment.PublicId.ToString(),
        };
    }

    /// <summary>
    /// Picks the symbol the payment is requested under, from the coach's current format; the payment's own
    /// symbol does not count as taken.
    /// </summary>
    private async Task<string?> PickVariableSymbolAsync(
        ClientPayment payment, CoachPaymentSettings settings, DateOnly reference, CancellationToken ct)
    {
        var used = await ClientPaymentSchedule.UsedVariableSymbolsAsync(db, payment.ProfessionalProfileId, reference, ct);

        if (payment.VariableSymbol is not null)
        {
            used.Remove(payment.VariableSymbol);
        }

        return VariableSymbolGenerator.Generate(
            settings.VariableSymbolFormat, reference, payment.ClientPaymentAssignment.ClientNumber, used);
    }

    /// <summary>
    /// The due date when the coach gives none: the period start or the coach's payment term from today,
    /// whichever is later. A one-off payment keeps the due date the coach chose for it.
    /// </summary>
    private static DateOnly DefaultDueDate(
        ClientPayment payment, IReadOnlyCollection<ClientPaymentTerms> terms, CoachPaymentSettings settings, DateOnly today)
    {
        if (payment.PeriodStart is not { } start)
        {
            return payment.DueDate;
        }

        var dueDays = ClientPaymentSchedule.TermsAt(terms, ClientPaymentSchedule.StartOfDayUtc(start))
            ?.CoachPackage.PaymentDueDaysOverride ?? settings.PaymentDueDays;
        var fromToday = today.AddDays(dueDays);

        return fromToday > payment.DueDate ? fromToday : payment.DueDate;
    }
}
