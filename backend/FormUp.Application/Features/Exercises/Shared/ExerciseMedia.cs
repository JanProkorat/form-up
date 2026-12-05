using System.Text.RegularExpressions;
using FormUp.Application.Domain.Interfaces;

namespace FormUp.Application.Features.Exercises.Shared;

/// <summary>
/// Media rules shared by the exercise create, update and upload-url slices: accepted upload content
/// types, blob key layout and URL checks.
/// </summary>
public static partial class ExerciseMedia
{
    /// <summary>Maximum stored length of a media URL.</summary>
    public const int MaxUrlLength = 2048;

    private static readonly HashSet<string> YouTubeHosts = new(StringComparer.OrdinalIgnoreCase)
    {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "youtu.be",
    };

    private static readonly Dictionary<string, string> VideoTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["video/mp4"] = "mp4",
        ["video/webm"] = "webm",
        ["video/quicktime"] = "mov",
    };

    private static readonly Dictionary<string, string> ImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/jpeg"] = "jpg",
        ["image/png"] = "png",
        ["image/webp"] = "webp",
    };

    /// <summary>True when the content type is an accepted exercise video or image type.</summary>
    public static bool IsSupportedContentType(string? contentType) =>
        contentType is not null && (VideoTypes.ContainsKey(contentType) || ImageTypes.ContainsKey(contentType));

    /// <summary>True when the content type is an accepted image type (stored as the thumbnail).</summary>
    public static bool IsImageContentType(string contentType) => ImageTypes.ContainsKey(contentType);

    /// <summary>Builds a fresh blob key for one upload; every call returns a new key.</summary>
    public static string NewBlobKey(Guid exerciseId, string contentType) =>
        ImageTypes.TryGetValue(contentType, out var imageExtension)
            ? $"exercises/thumbnails/{exerciseId:N}-{Guid.NewGuid():N}.{imageExtension}"
            : $"exercises/videos/{exerciseId:N}-{Guid.NewGuid():N}.{VideoTypes[contentType]}";

    /// <summary>True for an absolute https URL on a YouTube host.</summary>
    public static bool IsYouTubeUrl(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps
        && string.IsNullOrEmpty(uri.UserInfo)
        && YouTubeHosts.Contains(uri.Host);

    /// <summary>Returns the canonical URL when <paramref name="url"/> is this exercise's own video blob, else null.</summary>
    public static string? ResolveOwnVideoBlob(IBlobStorageService blobStorage, Guid exerciseId, string url) =>
        ResolveOwnBlob(blobStorage, $"exercises/videos/{exerciseId:N}-", VideoFileName(), url);

    /// <summary>Returns the canonical URL when <paramref name="url"/> is this exercise's own image blob, else null.</summary>
    public static string? ResolveOwnImageBlob(IBlobStorageService blobStorage, Guid exerciseId, string url) =>
        ResolveOwnBlob(blobStorage, $"exercises/thumbnails/{exerciseId:N}-", ImageFileName(), url);

    private static string? ResolveOwnBlob(IBlobStorageService blobStorage, string pathPrefix, Regex fileName, string url)
    {
        var canonical = blobStorage.NormalizeToCanonicalUrl(url);

        if (canonical is null)
        {
            return null;
        }

        var prefixUrl = blobStorage.BuildPublicUrl(pathPrefix);

        if (!canonical.StartsWith(prefixUrl, StringComparison.Ordinal))
        {
            return null;
        }

        return fileName.IsMatch(canonical[prefixUrl.Length..]) ? canonical : null;
    }

    [GeneratedRegex(@"^[0-9a-f]{32}\.(mp4|webm|mov)$")]
    private static partial Regex VideoFileName();

    [GeneratedRegex(@"^[0-9a-f]{32}\.(jpg|png|webp)$")]
    private static partial Regex ImageFileName();
}
