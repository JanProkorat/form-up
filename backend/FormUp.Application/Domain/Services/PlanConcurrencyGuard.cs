using MongoDB.Driver;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Outcome of a <see cref="PlanConcurrencyGuard.ReplaceWithVersionGuardAsync{TDoc}"/> call.
/// </summary>
public enum PlanConcurrencyOutcome
{
    /// <summary>No document matched the lookup filter (not found or not owned by the caller).</summary>
    NotFound,

    /// <summary>The fetched document's version did not match the caller-supplied expected version.</summary>
    VersionConflict,

    /// <summary>
    /// A caller-supplied delegate — <c>authorize</c>, <c>mutate</c>, or <c>validate</c> — already
    /// wrote a response (e.g. an authorization 404, or a <c>SendProblemAsync</c> 409) and signalled
    /// the guard to stop before it reached the write. The caller must return immediately without
    /// sending any further response, and must not attach side effects specific to one of those
    /// delegates to this arm: it does not say which one denied.
    /// </summary>
    HandledByMutator,

    /// <summary>The version-gated <c>ReplaceOneAsync</c> matched zero documents (lost the concurrency race).</summary>
    ReplaceConflict,

    /// <summary>The mutation was applied and persisted successfully.</summary>
    Success
}

/// <summary>
/// Result of a <see cref="PlanConcurrencyGuard.ReplaceWithVersionGuardAsync{TDoc}"/> call.
/// </summary>
/// <typeparam name="TDoc">The Mongo document type being guarded.</typeparam>
public class PlanConcurrencyResult<TDoc>
{
    /// <summary>The outcome of the guarded replace attempt.</summary>
    public required PlanConcurrencyOutcome Outcome { get; init; }

    /// <summary>
    /// The mutated document, present only when <see cref="Outcome"/> is
    /// <see cref="PlanConcurrencyOutcome.Success"/>.
    /// </summary>
    public TDoc? Document { get; init; }
}

