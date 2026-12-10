using System.Security.Claims;
using System.Text.RegularExpressions;
using FastEndpoints;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Infrastructure.Data;
using FormUp.Application.Infrastructure.Data.MongoDb;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MongoDB.Bson;
using MongoDB.Driver;

namespace FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;

/// <summary>
/// Searches the workout library the calling trainer can read: their own workouts plus other
/// trainers' Public ones, with owner tab, format, body part, equipment, tag and name filters.
/// </summary>
/// <param name="mongo">MongoDB context.</param>
/// <param name="db">Relational context, used for owner names.</param>
public class ListWorkoutTemplatesEndpoint(IMongoContext mongo, IApplicationDbContext db)
    : Endpoint<ListWorkoutTemplatesRequest, ListWorkoutTemplatesResponse>
{
    /// <inheritdoc />
    public override void Configure()
    {
        Get("/training/workout-templates");
        Roles(AppRoles.Trainer);
        Summary(s =>
        {
            s.Summary = "Search workout templates";
            s.Description = "Returns one page of the caller's own workout templates and other trainers' Public ones, "
                + "narrowed by owner tab, format, body part, equipment, the caller's tags and a name search. "
                + "The total is sent in the X-Total-Count header. Session templates have their own search under /training/session-templates.";
            s.Response<ListWorkoutTemplatesResponse>(StatusCodes.Status200OK, "One page of workout templates");
            s.Response<ProblemDetails>(StatusCodes.Status400BadRequest, "Invalid paging or filter value");
            s.Response(StatusCodes.Status401Unauthorized, "Missing or invalid credentials");
        });
    }

    /// <inheritdoc />
    public override async Task HandleAsync(ListWorkoutTemplatesRequest req, CancellationToken ct)
    {
        var userId = User.FindFirstValue(AppClaims.UserId);

        if (userId is null)
        {
            await Send.UnauthorizedAsync(ct);
            return;
        }

        var trainerId = Guid.Parse(userId);
        var filter = await BuildFilterAsync(req, trainerId, ct);

        var total = await mongo.WorkoutTemplates.CountDocumentsAsync(filter, cancellationToken: ct);

        HttpContext.Response.Headers["X-Total-Count"] = total.ToString();

        using var cursor = await mongo.WorkoutTemplates.FindAsync(
            filter,
            new FindOptions<WorkoutTemplate>
            {
                Sort = Builders<WorkoutTemplate>.Sort.Ascending(t => t.Name).Ascending(t => t.Id),
                Collation = new Collation("en", strength: CollationStrength.Secondary),
                Skip = (req.Page - 1) * req.PageSize,
                Limit = req.PageSize
            },
            ct);

        var templates = await cursor.ToListAsync(ct);

        var exerciseTraits = await LoadExerciseTraitsAsync(templates, ct);
        var ownerNames = await LoadOwnerNamesAsync(templates, trainerId, ct);
        var tagsByWorkout = await TrainingTagLookup.GetTagsByWorkoutIdAsync(
            mongo, trainerId, templates.Select(t => t.ExternalId).ToList(), ct);

        await Send.OkAsync(new ListWorkoutTemplatesResponse
        {
            Items = templates
                .Select(t => ToItem(
                    t,
                    trainerId,
                    exerciseTraits,
                    ownerNames,
                    tagsByWorkout.GetValueOrDefault(t.ExternalId)))
                .ToList(),
            TotalCount = total,
            Page = req.Page,
            PageSize = req.PageSize
        }, ct);
    }

    private static WorkoutTemplateListItem ToItem(
        WorkoutTemplate template,
        Guid trainerId,
        Dictionary<Guid, ExerciseTraits> exerciseTraits,
        Dictionary<Guid, string> ownerNames,
        List<TrainingTagDto>? tags)
    {
        var copyTraits = template.ExerciseCopies
            .Select(copy => new ExerciseTraits
            {
                ExternalId = copy.CopyId,
                MainMuscles = copy.MainMuscles,
                Equipment = copy.Equipment
            })
            .ToDictionary(traits => traits.ExternalId);

        var traits = template.DefaultExercises
            .Select(e => exerciseTraits.GetValueOrDefault(e.ExerciseExternalId)
                ?? copyTraits.GetValueOrDefault(e.ExerciseExternalId))
            .OfType<ExerciseTraits>()
            .ToList();

        var isOwn = template.OwnerTrainerId == trainerId;

        return new WorkoutTemplateListItem
        {
            TemplateId = template.ExternalId,
            Name = template.Name,
            Format = template.DefaultFormat ?? WorkoutFormat.Standard,
            FormatConfig = template.DefaultFormatConfig,
            ExerciseCount = template.DefaultExercises.Count,
            TotalSetCount = template.DefaultExercises.Sum(e => e.Sets.Count),
            BodyParts = traits.SelectMany(t => t.MainMuscles).Distinct().ToList(),
            Equipment = traits.SelectMany(t => t.Equipment).Distinct().ToList(),
            Tags = tags ?? [],
            Visibility = template.Visibility,
            IsOwn = isOwn,
            OwnerName = isOwn ? null : ownerNames.GetValueOrDefault(template.OwnerTrainerId),
            NeedsAttention = isOwn && template.Attention.Count > 0,
            Version = template.Version,
            UpdatedAt = template.UpdatedAt
        };
    }

    /// <summary>
    /// Every filter runs in the database, so the count and the page are exact. A body part,
    /// equipment or tag that resolves to no ids matches nothing rather than skipping the filter.
    /// </summary>
    private async Task<FilterDefinition<WorkoutTemplate>> BuildFilterAsync(
        ListWorkoutTemplatesRequest req, Guid trainerId, CancellationToken ct)
    {
        var filterBuilder = Builders<WorkoutTemplate>.Filter;

        var filter = req.Owner switch
        {
            WorkoutOwnerTab.Mine => filterBuilder.Eq(t => t.OwnerTrainerId, trainerId),
            WorkoutOwnerTab.Public => filterBuilder.Eq(t => t.Visibility, LibraryVisibility.Public)
                & filterBuilder.Ne(t => t.OwnerTrainerId, trainerId),
            _ => WorkoutTemplateAccess.ReadableBy(trainerId)
        };

        if (!string.IsNullOrWhiteSpace(req.Query))
        {
            filter &= filterBuilder.Regex(t => t.Name, new BsonRegularExpression(Regex.Escape(req.Query.Trim()), "i"));
        }

        if (req.Formats.Count > 0)
        {
            var formatFilters = req.Formats.Distinct().Select(format => format == WorkoutFormat.Standard
                ? filterBuilder.Or(
                    filterBuilder.Eq(t => t.DefaultFormat, WorkoutFormat.Standard),
                    filterBuilder.Eq(t => t.DefaultFormat, null))
                : filterBuilder.Eq(t => t.DefaultFormat, format));

            filter &= filterBuilder.Or(formatFilters);
        }

        if (req.BodyParts.Count > 0)
        {
            var exerciseIds = await mongo.Exercises
                .Find(Builders<Exercise>.Filter.AnyIn(e => e.MainMuscles, req.BodyParts))
                .Project(e => e.ExternalId)
                .ToListAsync(ct);

            filter &= ContainsAnyExercise(exerciseIds)
                | Builders<WorkoutTemplate>.Filter.ElemMatch(
                    t => t.ExerciseCopies,
                    Builders<WorkoutExerciseCopy>.Filter.AnyIn(c => c.MainMuscles, req.BodyParts));
        }

        if (req.Equipment.Count > 0)
        {
            var exerciseIds = await mongo.Exercises
                .Find(Builders<Exercise>.Filter.AnyIn(e => e.Equipment, req.Equipment))
                .Project(e => e.ExternalId)
                .ToListAsync(ct);

            filter &= ContainsAnyExercise(exerciseIds)
                | Builders<WorkoutTemplate>.Filter.ElemMatch(
                    t => t.ExerciseCopies,
                    Builders<WorkoutExerciseCopy>.Filter.AnyIn(c => c.Equipment, req.Equipment));
        }

        if (req.TagIds.Count > 0)
        {
            var taggedWorkoutIds = await TrainingTagLookup.FindWorkoutIdsWithAnyTagAsync(
                mongo, trainerId, req.TagIds, ct);

            filter &= filterBuilder.In(t => t.ExternalId, taggedWorkoutIds);
        }

        return filter;
    }

    private static FilterDefinition<WorkoutTemplate> ContainsAnyExercise(List<Guid> exerciseIds) =>
        Builders<WorkoutTemplate>.Filter.ElemMatch(
            t => t.DefaultExercises,
            Builders<SessionExercise>.Filter.In(e => e.ExerciseExternalId, exerciseIds));

    /// <summary>
    /// One query for every exercise on the page, to derive the card's body parts and equipment.
    /// </summary>
    private async Task<Dictionary<Guid, ExerciseTraits>> LoadExerciseTraitsAsync(
        List<WorkoutTemplate> templates, CancellationToken ct)
    {
        var exerciseIds = templates
            .SelectMany(t => t.DefaultExercises)
            .Select(e => e.ExerciseExternalId)
            .Distinct()
            .ToList();

        if (exerciseIds.Count == 0)
        {
            return [];
        }

        var exercises = await mongo.Exercises
            .Find(Builders<Exercise>.Filter.In(e => e.ExternalId, exerciseIds))
            .Project(e => new ExerciseTraits
            {
                ExternalId = e.ExternalId,
                MainMuscles = e.MainMuscles,
                Equipment = e.Equipment
            })
            .ToListAsync(ct);

        return exercises.ToDictionary(e => e.ExternalId);
    }

    /// <summary>
    /// One query for the owner names of other trainers' templates on the page.
    /// </summary>
    private async Task<Dictionary<Guid, string>> LoadOwnerNamesAsync(
        List<WorkoutTemplate> templates, Guid trainerId, CancellationToken ct)
    {
        var ownerIds = templates
            .Select(t => t.OwnerTrainerId)
            .Where(ownerId => ownerId != trainerId)
            .Distinct()
            .ToList();

        if (ownerIds.Count == 0)
        {
            return [];
        }

        var owners = await db.Users
            .AsNoTracking()
            .Where(u => ownerIds.Contains(u.Id))
            .Select(u => new { u.Id, u.FirstName, u.LastName })
            .ToListAsync(ct);

        return owners.ToDictionary(u => u.Id, u => $"{u.FirstName} {u.LastName}".Trim());
    }

    private sealed class ExerciseTraits
    {
        public Guid ExternalId { get; init; }

        public List<MuscleGroup> MainMuscles { get; init; } = [];

        public List<ExerciseEquipment> Equipment { get; init; } = [];
    }
}
