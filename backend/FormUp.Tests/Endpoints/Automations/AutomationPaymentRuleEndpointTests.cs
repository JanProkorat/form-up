using System.Net;
using System.Net.Http.Json;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Automations.GetClientAutomations;
using FormUp.Application.Features.Automations.Shared;
using FormUp.Tests.Builders;
using FormUp.Tests.Endpoints.ClientPayments;
using FormUp.Tests.Infrastructure;
using FluentAssertions;
using static FormUp.Tests.Endpoints.ClientPayments.ClientPaymentFixtures;
using static FormUp.Tests.Endpoints.PaymentSettings.PaymentSettingsFixtures;

namespace FormUp.Tests.Endpoints.Automations;

/// <summary>
/// Integration tests for payment rules on the automation write endpoints: the payments entitlement and the
/// payment event / payment action pairing.
/// </summary>
[Collection(TestCollection.Shard3)]
public class AutomationPaymentRuleEndpointTests(FitnessApiFactory factory)
{
    private static readonly CancellationToken Ct = TestContext.Current.CancellationToken;

    private static Dictionary<string, object?> PaymentRuleBody() => new()
    {
        ["name"] = "Ask for payment",
        ["actionType"] = "RequestPayment",
        ["triggerKind"] = "Event",
        ["eventType"] = "PaymentDue",
        ["eventOffsetDays"] = 3,
        ["eventOffsetDirection"] = "Before",
    };

    private static Dictionary<string, object?> TriggerBody(string eventType, string direction) => new()
    {
        ["triggerKind"] = "Event",
        ["eventType"] = eventType,
        ["eventOffsetDays"] = 3,
        ["eventOffsetDirection"] = direction,
    };

    private Task<Application.Domain.Entities.AutomationRule> InsertPaymentRuleAsync(ClientPaymentFixtures.PaymentWorld world) =>
        AutomationTestData.InsertRuleAsync(factory, world.Coach, r =>
        {
            r.ActionType = AutomationActionType.RequestPayment;
            r.TriggerKind = AutomationTriggerKind.Event;
            r.EventType = AutomationEventType.PaymentDue;
            r.EventOffsetDays = 3;
            r.EventOffsetDirection = AutomationOffsetDirection.Before;
            r.ScheduleInterval = null;
            r.ScheduleUnit = null;
        });

    [Fact]
    public async Task ClientSummary_SentPaymentRun_CountsAsSentButNotWaiting()
    {
        var world = await CreateWorldAsync(factory);
        var rule = await InsertPaymentRuleAsync(world);
        await AutomationTestData.AddRunAsync(
            factory, rule.PublicId, world.Client.ProfileId, AutomationRunStatus.Sent, sentAt: DateTime.UtcNow);

        var response = await world.Coach.Http.GetFromJsonAsync<GetClientAutomationsResponse>(
            $"/trainer/clients/{world.Client.PublicId}/automations", AutomationTestData.Json, Ct);

        response!.Last30Days.Sent.Should().Be(1);
        response.Last30Days.Waiting.Should().Be(0, "a payment run is never answered, so it never waits");
        response.Last30Days.Answered.Should().Be(0);
    }

    [Fact]
    public async Task PaymentRuleWrites_CoachWithoutPayments_Return403PaymentsNotEntitled()
    {
        var world = await CreateWorldAsync(factory, entitled: false);
        var rule = await InsertPaymentRuleAsync(world);

        var create = await world.Coach.Http.PostAsJsonAsync("/trainer/automations/rules", PaymentRuleBody(), Ct);
        var createForClient = await world.Coach.Http.PostAsJsonAsync(
            $"/trainer/clients/{world.Client.PublicId}/automations", PaymentRuleBody(), Ct);
        var update = await world.Coach.Http.PutAsJsonAsync($"/trainer/automations/rules/{rule.PublicId}", PaymentRuleBody(), Ct);
        var overridden = await world.Coach.Http.PutAsJsonAsync(
            $"/trainer/clients/{world.Client.PublicId}/automations/{rule.PublicId}/override",
            TriggerBody("PaymentDue", "Before"),
            Ct);

        foreach (var response in new[] { create, createForClient, update, overridden })
        {
            response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
            (await ProblemCodeAsync(response)).Should().Be("PAYMENTS_NOT_ENTITLED");
        }
    }

