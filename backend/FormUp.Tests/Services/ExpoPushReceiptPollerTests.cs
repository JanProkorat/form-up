using System.Net;
using System.Text;
using System.Text.Json;
using FluentAssertions;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace FormUp.Tests.Services;

/// <summary>
/// <see cref="ExpoPushReceiptPoller"/> against real Postgres: receipt outcomes, failure handling, age window, batch cap.
/// </summary>
[Collection("NotificationService")]
public class ExpoPushReceiptPollerTests(NotificationServiceContainerFixture containerFixture)
{
    private static readonly DateTime Now = new(2026, 11, 29, 12, 0, 0, DateTimeKind.Utc);

    private ApplicationDbContext NewDb() => NotificationServiceContainerFixture.BuildDbContext(containerFixture.ConnectionString);

    private async Task<(long TokenId, string Token)> SeedTokenAsync()
    {
        var userId = Guid.NewGuid();
        await ExpoPushNotificationServiceTests.InsertUserAsync(containerFixture.ConnectionString, userId);
        await using var db = NewDb();
        // The poller reads the whole table (oldest first, capped), so leftovers of earlier tests would skew it.
        await db.ExpoPushReceipts.ExecuteDeleteAsync(TestContext.Current.CancellationToken);
        var token = new DevicePushToken { UserId = userId, Token = $"ExponentPushToken[{Guid.NewGuid():N}]", Platform = "ios" };
        db.DevicePushTokens.Add(token);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        return (token.Id, token.Token);
    }

    private async Task<string> SeedReceiptAsync(long tokenId, TimeSpan age)
    {
        var receiptId = Guid.NewGuid().ToString();
        await using var db = NewDb();
        var receipt = new ExpoPushReceipt { DevicePushTokenId = tokenId, ReceiptId = receiptId };
        db.ExpoPushReceipts.Add(receipt);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        // DateCreated is stamped by the context, so backdate it afterwards.
        await db.ExpoPushReceipts.Where(r => r.Id == receipt.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(r => r.DateCreated, Now - age), TestContext.Current.CancellationToken);
        return receiptId;
    }

    private async Task<bool> ReceiptExistsAsync(string receiptId)
    {
        await using var db = NewDb();
        return await db.ExpoPushReceipts.AnyAsync(r => r.ReceiptId == receiptId, TestContext.Current.CancellationToken);
    }

    private async Task<bool> TokenExistsAsync(long tokenId)
    {
        await using var db = NewDb();
        return await db.DevicePushTokens.AnyAsync(t => t.Id == tokenId, TestContext.Current.CancellationToken);
    }

    private ExpoPushReceiptPoller BuildPoller(
        HttpStatusCode status, Func<string, string> respond, out CapturingLogger logger)
    {
        logger = new CapturingLogger();
        return new ExpoPushReceiptPoller(
            ExpoPushNotificationServiceTests.BuildScopeFactory(containerFixture.ConnectionString),
            new ExpoPushNotificationServiceTests.StubHttpClientFactory(new ExpoPushNotificationServiceTests.StubHandler(status, respond)),
            TimeProvider.System,
            new ConfigurationBuilder().Build(),
            logger);
    }

    private static string ReceiptsJson(params (string Id, string Json)[] receipts) =>
        "{\"data\":{" + string.Join(",", receipts.Select(r => $"\"{r.Id}\":{r.Json}")) + "}}";

    private const string OkReceipt = """{"status":"ok"}""";

    private static string ErrorReceipt(string code, string message = "m") =>
        $$"""{"status":"error","message":"{{message}}","details":{"error":"{{code}}"} }""";

    [Fact]
    public async Task RunDueNow_OkReceipt_RemovesTheRowAndKeepsTheToken()
    {
        var (tokenId, _) = await SeedTokenAsync();
        var receiptId = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(20));
        var poller = BuildPoller(HttpStatusCode.OK, _ => ReceiptsJson((receiptId, OkReceipt)), out _);

        await poller.RunDueNowAsync(Now, TestContext.Current.CancellationToken);

