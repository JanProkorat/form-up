using System.Linq.Expressions;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text.Json;
using FluentValidation;
using FluentValidation.Internal;

namespace FormUp.Tests.Infrastructure;

/// <summary>
/// Pins FluentValidation's process-wide property-name resolver to the one FastEndpoints installs at host boot,
/// before any test runs. Otherwise a validator built before the first boot names its errors in PascalCase and an
/// assertion made after it expects camelCase (CI flake on #2426).
/// </summary>
public static class ValidatorPropertyNames
{
    /// <summary>
    /// Installs <see cref="Resolve"/> when the test assembly loads.
    /// </summary>
    [ModuleInitializer]
    public static void Install() => ValidatorOptions.Global.PropertyNameResolver = Resolve;

    /// <summary>
    /// Copy of the resolver FastEndpoints 8.0.1 sets in <c>MapFastEndpoints</c> with the default camelCase serializer
    /// policy. <c>ValidatorPropertyNamesContractTests</c> fails if FastEndpoints' version drifts from it.
    /// </summary>
    // UNVERIFIED beyond 8.0.1: FastEndpoints MainExtensions.MapFastEndpoints — https://github.com/FastEndpoints/FastEndpoints/blob/v8.0.1/Src/Library/Main/MainExtensions.cs
    public static string? Resolve(Type type, MemberInfo? member, LambdaExpression? expression)
    {
        if (member is null)
        {
            return null;
        }

        if (expression is null)
        {
            return JsonNamingPolicy.CamelCase.ConvertName(member.Name);
        }

        var chain = PropertyChain.FromExpression(expression);

        return JsonNamingPolicy.CamelCase.ConvertName(chain.Count > 0 ? chain.ToString() : member.Name);
    }
}
