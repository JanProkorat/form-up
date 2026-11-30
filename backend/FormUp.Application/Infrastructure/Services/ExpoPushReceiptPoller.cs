using System.Net.Http.Json;
using System.Text.Json;
using FormUp.Application.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace FormUp.Application.Infrastructure.Services;

/// <summary>
/// Background worker that fetches Expo push receipts and prunes tokens reported as <c>DeviceNotRegistered</c>.
/// It holds no in-memory state, so there is nothing to flush and no <c>StopAsync</c> override
/// (<c>ExecuteAsync</c> may never run, see <see cref="EmailDispatchWorker"/>).
/// </summary>
/// <param name="scopeFactory">Opens a scope per tick.</param>
/// <param name="httpClientFactory">Creates the Expo HTTP client.</param>
/// <param name="timeProvider">Clock.</param>
/// <param name="configuration">Configuration; <c>ExpoPushReceiptPollIntervalSeconds</c> sets the tick.</param>
/// <param name="logger">Logger.</param>
public class ExpoPushReceiptPoller(
    IServiceScopeFactory scopeFactory,
    IHttpClientFactory httpClientFactory,
    TimeProvider timeProvider,
    IConfiguration configuration,
    ILogger<ExpoPushReceiptPoller> logger) : BackgroundService
{
    /// <summary>Default tick interval in seconds.</summary>
    internal const int DefaultPollIntervalSeconds = 300;

    /// <summary>Expo advises checking receipts about 15 minutes after the send.</summary>
    internal static readonly TimeSpan MinReceiptAge = TimeSpan.FromMinutes(15);

    /// <summary>Expo clears receipts after 24 hours.</summary>
    internal static readonly TimeSpan MaxReceiptAge = TimeSpan.FromHours(24);

    /// <summary>Expo accepts at most 1000 ids per getReceipts request.</summary>
    internal const int MaxIdsPerRequest = 1000;

    private const string ExpoReceiptsUrl = "https://exp.host/--/api/v2/push/getReceipts";
    private const string DeviceNotRegisteredError = "DeviceNotRegistered";

    /// <summary>
    /// Runs one polling pass. The hosted loop calls this every tick; tests call it directly.
    /// </summary>
    /// <param name="nowUtc">The instant to run as; null reads the clock.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task RunDueNowAsync(DateTime? nowUtc = null, CancellationToken ct = default)
    {
        var now = DateTime.SpecifyKind(nowUtc ?? timeProvider.GetUtcNow().UtcDateTime, DateTimeKind.Utc);

        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();

            // Sweep first so an Expo outage cannot grow the table forever.
            var expired = await db.ExpoPushReceipts
                .Where(r => r.DateCreated <= now - MaxReceiptAge)
                .ExecuteDeleteAsync(ct);

            if (expired > 0)
            {
                logger.LogInformation("ExpoPushReceiptPoller: swept {Count} receipt row(s) older than 24 h.", expired);
            }

            var due = await db.ExpoPushReceipts
                .AsNoTracking()
                .Where(r => r.DateCreated <= now - MinReceiptAge)
                .OrderBy(r => r.DateCreated)
                .ThenBy(r => r.Id)
                .Take(MaxIdsPerRequest)
                .Select(r => new { r.Id, r.ReceiptId, r.DevicePushTokenId })
                .ToListAsync(ct);

            if (due.Count == 0)
            {
                return;
            }

            var results = await FetchReceiptsAsync(due.Select(r => r.ReceiptId).ToList(), ct);

            if (results is null)
            {
                return;
            }

            var doneRowIds = new List<long>();
            var staleTokenIds = new List<long>();

            foreach (var row in due)
            {
                // UNVERIFIED: an id missing from `data` is treated as "not ready yet" and kept until the 24 h sweep — https://docs.expo.dev/push-notifications/sending-notifications/
                if (!results.TryGetValue(row.ReceiptId, out var result))
                {
                    continue;
                }

                doneRowIds.Add(row.Id);

                if (result == DeviceNotRegisteredError)
                {
                    staleTokenIds.Add(row.DevicePushTokenId);
                }
                else if (result is not null)
                {
                    logger.LogWarning("ExpoPushReceiptPoller: receipt row {RowId} reported error {ErrorCode}.", row.Id, result);
                }
            }

            // Deleting the token cascades to its receipt rows.
            var prunedTokens = staleTokenIds.Count == 0
                ? 0
                : await db.DevicePushTokens.Where(t => staleTokenIds.Contains(t.Id)).ExecuteDeleteAsync(ct);

            await db.ExpoPushReceipts.Where(r => doneRowIds.Contains(r.Id)).ExecuteDeleteAsync(ct);

            logger.LogInformation(
                "ExpoPushReceiptPoller: handled {Handled} of {Fetched} receipt(s), pruned {Pruned} token(s).",
                doneRowIds.Count, due.Count, prunedTokens);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // An escaped exception would fault ExecuteAsync and stop the host; the next tick tries again.
            logger.LogError(ex, "ExpoPushReceiptPoller: the tick failed.");
        }
    }

    /// <inheritdoc />
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(
            configuration.GetValue("ExpoPushReceiptPollIntervalSeconds", DefaultPollIntervalSeconds)));

        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await RunDueNowAsync(null, stoppingToken);
            }
        }
        catch (OperationCanceledException)
        {
            // The host is stopping.
        }
    }

    /// <summary>
    /// Fetches receipts from Expo. Maps each returned id to its error code (null for an ok receipt, an empty
    /// string for an error without a code). Returns <c>null</c> on any failure so the caller keeps every row.
    /// </summary>
    private async Task<Dictionary<string, string?>?> FetchReceiptsAsync(List<string> ids, CancellationToken ct)
    {
        string responseBody;

        try
        {
            var response = await httpClientFactory.CreateClient().PostAsJsonAsync(ExpoReceiptsUrl, new { ids }, ct);
            responseBody = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                // The raw body is never logged: Expo error messages can echo the push token.
                logger.LogWarning(
                    "ExpoPushReceiptPoller: getReceipts failed ({Status}), error codes: {ErrorCodes}",
                    (int)response.StatusCode, string.Join(",", ReadRequestErrorCodes(responseBody)));
                return null;
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "ExpoPushReceiptPoller: getReceipts request failed.");
            return null;
        }

        try
        {
            using var document = JsonDocument.Parse(responseBody);

            if (document.RootElement.ValueKind != JsonValueKind.Object
                || !document.RootElement.TryGetProperty("data", out var data)
                || data.ValueKind != JsonValueKind.Object)
            {
                logger.LogWarning(
                    "ExpoPushReceiptPoller: getReceipts returned no data, error codes: {ErrorCodes}",
                    string.Join(",", ReadRequestErrorCodes(responseBody)));
                return null;
            }

            var results = new Dictionary<string, string?>();

            foreach (var receipt in data.EnumerateObject())
            {
                results[receipt.Name] = ReadReceiptError(receipt.Value);
            }

            return results;
        }
        catch (JsonException)
        {
            logger.LogWarning("ExpoPushReceiptPoller: getReceipts response was not valid JSON.");
            return null;
        }
    }

    private static string? ReadReceiptError(JsonElement receipt)
    {
        if (receipt.ValueKind != JsonValueKind.Object
            || !receipt.TryGetProperty("status", out var status)
            || status.ValueKind != JsonValueKind.String
            || status.GetString() == "ok")
        {
            return null;
        }

        return receipt.TryGetProperty("details", out var details)
            && details.ValueKind == JsonValueKind.Object
            && details.TryGetProperty("error", out var error)
            && error.ValueKind == JsonValueKind.String
                ? error.GetString()
                : string.Empty;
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
            // A non-JSON body has no codes to report.
        }

        return codes;
    }
}
