using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Application.Infrastructure.Services;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Default <see cref="ISessionWorkoutUnlinker"/>, shared by the workout update and delete endpoints
/// and by the exercise copier's cascade.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="notificationService">Tells other coaches their sessions lost a link.</param>
/// <param name="timeProvider">Clock for notes and update timestamps.</param>
/// <param name="logger">Logger for the non-fatal steps.</param>
public class SessionWorkoutUnlinker(
    IMongoContext mongo,
    INotificationService notificationService,
    TimeProvider timeProvider,
    ILogger<SessionWorkoutUnlinker> logger) : ISessionWorkoutUnlinker
{
    /// <inheritdoc />
    public async Task<IReadOnlyList<OwnSessionUsage>> FindOwnSessionsAsync(
        Guid workoutId, Guid ownerId, bool publicOnly, CancellationToken ct)
    {
        var filter = Builders<SessionTemplate>.Filter.Eq(t => t.OwnerId, ownerId)
            & SessionTemplateRewriter.LinksAnyWorkout([workoutId]);

        if (publicOnly)
        {
            filter &= Builders<SessionTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public);
        }

        return await mongo.SessionTemplates.Find(filter)
            .Project(t => new OwnSessionUsage(t.ExternalId, t.Name, t.Visibility == LibraryVisibility.Public))
            .ToListAsync(ct);
    }

    /// <inheritdoc />
    public async Task<bool> ResolveOwnSessionsAsync(
        IReadOnlyCollection<Guid> sessionIds,
        WithdrawnWorkout workout,
        Guid ownerId,
        PublicSessionResolution resolution,
        WorkoutWithdrawal withdrawal,
        CancellationToken ct)
    {
        foreach (var sessionId in sessionIds)
        {
            var written = await SessionTemplateRewriter.RewriteAsync(
                mongo,
                timeProvider,
                sessionId,
                session => ApplyOwnResolution(session, workout, ownerId, resolution, withdrawal),
                ct);

            if (!written)
            {
                return false;
            }
        }

        return true;
    }

    // One session linking two moving workouts goes Private on the first pass and drops out of the
    // Public filter of the second, so it gets a single note.
    /// <inheritdoc />
    public async Task<bool> MakeLinkingSessionsPrivateAsync(
        IReadOnlyCollection<WithdrawnWorkout> workouts, Guid exerciseId, Guid ownerId, CancellationToken ct)
    {
        foreach (var workout in workouts)
        {
            var filter = Builders<SessionTemplate>.Filter.Eq(t => t.OwnerId, ownerId)
                & Builders<SessionTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public)
                & SessionTemplateRewriter.LinksAnyWorkout([workout.WorkoutId])
                & Builders<SessionTemplate>.Filter.Not(SessionTemplateRewriter.HoldsExercise(exerciseId));

            var sessionIds = await mongo.SessionTemplates.Find(filter)
                .Project(t => t.ExternalId)
                .ToListAsync(ct);

            if (!await ResolveOwnSessionsAsync(
                    sessionIds, workout, ownerId, PublicSessionResolution.MakeSessionsPrivate, WorkoutWithdrawal.MadePrivate, ct))
            {
                return false;
            }
        }

        return true;
    }

    // The catalog owner keeps its sessions Public and is not notified: nobody reads that inbox.
    /// <inheritdoc />
    public async Task UnlinkOtherCoachesSessionsAsync(
        IReadOnlyCollection<WithdrawnWorkout> workouts, Guid ownerId, WorkoutWithdrawal withdrawal, CancellationToken ct)
    {
        if (workouts.Count == 0)
        {
            return;
        }

        var workoutIds = workouts.Select(w => w.WorkoutId).ToHashSet();
        var sessionIds = await mongo.SessionTemplates
            .Find(Builders<SessionTemplate>.Filter.Ne(t => t.OwnerId, ownerId)
                & SessionTemplateRewriter.LinksAnyWorkout(workoutIds))
            .Project(t => t.ExternalId)
            .ToListAsync(ct);

        var unlinked = new List<UnlinkedSession>();

        foreach (var sessionId in sessionIds)
        {
            UnlinkedSession? outcome = null;

            var written = await SessionTemplateRewriter.RewriteAsync(
                mongo,
                timeProvider,
                sessionId,
                session =>
                {
                    outcome = UnlinkLinks(session, workoutIds, ownerId);
                    return outcome is not null;
                },
                ct);

            if (!written)
            {
                logger.LogWarning(
                    "Session {SessionId} could not be unlinked after a workout was withdrawn", sessionId);
            }
            else if (outcome is not null)
            {
                unlinked.Add(outcome);
            }
        }

        foreach (var coachSessions in unlinked.Where(s => s.MovedToPrivate).GroupBy(s => s.OwnerId))
        {
            await NotifyCoachAsync(coachSessions.Key, coachSessions.ToList(), withdrawal, ct);
        }
    }

    // Returns null when nothing links the workouts any more.
    private UnlinkedSession? UnlinkLinks(SessionTemplate session, HashSet<Guid> workoutIds, Guid workoutOwnerId)
    {
        var links = (session.WorkoutSources ?? [])
            .Where(link => link.SourceWorkoutId.HasValue && workoutIds.Contains(link.SourceWorkoutId.Value))
            .ToList();

        if (links.Count == 0 || session.OwnerId == workoutOwnerId)
        {
            return null;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        foreach (var link in links)
        {
            link.SourceWorkoutId = null;
            session.Attention.Add(new SessionAttentionNote
            {
                Reason = SessionAttentionReason.WorkoutUnlinked,
                WorkoutName = link.SourceWorkoutName,
                CreatedAt = now
            });
        }

        var movedToPrivate = session.OwnerId != SystemUsers.AdminId && session.Visibility == LibraryVisibility.Public;

        if (movedToPrivate)
        {
            MakePrivate(session, links[0].SourceWorkoutName, now);
        }

        return new UnlinkedSession(
            session.OwnerId, session.Name, movedToPrivate, links.Select(link => link.SourceWorkoutName).Distinct().ToList());
    }

    private bool ApplyOwnResolution(
        SessionTemplate session,
        WithdrawnWorkout workout,
        Guid ownerId,
        PublicSessionResolution resolution,
        WorkoutWithdrawal withdrawal)
    {
        var links = (session.WorkoutSources ?? []).Where(link => link.SourceWorkoutId == workout.WorkoutId).ToList();

        if (session.OwnerId != ownerId || links.Count == 0)
        {
            return false;
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        if (resolution == PublicSessionResolution.RemoveFromSessions)
        {
            var blockIds = links.Select(link => link.WorkoutId).ToHashSet();
            session.Workouts.RemoveAll(block => blockIds.Contains(block.WorkoutId));
            session.WorkoutSources!.RemoveAll(link => blockIds.Contains(link.WorkoutId));
            session.ComputedDurationMinutes = SessionDurationEstimator.EstimateMinutes(session);
            session.Attention.Add(new SessionAttentionNote
            {
                Reason = SessionAttentionReason.WorkoutRemoved,
                WorkoutName = workout.Name,
                CreatedAt = now
            });
            return true;
        }

        var changed = false;

        if (withdrawal == WorkoutWithdrawal.Deleted)
        {
            foreach (var link in links)
            {
                link.SourceWorkoutId = null;
            }

            session.Attention.Add(UnlinkedNote(workout.Name, now));
            changed = true;
        }

        if (session.Visibility == LibraryVisibility.Public)
        {
            MakePrivate(session, workout.Name, now);
            changed = true;
        }

        return changed;
    }

    private static SessionAttentionNote UnlinkedNote(string workoutName, DateTime now) => new()
    {
        Reason = SessionAttentionReason.WorkoutUnlinked,
        WorkoutName = workoutName,
        CreatedAt = now
    };

    private static void MakePrivate(SessionTemplate session, string workoutName, DateTime now)
    {
        session.Visibility = LibraryVisibility.Private;
        session.Attention.Add(new SessionAttentionNote
        {
            Reason = SessionAttentionReason.MadePrivate,
            WorkoutName = workoutName,
            CreatedAt = now
        });
    }

    private async Task NotifyCoachAsync(
        Guid coachId, List<UnlinkedSession> sessions, WorkoutWithdrawal withdrawal, CancellationToken ct)
    {
        try
        {
            var parameters = new Dictionary<string, string>
            {
                ["workoutNames"] = string.Join(", ", sessions.SelectMany(s => s.WorkoutNames).Distinct()),
                ["privateSessionNames"] = string.Join(", ", sessions.Select(s => s.Name))
            };

            await notificationService.CreateAsync(
                coachId,
                NotificationType.SessionWorkoutUnlinked,
                parameters,
                variant: withdrawal == WorkoutWithdrawal.Deleted ? NotificationTemplates.SessionWorkoutUnlinkedDeleted : null,
                ct: ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Session workout unlink notification failed for {CoachId}", coachId);
        }
    }

    private sealed record UnlinkedSession(Guid OwnerId, string Name, bool MovedToPrivate, List<string> WorkoutNames);
}
