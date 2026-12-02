using System.Globalization;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.PhotoDiaryRequests;
using FormUp.Application.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FormUp.Application.Infrastructure.Services;

/// <summary>
/// Sends one occurrence of an automation rule to one client: re-checks that the client is still
/// reachable, applies the rule's options, records the run and delivers the request. The caller owns
/// the transaction, so the run and the delivery commit or roll back together. Pushes and realtime
/// events wait in <paramref name="afterCommit"/> until the caller has committed.
/// </summary>
/// <param name="db">Application database context.</param>
/// <param name="notifications">Writes the in-app notification row.</param>
/// <param name="afterCommit">Holds the pushes and realtime events until the transaction commits.</param>
/// <param name="entitlementService">Resolves the coach's subscription entitlements.</param>
/// <param name="paymentRequester">Freezes a payment as requested and emails the client.</param>
/// <param name="logger">Logger.</param>
public sealed class AutomationOccurrenceSender(
    IApplicationDbContext db,
    INotificationService notifications,
    AutomationAfterCommitQueue afterCommit,
    EntitlementService entitlementService,
    ClientPaymentRequester paymentRequester,
    ILogger<AutomationOccurrenceSender> logger)
{
    /// <summary>How long a photo request an automation sends stays open.</summary>
    public const int PhotoRequestDurationDays = 7;

    private const string ScheduledKeyPrefix = "sched:";

    /// <summary>
    /// Sends the occurrence unless the client is unreachable or an option says to hold back.
    /// </summary>
    /// <param name="ruleId">Internal id of the rule.</param>
    /// <param name="clientProfileId">Internal id of the client profile.</param>
    /// <param name="occurrence">Key of the occurrence; with the rule and client it is unique.</param>
    /// <param name="planKeyPrefix">Prefix shared by every occurrence of one plan, for the once-per-plan option; null off plan events.</param>
    /// <param name="nowUtc">The current instant.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<AutomationSendOutcome> SendAsync(
        long ruleId,
        long clientProfileId,
        string occurrence,
        string? planKeyPrefix,
        DateTime nowUtc,
        CancellationToken ct)
    {
        var evaluation = await AutomationEvaluationLoader.LoadAsync(
            db, entitlementService, ruleId, clientProfileId, nowUtc, ct);

        if (evaluation is null || !evaluation.Effective.Enabled)
        {
            return AutomationSendOutcome.NotEligible;
        }

        var alreadyRecorded = await db.AutomationRuns
            .AsNoTracking()
            .AnyAsync(r => r.AutomationRuleId == ruleId
                           && r.ClientProfileId == clientProfileId
                           && r.Occurrence == occurrence, ct);

        if (alreadyRecorded)
        {
            return AutomationSendOutcome.Duplicate;
        }

        var skipReason = await FindSkipReasonAsync(evaluation, planKeyPrefix, nowUtc, ct);

        if (skipReason is not null)
        {
            return await RecordWithoutSendingAsync(
                evaluation, occurrence, AutomationRunStatus.Skipped, skipReason, nowUtc, ct);
        }

        if (!IsActionUsable(evaluation))
        {
            logger.LogWarning(
                "AutomationScheduler: rule {RuleId} cannot send its form to client {ClientProfileId}: the form is missing, inactive, not the coach's, or a check-in form without an answer window.",
                ruleId, clientProfileId);

            return await RecordWithoutSendingAsync(
                evaluation, occurrence, AutomationRunStatus.Failed, null, nowUtc, ct);
        }

        var run = new AutomationRun
        {
            AutomationRuleId = ruleId,
            ClientProfileId = clientProfileId,
            Occurrence = occurrence,
            Status = AutomationRunStatus.Sent,
            SentAt = nowUtc,
        };
        db.AutomationRuns.Add(run);

        if (!await TrySaveAsync(ct))
        {
            return AutomationSendOutcome.Duplicate;
        }

        if (AutomationCheckInGate.IsPaymentAction(evaluation.Rule.ActionType))
        {
            // The run is reserved first; a payment that is no longer due turns it into a Skipped one.
            var delivery = await DeliverPaymentAsync(evaluation, occurrence, nowUtc, ct);

            if (delivery.SkipReason is { } reason)
            {
                run.Status = AutomationRunStatus.Skipped;
                run.SkipReason = reason;
                run.SentAt = null;
                await db.SaveChangesAsync(ct);

                return AutomationSendOutcome.Skipped;
            }

            run.DeliveredEntityId = delivery.DeliveredEntityId;
            await db.SaveChangesAsync(ct);

            return AutomationSendOutcome.Sent;
        }

        run.DeliveredEntityId = await DeliverAsync(evaluation, nowUtc, nowUtc, ct);
        await db.SaveChangesAsync(ct);

        return AutomationSendOutcome.Sent;
    }

    /// <summary>
    /// Records a Failed run for an occurrence whose send threw, unless it already has a run. The run
    /// waits for its first retry. Call it in a fresh scope after the send's own transaction rolled back.
    /// </summary>
    /// <param name="ruleId">Internal id of the rule.</param>
    /// <param name="clientProfileId">Internal id of the client profile.</param>
    /// <param name="occurrence">Key of the occurrence.</param>
    /// <param name="nowUtc">The current instant.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task RecordFailureAsync(
        long ruleId, long clientProfileId, string occurrence, DateTime nowUtc, CancellationToken ct)
    {
        var alreadyRecorded = await db.AutomationRuns
            .AsNoTracking()
            .AnyAsync(r => r.AutomationRuleId == ruleId
                           && r.ClientProfileId == clientProfileId
                           && r.Occurrence == occurrence, ct);

        if (alreadyRecorded)
        {
            return;
        }

        db.AutomationRuns.Add(new AutomationRun
        {
            AutomationRuleId = ruleId,
            ClientProfileId = clientProfileId,
            Occurrence = occurrence,
            Status = AutomationRunStatus.Failed,
            AttemptCount = 1,
            NextRetryAt = AutomationRetryPolicy.NextRetryAt(1, nowUtc),
        });

        await TrySaveAsync(ct);
    }

    /// <summary>
    /// Retries a Failed run in place: it becomes Sent, Skipped or a final Failed and never gets a
    /// second row. The caller claimed and locked the row and owns the transaction.
    /// </summary>
    /// <param name="run">The tracked, claimed Failed run.</param>
    /// <param name="nowUtc">The current instant.</param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<AutomationSendOutcome> RetryAsync(AutomationRun run, DateTime nowUtc, CancellationToken ct)
    {
        var evaluation = await AutomationEvaluationLoader.LoadAsync(
            db, entitlementService, run.AutomationRuleId, run.ClientProfileId, nowUtc, ct);

        // The rule is gone, off or not usable any more: retrying cannot help.
        if (evaluation is null || !evaluation.Effective.Enabled || !IsActionUsable(evaluation))
        {
            run.NextRetryAt = null;
            await db.SaveChangesAsync(ct);

            return AutomationSendOutcome.Failed;
        }

        var skipReason = await FindSkipReasonAsync(evaluation, PlanKeyPrefixOf(evaluation, run.Occurrence), nowUtc, ct);

        if (skipReason is not null)
        {
            run.Status = AutomationRunStatus.Skipped;
            run.SkipReason = skipReason;
            run.NextRetryAt = null;
            await db.SaveChangesAsync(ct);

            return AutomationSendOutcome.Skipped;
        }

        if (AutomationCheckInGate.IsPaymentAction(evaluation.Rule.ActionType))
        {
            var delivery = await DeliverPaymentAsync(evaluation, run.Occurrence, nowUtc, ct);

            if (delivery.SkipReason is { } paymentSkip)
            {
                run.Status = AutomationRunStatus.Skipped;
                run.SkipReason = paymentSkip;
                run.NextRetryAt = null;
                await db.SaveChangesAsync(ct);

                return AutomationSendOutcome.Skipped;
            }

            run.DeliveredEntityId = delivery.DeliveredEntityId;
        }
        else
        {
            run.DeliveredEntityId = await DeliverAsync(evaluation, nowUtc, WeekAnchorOf(run.Occurrence, nowUtc), ct);
        }

        run.Status = AutomationRunStatus.Sent;
        run.SentAt = nowUtc;
        run.NextRetryAt = null;
        await db.SaveChangesAsync(ct);

        return AutomationSendOutcome.Sent;
    }

    /// <summary>
    /// The once-per-plan key prefix of a plan-event occurrence key
    /// (<c>{EventType}:{PlanId:N}:{yyyyMMdd}</c>, up to and including the last colon); null for every
    /// other kind of occurrence.
    /// </summary>
    private static string? PlanKeyPrefixOf(AutomationEvaluation evaluation, string occurrence)
    {
        if (!evaluation.Effective.IsPlanEvent)
        {
            return null;
        }

        var lastColon = occurrence.LastIndexOf(':');

        return lastColon < 0 ? null : occurrence[..(lastColon + 1)];
    }

    /// <summary>
    /// The instant a retried check-in takes its week from: the scheduled instant in a
    /// <c>sched:yyyyMMddTHHmmss</c> key, so a late retry stays in the week it was due for.
    /// </summary>
    private static DateTime WeekAnchorOf(string occurrence, DateTime nowUtc) =>
        occurrence.StartsWith(ScheduledKeyPrefix, StringComparison.Ordinal)
        && DateTime.TryParseExact(
            occurrence[ScheduledKeyPrefix.Length..],
            "yyyyMMdd'T'HHmmss",
            CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
            out var scheduledAt)
            ? DateTime.SpecifyKind(scheduledAt, DateTimeKind.Utc)
            : nowUtc;

    private async Task<AutomationSkipReason?> FindSkipReasonAsync(
        AutomationEvaluation evaluation, string? planKeyPrefix, DateTime nowUtc, CancellationToken ct)
    {
        var effective = evaluation.Effective;
        var ruleId = evaluation.Rule.Id;
        var clientProfileId = evaluation.Client.ClientProfileId;

        if (effective.IsPaused)
        {
            return AutomationSkipReason.Paused;
        }

        if (effective.StopAfterSends is { } limit)
        {
            var sentCount = await db.AutomationRuns
                .AsNoTracking()
                .CountAsync(r => r.AutomationRuleId == ruleId
                                 && r.ClientProfileId == clientProfileId
                                 && r.Status == AutomationRunStatus.Sent, ct);

            if (sentCount >= limit)
            {
                return AutomationSkipReason.StopAfterReached;
            }
        }

        if (effective.OncePerPlan && planKeyPrefix is not null)
        {
            var sentForPlan = await db.AutomationRuns
                .AsNoTracking()
                .AnyAsync(r => r.AutomationRuleId == ruleId
                               && r.ClientProfileId == clientProfileId
                               && r.Status == AutomationRunStatus.Sent
                               && r.Occurrence.StartsWith(planKeyPrefix), ct);

            if (sentForPlan)
            {
                return AutomationSkipReason.AlreadySentForPlan;
            }
        }

        // A check-in rule never skips: each week stands on its own and an unanswered one counts as missed.
        // A payment rule never skips either: a payment is settled on the payment, not answered.
        if (effective.SkipWhilePreviousUnanswered
            && !IsCheckInRule(evaluation)
            && !AutomationCheckInGate.IsPaymentAction(evaluation.Rule.ActionType)
            && await IsPreviousUnansweredAsync(evaluation, nowUtc, ct))
        {
            return AutomationSkipReason.PreviousUnanswered;
        }

        if (evaluation.Rule.ActionType == AutomationActionType.RequestProgressPhotos
            && await HasOpenPhotoRequestAsync(evaluation, nowUtc, ct))
        {
            return AutomationSkipReason.PreviousUnanswered;
        }

        return null;
    }

    private async Task<bool> IsPreviousUnansweredAsync(AutomationEvaluation evaluation, DateTime nowUtc, CancellationToken ct)
    {
        var ruleId = evaluation.Rule.Id;
        var clientProfileId = evaluation.Client.ClientProfileId;

        var previous = await db.AutomationRuns
            .AsNoTracking()
            .Where(r => r.AutomationRuleId == ruleId
                        && r.ClientProfileId == clientProfileId
                        && r.Status == AutomationRunStatus.Sent
                        && r.AnsweredAt == null)
            .OrderByDescending(r => r.SentAt)
            .Select(r => new { r.DeliveredEntityId, r.SentAt })
            .FirstOrDefaultAsync(ct);

        return previous is not null && await AutomationDeliveryTracker.IsOpenAsync(
            db, evaluation.Rule.ActionType, previous.DeliveredEntityId, previous.SentAt, clientProfileId, nowUtc, ct);
    }

    private async Task<bool> HasOpenPhotoRequestAsync(AutomationEvaluation evaluation, DateTime nowUtc, CancellationToken ct)
    {
        var coachUserId = evaluation.Coach.UserId;
        var linkId = evaluation.Client.PrimaryLinkId;

        // Same lock as CreateRequestEndpoint, so a manual and an automated request cannot both
        // pass the open-request check.
        await db.LockProfessionalProfileAsync(evaluation.Rule.OwnerProfessionalProfileId, ct);

        var candidates = await db.PhotoDiaryRequests
            .AsNoTracking()
            .Where(r => r.ProfessionalId == coachUserId
                        && r.LinkId == linkId
                        && (r.Status == PhotoDiaryStatus.Pending
                            || r.Status == PhotoDiaryStatus.Accepted
                            || r.Status == PhotoDiaryStatus.InProgress))
            .ToListAsync(ct);

        var now = new DateTimeOffset(DateTime.SpecifyKind(nowUtc, DateTimeKind.Utc));

        return candidates.Any(r => r.IsOpenAt(now));
    }

    private static bool IsCheckInRule(AutomationEvaluation evaluation) =>
        evaluation.Rule.ActionType == AutomationActionType.SendForm
        && evaluation.EffectiveQuestionnaire is { } questionnaire
        && AutomationQuestionnaireUsability.IsCheckInForm(questionnaire.Type);

    private static bool IsActionUsable(AutomationEvaluation evaluation)
    {
        if (evaluation.Rule.ActionType != AutomationActionType.SendForm)
        {
            return true;
        }

        var questionnaire = evaluation.EffectiveQuestionnaire;

        if (questionnaire is null
            || !AutomationQuestionnaireUsability.IsUsable(questionnaire.IsActive)
            || questionnaire.ProfessionalId != evaluation.Coach.UserId)
        {
            return false;
        }

        // A check-in form needs the answer window, or its week could never be judged missed.
        return !IsCheckInRule(evaluation) || evaluation.Effective.AnswerWindowHours is not null;
    }

    private async Task<AutomationSendOutcome> RecordWithoutSendingAsync(
        AutomationEvaluation evaluation,
        string occurrence,
        AutomationRunStatus status,
        AutomationSkipReason? skipReason,
        DateTime nowUtc,
        CancellationToken ct)
    {
        db.AutomationRuns.Add(new AutomationRun
        {
            AutomationRuleId = evaluation.Rule.Id,
            ClientProfileId = evaluation.Client.ClientProfileId,
            Occurrence = occurrence,
            Status = status,
            SkipReason = skipReason,
        });

        if (!await TrySaveAsync(ct))
        {
            return AutomationSendOutcome.Duplicate;
        }

        logger.LogDebug(
            "AutomationScheduler: rule {RuleId} client {ClientProfileId} occurrence {Occurrence} recorded as {Status} ({SkipReason}) at {Now:u}.",
            evaluation.Rule.Id, evaluation.Client.ClientProfileId, occurrence, status, skipReason, nowUtc);

        return status == AutomationRunStatus.Skipped ? AutomationSendOutcome.Skipped : AutomationSendOutcome.Failed;
    }

    private async Task<bool> TrySaveAsync(CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateException ex) when (AutomationDbErrors.IsUniqueViolation(ex))
        {
            logger.LogWarning("AutomationScheduler: another worker already recorded this occurrence; nothing sent.");
            return false;
        }
    }

    private async Task<Guid> DeliverAsync(
        AutomationEvaluation evaluation, DateTime nowUtc, DateTime weekAnchorUtc, CancellationToken ct)
    {
        return evaluation.Rule.ActionType switch
        {
            AutomationActionType.SendForm => await DeliverFormAsync(evaluation, nowUtc, weekAnchorUtc, ct),
            AutomationActionType.RequestMeasurements => await DeliverMeasurementRequestAsync(evaluation, ct),
            AutomationActionType.RequestProgressPhotos => await DeliverPhotoRequestAsync(evaluation, nowUtc, ct),
            _ => throw new InvalidOperationException($"Unsupported automation action {evaluation.Rule.ActionType}."),
        };
    }

    private async Task<Guid> DeliverFormAsync(
        AutomationEvaluation evaluation, DateTime nowUtc, DateTime weekAnchorUtc, CancellationToken ct)
    {
        var questionnaire = evaluation.EffectiveQuestionnaire!;
        var clientUserId = evaluation.Client.ClientUserId;
        var isCheckIn = IsCheckInRule(evaluation);

        // The pending response is the whole delivery: the link's own questionnaire stays as it is.
        var response = new QuestionnaireResponse
        {
            QuestionnaireId = questionnaire.Id,
            ClientId = clientUserId,
            ProfessionalId = evaluation.Coach.UserId,
            LinkId = evaluation.Client.PrimaryLinkId,
            Status = QuestionnaireResponseStatus.Pending,
            Kind = isCheckIn ? QuestionnaireResponseKind.CheckIn : QuestionnaireResponseKind.Questionnaire,
        };

        if (isCheckIn)
        {
            var localSendDate = ClientLocalDateResolver.ResolveLocalDate(weekAnchorUtc, evaluation.Zone);
            response.CheckInWeekStart = AutomationScheduleCalculator.MondayOf(localSendDate);
            response.CheckInDueAtUtc = nowUtc.AddHours(evaluation.Effective.AnswerWindowHours!.Value);
        }

        db.QuestionnaireResponses.Add(response);
        await db.SaveChangesAsync(ct);

        var parameters = new Dictionary<string, string> { ["questionnaireTitle"] = questionnaire.Title };

        await notifications.CreateWithoutPushAsync(clientUserId, NotificationType.QuestionnaireAssigned, parameters, ct: ct);

        afterCommit.EnqueuePush(clientUserId, NotificationType.QuestionnaireAssigned, parameters, null);
        afterCommit.EnqueueBroadcast(
            clientUserId,
            "questionnaireassigned",
            new { QuestionnairePublicId = questionnaire.PublicId, questionnaire.Title });

        return response.PublicId;
    }

    private async Task<Guid> DeliverMeasurementRequestAsync(AutomationEvaluation evaluation, CancellationToken ct)
    {
        var clientUserId = evaluation.Client.ClientUserId;
        var message = evaluation.Effective.Message;
        var parameters = new Dictionary<string, string> { ["professionalName"] = evaluation.CoachName };

        if (!string.IsNullOrWhiteSpace(message))
        {
            parameters["message"] = message;
        }

        var variant = parameters.ContainsKey("message") ? NotificationTemplates.MeasurementRequestedWithMessage : null;

        var notification = await notifications.CreateWithoutPushAsync(
            clientUserId, NotificationType.MeasurementRequested, parameters, variant, ct);

        afterCommit.EnqueuePush(clientUserId, NotificationType.MeasurementRequested, parameters, variant);
        afterCommit.EnqueueBroadcast(
            clientUserId,
            "newnotification",
            new
            {
                id = notification.Id,
                type = NotificationType.MeasurementRequested.ToString(),
                data = notification.Data,
            });

        return notification.PublicId;
    }

    private async Task<Guid> DeliverPhotoRequestAsync(AutomationEvaluation evaluation, DateTime nowUtc, CancellationToken ct)
    {
        var now = new DateTimeOffset(DateTime.SpecifyKind(nowUtc, DateTimeKind.Utc));
        var message = string.IsNullOrWhiteSpace(evaluation.Effective.Message) ? null : evaluation.Effective.Message;

        var request = new PhotoDiaryRequest
        {
            Id = Guid.NewGuid(),
            ProfessionalId = evaluation.Coach.UserId,
            LinkId = evaluation.Client.PrimaryLinkId,
            Mode = PhotoDiaryMode.Bulk,
            DurationDays = PhotoRequestDurationDays,
            Message = message,
            Status = PhotoDiaryStatus.Pending,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.PhotoDiaryRequests.Add(request);
        await db.SaveChangesAsync(ct);

        afterCommit.EnqueueBroadcast(
            evaluation.Client.ClientUserId,
            "photodiaryrequested",
            new PhotoDiaryRequestedEvent
            {
                RequestId = request.Id,
                ProfessionalName = evaluation.CoachName,
                ProfessionalRole = evaluation.Client.PrimaryLinkRole.ToString(),
                DurationDays = request.DurationDays,
                Mode = request.Mode?.ToString(),
                Message = request.Message,
                PlanId = request.PlanId,
                CreatedAt = request.CreatedAt,
            });

        return request.Id;
    }

    private sealed record PaymentDelivery(AutomationSkipReason? SkipReason, Guid? DeliveredEntityId = null);

    private sealed record PaymentPerson(Guid PublicId, string FirstName, string LastName, string? Email, string? Language)
    {
        public string Name => $"{FirstName} {LastName}".Trim();
    }

    private static PaymentDelivery Skip(AutomationSkipReason reason) => new(reason);

    /// <summary>
    /// Delivers a payment occurrence under the client lock the caller holds: re-checks the collaboration and
    /// the payment, then requests it, reminds about it, or tells the coach. Takes the coach lock itself (after
    /// the client lock, the order everything uses) and opens no transaction.
    /// </summary>
    private async Task<PaymentDelivery> DeliverPaymentAsync(
        AutomationEvaluation evaluation, string occurrence, DateTime nowUtc, CancellationToken ct)
    {
        var coachProfileId = evaluation.Rule.OwnerProfessionalProfileId;
        var clientProfileId = evaluation.Client.ClientProfileId;

        // Same lock as RequestClientPaymentEndpoint, so a manual and an automated request cannot both go out.
        await db.LockProfessionalProfileAsync(coachProfileId, ct);

        var client = await db.ClientProfiles
            .AsNoTracking()
            .Where(c => c.Id == clientProfileId)
            .Select(c => new PaymentPerson(c.PublicId, c.User.FirstName, c.User.LastName, c.User.Email, c.User.Language))
            .FirstAsync(ct);
        var settings = await db.CoachPaymentSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.ProfessionalProfileId == coachProfileId, ct);

        var parts = occurrence.Split(':');

        if (parts is ["overdue", var paymentKey] && Guid.TryParseExact(paymentKey, "N", out var paymentPublicId))
        {
            return await DeliverOverduePaymentAsync(evaluation, client, settings, paymentPublicId, nowUtc, ct);
        }

        if (parts is ["paydue", var assignmentKey, var startKey]
            && Guid.TryParseExact(assignmentKey, "N", out var assignmentPublicId)
            && DateOnly.TryParseExact(startKey, "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var periodStart))
        {
            return await DeliverDuePaymentAsync(evaluation, client, settings, assignmentPublicId, periodStart, nowUtc, ct);
        }

        throw new InvalidOperationException($"Unsupported payment occurrence key {occurrence}.");
    }

    private async Task<PaymentDelivery> DeliverOverduePaymentAsync(
        AutomationEvaluation evaluation,
        PaymentPerson client,
        CoachPaymentSettings? settings,
        Guid paymentPublicId,
        DateTime nowUtc,
        CancellationToken ct)
    {
        var coachProfileId = evaluation.Rule.OwnerProfessionalProfileId;

        var payment = await db.ClientPayments
            .Include(p => p.ClientPaymentAssignment)
            .FirstOrDefaultAsync(
                p => p.PublicId == paymentPublicId
                     && p.ProfessionalProfileId == coachProfileId
                     && p.ClientPaymentAssignment.ClientProfileId == evaluation.Client.ClientProfileId,
                ct);

        // Only a payment still waiting for the money is overdue: paid, waived or never requested is not.
        if (payment is null || payment.Status != ClientPaymentStatus.Requested)
        {
            return Skip(AutomationSkipReason.PaymentNotDue);
        }

        var terms = await ClientPaymentSchedule.LoadTermsAsync(db, payment.ClientPaymentAssignmentId, ct);

        if (!ClientPaymentQueries.HasCurrentCollaboration(terms) || ClientPaymentQueries.IsEarlierCollaboration(payment, terms))
        {
            return Skip(AutomationSkipReason.PaymentNotDue);
        }

        if (evaluation.Rule.ActionType == AutomationActionType.NotifyCoachPayment)
        {
            await NotifyCoachAsync(
                evaluation, client, NotificationTemplates.CoachPaymentDueOverdue, payment.PublicId, payment.Amount, payment.Currency, payment.DueDate, ct);

            return new PaymentDelivery(null, payment.PublicId);
        }

        return await RequestPaymentAsync(evaluation, client, settings, payment, dueDate: null, overdue: true, nowUtc, ct);
    }

    private async Task<PaymentDelivery> DeliverDuePaymentAsync(
        AutomationEvaluation evaluation,
        PaymentPerson client,
        CoachPaymentSettings? settings,
        Guid assignmentPublicId,
        DateOnly periodStart,
        DateTime nowUtc,
        CancellationToken ct)
    {
        var coachProfileId = evaluation.Rule.OwnerProfessionalProfileId;

        var assignment = await db.ClientPaymentAssignments
            .FirstOrDefaultAsync(
                a => a.PublicId == assignmentPublicId
                     && a.ProfessionalProfileId == coachProfileId
                     && a.ClientProfileId == evaluation.Client.ClientProfileId,
                ct);

        if (assignment is null)
        {
            return Skip(AutomationSkipReason.PaymentNotDue);
        }

        var terms = await ClientPaymentSchedule.LoadTermsAsync(db, assignment.Id, ct);

        if (!ClientPaymentQueries.HasCurrentCollaboration(terms))
        {
            return Skip(AutomationSkipReason.PaymentNotDue);
        }

        var existing = await db.ClientPayments
            .Include(p => p.ClientPaymentAssignment)
            .FirstOrDefaultAsync(p => p.ClientPaymentAssignmentId == assignment.Id && p.PeriodStart == periodStart, ct);

        // Requested, paid, waived or from an earlier collaboration: nothing is due for this period any more.
        if (existing is not null
            && (existing.Status != ClientPaymentStatus.Upcoming || ClientPaymentQueries.IsEarlierCollaboration(existing, terms)))
        {
            return Skip(AutomationSkipReason.PaymentNotDue);
        }

        var today = ClientPaymentSchedule.Today(nowUtc);
        var planned = new List<(DateOnly Start, DateOnly End)>();

        if (existing is null)
        {
            planned = await ClientPaymentSchedule.PlanAsync(db, assignment.Id, terms, today, ct);

            if (!planned.Any(period => period.Start == periodStart))
            {
                return Skip(AutomationSkipReason.PaymentNotDue);
            }
        }

        if (evaluation.Rule.ActionType == AutomationActionType.NotifyCoachPayment)
        {
            return await NotifyCoachPeriodDueAsync(evaluation, client, assignment, terms, existing, periodStart, ct);
        }

        if (!ClientPaymentRequester.HasBankAccount(settings))
        {
            return await SkipForMissingBankAccountAsync(evaluation, client, ct);
        }

        if (existing is null)
        {
            await ClientPaymentSchedule.InsertPeriodsAsync(db, assignment, settings!.VariableSymbolFormat, terms, planned, ct);
            existing = await db.ClientPayments
                .Include(p => p.ClientPaymentAssignment)
                .FirstAsync(p => p.ClientPaymentAssignmentId == assignment.Id && p.PeriodStart == periodStart, ct);
        }

        return await RequestPaymentAsync(evaluation, client, settings, existing, periodStart, overdue: false, nowUtc, ct);
    }

    private async Task<PaymentDelivery> NotifyCoachPeriodDueAsync(
        AutomationEvaluation evaluation,
        PaymentPerson client,
        ClientPaymentAssignment assignment,
        IReadOnlyCollection<ClientPaymentTerms> terms,
        ClientPayment? existing,
        DateOnly periodStart,
        CancellationToken ct)
    {
        // An upcoming period shows the figures its terms give right now; a period without a row yet is priced the same way.
        var priced = existing ?? new ClientPayment
        {
            ClientPaymentAssignmentId = assignment.Id,
            ProfessionalProfileId = assignment.ProfessionalProfileId,
            Kind = ClientPaymentKind.Recurring,
            Status = ClientPaymentStatus.Upcoming,
            PeriodStart = periodStart,
            DueDate = periodStart,
            Currency = ClientPaymentSchedule.TermsForPeriod(terms, periodStart)?.CoachPackage.Currency ?? PaymentCurrency.CZK,
        };
        var recurringStarts = await ClientPaymentSchedule.LoadRecurringStartsAsync(db, assignment.Id, ct);

        if (!recurringStarts.Contains(periodStart))
        {
            recurringStarts.Add(periodStart);
        }

        var amount = ClientPaymentSchedule.FiguresOf(priced, terms, recurringStarts).Amount;

        if (amount is not > 0m)
        {
            return Skip(AutomationSkipReason.PaymentNotDue);
        }

        var noticeId = await NotifyCoachAsync(
            evaluation, client, NotificationTemplates.CoachPaymentDueDue, existing?.PublicId, amount, priced.Currency, periodStart, ct);

        return new PaymentDelivery(null, existing?.PublicId ?? noticeId);
    }

    private async Task<PaymentDelivery> RequestPaymentAsync(
        AutomationEvaluation evaluation,
        PaymentPerson client,
        CoachPaymentSettings? settings,
        ClientPayment payment,
        DateOnly? dueDate,
        bool overdue,
        DateTime nowUtc,
        CancellationToken ct)
    {
        var sendEmail = evaluation.Rule.SendPaymentEmail;
        var sendNotification = evaluation.Rule.SendPaymentAppNotification;
        var channels = string.Join(',', new[] { sendEmail ? "email" : null, sendNotification ? "notification" : null }.OfType<string>());

        var result = await paymentRequester.RequestAsync(
            payment,
            settings,
            evaluation.Coach.UserId,
            client.FirstName,
            client.LastName,
            remoteIp: null,
            channels,
            amountOverride: null,
            dueDate,
            nowUtc,
            ct);

        switch (result)
        {
            case ClientPaymentRequestResult.Requested:
                await NotifyClientAsync(evaluation, client, payment, overdue, sendEmail, sendNotification, ct);

                return new PaymentDelivery(null, payment.PublicId);
            case ClientPaymentRequestResult.BankAccountNotSet:
                return await SkipForMissingBankAccountAsync(evaluation, client, ct);
            case ClientPaymentRequestResult.VariableSymbolExhausted:
                // A normal failure: the run is retried, and the coach can free a symbol meanwhile.
                throw new InvalidOperationException("Every variable symbol of the month is taken.");
            default:
                return Skip(AutomationSkipReason.PaymentNotDue);
        }
    }

    private async Task<PaymentDelivery> SkipForMissingBankAccountAsync(
        AutomationEvaluation evaluation, PaymentPerson client, CancellationToken ct)
    {
        await NotifyCoachAsync(
            evaluation, client, NotificationTemplates.CoachPaymentDueBankAccountMissing, null, null, PaymentCurrency.CZK, null, ct);

        return Skip(AutomationSkipReason.BankAccountNotSet);
    }

    /// <summary>
    /// Tells the client about the request: the notification row now, the push, the realtime event and the email
    /// after the caller commits.
    /// </summary>
    private async Task NotifyClientAsync(
        AutomationEvaluation evaluation, PaymentPerson client, ClientPayment payment, bool overdue, bool sendEmail, bool sendNotification, CancellationToken ct)
    {
        var clientUserId = evaluation.Client.ClientUserId;
        var parameters = ClientPaymentRequester.NotificationParameters(payment, client.Language, evaluation.CoachName);
        var variant = overdue ? NotificationTemplates.PaymentRequestedOverdue : null;

        if (sendNotification)
        {
            var notification = await notifications.CreateWithoutPushAsync(
                clientUserId, NotificationType.PaymentRequested, parameters, variant, ct);

            afterCommit.EnqueuePush(clientUserId, NotificationType.PaymentRequested, parameters, variant);
            afterCommit.EnqueueBroadcast(
                clientUserId,
                "newnotification",
                new
                {
                    id = notification.Id,
                    type = NotificationType.PaymentRequested.ToString(),
                    data = notification.Data,
                });
        }

        if (sendEmail)
        {
            afterCommit.Enqueue(token => paymentRequester.TrySendEmailAsync(
                payment, client.Email, client.Language, evaluation.CoachName, token));
        }
    }

    /// <summary>
    /// Writes the coach's notification (the push and the realtime event follow the commit) and returns its public id.
    /// </summary>
    private async Task<Guid> NotifyCoachAsync(
        AutomationEvaluation evaluation,
        PaymentPerson client,
        string variant,
        Guid? paymentPublicId,
        decimal? amount,
        PaymentCurrency currency,
        DateOnly? dueDate,
        CancellationToken ct)
    {
        var coachUserId = evaluation.Coach.UserId;
        var language = evaluation.Coach.User.Language ?? "en";
        var parameters = new Dictionary<string, string>
        {
            ["clientName"] = client.Name,
            ["clientId"] = client.PublicId.ToString(),
        };

        if (amount is { } value)
        {
            parameters["amount"] = PaymentMessageComposer.FormatAmount(value, language, currency);
        }

        if (dueDate is { } due)
        {
            parameters["dueDate"] = PaymentMessageComposer.FormatDate(due, language);
        }

        if (paymentPublicId is { } paymentId)
        {
            parameters["paymentId"] = paymentId.ToString();
        }

        var notification = await notifications.CreateWithoutPushAsync(
            coachUserId, NotificationType.CoachPaymentDue, parameters, variant, ct);

        afterCommit.EnqueuePush(coachUserId, NotificationType.CoachPaymentDue, parameters, variant);
        afterCommit.EnqueueBroadcast(
            coachUserId,
            "newnotification",
            new
            {
                id = notification.Id,
                type = NotificationType.CoachPaymentDue.ToString(),
                data = notification.Data,
            });

        return notification.PublicId;
    }
}
