using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Infrastructure.Data.MongoDb;
using MongoDB.Driver;

namespace FormUp.Application.Infrastructure.Services;

/// <summary>
/// Detects personal records by comparing against previous best performances in MongoDB.
/// </summary>
public class PrDetectionService(IMongoContext mongo) : IPrDetectionService
{
    /// <inheritdoc />
    public async Task<List<string>> DetectAndMarkPRsAsync(SessionExecution execution, CancellationToken ct)
    {
        var prDescriptions = new List<string>();

        // Repeated blocks of one exercise share a running best, so a later block has to beat the earlier ones.
        foreach (var blocks in execution.Exercises.GroupBy(e => e.ExerciseExternalId))
        {
            // Get all previous completed session executions (that actually carry Performance
            // data — checkbox-only completions have no set-by-set history to compare against)
            // for this client and exercise.
            var filter = Builders<SessionExecution>.Filter.Eq(w => w.ClientId, execution.ClientId)
                         & Builders<SessionExecution>.Filter.Eq(w => w.Status, SessionExecutionStatus.Completed)
                         & Builders<SessionExecution>.Filter.Exists(w => w.Performance)
                         & Builders<SessionExecution>.Filter.Ne(w => w.ExternalId, execution.ExternalId);

            var cursor = await mongo.SessionExecutions.FindAsync(filter, cancellationToken: ct);
            var previousExecutions = await cursor.ToListAsync(ct);

            // Previous best: the heaviest set over every block of this exercise, then the most reps at that weight.
            var bestSet = previousExecutions
                .SelectMany(prev => prev.Exercises)
                .Where(e => e.ExerciseExternalId == blocks.Key)
                .SelectMany(e => e.Sets)
                .Where(s => s.CompletedAt.HasValue && s.WeightKg.HasValue)
                .OrderByDescending(s => s.WeightKg)
                .ThenByDescending(s => s.Reps)
                .FirstOrDefault();
            var bestWeight = bestSet?.WeightKg;
            var bestReps = bestSet?.Reps;

            // Check current sets for PRs — a set the client never completed cannot be a record.
            foreach (var (exercise, set) in blocks.SelectMany(
                         block => block.Sets.Where(s => s.CompletedAt.HasValue), (block, set) => (block, set)))
            {
                var isPR = false;

                if (set.WeightKg.HasValue)
                {
                    if (bestWeight is null || set.WeightKg.Value > bestWeight.Value)
                    {
                        isPR = true;
                    }
                    else if (set.WeightKg.Value == bestWeight && set.Reps.HasValue)
                    {
                        if (bestReps is null || set.Reps.Value > bestReps.Value)
                        {
                            isPR = true;
                        }
                    }
                }

                if (isPR)
                {
                    set.IsPR = true;
                    var weightStr = set.WeightKg.HasValue ? $"{set.WeightKg.Value} kg" : "";
                    var repsStr = set.Reps.HasValue ? $"× {set.Reps.Value}" : "";
                    prDescriptions.Add($"{exercise.ExerciseName}: {weightStr} {repsStr}".Trim());

                    // Update best for subsequent sets of the same exercise
                    if (set.WeightKg.HasValue)
                        bestWeight = set.WeightKg.Value;
                    if (set.Reps.HasValue)
                        bestReps = set.Reps.Value;
                }
            }
        }

        return prDescriptions;
    }
}
