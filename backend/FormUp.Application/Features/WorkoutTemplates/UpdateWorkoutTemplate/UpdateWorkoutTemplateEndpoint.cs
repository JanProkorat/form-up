using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.UpdateWorkoutTemplate;

/// <summary>
/// Full-state update of a workout template. Uses optimistic concurrency via the Version field.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="sessionUnlinker">Resolves the owner's sessions that link the workout and unlinks other coaches' ones.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class UpdateWorkoutTemplateEndpoint(IMongoContext mongo, ISessionWorkoutUnlinker sessionUnlinker)
    : Endpoint<UpdateWorkoutTemplateRequest, WorkoutTemplateResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/training/workout-templates/{TemplateId}");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Update workout template";
            s.Description = "Replaces name, format, default exercises and optionally visibility. Uses optimistic concurrency via the Version field. Another trainer's private template returns 404, identical to a genuinely missing template; their public template returns 403. Both are checked before the version comparison. Making a Public workout Private unlinks other coaches' session blocks copied from it (those sessions are flagged and their Public ones become Private); the caller's own Public sessions linking it need a PublicSessionResolution.";
            s.Response<WorkoutTemplateResponse>(StatusCodes.Status200OK, "Updated workout template");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Workout template not found, or another trainer's private template");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Version conflict (WORKOUT_TEMPLATE_VERSION_CONFLICT), a Public workout lists private exercises (WORKOUT_TEMPLATE_HAS_PRIVATE_EXERCISES, also when a row uses one of the workout's own exercise copies), a session changed while it was being resolved (SESSION_TEMPLATE_VERSION_CONFLICT), or the workout becomes private while the caller's Public sessions link it and no PublicSessionResolution was sent (WORKOUT_USED_IN_PUBLIC_SESSION, with the sessions and the offered resolutions)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UpdateWorkoutTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var template = await WorkoutTemplateAccess.FindByExternalIdAsync(mongo, req.TemplateId, ct);

        if (template is null)
        {
            await this.SendLibraryNotFoundAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        // Another trainer's private template is a 404, their public one a 403. The denial must
        // run before the version comparison below, or a non-owner could read a version oracle.
        if (await this.TryDenyWriteAsync(
                trainerId, template.OwnerTrainerId, template.Visibility, WorkoutTemplateErrors.Denial, ct))
        {
            return;
        }

        if (template.Version != req.Version)
        {
            await this.SendLibraryVersionConflictAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        var becomesPrivate = template.Visibility == LibraryVisibility.Public && req.Visibility == LibraryVisibility.Private;

        // Resolved before the workout write so the caller's Public sessions never link a private
        // workout; a resend after a lost workout write finds them already resolved.
        if (becomesPrivate && !await TryResolveOwnPublicSessionsAsync(req, template, trainerId, ct))
        {
            return;
        }

        // Mutate
        template.Name = req.Name.Trim();
        template.Notes = req.Notes?.Trim();
        template.DefaultFormat = req.DefaultFormat;
        template.DefaultFormatConfig = req.DefaultFormatConfig;
        template.RestBetweenSetsSeconds = req.RestBetweenSetsSeconds;
        template.RestBetweenExercisesSeconds = req.RestBetweenExercisesSeconds;
        template.DefaultExercises = req.DefaultExercises.Select(e => new SessionExercise
        {
            ExerciseExternalId = e.ExerciseExternalId,
            ExerciseName = e.ExerciseName,
            Order = e.Order,
            Notes = e.Notes?.Trim(),
            RestSeconds = e.RestSeconds,
            MovementType = e.MovementType,
            Format = e.Format,
            FormatConfig = e.FormatConfig,
            Slots = e.Slots is { Count: > 0 } ? e.Slots.Order().ToList() : null,
            SupersetGroup = e.SupersetGroup,
            Goal = string.IsNullOrWhiteSpace(e.Goal) ? null : e.Goal.Trim(),
            Sets = e.Sets.Select(s => new ExerciseSet
            {
                SetNumber = s.SetNumber,
                Type = s.Type,
                Reps = s.Reps,
                RepsMax = s.RepsMax,
                WeightKg = s.WeightKg,
                DurationSeconds = s.DurationSeconds,
                Rpe = s.Rpe,
                DistanceMeters = s.DistanceMeters,
                RestSeconds = s.RestSeconds
            }).ToList()
        }).ToList();
        template.Visibility = req.Visibility ?? template.Visibility;

        // A copy lives only while a row still uses it; saving the workout is the owner's review.
        var referencedIds = template.DefaultExercises.Select(e => e.ExerciseExternalId).ToHashSet();
        template.ExerciseCopies = template.ExerciseCopies.Where(copy => referencedIds.Contains(copy.CopyId)).ToList();
        template.Attention = [];

        // Nothing is written yet, so the in-memory mutation is discarded on a refusal.
        if (template.Visibility == LibraryVisibility.Public
            && await this.TryRefusePrivateExercisesAsync(mongo, template.DefaultExercises, ct, template.ExerciseCopies))
        {
            return;
        }

        template.UpdatedAt = DateTime.UtcNow;
        template.Version += 1;

        // Persist with version check (double-check at DB level)
        var versionFilter = Builders<WorkoutTemplate>.Filter.Eq(t => t.ExternalId, req.TemplateId)
                            & Builders<WorkoutTemplate>.Filter.Eq(t => t.Version, req.Version);

        var result = await mongo.WorkoutTemplates.ReplaceOneAsync(versionFilter, template, cancellationToken: ct);

        if (result.ModifiedCount == 0)
        {
            await this.SendLibraryVersionConflictAsync(WorkoutTemplateErrors.Denial, ct);
            return;
        }

        if (becomesPrivate)
        {
            await sessionUnlinker.UnlinkOtherCoachesSessionsAsync(
                [new WithdrawnWorkout(template.ExternalId, template.Name)], trainerId, WorkoutWithdrawal.MadePrivate, ct);
        }

        var tags = (await TrainingTagLookup.GetTagsByWorkoutIdAsync(mongo, trainerId, [template.ExternalId], ct))
            .GetValueOrDefault(template.ExternalId);

        await Send.OkAsync(WorkoutTemplateResponse.FromDocument(template, trainerId, tags), ct);
    }

    // Own Public sessions linking the workout: without a resolution the change is refused with the
    // list and the choices; with one it is applied here. Returns false once a response was written.
    private async Task<bool> TryResolveOwnPublicSessionsAsync(
        UpdateWorkoutTemplateRequest req, WorkoutTemplate template, Guid trainerId, CancellationToken ct)
    {
        var sessions = await sessionUnlinker.FindOwnSessionsAsync(template.ExternalId, trainerId, publicOnly: true, ct);

        if (sessions.Count == 0)
        {
            return true;
        }

        if (req.PublicSessionResolution is null)
        {
            await this.SendProblemAsync(
                409,
                ErrorCodes.WorkoutUsedInPublicSession,
                "The workout is linked by your public sessions. Choose what happens to them to make it private.",
                ct,
                new Dictionary<string, object?>
                {
                    ["publicSessions"] = sessions.Select(s => new { sessionId = s.SessionId, name = s.Name }).ToList(),
                    ["resolutions"] = Enum.GetNames<PublicSessionResolution>()
                });

            return false;
        }

        if (await sessionUnlinker.ResolveOwnSessionsAsync(
                sessions.Select(s => s.SessionId).ToList(),
                new WithdrawnWorkout(template.ExternalId, template.Name),
                trainerId,
                req.PublicSessionResolution.Value,
                WorkoutWithdrawal.MadePrivate,
                ct))
        {
            return true;
        }

        await this.SendProblemAsync(409, ErrorCodes.SessionTemplateVersionConflict,
            "One of your sessions was modified by another request. Try again.", ct);
        return false;
    }
}
