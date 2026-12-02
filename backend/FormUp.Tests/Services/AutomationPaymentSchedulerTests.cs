using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Services;
using FormUp.Tests.Builders;
using FormUp.Tests.Endpoints.Automations;
using FormUp.Tests.Infrastructure;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using static FormUp.Tests.Endpoints.ClientPayments.ClientPaymentFixtures;
using static FormUp.Tests.Endpoints.PaymentSettings.PaymentSettingsFixtures;

namespace FormUp.Tests.Services;

/// <summary>
/// The automation worker's payment events: a send before the client's next payment period starts and a reminder
/// after a requested payment went overdue. Each test drives the worker with an explicit instant.
/// </summary>
[Collection(TestCollection.Shard2)]
public class AutomationPaymentSchedulerTests(FitnessApiFactory factory)
{
    private static readonly CancellationToken Ct = TestContext.Current.CancellationToken;

    private const int DaysBefore = 3;

    private AutomationScheduler Scheduler => factory.Services.GetRequiredService<AutomationScheduler>();

    private async Task<T> WithDbAsync<T>(Func<ApplicationDbContext, Task<T>> read)
    {
        using var scope = factory.Services.CreateScope();
        return await read(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
    }

    private Task<AutomationRule> InsertRuleAsync(
        PaymentWorld world, AutomationEventType eventType, AutomationActionType action, int offsetDays, AutomationOffsetDirection direction) =>
        AutomationTestData.InsertRuleAsync(factory, world.Coach, rule =>
        {
            rule.ActionType = action;
            rule.TriggerKind = AutomationTriggerKind.Event;
            rule.EventType = eventType;
            rule.EventOffsetDays = offsetDays;
            rule.EventOffsetDirection = direction;
            rule.ScheduleInterval = null;
            rule.ScheduleUnit = null;
            rule.SkipWhilePreviousUnanswered = true;
        });

    private Task<AutomationRule> InsertDueRuleAsync(PaymentWorld world, AutomationActionType action) =>
        InsertRuleAsync(world, AutomationEventType.PaymentDue, action, DaysBefore, AutomationOffsetDirection.Before);

    /// <summary>Starts a monthly package today and returns the first day of the period after the current one.</summary>
    private static async Task<DateOnly> StartMonthlyAndGetNextPeriodAsync(PaymentWorld world)
    {
        var rows = await StartMonthlyAsync(world);

        return rows.Max(row => row.PeriodStart)!.Value;
    }

    /// <summary>The first tick on which a send-before rule is due for a period: the afternoon of the send day.</summary>
    private static DateTime TickFor(DateOnly periodStart) =>
        ClientPaymentSchedule.StartOfDayUtc(periodStart.AddDays(-DaysBefore)).AddHours(14);

    private Task DeletePaymentRowsAsync(PaymentWorld world) =>
        WithDbAsync(async db =>
            await db.ClientPayments
                .Where(p => p.ProfessionalProfileId == world.Coach.ProfileId)
                .ExecuteDeleteAsync(Ct));

    private Task<List<AutomationRun>> RunsAsync(AutomationRule rule) =>
        WithDbAsync(db => db.AutomationRuns.AsNoTracking().Where(r => r.AutomationRuleId == rule.Id).ToListAsync(Ct));

    private Task<List<ClientPayment>> PaymentsAsync(PaymentWorld world) =>
        WithDbAsync(db => db.ClientPayments.AsNoTracking()
            .Where(p => p.ProfessionalProfileId == world.Coach.ProfileId)
            .OrderBy(p => p.PeriodStart)
            .ToListAsync(Ct));

    private Task<List<Notification>> NotificationsAsync(Guid recipientUserId, NotificationType type) =>
        WithDbAsync(db => db.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == recipientUserId && n.Type == type)
            .ToListAsync(Ct));

    /// <summary>The title a recipient gets for a type and variant, in their own language.</summary>
    private Task<string> TitleForAsync(Guid userId, NotificationType type, string? variant) =>
        WithDbAsync(async db =>
        {
            var language = await db.Users.Where(u => u.Id == userId).Select(u => u.Language).FirstAsync(Ct);

            return NotificationTemplates.Resolve(type, language, null, variant).Title;
        });

    private int EmailsTo(PaymentWorld world) =>
        Email(factory).SentPaymentRequests.Count(e => e.ToEmail == world.Client.Email);

