using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;

namespace FormUp.Application.Features.WorkoutTemplates.CreateWorkoutTemplate;

/// <summary>
/// Creates a new workout template for the calling trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
public class CreateWorkoutTemplateEndpoint(IMongoContext mongo)
    : Endpoint<CreateWorkoutTemplateRequest, WorkoutTemplateResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/workout-templates");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Create workout template";
            s.Description = "Creates a new reusable training workout template owned by the calling trainer. Private unless visibility says Public.";
            s.Response<WorkoutTemplateResponse>(StatusCodes.Status201Created, "Created workout template");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "A Public workout lists private exercises (WORKOUT_TEMPLATE_HAS_PRIVATE_EXERCISES)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateWorkoutTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);
        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);
        var now = DateTime.UtcNow;

        var template = new WorkoutTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerTrainerId = trainerId,
            Name = req.Name.Trim(),
            Notes = req.Notes?.Trim(),
            DefaultFormat = req.DefaultFormat,
            DefaultFormatConfig = req.DefaultFormatConfig,
            RestBetweenSetsSeconds = req.RestBetweenSetsSeconds,
            RestBetweenExercisesSeconds = req.RestBetweenExercisesSeconds,
            DefaultExercises = req.DefaultExercises.Select(e => new SessionExercise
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
            }).ToList(),
            CreatedAt = now,
            UpdatedAt = now,
            Version = 1,
            Visibility = req.Visibility
        };

        if (req.Visibility == LibraryVisibility.Public
            && await this.TryRefusePrivateExercisesAsync(mongo, template.DefaultExercises, ct))
        {
            return;
        }

        await mongo.WorkoutTemplates.InsertOneAsync(template, cancellationToken: ct);

        await HttpContext.Response.SendAsync(
            WorkoutTemplateResponse.FromDocument(template, trainerId),
            201,
            cancellation: ct);
    }
}
