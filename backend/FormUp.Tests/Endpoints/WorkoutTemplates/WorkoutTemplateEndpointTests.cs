using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using FastEndpoints.Testing;
using FluentAssertions;
using FormUp.Application.Domain.Constants;
using FormUp.Application.Domain.Documents;
using FormUp.Application.Domain.Enums;
using FormUp.Application.Domain.Interfaces;
using FormUp.Application.Domain.Services;
using FormUp.Application.Features.WorkoutTemplates.CreateWorkoutTemplate;
using FormUp.Application.Features.WorkoutTemplates.DeleteWorkoutTemplate;
using FormUp.Application.Features.WorkoutTemplates.GetWorkoutTemplate;
using FormUp.Application.Features.WorkoutTemplates.ListWorkoutTemplates;
using FormUp.Application.Features.WorkoutTemplates.Shared;
using FormUp.Application.Features.WorkoutTemplates.UpdateWorkoutTemplate;
using FormUp.Application.Infrastructure.Data.MongoDb;
using FormUp.Tests.Endpoints;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using MongoDB.Driver;
using NSubstitute;

namespace FormUp.Tests.Endpoints.WorkoutTemplates;

/// <summary>
/// Unit tests for WorkoutTemplate CRUD endpoints:
/// Create, Get, Update, Delete — plus ownership isolation and optimistic-concurrency (409).
/// The mocked collection ignores filters, so list and visibility filtering live in
/// <see cref="WorkoutTemplateVisibilityIntegrationTests"/>.
/// </summary>
public class WorkoutTemplateEndpointTests
{
    private readonly Guid _trainerId = Guid.NewGuid();

    // ── Helper factories ────────────────────────────────────────────────────

    private IMongoContext CreateMockMongo(List<WorkoutTemplate>? templates = null)
    {
        templates ??= [];
        // Configure the collection FULLY before wiring it into the context — NSubstitute cannot
        // track lastCall state across nested substitute setup (see also RecipeTestHelpers).
        var collection = CreateMockCollection(templates);

        var mongo = Substitute.For<IMongoContext>();
        mongo.WorkoutTemplates.Returns(collection);
        return mongo;
    }

    private static IMongoCollection<WorkoutTemplate> CreateMockCollection(
        List<WorkoutTemplate> templates,
        long modifiedCount = 1)
    {
        var collection = Substitute.For<IMongoCollection<WorkoutTemplate>>();

        collection.FindAsync(
                Arg.Any<FilterDefinition<WorkoutTemplate>>(),
                Arg.Any<FindOptions<WorkoutTemplate, WorkoutTemplate>>(),
                Arg.Any<CancellationToken>())
            .Returns(_ => CreateCursor(templates));

        collection.CountDocumentsAsync(
                Arg.Any<FilterDefinition<WorkoutTemplate>>(),
                Arg.Any<CountOptions>(),
                Arg.Any<CancellationToken>())
            .Returns(templates.Count);

        var replaceResult = Substitute.For<ReplaceOneResult>();
        replaceResult.ModifiedCount.Returns(modifiedCount);
        collection.ReplaceOneAsync(
                Arg.Any<FilterDefinition<WorkoutTemplate>>(),
                Arg.Any<WorkoutTemplate>(),
                Arg.Any<ReplaceOptions>(),
                Arg.Any<CancellationToken>())
            .Returns(replaceResult);

        var deleteResult = Substitute.For<DeleteResult>();
        deleteResult.DeletedCount.Returns(1L);
        collection.DeleteOneAsync(
                Arg.Any<FilterDefinition<WorkoutTemplate>>(),
                Arg.Any<CancellationToken>())
            .Returns(deleteResult);

        return collection;
    }

