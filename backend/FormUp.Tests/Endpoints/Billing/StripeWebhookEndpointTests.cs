using System.Net;
using System.Security.Cryptography;
using System.Text;
using FluentAssertions;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Services.Billing;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FormUp.Tests.Endpoints.Billing;

/// <summary>
/// Integration tests for <c>POST /billing/stripe/webhook</c> (<c>StripeWebhookEndpoint</c>). Payloads are signed locally with
/// the test signing secret, so nothing here touches the network.
/// </summary>
[Collection(TestCollection.Name)]
public class StripeWebhookEndpointTests(FitnessApiFactory factory)
{
    private const string Route = "/billing/stripe/webhook";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed record Scenario(Actor Coach, string PlanCode, string PriceId, string CustomerId, string SubscriptionId);

    private static string Sign(string payload, string secret = FitnessApiFactory.TestWebhookSecret)
    {
        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var hash = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{timestamp}.{payload}"));

        return $"t={timestamp},v1={Convert.ToHexStringLower(hash)}";
    }

    private static string SubscriptionEvent(
        string eventId,
        string type,
        Scenario scenario,
        string status,
        long? created = null,
        IEnumerable<string>? extraPriceIds = null,
        bool cancelAtPeriodEnd = false,
        string? userId = null,
        string[]? discountIds = null,
        long? subscriptionCreated = null,
        string? pendingRole = null)
    {
        var metadata = new Dictionary<string, string>();

        if (userId is not null)
        {
            metadata["userId"] = userId;
        }

        if (pendingRole is not null)
        {
            metadata["formup_pending_second_role"] = pendingRole;
        }

        var periodEnd = DateTimeOffset.UtcNow.AddDays(20).ToUnixTimeSeconds();
        var periodStart = DateTimeOffset.UtcNow.AddDays(-10).ToUnixTimeSeconds();
        var items = new[] { scenario.PriceId }.Concat(extraPriceIds ?? []).Select((priceId, index) => new
        {
            Id = $"si_{index}",
            Object = "subscription_item",
            Quantity = 1,
            CurrentPeriodStart = periodStart,
            CurrentPeriodEnd = periodEnd,
            Price = new { Id = priceId, Object = "price" },
        }).ToList();

        return Envelope(eventId, type, created, new
        {
            Id = scenario.SubscriptionId,
            Object = "subscription",
            Customer = scenario.CustomerId,
            Status = status,
            Created = subscriptionCreated ?? periodStart,
            CancelAtPeriodEnd = cancelAtPeriodEnd,
            Metadata = metadata,
            Items = new { Object = "list", Data = items, HasMore = false, Url = "/v1/subscription_items" },
            Discounts = discountIds ?? [],
        });
    }

    private sealed record LineSpec(long Start, long End, bool Proration = false, string ParentType = "subscription_item_details");

    private static string InvoiceEvent(
        string eventId,
        string type,
        Scenario scenario,
        long? created = null,
        long? nextPaymentAttempt = null,
        string? invoiceId = null,
        long amountPaid = 0,
        long[]? discounts = null,
        LineSpec[]? lines = null,
        long? paidAt = null) =>
        Envelope(eventId, type, created, new
        {
            Id = invoiceId ?? $"in_{Guid.NewGuid():N}",
            Object = "invoice",
            Customer = scenario.CustomerId,
            NextPaymentAttempt = nextPaymentAttempt,
            Currency = "czk",
            AmountPaid = amountPaid,
            PeriodStart = DateTimeOffset.UtcNow.AddDays(-1).ToUnixTimeSeconds(),
            PeriodEnd = DateTimeOffset.UtcNow.AddDays(-1).ToUnixTimeSeconds(),
            TotalDiscountAmounts = (discounts ?? []).Select((amount, index) => new { Amount = amount, Discount = $"di_{index}" }).ToList(),
            StatusTransitions = new { PaidAt = paidAt },
            Lines = new
            {
                Object = "list",
                HasMore = false,
                Url = "/v1/invoices/lines",
                Data = (lines ?? []).Select((line, index) => new
                {
                    Id = $"il_{index}",
                    Object = "line_item",
                    Period = new { line.Start, line.End },
                    Parent = new
                    {
                        Type = line.ParentType,
                        SubscriptionItemDetails = new { line.Proration, Subscription = scenario.SubscriptionId, SubscriptionItem = $"si_{index}" },
                    },
                }).ToList(),
            },
            Parent = new
            {
                Type = "subscription_details",
                SubscriptionDetails = new { Subscription = scenario.SubscriptionId },
            },
        });

    private async Task<List<PaidInvoice>> ReadInvoicesAsync(string invoiceId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.PaidInvoices.AsNoTracking().Where(i => i.ExternalInvoiceId == invoiceId).ToListAsync(Ct);
    }

