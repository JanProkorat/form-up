using System.Reflection;
using FormUp.Application.Domain.Documents;
using MongoDB.Driver;

namespace FormUp.Tests.Endpoints.TrainingPlans;

/// <summary>
/// An exercise catalog with no entries, for mocked <c>IMongoContext</c>s. NSubstitute cannot stub a
/// find that projects to the production code's anonymous type, so this answers any projection.
/// </summary>
public class EmptyExerciseCollection : DispatchProxy
{
    /// <summary>Creates the empty collection.</summary>
    public static IMongoCollection<Exercise> Create() =>
        Create<IMongoCollection<Exercise>, EmptyExerciseCollection>();

    /// <inheritdoc />
    protected override object Invoke(MethodInfo? targetMethod, object?[]? args)
    {
        if (targetMethod?.Name != nameof(IMongoCollection<Exercise>.FindAsync))
        {
            throw new NotSupportedException($"{targetMethod?.Name} is not supported by the empty exercise catalog.");
        }

        return typeof(EmptyExerciseCollection)
            .GetMethod(nameof(EmptyCursorAsync), BindingFlags.NonPublic | BindingFlags.Static)!
            .MakeGenericMethod(targetMethod.GetGenericArguments())
            .Invoke(null, null)!;
    }

    private static Task<IAsyncCursor<T>> EmptyCursorAsync<T>() =>
        Task.FromResult<IAsyncCursor<T>>(new EmptyCursor<T>());

    private sealed class EmptyCursor<T> : IAsyncCursor<T>
    {
        public IEnumerable<T> Current => [];

        public bool MoveNext(CancellationToken cancellationToken = default) => false;

        public Task<bool> MoveNextAsync(CancellationToken cancellationToken = default) => Task.FromResult(false);

        public void Dispose()
        {
        }
    }
}
