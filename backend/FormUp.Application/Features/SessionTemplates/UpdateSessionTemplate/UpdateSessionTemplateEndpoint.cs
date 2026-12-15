using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Enums;
using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;

namespace FormUp.Application.Features.SessionTemplates.UpdateSessionTemplate;

/// <summary>
/// Updates an existing session template owned by the caller, with optimistic-concurrency CAS on
/// <c>Version</c>.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="guard">Shared version-gated fetch-check-replace skeleton.</param>
/// <param name="timeProvider">Injected system clock.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class UpdateSessionTemplateEndpoint(
    IMongoContext mongo,
    PlanConcurrencyGuard guard,
    TimeProvider timeProvider)
    : Endpoint<UpdateSessionTemplateRequest, SessionTemplateDetailResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Put("/training/session-templates/{TemplateId}");
        Roles(AppRoles.Trainer);
        Description(b => b.WithName(nameof(UpdateSessionTemplateEndpoint)));
        Summary(s =>
        {
            s.Summary = "Update session template";
            s.Description = "Updates a session template owned by the calling trainer. Visibility grants read access only — writing always requires ownership. "
                + "EstimatedDurationMinutes is the coach override: null clears it and the computed minutes show again. "
                + "A Public session cannot contain private exercises or blocks copied from private workouts.";
            s.Response<SessionTemplateDetailResponse>(StatusCodes.Status200OK, "Session template updated");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status403Forbidden, "Readable but owned by another trainer");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Session template not found, another owner's private template, or a linked source workout that is missing or not readable");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "Stale Version, or a Public session containing private exercises or workouts (SESSION_TEMPLATE_HAS_PRIVATE_CONTENT)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(UpdateSessionTemplateRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var updated = await this.LoadAndReplaceLibraryEntryWithVersionGuardAsync(
            mongo.SessionTemplates,
            req.TemplateId,
            trainerId,
            SessionTemplateErrors.Denial,
            req.Version,
            guard,
            mutate: async (template, mutateCt) =>
            {
                // Runs only after the ownership guard, so neither response below can leak
                // anything to a caller who may not write this template.
                var sources = await this.ResolveOrRespondAsync(
                    mongo, trainerId, req.Workouts, req.WorkoutSources, template.WorkoutSources ?? [], mutateCt);

                if (sources is null)
                {
                    return false;
                }

                // A copy lives only while a row still uses it; saving the session is the owner's review.
                var copies = await SessionExerciseCopyResolver.ResolveAsync(
                    mongo, trainerId, req.Workouts, req.StandaloneExercises, template.ExerciseCopies ?? [], mutateCt);

                if (req.Visibility == LibraryVisibility.Public
                    && await this.TryRefusePrivateContentAsync(
                        mongo, req.Workouts, req.StandaloneExercises, sources, mutateCt, copies))
                {
                    return false;
                }

                template.Name = req.Name;
                template.LocalizedNames = req.LocalizedNames;
                template.Description = req.Description;
                template.Notes = SessionTemplateRuleSet.NormalizeNotes(req.Notes);
                template.Difficulty = req.Difficulty;
                template.EstimatedDurationMinutes = req.EstimatedDurationMinutes;
                template.ComputedDurationMinutes = SessionDurationEstimator.EstimateMinutes(
                    req.Format, req.FormatConfig, req.Workouts, req.StandaloneExercises);
                template.Format = req.Format;
                template.FormatConfig = req.FormatConfig;
                template.Workouts = req.Workouts;
                template.StandaloneExercises = req.StandaloneExercises;
                template.WorkoutSources = sources;
                template.ExerciseCopies = copies;
                template.Attention = [];
                template.Visibility = req.Visibility;
                template.DateUpdated = timeProvider.GetUtcNow().UtcDateTime;
                template.Version += 1;
                return true;
            },
            ct);

        if (updated is null)
        {
            return;
        }

        var usage = await SessionTemplateUsage.LoadCallerUsageAsync(mongo, trainerId, [updated.ExternalId], ct);

        await Send.OkAsync(
            SessionTemplateDetailResponse.FromDocument(updated, trainerId, usage.GetValueOrDefault(updated.ExternalId)),
            ct);
    }
}
