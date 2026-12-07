using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Services;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.DeleteExercise;

/// <summary>
/// Soft-deletes a custom exercise. Only the owning trainer can delete.
/// Uses optimistic concurrency — the client must supply the current Version.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="copier">Resolves the owner's workouts and copies the exercise into other coaches' workouts and sessions.</param>
/// <param name="sessionCopier">Resolves the owner's sessions that hold the exercise.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class DeleteExerciseEndpoint(
    IMongoContext mongo,
    IExerciseWorkoutCopier copier,
    IExerciseSessionCopier sessionCopier) : Endpoint<DeleteExerciseRequest>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Delete("/exercises/{ExerciseId}");
        Roles(AppRoles.Trainer, AppRoles.Admin);
        Summary(s =>
        {
            s.Summary = "Delete custom exercise";
            s.Description = "Soft-deletes a custom exercise. Only the trainer who created it can delete. " +
                            "If the caller's own workouts or sessions use it, publicWorkoutResolution is required: MakeWorkoutsPrivate keeps a copy in them " +
                            "(Public ones become Private), RemoveFromWorkouts drops it from them. " +
                            "Other coaches' workouts and sessions keep a copy and those coaches are notified. " +
                            "Uses optimistic concurrency via the version query parameter.";
            s.Response(StatusCodes.Status204NoContent, "Exercise deleted");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid publicWorkoutResolution, system exercise, or exercise not owned by the caller");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status403Forbidden, "Caller role may not delete exercises");
            s.Response(StatusCodes.Status404NotFound, "Exercise not found, or not visible to the caller");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Stale Version (EXERCISE_VERSION_CONFLICT), a workout or session changed while the exercise was being resolved in it (WORKOUT_TEMPLATE_VERSION_CONFLICT, SESSION_TEMPLATE_VERSION_CONFLICT), or the caller's workouts or sessions use the exercise and no publicWorkoutResolution was sent (EXERCISE_USED_IN_WORKOUTS, with workouts, sessions and the offered resolutions)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(DeleteExerciseRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));
        var trainerId = scope.UserId;

        var filter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & Builders<Exercise>.Filter.Eq(e => e.IsActive, true);

        using var cursor = await mongo.Exercises.FindAsync(filter, cancellationToken: ct);
        var exercise = await cursor.FirstOrDefaultAsync(ct);

        if (exercise is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (scope.HidesExercise(exercise))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        if (!scope.SystemOnly && exercise.Visibility == ExerciseVisibility.System)
        {
            this.ThrowErrorWithCode(ErrorCodes.SystemExercise, "System exercises cannot be deleted.");
            return;
        }

        if (!scope.SystemOnly && exercise.TrainerId != trainerId)
        {
            this.ThrowErrorWithCode(ErrorCodes.ExerciseNotOwned, "You can only delete your own custom exercises.");
            return;
        }

        // Early optimistic concurrency check (in-memory, before the DB write)
        if (exercise.Version != req.Version)
        {
            await this.SendProblemAsync(409, ErrorCodes.ExerciseVersionConflict,
                "Version conflict. The exercise was modified by another request.", ct);
            return;
        }

        // Resolved before the exercise write so the owner's workouts and sessions never point at a
        // deleted exercise; a resend after a lost exercise write finds them already resolved.
        if (!scope.SystemOnly && !await TryResolveOwnContentAsync(req, exercise, trainerId, ct))
        {
            return;
        }

        // Version-guarded soft-delete: filter includes current version to prevent concurrent writes.
        //
        // Legacy documents (created before optimistic concurrency was added) have no
        // "version" field stored in BSON. The MongoDB.Driver deserializes them using the
        // C# property initializer (= 1), so clients receive Version = 1. However,
        // Eq(version, 1) does NOT match a field-absent BSON document. To allow the first
        // write (soft-delete) on legacy docs to succeed, the filter also matches when the
        // field is absent and req.Version == 1 (the only value a client gets for a legacy doc).
        var normalVersionMatch = Builders<Exercise>.Filter.Eq(e => e.Version, req.Version);
        var legacyFieldAbsent = req.Version == 1
            ? Builders<Exercise>.Filter.Not(Builders<Exercise>.Filter.Exists(e => e.Version))
            : null;
        var versionClause = legacyFieldAbsent is not null
            ? Builders<Exercise>.Filter.Or(normalVersionMatch, legacyFieldAbsent)
            : normalVersionMatch;

        var versionFilter = Builders<Exercise>.Filter.Eq(e => e.ExternalId, req.ExerciseId)
            & versionClause;

        var update = Builders<Exercise>.Update
            .Set(e => e.IsActive, false)
            .Set(e => e.DateUpdated, DateTime.UtcNow)
            .Set(e => e.Version, exercise.Version + 1);

        var result = await mongo.Exercises.UpdateOneAsync(versionFilter, update, cancellationToken: ct);

        // Double-guard: if ModifiedCount == 0 a concurrent write beat us
        if (result.ModifiedCount == 0)
        {
            await this.SendProblemAsync(409, ErrorCodes.ExerciseVersionConflict,
                "Version conflict. The exercise was modified concurrently.", ct);
            return;
        }

        await copier.CopyIntoOtherCoachesAsync(exercise, trainerId, ExerciseWithdrawal.Deleted, ct);

        await Send.NoContentAsync(ct);
    }

    // Own workouts and sessions (Public or Private) holding the exercise: without a resolution the
    // delete is refused with the lists and the choices; with one it is applied here. Returns false
    // once a response was written.
    private async Task<bool> TryResolveOwnContentAsync(
        DeleteExerciseRequest req, Exercise exercise, Guid trainerId, CancellationToken ct)
    {
        var workouts = await copier.FindOwnWorkoutsAsync(req.ExerciseId, trainerId, publicOnly: false, ct);
        var sessions = await sessionCopier.FindOwnSessionsAsync(req.ExerciseId, trainerId, publicOnly: false, ct);

        if (workouts.Count == 0 && sessions.Count == 0)
        {
            return true;
        }

        if (req.PublicWorkoutResolution is null)
        {
            await this.SendProblemAsync(
                409,
                ErrorCodes.ExerciseUsedInWorkouts,
                "The exercise is used in your workouts or sessions. Choose what happens to them to delete it.",
                ct,
                new Dictionary<string, object?>
                {
                    ["workouts"] = workouts.Select(w => new { workoutId = w.WorkoutId, name = w.Name, isPublic = w.IsPublic }).ToList(),
                    ["sessions"] = sessions.Select(s => new { sessionId = s.SessionId, name = s.Name, isPublic = s.IsPublic }).ToList(),
                    ["resolutions"] = Enum.GetNames<PublicWorkoutResolution>()
                });

            return false;
        }

        if (req.PublicWorkoutResolution == PublicWorkoutResolution.MakeWorkoutsPrivate)
        {
            if (await copier.KeepCopyInOwnContentAsync(exercise, trainerId, ct))
            {
                return true;
            }

            await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
                "One of your sessions was modified by another request. Try again.", ct);
            return false;
        }

        if (!await copier.RemoveFromWorkoutsAsync(workouts.Select(w => w.WorkoutId).ToList(), exercise, trainerId, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.WorkoutTemplateVersionConflict,
                "One of your workouts was modified by another request. Try again.", ct);
            return false;
        }

        if (!await sessionCopier.RemoveFromSessionsAsync(sessions.Select(s => s.SessionId).ToList(), exercise, trainerId, ct))
        {
            await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
                "One of your sessions was modified by another request. Try again.", ct);
            return false;
        }

        return true;
    }
}