    private static IAsyncCursor<WorkoutTemplate> CreateCursor(List<WorkoutTemplate> items)
    {
        var cursor = Substitute.For<IAsyncCursor<WorkoutTemplate>>();
        var moved = false;
        cursor.Current.Returns(items);
        cursor.MoveNext(Arg.Any<CancellationToken>()).Returns(_ =>
        {
            if (moved) return false;
            moved = true;
            return items.Count > 0;
        });
        cursor.MoveNextAsync(Arg.Any<CancellationToken>()).Returns(_ =>
        {
            if (moved) return false;
            moved = true;
            return items.Count > 0;
        });
        return cursor;
    }

    private WorkoutTemplate MakeTemplate(Guid? ownerId = null, int version = 1) => new()
    {
        ExternalId = Guid.NewGuid(),
        OwnerTrainerId = ownerId ?? _trainerId,
        Name = "Strength Block",
        DefaultFormat = null,
        DefaultFormatConfig = null,
        DefaultExercises = [],
        CreatedAt = DateTime.UtcNow.AddDays(-1),
        UpdatedAt = DateTime.UtcNow.AddDays(-1),
        Version = version
    };

    private Action<DefaultHttpContext> TrainerAuth(MemoryStream? responseBody = null) =>
        ctx =>
        {
            ctx.Request.HttpContext.User = new ClaimsPrincipal(
                new ClaimsIdentity(EndpointTestHelpers.FakeUserClaims(_trainerId, AppRoles.Trainer)));
            if (responseBody is not null)
            {
                ctx.Request.HttpContext.Response.Body = responseBody;
            }
        };

    private static ISessionWorkoutUnlinker NewUnlinker(IMongoContext mongo) => new SessionWorkoutUnlinker(
        mongo, Substitute.For<INotificationService>(), TimeProvider.System, NullLogger<SessionWorkoutUnlinker>.Instance);

    private CreateWorkoutTemplateEndpoint CreateCreateEndpoint(IMongoContext mongo) =>
        Factory.Create<CreateWorkoutTemplateEndpoint>(TrainerAuth(), mongo);

    private GetWorkoutTemplateEndpoint CreateGetEndpoint(IMongoContext mongo, MemoryStream? responseBody = null) =>
        Factory.Create<GetWorkoutTemplateEndpoint>(TrainerAuth(responseBody), mongo);

    private UpdateWorkoutTemplateEndpoint CreateUpdateEndpoint(IMongoContext mongo, MemoryStream? responseBody = null) =>
        Factory.Create<UpdateWorkoutTemplateEndpoint>(TrainerAuth(responseBody), mongo, NewUnlinker(mongo));

    private DeleteWorkoutTemplateEndpoint CreateDeleteEndpoint(IMongoContext mongo, MemoryStream? responseBody = null) =>
        Factory.Create<DeleteWorkoutTemplateEndpoint>(TrainerAuth(responseBody), mongo, NewUnlinker(mongo));

