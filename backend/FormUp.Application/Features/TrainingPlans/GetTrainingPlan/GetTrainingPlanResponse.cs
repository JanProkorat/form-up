using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.SessionExecutions.Shared;

namespace FormUp.Application.Features.TrainingPlans.GetTrainingPlan;

/// <summary>
/// Per-workout finished state for a training session.
/// A workout is "finished" when the client has completed it via either the WorkoutLog path
/// (session-level completion) or the TrainingCompletion path (home-checkbox / workout-complete).
/// </summary>
public class WorkoutFinishedStateDto
{
    /// <summary>
    /// The <see cref="TrainingWorkout.WorkoutId"/> this finished state belongs to.
    /// </summary>
    public Guid WorkoutId { get; set; }

    /// <summary>
    /// Whether this workout is finished.
    /// True when a completed WorkoutLog exists for the session (all workouts done),
    /// or when the TrainingCompletion document shows this workout as complete.
    /// </summary>
    public bool IsFinished { get; set; }
}

/// <summary>
/// Per-session live-lock state projected into the trainer read model.
/// A session with no active lock document reports <c>Stable</c> with a null holder.
/// </summary>
public class SessionLockStateDto
{
    /// <summary>
    /// The <see cref="TrainingSession.SessionId"/> this lock state belongs to.
    /// </summary>
    public Guid SessionId { get; set; }

    /// <summary>
    /// Current lock state of this session.
    /// Possible values: "Stable" (no active lock) or "Live" (client has an in-progress workout lock).
    /// Populated via a batch <c>GetStateAsync</c> call on the session lock service.
    /// </summary>
    public string LockState { get; set; } = "Stable";

    /// <summary>
    /// Who currently holds the lock, if any.
    /// "Client", or null when the session is Stable.
    /// </summary>
    public string? LockHolder { get; set; }
}

/// <summary>
/// Whether the coach may still change one session, and why not.
/// </summary>
public class TrainingSessionLockDto
{
    /// <summary>The <see cref="TrainingSession.SessionId"/>.</summary>
    public Guid SessionId { get; set; }

    /// <summary>Week the session sits in.</summary>
    public int WeekNumber { get; set; }

    /// <summary>Day of the week (1 = Monday).</summary>
    public int DayOfWeek { get; set; }

    /// <summary>Calendar date of the slot; null when the plan has no start date.</summary>
    public DateOnly? Date { get; set; }

    /// <summary>Whether the coach may not edit, move or remove the session.</summary>
    public bool IsLocked { get; set; }

    /// <summary>Why the session is locked, or Open.</summary>
    public SessionEditLockState LockState { get; set; }

    /// <summary>Maps a resolver verdict.</summary>
    public static TrainingSessionLockDto FromLock(TrainingSessionLock sessionLock) => new()
    {
        SessionId = sessionLock.Session.SessionId,
        WeekNumber = sessionLock.WeekNumber,
        DayOfWeek = sessionLock.DayOfWeek,
        Date = sessionLock.Date,
        IsLocked = sessionLock.IsLocked,
        LockState = sessionLock.State
    };
}

/// <summary>
/// Per-set execution data returned by the trainer endpoint.
/// Lets the web layer derive completed / skipped / not-yet-reached states
/// without storing those as flags on the document.
/// </summary>
/// <remarks>
/// Disambiguation rule (derived, never stored):
/// <list type="bullet">
///   <item><description>
///     <b>completed</b> — set number is present in <see cref="CompletedSetsByExercise"/> (meaning
///     the corresponding <see cref="WorkoutSet.CompletedAt"/> was non-null in the <see cref="SessionExecution"/>).
///   </description></item>
///   <item><description>
///     <b>skipped</b> — set number is absent <em>and</em> <see cref="IsSessionFinished"/> is <c>true</c>.
///   </description></item>
///   <item><description>
///     <b>not-yet-reached</b> — set number is absent <em>and</em> <see cref="IsSessionFinished"/> is <c>false</c>
///     (or there is no <see cref="SessionExecutionDto"/> row for this session at all).
///   </description></item>
/// </list>
/// </remarks>
public class SessionExecutionDto
{
    /// <summary>
    /// The <see cref="TrainingSession.SessionId"/> this execution belongs to.
    /// </summary>
    public Guid SessionId { get; set; }

