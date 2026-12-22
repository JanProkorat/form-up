using System.Security.Claims;
using FastEndpoints;
using FormUp.Application.Domain.Authorization;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Extensions;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Features.SessionTemplates.GetSessionTemplate;
using FormUp.Application.Features.SessionTemplates.Shared;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using MongoDB.Driver;

namespace FormUp.Application.Features.SessionTemplates.SaveSessionTemplateFromPlan;

/// <summary>
/// Saves a new session template from an existing training plan's session. The caller must own
/// the source plan; the copied session's standalone exercises, workouts, exercises, sets,
/// formats and format configs are taken from the plan, without slots, supersets, goals and rep
/// ranges, which a session template does not hold.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="timeProvider">Injected system clock.</param>
/// <param name="linkAuthorizationService">Resolves link capabilities — authorship identifies the
/// source plan, the caller's live link to its client decides access.</param>
[RemovedCoachRole(AppRoles.Trainer, RemovedCoachRoleMode.Refuse)]
internal sealed class SaveSessionTemplateFromPlanEndpoint(
    IMongoContext mongo,
    TimeProvider timeProvider,
    IClientLinkAuthorizationService linkAuthorizationService)
    : Endpoint<SaveSessionTemplateFromPlanRequest, SessionTemplateDetailResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Post("/training/session-templates/from-plan");
        Roles(AppRoles.Trainer);
        Description(b => b.WithName(nameof(SaveSessionTemplateFromPlanEndpoint)));
        Summary(s =>
        {
            s.Summary = "Save session template from plan";
            s.Description = "Copies the addressed TrainingSession's standalone exercises, workouts, exercises, sets, formats and format configs into a new session template owned by the caller. Slots, superset groups, goals and rep range maximums are not copied. The plan and week/day/session must all resolve and the plan must belong to the caller.";
            s.Response<SessionTemplateDetailResponse>(StatusCodes.Status201Created, "Session template created from the plan session");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid request body");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
            s.Response<ProblemDetails>(StatusCodes.Status404NotFound, "Plan not found/not owned by the caller, or the week/day/session is not present");
            s.Response<ProblemDetails>(StatusCodes.Status409Conflict, "A Public session contains private exercises (SESSION_TEMPLATE_HAS_PRIVATE_CONTENT)");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(SaveSessionTemplateFromPlanRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);

        var sourceSession = await LoadSourceSessionOrRespondAsync(req, trainerId, ct);

        if (sourceSession is null)
        {
            return;
        }

        // TrainingSession.Format is nullable and its own doc comment says "Null when Format is
        // null or Standard" — an invariant the plan write path's own guard does not actually
        // enforce (UpdateTrainingPlanValidator's Null()/NotNull() rules both skip via When() when
        // Format is null), so a plan session with a null Format and a non-null FormatConfig is a
        // reachable, plan-valid state. Coalescing that null to Standard while copying FormatConfig
        // verbatim would persist a template SessionTemplateRuleSet rejects (OUT_OF_RANGE:
        // FormatConfig must be null for Standard) on every subsequent UpdateSessionTemplate call —
        // a permanent lockout on a template this same POST just returned 201 for (#892 review).
        // Deriving FormatConfig from the coalesced format, not the source session, closes it.
        var format = sourceSession.Format ?? WorkoutFormat.Standard;
        var formatConfig = format == WorkoutFormat.Standard ? null : sourceSession.FormatConfig;

        // Plan blocks carry no source workout, so only the exercises can be private.
        if (req.Visibility == LibraryVisibility.Public
            && await this.TryRefusePrivateContentAsync(
                mongo, sourceSession.Workouts, sourceSession.StandaloneExercises, [], ct))
        {
            return;
        }

        RemovePlanOnlyFields(sourceSession);

        var template = new SessionTemplate
        {
            ExternalId = Guid.NewGuid(),
            OwnerId = trainerId,
            Name = req.Name,
            Description = req.Description,
            // Plan notes have no backend cap; an over-long copy would fail every later template save.
            Notes = SessionTemplateRuleSet.NormalizeNotes(sourceSession.Notes, truncate: true),
            // TrainingSession carries no difficulty concept of its own — default to the enum's
            // CLR default (Beginner) rather than guess a value the source data doesn't have.
            // The trainer can edit it afterwards via UpdateSessionTemplate.
            Difficulty = default,
            ComputedDurationMinutes = SessionDurationEstimator.EstimateMinutes(
                format, formatConfig, sourceSession.Workouts, sourceSession.StandaloneExercises),
            Format = format,
            FormatConfig = formatConfig,
            Workouts = sourceSession.Workouts,
            StandaloneExercises = sourceSession.StandaloneExercises,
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

    /// <summary>
    /// Clears the exercise fields <see cref="SessionTemplateRuleSet"/> refuses. The loaded plan is
    /// only read and never saved, so it is safe to clear them in place.
    /// </summary>
    private static void RemovePlanOnlyFields(TrainingSession session)
    {
        foreach (var exercise in session.AllExercises)
        {
            exercise.Slots = null;
            exercise.SupersetGroup = null;
            exercise.Goal = null;

            foreach (var set in exercise.Sets)
            {
                set.RepsMax = null;
            }
        }
    }

    /// <summary>
    /// Resolves the source <see cref="TrainingSession"/> addressed by <paramref name="req"/>,
    /// checking plan ownership and week/day/session presence. Every failure — missing plan,
    /// unowned plan, denied collaboration, or an absent week/day/session — writes the identical
    /// shaped 404 via <see cref="SessionTemplateErrors.Denial"/> (#939), matching the
    /// <c>MealTemplates</c> sibling (<c>SaveMealTemplateFromPlanEndpoint</c>), which collapses its
    /// own equivalent chain onto one shared code the same way. <see cref="TrainingPlan"/> is not an
    /// <c>ILibraryDocument</c>, so <see cref="Domain.Extensions.LibraryDenialExtensions.SendLibraryNotFoundAsync"/>
    /// is used directly with this feature's own <see cref="LibraryDenial"/> rather than via the
    /// <c>Load*OrRespondAsync</c> helpers, which require one.
    /// </summary>
    private async Task<TrainingSession?> LoadSourceSessionOrRespondAsync(
        SaveSessionTemplateFromPlanRequest req, Guid trainerId, CancellationToken ct)
    {
        using var cursor = await mongo.TrainingPlans.FindAsync(
            Builders<TrainingPlan>.Filter.Eq(p => p.ExternalId, req.PlanId), cancellationToken: ct);
        var plan = await cursor.FirstOrDefaultAsync(ct);

        if (plan is null || plan.TrainerId != trainerId)
        {
            await this.SendLibraryNotFoundAsync(SessionTemplateErrors.Denial, ct);
            return null;
        }

        // Authorship is permanent; the collaboration is not. Require the caller's link to the
        // plan's client to still grant training access, routed through the same shaped 404 as an
        // unowned plan so a denial stays indistinguishable from a miss.
        // plan.ClientId is ApplicationUser.Id (#840) — the UserId-addressed overload.
        var capabilities = await linkAuthorizationService.GetCapabilitiesByClientUserIdAsync(
            trainerId, plan.ClientId, ct);

        if (capabilities is not { CanViewTrainingPlans: true })
        {
            await this.SendLibraryNotFoundAsync(SessionTemplateErrors.Denial, ct);
            return null;
        }

        var week = plan.Weeks.FirstOrDefault(w => w.WeekNumber == req.WeekNumber);
        var day = week?.Days.FirstOrDefault(d => d.DayOfWeek == req.DayOfWeek);
        var session = day?.Sessions.FirstOrDefault(s => s.SessionId == req.SessionId);

        if (session is null)
        {
            // #939: moved onto the same shared denial as the plan-resolution legs above, rather
            // than keeping the distinct TrainingSessionNotFound code — matching the MealTemplates
            // sibling, which does not distinguish "meal not found within an owned plan" from the
            // plan-resolution failures either.
            await this.SendLibraryNotFoundAsync(SessionTemplateErrors.Denial, ct);
            return null;
        }

        return session;
    }
}