    [Fact]
    public async Task PaymentDueRequestPayment_ClientWithoutStoredRows_RequestsTheNextPeriodOnce()
    {
        var world = await CreateWorldAsync(factory);
        var next = await StartMonthlyAndGetNextPeriodAsync(world);
        await DeletePaymentRowsAsync(world);
        var rule = await InsertDueRuleAsync(world, AutomationActionType.RequestPayment);

        await Scheduler.RunDueNowAsync(TickFor(next), Ct);
        await Scheduler.RunDueNowAsync(TickFor(next).AddMinutes(5), Ct);

        var run = (await RunsAsync(rule)).Should().ContainSingle("a second tick sends nothing more").Subject;
        run.Status.Should().Be(AutomationRunStatus.Sent);

        var requested = (await PaymentsAsync(world)).Should().ContainSingle(p => p.Status == ClientPaymentStatus.Requested).Subject;
        requested.PeriodStart.Should().Be(next);
        requested.DueDate.Should().Be(next, "the first request of a period is due when the period starts");
        run.DeliveredEntityId.Should().Be(requested.PublicId);

        EmailsTo(world).Should().Be(1);
        var notification = (await NotificationsAsync(world.Client.UserId, NotificationType.PaymentRequested)).Should().ContainSingle().Subject;
        notification.Title.Should().Be(await TitleForAsync(world.Client.UserId, NotificationType.PaymentRequested, null));

        (await WithDbAsync(db => db.AutomationClientOverrides.AnyAsync(o => o.AutomationRuleId == rule.Id, Ct)))
            .Should().BeFalse("the worker never pauses a client");
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task PaymentDueRequestPayment_OneChannelOff_SendsOnlyTheChosenChannel(bool email, bool appNotification)
    {
        var world = await CreateWorldAsync(factory);
        var next = await StartMonthlyAndGetNextPeriodAsync(world);
        await DeletePaymentRowsAsync(world);
        var rule = await AutomationTestData.InsertRuleAsync(factory, world.Coach, r =>
        {
            r.ActionType = AutomationActionType.RequestPayment;
            r.TriggerKind = AutomationTriggerKind.Event;
            r.EventType = AutomationEventType.PaymentDue;
            r.EventOffsetDays = DaysBefore;
            r.EventOffsetDirection = AutomationOffsetDirection.Before;
            r.ScheduleInterval = null;
            r.ScheduleUnit = null;
            r.SendPaymentEmail = email;
            r.SendPaymentAppNotification = appNotification;
        });

        await Scheduler.RunDueNowAsync(TickFor(next), Ct);

        (await RunsAsync(rule)).Should().ContainSingle().Which.Status.Should().Be(AutomationRunStatus.Sent);
        (await PaymentsAsync(world)).Should().ContainSingle(p => p.Status == ClientPaymentStatus.Requested);
        EmailsTo(world).Should().Be(email ? 1 : 0);
        (await NotificationsAsync(world.Client.UserId, NotificationType.PaymentRequested))
            .Should().HaveCount(appNotification ? 1 : 0);
    }

    [Fact]
    public async Task PaymentDueNotifyCoachPayment_TellsTheCoachAndRequestsNothing()
    {
        var world = await CreateWorldAsync(factory);
        var next = await StartMonthlyAndGetNextPeriodAsync(world);
        var rule = await InsertDueRuleAsync(world, AutomationActionType.NotifyCoachPayment);

        await Scheduler.RunDueNowAsync(TickFor(next), Ct);

        (await RunsAsync(rule)).Should().ContainSingle(r => r.Status == AutomationRunStatus.Sent);
        var notice = (await NotificationsAsync(world.Coach.UserId, NotificationType.CoachPaymentDue)).Should().ContainSingle().Subject;
        notice.Title.Should().Be(await TitleForAsync(world.Coach.UserId, NotificationType.CoachPaymentDue, NotificationTemplates.CoachPaymentDueDue));
        notice.Data.Should().Contain(world.Client.PublicId.ToString());
        (await PaymentsAsync(world)).Should().OnlyContain(p => p.Status == ClientPaymentStatus.Upcoming);
        EmailsTo(world).Should().Be(0);
    }

    [Fact]
    public async Task PaymentDueRequestPayment_NextPeriodAlreadyRequested_SkipsAsNotDue()
    {
        var world = await CreateWorldAsync(factory);
        var next = await StartMonthlyAndGetNextPeriodAsync(world);
        var nextRow = (await ListAsync(world)).Single(row => row.PeriodStart == next);
        (await PostActionAsync(world, nextRow.PaymentId, "request", new { SendEmail = true })).EnsureSuccessStatusCode();
        var rule = await InsertDueRuleAsync(world, AutomationActionType.RequestPayment);

        await Scheduler.RunDueNowAsync(TickFor(next), Ct);

        var run = (await RunsAsync(rule)).Should().ContainSingle().Subject;
        run.Status.Should().Be(AutomationRunStatus.Skipped);
        run.SkipReason.Should().Be(AutomationSkipReason.PaymentNotDue);
        EmailsTo(world).Should().Be(1, "only the coach's own request went out");
    }

    [Fact]
    public async Task PaymentDueRequestPayment_CoachWithoutBankAccount_SkipsAndTellsTheCoach()
    {
        var world = await CreateWorldAsync(factory, bankAccount: false);
        var next = await StartMonthlyAndGetNextPeriodAsync(world);
        var rule = await InsertDueRuleAsync(world, AutomationActionType.RequestPayment);

        await Scheduler.RunDueNowAsync(TickFor(next), Ct);

        var run = (await RunsAsync(rule)).Should().ContainSingle().Subject;
        run.Status.Should().Be(AutomationRunStatus.Skipped);
        run.SkipReason.Should().Be(AutomationSkipReason.BankAccountNotSet);
        var notice = (await NotificationsAsync(world.Coach.UserId, NotificationType.CoachPaymentDue)).Should().ContainSingle().Subject;
        notice.Title.Should().Be(await TitleForAsync(
            world.Coach.UserId, NotificationType.CoachPaymentDue, NotificationTemplates.CoachPaymentDueBankAccountMissing));
        (await PaymentsAsync(world)).Should().OnlyContain(p => p.Status == ClientPaymentStatus.Upcoming);
        EmailsTo(world).Should().Be(0);
    }

    [Fact]
    public async Task PaymentDueRequestPayment_CoachWithoutPaymentsFeature_SendsNothing()
    {
        var world = await CreateWorldAsync(factory);
        var next = await StartMonthlyAndGetNextPeriodAsync(world);
        var rule = await InsertDueRuleAsync(world, AutomationActionType.RequestPayment);
        await CoachSubscriptionBuilder.MoveToPlanAsync(factory, world.Coach, plan => plan.CanUsePayments = false);

        await Scheduler.RunDueNowAsync(TickFor(next), Ct);

        (await RunsAsync(rule)).Should().BeEmpty();
        EmailsTo(world).Should().Be(0);
    }

    [Fact]
    public async Task PaymentOverdueRequestPayment_RemindsOnlyAboutARequestedPaymentAndKeepsItsDueDate()
    {
        var world = await CreateWorldAsync(factory);
        await StartMonthlyAsync(world);
        var dueDate = Today.AddDays(-3);
        var requestedId = await SeedPastPaymentAsync(world, dueDate, ClientPaymentStatus.Requested);
        var neverRequestedId = await SeedPastPaymentAsync(world, dueDate, ClientPaymentStatus.Upcoming);
        var rule = await AutomationTestData.InsertRuleAsync(factory, world.Coach, r =>
        {
            r.ActionType = AutomationActionType.RequestPayment;
            r.TriggerKind = AutomationTriggerKind.Event;
            r.EventType = AutomationEventType.PaymentOverdue;
            r.EventOffsetDays = 0;
            r.EventOffsetDirection = AutomationOffsetDirection.After;
            r.ScheduleInterval = null;
            r.ScheduleUnit = null;
        });

        // The rule must predate the overdue day (a rule never reminds about what became overdue before it existed);
        // the context stamps DateCreated on insert, so it is moved back afterwards.
        var created = DateTime.UtcNow.AddDays(-30);
        await WithDbAsync(db => db.AutomationRules
            .Where(r => r.Id == rule.Id)
            .ExecuteUpdateAsync(set => set.SetProperty(r => r.DateCreated, created), Ct));
        var tick = ClientPaymentSchedule.StartOfDayUtc(dueDate.AddDays(1)).AddHours(14);

        await Scheduler.RunDueNowAsync(tick, Ct);
        await Scheduler.RunDueNowAsync(tick.AddMinutes(5), Ct);

        var run = (await RunsAsync(rule)).Should().ContainSingle("one reminder per payment, and a never-requested one does not count").Subject;
        run.Status.Should().Be(AutomationRunStatus.Sent);
        run.Occurrence.Should().Be($"overdue:{requestedId:N}");
        run.DeliveredEntityId.Should().Be(requestedId);

        var reminded = await ReadStoredAsync(factory, requestedId);
        reminded.Status.Should().Be(ClientPaymentStatus.Requested);
        reminded.DueDate.Should().Be(dueDate);
        (await ReadStoredAsync(factory, neverRequestedId)).Status.Should().Be(ClientPaymentStatus.Upcoming);

        EmailsTo(world).Should().Be(1);
        var notification = (await NotificationsAsync(world.Client.UserId, NotificationType.PaymentRequested)).Should().ContainSingle().Subject;
        notification.Title.Should().Be(await TitleForAsync(
            world.Client.UserId, NotificationType.PaymentRequested, NotificationTemplates.PaymentRequestedOverdue));
    }
}