    /// <summary>
    /// Whether the workout was finalised by the client (<see cref="SessionExecution.Status"/> was Completed).
    /// </summary>
    public bool IsSessionFinished { get; set; }

    /// <summary>
    /// Per-exercise map of which set numbers were completed (i.e. had a non-null
    /// <see cref="WorkoutSet.CompletedAt"/>). Key = ExerciseExternalId; value = sorted list
    /// of 1-based set numbers that were stamped as complete in the <see cref="SessionExecution"/>.
    /// An absent key means no sets for that exercise were logged.
    /// An empty list should not occur but is treated identically to an absent key.
    /// <para>
    /// <b>Deprecated in favour of <see cref="CompletedSetsByWorkoutAndExercise"/>.</b>
    /// Retained for backward compatibility. When a multi-workout log has the same exercise
    /// in two workouts, only the last-encountered workout's data appears here — use the
    /// workout-aware map for reliable results.
    /// </para>
    /// </summary>
    public Dictionary<Guid, List<int>> CompletedSetsByExercise { get; set; } = new();

    /// <summary>
    /// Workout-aware completed sets map. Key = (WorkoutId, ExerciseExternalId) encoded as
    /// the string <c>"{workoutId}:{exerciseId}"</c>; value = sorted list of completed set numbers.
    /// Use this in preference to <see cref="CompletedSetsByExercise"/> when workout context
    /// is available (i.e. when the plan has multi-workout sessions).
    /// </summary>
    public Dictionary<string, List<int>> CompletedSetsByWorkoutAndExercise { get; set; } = new();

    /// <summary>
    /// Per-exercise map of per-set actual values, snapshot-planned values, and isModified flags.
    /// Key = ExerciseExternalId; value = list of <see cref="LoggedSetDto"/> (one per logged set).
    /// An absent key means no sets for that exercise were logged.
    /// The web layer uses this together with <see cref="CompletedSetsByExercise"/> to render
    /// the actual-vs-planned comparison and the upraveno (modified) indicator per set.
    /// <para>
    /// <b>Deprecated in favour of <see cref="LoggedSetsByWorkoutAndExercise"/>.</b>
    /// Retained for backward compatibility. When a multi-workout log has the same exercise
    /// in two workouts, only the last-encountered workout's data appears here.
    /// </para>
    /// </summary>
    public Dictionary<Guid, List<LoggedSetDto>> LoggedSetsByExercise { get; set; } = new();

    /// <summary>
    /// Workout-aware logged sets map. Key = (WorkoutId, ExerciseExternalId) encoded as
    /// the string <c>"{workoutId}:{exerciseId}"</c>; value = list of <see cref="LoggedSetDto"/>.
    /// Use this in preference to <see cref="LoggedSetsByExercise"/> for multi-workout sessions.
    /// </summary>
    public Dictionary<string, List<LoggedSetDto>> LoggedSetsByWorkoutAndExercise { get; set; } = new();

    /// <summary>
    /// Completed set numbers per planned exercise. Key = <see cref="SessionExercise.ExerciseId"/>, so two blocks of
    /// the same exercise in one workout stay apart.
    /// </summary>
    public Dictionary<Guid, List<int>> CompletedSetsByExerciseInstance { get; set; } = new();

    /// <summary>
    /// Logged sets per planned exercise. Key = <see cref="SessionExercise.ExerciseId"/>, so two blocks of the same
    /// exercise in one workout stay apart.
    /// </summary>
    public Dictionary<Guid, List<LoggedSetDto>> LoggedSetsByExerciseInstance { get; set; } = new();

    /// <summary>
    /// True when at least one set in any exercise under this session has IsModified == true.
    /// The web layer uses this to show the upraveno badge at the session-header level.
    /// Always false when the session has no WorkoutLog (or all logs are legacy without snapshots).
    /// </summary>
    public bool HasModifications { get; set; }

    /// <summary>Null when the client has recorded nothing; the result fields below are then empty too.</summary>
    public SessionResultStatus? Status { get; set; }