    private static string Envelope(string eventId, string type, long? created, object payload) =>
        System.Text.Json.JsonSerializer.Serialize(
            new
            {
                Id = eventId,
                Object = "event",
                ApiVersion = "2020-01-01",
                Created = created ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                Livemode = false,
                PendingWebhooks = 1,
                Type = type,
                Data = new { Object = payload },
            },
            new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.SnakeCaseLower });

    private static string NewEventId() => $"evt_{Guid.NewGuid():N}";

    private async Task<HttpResponseMessage> PostAsync(string payload, string? signature = null, HttpClient? client = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, Route)
        {
            Content = new StringContent(payload, Encoding.UTF8, "application/json"),
        };
        request.Headers.Add("Stripe-Signature", signature ?? Sign(payload));

        return await (client ?? factory.CreateClient()).SendAsync(request, Ct);
    }

    /// <summary>A coach on the Free plan who has a Stripe customer (as after checkout) and a paid plan priced in Stripe.</summary>
    private async Task<Scenario> ArrangeOnFreePlanAsync(bool bothRolesIncluded = true)
    {
        await SubscriptionPlanPriceBuilder.EnsureFreePlanAsync(factory);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var plan = await PaidPlanBuilder.CreateAsync(factory, addOnMinorUnits: bothRolesIncluded ? null : 9900, bothRolesIncluded: bothRolesIncluded);
        var priceId = await SetStripePriceAsync(plan);
        await CoachSubscriptionBuilder.SubscribeToPlanAsync(factory, coach, "free");

        var scenario = new Scenario(coach, plan, priceId, $"cus_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
        await UpdateRowAsync(coach.ProfileId, row => row.ExternalCustomerId = scenario.CustomerId);

        return scenario;
    }

    /// <summary>A coach already paying for a plan priced in Stripe, with the Stripe ids stored.</summary>
    private async Task<Scenario> ArrangeOnPaidPlanAsync(SubscriptionStatus status = SubscriptionStatus.Active)
    {
        await SubscriptionPlanPriceBuilder.EnsureFreePlanAsync(factory);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var plan = await PaidPlanBuilder.CreateAsync(factory);
        var priceId = await SetStripePriceAsync(plan);
        await CoachSubscriptionBuilder.SubscribeToPlanAsync(factory, coach, plan, status);

        var scenario = new Scenario(coach, plan, priceId, $"cus_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
        await UpdateRowAsync(coach.ProfileId, row =>
        {
            row.ExternalCustomerId = scenario.CustomerId;
            row.ExternalSubscriptionId = scenario.SubscriptionId;
        });

        return scenario;
    }

    private Task<string> SetStripePriceAsync(string planCode) => BillingTestData.SetStripePriceAsync(factory, planCode);

    private async Task UpdateRowAsync(long profileId, Action<CoachSubscription> change)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var row = await db.CoachSubscriptions.SingleAsync(cs => cs.ProfessionalProfileId == profileId, Ct);

        change(row);
        await db.SaveChangesAsync(Ct);
    }

    private async Task<CoachSubscription> ReadRowAsync(long profileId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.CoachSubscriptions.AsNoTracking()
            .Include(cs => cs.SubscriptionPlan)
            .SingleAsync(cs => cs.ProfessionalProfileId == profileId, Ct);
    }

    private async Task<int> ProcessedCountAsync(string eventId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.ProcessedWebhookEvents.CountAsync(e => e.EventId == eventId, Ct);
    }

    private async Task<int?> MaxClientsAsync(long profileId)
    {
        using var scope = factory.Services.CreateScope();

        return (await scope.ServiceProvider.GetRequiredService<EntitlementService>().GetEntitlementsAsync(profileId, Ct)).MaxActiveClients;
    }

    private async Task<int?> FreePlanMaxClientsAsync()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.SubscriptionPlans.AsNoTracking().Where(p => p.Code == "free").Select(p => p.MaxActiveClients).SingleAsync(Ct);
    }

    [Fact]
    public async Task Webhook_WithAWrongSignature_Returns400_AndChangesNothing()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var eventId = NewEventId();
        var payload = SubscriptionEvent(eventId, "customer.subscription.created", scenario, "active");

        var response = await PostAsync(payload, Sign(payload, secret: "some-other-signing-secret"));

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ReadRowAsync(scenario.Coach.ProfileId)).SubscriptionPlan.Code.Should().Be("free");
        (await ProcessedCountAsync(eventId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_WithATamperedBody_Returns400()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var payload = SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active");
        var signature = Sign(payload);

        var response = await PostAsync(payload.Replace("active", "trialing"), signature);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Webhook_WithoutASignatureHeader_Returns400()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var payload = SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active");
        using var request = new HttpRequestMessage(HttpMethod.Post, Route)
        {
            Content = new StringContent(payload, Encoding.UTF8, "application/json"),
        };

        var response = await factory.CreateClient().SendAsync(request, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    /// <summary>A body of unknown length: no Content-Length is computed, so the request goes out chunked.</summary>
    private sealed class UnknownLengthContent(byte[] bytes) : HttpContent
    {
        protected override Task SerializeToStreamAsync(Stream stream, TransportContext? context) =>
            stream.WriteAsync(bytes, 0, bytes.Length);

        protected override bool TryComputeLength(out long length)
        {
            length = 0;

            return false;
        }
    }

    /// <summary>A valid-shaped event padded with trailing whitespace to <paramref name="totalBytes"/> bytes.</summary>
    private static string PaddedEvent(string eventId, int totalBytes)
    {
        var payload = Envelope(eventId, "charge.succeeded", null, new { Id = $"ch_{Guid.NewGuid():N}", Object = "charge" });

        return payload + new string(' ', totalBytes - Encoding.UTF8.GetByteCount(payload));
    }

    private async Task<bool> WasStoredAsync(string eventId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.ProcessedWebhookEvents.AnyAsync(e => e.EventId == eventId, Ct);
    }

    private static async Task AssertTooLargeAsync(HttpResponseMessage response)
    {
        response.StatusCode.Should().Be(HttpStatusCode.RequestEntityTooLarge);
        using var problem = System.Text.Json.JsonDocument.Parse(await response.Content.ReadAsStringAsync(Ct));
        problem.RootElement.GetProperty("errorCode").GetString().Should().Be("WEBHOOK_PAYLOAD_TOO_LARGE");
    }

    [Fact]
    public async Task Webhook_WithABodyOverTheCap_Returns413_AndChangesNothing()
    {
        var eventId = NewEventId();
        var payload = PaddedEvent(eventId, 262_144 + 1);

        var response = await PostAsync(payload);

        await AssertTooLargeAsync(response);
        (await WasStoredAsync(eventId)).Should().BeFalse();
    }

    [Fact]
    public async Task Webhook_WithAChunkedBodyOverTheCap_Returns413()
    {
        var eventId = NewEventId();
        var payload = PaddedEvent(eventId, 262_144 + 1);
        using var request = new HttpRequestMessage(HttpMethod.Post, Route)
        {
            Content = new UnknownLengthContent(Encoding.UTF8.GetBytes(payload)),
        };
        request.Content.Headers.ContentType = new("application/json");
        request.Headers.Add("Stripe-Signature", Sign(payload));

        request.Content.Headers.ContentLength.Should().BeNull();

        var response = await factory.CreateClient().SendAsync(request, Ct);

        await AssertTooLargeAsync(response);
        (await WasStoredAsync(eventId)).Should().BeFalse();
    }

    [Fact]
    public async Task Webhook_WithABodyExactlyAtTheCap_IsNotRejectedForSize()
    {
        var payload = PaddedEvent(NewEventId(), 262_144);

        var response = await PostAsync(payload);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Webhook_SubscriptionCreated_PutsTheCoachOnThePaidPlanAsActive()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var eventId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.created", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.SubscriptionPlan.Code.Should().Be(scenario.PlanCode);
        row.Status.Should().Be(SubscriptionStatus.Active);
        row.ExternalSubscriptionId.Should().Be(scenario.SubscriptionId);
        row.CurrentPeriodEndsAt.Should().BeCloseTo(DateTimeOffset.UtcNow.AddDays(20), TimeSpan.FromMinutes(1));
        row.GivenFreeAt.Should().BeNull();
        (await ProcessedCountAsync(eventId)).Should().Be(1);
        (await MaxClientsAsync(scenario.Coach.ProfileId)).Should().Be(30, "the paid plan's limit applies");
    }

    private List<FakeRealtimeNotifier.NotifyCall> CallsTo(Actor coach) =>
        factory.Services.GetRequiredService<FakeRealtimeNotifier>().Calls.Where(call => call.UserId == coach.UserId).ToList();

    [Fact]
    public async Task Webhook_AppliedChange_SendsOneSyncedEventToTheCoachOnly()
    {
        var scenario = await ArrangeOnFreePlanAsync();

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var calls = CallsTo(scenario.Coach);
        calls.Should().ContainSingle(call => call.EventType == "subscriptionchanged");
        System.Text.Json.JsonSerializer.Serialize(calls.Single(call => call.EventType == "subscriptionchanged").Payload)
            .Should().Be("{\"action\":\"synced\"}");
        calls.Should().NotContain(call => call.EventType == "newnotification");
    }

    [Fact]
    public async Task Webhook_AppliedChange_NotifiesAdminsWithTheCoachIdOnly()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var notifier = factory.Services.GetRequiredService<FakeRealtimeNotifier>();
        var before = notifier.AdminCalls.Count;

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var adminCall = notifier.AdminCalls.Skip(before)
            .Where(call => call.EventType == "admincoachsubscriptionchanged"
                           && System.Text.Json.JsonSerializer.Serialize(call.Payload).Contains(scenario.Coach.UserId.ToString()))
            .Should().ContainSingle().Subject;
        System.Text.Json.JsonSerializer.Serialize(adminCall.Payload)
            .Should().Be($"{{\"coachId\":\"{scenario.Coach.UserId}\"}}");
        notifier.AdminCalls.Should().NotContain(call => call.EventType == "subscriptionchanged");
    }

    [Fact]
    public async Task Webhook_SkippedEvents_SendNothingMore()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var payload = SubscriptionEvent(NewEventId(), "customer.subscription.updated", scenario, "active", created: now);

        await PostAsync(payload);
        await PostAsync(payload);
        await PostAsync(InvoiceEvent(NewEventId(), "invoice.payment_failed", scenario, created: now - 600));
        await PostAsync(InvoiceEvent(NewEventId(), "invoice.finalized", scenario));

        CallsTo(scenario.Coach).Count(call => call.EventType == "subscriptionchanged")
            .Should().Be(1, "only the first delivery changed the row; a repeat, a stale and an unhandled event send nothing");
    }

    [Fact]
    public async Task Webhook_WhenTheRealtimeSendFails_StillAnswers200_AndKeepsTheChange()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var eventId = NewEventId();
        factory.Services.GetRequiredService<FakeRealtimeNotifier>().SimulateThrowOnNextCall();

        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.created", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_WhenTheAdminSendFails_StillAnswers200_AndKeepsTheChange()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var eventId = NewEventId();
        factory.Services.GetRequiredService<FakeRealtimeNotifier>().SimulateThrowOnNextAdminCall();

        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.created", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
        CallsTo(scenario.Coach).Should().ContainSingle(call => call.EventType == "subscriptionchanged");
    }

    [Fact]
    public async Task Webhook_SubscriptionCreatedForAnUnknownCustomer_MatchesTheCoachByTheCheckoutMetadata()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.ExternalCustomerId = null);

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", userId: scenario.Coach.UserId.ToString()));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.SubscriptionPlan.Code.Should().Be(scenario.PlanCode);
        row.ExternalCustomerId.Should().Be(scenario.CustomerId);
    }

    [Fact]
    public async Task Webhook_FirstPaymentIncomplete_KeepsThePaidFeaturesOff()
    {
        var scenario = await ArrangeOnFreePlanAsync();

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "incomplete"));
        await PostAsync(InvoiceEvent(NewEventId(), "invoice.payment_failed", scenario));

        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.Status.Should().Be(SubscriptionStatus.Incomplete, "a failed first payment must not grant the paid plan");
        (await MaxClientsAsync(scenario.Coach.ProfileId)).Should().Be(await FreePlanMaxClientsAsync());
    }

    [Fact]
    public async Task Webhook_SubscriptionWithASecondRoleLine_MarksTheAddOnAsPaid()
    {
        var scenario = await ArrangeOnFreePlanAsync(bothRolesIncluded: false);

        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", extraPriceIds: ["price_addon_unknown_to_plans"]));

        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.PaysSecondRoleAddOn.Should().BeTrue();
    }

    [Fact]
    public async Task Webhook_SubscriptionUpdatedToThePendingPrice_MirrorsTheSwitchAndClearsThePendingId()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        string newPriceId;
        long newPriceRowId;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var plan = await db.SubscriptionPlans.Include(p => p.Prices).SingleAsync(p => p.Code == scenario.PlanCode, Ct);
            var oldRow = plan.Prices.Single(p => p.ValidTo == null);
            oldRow.ValidTo = DateTime.UtcNow;
            newPriceId = $"price_{Guid.NewGuid():N}";
            var newRow = new SubscriptionPlanPrice
            {
                SubscriptionPlanId = plan.Id,
                PriceMinorUnits = 39900,
                Currency = "CZK",
                ExternalPriceId = newPriceId,
                ValidFrom = DateTime.UtcNow,
            };
            plan.Prices.Add(newRow);
            await db.SaveChangesAsync(Ct);
            newPriceRowId = newRow.Id;

            var row = await db.CoachSubscriptions.SingleAsync(cs => cs.ProfessionalProfileId == scenario.Coach.ProfileId, Ct);
            row.PendingSubscriptionPlanPriceId = newRow.Id;
            await db.SaveChangesAsync(Ct);
        }

        var renewal = scenario with { PriceId = newPriceId };
        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", renewal, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.SubscriptionPlanPriceId.Should().Be(newPriceRowId);
        after.PendingSubscriptionPlanPriceId.Should().BeNull();
    }

    [Fact]
    public async Task Webhook_SubscriptionItemWithTheAnnualRowsPriceId_PutsTheCoachOnTheAnnualRow()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var annualPriceId = $"price_{Guid.NewGuid():N}";
        long annualRowId;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var planId = await db.SubscriptionPlans.Where(p => p.Code == scenario.PlanCode).Select(p => p.Id).SingleAsync(Ct);
            var annualRow = new SubscriptionPlanPrice
            {
                SubscriptionPlanId = planId,
                BillingInterval = BillingInterval.Annual,
                PriceMinorUnits = 299000,
                Currency = "CZK",
                ExternalPriceId = annualPriceId,
                ValidFrom = DateTime.UtcNow,
            };
            db.SubscriptionPlanPrices.Add(annualRow);
            await db.SaveChangesAsync(Ct);
            annualRowId = annualRow.Id;
        }

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario with { PriceId = annualPriceId }, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.SubscriptionPlanPriceId.Should().Be(annualRowId);
    }

    [Fact]
    public async Task Webhook_RenewalToAOneRolePlanWithAnAddOnLine_SetsTheAddOnFlag_AndClearsThePendingId()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var (oneRolePlan, oneRolePriceId) = await BillingTestData.StripePlanAsync(
            factory, price: 29900, addOn: 9900, bothRolesIncluded: false);
        await BillingTestData.SetPendingPlanAsync(factory, scenario.Coach.ProfileId, oneRolePlan);
        (await ReadRowAsync(scenario.Coach.ProfileId)).PaysSecondRoleAddOn.Should().BeFalse("the both-roles plan has no add-on line");

        var renewal = scenario with { PriceId = oneRolePriceId };
        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", renewal, "active", extraPriceIds: ["price_addon_unknown_to_plans"]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await BillingTestData.ReadRowAsync(factory, scenario.Coach.ProfileId);
        after.SubscriptionPlan.Code.Should().Be(oneRolePlan);
        after.PaysSecondRoleAddOn.Should().BeTrue();
        after.PendingSubscriptionPlanPriceId.Should().BeNull();
    }

    /// <summary>A coach on a one-role plan who pays the add-on and has already removed the second role (its end is scheduled).</summary>
    private async Task<Scenario> ArrangeScheduledAddOnEndAsync()
    {
        await SubscriptionPlanPriceBuilder.EnsureFreePlanAsync(factory);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var plan = await PaidPlanBuilder.CreateAsync(factory, addOnMinorUnits: 9900, bothRolesIncluded: false);
        var priceId = await SetStripePriceAsync(plan);
        await CoachSubscriptionBuilder.SubscribeToPlanAsync(factory, coach, plan, paysSecondRoleAddOn: true);

        var scenario = new Scenario(coach, plan, priceId, $"cus_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
        await UpdateRowAsync(coach.ProfileId, row =>
        {
            row.ExternalCustomerId = scenario.CustomerId;
            row.ExternalSubscriptionId = scenario.SubscriptionId;
            row.SecondRoleAddOnEndsAt = DateTimeOffset.UtcNow.AddDays(10);
        });

        return scenario;
    }

    [Fact]
    public async Task Webhook_RenewalWithoutTheAddOnLine_StopsBillingTheAddOn_AndClearsTheScheduledEnd()
    {
        var scenario = await ArrangeScheduledAddOnEndAsync();

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.PaysSecondRoleAddOn.Should().BeFalse();
        after.SecondRoleAddOnEndsAt.Should().BeNull();
    }

    [Fact]
    public async Task Webhook_UpdateRightAfterSchedulingTheEnd_KeepsTheAddOnAndTheScheduledEnd()
    {
        var scenario = await ArrangeScheduledAddOnEndAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario, "active", extraPriceIds: ["price_addon_unknown_to_plans"]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.PaysSecondRoleAddOn.Should().BeTrue("the add-on item is still on the subscription until the renewal");
        after.SecondRoleAddOnEndsAt.Should().NotBeNull();
    }

    [Fact]
    public async Task Webhook_SubscriptionDeletedWithAScheduledEnd_ClearsIt()
    {
        var scenario = await ArrangeScheduledAddOnEndAsync();

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.deleted", scenario, "canceled"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).SecondRoleAddOnEndsAt.Should().BeNull();
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, true)]
    public async Task Webhook_SubscriptionUpdated_KeepsTheAdminMarkerOnlyWhileTheProviderStillCancels(bool providerCancels, bool markerKept)
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.CancelAtPeriodEnd = true;
            row.RenewalCancelledByAdminAt = DateTimeOffset.UtcNow;
        });

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario, "active", cancelAtPeriodEnd: providerCancels));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.CancelAtPeriodEnd.Should().Be(providerCancels);
        (row.RenewalCancelledByAdminAt is not null).Should().Be(markerKept);
    }

    [Fact]
    public async Task Webhook_SubscriptionDeleted_ClearsTheAdminMarker()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.CancelAtPeriodEnd = true;
            row.RenewalCancelledByAdminAt = DateTimeOffset.UtcNow;
        });

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.deleted", scenario, "canceled"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).RenewalCancelledByAdminAt.Should().BeNull();
    }

    [Fact]
    public async Task Webhook_SubscriptionDeletedDuringAGift_KeepsTheGiftAndClearsThePaidFields()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var giftedAt = DateTimeOffset.UtcNow.AddDays(-1);
        var freeUntil = DateTimeOffset.UtcNow.AddDays(30);
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.GivenFreeAt = giftedAt;
            row.FreeUntil = freeUntil;
            row.CurrentPeriodEndsAt = DateTimeOffset.UtcNow.AddDays(15);
            row.CancelAtPeriodEnd = true;
            row.RenewalCancelledByAdminAt = DateTimeOffset.UtcNow;
            row.SecondRoleAddOnEndsAt = DateTimeOffset.UtcNow.AddDays(10);
            row.PaysSecondRoleAddOn = true;
        });
        var before = await ReadRowAsync(scenario.Coach.ProfileId);

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.deleted", scenario, "canceled"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.ExternalSubscriptionId.Should().BeNull();
        after.Status.Should().Be(before.Status, "the gift's own status stays");
        after.SubscriptionPlanId.Should().Be(before.SubscriptionPlanId);
        after.SubscriptionPlanPriceId.Should().Be(before.SubscriptionPlanPriceId);
        after.GivenFreeAt.Should().Be(before.GivenFreeAt);
        after.FreeUntil.Should().Be(before.FreeUntil);
        after.CurrentPeriodEndsAt.Should().BeNull("nothing renews once the subscription is gone");
        after.CancelAtPeriodEnd.Should().BeFalse();
        after.RenewalCancelledByAdminAt.Should().BeNull();
        after.PendingSubscriptionPlanPriceId.Should().BeNull();
        after.SecondRoleAddOnEndsAt.Should().BeNull();
        after.PaysSecondRoleAddOn.Should().BeFalse();
        (await MaxClientsAsync(scenario.Coach.ProfileId)).Should().Be(30, "the gifted plan keeps running");
    }

    [Fact]
    public async Task Webhook_SubscriptionDeletedAfterAGivePlanCancelledIt_KeepsTheGivenPlanActive()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var now = DateTimeOffset.UtcNow;

        // The row as Give-plan leaves it: the subscription id is gone and the event time is the cancel's second.
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.GivenFreeAt = now;
            row.FreeUntil = null;
            row.ExternalSubscriptionId = null;
            row.CurrentPeriodEndsAt = null;
            row.LastExternalEventAt = new DateTimeOffset(now.Ticks - (now.Ticks % TimeSpan.TicksPerSecond), now.Offset);
        });

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.deleted", scenario, "canceled"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.Status.Should().Be(SubscriptionStatus.Active, "the cancel's own deleted event must not end the given plan");
        after.GivenFreeAt.Should().NotBeNull();
        after.ExternalSubscriptionId.Should().BeNull();
        (await MaxClientsAsync(scenario.Coach.ProfileId)).Should().Be(30, "the given plan keeps running");
    }

    [Fact]
    public async Task Webhook_InvoicePaymentFailed_MakesTheSubscriptionPastDue_AndKeepsThePaidEntitlements()
    {
        var scenario = await ArrangeOnPaidPlanAsync();

        var response = await PostAsync(InvoiceEvent(NewEventId(), "invoice.payment_failed", scenario));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.PastDue);
        (await MaxClientsAsync(scenario.Coach.ProfileId)).Should().Be(30, "the coach keeps the paid plan while Stripe retries");
    }

    [Fact]
    public async Task Webhook_InvoicePaymentFailed_StoresTheNextRetryDate()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var retryAt = DateTimeOffset.UtcNow.AddDays(3).ToUnixTimeSeconds();

        await PostAsync(InvoiceEvent(NewEventId(), "invoice.payment_failed", scenario, nextPaymentAttempt: retryAt));

        (await ReadRowAsync(scenario.Coach.ProfileId)).NextPaymentAttemptAt
            .Should().Be(DateTimeOffset.FromUnixTimeSeconds(retryAt));
    }

    [Fact]
    public async Task Webhook_InvoicePaid_ClearsTheNextRetryDate()
    {
        var scenario = await ArrangeOnPaidPlanAsync(SubscriptionStatus.PastDue);
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.NextPaymentAttemptAt = DateTimeOffset.UtcNow.AddDays(2));

        await PostAsync(InvoiceEvent(NewEventId(), "invoice.paid", scenario));

        (await ReadRowAsync(scenario.Coach.ProfileId)).NextPaymentAttemptAt.Should().BeNull();
    }

    [Fact]
    public async Task Webhook_SubscriptionDeleted_ClearsTheNextRetryDate()
    {
        var scenario = await ArrangeOnPaidPlanAsync(SubscriptionStatus.PastDue);
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.NextPaymentAttemptAt = DateTimeOffset.UtcNow.AddDays(2));

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.deleted", scenario, "canceled"));

        (await ReadRowAsync(scenario.Coach.ProfileId)).NextPaymentAttemptAt.Should().BeNull();
    }

    [Fact]
    public async Task Webhook_InvoicePaid_RecoversAPastDueSubscription()
    {
        var scenario = await ArrangeOnPaidPlanAsync(SubscriptionStatus.PastDue);

        await PostAsync(InvoiceEvent(NewEventId(), "invoice.paid", scenario));

        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active);
    }

    [Fact]
    public async Task Webhook_SubscriptionDeleted_FallsBackToFree_WithoutALock()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var periodEnd = DateTimeOffset.UtcNow.AddDays(12);
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.CurrentPeriodEndsAt = periodEnd);

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.deleted", scenario, "canceled"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.Status.Should().Be(SubscriptionStatus.Canceled);
        row.ExternalSubscriptionId.Should().BeNull();
        row.CurrentPeriodEndsAt.Should().BeCloseTo(periodEnd, TimeSpan.FromSeconds(1), "the lapse ended-on date keeps the paid period end");
        var maxClients = await MaxClientsAsync(scenario.Coach.ProfileId);
        maxClients.Should().Be(await FreePlanMaxClientsAsync(), "a canceled subscription resolves to the Free plan, not to a lock");
        maxClients.Should().NotBe(0);
    }

    [Fact]
    public async Task Webhook_RepeatedEventId_IsANoOp()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var eventId = NewEventId();
        var payload = InvoiceEvent(eventId, "invoice.payment_failed", scenario);

        (await PostAsync(payload)).StatusCode.Should().Be(HttpStatusCode.OK);
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.Status = SubscriptionStatus.Active);
        var repeat = await PostAsync(payload);

        repeat.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active, "the repeat must not be applied again");
        (await ProcessedCountAsync(eventId)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_ConcurrentDuplicateDeliveries_AllAnswer200_AndApplyOnce()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var eventId = NewEventId();
        var payload = InvoiceEvent(eventId, "invoice.payment_failed", scenario);

        var responses = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => PostAsync(payload)));

        responses.Should().OnlyContain(response => response.StatusCode == HttpStatusCode.OK);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.PastDue);
    }

    [Fact]
    public async Task Webhook_UnhandledEventType_Returns200_AndChangesNothing()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var eventId = NewEventId();
        var payload = InvoiceEvent(eventId, "invoice.finalized", scenario);

        var response = await PostAsync(payload);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active);
        (await ProcessedCountAsync(eventId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_UnknownCustomer_Returns200_AndChangesNothing()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var stranger = scenario with { CustomerId = "cus_unknown", SubscriptionId = "sub_unknown" };
        var eventId = NewEventId();

        var response = await PostAsync(InvoiceEvent(eventId, "invoice.payment_failed", stranger));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active);
        (await ProcessedCountAsync(eventId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_UnknownPrice_Returns200_AndChangesNothing()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        var unknownPrice = scenario with { PriceId = "price_nobody_sells" };
        var eventId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.created", unknownPrice, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).SubscriptionPlan.Code.Should().Be("free");
        (await ProcessedCountAsync(eventId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_EventOlderThanTheLastAppliedOne_IsSkipped()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", scenario, "active", created: now));
        var staleId = NewEventId();
        var stale = await PostAsync(InvoiceEvent(staleId, "invoice.payment_failed", scenario, created: now - 600));

        stale.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active);
        (await ProcessedCountAsync(staleId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_AfterAnAdminEndedThePlan_SkipsTheOlderUpdate_AndTheDeletedEventKeepsTheEndedState()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var endedAt = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.Status = SubscriptionStatus.Canceled;
            row.ExternalSubscriptionId = null;
            row.CurrentPeriodEndsAt = endedAt;
            row.LastExternalEventAt = endedAt;
        });

        var staleId = NewEventId();
        var stale = await PostAsync(SubscriptionEvent(
            staleId, "customer.subscription.updated", scenario, "active", created: endedAt.ToUnixTimeSeconds() - 30));
        var deletedId = NewEventId();
        var deleted = await PostAsync(SubscriptionEvent(
            deletedId, "customer.subscription.deleted", scenario, "canceled", created: endedAt.ToUnixTimeSeconds()));

        stale.StatusCode.Should().Be(HttpStatusCode.OK);
        deleted.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ProcessedCountAsync(staleId)).Should().Be(0, "the update was created before the end");
        (await ProcessedCountAsync(deletedId)).Should().Be(1, "the deleted event is not older than the end");
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.Status.Should().Be(SubscriptionStatus.Canceled);
        row.ExternalSubscriptionId.Should().BeNull();
        row.CurrentPeriodEndsAt.Should().Be(endedAt);
        row.PaysSecondRoleAddOn.Should().BeFalse();
    }

    [Fact]
    public async Task Webhook_SubscriptionUpdatedForACoachWithAnActiveGift_LeavesPlanPriceAndStatusUnchanged()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var other = await PaidPlanBuilder.CreateAsync(factory, priceMinorUnits: 59900);
        var otherPriceId = await SetStripePriceAsync(other);
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.GivenFreeAt = DateTimeOffset.UtcNow.AddDays(-1);
            row.FreeUntil = DateTimeOffset.UtcNow.AddDays(30);
        });
        var before = await ReadRowAsync(scenario.Coach.ProfileId);

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario with { PriceId = otherPriceId }, "past_due"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.SubscriptionPlanId.Should().Be(before.SubscriptionPlanId);
        after.SubscriptionPlanPriceId.Should().Be(before.SubscriptionPlanPriceId);
        after.Status.Should().Be(SubscriptionStatus.Active);
        after.GivenFreeAt.Should().NotBeNull();
    }

    /// <summary>A coach on a plan set by Form Up (free plan, gift given a day ago, no Stripe subscription yet).</summary>
    private async Task<Scenario> ArrangeOnGiftWithoutSubscriptionAsync()
    {
        var scenario = await ArrangeOnFreePlanAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.GivenFreeAt = DateTimeOffset.UtcNow.AddDays(-1));

        return scenario;
    }

    /// <summary>The test's clock instant in Unix seconds, read once on first use (#2459).</summary>
    private long? frozenNow;

    /// <summary>The test's clock instant in Unix seconds, read once on first use so every read in one test agrees (#2459).</summary>
    private long Now => frozenNow ??= DateTimeOffset.UtcNow.ToUnixTimeSeconds();

    private async Task AssertBoughtPlanReplacedGiftAsync(Scenario scenario)
    {
        var row = await ReadRowAsync(scenario.Coach.ProfileId);

        row.SubscriptionPlan.Code.Should().Be(scenario.PlanCode);
        row.Status.Should().Be(SubscriptionStatus.Active);
        row.ExternalSubscriptionId.Should().Be(scenario.SubscriptionId);
        row.GivenFreeAt.Should().BeNull();
        row.FreeUntil.Should().BeNull();
    }

    [Fact]
    public async Task Webhook_NewSubscriptionForACoachWithAGivenPlan_EndsTheGiftAndAppliesThePurchase()
    {
        var scenario = await ArrangeOnGiftWithoutSubscriptionAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertBoughtPlanReplacedGiftAsync(scenario);
    }

    [Fact]
    public async Task Webhook_SubscriptionOlderThanTheGift_KeepsTheGiftedPlan()
    {
        var scenario = await ArrangeOnGiftWithoutSubscriptionAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", subscriptionCreated: Now - 5 * 86400));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.SubscriptionPlan.Code.Should().Be("free");
        row.GivenFreeAt.Should().NotBeNull();
    }

    [Fact]
    public async Task Webhook_InvoicePaidBeforeSubscriptionCreated_DoesNotMakeTheSubscriptionEventStale()
    {
        var scenario = await ArrangeOnGiftWithoutSubscriptionAsync();
        var invoiceEventId = NewEventId();
        var invoiceId = $"in_{Guid.NewGuid():N}";

        await PostAsync(InvoiceEvent(invoiceEventId, "invoice.paid", scenario, created: Now + 5, invoiceId: invoiceId));
        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ProcessedCountAsync(invoiceEventId)).Should().Be(1, "the first payment is stored even before the subscription is recorded");
        (await ReadInvoicesAsync(invoiceId)).Should().ContainSingle();
        await AssertBoughtPlanReplacedGiftAsync(scenario);
    }

    [Fact]
    public async Task Webhook_InvoicePaid_StoresOneRowWithTheServicePeriodAndSummedDiscounts()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var invoiceId = $"in_{Guid.NewGuid():N}";
        var paidAt = Now - 30;
        var periodStart = Now - 20 * 86400;
        var periodEnd = Now + 10 * 86400;

        var response = await PostAsync(InvoiceEvent(
            NewEventId(), "invoice.paid", scenario, invoiceId: invoiceId, amountPaid: 49900, discounts: [1000, 2500], paidAt: paidAt,
            lines:
            [
                new LineSpec(Now - 5 * 86400, Now + 5 * 86400, Proration: true),
                new LineSpec(periodStart, periodEnd),
                new LineSpec(periodStart + 3600, periodEnd - 3600),
                new LineSpec(Now - 99 * 86400, Now + 99 * 86400, ParentType: "invoice_item_details"),
            ]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var invoice = (await ReadInvoicesAsync(invoiceId)).Should().ContainSingle().Subject;
        invoice.ProfessionalProfileId.Should().Be(scenario.Coach.ProfileId);
        invoice.AmountPaid.Should().Be(49900);
        invoice.DiscountAmount.Should().Be(3500);
        invoice.Currency.Should().Be("czk");
        invoice.PeriodStart.Should().Be(DateTimeOffset.FromUnixTimeSeconds(periodStart));
        invoice.PeriodEnd.Should().Be(DateTimeOffset.FromUnixTimeSeconds(periodEnd));
        invoice.PaidAt.Should().Be(DateTimeOffset.FromUnixTimeSeconds(paidAt));
    }

    [Fact]
    public async Task Webhook_InvoicePaidWithoutPaidAtOrLines_FallsBackToEventTimeAndInvoicePeriod()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var invoiceId = $"in_{Guid.NewGuid():N}";
        var created = Now - 60;

        await PostAsync(InvoiceEvent(NewEventId(), "invoice.paid", scenario, created: created, invoiceId: invoiceId));

        var invoice = (await ReadInvoicesAsync(invoiceId)).Should().ContainSingle().Subject;
        invoice.AmountPaid.Should().Be(0, "a zero-amount paid invoice is stored too");
        invoice.DiscountAmount.Should().Be(0);
        invoice.PaidAt.Should().Be(DateTimeOffset.FromUnixTimeSeconds(created));
    }

    [Fact]
    public async Task Webhook_InvoicePaymentFailed_StoresNoInvoice()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var invoiceId = $"in_{Guid.NewGuid():N}";

        await PostAsync(InvoiceEvent(NewEventId(), "invoice.payment_failed", scenario, invoiceId: invoiceId));

        (await ReadInvoicesAsync(invoiceId)).Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_InvoicePaidRedelivered_KeepsOneRow_AlsoUnderANewEventId()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var invoiceId = $"in_{Guid.NewGuid():N}";
        var payload = InvoiceEvent(NewEventId(), "invoice.paid", scenario, invoiceId: invoiceId, amountPaid: 100);

        await PostAsync(payload);
        var second = await PostAsync(payload);
        var otherEvent = await PostAsync(InvoiceEvent(NewEventId(), "invoice.paid", scenario, invoiceId: invoiceId, amountPaid: 100));

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        otherEvent.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadInvoicesAsync(invoiceId)).Should().ContainSingle();
    }

    [Fact]
    public async Task Webhook_InvoicePaidForUnknownCoach_Returns200_AndStoresNothing()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var stranger = scenario with { CustomerId = "cus_unknown", SubscriptionId = "sub_unknown" };
        var invoiceId = $"in_{Guid.NewGuid():N}";
        var eventId = NewEventId();

        var response = await PostAsync(InvoiceEvent(eventId, "invoice.paid", stranger, invoiceId: invoiceId));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadInvoicesAsync(invoiceId)).Should().BeEmpty();
        (await ProcessedCountAsync(eventId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_StaleInvoicePaid_StoresTheInvoice_AndLeavesTheSubscriptionAlone()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.Status = SubscriptionStatus.PastDue;
            row.LastExternalEventAt = DateTimeOffset.FromUnixTimeSeconds(Now);
        });
        var invoiceId = $"in_{Guid.NewGuid():N}";
        var eventId = NewEventId();

        await PostAsync(InvoiceEvent(eventId, "invoice.paid", scenario, created: Now - 600, invoiceId: invoiceId));

        (await ReadInvoicesAsync(invoiceId)).Should().ContainSingle();
        (await ProcessedCountAsync(eventId)).Should().Be(1);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.Status.Should().Be(SubscriptionStatus.PastDue);
        row.LastExternalEventAt.Should().Be(DateTimeOffset.FromUnixTimeSeconds(Now));
    }

    [Fact]
    public async Task Webhook_CoachProfileDeleted_KeepsTheInvoiceWithoutACoach()
    {
        var scenario = await ArrangeOnPaidPlanAsync();
        var invoiceId = $"in_{Guid.NewGuid():N}";
        await PostAsync(InvoiceEvent(NewEventId(), "invoice.paid", scenario, invoiceId: invoiceId, amountPaid: 100));

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.CoachSubscriptions.Where(cs => cs.ProfessionalProfileId == scenario.Coach.ProfileId).ExecuteDeleteAsync(Ct);
            await db.ProfessionalProfiles.Where(p => p.Id == scenario.Coach.ProfileId).ExecuteDeleteAsync(Ct);
        }

        var invoice = (await ReadInvoicesAsync(invoiceId)).Should().ContainSingle().Subject;
        invoice.ProfessionalProfileId.Should().BeNull();
        invoice.AmountPaid.Should().Be(100);
    }

    [Fact]
    public async Task Webhook_InvoicePaidAfterSubscriptionCreated_KeepsThePurchase()
    {
        var scenario = await ArrangeOnGiftWithoutSubscriptionAsync();
        var invoiceEventId = NewEventId();

        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", created: Now, subscriptionCreated: Now));
        await PostAsync(InvoiceEvent(invoiceEventId, "invoice.paid", scenario, created: Now + 5));

        (await ProcessedCountAsync(invoiceEventId)).Should().Be(1);
        await AssertBoughtPlanReplacedGiftAsync(scenario);
    }

    [Fact]
    public async Task Webhook_SameSubscriptionCreatedEventTwice_IsAppliedOnce()
    {
        var scenario = await ArrangeOnGiftWithoutSubscriptionAsync();
        var eventId = NewEventId();
        var payload = SubscriptionEvent(eventId, "customer.subscription.created", scenario, "active", created: Now, subscriptionCreated: Now);

        await PostAsync(payload);
        var second = await PostAsync(payload);

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
        await AssertBoughtPlanReplacedGiftAsync(scenario);
    }

    [Fact]
    public async Task Webhook_NewEventForARowBrokenByThePurchase_RepairsIt()
    {
        var scenario = await ArrangeOnGiftWithoutSubscriptionAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row => row.ExternalSubscriptionId = scenario.SubscriptionId);

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertBoughtPlanReplacedGiftAsync(scenario);
    }

    /// <summary>A paid coach with a scheduled downgrade pending, and a dearer plan priced in Stripe to upgrade to.</summary>
    private async Task<(Scenario Current, Scenario Upgraded, long PendingPriceRowId)> ArrangeUpgradeWithScheduledDowngradeAsync()
    {
        var current = await ArrangeOnPaidPlanAsync();
        var target = await PaidPlanBuilder.CreateAsync(factory);
        var targetPriceId = await SetStripePriceAsync(target);
        var downgrade = await PaidPlanBuilder.CreateAsync(factory);
        await SetStripePriceAsync(downgrade);
        await BillingTestData.SetPendingPlanAsync(factory, current.Coach.ProfileId, downgrade);
        var pending = (await ReadRowAsync(current.Coach.ProfileId)).PendingSubscriptionPlanPriceId!.Value;

        return (current, current with { PlanCode = target, PriceId = targetPriceId }, pending);
    }

    [Fact]
    public async Task Webhook_PendingUpdateApplied_SwitchesThePlan_AndClearsTheScheduledChangeMarker()
    {
        var (current, upgraded, _) = await ArrangeUpgradeWithScheduledDowngradeAsync();

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.pending_update_applied", upgraded, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(current.Coach.ProfileId);
        after.SubscriptionPlan.Code.Should().Be(upgraded.PlanCode);
        after.PendingSubscriptionPlanPriceId.Should().BeNull("the upgrade replaced the scheduled downgrade");
    }

    [Fact]
    public async Task Webhook_PendingUpdateAppliedAfterTheUpdatedEventOfTheSameChange_StillClearsTheMarker()
    {
        var (current, upgraded, pendingRowId) = await ArrangeUpgradeWithScheduledDowngradeAsync();
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", upgraded, "active", created: now));
        (await ReadRowAsync(current.Coach.ProfileId)).PendingSubscriptionPlanPriceId.Should().Be(pendingRowId, "the updated event does not know the marker");
        var appliedId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(appliedId, "customer.subscription.pending_update_applied", upgraded, "active", created: now - 5));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(current.Coach.ProfileId)).PendingSubscriptionPlanPriceId.Should().BeNull("an older event order must not lose the clear");
        (await ProcessedCountAsync(appliedId)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_PendingUpdateApplied_ForAnOlderEventWhoseChangeWasNotApplied_ChangesNothing()
    {
        var (current, upgraded, pendingRowId) = await ArrangeUpgradeWithScheduledDowngradeAsync();
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", current, "active", created: now));

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.pending_update_applied", upgraded, "active", created: now - 5));

        var after = await ReadRowAsync(current.Coach.ProfileId);
        after.SubscriptionPlan.Code.Should().Be(current.PlanCode);
        after.PendingSubscriptionPlanPriceId.Should().Be(pendingRowId);
    }

    [Fact]
    public async Task Webhook_PendingUpdateApplied_RepeatedEventId_IsANoOp()
    {
        var (current, upgraded, _) = await ArrangeUpgradeWithScheduledDowngradeAsync();
        var eventId = NewEventId();

        await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_applied", upgraded, "active"));
        await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_applied", upgraded, "active"));

        (await ProcessedCountAsync(eventId)).Should().Be(1);
        (await ReadRowAsync(current.Coach.ProfileId)).SubscriptionPlan.Code.Should().Be(upgraded.PlanCode);
    }

    /// <summary>A coach on a one-role plan who does not pay the add-on yet, so a pending add-on update can be applied or expire.</summary>
    private async Task<Scenario> ArrangeOneRolePlanWithoutAddOnAsync()
    {
        await SubscriptionPlanPriceBuilder.EnsureFreePlanAsync(factory);
        var coach = await TestActors.Trainer(factory).CreateAsync(Ct);
        var plan = await PaidPlanBuilder.CreateAsync(factory, addOnMinorUnits: 9900, bothRolesIncluded: false);
        var priceId = await SetStripePriceAsync(plan);
        await CoachSubscriptionBuilder.SubscribeToPlanAsync(factory, coach, plan);

        var scenario = new Scenario(coach, plan, priceId, $"cus_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
        await UpdateRowAsync(coach.ProfileId, row =>
        {
            row.ExternalCustomerId = scenario.CustomerId;
            row.ExternalSubscriptionId = scenario.SubscriptionId;
        });

        return scenario;
    }

    [Fact]
    public async Task Webhook_PendingUpdateAppliedWithTheAddOnLine_MarksTheAddOnPaid_AndKeepsThePlan()
    {
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();
        (await ReadRowAsync(scenario.Coach.ProfileId)).PaysSecondRoleAddOn.Should().BeFalse();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.pending_update_applied", scenario, "active", extraPriceIds: ["price_addon_unknown_to_plans"]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.PaysSecondRoleAddOn.Should().BeTrue();
        after.SubscriptionPlan.Code.Should().Be(scenario.PlanCode);
    }

    [Fact]
    public async Task Webhook_PendingUpdateAppliedWithTheAddOnLine_RepeatedEventId_IsANoOp()
    {
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();
        var eventId = NewEventId();

        await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_applied", scenario, "active", extraPriceIds: ["price_addon_unknown_to_plans"]));
        await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_applied", scenario, "active", extraPriceIds: ["price_addon_unknown_to_plans"]));

        (await ProcessedCountAsync(eventId)).Should().Be(1);
        (await ReadRowAsync(scenario.Coach.ProfileId)).PaysSecondRoleAddOn.Should().BeTrue();
    }

    private async Task<List<string>> RoleNamesAsync(Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.UserRoles
            .Where(userRole => userRole.UserId == userId)
            .Join(db.Roles, userRole => userRole.RoleId, role => role.Id, (_, role) => role.Name!)
            .ToListAsync(Ct);
    }

    private const string AddOnPrice = "price_addon_unknown_to_plans";

    [Fact]
    public async Task Webhook_PendingUpdateAppliedWithTheAddOnAndARememberedRole_AddsTheRoleOnce_AndClearsTheMarker()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();
        var appliedId = NewEventId();

        var first = await PostAsync(SubscriptionEvent(
            appliedId, "customer.subscription.pending_update_applied", scenario, "active", extraPriceIds: [AddOnPrice], pendingRole: "Nutritionist"));
        var again = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.pending_update_applied", scenario, "active", extraPriceIds: [AddOnPrice], pendingRole: "Nutritionist"));

        first.StatusCode.Should().Be(HttpStatusCode.OK);
        again.StatusCode.Should().Be(HttpStatusCode.OK);
        (await RoleNamesAsync(scenario.Coach.UserId)).Should().BeEquivalentTo(["Trainer", "Nutritionist"], "a second applied event adds no duplicate");
        (await ReadRowAsync(scenario.Coach.ProfileId)).PaysSecondRoleAddOn.Should().BeTrue();
        fake.ClearedPendingSecondRoles.Should().Contain(scenario.SubscriptionId);
        (await ProcessedCountAsync(appliedId)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_PendingUpdateAppliedWithTheAddOnAndARememberedRole_RestoresARemovedRole()
    {
        BillingTestData.ResetProvider(factory);
        await SubscriptionPlanPriceBuilder.EnsureFreePlanAsync(factory);
        var coach = await TestActors.Professional(factory, UserRole.Trainer, UserRole.Nutritionist)
            .WithRemovedCoachRoles(UserRole.Nutritionist).CreateAsync(Ct);
        var plan = await PaidPlanBuilder.CreateAsync(factory, addOnMinorUnits: 9900, bothRolesIncluded: false);
        var priceId = await SetStripePriceAsync(plan);
        await CoachSubscriptionBuilder.SubscribeToPlanAsync(factory, coach, plan);
        var scenario = new Scenario(coach, plan, priceId, $"cus_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
        await UpdateRowAsync(coach.ProfileId, row =>
        {
            row.ExternalCustomerId = scenario.CustomerId;
            row.ExternalSubscriptionId = scenario.SubscriptionId;
        });

        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.pending_update_applied", scenario, "active", extraPriceIds: [AddOnPrice], pendingRole: "Nutritionist"));

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var profile = await db.ProfessionalProfiles.AsNoTracking().SingleAsync(p => p.Id == coach.ProfileId, Ct);
        profile.NutritionistRoleRemovedAt.Should().BeNull();
        (await RoleNamesAsync(coach.UserId)).Should().BeEquivalentTo(["Trainer", "Nutritionist"]);
    }

    [Fact]
    public async Task Webhook_PendingUpdateAppliedAfterTheUpdatedEvent_StillAddsTheRememberedRole()
    {
        BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", scenario, "active", created: now, extraPriceIds: [AddOnPrice]));

        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.pending_update_applied", scenario, "active", created: now - 5, extraPriceIds: [AddOnPrice], pendingRole: "Nutritionist"));

        (await RoleNamesAsync(scenario.Coach.UserId)).Should().Contain("Nutritionist");
    }

    [Fact]
    public async Task Webhook_PendingUpdateAppliedWithoutTheAddOnLine_AddsNoRole_ButClearsALeftoverMarker()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();

        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.pending_update_applied", scenario, "active", pendingRole: "Nutritionist"));

        (await RoleNamesAsync(scenario.Coach.UserId)).Should().BeEquivalentTo(["Trainer"], "a plan upgrade must not buy a role");
        fake.ClearedPendingSecondRoles.Should().Contain(scenario.SubscriptionId);
    }

    [Fact]
    public async Task Webhook_PendingUpdateExpiredWithARememberedRole_AddsNoRole_AndClearsTheMarker()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.pending_update_expired", scenario, "active", pendingRole: "Nutritionist"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await RoleNamesAsync(scenario.Coach.UserId)).Should().BeEquivalentTo(["Trainer"]);
        fake.ClearedPendingSecondRoles.Should().ContainSingle().Which.Should().Be(scenario.SubscriptionId);
    }

    [Fact]
    public async Task Webhook_PendingUpdateExpiredForAnAddOn_LeavesTheAddOnUnpaid_AndRestoresNothing()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOneRolePlanWithoutAddOnAsync();
        var eventId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_expired", scenario, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        fake.ExpiredUpgradeRestores.Should().ContainSingle().Which.Should().Be(
            new FakeSubscriptionService.RestoreCall(scenario.SubscriptionId, false), "no scheduled change is kept, so nothing is rebuilt");
        var after = await ReadRowAsync(scenario.Coach.ProfileId);
        after.PaysSecondRoleAddOn.Should().BeFalse();
        after.SubscriptionPlan.Code.Should().Be(scenario.PlanCode);
        after.PendingSubscriptionPlanPriceId.Should().BeNull();
        (await ProcessedCountAsync(eventId)).Should().Be(1);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Webhook_PendingUpdateExpired_KeepsThePlan_AndAsksTheProviderToRestoreTheScheduledChange(bool rowHasScheduledChange)
    {
        var fake = BillingTestData.ResetProvider(factory);
        var (current, _, pendingRowId) = await ArrangeUpgradeWithScheduledDowngradeAsync();

        if (!rowHasScheduledChange)
        {
            await UpdateRowAsync(current.Coach.ProfileId, row => row.PendingSubscriptionPlanPriceId = null);
        }

        var eventId = NewEventId();
        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_expired", current, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        fake.ExpiredUpgradeRestores.Should().ContainSingle().Which.Should().Be(
            new FakeSubscriptionService.RestoreCall(current.SubscriptionId, rowHasScheduledChange));
        var after = await ReadRowAsync(current.Coach.ProfileId);
        after.SubscriptionPlan.Code.Should().Be(current.PlanCode);
        after.PendingSubscriptionPlanPriceId.Should().Be(rowHasScheduledChange ? pendingRowId : null);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_PendingUpdateExpired_WhenTheProviderFails_Returns500_AndStoresNoEventId_SoStripeRetries()
    {
        var fake = BillingTestData.ResetProvider(factory);
        fake.FailExpiredUpgradeRestore = true;
        var (current, _, _) = await ArrangeUpgradeWithScheduledDowngradeAsync();
        var eventId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(eventId, "customer.subscription.pending_update_expired", current, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        (await ProcessedCountAsync(eventId)).Should().Be(0);
    }

    [Fact]
    public async Task Webhook_PendingUpdateExpired_ForAnUnknownSubscription_Returns200_AndCallsNothing()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var unknown = new Scenario(await TestActors.Trainer(factory).CreateAsync(Ct), "none", "price_unknown", "cus_unknown", "sub_unknown");

        var response = await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.pending_update_expired", unknown, "active"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        fake.ExpiredUpgradeRestores.Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_WhenProcessingThrows_Returns500_AndStoresNoEventId()
    {
        // An event id longer than the 255-character column makes the single save fail after the change was staged.
        // A second host would replace FastEndpoints' process-wide service provider, so the failure is forced in the data.
        var scenario = await ArrangeOnPaidPlanAsync();
        var eventId = $"evt_{new string('x', 300)}";

        var response = await PostAsync(InvoiceEvent(eventId, "invoice.payment_failed", scenario));

        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        (await ProcessedCountAsync(eventId)).Should().Be(0, "a retry from Stripe must be able to reprocess the event");
        (await ReadRowAsync(scenario.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.Active, "the staged change rolls back with the event id");
    }

    /// <summary>A coach whose row tracks live subscription A, and a second subscription B of the same customer and price.</summary>
    private async Task<(Scenario Tracked, Scenario Duplicate, FakeSubscriptionService Fake)> ArrangeTrackedAndDuplicateAsync()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var tracked = await ArrangeOnPaidPlanAsync();

        return (tracked, tracked with { SubscriptionId = $"sub_{Guid.NewGuid():N}" }, fake);
    }

    private async Task AssertStillTracksAsync(Scenario tracked)
    {
        var row = await ReadRowAsync(tracked.Coach.ProfileId);

        row.ExternalSubscriptionId.Should().Be(tracked.SubscriptionId);
        row.Status.Should().Be(SubscriptionStatus.Active);
        row.LastExternalEventAt.Should().BeNull("the duplicate must not move the stale-event clock");
    }

    [Fact]
    public async Task Webhook_SecondSubscriptionCreatedActive_KeepsTheTrackedOne_AndCancelsTheDuplicate()
    {
        var (tracked, duplicate, fake) = await ArrangeTrackedAndDuplicateAsync();
        var notifiedBefore = CallsTo(tracked.Coach).Count;

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", duplicate, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertStillTracksAsync(tracked);
        fake.CancelledNow.Should().Equal(duplicate.SubscriptionId);
        CallsTo(tracked.Coach).Count.Should().Be(notifiedBefore, "the row did not change");
    }

    [Fact]
    public async Task Webhook_SecondSubscriptionCreatedIncomplete_IsIgnored_ThenCancelledOnceItBecomesActive()
    {
        var (tracked, duplicate, fake) = await ArrangeTrackedAndDuplicateAsync();

        var created = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", duplicate, "incomplete", created: Now, subscriptionCreated: Now));

        created.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertStillTracksAsync(tracked);
        fake.CancelledNow.Should().BeEmpty("an unpaid subscription is not cancelled yet");

        var activated = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", duplicate, "active", created: Now + 1, subscriptionCreated: Now));

        activated.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertStillTracksAsync(tracked);
        fake.CancelledNow.Should().Equal(duplicate.SubscriptionId);
    }

    [Fact]
    public async Task Webhook_SecondSubscriptionUpdatedCanceled_ChangesNothing_AndCancelsNothing()
    {
        var (tracked, duplicate, fake) = await ArrangeTrackedAndDuplicateAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", duplicate, "canceled", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertStillTracksAsync(tracked);
        fake.CancelledNow.Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_SecondSubscriptionDeleted_LeavesTheTrackedOneActive()
    {
        var (tracked, duplicate, fake) = await ArrangeTrackedAndDuplicateAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.deleted", duplicate, "canceled", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertStillTracksAsync(tracked);
        (await ReadRowAsync(tracked.Coach.ProfileId)).SubscriptionPlan.Code.Should().Be(tracked.PlanCode);
        fake.CancelledNow.Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_SecondSubscriptionActiveEventReplayed_CancelsOnce_AndLeavesTheRowAlone()
    {
        // Chosen path: the duplicate's event id is recorded (the event counts as handled) without marking the row changed,
        // so a Stripe replay is answered from the processed-events table and never reaches the provider again.
        var (tracked, duplicate, fake) = await ArrangeTrackedAndDuplicateAsync();
        var eventId = NewEventId();
        var payload = SubscriptionEvent(eventId, "customer.subscription.created", duplicate, "active", created: Now, subscriptionCreated: Now);

        await PostAsync(payload);
        var replay = await PostAsync(payload);

        replay.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
        fake.CancelledNow.Should().Equal(duplicate.SubscriptionId);
        await AssertStillTracksAsync(tracked);
    }

    [Fact]
    public async Task Webhook_SecondSubscriptionAfterAGiftWithAStaleId_IsAppliedAsAPurchase_WithoutCancelling()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var stale = await ArrangeOnPaidPlanAsync();
        await UpdateRowAsync(stale.Coach.ProfileId, row => row.GivenFreeAt = DateTimeOffset.UtcNow.AddDays(-1));
        var bought = stale with { SubscriptionId = $"sub_{Guid.NewGuid():N}" };

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", bought, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertBoughtPlanReplacedGiftAsync(bought);
        fake.CancelledNow.Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_NewSubscriptionAfterTheTrackedOneEnded_IsApplied_WithoutCancelling()
    {
        var (tracked, replacement, fake) = await ArrangeTrackedAndDuplicateAsync();

        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.deleted", tracked, "canceled", created: Now - 10, subscriptionCreated: Now - 100));
        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", replacement, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        await AssertBoughtPlanReplacedGiftAsync(replacement);
        fake.CancelledNow.Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_UpdateOfTheTrackedSubscription_StillApplies_WhenAnotherOneExists()
    {
        var (tracked, _, fake) = await ArrangeTrackedAndDuplicateAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", tracked, "past_due", created: Now, subscriptionCreated: Now - 100));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(tracked.Coach.ProfileId)).Status.Should().Be(SubscriptionStatus.PastDue);
        fake.CancelledNow.Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_PendingUpdateExpiredForASecondSubscription_TouchesNeitherTheTrackedOneNorItsMarkers()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var (tracked, _, pendingRowId) = await ArrangeUpgradeWithScheduledDowngradeAsync();
        var duplicate = tracked with { SubscriptionId = $"sub_{Guid.NewGuid():N}" };
        var eventId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(
            eventId, "customer.subscription.pending_update_expired", duplicate, "incomplete_expired", pendingRole: "Nutritionist"));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        fake.ExpiredUpgradeRestores.Should().BeEmpty();
        fake.ClearedPendingSecondRoles.Should().BeEmpty();
        fake.CancelledNow.Should().BeEmpty();
        var row = await ReadRowAsync(tracked.Coach.ProfileId);
        row.ExternalSubscriptionId.Should().Be(tracked.SubscriptionId);
        row.Status.Should().Be(SubscriptionStatus.Active);
        row.PendingSubscriptionPlanPriceId.Should().Be(pendingRowId);
        (await ProcessedCountAsync(eventId)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_WhenCancellingTheDuplicateFails_Returns500_AndStoresNoEventId_SoStripeRetries()
    {
        var (tracked, duplicate, fake) = await ArrangeTrackedAndDuplicateAsync();
        fake.CancelNowHook = _ => throw new BillingProviderException("Fake cancel failure.");
        var eventId = NewEventId();

        var response = await PostAsync(SubscriptionEvent(
            eventId, "customer.subscription.created", duplicate, "active", created: Now, subscriptionCreated: Now));

        response.StatusCode.Should().Be(HttpStatusCode.InternalServerError);
        (await ProcessedCountAsync(eventId)).Should().Be(0);
        await AssertStillTracksAsync(tracked);
    }

    private async Task<int> RedemptionCountAsync(long promotionId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.PromotionRedemptions.CountAsync(r => r.PromotionId == promotionId, Ct);
    }

    /// <summary>A coach about to subscribe, a code promotion for their plan, and the discount the fake provider reports.</summary>
    private async Task<(Scenario Scenario, Promotion Promotion, DateTimeOffset EndsAt)> ArrangeDiscountAsync(bool reportedAsCode = true)
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOnFreePlanAsync();
        var promotion = await PromotionBuilder.CreateAsync(factory, [scenario.PlanCode]);
        var endsAt = DateTimeOffset.UtcNow.AddMonths(3);
        fake.SubscriptionDiscounts[scenario.SubscriptionId] = new SubscriptionDiscount(
            promotion.StripeCouponId, reportedAsCode ? promotion.StripePromotionCodeId : null, endsAt);

        return (scenario, promotion, endsAt);
    }

    [Fact]
    public async Task Webhook_SubscriptionWithOurPromotionCode_RecordsTheRedemption_AndSetsTheCurrentPromotion()
    {
        var (scenario, promotion, endsAt) = await ArrangeDiscountAsync();

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.CurrentPromotionId.Should().Be(promotion.Id);
        row.CurrentPromotionEndsAt.Should().BeCloseTo(endsAt, TimeSpan.FromSeconds(1));
        row.FirstPaidAt.Should().NotBeNull("a live provider subscription means the coach has now paid");
        (await RedemptionCountAsync(promotion.Id)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_DiscountOfAPromotionAnAdminEnded_IsStillLinked_SoCoachesKeepIt()
    {
        var (scenario, promotion, _) = await ArrangeDiscountAsync();
        await EndPromotionAsync(promotion.Id);

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        (await ReadRowAsync(scenario.Coach.ProfileId)).CurrentPromotionId.Should().Be(promotion.Id);
        (await RedemptionCountAsync(promotion.Id)).Should().Be(1);
    }

    private async Task EndPromotionAsync(long promotionId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        await db.Promotions
            .Where(p => p.Id == promotionId)
            .ExecuteUpdateAsync(set => set.SetProperty(p => p.EndedAt, DateTimeOffset.UtcNow.AddMinutes(-5)), Ct);
    }

    [Fact]
    public async Task Webhook_AnAutomaticCouponWithoutAPromotionCode_IsMappedByItsCouponId()
    {
        var (scenario, promotion, _) = await ArrangeDiscountAsync(reportedAsCode: false);

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        (await ReadRowAsync(scenario.Coach.ProfileId)).CurrentPromotionId.Should().Be(promotion.Id);
        (await RedemptionCountAsync(promotion.Id)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_ADiscountOfTheAnnualCoupon_ResolvesThePromotion_AndWritesTheRedemption()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOnFreePlanAsync();
        var promotion = await PromotionBuilder.CreateAsync(
            factory, [scenario.PlanCode], PromotionMode.Automatic, p =>
            {
                p.Duration = PromotionDuration.Months;
                p.DurationMonths = 3;
                p.StripePromotionCodeId = null;
                p.StripeAnnualCouponId = $"coupon_annual_{Guid.NewGuid():N}";
            });
        fake.SubscriptionDiscounts[scenario.SubscriptionId] = new SubscriptionDiscount(promotion.StripeAnnualCouponId, null, null);

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        (await ReadRowAsync(scenario.Coach.ProfileId)).CurrentPromotionId.Should().Be(promotion.Id);
        (await RedemptionCountAsync(promotion.Id)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_TheSamePromotionOnALaterEvent_StaysOneRedemptionPerCoach()
    {
        var (scenario, promotion, _) = await ArrangeDiscountAsync();

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));
        var second = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario, "active", discountIds: ["di_1"], created: DateTimeOffset.UtcNow.AddMinutes(1).ToUnixTimeSeconds()));

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        (await RedemptionCountAsync(promotion.Id)).Should().Be(1);
    }

    [Fact]
    public async Task Webhook_ASubscriptionWithoutADiscount_ClearsTheCurrentPromotion()
    {
        var (scenario, promotion, _) = await ArrangeDiscountAsync();
        await UpdateRowAsync(scenario.Coach.ProfileId, row =>
        {
            row.CurrentPromotionId = promotion.Id;
            row.CurrentPromotionEndsAt = DateTimeOffset.UtcNow.AddDays(5);
        });

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.updated", scenario, "active"));

        var row = await ReadRowAsync(scenario.Coach.ProfileId);
        row.CurrentPromotionId.Should().BeNull();
        row.CurrentPromotionEndsAt.Should().BeNull();
    }

    private async Task<List<CoachEvent>> PromotionEventsAsync(Actor coach)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        return await db.CoachEvents
            .AsNoTracking()
            .Where(e => e.CoachUserId == coach.UserId && e.EventType == CoachEventType.PromotionCodeApplied)
            .ToListAsync(Ct);
    }

    [Fact]
    public async Task Webhook_CodePromotionLandingOnTheSubscription_RecordsOnePromotionCodeApplied_AndALaterEventAddsNone()
    {
        var (scenario, promotion, _) = await ArrangeDiscountAsync();

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));
        await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.updated", scenario, "active", discountIds: ["di_1"], created: DateTimeOffset.UtcNow.AddMinutes(1).ToUnixTimeSeconds()));

        var recorded = (await PromotionEventsAsync(scenario.Coach)).Should().ContainSingle().Subject;
        recorded.IdempotencyKey.Should().Be($"promo:{scenario.Coach.ProfileId}:{promotion.Id}");
        recorded.PromotionId.Should().Be(promotion.Id);
        recorded.PlanCode.Should().Be(scenario.PlanCode);
        recorded.DiscountedMonthlyRevenueEffectMinorUnits.Should().BeLessThan(recorded.FullMonthlyRevenueEffectMinorUnits);
    }

    [Fact]
    public async Task Webhook_CodePromotion_WhenTheApplyEndpointKeyAlreadyExists_AddsNoSecondEvent()
    {
        var (scenario, promotion, _) = await ArrangeDiscountAsync();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            db.CoachEvents.Add(new CoachEvent
            {
                CoachUserId = scenario.Coach.UserId,
                EventType = CoachEventType.PromotionCodeApplied,
                OccurredAt = DateTimeOffset.UtcNow,
                IdempotencyKey = $"promo:{scenario.Coach.ProfileId}:{promotion.Id}",
            });
            await db.SaveChangesAsync(Ct);
        }

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await PromotionEventsAsync(scenario.Coach)).Should().ContainSingle();
        (await ReadRowAsync(scenario.Coach.ProfileId)).CurrentPromotionId.Should().Be(promotion.Id);
    }

    [Fact]
    public async Task Webhook_AutomaticPromotionLanding_RecordsNoPromotionCodeApplied()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOnFreePlanAsync();
        var promotion = await PromotionBuilder.CreateAsync(factory, [scenario.PlanCode], PromotionMode.Automatic);
        fake.SubscriptionDiscounts[scenario.SubscriptionId] = new SubscriptionDiscount(promotion.StripeCouponId, null, null);

        await PostAsync(SubscriptionEvent(NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        (await ReadRowAsync(scenario.Coach.ProfileId)).CurrentPromotionId.Should().Be(promotion.Id);
        (await PromotionEventsAsync(scenario.Coach)).Should().BeEmpty();
    }

    [Fact]
    public async Task Webhook_ADiscountThatIsNotOurPromotion_SetsNoPromotionAndRecordsNothing()
    {
        var fake = BillingTestData.ResetProvider(factory);
        var scenario = await ArrangeOnFreePlanAsync();
        var promotion = await PromotionBuilder.CreateAsync(factory, [scenario.PlanCode]);
        fake.SubscriptionDiscounts[scenario.SubscriptionId] = new SubscriptionDiscount("formup-gift-100", null, null);

        var response = await PostAsync(SubscriptionEvent(
            NewEventId(), "customer.subscription.created", scenario, "active", discountIds: ["di_1"]));

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await ReadRowAsync(scenario.Coach.ProfileId)).CurrentPromotionId.Should().BeNull();
        (await RedemptionCountAsync(promotion.Id)).Should().Be(0);
    }
}