    [Fact]
    public async Task Create_PaymentRuleWithPayments_RoundTripsAndSwitchingOffStaysAllowedAfterDowngrade()
    {
        var world = await CreateWorldAsync(factory);

        var created = await world.Coach.Http.PostAsJsonAsync("/trainer/automations/rules", PaymentRuleBody(), Ct);

        created.StatusCode.Should().Be(HttpStatusCode.OK);
        var rule = (await created.Content.ReadFromJsonAsync<AutomationRuleDto>(AutomationTestData.Json, Ct))!;
        rule.ActionType.Should().Be(AutomationActionType.RequestPayment);
        rule.EventType.Should().Be(AutomationEventType.PaymentDue);
        rule.EventOffsetDirection.Should().Be(AutomationOffsetDirection.Before);

        await CoachSubscriptionBuilder.MoveToPlanAsync(factory, world.Coach, plan => plan.CanUsePayments = false);
        var disabledBody = PaymentRuleBody();
        disabledBody["enabled"] = false;

        var disabled = await world.Coach.Http.PutAsJsonAsync($"/trainer/automations/rules/{rule.RuleId}", disabledBody, Ct);

        disabled.StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Create_PaymentRuleWithEmailOff_ReadsBackEmailOffAndNotificationOn()
    {
        var world = await CreateWorldAsync(factory);
        var body = PaymentRuleBody();
        body["sendPaymentEmail"] = false;

        var created = await world.Coach.Http.PostAsJsonAsync("/trainer/automations/rules", body, Ct);

        created.StatusCode.Should().Be(HttpStatusCode.OK);
        var rule = (await created.Content.ReadFromJsonAsync<AutomationRuleDto>(AutomationTestData.Json, Ct))!;
        rule.SendPaymentEmail.Should().BeFalse();
        rule.SendPaymentAppNotification.Should().BeTrue();
    }

    [Fact]
    public async Task Create_PaymentRuleWithBothChannelsOff_Returns400()
    {
        var world = await CreateWorldAsync(factory);
        var body = PaymentRuleBody();
        body["sendPaymentEmail"] = false;
        body["sendPaymentAppNotification"] = false;

        var response = await world.Coach.Http.PostAsJsonAsync("/trainer/automations/rules", body, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ErrorCodesAsync(response)).Should().Contain("AUTOMATION_PAYMENT_CHANNEL_REQUIRED");
    }

    [Fact]
    public async Task Create_PaymentActionWithOtherEvent_Returns400()
    {
        var world = await CreateWorldAsync(factory);
        var body = PaymentRuleBody();
        body["eventType"] = "ClientJoined";
        body["eventOffsetDirection"] = "After";

        var response = await world.Coach.Http.PostAsJsonAsync("/trainer/automations/rules", body, Ct);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ErrorCodesAsync(response)).Should().Contain("AUTOMATION_EVENT_INVALID");
    }

    [Fact]
    public async Task Override_ChangingTheEventAcrossThePaymentBoundary_Returns400()
    {
        var world = await CreateWorldAsync(factory);
        var paymentRule = await InsertPaymentRuleAsync(world);
        var measurementRule = await AutomationTestData.InsertRuleAsync(factory, world.Coach);
        var route = $"/trainer/clients/{world.Client.PublicId}/automations";

        var paymentToOther = await world.Coach.Http.PutAsJsonAsync(
            $"{route}/{paymentRule.PublicId}/override", TriggerBody("ClientJoined", "After"), Ct);
        var otherToPayment = await world.Coach.Http.PutAsJsonAsync(
            $"{route}/{measurementRule.PublicId}/override", TriggerBody("PaymentDue", "Before"), Ct);
        var paymentToPayment = await world.Coach.Http.PutAsJsonAsync(
            $"{route}/{paymentRule.PublicId}/override", TriggerBody("PaymentOverdue", "After"), Ct);

        paymentToOther.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ProblemCodeAsync(paymentToOther)).Should().Be("AUTOMATION_EVENT_INVALID");
        otherToPayment.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await ProblemCodeAsync(otherToPayment)).Should().Be("AUTOMATION_EVENT_INVALID");
        paymentToPayment.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }
}