        (await ReceiptExistsAsync(receiptId)).Should().BeFalse();
        (await TokenExistsAsync(tokenId)).Should().BeTrue();
    }

    [Fact]
    public async Task RunDueNow_DeviceNotRegistered_DeletesTheTokenAndItsReceipts()
    {
        var (tokenId, token) = await SeedTokenAsync();
        var receiptId = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(20));
        var siblingReceiptId = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(2));
        var poller = BuildPoller(
            HttpStatusCode.OK, _ => ReceiptsJson((receiptId, ErrorReceipt("DeviceNotRegistered", $"{token} gone"))), out var logger);

        await poller.RunDueNowAsync(Now, TestContext.Current.CancellationToken);

        (await TokenExistsAsync(tokenId)).Should().BeFalse();
        (await ReceiptExistsAsync(receiptId)).Should().BeFalse();
        (await ReceiptExistsAsync(siblingReceiptId)).Should().BeFalse();
        logger.Text.Should().NotContain(token);
    }

    [Fact]
    public async Task RunDueNow_OtherError_RemovesTheRowKeepsTheTokenAndLogsOnlyTheCode()
    {
        var (tokenId, token) = await SeedTokenAsync();
        var receiptId = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(20));
        var poller = BuildPoller(
            HttpStatusCode.OK, _ => ReceiptsJson((receiptId, ErrorReceipt("MessageRateExceeded", $"slow down {token}"))), out var logger);

        await poller.RunDueNowAsync(Now, TestContext.Current.CancellationToken);

        (await ReceiptExistsAsync(receiptId)).Should().BeFalse();
        (await TokenExistsAsync(tokenId)).Should().BeTrue();
        logger.Text.Should().Contain("MessageRateExceeded").And.NotContain(token).And.NotContain("slow down");
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "{}")]
    [InlineData(HttpStatusCode.OK, "<html>gateway ok</html>")]
    [InlineData(HttpStatusCode.OK, """{"errors":[{"code":"PUSH_TOO_MANY_RECEIPTS","message":"too many"}]}""")]
    public async Task RunDueNow_ExpoFailure_KeepsRowsAndTokens(HttpStatusCode status, string body)
    {
        var (tokenId, _) = await SeedTokenAsync();
        var receiptId = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(20));
        var poller = BuildPoller(status, _ => body, out _);

        await poller.RunDueNowAsync(Now, TestContext.Current.CancellationToken);

        (await ReceiptExistsAsync(receiptId)).Should().BeTrue();
        (await TokenExistsAsync(tokenId)).Should().BeTrue();
    }

    [Fact]
    public async Task RunDueNow_RowsAroundTheAgeWindow_SendsOnlyOldEnoughAndSweepsExpired()
    {
        var (tokenId, _) = await SeedTokenAsync();
        var fresh = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(5));
        var due = await SeedReceiptAsync(tokenId, TimeSpan.FromMinutes(30));
        var expired = await SeedReceiptAsync(tokenId, TimeSpan.FromHours(25));
        var sentIds = new List<string>();
        var poller = BuildPoller(HttpStatusCode.OK, requestBody =>
        {
            using var sent = JsonDocument.Parse(requestBody);
            sentIds.AddRange(sent.RootElement.GetProperty("ids").EnumerateArray().Select(id => id.GetString()!));
            // The due id is absent from data: it stays until the 24 h sweep.
            return """{"data":{}}""";
        }, out _);

        await poller.RunDueNowAsync(Now, TestContext.Current.CancellationToken);

        sentIds.Should().Contain(due).And.NotContain(fresh).And.NotContain(expired);
        (await ReceiptExistsAsync(expired)).Should().BeFalse();
        (await ReceiptExistsAsync(fresh)).Should().BeTrue();
        (await ReceiptExistsAsync(due)).Should().BeTrue();
    }

    [Fact]
    public async Task RunDueNow_MoreThanTheCapDue_SendsOldestThousandOnly()
    {
        var (tokenId, _) = await SeedTokenAsync();
        await using (var db = NewDb())
        {
            // Older than everything else in the shared database, so these rows sort first.
            var batchStart = Now - TimeSpan.FromHours(23);
            for (var i = 0; i < ExpoPushReceiptPoller.MaxIdsPerRequest + 5; i++)
            {
                db.ExpoPushReceipts.Add(new ExpoPushReceipt { DevicePushTokenId = tokenId, ReceiptId = Guid.NewGuid().ToString() });
            }

            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
            await db.ExpoPushReceipts.Where(r => r.DevicePushTokenId == tokenId)
                .ExecuteUpdateAsync(set => set.SetProperty(r => r.DateCreated, batchStart), TestContext.Current.CancellationToken);
        }

        var requestCount = 0;
        var idsInRequest = 0;
        var poller = BuildPoller(HttpStatusCode.OK, requestBody =>
        {
            requestCount++;
            using var sent = JsonDocument.Parse(requestBody);
            idsInRequest = sent.RootElement.GetProperty("ids").GetArrayLength();
            return """{"data":{}}""";
        }, out _);

        await poller.RunDueNowAsync(Now, TestContext.Current.CancellationToken);

        requestCount.Should().Be(1);
        idsInRequest.Should().Be(ExpoPushReceiptPoller.MaxIdsPerRequest);
    }

    private sealed class CapturingLogger : ILogger<ExpoPushReceiptPoller>
    {
        private readonly StringBuilder _text = new();

        public string Text => _text.ToString();

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            _text.AppendLine(formatter(state, exception));
        }
    }
}