    /// <summary>The client's local day the work is recorded on.</summary>
    public DateOnly? CompletedDate { get; set; }

    /// <summary><see cref="SessionExercise.ExerciseId"/> of every exercise the client did.</summary>
    public List<Guid> DoneExerciseInstanceIds { get; set; } = [];

    /// <summary>Number of exercises the client did.</summary>
    public int? DoneExerciseCount { get; set; }

    /// <summary>Number of exercises in the session.</summary>
    public int? TotalExerciseCount { get; set; }

    /// <summary>Scores of timed workouts.</summary>
    public List<SessionWorkoutResultDto> WorkoutResults { get; set; } = [];

    /// <summary>The client's mood rating (1-5).</summary>
    public int? Mood { get; set; }

    /// <summary>The client's note on the workout.</summary>
    public string? Notes { get; set; }

    /// <summary>Minutes from start to completion, when both are known.</summary>
    public int? DurationMinutes { get; set; }

    /// <summary>Completion or last activity instant (UTC); null when no real time is known.</summary>
    public DateTime? CompletedAt { get; set; }

    /// <summary>
    /// Per-workout finished state for all workouts in this session.
    /// Populated by the endpoint from both WorkoutLog and TrainingCompletion signals.
    /// A workout is finished when <see cref="IsSessionFinished"/> is true (session-level completion
    /// implies every workout is done), OR when the TrainingCompletion document records that specific
    /// workout as complete.
    /// Empty for sessions with no completion data.
    /// The web layer uses this to render the finished label and disable editing on completed workouts
    /// independently of the session-level finished state.
    /// </summary>
    public List<WorkoutFinishedStateDto> FinishedWorkouts { get; set; } = [];
}

/// <summary>
/// Per-(date, sessionId) completion record for the plan's client.
/// One entry per (clientId, date, sessionId) tuple. Surfaces which
/// exercises have already been marked complete so the trainer editor
/// can lock the corresponding fields.
/// </summary>
public class TrainingPlanCompletionDto
{
    public DateOnly Date { get; set; }
    public Guid SessionId { get; set; }

    /// <summary>
    /// Flat list of completed exercise external IDs for this session on this date.
    /// <para>
    /// <b>Deprecated.</b> Use <see cref="CompletedExerciseIdsByWorkout"/> for workout-aware tracking.
    /// Retained for backward compatibility.
    /// </para>
    /// </summary>
    public List<Guid> CompletedExerciseIds { get; set; } = [];

    /// <summary>
    /// Workout-aware completed exercise IDs. Key = WorkoutId, value = list of completed
    /// ExerciseExternalIds within that workout. Populated via read-time backfill so legacy
    /// completion documents are transparently migrated.
    /// </summary>
    public Dictionary<Guid, List<Guid>> CompletedExerciseIdsByWorkout { get; set; } = new();

