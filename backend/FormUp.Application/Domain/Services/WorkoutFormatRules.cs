using System.Linq.Expressions;
using FluentValidation;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;

namespace FormUp.Application.Domain.Services;

/// <summary>
/// Format-specific workout rules: EMOM/Tabata slots, supersets, rep ranges and rest defaults.
/// Shared by the workout template, plan template and training plan update validators. Cross-exercise rules are
/// whole-object <c>Must</c> with a pinned name, like <c>TrainingContentRuleSet.ApplyFormatConfigRules</c>.
/// </summary>
public static class WorkoutFormatRules
{
    /// <summary>Highest accepted rest default in seconds.</summary>
    private const int MaxRestSeconds = 600;

    /// <summary>Longest accepted Tabata goal, after trimming.</summary>
    private const int MaxGoalLength = 60;

    /// <summary>Most slots one exercise may list.</summary>
    private const int MaxSlotsPerExercise = 100;

    /// <summary>
    /// Adds the workout-level rules: rest defaults, slots and superset groups.
    /// </summary>
    public static void Apply<T>(
        AbstractValidator<T> validator,
        Func<T, WorkoutFormat?> formatSelector,
        Func<T, WodConfig?> configSelector,
        Func<T, int?> restBetweenSetsSelector,
        Func<T, int?> restBetweenExercisesSelector,
        Func<T, IEnumerable<WorkoutFormatExercise>> exercisesSelector)
    {
        static bool IsStandard(WorkoutFormat? format) => format is null or WorkoutFormat.Standard;
        static bool IsSlotted(WorkoutFormat? format) => format is WorkoutFormat.EMOM or WorkoutFormat.Tabata;

        validator.RuleFor(x => x)
            .Must(x => restBetweenSetsSelector(x) is >= 0 and <= MaxRestSeconds)
            .When(x => restBetweenSetsSelector(x).HasValue)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("RestBetweenSetsSeconds")
            .WithMessage("RestBetweenSetsSeconds must be between 0 and 600.");

        validator.RuleFor(x => x)
            .Must(x => restBetweenExercisesSelector(x) is >= 0 and <= MaxRestSeconds)
            .When(x => restBetweenExercisesSelector(x).HasValue)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("RestBetweenExercisesSeconds")
            .WithMessage("RestBetweenExercisesSeconds must be between 0 and 600.");

        validator.RuleFor(x => x)
            .Must(x => !restBetweenSetsSelector(x).HasValue && !restBetweenExercisesSelector(x).HasValue)
            .When(x => !IsStandard(formatSelector(x)))
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("RestBetweenSetsSeconds")
            .WithMessage("Rest defaults are only allowed for Standard workouts.");

        // Standard with two or more rounds is a circuit: rest between rounds replaces rest between
        // sets, and each exercise has one target per round.
        validator.RuleFor(x => x)
            .Must(x => !restBetweenSetsSelector(x).HasValue)
            .When(x => IsStandard(formatSelector(x)) && configSelector(x)?.TotalRounds is >= 2)
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("RestBetweenSetsSeconds")
            .WithMessage("RestBetweenSetsSeconds is not allowed for a circuit (two or more rounds).");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.SetCount <= 1))
            .When(x => IsStandard(formatSelector(x)) && configSelector(x)?.TotalRounds is >= 2)
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("Sets")
            .WithMessage("A circuit (two or more rounds) allows one set per exercise.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.Slots is not { Count: > 0 }))
            .When(x => !IsSlotted(formatSelector(x)))
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("Slots")
            .WithMessage("Slots are only allowed for EMOM and Tabata workouts.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.Slots is not { Count: > 0 } || e.Format is null))
            .When(x => IsSlotted(formatSelector(x)))
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("Slots")
            .WithMessage("An exercise with its own format cannot have slots.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => string.IsNullOrWhiteSpace(e.Goal)))
            .When(x => formatSelector(x) != WorkoutFormat.Tabata)
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("Goal")
            .WithMessage("Goal is only allowed for Tabata workouts.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.Goal is null || e.Goal.Trim().Length <= MaxGoalLength))
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("Goal")
            .WithMessage($"Goal must be at most {MaxGoalLength} characters.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.Slots is null || e.Slots.Count <= MaxSlotsPerExercise))
            .WithErrorCode(ErrorCodes.WorkoutSlotsInvalid)
            .WithName("Slots")
            .WithMessage($"An exercise may not have more than {MaxSlotsPerExercise} slots.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.Slots is null || e.Slots.Distinct().Count() == e.Slots.Count))
            .WithErrorCode(ErrorCodes.WorkoutSlotsInvalid)
            .WithName("Slots")
            .WithMessage("An exercise may not list the same slot twice.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => e.Slots is null || e.Slots.All(slot => slot >= 1)))
            .WithErrorCode(ErrorCodes.WorkoutSlotsInvalid)
            .WithName("Slots")
            .WithMessage("Slots must be 1 or higher.");

        validator.RuleFor(x => x)
            .Must(x =>
            {
                var totalRounds = configSelector(x)?.TotalRounds ?? 0;
                return exercisesSelector(x).All(e => e.Slots is null || e.Slots.All(slot => slot <= totalRounds));
            })
            .When(x => IsSlotted(formatSelector(x)) && configSelector(x)?.TotalRounds is > 0)
            .WithErrorCode(ErrorCodes.WorkoutSlotsInvalid)
            .WithName("Slots")
            .WithMessage("Slots must not exceed TotalRounds.");

        validator.RuleFor(x => x)
            .Must(x =>
            {
                var claimed = exercisesSelector(x).SelectMany(e => e.Slots?.Distinct() ?? []).ToList();
                return claimed.Distinct().Count() == claimed.Count;
            })
            .When(x => IsSlotted(formatSelector(x)))
            .WithErrorCode(ErrorCodes.WorkoutSlotConflict)
            .WithName("Slots")
            .WithMessage("Two exercises cannot run in the same minute or round.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => !e.SupersetGroup.HasValue || e.SupersetGroup > 0))
            .WithErrorCode(ErrorCodes.WorkoutSupersetInvalid)
            .WithName("SupersetGroup")
            .WithMessage("SupersetGroup must be greater than 0.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => !e.SupersetGroup.HasValue || e.Format is null))
            .When(x => IsStandard(formatSelector(x)))
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("SupersetGroup")
            .WithMessage("An exercise with its own format cannot be in a superset.");

        validator.RuleFor(x => x)
            .Must(x => exercisesSelector(x).All(e => !e.SupersetGroup.HasValue))
            .When(x => !IsStandard(formatSelector(x)))
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithName("SupersetGroup")
            .WithMessage("Supersets are only allowed for Standard workouts.");

        validator.RuleFor(x => x)
            .Must(x =>
            {
                var orders = exercisesSelector(x).Select(e => e.Order).ToList();
                return orders.Distinct().Count() == orders.Count;
            })
            .When(x => exercisesSelector(x).Any(e => e.SupersetGroup.HasValue))
            .WithErrorCode(ErrorCodes.WorkoutExerciseOrderDuplicate)
            .WithName("Order")
            .WithMessage("Exercise Order values must be distinct when supersets are used.");

        validator.RuleFor(x => x)
            .Must(x => SupersetsAreWellFormed(exercisesSelector(x)))
            .When(x => exercisesSelector(x).Any(e => e.SupersetGroup > 0))
            .WithErrorCode(ErrorCodes.WorkoutSupersetInvalid)
            .WithName("SupersetGroup")
            .WithMessage("Each superset needs at least two exercises that sit next to each other.");
    }

    /// <summary>
    /// Applies the slot, superset and goal rules to each workout of a session, judged by the
    /// format it runs: its own, else the session's. Map exercises with <c>SetCount: 0</c>;
    /// <c>ApplyWorkoutRules</c> already reports the circuit's one-set rule.
    /// </summary>
    public static void ApplyEffectiveFormatRules<TSession, TWorkout, TExercise>(
        AbstractValidator<TSession> session,
        Func<TSession, IEnumerable<TWorkout>> workoutsSelector,
        Func<TSession, WorkoutFormat?> sessionFormatSelector,
        Func<TSession, WodConfig?> sessionConfigSelector,
        Func<TWorkout, WorkoutFormat?> workoutFormatSelector,
        Func<TWorkout, WodConfig?> workoutConfigSelector,
        Func<TWorkout, IEnumerable<TExercise>> exercisesSelector,
        Func<TExercise, WorkoutFormatExercise> toFormatExercise)
    {
        // The config follows the format: a workout without its own format runs the session's pair.
        Func<TSession, IEnumerable<EffectiveWorkout>> effectiveWorkouts = parent =>
            workoutsSelector(parent).Select(workout => new EffectiveWorkout(
                workoutFormatSelector(workout) ?? sessionFormatSelector(parent),
                workoutFormatSelector(workout) is null ? sessionConfigSelector(parent) : workoutConfigSelector(workout),
                exercisesSelector(workout).Select(toFormatExercise).ToList()));

        session.RuleForEach(s => effectiveWorkouts(s))
            .ChildRules(effective => Apply(
                effective,
                w => w.Format,
                w => w.FormatConfig,
                _ => null,
                _ => null,
                w => w.Exercises))
            .OverridePropertyName("Workouts");
    }

    /// <summary>
    /// Rejects slots, a superset group and a goal on an exercise that sits outside any workout.
    /// </summary>
    public static void ApplyStandaloneExerciseBans<TExercise>(
        AbstractValidator<TExercise> exercise,
        Expression<Func<TExercise, List<int>?>> slotsSelector,
        Expression<Func<TExercise, int?>> supersetGroupSelector,
        Expression<Func<TExercise, string?>> goalSelector)
    {
        exercise.RuleFor(slotsSelector)
            .Must(slots => slots is not { Count: > 0 })
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithMessage("Slots are only allowed inside EMOM and Tabata workouts.");

        exercise.RuleFor(supersetGroupSelector)
            .Null()
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithMessage("Supersets are only allowed inside Standard workouts.");

        exercise.RuleFor(goalSelector)
            .Must(string.IsNullOrWhiteSpace)
            .WithErrorCode(ErrorCodes.WorkoutFormatFieldNotAllowed)
            .WithMessage("Goal is only allowed inside Tabata workouts.");
    }

    /// <summary>
    /// Adds the rep-range rules for one set: <c>RepsMax</c> needs <c>Reps</c>, must be greater
    /// than it and at most 1000.
    /// </summary>
    public static void ApplyRepRangeRules<TSet>(
        AbstractValidator<TSet> set,
        Func<TSet, int?> repsSelector,
        Func<TSet, int?> repsMaxSelector)
    {
        set.RuleFor(s => s)
            .Must(s => repsSelector(s).HasValue)
            .When(s => repsMaxSelector(s).HasValue)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("RepsMax")
            .WithMessage("RepsMax requires Reps.");

        set.RuleFor(s => s)
            .Must(s => repsMaxSelector(s) > repsSelector(s))
            .When(s => repsMaxSelector(s).HasValue && repsSelector(s).HasValue)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("RepsMax")
            .WithMessage("RepsMax must be greater than Reps.");

        set.RuleFor(s => s)
            .Must(s => repsMaxSelector(s) <= 1000)
            .When(s => repsMaxSelector(s).HasValue)
            .WithErrorCode(ErrorCodes.OutOfRange)
            .WithName("RepsMax")
            .WithMessage("RepsMax must be at most 1000.");
    }

    /// <summary>
    /// True when every group has at least two members and its members are neighbours on the list
    /// sorted by Order.
    /// </summary>
    private static bool SupersetsAreWellFormed(IEnumerable<WorkoutFormatExercise> exercises)
    {
        var sorted = exercises.OrderBy(e => e.Order).ToList();

        foreach (var group in sorted.Where(e => e.SupersetGroup > 0).GroupBy(e => e.SupersetGroup))
        {
            var positions = sorted
                .Select((exercise, index) => (exercise, index))
                .Where(pair => pair.exercise.SupersetGroup == group.Key)
                .Select(pair => pair.index)
                .ToList();

            if (positions.Count < 2 || positions[^1] - positions[0] != positions.Count - 1)
            {
                return false;
            }
        }

        return true;
    }

    private sealed record EffectiveWorkout(
        WorkoutFormat? Format, WodConfig? FormatConfig, List<WorkoutFormatExercise> Exercises);
}
