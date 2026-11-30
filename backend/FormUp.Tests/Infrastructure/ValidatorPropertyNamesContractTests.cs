using System.Linq.Expressions;
using System.Reflection;
using FluentAssertions;
using FluentValidation;
using FormUp.Application.Features.Questionnaires.UpdateQuestionnaire;

namespace FormUp.Tests.Infrastructure;

/// <summary>
/// Proves the test-wide resolver in <see cref="ValidatorPropertyNames"/> names properties exactly like the one a booted
/// host installs, so validator tests get the same names before and after the first boot.
/// </summary>
[Collection(TestCollection.Name)]
public class ValidatorPropertyNamesContractTests(FitnessApiFactory factory)
{
    /// <summary>
    /// Compares the booted host's resolver with the pinned copy on a member, a nested chain and a whole-object rule.
    /// </summary>
    [Fact]
    public void Resolve_MatchesTheResolverInstalledByHostBoot()
    {
        _ = factory.Services;
        var booted = ValidatorOptions.Global.PropertyNameResolver;
        booted.Method.DeclaringType.Should().NotBe(typeof(ValidatorPropertyNames), "the host boot must install its own resolver");
        Expression<Func<UpdateQuestionnaireRequest, object?>> member = x => x.PublicId;
        Expression<Func<UpdateQuestionnaireRequest, object?>> nested = x => x.Questions.Count;
        Expression<Func<UpdateQuestionnaireRequest, object?>> whole = x => x;
        var cases = new (MemberInfo? Member, LambdaExpression? Expression)[]
        {
            (typeof(UpdateQuestionnaireRequest).GetProperty(nameof(UpdateQuestionnaireRequest.PublicId)), member),
            (typeof(UpdateQuestionnaireRequest).GetProperty(nameof(UpdateQuestionnaireRequest.PublicId)), null),
            (typeof(List<UpdateQuestionDto>).GetProperty(nameof(List<UpdateQuestionDto>.Count)), nested),
            (null, whole),
        };

        foreach (var (memberInfo, expression) in cases)
        {
            ValidatorPropertyNames.Resolve(typeof(UpdateQuestionnaireRequest), memberInfo, expression)
                .Should().Be(booted(typeof(UpdateQuestionnaireRequest), memberInfo, expression));
        }
    }
}