    /// <summary>
    /// Completed exercise INSTANCE ids for this session/date, raw
    /// <see cref="SessionExercise.ExerciseId"/> values. Unlike <see cref="CompletedExerciseIds"/>
    /// and <see cref="CompletedExerciseIdsByWorkout"/> (both keyed on the catalog
    /// <see cref="SessionExercise.ExerciseExternalId"/>), this field lets a client (the trainer
    /// web editor) lock a specific placement of an exercise when the same catalog exercise
    /// appears twice in one session — standalone AND nested, or nested twice — including a
    /// standalone-only session, which the catalog-keyed fields above cannot express at all (#884).
    /// <para>
    /// Mirrors <see cref="FormUp.Application.Features.ClientTraining.GetTodaySession.GetTodaySessionResponse.CompletedExerciseInstanceIdsBySession"/>
    /// (#877) both in shape and in the union rule below — read that type's remarks
    /// (<c>GetTodaySessionResponse.cs:161-198</c>) for the full rationale; this field applies the
    /// same rule to a single (session, date) completion record instead of a session-keyed
    /// dictionary, because <see cref="TrainingPlanCompletionDto"/> is already one entry per
    /// completion.
    /// </para>
    /// <para>
    /// <b>Union of two sources — read this before consuming the field.</b>
    /// </para>
    /// <list type="number">
    /// <item>Every id in the underlying <c>SessionExecution.CompletedExerciseInstanceIds</c>,
    /// carried verbatim — these already identify a single placement, and are carried through
    /// even when the session lookup below misses (a completion whose SessionId is not part of
    /// this plan projects cleanly with empty catalog-keyed fields rather than throwing).</item>
    /// <item><b>Performance-derived completion, fanned out to every sibling instance sharing the
    /// same catalog id.</b> The live-training-assistant path carries only
    /// <see cref="WorkoutExercise.ExerciseExternalId"/> — no instance id — so a fully-logged
    /// catalog exercise cannot be attributed to one specific placement. Concretely: if a session
    /// holds catalog exercise X both standalone and nested, and the client fully logs X via the
    /// live-training assistant, BOTH instance ids appear here — the write path cannot distinguish
    /// which placement was actually performed, so both are reported complete rather than neither.
    /// This is deliberate: over-locking is the fail-safe direction for a trainer editor (the
    /// alternative — reporting neither — would render a live-training-assistant-finished session
    /// with no locks at all, the exact failure mode #877 rejected).</item>
    /// </list>
    /// <para>
    /// Empty list (never null) when no exercise instance has been completed for this session/date.
    /// Additive alongside <see cref="CompletedExerciseIds"/> and
    /// <see cref="CompletedExerciseIdsByWorkout"/>, which keep their existing catalog-keyed
    /// semantics unchanged.
    /// </para>
    /// </summary>
    public List<Guid> CompletedExerciseInstanceIds { get; set; } = [];

    public List<Guid> CompletedWorkoutIds { get; set; } = [];
    public int Version { get; set; }
}

/// <summary>
/// Detailed training plan response including all weeks, sessions, exercises, and sets.
/// </summary>
public class GetTrainingPlanResponse
{
    /// <summary>
    /// Plan's public identifier.
    /// </summary>
    public Guid PlanId { get; set; }

    /// <summary>
    /// The client's <c>ClientProfile.PublicId</c> — the client-facing identifier consumed by
    /// web/mobile to build routes like <c>/trainer/clients/{{clientId}}/...</c>. NOT the
    /// internal Mongo storage key (<c>ApplicationUser.Id</c> since #840) — see
    /// <see cref="FromDocument"/>.
    /// </summary>
    public Guid ClientId { get; set; }

    /// <summary>
    /// Trainer's public user identifier.
    /// </summary>
    public Guid TrainerId { get; set; }

    /// <summary>
    /// Display name of the plan.
    /// </summary>
    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// Optional plan description.
    /// </summary>
    public string? Description { get; set; }

    /// <summary>
    /// Current plan status as string (Draft, Active, Archived).
    /// </summary>
    public string Status { get; set; } = string.Empty;

    /// <summary>
    /// All weeks in the plan with their sessions, exercises, and sets.
    /// </summary>
    public List<TrainingWeek> Weeks { get; set; } = [];

    /// <summary>
    /// Optimistic concurrency version.
    /// </summary>
    public int Version { get; set; }

    /// <summary>
    /// When the plan was created.
    /// </summary>
    public DateTime DateCreated { get; set; }

    /// <summary>
    /// When the plan was last updated.
    /// </summary>
    public DateTime? DateUpdated { get; set; }

    /// <summary>
    /// The Monday when Week 1 begins, if set.
    /// </summary>
    public DateTime? StartDate { get; set; }

    /// <summary>
    /// When this plan was marked as completed, if applicable.
    /// </summary>
    public DateTime? DateCompleted { get; set; }

    /// <summary>
    /// Linked questionnaire response (cross-DB reference to PostgreSQL QuestionnaireResponse.PublicId).
    /// Null if no questionnaire is linked to this plan.
    /// </summary>
    public Guid? QuestionnaireResponseId { get; set; }

    /// <summary>
    /// All completion records for the plan's client, sorted by (Date asc, SessionId asc).
    /// Populated by the endpoint after loading the plan; the client side should filter
    /// to dates that fall within the plan's active weeks.
    /// </summary>
    public List<TrainingPlanCompletionDto> Completions { get; set; } = [];