    // ── CREATE ────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Create_WithValidRequest_Returns201AndPersistsTemplate()
    {
        var mongo = CreateMockMongo();
        var ep = CreateCreateEndpoint(mongo);

        var req = new CreateWorkoutTemplateRequest
        {
            Name = "Push Block",
            DefaultFormat = WorkoutFormat.Standard,
            DefaultExercises = []
        };

        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(201);

        await mongo.WorkoutTemplates.Received(1).InsertOneAsync(
            Arg.Is<WorkoutTemplate>(t =>
                t.Name == "Push Block" &&
                t.OwnerTrainerId == _trainerId &&
                t.Version == 1),
            Arg.Any<InsertOneOptions>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Create_WithEmomFormat_PersistsFormatConfig()
    {
        var mongo = CreateMockMongo();
        var ep = CreateCreateEndpoint(mongo);

        var req = new CreateWorkoutTemplateRequest
        {
            Name = "EMOM Section",
            DefaultFormat = WorkoutFormat.EMOM,
            DefaultFormatConfig = new WodConfig { IntervalSeconds = 60, TotalRounds = 10 },
            DefaultExercises = []
        };

        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(201);

        await mongo.WorkoutTemplates.Received(1).InsertOneAsync(
            Arg.Is<WorkoutTemplate>(t =>
                t.DefaultFormat == WorkoutFormat.EMOM &&
                t.DefaultFormatConfig!.IntervalSeconds == 60 &&
                t.DefaultFormatConfig!.TotalRounds == 10),
            Arg.Any<InsertOneOptions>(),
            Arg.Any<CancellationToken>());
    }

    // ── GET ───────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Get_OwnedTemplate_Returns200AndResponse()
    {
        var template = MakeTemplate();
        var mongo = CreateMockMongo([template]);
        var ep = CreateGetEndpoint(mongo);

        var req = new GetWorkoutTemplateRequest { TemplateId = template.ExternalId };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);
        ep.Response.TemplateId.Should().Be(template.ExternalId);
        ep.Response.Name.Should().Be("Strength Block");
        ep.Response.Version.Should().Be(1);
    }

    [Fact]
    public async Task Get_NotFound_Returns404()
    {
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([]);
        var ep = CreateGetEndpoint(mongo, responseBody);

        var req = new GetWorkoutTemplateRequest { TemplateId = Guid.NewGuid() };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateNotFound);
    }

