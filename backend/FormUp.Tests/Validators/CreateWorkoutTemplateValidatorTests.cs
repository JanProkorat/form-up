using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.WorkoutTemplates.CreateWorkoutTemplate;
using FluentAssertions;
using FluentValidation.TestHelper;

namespace FormUp.Tests.Validators;

/// <summary>
/// Tests for <see cref="CreateWorkoutTemplateValidator"/>, covering the format-config rules it
/// now shares with every other call site via <c>TrainingContentRuleSet.ApplyFormatConfigRules</c>
/// (#1024). Before this issue the validator carried a fourth, property-chained copy of that
/// method that produced an empty <c>PropertyName</c> on Linux/x64 (#276) — the WOD mutation rows
/// below prove the shared, whole-object form is wired correctly at both the root (prefix
/// "Workout") and per-exercise (prefix "Exercise") call sites.
/// </summary>
public class CreateWorkoutTemplateValidatorTests
{
    private readonly CreateWorkoutTemplateValidator _validator = new();

    private static CreateWorkoutTemplateExerciseRequest ValidExercise() => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = "Back Squat",
        Order = 1,
        RestSeconds = 60
    };

    private static CreateWorkoutTemplateRequest ValidRequest() => new()
    {
        Name = "Push Day",
        DefaultExercises = [ValidExercise()]
    };

    [Fact]
    public void BaselineRequest_IsValid()
    {
        // Anti-100%-rejection guard: proves the fragment doesn't reject everything before the
        // mutation rows below prove it doesn't silently drop a rule either.
        _validator.TestValidate(ValidRequest()).IsValid.Should().BeTrue();
    }

    [Fact]
    public void Visibility_Undefined_FailsValidation()
    {
        var req = ValidRequest();
        req.Visibility = (LibraryVisibility)99;

        _validator.TestValidate(req).ShouldHaveValidationErrorFor(x => x.Visibility);
    }

    [Fact]
    public void Name_Empty_FailsValidation()
    {
        var req = ValidRequest();
        req.Name = "";

        var result = _validator.TestValidate(req);
        result.ShouldHaveValidationErrorFor(x => x.Name);
    }

    private static CreateWorkoutTemplateExerciseRequest Exercise(
        int order, List<int>? slots = null, int? group = null, WorkoutFormat? format = null) => new()
    {
        ExerciseExternalId = Guid.NewGuid(),
        ExerciseName = $"Exercise {order}",
        Order = order,
        Slots = slots,
        SupersetGroup = group,
        Format = format,
        FormatConfig = format is null or WorkoutFormat.Standard ? null : new WodConfig { TimeCapSeconds = 60 },
    };

    private static CreateWorkoutTemplateRequest Emom(params CreateWorkoutTemplateExerciseRequest[] exercises) => new()
    {
        Name = "EMOM",
        DefaultFormat = WorkoutFormat.EMOM,
        DefaultFormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = 10 },
        DefaultExercises = [.. exercises],
    };

    private static CreateWorkoutTemplateRequest Standard(params CreateWorkoutTemplateExerciseRequest[] exercises) => new()
    {
        Name = "Sets and reps",
        DefaultExercises = [.. exercises],
    };

    [Fact]
    public void FormatFields_ValidEmomSupersetAndRepRange_Pass()
    {
        var emom = Emom(Exercise(1, [1, 3, 5]), Exercise(2, [2, 4]), Exercise(3));
        var superset = Standard(Exercise(1, group: 1), Exercise(2, group: 1), Exercise(3));
        superset.RestBetweenSetsSeconds = 90;
        superset.RestBetweenExercisesSeconds = 0;
        superset.DefaultExercises[2].Sets = [new CreateWorkoutTemplateSetRequest { SetNumber = 1, Reps = 6, RepsMax = 8 }];

        _validator.TestValidate(emom).IsValid.Should().BeTrue();
        _validator.TestValidate(superset).IsValid.Should().BeTrue();
    }

    [Theory]
    [MemberData(nameof(FormatFieldRows))]
    public void FormatFields_Invalid_RejectsWithExpectedCode(
        string name, Func<CreateWorkoutTemplateRequest> buildInvalid, string expectedCode)
    {
        var result = _validator.TestValidate(buildInvalid());

        result.Errors.Should().Contain(e => e.ErrorCode == expectedCode, $"{name} must reject with {expectedCode}");
    }

    public static IEnumerable<object[]> FormatFieldRows()
    {
        object[] Row(string name, Func<CreateWorkoutTemplateRequest> build, string code) => [name, build, code];

        yield return Row("Slot_BelowOne", () => Emom(Exercise(1, [0])), ErrorCodes.WorkoutSlotsInvalid);
        yield return Row("Slot_AboveTotalRounds", () => Emom(Exercise(1, [11])), ErrorCodes.WorkoutSlotsInvalid);
        yield return Row("Slot_DuplicateWithinExercise", () => Emom(Exercise(1, [2, 2])), ErrorCodes.WorkoutSlotsInvalid);
        yield return Row("Slot_ClaimedByTwoExercises",
            () => Emom(Exercise(1, [1, 2]), Exercise(2, [2])), ErrorCodes.WorkoutSlotConflict);
        yield return Row("Slot_ListLongerThanCap",
            () =>
            {
                var req = Emom(Exercise(1, [.. Enumerable.Range(1, 101)]));
                req.DefaultFormatConfig!.TotalRounds = 200;
                return req;
            }, ErrorCodes.WorkoutSlotsInvalid);
        yield return Row("Slots_OnStandardWorkout", () => Standard(Exercise(1, [1])), ErrorCodes.WorkoutFormatFieldNotAllowed);
        yield return Row("Slots_OnAmrapWorkout",
            () =>
            {
                var req = Standard(Exercise(1, [1]));
                req.DefaultFormat = WorkoutFormat.AMRAP;
                req.DefaultFormatConfig = new WodConfig { TimeCapSeconds = 600 };
                return req;
            }, ErrorCodes.WorkoutFormatFieldNotAllowed);
        yield return Row("Slots_OnExerciseWithOwnFormat",
            () => Emom(Exercise(1, [1], format: WorkoutFormat.AMRAP)), ErrorCodes.WorkoutFormatFieldNotAllowed);

        yield return Row("Superset_SingleMember", () => Standard(Exercise(1, group: 1), Exercise(2)), ErrorCodes.WorkoutSupersetInvalid);
        yield return Row("Superset_NotContiguous",
            () => Standard(Exercise(1, group: 1), Exercise(2), Exercise(3, group: 1)), ErrorCodes.WorkoutSupersetInvalid);
        yield return Row("Superset_GroupZero",
            () => Standard(Exercise(1, group: 0), Exercise(2, group: 0)), ErrorCodes.WorkoutSupersetInvalid);
        yield return Row("Superset_DuplicateOrder",
            () => Standard(Exercise(1, group: 1), Exercise(1, group: 1)), ErrorCodes.WorkoutExerciseOrderDuplicate);
        yield return Row("Superset_ExerciseWithOwnFormat",
            () => Standard(Exercise(1, group: 1, format: WorkoutFormat.AMRAP), Exercise(2, group: 1)),
            ErrorCodes.WorkoutFormatFieldNotAllowed);
        yield return Row("Superset_OnEmomWorkout",
            () => Emom(Exercise(1, group: 1), Exercise(2, group: 1)), ErrorCodes.WorkoutFormatFieldNotAllowed);

        yield return Row("RestBetweenSets_Above600",
            () => { var req = Standard(Exercise(1)); req.RestBetweenSetsSeconds = 601; return req; }, ErrorCodes.OutOfRange);
        yield return Row("RestBetweenExercises_Negative",
            () => { var req = Standard(Exercise(1)); req.RestBetweenExercisesSeconds = -1; return req; }, ErrorCodes.OutOfRange);
        yield return Row("RestDefaults_OnEmomWorkout",
            () => { var req = Emom(Exercise(1)); req.RestBetweenSetsSeconds = 30; return req; },
            ErrorCodes.WorkoutFormatFieldNotAllowed);

        yield return Row("RepsMax_WithoutReps", () => WithSet(new CreateWorkoutTemplateSetRequest { SetNumber = 1, RepsMax = 8 }), ErrorCodes.OutOfRange);
        yield return Row("RepsMax_EqualToReps",
            () => WithSet(new CreateWorkoutTemplateSetRequest { SetNumber = 1, Reps = 8, RepsMax = 8 }), ErrorCodes.OutOfRange);
        yield return Row("RepsMax_Above1000",
            () => WithSet(new CreateWorkoutTemplateSetRequest { SetNumber = 1, Reps = 8, RepsMax = 1001 }), ErrorCodes.OutOfRange);

        static CreateWorkoutTemplateRequest WithSet(CreateWorkoutTemplateSetRequest set)
        {
            var req = Standard(Exercise(1));
            req.DefaultExercises[0].Sets = [set];
            return req;
        }
    }

    [Theory]
    [MemberData(nameof(FormatConfigMutationRows))]
    public void FormatConfig_Mutation_RejectsWithExpectedCode(
        string name, Func<CreateWorkoutTemplateRequest> buildInvalid, string expectedCode, string? expectedName)
    {
        var result = _validator.TestValidate(buildInvalid());

        result.Errors.Should().Contain(e => e.ErrorCode == expectedCode, $"{name} must reject with {expectedCode}");

        if (expectedName is not null)
        {
            // WithName() pins only the leaf segment; FluentValidation still prefixes it with the
            // enclosing RuleForEach path for exercise-level rows. Assert the pinned suffix.
            result.Errors.Should().Contain(
                e => e.ErrorCode == expectedCode && e.PropertyName.EndsWith(expectedName, StringComparison.OrdinalIgnoreCase),
                $"{name} must pin PropertyName ending in '{expectedName}'");
        }
    }

    public static IEnumerable<object[]> FormatConfigMutationRows()
    {
        object[] Row(string name, Func<CreateWorkoutTemplateRequest> build, string code, string pinnedName) =>
            [name, build, code, pinnedName];

        // Root level (prefix "Workout") — DefaultFormat / DefaultFormatConfig.
        yield return Row("Root.Emom_IntervalSeconds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.EMOM;
                req.DefaultFormatConfig = new WodConfig { IntervalSeconds = 0, TotalRounds = 5 };
                return req;
            }, ErrorCodes.OutOfRange, "IntervalSeconds");

        yield return Row("Root.Emom_TotalRounds_Null",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.EMOM;
                req.DefaultFormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = null };
                return req;
            }, ErrorCodes.OutOfRange, "TotalRounds");

        yield return Row("Root.Amrap_TimeCapSeconds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.AMRAP;
                req.DefaultFormatConfig = new WodConfig { TimeCapSeconds = 0 };
                return req;
            }, ErrorCodes.OutOfRange, "TimeCapSeconds");

        yield return Row("Root.ForTime_TimeCapSeconds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.ForTime;
                req.DefaultFormatConfig = new WodConfig { TimeCapSeconds = 0 };
                return req;
            }, ErrorCodes.OutOfRange, "TimeCapSeconds");

        yield return Row("Root.Tabata_WorkSeconds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.Tabata;
                req.DefaultFormatConfig = new WodConfig { WorkSeconds = 0, RestSeconds = 10, TotalRounds = 8 };
                return req;
            }, ErrorCodes.OutOfRange, "WorkSeconds");

        yield return Row("Root.Tabata_RestSeconds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.Tabata;
                req.DefaultFormatConfig = new WodConfig { WorkSeconds = 20, RestSeconds = 0, TotalRounds = 8 };
                return req;
            }, ErrorCodes.OutOfRange, "RestSeconds");

        yield return Row("Root.Tabata_TotalRounds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultFormat = WorkoutFormat.Tabata;
                req.DefaultFormatConfig = new WodConfig { WorkSeconds = 20, RestSeconds = 10, TotalRounds = 0 };
                return req;
            }, ErrorCodes.OutOfRange, "TotalRounds");

        // Per-exercise level (prefix "Exercise") — DefaultExercises[0].Format / .FormatConfig.
        yield return Row("Exercise.Emom_IntervalSeconds_Zero",
            () =>
            {
                var req = ValidRequest();
                req.DefaultExercises[0].Format = WorkoutFormat.EMOM;
                req.DefaultExercises[0].FormatConfig = new WodConfig { IntervalSeconds = 0, TotalRounds = 5 };
                return req;
            }, ErrorCodes.OutOfRange, "IntervalSeconds");

        yield return Row("Exercise.Tabata_RestSeconds_Zero_KeepsExerciseRestSecondsValid",
            () =>
            {
                // The exercise's own RestSeconds (0..600) and the Tabata WodConfig.RestSeconds both
                // resolve to PropertyName "RestSeconds" — keep the exercise's own RestSeconds at a
                // valid 60 so this row unambiguously fires the WOD rule, not the range rule.
                var req = ValidRequest();
                req.DefaultExercises[0].RestSeconds = 60;
                req.DefaultExercises[0].Format = WorkoutFormat.Tabata;
                req.DefaultExercises[0].FormatConfig = new WodConfig { WorkSeconds = 20, RestSeconds = 0, TotalRounds = 8 };
                return req;
            }, ErrorCodes.OutOfRange, "RestSeconds");
    }
}
