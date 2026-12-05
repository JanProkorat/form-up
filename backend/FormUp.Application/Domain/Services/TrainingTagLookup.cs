using FormUp.Application.Domain.Documents;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Shared read path for coach-private training tags, used by every Exercises and TrainingTags
/// action that shows or filters on tags. Every read is scoped by <c>OwnerUserId == callerUserId</c>.
/// </summary>
public static class TrainingTagLookup
{
    /// <summary>
    /// Loads the tags the caller owns among <paramref name="tagIds"/>. The result is shorter than
    /// the (distinct) input when any id is unknown or owned by another coach.
    /// </summary>
    public static async Task<List<TrainingTag>> FindOwnedTagsAsync(
        IMongoContext mongo, Guid callerUserId, IReadOnlyCollection<Guid> tagIds, CancellationToken ct)
    {
        if (tagIds.Count == 0)
        {
            return [];
        }

        return await mongo.TrainingTags
            .Find(t => t.OwnerUserId == callerUserId && tagIds.Contains(t.ExternalId))
            .ToListAsync(ct);
    }

    /// <summary>
    /// Resolves the exercise ids the caller has assigned ANY of the supplied tags to. An empty
    /// list means "zero results", not "skip the filter".
    /// </summary>
    public static async Task<List<Guid>> FindExerciseIdsWithAnyTagAsync(
        IMongoContext mongo, Guid callerUserId, IReadOnlyCollection<Guid> tagIds, CancellationToken ct)
    {
        var filter = Builders<TrainingTagAssignment>.Filter.Eq(a => a.OwnerUserId, callerUserId)
            & Builders<TrainingTagAssignment>.Filter.AnyIn(a => a.TagIds, tagIds);

        var assignments = await mongo.TrainingTagAssignments.Find(filter).ToListAsync(ct);

        return assignments.Select(a => a.ExerciseExternalId).Distinct().ToList();
    }

    /// <summary>
    /// Resolves the workout ids the caller has assigned ANY of the supplied tags to. An empty
    /// list means "zero results", not "skip the filter".
    /// </summary>
    public static async Task<List<Guid>> FindWorkoutIdsWithAnyTagAsync(
        IMongoContext mongo, Guid callerUserId, IReadOnlyCollection<Guid> tagIds, CancellationToken ct)
    {
        var filter = Builders<WorkoutTagAssignment>.Filter.Eq(a => a.OwnerUserId, callerUserId)
            & Builders<WorkoutTagAssignment>.Filter.AnyIn(a => a.TagIds, tagIds);

        var assignments = await mongo.WorkoutTagAssignments.Find(filter).ToListAsync(ct);

        return assignments.Select(a => a.WorkoutExternalId).Distinct().ToList();
    }

    /// <summary>
    /// Resolves the tag chips for a page of workouts in two queries: the caller's own
    /// assignments, then the owned tags they reference. A workout with no assignment is absent
    /// from the result — callers default to an empty list.
    /// </summary>
    public static async Task<Dictionary<Guid, List<TrainingTagDto>>> GetTagsByWorkoutIdAsync(
        IMongoContext mongo, Guid callerUserId, IReadOnlyCollection<Guid> workoutIds, CancellationToken ct)
    {
        if (workoutIds.Count == 0)
        {
            return [];
        }

        var assignmentFilter = Builders<WorkoutTagAssignment>.Filter.Eq(a => a.OwnerUserId, callerUserId)
            & Builders<WorkoutTagAssignment>.Filter.In(a => a.WorkoutExternalId, workoutIds);

        var assignments = await mongo.WorkoutTagAssignments.Find(assignmentFilter).ToListAsync(ct);

        if (assignments.Count == 0)
        {
            return [];
        }

        var referencedTagIds = assignments.SelectMany(a => a.TagIds).Distinct().ToList();

        var tagFilter = Builders<TrainingTag>.Filter.Eq(t => t.OwnerUserId, callerUserId)
            & Builders<TrainingTag>.Filter.In(t => t.ExternalId, referencedTagIds);

        var tagsByExternalId = (await mongo.TrainingTags.Find(tagFilter).ToListAsync(ct))
            .ToDictionary(t => t.ExternalId);

        return assignments.ToDictionary(
            a => a.WorkoutExternalId,
            a => a.TagIds
                .Where(tagsByExternalId.ContainsKey)
                .Select(id => TrainingTagDto.FromDocument(tagsByExternalId[id]))
                .OrderBy(dto => dto.Name, StringComparer.OrdinalIgnoreCase)
                .ToList());
    }

    /// <summary>
    /// Resolves the tag chips for a page of exercises in two queries: the caller's own
    /// assignments, then the owned tags they reference. An exercise with no assignment is absent
    /// from the result — callers default to an empty list.
    /// </summary>
    public static async Task<Dictionary<Guid, List<TrainingTagDto>>> GetTagsByExerciseIdAsync(
        IMongoContext mongo, Guid callerUserId, IReadOnlyCollection<Guid> exerciseIds, CancellationToken ct)
    {
        if (exerciseIds.Count == 0)
        {
            return [];
        }

        var assignmentFilter = Builders<TrainingTagAssignment>.Filter.Eq(a => a.OwnerUserId, callerUserId)
            & Builders<TrainingTagAssignment>.Filter.In(a => a.ExerciseExternalId, exerciseIds);

        var assignments = await mongo.TrainingTagAssignments.Find(assignmentFilter).ToListAsync(ct);

        if (assignments.Count == 0)
        {
            return [];
        }

        var referencedTagIds = assignments.SelectMany(a => a.TagIds).Distinct().ToList();

        var tagFilter = Builders<TrainingTag>.Filter.Eq(t => t.OwnerUserId, callerUserId)
            & Builders<TrainingTag>.Filter.In(t => t.ExternalId, referencedTagIds);

        var tagsByExternalId = (await mongo.TrainingTags.Find(tagFilter).ToListAsync(ct))
            .ToDictionary(t => t.ExternalId);

        return assignments.ToDictionary(
            a => a.ExerciseExternalId,
            a => a.TagIds
                .Where(tagsByExternalId.ContainsKey)
                .Select(id => TrainingTagDto.FromDocument(tagsByExternalId[id]))
                .OrderBy(dto => dto.Name, StringComparer.OrdinalIgnoreCase)
                .ToList());
    }
}
