using System.Text;
using System.Text.Json;

namespace TramCongHuong.Api.Tests.Infrastructure;

public static class TestHelpers
{
    public static async Task<JsonDocument> ReadJsonAsync(this HttpResponseMessage res) =>
        JsonDocument.Parse(await res.Content.ReadAsStringAsync());

    public static string Code(this JsonDocument doc) => doc.RootElement.GetProperty("code").GetString()!;

    public static JsonDocument DecodeJwtPart(string token, int index)
    {
        var part = token.Split('.')[index].Replace('-', '+').Replace('_', '/');
        part = part.PadRight(part.Length + (4 - part.Length % 4) % 4, '=');
        return JsonDocument.Parse(Convert.FromBase64String(part));
    }

    public static StringContent JsonBody(string raw) => new(raw, Encoding.UTF8, "application/json");
}