    [Fact]
    public async Task Get_TemplateOwnedByAnotherTrainer_Returns404_IdenticalToMissing()
    {
        var otherTrainerId = Guid.NewGuid();
        var template = MakeTemplate(ownerId: otherTrainerId);
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([template]);
        var ep = CreateGetEndpoint(mongo, responseBody);

        var req = new GetWorkoutTemplateRequest { TemplateId = template.ExternalId };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        // Must be byte-for-byte indistinguishable from the missing-template case above:
        // same status, same errorCode.
        ep.HttpContext.Response.StatusCode.Should().Be(404);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateNotFound);
    }

    // ── UPDATE ────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Update_OwnedTemplate_Returns200AndBumpsVersion()
    {
        var template = MakeTemplate(version: 1);
        var mongo = CreateMockMongo([template]);
        var ep = CreateUpdateEndpoint(mongo);

        var req = new UpdateWorkoutTemplateRequest
        {
            TemplateId = template.ExternalId,
            Name = "Updated Name",
            Version = 1,
            DefaultExercises = []
        };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(200);

        await mongo.WorkoutTemplates.Received(1).ReplaceOneAsync(
            Arg.Any<FilterDefinition<WorkoutTemplate>>(),
            Arg.Is<WorkoutTemplate>(t => t.Name == "Updated Name" && t.Version == 2),
            Arg.Any<ReplaceOptions>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Update_NotFound_Returns404()
    {
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([]);
        var ep = CreateUpdateEndpoint(mongo, responseBody);

        var req = new UpdateWorkoutTemplateRequest
        {
            TemplateId = Guid.NewGuid(),
            Name = "Ghost Update",
            Version = 1,
            DefaultExercises = []
        };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateNotFound);
    }

    // #939: converted from 400 (ThrowErrorWithCode) to 409, matching every sibling library
    // slice's equivalent conflict.
    [Fact]
    public async Task Update_WrongVersion_Returns409()
    {
        var template = MakeTemplate(version: 2);
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([template]);
        var ep = CreateUpdateEndpoint(mongo, responseBody);

        var req = new UpdateWorkoutTemplateRequest
        {
            TemplateId = template.ExternalId,
            Name = "Stale Update",
            Version = 1, // stale — template is now at version 2
            DefaultExercises = []
        };

        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(409);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateVersionConflict);
    }

    [Fact]
    public async Task Update_TemplateOwnedByAnotherTrainer_Returns404_IdenticalToMissing()
    {
        var otherTrainerId = Guid.NewGuid();
        var template = MakeTemplate(ownerId: otherTrainerId, version: 1);
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([template]);
        var ep = CreateUpdateEndpoint(mongo, responseBody);

        var req = new UpdateWorkoutTemplateRequest
        {
            TemplateId = template.ExternalId,
            Name = "Hijack",
            Version = 1,
            DefaultExercises = []
        };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        // Must be byte-for-byte indistinguishable from the missing-template case: same status,
        // same errorCode. Also proves the ownership check runs BEFORE the version comparison —
        // a stale version supplied by a non-owner still returns 404, not a version-conflict shape.
        ep.HttpContext.Response.StatusCode.Should().Be(404);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateNotFound);

        await mongo.WorkoutTemplates.DidNotReceive().ReplaceOneAsync(
            Arg.Any<FilterDefinition<WorkoutTemplate>>(),
            Arg.Any<WorkoutTemplate>(),
            Arg.Any<ReplaceOptions>(),
            Arg.Any<CancellationToken>());
    }

    // #939: converted from 400 (ThrowErrorWithCode) to 409, matching every sibling library
    // slice's equivalent conflict.
    [Fact]
    public async Task Update_DbVersionConflict_Returns409()
    {
        // Version matches in-memory but DB ReplaceOne returns ModifiedCount=0 (concurrent writer won)
        var template = MakeTemplate(version: 1);

        // Build a collection where ReplaceOne returns modifiedCount=0
        var collection = CreateMockCollection([template], modifiedCount: 0);
        var mongo = Substitute.For<IMongoContext>();
        mongo.WorkoutTemplates.Returns(collection);

        using var responseBody = new MemoryStream();
        var ep = CreateUpdateEndpoint(mongo, responseBody);

        var req = new UpdateWorkoutTemplateRequest
        {
            TemplateId = template.ExternalId,
            Name = "Race Update",
            Version = 1,
            DefaultExercises = []
        };

        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(409);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateVersionConflict);
    }

    // ── DELETE ────────────────────────────────────────────────────────────────

    [Fact]
    public async Task Delete_OwnedTemplate_Returns204()
    {
        var template = MakeTemplate();
        var mongo = CreateMockMongo([template]);
        var ep = CreateDeleteEndpoint(mongo);

        var req = new DeleteWorkoutTemplateRequest { TemplateId = template.ExternalId, Version = 1 };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(204);

        await mongo.WorkoutTemplates.Received(1).DeleteOneAsync(
            Arg.Any<FilterDefinition<WorkoutTemplate>>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Delete_NotFound_Returns404()
    {
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([]);
        var ep = CreateDeleteEndpoint(mongo, responseBody);

        var req = new DeleteWorkoutTemplateRequest { TemplateId = Guid.NewGuid() };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        ep.HttpContext.Response.StatusCode.Should().Be(404);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateNotFound);
    }

    [Fact]
    public async Task Delete_TemplateOwnedByAnotherTrainer_Returns404_IdenticalToMissing()
    {
        var template = MakeTemplate(ownerId: Guid.NewGuid());
        using var responseBody = new MemoryStream();
        var mongo = CreateMockMongo([template]);
        var ep = CreateDeleteEndpoint(mongo, responseBody);

        var req = new DeleteWorkoutTemplateRequest { TemplateId = template.ExternalId };
        await ep.HandleAsync(req, TestContext.Current.CancellationToken);

        // Must be byte-for-byte indistinguishable from the missing-template case above, and the
        // document must NOT be deleted.
        ep.HttpContext.Response.StatusCode.Should().Be(404);

        responseBody.Seek(0, SeekOrigin.Begin);
        using var doc = await JsonDocument.ParseAsync(responseBody);
        doc.RootElement.GetProperty("errorCode").GetString()
            .Should().Be(ErrorCodes.WorkoutTemplateNotFound);

        await mongo.WorkoutTemplates.DidNotReceive().DeleteOneAsync(
            Arg.Any<FilterDefinition<WorkoutTemplate>>(),
            Arg.Any<CancellationToken>());
    }
}