/// <summary>
/// Encapsulates the fetch-by-ExternalId + ownership check + Version check + mutate +
/// version-gated <c>ReplaceOneAsync</c> + conflict-on-zero-modified skeleton shared by the
/// NutritionPlans/TrainingPlans version-gated mutation endpoints (Update, Publish, Complete,
/// LinkQuestionnaire). This service owns only the fetch/version-check/replace sequencing —
/// endpoint-specific validation and field mutation stays in the caller-supplied
/// <c>mutate</c> delegate, and any work that must run only after a confirmed successful
/// replace (e.g. archiving sibling plans, releasing edit locks) stays in the endpoint, gated on
/// <see cref="PlanConcurrencyOutcome.Success"/>.
///
/// <para>
/// <b>Create and Delete are intentionally excluded (#659 / #695).</b> #659's original
/// six-pair enumeration (Create, Update, Publish, Delete, Complete, LinkQuestionnaire)
/// only migrated the four pairs that already implement this guard's version-gated
/// fetch-check-replace-409 skeleton. Create and Delete don't:
/// <list type="bullet">
/// <item><b>Create</b> (<c>CreateTrainingPlanEndpoint</c> / <c>CreatePlanEndpoint</c>)
/// uses <c>InsertOneAsync</c> with <c>Version = 1</c> on a brand-new document — there is
/// no existing row to fetch, no version to compare, and no 409 path to extract.</item>
/// <item><b>Delete</b> (<c>DeleteTrainingPlanEndpoint</c> / <c>DeletePlanEndpoint</c>)
/// is a <c>DeleteOneAsync</c> filtered on the version the endpoint itself just read; it takes
/// no caller-supplied version and has nothing to replace.</item>
/// </list>
/// This is the intended, permanent state: Create/Delete
/// stay as-is unless their own duplication independently clears the project's
/// rule-of-three for extraction (a decision for a fresh, narrowly-scoped issue, not a
/// re-opening of #659).
/// </para>
/// </summary>
public class PlanConcurrencyGuard
{
    /// <summary>
    /// Fetches a document via <paramref name="lookupFilter"/>, checks its version against
    /// <paramref name="expectedVersion"/>, applies <paramref name="mutate"/>, and persists the
    /// result via a version-gated <c>ReplaceOneAsync</c> using <paramref name="replaceFilter"/>.
    /// </summary>
    /// <param name="collection">The Mongo collection to read from and write to.</param>
    /// <param name="lookupFilter">Filter identifying the document by ExternalId and owner (e.g. NutritionistId/TrainerId).</param>
    /// <param name="replaceFilter">Filter identifying the document by ExternalId and the pre-mutation version, used for the optimistic-concurrency write.</param>
    /// <param name="expectedVersion">The version the caller expects the document to currently have.</param>
    /// <param name="getVersion">Reads the current version from a fetched document.</param>
    /// <param name="authorize">
    /// Per-document authorization, run immediately after the fetch and <b>before</b> the version
    /// comparison. Returns <c>false</c> — having already written its own denial — to stop the
    /// guard; <c>true</c> proceeds. It must run before the version check because otherwise a
    /// caller with no right to the document still gets a 409 for a version mismatch and a 404
    /// only for a document that does not exist, and that split is an existence oracle: it
    /// confirms the document is there and, by probing versions, reveals how often somebody else
    /// is editing it. Pass a delegate returning <c>true</c> only when the lookup filter alone is
    /// a complete authorization decision.
    /// </param>
    /// <param name="mutate">
    /// Endpoint-specific validation and mutation logic. Must mutate the document in place,
    /// including bumping its own version and updated-at fields. May throw to short-circuit
    /// (e.g. via FastEndpoints' <c>ThrowError</c>) — the exception propagates to the caller
    /// unchanged. For error paths that already write a response directly (e.g.
    /// <c>SendProblemAsync</c>) rather than throwing, the delegate must return <c>false</c> to
    /// signal the guard to stop before <c>ReplaceOneAsync</c>; returning <c>true</c> proceeds
    /// to the version-gated replace.
    /// </param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<PlanConcurrencyResult<TDoc>> ReplaceWithVersionGuardAsync<TDoc>(
        IMongoCollection<TDoc> collection,
        FilterDefinition<TDoc> lookupFilter,
        FilterDefinition<TDoc> replaceFilter,
        int expectedVersion,
        Func<TDoc, int> getVersion,
        Func<TDoc, CancellationToken, Task<bool>> authorize,
        Func<TDoc, CancellationToken, Task<bool>> mutate,
        CancellationToken ct)
    {
        var cursor = await collection.FindAsync(lookupFilter, cancellationToken: ct);
        var doc = await cursor.FirstOrDefaultAsync(ct);

        if (doc is null)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.NotFound };
        }

        // Before the version comparison, not after — see the authorize parameter's doc-comment.
        if (!await authorize(doc, ct))
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.HandledByMutator };
        }

        if (getVersion(doc) != expectedVersion)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.VersionConflict };
        }

        var shouldContinue = await mutate(doc, ct);

        if (!shouldContinue)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.HandledByMutator };
        }

        var result = await collection.ReplaceOneAsync(replaceFilter, doc, cancellationToken: ct);

        if (result.ModifiedCount == 0)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.ReplaceConflict };
        }

        return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.Success, Document = doc };
    }

    /// <summary>
    /// Fetches a document via <paramref name="lookupFilter"/>, runs <paramref name="validate"/>
    /// against it, and — if validation passes — persists a targeted <c>$set</c>/<c>$inc</c> via
    /// <c>FindOneAndUpdateAsync</c> using <paramref name="writeFilter"/> and
    /// <paramref name="arrayFilters"/>, returning the post-update document.
    /// </summary>
    /// <remarks>
    /// <para>
    /// Added for #839 (targeted publish-week <c>$set</c>) alongside
    /// <see cref="ReplaceWithVersionGuardAsync{TDoc}"/> — deliberately additive. Unlike the
    /// replace-based guard, this method does NOT compare a caller-supplied expected version: the
    /// caller is expected to fold the concurrency guard directly into <paramref name="writeFilter"/>
    /// (e.g. an <c>ElemMatch</c> on the specific array element being mutated) so that unrelated
    /// document-level changes never produce a false conflict, while a genuine race on the same
    /// targeted element still causes the write to match zero documents.
    /// </para>
    /// <para>
    /// This method's <see cref="PlanConcurrencyResult{TDoc}.Outcome"/> never returns
    /// <see cref="PlanConcurrencyOutcome.VersionConflict"/> — that enum value only applies to the
    /// version-gated replace path above.
    /// </para>
    /// </remarks>
    /// <param name="collection">The Mongo collection to read from and write to.</param>
    /// <param name="lookupFilter">Filter identifying the document by ExternalId and owner (e.g. NutritionistId/TrainerId).</param>
    /// <param name="authorize">
    /// Per-document authorization, run immediately after the fetch and before
    /// <paramref name="validate"/>. Returns <c>false</c> — having already written its own denial —
    /// to stop the guard. Required for the same reason as on the replace path above: on a
    /// security-critical seam, omitting the check must be a compile error rather than a silent
    /// bypass. This path has no version comparison, so there is no 409/404 oracle to close here;
    /// separating authorization from <paramref name="validate"/> is about the guarantee being
    /// uniform across both guard methods. Pass a delegate returning <c>true</c> only when the
    /// lookup filter alone is a complete authorization decision.
    /// </param>
    /// <param name="validate">
    /// Endpoint-specific validation logic, run against the freshly fetched document. Must NOT
    /// mutate the document — the actual mutation happens server-side via the targeted update. May
    /// throw to short-circuit (e.g. via FastEndpoints' <c>ThrowError</c>) — the exception
    /// propagates to the caller unchanged. For error paths that already write a response directly
    /// rather than throwing, the delegate must return <c>false</c> to signal the guard to stop
    /// before the write; returning <c>true</c> proceeds to <c>FindOneAndUpdateAsync</c>.
    /// </param>
    /// <param name="writeFilter">
    /// Filter identifying the document AND gating the concurrency-sensitive element (e.g.
    /// ExternalId + owner + an <c>ElemMatch</c> requiring the target array element still be in
    /// its expected pre-mutation state). Zero matches here means a genuine concurrency conflict.
    /// </param>
    /// <param name="update">The targeted <c>$set</c>/<c>$inc</c> update definition.</param>
    /// <param name="arrayFilters">
    /// Array filters identifying which array element(s) the positional <c>$[identifier]</c> tokens
    /// in <paramref name="update"/> refer to.
    /// </param>
    /// <param name="ct">Cancellation token.</param>
    public async Task<PlanConcurrencyResult<TDoc>> UpdateWithArrayFilterGuardAsync<TDoc>(
        IMongoCollection<TDoc> collection,
        FilterDefinition<TDoc> lookupFilter,
        Func<TDoc, CancellationToken, Task<bool>> authorize,
        Func<TDoc, CancellationToken, Task<bool>> validate,
        FilterDefinition<TDoc> writeFilter,
        UpdateDefinition<TDoc> update,
        IEnumerable<ArrayFilterDefinition> arrayFilters,
        CancellationToken ct)
    {
        var cursor = await collection.FindAsync(lookupFilter, cancellationToken: ct);
        var doc = await cursor.FirstOrDefaultAsync(ct);

        if (doc is null)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.NotFound };
        }

        if (!await authorize(doc, ct))
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.HandledByMutator };
        }

        var shouldContinue = await validate(doc, ct);

        if (!shouldContinue)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.HandledByMutator };
        }

        var options = new FindOneAndUpdateOptions<TDoc>
        {
            ReturnDocument = ReturnDocument.After,
            ArrayFilters = arrayFilters?.ToList()
        };

        var updated = await collection.FindOneAndUpdateAsync(writeFilter, update, options, ct);

        if (updated is null)
        {
            return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.ReplaceConflict };
        }

        return new PlanConcurrencyResult<TDoc> { Outcome = PlanConcurrencyOutcome.Success, Document = updated };
    }
}
