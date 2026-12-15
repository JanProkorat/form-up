using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Features.SessionTemplates.GetSessionTemplate;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;

namespace FormUp.Application.Features.SessionTemplates.CreateSessionTemplate;

/// <summary>
/// Creates a new reusable session template owned by the calling trainer.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="timeProvider">Injected system clock.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class CreateSessionTemplateEndpoint(IMongoContext mongo, TimeProvider timeProvider)
    : Endpoint<CreateSessionTemplateRequest, SessionTemplateDetailResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/session-templates");
        Roles(AppRoles.Trainer);
        Description(b => b.WithName(nameof(CreateSessionTemplateEndpoint)));
        Summary(s =>
        {
            s.Summary = "Create session template";
            s.Description = "Creates a new reusable session template owned by the calling trainer. Blocks are optional: a session with only a name can be created and filled in later. "
                + "A Public session cannot contain private exercises or blocks copied from private workouts.";
            s.Response<SessionTemplateDetailResponse>(StatusCodes.Status201Created, "Session template created");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "A linked source workout is missing or not readable by the caller");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "A Public session contains private exercises or workouts (SESSION_TEMPLATE_HAS_PRIVATE_CONTENT)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(CreateSessionTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var sources = await this.ResolveOrRespondAsync(
            mongo, trainerId, req.Workouts, req.WorkoutSources, [], ct);

        if (sources is null)
        {
            return;
        }

        var copies = await SessionExerciseCopyResolver.ResolveAsync(
            mongo, trainerId, req.Workouts, req.StandaloneExercises, [], ct);

        if (req.Visibility == LibraryVisibility.Public
            && await this.TryRefusePrivateContentAsync(mongo, req.Workouts, req.StandaloneExercises, sources, ct, copies))
        {
            return;
        }

        var template = new SessionTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerId = trainerId,
            Name = req.Name,
            LocalizedNames = req.LocalizedNames,
            Description = req.Description,
            Notes = SessionTemplateRuleSet.NormalizeNotes(req.Notes),
            Difficulty = req.Difficulty,
            EstimatedDurationMinutes = req.EstimatedDurationMinutes,
            ComputedDurationMinutes = SessionDurationEstimator.EstimateMinutes(
                req.Format, req.FormatConfig, req.Workouts, req.StandaloneExercises),
            Format = req.Format,
            FormatConfig = req.FormatConfig,
            Workouts = req.Workouts,
            StandaloneExercises = req.StandaloneExercises,
            WorkoutSources = sources,
            ExerciseCopies = copies,
            Visibility = req.Visibility,
            DateCreated = timeProvider.GetUtcNow().UtcDateTime,
            Version = 1
        };

        await mongo.SessionTemplates.InsertOneAsync(template, cancellationToken: ct);

        await Send.CreatedAtAsync<GetSessionTemplateEndpoint>(
            new { TemplateId = template.ExternalId },
            SessionTemplateDetailResponse.FromDocument(template, trainerId, 0),
            cancellation: ct);
    }
}
