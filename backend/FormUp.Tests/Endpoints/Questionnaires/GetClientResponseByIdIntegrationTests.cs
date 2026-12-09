using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using FastEndpoints;
using FluentAssertions;
using FormUp.Application.Domain.Entities;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Features.Questionnaires.GetClientResponseById;
using FormUp.Application.Features.Questionnaires.Shared;
using FormUp.Application.Infrastructure.Data;
using FormUp.Tests.Builders;
using FormUp.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FormUp.Tests.Endpoints.Questionnaires;

/// <summary>
/// Tests for <c>GET /client/questionnaire/response/{responseId}</c>: the typed response keeps the shape
/// the mobile answers screen reads, and only the caller's own submitted responses are returned.
/// </summary>
[Collection(TestCollection.Name)]
public class GetClientResponseByIdIntegrationTests(FitnessApiFactory factory)
{
    private sealed record AnswerBody(
        string Label, string Type, string? ValueText, decimal? ValueNumber, string? ValueJson, string? Config);

    private sealed record ResponseBody(string QuestionnaireTitle, DateTime? SubmittedAt, List<AnswerBody> Answers);

    private static readonly IReadOnlyList<SeedQuestion> Questions =
    [
        new("Basics", QuestionTypes.Section),
        new("Goal", "short_text"),
        new("Weight", "number"),
        new("Injuries", "multi_select", Config: "{\"options\":[\"knee\"]}"),
    ];

    private async Task AddAnswersAsync(QuestionnaireAnswerScenario scenario)
    {
        var ct = TestContext.Current.CancellationToken;
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var questionIds = await db.QuestionnaireQuestions
            .Where(q => scenario.QuestionIds.Values.Contains(q.PublicId))
            .ToDictionaryAsync(q => q.Label, q => q.Id, ct);

        db.QuestionnaireAnswers.AddRange(
            new QuestionnaireAnswer { PublicId = Guid.NewGuid(), ResponseId = scenario.ResponseId, QuestionId = questionIds["Goal"], ValueText = "Lose weight" },
            new QuestionnaireAnswer { PublicId = Guid.NewGuid(), ResponseId = scenario.ResponseId, QuestionId = questionIds["Weight"], ValueNumber = 82 },
            new QuestionnaireAnswer { PublicId = Guid.NewGuid(), ResponseId = scenario.ResponseId, QuestionId = questionIds["Injuries"], ValueJson = "[\"knee\"]" });
        await db.SaveChangesAsync(ct);
    }

    [Fact]
    public async Task Get_SubmittedOwnResponse_ReturnsTypedShapeInQuestionOrderWithoutSections()
    {
        var scenario = await QuestionnaireAnswerScenario.CreateAsync(
            factory, Questions, status: QuestionnaireResponseStatus.Submitted);
        await AddAnswersAsync(scenario);

        var response = await scenario.Client.Http.GetAsync(
            $"/client/questionnaire/response/{scenario.ResponsePublicId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<ResponseBody>(TestContext.Current.CancellationToken);
        body!.SubmittedAt.Should().NotBeNull();
        body.Answers.Select(a => a.Label).Should().Equal("Goal", "Weight", "Injuries");
        body.Answers[0].Should().Be(new AnswerBody("Goal", "short_text", "Lose weight", null, null, null));
        body.Answers[1].ValueNumber.Should().Be(82m);
        body.Answers[2].ValueJson.Should().Be("[\"knee\"]");
        body.Answers[2].Config.Should().Be("{\"options\":[\"knee\"]}");
    }

    [Fact]
    public async Task Get_ResponseNotSubmitted_Returns404()
    {
        var scenario = await QuestionnaireAnswerScenario.CreateAsync(
            factory, Questions, status: QuestionnaireResponseStatus.Pending);

        var response = await scenario.Client.Http.GetAsync(
            $"/client/questionnaire/response/{scenario.ResponsePublicId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Get_ResponseOfAnotherClient_Returns404()
    {
        var scenario = await QuestionnaireAnswerScenario.CreateAsync(
            factory, Questions, status: QuestionnaireResponseStatus.Submitted);
        var stranger = await TestActors.Client(factory).CreateAsync(TestContext.Current.CancellationToken);

        var response = await stranger.Http.GetAsync(
            $"/client/questionnaire/response/{scenario.ResponsePublicId}", TestContext.Current.CancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task HandleAsync_NoUserClaim_Returns401()
    {
        var endpoint = Factory.Create<GetClientResponseByIdEndpoint>(
            ctx => ctx.Request.HttpContext.User = new ClaimsPrincipal(new ClaimsIdentity()),
            new MockDbBuilder().Build());

        await endpoint.HandleAsync(TestContext.Current.CancellationToken);

        endpoint.HttpContext.Response.StatusCode.Should().Be((int)HttpStatusCode.Unauthorized);
    }
}
