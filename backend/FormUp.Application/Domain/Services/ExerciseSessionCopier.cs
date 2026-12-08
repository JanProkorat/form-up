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
/// Default <see cref="IExerciseSessionCopier"/>, shared by the exercise update and delete endpoints
/// through <see cref="ExerciseWorkoutCopier"/>.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="notificationService">Tells other coaches their sessions now hold a copy.</param>
/// <param name="timeProvider">Clock for notes and update timestamps.</param>
/// <param name="logger">Logger for the non-fatal steps.</param>
public class ExerciseSessionCopier(
    IMongoContext mongo,
    INotificationService notificationService,
    TimeProvider timeProvider,
    ILogger<ExerciseSessionCopier> logger) : IExerciseSessionCopier
{
    /// <inheritdoc />
    public async Task<IReadOnlyList<OwnSessionUsage>> FindOwnSessionsAsync(
        Guid exerciseId, Guid ownerId, bool publicOnly, CancellationToken ct)
    {
        var filter = Builders<SessionTemplate>.Filter.Eq(t => t.OwnerId, ownerId)
            & SessionTemplateRewriter.HoldsExercise(exerciseId);

        if (publicOnly)
        {
            filter &= Builders<SessionTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public);
        }

        return await mongo.SessionTemplates.Find(filter)
            .Project(t => new OwnSessionUsage(t.ExternalId, t.Name, t.Visibility == LibraryVisibility.Public))
            .ToListAsync(ct);
    }

    /// <inheritdoc />
    public async Task MakePublicSessionsPrivateAsync(
        IReadOnlyCollection<Guid> sessionIds, string exerciseName, Guid ownerId, CancellationToken ct)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var filter = Builders<SessionTemplate>.Filter.Eq(t => t.OwnerId, ownerId)
            & Builders<SessionTemplate>.Filter.Eq(t => t.Visibility, LibraryVisibility.Public)
            & Builders<SessionTemplate>.Filter.In(t => t.ExternalId, sessionIds);

        var update = Builders<SessionTemplate>.Update
            .Set(t => t.Visibility, LibraryVisibility.Private)
            .Set(t => t.DateUpdated, now)
            .Push(t => t.Attention, new SessionAttentionNote
            {
                Reason = SessionAttentionReason.MadePrivate,
                ExerciseName = exerciseName,
                CreatedAt = now
            })
            .Inc(t => t.Version, 1);

        await mongo.SessionTemplates.UpdateManyAsync(filter, update, cancellationToken: ct);
    }

    /// <inheritdoc />
    public async Task<bool> RemoveFromSessionsAsync(
        IReadOnlyCollection<Guid> sessionIds, Exercise exercise, Guid ownerId, CancellationToken ct)
    {
        foreach (var sessionId in sessionIds)
        {
            var written = await SessionTemplateRewriter.RewriteAsync(
                mongo, timeProvider, sessionId, session => RemoveExercise(session, exercise, ownerId), ct);

            if (!written)
            {
                return false;
            }
        }

        return true;
    }

    /// <inheritdoc />
    public async Task<bool> KeepCopyInOwnSessionsAsync(
        Exercise exercise, Guid ownerId, WorkoutExerciseCopy copy, CancellationToken ct)
    {
        var result = await SwapForCoachAsync(exercise, ownerId, copy, moveToPrivate: true, ct);
        return result.AllWritten;
    }

    /// <inheritdoc />
    public async Task<IReadOnlyList<Guid>> FindOtherCoachIdsAsync(Guid exerciseId, Guid ownerId, CancellationToken ct)
    {
        var filter = Builders<SessionTemplate>.Filter.Ne(t => t.OwnerId, ownerId)
            & SessionTemplateRewriter.HoldsExercise(exerciseId);

        return (await mongo.SessionTemplates.Find(filter)
            .Project(t => t.OwnerId)
            .ToListAsync(ct)).Distinct().ToList();
    }

    // The catalog owner keeps its sessions Public and is not notified: nobody reads that inbox.
    /// <inheritdoc />
    public async Task CopyIntoCoachSessionsAsync(
        Exercise exercise, Guid coachId, WorkoutExerciseCopy copy, ExerciseWithdrawal withdrawal, CancellationToken ct)
    {
        var isCatalogOwner = coachId == SystemUsers.AdminId;
        var result = await SwapForCoachAsync(exercise, coachId, copy, moveToPrivate: !isCatalogOwner, ct);

        if (!result.AllWritten)
        {
            logger.LogWarning(
                "Some sessions of {CoachId} could not be rewritten after exercise {ExerciseId} was withdrawn",
                coachId, exercise.ExternalId);
        }

        if (isCatalogOwner || result.Swapped.Count == 0)
        {
            return;
        }

        await NotifyCoachAsync(coachId, exercise.Name, copy.CopyId, result.Swapped, withdrawal, ct);
    }

    private async Task<SwapResult> SwapForCoachAsync(
        Exercise exercise, Guid coachId, WorkoutExerciseCopy copy, bool moveToPrivate, CancellationToken ct)
    {
        var holding = await FindOwnSessionsAsync(exercise.ExternalId, coachId, publicOnly: false, ct);
        var swapped = new List<SwappedSession>();
        var allWritten = true;

        foreach (var usage in holding)
        {
            var movedToPrivate = false;
            var name = usage.Name;

            var written = await SessionTemplateRewriter.RewriteAsync(
                mongo,
                timeProvider,
                usage.SessionId,
                session =>
                {
                    if (session.OwnerId != coachId || !SwapRows(session, exercise.ExternalId, copy.CopyId))
                    {
                        return false;
                    }

                    movedToPrivate = moveToPrivate && session.Visibility == LibraryVisibility.Public;
                    name = session.Name;
                    AddCopyAndNotes(session, exercise, copy, movedToPrivate);
                    return true;
                },
                ct);

            allWritten &= written;

            if (written)
            {
                swapped.Add(new SwappedSession(usage.SessionId, name, movedToPrivate));
            }
        }

        return new SwapResult(swapped, allWritten);
    }

    // Returns false when no row used the exercise any more.
    private static bool SwapRows(SessionTemplate session, Guid exerciseId, Guid copyId)
    {
        var rows = session.Workouts.SelectMany(workout => workout.Exercises)
            .Concat(session.StandaloneExercises)
            .Where(row => row.ExerciseExternalId == exerciseId)
            .ToList();

        foreach (var row in rows)
        {
            row.ExerciseExternalId = copyId;
        }

        return rows.Count > 0;
    }

    private void AddCopyAndNotes(SessionTemplate session, Exercise exercise, WorkoutExerciseCopy copy, bool movedToPrivate)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;

        if (session.ExerciseCopies.All(existing => existing.CopyId != copy.CopyId))
        {
            session.ExerciseCopies.Add(copy);
        }

        session.Attention.Add(new SessionAttentionNote
        {
            Reason = SessionAttentionReason.ExerciseCopied,
            ExerciseName = exercise.Name,
            CopyId = copy.CopyId,
            CreatedAt = now
        });

        if (movedToPrivate)
        {
            session.Visibility = LibraryVisibility.Private;
            session.Attention.Add(new SessionAttentionNote
            {
                Reason = SessionAttentionReason.MadePrivate,
                ExerciseName = exercise.Name,
                CreatedAt = now
            });
        }

        SessionTemplateRewriter.RefreshUnchangedLinkHashes(session);
    }

    // Drops the rows from the blocks and the standalone list. Order values keep their gaps: a
    // session only needs them distinct.
    private bool RemoveExercise(SessionTemplate session, Exercise exercise, Guid ownerId)
    {
        if (session.OwnerId != ownerId)
        {
            return false;
        }

        var removed = session.StandaloneExercises.RemoveAll(row => row.ExerciseExternalId == exercise.ExternalId);

        foreach (var block in session.Workouts)
        {
            removed += block.Exercises.RemoveAll(row => row.ExerciseExternalId == exercise.ExternalId);
        }

        if (removed == 0)
        {
            return false;
        }

        session.Attention.Add(new SessionAttentionNote
        {
            Reason = SessionAttentionReason.ExerciseRemoved,
            ExerciseName = exercise.Name,
            CreatedAt = timeProvider.GetUtcNow().UtcDateTime
        });
        session.ComputedDurationMinutes = SessionDurationEstimator.EstimateMinutes(session);
        SessionTemplateRewriter.RefreshUnchangedLinkHashes(session);
        return true;
    }

    private async Task NotifyCoachAsync(
        Guid coachId, string exerciseName, Guid copyId, List<SwappedSession> sessions,
        ExerciseWithdrawal withdrawal, CancellationToken ct)
    {
        try
        {
            var movedNames = sessions.Where(s => s.MovedToPrivate).Select(s => s.Name).ToList();

            var parameters = new Dictionary<string, string>
            {
                ["exerciseName"] = exerciseName,
                ["sessionNames"] = string.Join(", ", sessions.Select(s => s.Name)),
                ["sessionIds"] = string.Join(",", sessions.Select(s => s.SessionId)),
                ["copyId"] = copyId.ToString()
            };

            if (movedNames.Count > 0)
            {
                parameters["privateSessionNames"] = string.Join(", ", movedNames);
            }

            await notificationService.CreateAsync(
                coachId,
                NotificationType.SessionExerciseCopied,
                parameters,
                variant: Variant(withdrawal, movedNames.Count > 0),
                ct: ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Session exercise copy notification failed for {CoachId}", coachId);
        }
    }

    private static string? Variant(ExerciseWithdrawal withdrawal, bool movedToPrivate) => (withdrawal, movedToPrivate) switch
    {
        (ExerciseWithdrawal.Deleted, true) => NotificationTemplates.SessionExerciseCopiedDeletedMadePrivate,
        (ExerciseWithdrawal.Deleted, false) => NotificationTemplates.SessionExerciseCopiedDeleted,
        (_, true) => NotificationTemplates.SessionExerciseCopiedMadePrivate,
        _ => null
    };

    private sealed record SwappedSession(Guid SessionId, string Name, bool MovedToPrivate);

    private sealed record SwapResult(List<SwappedSession> Swapped, bool AllWritten);
}
