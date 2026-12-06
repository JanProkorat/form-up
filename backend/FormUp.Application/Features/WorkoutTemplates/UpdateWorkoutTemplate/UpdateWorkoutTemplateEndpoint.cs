using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.UpdateWorkoutTemplate;

/// <summary>
/// Full-state update of a workout template. Uses optimistic concurrency via the Version field.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class UpdateWorkoutTemplateEndpoint(IMongoContext mongo)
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
            s.Description = "Replaces name, format, default exercises and optionally visibility. Uses optimistic concurrency via the Version field. Another trainer's private template returns 404, identical to a genuinely missing template; their public template returns 403. Both are checked before the version comparison.";
            s.Response<WorkoutTemplateResponse>(StatusCodes.Status200OK, "Updated workout template");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Workout template not found, or another trainer's private template");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Version conflict: the template was modified by another request");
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

        await Send.OkAsync(WorkoutTemplateResponse.FromDocument(template, trainerId), ct);
    }
}
