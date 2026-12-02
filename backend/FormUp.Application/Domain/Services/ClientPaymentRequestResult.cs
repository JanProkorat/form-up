namespace FormUp.Application.Domain.Services;

/// <summary>
/// How <see cref="ClientPaymentRequester.RequestAsync"/> ended.
/// </summary>
public enum ClientPaymentRequestResult
{
    /// <summary>The payment is now Requested and audited; the caller commits.</summary>
    Requested = 0,

    /// <summary>The payment was already paid; nothing changed.</summary>
    AlreadyPaid = 1,

    /// <summary>The payment was already waived; nothing changed.</summary>
    AlreadyWaived = 2,

    /// <summary>The coach has no IBAN or account holder; nothing changed.</summary>
    BankAccountNotSet = 3,

    /// <summary>The amount is zero, negative, above the maximum or above the currency's price limit; nothing changed.</summary>
    AmountInvalid = 4,

    /// <summary>No variable symbol of the month is left; nothing changed.</summary>
    VariableSymbolExhausted = 5,
}
