using System.Security.Claims;
using System.Security.Cryptography;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.Exercises.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.Exercises.SaveWorkoutExerciseCopy;

/// <summary>
/// Turns an exercise copy held by the caller's workouts or sessions into the caller's own private
/// exercise and relinks those workouts and sessions to it.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="timeProvider">Clock for the session update timestamps.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class SaveWorkoutExerciseCopyEndpoint(IMongoContext mongo, TimeProvider timeProvider)
    : Endpoint<SaveWorkoutExerciseCopyRequest, SaveWorkoutExerciseCopyResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/exercises/workout-copies/{CopyId}/save");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Save a workout exercise copy as my exercise";
            s.Description = "Creates a private exercise owned by the caller from a copy their workouts or sessions hold, "
                + "relinks every one of the caller's workouts and sessions that uses the copy, and removes the copy and its attention note. "
                + "An unknown copy, another trainer's copy, or a copy already saved returns 404.";
            s.Response<SaveWorkoutExerciseCopyResponse>(StatusCodes.Status200OK, "The new exercise and the relinked workouts and sessions");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or unreadable caller claim");
            s.Response(StatusCodes.Status404NotFound, "Copy not found, or not held by one of the caller's workouts or sessions");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "A session kept changing while it was being relinked (SESSION_TEMPLATE_VERSION_CONFLICT)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SaveWorkoutExerciseCopyRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var scope = LibraryCallerScope.From(User, Guid.Parse(userId));

        var holdsCopy = Builders<WorkoutTemplate>.Filter.Eq(t => t.OwnerTrainerId, scope.UserId)
            & Builders<WorkoutTemplate>.Filter.ElemMatch(t => t.ExerciseCopies, c => c.CopyId == req.CopyId);
        var sessionHoldsCopy = Builders<SessionTemplate>.Filter.Eq(t => t.OwnerId, scope.UserId)
            & Builders<SessionTemplate>.Filter.ElemMatch(t => t.ExerciseCopies, c => c.CopyId == req.CopyId);

        var workouts = await mongo.WorkoutTemplates.Find(holdsCopy).ToListAsync(ct);
        var sessions = await mongo.SessionTemplates.Find(sessionHoldsCopy).ToListAsync(ct);

        var copy = workouts.Select(w => w.ExerciseCopies).Concat(sessions.Select(s => s.ExerciseCopies))
            .SelectMany(copies => copies)
            .FirstOrDefault(c => c.CopyId == req.CopyId);

        if (copy is null)
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var (exercise, inserted) = await FindOrCreateExerciseAsync(copy, scope.UserId, ct);

        var relinked = workouts.Count == 0
            ? null
            : await mongo.WorkoutTemplates.UpdateManyAsync(
                holdsCopy, BuildRelinkUpdate(req.CopyId, exercise.ExternalId), BuildRowFilterOptions(req.CopyId), ct);

        if ((relinked?.MatchedCount ?? 0) == 0 && sessions.Count == 0)
        {
            // The copy vanished between the read and the write; leave no orphan exercise behind, but never
            // delete one an earlier attempt already linked rows to.
            if (inserted)
            {
                await mongo.Exercises.DeleteOneAsync(e => e.ExternalId == exercise.ExternalId, ct);
            }

            await Send.NotFoundAsync(ct);
            return;
        }

        foreach (var session in sessions)
        {
            if (!await SessionTemplateRewriter.RewriteAsync(
                    mongo, timeProvider, session.ExternalId, stored => RelinkSession(stored, req.CopyId, exercise.ExternalId), ct))
            {
                await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
                    "One of your sessions was modified by another request. Try again.", ct);
                return;
            }
        }

        await Send.OkAsync(new SaveWorkoutExerciseCopyResponse
        {
            Exercise = ExerciseSummary.FromDocument(exercise, scope),
            WorkoutIds = workouts.Select(w => w.ExternalId).ToList(),
            SessionIds = sessions.Select(s => s.ExternalId).ToList()
        }, ct);
    }

    // Swaps the copy id on every row, drops the copy and its note; the rewriter bumps the version so
    // an open editor gets a conflict instead of overwriting the relink.
    private static bool RelinkSession(SessionTemplate session, Guid copyId, Guid exerciseId)
    {
        var rows = session.Workouts.SelectMany(workout => workout.Exercises)
            .Concat(session.StandaloneExercises)
            .Where(row => row.ExerciseExternalId == copyId)
            .ToList();

        if (rows.Count == 0 && session.ExerciseCopies.All(c => c.CopyId != copyId))
        {
            return false;
        }

        foreach (var row in rows)
        {
            row.ExerciseExternalId = exerciseId;
        }

        session.ExerciseCopies.RemoveAll(c => c.CopyId == copyId);
        session.Attention.RemoveAll(note => note.CopyId == copyId);
        SessionTemplateRewriter.RefreshUnchangedLinkHashes(session);
        return true;
    }

    // The exercise id is derived from the caller and the copy, so a retry after a failed save finds the
    // exercise the first attempt created instead of inserting a second one.
    private async Task<(Exercise Exercise, bool Inserted)> FindOrCreateExerciseAsync(
        WorkoutExerciseCopy copy, Guid trainerId, CancellationToken ct)
    {
        var derivedId = DeriveExerciseId(trainerId, copy.CopyId);
        var existing = await FindOwnExerciseAsync(derivedId, trainerId, ct);

        if (existing is { IsActive: true })
        {
            return (existing, false);
        }

        // A soft-deleted exercise is never relinked to; the copy gets a fresh exercise instead.
        var exercise = BuildExercise(copy, trainerId, existing is null ? derivedId : Guid.NewGuid());

        try
        {
            await mongo.Exercises.InsertOneAsync(exercise, cancellationToken: ct);
            return (exercise, true);
        }
        catch (MongoWriteException ex) when (ex.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            // A concurrent save of the same copy inserted it first.
            var winner = await FindOwnExerciseAsync(derivedId, trainerId, ct);

            if (winner is { IsActive: true })
            {
                return (winner, false);
            }

            throw;
        }
    }

    private Task<Exercise?> FindOwnExerciseAsync(Guid exerciseId, Guid trainerId, CancellationToken ct) =>
        mongo.Exercises.Find(e => e.ExternalId == exerciseId && e.TrainerId == trainerId).FirstOrDefaultAsync(ct)!;

    // Deterministic UUID (RFC 9562 version 8 layout) from the caller id and the copy id.
    private static Guid DeriveExerciseId(Guid trainerId, Guid copyId)
    {
        Span<byte> input = stackalloc byte[32];
        trainerId.TryWriteBytes(input[..16], bigEndian: true, out _);
        copyId.TryWriteBytes(input[16..], bigEndian: true, out _);

        Span<byte> hash = stackalloc byte[32];
        SHA256.HashData(input, hash);

        var bytes = hash[..16];
        bytes[6] = (byte)((bytes[6] & 0x0F) | 0x80);
        bytes[8] = (byte)((bytes[8] & 0x3F) | 0x80);
        return new Guid(bytes, bigEndian: true);
    }

    private static Exercise BuildExercise(WorkoutExerciseCopy copy, Guid trainerId, Guid exerciseId) => new()
    {
        ExternalId = exerciseId,
        Name = copy.Name,
        Description = copy.Description,
        MainMuscles = [.. copy.MainMuscles],
        AlsoWorkedMuscles = [.. copy.AlsoWorkedMuscles],
        Equipment = [.. copy.Equipment],
        Category = copy.Category,
        Difficulty = copy.Difficulty,
        InstructionSteps = [.. copy.InstructionSteps],
        VideoUrl = copy.VideoUrl,
        Visibility = ExerciseVisibility.Mine,
        TrainerId = trainerId,
        IsActive = true,
        DateCreated = DateTime.UtcNow,
        Version = 1
    };

    // Swaps the copy id on every matching row, drops the copy and its note, and bumps the version
    // so an open editor gets a conflict instead of overwriting the relink.
    private static UpdateDefinition<WorkoutTemplate> BuildRelinkUpdate(Guid copyId, Guid exerciseId) =>
        Builders<WorkoutTemplate>.Update
            .Set("defaultExercises.$[row].exerciseExternalId", exerciseId)
            .PullFilter(t => t.ExerciseCopies, c => c.CopyId == copyId)
            .PullFilter(t => t.Attention, note => note.CopyId == copyId)
            .Set(t => t.UpdatedAt, DateTime.UtcNow)
            .Inc(t => t.Version, 1);

    private static UpdateOptions BuildRowFilterOptions(Guid copyId) => new()
    {
        ArrayFilters =
        [
            new BsonDocumentArrayFilterDefinition<BsonDocument>(new BsonDocument(
                "row.exerciseExternalId",
                new BsonBinaryData(copyId, GuidRepresentation.Standard)))
        ]
    };
}