    /// <summary>
    /// Per-session workout-log execution data for the plan's client.
    /// One entry per session that has at least one <see cref="SessionExecution"/> record.
    /// Sessions with no log entry are absent (equivalent to all sets being not-yet-reached).
    /// The web layer uses this together with <see cref="Completions"/> to render per-set,
    /// per-exercise, and per-session completed/skipped/unreached state indicators.
    /// </summary>
    public List<SessionExecutionDto> SessionExecutions { get; set; } = [];

    /// <summary>
    /// Sessions the client is training right now; a session absent from this list is <c>Stable</c>.
    /// SignalR events update this state while the page is open.
    /// </summary>
    public List<SessionLockStateDto> SessionLockStates { get; set; } = [];

    /// <summary>
    /// Today in the client's time zone. Filled by the GET only; null on save and publish responses.
    /// </summary>
    public DateOnly? ClientToday { get; set; }

    /// <summary>
    /// One lock verdict per session. Filled by the GET only; empty on save and publish responses.
    /// </summary>
    public List<TrainingSessionLockDto> SessionLocks { get; set; } = [];

    /// <summary>
    /// Primary fitness goal of this plan period, if set.
    /// </summary>
    public PrimaryGoal? Goal { get; set; }

    /// <summary>
    /// Target body weight in kilograms for this plan period, if set.
    /// </summary>
    public decimal? TargetWeightKg { get; set; }

    /// <summary>
    /// Public id of the training plan template this plan was created from, if any.
    /// </summary>
    public Guid? SourceTemplateId { get; set; }

    /// <summary>
    /// Difficulty level of the plan, if set.
    /// </summary>
    public ExerciseDifficulty? Difficulty { get; set; }

    /// <summary>
    /// Weekdays (1 = Monday … 7 = Sunday) the client is meant to train on. Empty when never set.
    /// </summary>
    public List<int> TrainingDays { get; set; } = [];

    /// <summary>
    /// Main muscles of every catalog exercise used in the plan, keyed by the exercise's public id.
    /// </summary>
    public Dictionary<Guid, List<MuscleGroup>> ExerciseBodyParts { get; set; } = [];

    /// <summary>
    /// Maps a <see cref="TrainingPlan"/> document to a detailed response DTO.
    /// </summary>
    /// <param name="plan">The training plan document.</param>
    /// <param name="clientPublicId">
    /// The client's <c>ClientProfile.PublicId</c> to expose as <see cref="ClientId"/> —
    /// NOT <paramref name="plan"/>.ClientId directly, which is the internal
    /// <c>ApplicationUser.Id</c> storage key since #840. Callers resolve this via
    /// <see cref="FormUp.Application.Domain.Extensions.ClientProfileLookupExtensions.ResolveClientPublicIdAsync"/>
    /// (or the batch variant for list endpoints) before calling this factory.
    /// </param>
    /// <param name="exerciseBodyParts">
    /// Main muscles per exercise, from <see cref="Domain.Services.ExerciseBodyPartsLoader"/>.
    /// </param>
    public static GetTrainingPlanResponse FromDocument(
        TrainingPlan plan, Guid clientPublicId, Dictionary<Guid, List<MuscleGroup>> exerciseBodyParts)
    {
        return new GetTrainingPlanResponse
        {
            PlanId = plan.ExternalId,
            ClientId = clientPublicId,
            TrainerId = plan.TrainerId,
            Name = plan.Name,
            Description = plan.Description,
            Status = plan.Status.ToString(),
            Weeks = plan.Weeks,
            Version = plan.Version,
            DateCreated = plan.DateCreated,
            DateUpdated = plan.DateUpdated,
            StartDate = plan.StartDate,
            DateCompleted = plan.DateCompleted,
            QuestionnaireResponseId = plan.QuestionnaireResponseId,
            Goal = plan.Goal,
            TargetWeightKg = plan.TargetWeightKg,
            SourceTemplateId = plan.SourceTemplateId,
            Difficulty = plan.Difficulty,
            TrainingDays = plan.TrainingDays,
            ExerciseBodyParts = exerciseBodyParts
        };
    }
}
