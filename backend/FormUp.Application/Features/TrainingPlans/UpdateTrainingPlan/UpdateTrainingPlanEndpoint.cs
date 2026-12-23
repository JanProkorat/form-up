using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.TrainingPlans.GetTrainingPlan;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Application.Middleware;
using MongoDB.Driver;

namespace FormUp.Application.Features.TrainingPlans.UpdateTrainingPlan;

/// <summary>
/// Full-state update of a training plan: replaces name, settings and all weeks/sessions/exercises/sets.
/// Preserves per-week Status and DatePublished. Published weeks are edited directly; sessions the client
/// started or finished and days before the client's today are locked. Uses optimistic concurrency.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="lockService">Session lock service — reports the sessions the client is training right now.</param>
/// <param name="guard">Shared version-gated fetch-check-replace-409 skeleton.</param>
/// <param name="db">PostgreSQL context — client time zone and PublicId.</param>
/// <param name="linkAuthorizationService">Resolves link capabilities — authorship identifies the
/// plan, the caller's live link to its client decides access.</param>
/// <param name="timeProvider">Clock used to find the client's local today.</param>
/// <param name="notifier">Tells the client's app that a published plan changed.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.WhilePlanInProgress)]
public class UpdateTrainingPlanEndpoint(
    IMongoContext mongo,
    ISessionLockService lockService,
    PlanConcurrencyGuard guard,
    IApplicationDbContext db,
    IClientLinkAuthorizationService linkAuthorizationService,
    TimeProvider timeProvider,
    IRealtimeNotifier notifier)
    : Endpoint<UpdateTrainingPlanRequest, GetTrainingPlanResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/training/plans/{PlanId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Full-state update of a training plan";
            s.Description = "Replaces the plan's name, description, and all weeks/sessions/exercises/sets. " +
                            "Per-week publish status is preserved. Uses optimistic concurrency via version field. " +
                            "Published weeks are edited directly. Sessions the client started or finished, and days " +
                            "before the client's local today, cannot be changed, moved or removed.";
            s.Response<GetTrainingPlanResponse>(StatusCodes.Status200OK, "Updated plan");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request, or the plan is completed or archived (PLAN_NOT_ACTIVE), or a published week was removed, " +
                "or the start date is invalid (START_DATE_NOT_MONDAY, START_DATE_IN_PAST) or fixed because the plan has " +
                "started (START_DATE_LOCKED)");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden,
                "The subscription does not include plans (SUBSCRIPTION_REQUIRED), a removed coach role, or the client is over the " +
                "Free plan's client limit and the plan's last published week has ended or the start date changed (CLIENT_OVER_PLAN_LIMIT)");
            s.Response(StatusCodes.Status404NotFound, "Plan not found, or not editable by the caller");
            s.Response(StatusCodes.Status409Conflict,
                "PLAN_VERSION_CONFLICT, PLAN_OVERLAP (the new start date, or the added weeks, overlap another plan of the client) or " +
                "TRAINING_SESSIONS_LOCKED, which lists every offending entry as top-level sessions: sessionId (null for a " +
                "new session or a day note), name, weekNumber, dayOfWeek and reason (Finished, Started or DayPassed)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UpdateTrainingPlanRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var lookupFilter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, req.PlanId)
                     & Builders<TrainingPlan>.Filter.Eq(p => p.TrainerId, trainerId);
        var replaceFilter = Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, req.PlanId)
                            & Builders<TrainingPlan>.Filter.Eq(p => p.Version, req.Version);

        var guardResult = await guard.ReplaceWithVersionGuardAsync(
            mongo.TrainingPlans,
            lookupFilter,
            replaceFilter,
            req.Version,
            p => p.Version,
            (plan, authorizeCt) => AuthorizeAsync(plan, trainerId, authorizeCt),
            async (plan, mutateCt) =>
            {
                // A closed plan is read-only; the status derived below would otherwise reopen it.
                if (plan.Status is TrainingPlanStatus.Completed or TrainingPlanStatus.Archived)
                {
                    this.ThrowErrorWithCode(ErrorCodes.PlanNotActive, "A completed or archived plan cannot be changed.");
                    return false;
                }

                // A client over the Free plan's cap keeps the published weeks they have: the plan stays editable
                // until the last of them ends, but not in a way that pushes that end out.
                var overCapAccess = await this.RespondIfClientOverPlanLimitAfterRunsUntilAsync(
                    db,
                    trainerId,
                    plan.ClientId,
                    PlanRunsUntilResolver.Resolve(
                        plan.StartDate, plan.Weeks.Where(w => w.Status == WeekStatus.Published).Select(w => w.WeekNumber)),
                    mutateCt);

                if (overCapAccess == OverCapEditAccess.Refused)
                {
                    return false;
                }

                if (overCapAccess == OverCapEditAccess.WindowOpen && req.StartDate?.Date != plan.StartDate?.Date)
                {
                    await this.SendProblemAsync(
                        StatusCodes.Status403Forbidden,
                        ErrorCodes.ClientOverPlanLimit,
                        "The start date of a plan cannot change while its client is over the Free plan's client limit.",
                        mutateCt);
                    return false;
                }

                // A removed role may finish its in-progress plans but not push their end date out.
                if (HttpContext.Items.ContainsKey(RemovedCoachRoleMiddleware.RoleRemovedItemKey)
                    && plan.StartDate.HasValue
                    && PlanWindowResolver.EndsLater(plan.StartDate.Value, plan.Weeks.Count, req.StartDate, req.Weeks.Count))
                {
                    await this.SendErrorWithCodeAsync(
                        ErrorCodes.CoachRoleRemoved,
                        "This coach role was removed; an in-progress plan cannot be extended.",
                        StatusCodes.Status403Forbidden,
                        mutateCt);
                    return false;
                }

                // Lock rule: judged on the stored plan, before any other refusal, so a locked session is always named.
                var clientToday = await ResolveClientTodayAsync(plan, mutateCt);
                var locks = await TrainingSessionLockLoader.LoadAsync(mongo, lockService, plan, clientToday, mutateCt);
                var violations = FindLockViolations(plan, req, locks, clientToday);

                if (violations.Count > 0)
                {
                    await this.SendProblemAsync(
                        StatusCodes.Status409Conflict,
                        ErrorCodes.TrainingSessionsLocked,
                        "Sessions the client started or finished, and days that have passed, cannot be changed.",
                        mutateCt,
                        new Dictionary<string, object?> { ["sessions"] = violations });
                    return false;
                }

                // Build lookup of existing week statuses
                var existingWeeks = plan.Weeks.ToDictionary(w => w.WeekNumber);

                // Check that no published weeks are being removed
                var incomingWeekNumbers = req.Weeks.Select(w => w.WeekNumber).ToHashSet();
                var removedPublished = plan.Weeks
                    .Where(w => w.Status == WeekStatus.Published && !incomingWeekNumbers.Contains(w.WeekNumber))
                    .ToList();

                if (removedPublished.Count > 0)
                {
                    ThrowError($"Cannot remove published weeks: {string.Join(", ", removedPublished.Select(w => w.WeekNumber))}");
                    return false;
                }

                // Start date validation
                var isStartDateChanged = req.StartDate?.Date != plan.StartDate?.Date;

                if (plan.StartDate.HasValue && isStartDateChanged)
                {
                    var storedStart = DateOnly.FromDateTime(plan.StartDate.Value);
                    var hasPublishedWeek = plan.Weeks.Any(w => w.Status == WeekStatus.Published);

                    if (storedStart < clientToday
                        || (storedStart <= clientToday && hasPublishedWeek)
                        || locks.Any(sessionLock => sessionLock.HasClientActivity))
                    {
                        ThrowError(ErrorCodes.StartDateLocked, "Start date cannot be changed once the plan has started.");
                        return false;
                    }

                    // Clearing: only allowed if no weeks are published
                    if (!req.StartDate.HasValue && hasPublishedWeek)
                    {
                        ThrowError(ErrorCodes.StartDateLocked, "Start date cannot be cleared when weeks are published.");
                        return false;
                    }
                }

                if (req.StartDate.HasValue)
                {
                    if (req.StartDate.Value.DayOfWeek != System.DayOfWeek.Monday)
                    {
                        ThrowError(ErrorCodes.StartDateNotMonday, "Start date must be a Monday.");
                        return false;
                    }

                    // Only enforced when the start date is being set or changed: a plan that has already
                    // started keeps its past start date on every later save.
                    if (isStartDateChanged && DateOnly.FromDateTime(req.StartDate.Value) < clientToday)
                    {
                        ThrowError(ErrorCodes.StartDateInPast, "Start date cannot be in the past.");
                        return false;
                    }

                    // A new start date moves the whole window. With the same start only the added weeks
                    // are new, so a plan that already overlaps another one can still be saved.
                    var keptWeekCount = isStartDateChanged ? 0 : plan.Weeks.Count;

                    if (req.Weeks.Count > keptWeekCount && await OverlapsAnotherPlanAsync(
                            plan,
                            req.StartDate.Value.AddDays(keptWeekCount * 7),
                            req.Weeks.Count - keptWeekCount,
                            mutateCt))
                    {
                        await this.SendProblemAsync(StatusCodes.Status409Conflict, ErrorCodes.PlanOverlap,
                            "The selected date range overlaps an existing plan for this client.", mutateCt);
                        return false;
                    }
                }

                var lockedSessions = locks
                    .Where(sessionLock => sessionLock.IsLocked)
                    .ToDictionary(sessionLock => sessionLock.Session.SessionId);
                var storedStartDate = plan.StartDate;
                var storedDayNotes = plan.Weeks
                    .SelectMany(w => w.Days.Select(d => (Slot: (w.WeekNumber, d.DayOfWeek), d.Note)))
                    .ToDictionary(x => x.Slot, x => x.Note);

                // Map request to domain
                plan.Name = req.Name;
                plan.StartDate = req.StartDate.HasValue ? DateTime.SpecifyKind(req.StartDate.Value.Date, DateTimeKind.Utc) : null;
                plan.Description = req.Description?.Trim();
                plan.Goal = req.Goal;
                plan.TargetWeightKg = req.TargetWeightKg;
                plan.Difficulty = req.Difficulty;
                plan.TrainingDays = req.TrainingDays?.Order().ToList() ?? [];
                plan.Weeks = req.Weeks.Select(rw =>
                {
                    var existing = existingWeeks.GetValueOrDefault(rw.WeekNumber);

                    // Request wire shape stays flat (each session carries its own DayOfWeek,
                    // plus a separate DayNotes map) — regroup into 7 materialised TrainingDay
                    // entries at write time, mirroring TrainingDay's read shape (#857 phase 2).
                    var sessionsByDay = rw.Sessions.GroupBy(rs => rs.DayOfWeek)
                        .ToDictionary(g => g.Key, g => g.ToList());

                    var notesByDay = rw.DayNotes?
                        .Where(kv => !string.IsNullOrWhiteSpace(kv.Value))
                        .ToDictionary(kv => kv.Key, kv => kv.Value.Trim())
                        ?? [];

                    return new TrainingWeek
                    {
                        WeekNumber = rw.WeekNumber,
                        Status = existing?.Status ?? WeekStatus.Draft,
                        DatePublished = existing?.DatePublished,
                        Note = NormalizeText(rw.Note),
                        Days = Enumerable.Range(1, 7).Select(dayOfWeek => new TrainingDay
                        {
                            DayOfWeek = dayOfWeek,
                            Note = notesByDay.GetValueOrDefault(dayOfWeek),
                            Sessions = sessionsByDay.GetValueOrDefault(dayOfWeek, []).Select(rs => new TrainingSession
                            {
                                SessionId = ResolveOrMintId(rs.SessionId),
                                Name = rs.Name,
                                Order = rs.Order,
                                Notes = rs.Notes?.Trim(),
                                Format = rs.Format,
                                FormatConfig = rs.FormatConfig,
                                SourceSessionTemplateId = rs.SourceSessionTemplateId,
                                Workouts = rs.Workouts.Select(rWorkout => new TrainingWorkout
                                {
                                    WorkoutId = ResolveOrMintId(rWorkout.WorkoutId),
                                    Order = rWorkout.Order,
                                    Name = rWorkout.Name,
                                    Format = rWorkout.Format,
                                    FormatConfig = rWorkout.FormatConfig,
                                    Notes = rWorkout.Notes?.Trim(),
                                    Exercises = rWorkout.Exercises.Select(ToSessionExercise).ToList()
                                }).ToList(),
                                // #857 phase 3a: standalone exercises directly on the session,
                                // sharing the same mapping as a workout's nested exercises.
                                StandaloneExercises = rs.StandaloneExercises.Select(ToSessionExercise).ToList()
                            }).ToList()
                        }).ToList()
                    };
                }).ToList();

                KeepLockedContent(plan, lockedSessions, storedDayNotes, storedStartDate, clientToday);

                // Derive plan-level status from week statuses
                plan.Status = plan.Weeks.Any(w => w.Status == WeekStatus.Published)
                    ? TrainingPlanStatus.Active
                    : TrainingPlanStatus.Draft;

                plan.DateUpdated = timeProvider.GetUtcNow().UtcDateTime;
                plan.Version += 1;

                return true;
            },
            ct);

        switch (guardResult.Outcome)
        {
            case PlanConcurrencyOutcome.NotFound:
                await Send.NotFoundAsync(ct);
                return;
            case PlanConcurrencyOutcome.VersionConflict:
                await this.SendProblemAsync(409, ErrorCodes.PlanVersionConflict,
                    "Version conflict. The plan was modified by another request.", ct);
                return;
            case PlanConcurrencyOutcome.ReplaceConflict:
                await this.SendProblemAsync(409, ErrorCodes.PlanVersionConflict,
                    "Version conflict. The plan was modified by another request.", ct);
                return;
            case PlanConcurrencyOutcome.HandledByMutator:
                // The authorize or mutate delegate already wrote its refusal.
                return;
        }

        var plan = guardResult.Document!;

        if (plan.Weeks.Any(w => w.Status == WeekStatus.Published))
        {
            await notifier.NotifyAsync(plan.ClientId, "trainingplanupdated", new { PlanId = plan.ExternalId }, ct);
        }

        // Response ClientId must stay the client-facing ClientProfile.PublicId (pre-#840
        // contract) — plan.ClientId is the internal ApplicationUser.Id storage key.
        var clientPublicId = await db.ResolveClientPublicIdAsync(plan.ClientId, ct);
        var bodyParts = await ExerciseBodyPartsLoader.LoadAsync(mongo, plan.Weeks.SelectMany(w => w.Days), ct);
        await Send.OkAsync(GetTrainingPlanResponse.FromDocument(plan, clientPublicId, bodyParts), ct);
    }

    /// <summary>
    /// The lookup filter proved authorship, which is permanent. Access is not — require the
    /// caller's link to the plan's client to still grant training access. Runs before the
    /// guard's version comparison so a denial is indistinguishable from a missing plan.
    /// </summary>
    private async Task<bool> AuthorizeAsync(TrainingPlan plan, Guid trainerId, CancellationToken ct)
    {
        // plan.ClientId is ApplicationUser.Id (#840) — the UserId-addressed overload.
        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientUserIdAsync(
            trainerId, plan.ClientId, ct);

        if (capabilities is not { CanViewTrainingPlans: true })
        {
            await Send.NotFoundAsync(ct);
            return false;
        }

        // The subscription gate comes after the lookup, so a missing or foreign plan still answers 404.
        return !await this.RespondIfFeatureNotEntitledAsync(
            db, trainerId, entitlements => entitlements.CanCreatePlans,
            "The current subscription does not include editing plans.", ct);
    }

    private async Task<DateOnly> ResolveClientTodayAsync(TrainingPlan plan, CancellationToken ct)
    {
        var timeZone = await db.ResolveClientTimeZoneAsync(plan.ClientId, ct);

        return ClientLocalDateResolver.ResolveLocalDate(timeProvider.GetUtcNow().UtcDateTime, timeZone);
    }

    private async Task<bool> OverlapsAnotherPlanAsync(TrainingPlan plan, DateTime startDate, int weekCount, CancellationToken ct)
    {
        var filter = Builders<TrainingPlan>.Filter.Eq(p => p.ClientId, plan.ClientId)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.ExternalId, plan.ExternalId)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.Status, TrainingPlanStatus.Archived)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.Status, TrainingPlanStatus.Completed)
                     & Builders<TrainingPlan>.Filter.Ne(p => p.StartDate, null);
        using var cursor = await mongo.TrainingPlans.FindAsync(filter, cancellationToken: ct);
        var otherPlans = await cursor.ToListAsync(ct);
        var candidateStart = DateTime.SpecifyKind(startDate.Date, DateTimeKind.Utc);

        return otherPlans.Any(p => p.ExternalId != plan.ExternalId
            && PlanWindowResolver.WindowsOverlap(candidateStart, weekCount, p.StartDate!.Value, p.Weeks.Count));
    }

    /// <summary>
    /// Every way the request breaks a lock: a locked session that is missing, moved or changed, any other
    /// session placed on a past day, and a reordered or re-noted past day.
    /// </summary>
    private static List<LockViolation> FindLockViolations(
        TrainingPlan plan,
        UpdateTrainingPlanRequest req,
        List<TrainingSessionLock> locks,
        DateOnly clientToday)
    {
        var incoming = req.Weeks
            .SelectMany(w => w.Sessions.Select(s => (w.WeekNumber, Session: s)))
            .ToList();
        var incomingById = incoming
            .Where(x => x.Session.SessionId.HasValue)
            .ToDictionary(x => x.Session.SessionId!.Value);
        var violations = new List<LockViolation>();
        var lockedIds = new HashSet<Guid>();

        foreach (var sessionLock in locks.Where(l => l.IsLocked))
        {
            var sessionId = sessionLock.Session.SessionId;
            lockedIds.Add(sessionId);

            if (!incomingById.TryGetValue(sessionId, out var entry)
                || entry.WeekNumber != sessionLock.WeekNumber
                || entry.Session.DayOfWeek != sessionLock.DayOfWeek
                || HasContentChanged(sessionLock.Session, entry.Session))
            {
                violations.Add(new LockViolation(
                    sessionId, sessionLock.Session.Name, sessionLock.WeekNumber, sessionLock.DayOfWeek,
                    sessionLock.State.ToString()));
            }
        }

        violations.AddRange(incoming
            .Where(x => x.Session.SessionId is not { } id || !lockedIds.Contains(id))
            .Where(x => PlanMealLockResolver.IsPastDay(plan.StartDate, x.WeekNumber, x.Session.DayOfWeek, clientToday))
            .Select(x => new LockViolation(
                x.Session.SessionId == Guid.Empty ? null : x.Session.SessionId,
                x.Session.Name, x.WeekNumber, x.Session.DayOfWeek, nameof(SessionEditLockState.DayPassed))));

        var reportedIds = violations.Select(v => v.SessionId).ToHashSet();

        foreach (var week in plan.Weeks)
        {
            foreach (var day in week.Days.Where(d =>
                         PlanMealLockResolver.IsPastDay(plan.StartDate, week.WeekNumber, d.DayOfWeek, clientToday)))
            {
                var storedIds = day.Sessions.Select(s => s.SessionId).ToHashSet();
                var newSequence = incoming
                    .Where(x => x.WeekNumber == week.WeekNumber && x.Session.DayOfWeek == day.DayOfWeek
                        && x.Session.SessionId is { } id && storedIds.Contains(id))
                    .OrderBy(x => x.Session.Order)
                    .Select(x => x.Session.SessionId!.Value)
                    .ToList();
                var moved = day.Sessions
                    .OrderBy(s => s.Order)
                    .Where(s => newSequence.Contains(s.SessionId))
                    .Zip(newSequence)
                    .Where(pair => pair.First.SessionId != pair.Second && !reportedIds.Contains(pair.First.SessionId));

                violations.AddRange(moved.Select(pair => new LockViolation(
                    pair.First.SessionId, pair.First.Name, week.WeekNumber, day.DayOfWeek,
                    nameof(SessionEditLockState.DayPassed))));
            }
        }

        violations.AddRange(FindPastDayNoteChanges(plan, req, clientToday));

        return violations.OrderBy(v => v.WeekNumber).ThenBy(v => v.DayOfWeek).ToList();
    }

    /// <summary>A note added to, changed on or removed from a past day.</summary>
    private static IEnumerable<LockViolation> FindPastDayNoteChanges(
        TrainingPlan plan, UpdateTrainingPlanRequest req, DateOnly clientToday)
    {
        var stored = plan.Weeks
            .SelectMany(w => w.Days.Select(d => (Slot: (w.WeekNumber, d.DayOfWeek), Note: NormalizeText(d.Note))))
            .ToDictionary(x => x.Slot, x => x.Note);
        var incoming = req.Weeks
            .SelectMany(w => (w.DayNotes ?? []).Select(n => (Slot: (w.WeekNumber, DayOfWeek: n.Key), Note: NormalizeText(n.Value))))
            .Where(x => x.Slot.DayOfWeek is >= 1 and <= 7)
            .ToDictionary(x => x.Slot, x => x.Note);

        return stored.Keys
            .Union(incoming.Keys)
            .Where(slot => PlanMealLockResolver.IsPastDay(plan.StartDate, slot.WeekNumber, slot.DayOfWeek, clientToday)
                && stored.GetValueOrDefault(slot) != incoming.GetValueOrDefault(slot))
            .Select(slot => new LockViolation(
                null, null, slot.WeekNumber, slot.DayOfWeek, nameof(SessionEditLockState.DayPassed)));
    }

    /// <summary>
    /// Puts the stored instance of every locked session and the stored past-day notes back into the mapped
    /// weeks, so completion references survive. Only today's and future sessions take the incoming order.
    /// </summary>
    private static void KeepLockedContent(
        TrainingPlan plan,
        Dictionary<Guid, TrainingSessionLock> lockedSessions,
        Dictionary<(int WeekNumber, int DayOfWeek), string?> storedDayNotes,
        DateTime? storedStartDate,
        DateOnly clientToday)
    {
        foreach (var week in plan.Weeks)
        {
            foreach (var day in week.Days)
            {
                var isPast = PlanMealLockResolver.IsPastDay(storedStartDate, week.WeekNumber, day.DayOfWeek, clientToday);

                if (isPast)
                {
                    day.Note = storedDayNotes.GetValueOrDefault((week.WeekNumber, day.DayOfWeek));
                }

                for (var index = 0; index < day.Sessions.Count; index++)
                {
                    if (!lockedSessions.TryGetValue(day.Sessions[index].SessionId, out var sessionLock))
                    {
                        continue;
                    }

                    if (!isPast)
                    {
                        sessionLock.Session.Order = day.Sessions[index].Order;
                    }

                    day.Sessions[index] = sessionLock.Session;
                }
            }
        }
    }

    /// <summary>One entry of the refusal's <c>sessions</c> list.</summary>
    private sealed record LockViolation(Guid? SessionId, string? Name, int WeekNumber, int DayOfWeek, string Reason);

    /// <summary>
    /// Whether the session's content differs, ignoring its slot, instance ids and source template. Order numbers
    /// count only through the sequence they give, so a renumbered but otherwise equal session is unchanged.
    /// </summary>
    private static bool HasContentChanged(TrainingSession stored, UpdateSessionRequest incoming)
    {
        if (stored.Name != incoming.Name
            || NormalizeText(stored.Notes) != NormalizeText(incoming.Notes)
            || stored.Format != incoming.Format
            || !FormatConfigEqual(stored.FormatConfig, incoming.FormatConfig)
            || !BlockSequence(stored.Workouts.Select(w => w.Order), stored.StandaloneExercises.Select(e => e.Order))
                .SequenceEqual(BlockSequence(
                    incoming.Workouts.Select(w => w.Order), incoming.StandaloneExercises.Select(e => e.Order))))
        {
            return true;
        }

        var storedWorkouts = stored.Workouts.OrderBy(s => s.Order).ToList();
        var incomingWorkouts = incoming.Workouts.OrderBy(s => s.Order).ToList();

        if (storedWorkouts.Count != incomingWorkouts.Count
            || storedWorkouts.Zip(incomingWorkouts).Any(pair => HasWorkoutContentChanged(pair.First, pair.Second)))
        {
            return true;
        }

        return HasExercisesChanged(stored.StandaloneExercises, incoming.StandaloneExercises);
    }

    /// <summary>
    /// How workouts (true) and standalone exercises (false) alternate; they share one order within a session.
    /// </summary>
    private static IEnumerable<bool> BlockSequence(IEnumerable<int> workoutOrders, IEnumerable<int> standaloneOrders) =>
        workoutOrders.Select(order => (Order: order, IsWorkout: true))
            .Concat(standaloneOrders.Select(order => (Order: order, IsWorkout: false)))
            .OrderBy(block => block.Order)
            .Select(block => block.IsWorkout);

    /// <summary>
    /// Returns true when a stored list of <see cref="SessionExercise"/> differs in content from an
    /// incoming list of <see cref="UpdateSessionExerciseRequest"/> — shared by workout-nested
    /// exercises and session-level standalone exercises (#857 phase 3a). Compares by positional
    /// order (Order field), not ExerciseId — incoming exercises may have newly-assigned Guids.
    /// </summary>
    private static bool HasExercisesChanged(List<SessionExercise> stored, List<UpdateSessionExerciseRequest> incoming)
    {
        var storedExercises = stored.OrderBy(e => e.Order).ToList();
        var incomingExercises = incoming.OrderBy(e => e.Order).ToList();

        if (storedExercises.Count != incomingExercises.Count) return true;

        for (var j = 0; j < storedExercises.Count; j++)
        {
            var se = storedExercises[j];
            var re = incomingExercises[j];

            if (se.ExerciseExternalId != re.ExerciseExternalId) return true;
            if (se.ExerciseName != re.ExerciseName) return true;
            if (NormalizeText(se.Notes) != NormalizeText(re.Notes)) return true;
            if (se.RestSeconds != re.RestSeconds) return true;
            if (se.MovementType != re.MovementType) return true;
            if (se.Format != re.Format) return true;
            if (!FormatConfigEqual(se.FormatConfig, re.FormatConfig)) return true;
            if (!(se.Slots ?? []).Order().SequenceEqual((re.Slots ?? []).Order())) return true;
            if (se.SupersetGroup != re.SupersetGroup) return true;
            if (NormalizeText(se.Goal) != NormalizeText(re.Goal)) return true;

            // Compare sets.
            var storedSets = se.Sets.OrderBy(s => s.SetNumber).ToList();
            var incomingSets = re.Sets.OrderBy(s => s.SetNumber).ToList();

            if (storedSets.Count != incomingSets.Count) return true;

            for (var k = 0; k < storedSets.Count; k++)
            {
                var storedSet = storedSets[k];
                var incomingSet = incomingSets[k];

                if (storedSet.SetNumber != incomingSet.SetNumber) return true;
                if (storedSet.Type != incomingSet.Type) return true;
                if (storedSet.Reps != incomingSet.Reps) return true;
                if (storedSet.RepsMax != incomingSet.RepsMax) return true;
                if (storedSet.WeightKg != incomingSet.WeightKg) return true;
                if (storedSet.DurationSeconds != incomingSet.DurationSeconds) return true;
                if (storedSet.Rpe != incomingSet.Rpe) return true;
                if (storedSet.DistanceMeters != incomingSet.DistanceMeters) return true;
                if (storedSet.RestSeconds != incomingSet.RestSeconds) return true;
            }
        }

        return false;
    }

    private static bool HasWorkoutContentChanged(TrainingWorkout stored, UpdateTrainingWorkoutRequest incoming) =>
        NormalizeText(stored.Name) != NormalizeText(incoming.Name)
        || stored.Format != incoming.Format
        || NormalizeText(stored.Notes) != NormalizeText(incoming.Notes)
        || !FormatConfigEqual(stored.FormatConfig, incoming.FormatConfig)
        || HasExercisesChanged(stored.Exercises, incoming.Exercises);

    /// <summary>
    /// Maps an <see cref="UpdateSessionExerciseRequest"/> to a <see cref="SessionExercise"/> —
    /// shared by both a workout's nested exercises and a session's standalone exercises (#857
    /// phase 3a). Preserves an existing <see cref="UpdateSessionExerciseRequest.ExerciseId"/> or
    /// mints a fresh one, mirroring how <see cref="TrainingWorkout.WorkoutId"/> and
    /// <see cref="TrainingSession.SessionId"/> are resolved above.
    /// </summary>
    private static SessionExercise ToSessionExercise(UpdateSessionExerciseRequest re) => new()
    {
        ExerciseId = ResolveOrMintId(re.ExerciseId),
        ExerciseExternalId = re.ExerciseExternalId,
        ExerciseName = re.ExerciseName,
        Order = re.Order,
        Notes = re.Notes?.Trim(),
        RestSeconds = re.RestSeconds,
        MovementType = re.MovementType,
        Format = re.Format,
        FormatConfig = re.FormatConfig,
        Slots = re.Slots is { Count: > 0 } ? re.Slots.Order().ToList() : null,
        SupersetGroup = re.SupersetGroup,
        Goal = NormalizeText(re.Goal),
        Sets = re.Sets.Select(rset => new ExerciseSet
        {
            SetNumber = rset.SetNumber,
            Type = rset.Type,
            Reps = rset.Reps,
            RepsMax = rset.RepsMax,
            WeightKg = rset.WeightKg,
            DurationSeconds = rset.DurationSeconds,
            Rpe = rset.Rpe,
            DistanceMeters = rset.DistanceMeters,
            RestSeconds = rset.RestSeconds
        }).ToList()
    };

    /// <summary>
    /// Stored form of optional free text: trimmed, with blank as null.
    /// </summary>
    private static string? NormalizeText(string? text) =>
        string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    /// <summary>
    /// Resolves a client-supplied identifier for a session/workout/exercise instance, minting a
    /// fresh one when the request omits it (null) OR supplies an all-zero
    /// <see cref="Guid.Empty"/> — a shape templates and template-instantiated plans can produce.
    /// Null-coalescing (<c>?? Guid.NewGuid()</c>) alone only guards the null case; a request
    /// carrying the literal string <c>"00000000-0000-0000-0000-000000000000"</c> deserializes to
    /// a non-null <see cref="Guid.Empty"/> and would otherwise persist as-is, permanently failing
    /// every downstream lookup that requires a non-empty id (e.g.
    /// <c>MarkExerciseCompleteValidator</c>'s <c>NotEmpty()</c> rule on <c>ExerciseId</c>).
    /// </summary>
    private static Guid ResolveOrMintId(Guid? id) =>
        id is null || id == Guid.Empty ? Guid.NewGuid() : id.Value;

    /// <summary>
    /// Equality check for <see cref="WodConfig"/> nullable pairs.
    /// </summary>
    private static bool FormatConfigEqual(WodConfig? a, WodConfig? b)
    {
        if (a is null && b is null) return true;
        if (a is null || b is null) return false;

        return a.IntervalSeconds == b.IntervalSeconds
            && a.TimeCapSeconds == b.TimeCapSeconds
            && a.TotalRounds == b.TotalRounds
            && a.WorkSeconds == b.WorkSeconds
            && a.RestSeconds == b.RestSeconds
            && a.Scoring == b.Scoring
            && a.RestBetweenRoundsSeconds == b.RestBetweenRoundsSeconds;
    }
}
