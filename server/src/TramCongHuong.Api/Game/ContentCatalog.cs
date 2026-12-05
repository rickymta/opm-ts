using System.Text;
using TramCongHuong.Content;

namespace TramCongHuong.Api.Game;

/// <summary>
/// Phục vụ `ContentCatalog` (src/contracts/api.ts) do thư viện Content dựng sẵn
/// (<see cref="ContentCatalogBuilder"/>: nội dung bất biến trong vòng đời tiến trình). `Version` = băm nội dung, cũng là ETag.
/// </summary>
public sealed class ContentCatalogProvider
{
    private readonly Lazy<(string ETag, byte[] Json)> _cached = new(() =>
        ($"\"{ContentCatalogBuilder.Current.Version}\"", Encoding.UTF8.GetBytes(ContentCatalogBuilder.CurrentJson)));

    public string ETag => _cached.Value.ETag;
    public ReadOnlyMemory<byte> Json => _cached.Value.Json;
}

public static class ContentEndpoints
{
    public static void MapContentEndpoints(this IEndpointRouteBuilder app)
    {
        // Công khai: dữ liệu tĩnh, cache bằng ETag (client luôn hỏi lại, server trả 304 khi chưa đổi).
        app.MapGet("/api/content", (HttpContext http, ContentCatalogProvider provider) =>
        {
            http.Response.Headers.ETag = provider.ETag;
            http.Response.Headers.CacheControl = "no-cache";
            foreach (var value in http.Request.Headers.IfNoneMatch)
            {
                if (value is null) continue;
                foreach (var tag in value.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
                {
                    var candidate = tag.StartsWith("W/", StringComparison.Ordinal) ? tag[2..] : tag;
                    if (candidate == "*" || candidate == provider.ETag) return Results.StatusCode(StatusCodes.Status304NotModified);
                }
            }
            return Results.Bytes(provider.Json, "application/json; charset=utf-8");
        }).AllowAnonymous();
    }
}
