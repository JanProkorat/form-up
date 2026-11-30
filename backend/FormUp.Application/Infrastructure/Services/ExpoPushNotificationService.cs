using System.Net.Http.Json;
using System.Text.Json;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace FormUp.Application.Infrastructure.Services;

/// <summary>
/// Sends push notifications via the Expo Push API.
/// </summary>
public class ExpoPushNotificationService(
    IHttpClientFactory httpClientFactory,
    IApplicationDbContext db,
    IServiceScopeFactory scopeFactory,
    ILogger<ExpoPushNotificationService> logger) : IPushNotificationService
{
    private const string ExpoPushUrl = "https://exp.host/--/api/v2/push/send";
    private const string DeviceNotRegisteredError = "DeviceNotRegistered";

    public async Task SendAsync(Guid userId, string title, string body, object? data = null, CancellationToken ct = default)
    {
        var tokens = await db.DevicePushTokens
            .AsNoTracking()
            .Where(t => t.UserId == userId)
            .Select(t => new PushTokenRow(t.Id, t.Token))
            .ToListAsync(ct);

        if (tokens.Count == 0) return;

        var client = httpClientFactory.CreateClient();

        var messages = tokens.Select(token => new
        {
            to = token.Token,
            title,
            body,
            sound = "default",
            data = data ?? new { }
        }).ToList();

        try
        {
            var response = await client.PostAsJsonAsync(ExpoPushUrl, messages, ct);
            var responseBody = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                // The raw body is never logged: Expo error messages can echo the push token.
                logger.LogWarning(
                    "Expo push failed ({Status}) for user {UserId}, error codes: {ErrorCodes}",
                    response.StatusCode, userId, string.Join(",", ReadRequestErrorCodes(responseBody)));
                return;
            }

            var outcome = ReadTickets(tokens, responseBody);

            if (outcome is null)
            {
                // The push was accepted; an unreadable body only means there are no tickets to act on.
                logger.LogWarning("Expo push response for user {UserId} was not valid JSON; skipping ticket handling", userId);
                return;
            }

            if (outcome.StaleTokens.Count > 0)
            {
                await PruneTokensAsync(userId, outcome.StaleTokens, ct);
            }

            await StoreReceiptsAsync(userId, outcome.Receipts, ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to send Expo push notification to user {UserId}", userId);
        }
    }

    /// <summary>
    /// Reads the tickets: the tokens reported as <c>DeviceNotRegistered</c> and the ids of accepted tickets, whose
    /// receipts are fetched later. Expo returns <c>data</c> tickets in the order the messages were sent (one object
    /// for a single message). Returns <c>null</c> when the body is not valid JSON.
    /// </summary>
    private static TicketOutcome? ReadTickets(IReadOnlyList<PushTokenRow> tokens, string responseBody)
    {
        var outcome = new TicketOutcome([], []);

        JsonDocument document;

        try
        {
            document = JsonDocument.Parse(responseBody);
        }
        catch (JsonException)
        {
            return null;
        }

        using var parsed = document;

        if (document.RootElement.ValueKind != JsonValueKind.Object
            || !document.RootElement.TryGetProperty("data", out var data))
        {
            return outcome;
        }

        var tickets = data.ValueKind == JsonValueKind.Array
            ? data.EnumerateArray().ToList()
            : [data];

        for (var i = 0; i < tickets.Count && i < tokens.Count; i++)
        {
            var ticket = tickets[i];

            if (ticket.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            if (ticket.TryGetProperty("details", out var details)
                && details.ValueKind == JsonValueKind.Object
                && details.TryGetProperty("error", out var error)
                && error.ValueKind == JsonValueKind.String
                && error.GetString() == DeviceNotRegisteredError)
            {
                outcome.StaleTokens.Add(tokens[i].Token);
            }
            else if (ticket.TryGetProperty("status", out var status)
                && status.ValueKind == JsonValueKind.String
                && status.GetString() == "ok"
                && ticket.TryGetProperty("id", out var id)
                && id.ValueKind == JsonValueKind.String
                && !string.IsNullOrEmpty(id.GetString()))
            {
                outcome.Receipts.Add((tokens[i].Id, id.GetString()!));
            }
        }

        return outcome;
    }

    private static List<string> ReadRequestErrorCodes(string responseBody)
    {
        var codes = new List<string>();

        try
        {
            using var document = JsonDocument.Parse(responseBody);

            if (document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("errors", out var errors)
                && errors.ValueKind == JsonValueKind.Array)
            {
                foreach (var error in errors.EnumerateArray())
                {
                    if (error.ValueKind == JsonValueKind.Object
                        && error.TryGetProperty("code", out var code)
                        && code.ValueKind == JsonValueKind.String)
                    {
                        codes.Add(code.GetString()!);
                    }
                }
            }
        }
        catch (JsonException)
        {
            // A non-JSON error body has no codes to report.
        }

        return codes;
    }

    private async Task PruneTokensAsync(Guid userId, List<string> staleTokens, CancellationToken ct)
    {
        // Set-based delete: nothing is tracked on the caller's shared context, so a racing prune cannot poison its next SaveChanges.
        var deleted = await db.DevicePushTokens
            .Where(t => staleTokens.Contains(t.Token))
            .ExecuteDeleteAsync(ct);

        logger.LogInformation(
            "Pruned {Count} push token(s) reported as {Error} for user {UserId}",
            deleted, DeviceNotRegisteredError, userId);
    }

    private async Task StoreReceiptsAsync(Guid userId, List<(long TokenId, string ReceiptId)> receipts, CancellationToken ct)
    {
        if (receipts.Count == 0)
        {
            return;
        }

        try
        {
            // A fresh scope: SaveChanges on the caller's injected context would flush the caller's pending changes.
            using var scope = scopeFactory.CreateScope();
            var receiptDb = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();

            foreach (var (tokenId, receiptId) in receipts)
            {
                receiptDb.ExpoPushReceipts.Add(new ExpoPushReceipt { DevicePushTokenId = tokenId, ReceiptId = receiptId });
            }

            await receiptDb.SaveChangesAsync(ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Best effort: a lost receipt id only means a late DeviceNotRegistered goes unnoticed.
            logger.LogWarning(ex, "Failed to store {Count} Expo push receipt id(s) for user {UserId}", receipts.Count, userId);
        }
    }

    private sealed record PushTokenRow(long Id, string Token);

    private sealed record TicketOutcome(List<string> StaleTokens, List<(long TokenId, string ReceiptId)> Receipts);
}
