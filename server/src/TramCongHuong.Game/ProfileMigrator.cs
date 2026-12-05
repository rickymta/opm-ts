using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace TramCongHuong.Game;

/// <summary>Kết cục của việc đọc một tài liệu hồ sơ đã lưu — tầng lưu trữ PHẢI phân biệt để không âm thầm ghi đè dữ liệu.</summary>
public enum ProfileReadStatus
{
    /// <summary>Đọc được ở phiên bản hiện tại (đã sanitize).</summary>
    Ok,
    /// <summary>Đọc được sau khi migrate từ phiên bản cũ (<see cref="ProfileReadResult.MigratedFromVersion"/>).</summary>
    Migrated,
    /// <summary>Tài liệu thuộc phiên bản MỚI HƠN bản mã này (vd. rollback sau khi deploy): dữ liệu còn tốt, KHÔNG được ghi đè.</summary>
    FutureVersion,
    /// <summary>Lỗi bất ngờ trong migrate/sanitize (lỗi của mã, không phải của dữ liệu): KHÔNG được ghi đè.</summary>
    SanitizeFailed,
    /// <summary>Tài liệu thật sự không đọc được: rỗng, JSON không parse được, không phải object, hoặc `version` thiếu/không
    /// phải số nguyên ≥ 1. Chỉ trường hợp này mới được thay bằng hồ sơ mới (sau khi đã sao lưu bản gốc).</summary>
    Unreadable,
}

/// <summary>`Profile` chỉ có giá trị khi <see cref="Status"/> là Ok/Migrated.</summary>
public sealed record ProfileReadResult(ProfileReadStatus Status, Profile? Profile, int? MigratedFromVersion, int? FoundVersion, Exception? Error)
{
    public bool IsUsable => Status is ProfileReadStatus.Ok or ProfileReadStatus.Migrated;
}

public static class ProfileMigrator
{
    /// <summary>
    /// Đọc tài liệu hồ sơ đã lưu: parse → migrate (v1 → v2 → v3 → v4) → sanitize, và NÓI RÕ kết cục (<see cref="ProfileReadStatus"/>).
    /// Không bao giờ ném. `sanitize` chỉ để kiểm thử bơm lỗi; mặc định là bộ sanitize thật.
    /// </summary>
    public static ProfileReadResult Read(string? json, Func<JsonObject, Profile>? sanitize = null)
    {
        static ProfileReadResult Unreadable(Exception? error = null) => new(ProfileReadStatus.Unreadable, null, null, null, error);

        // ── Bước 1: tài liệu có đọc được không (lỗi ở đây là lỗi của DỮ LIỆU) ──
        if (string.IsNullOrWhiteSpace(json)) return Unreadable();
        JsonObject doc;
        int version;
        try
        {
            if (JsonNode.Parse(json) is not JsonObject parsed) return Unreadable();
            Materialize(parsed); // JsonNode dựng lười: duyệt hết để khoá trùng / cấu trúc hỏng lộ ra ngay ở bước này
            if (ReadVersion(parsed["version"]) is not { } v) return Unreadable();
            doc = parsed;
            version = v;
        }
        catch (Exception ex) when (ex is JsonException or ArgumentException or InvalidOperationException)
        {
            return Unreadable(ex);
        }

        if (version > Profile.CurrentVersion) return new(ProfileReadStatus.FutureVersion, null, null, version, null);

        // ── Bước 2: migrate + sanitize (lỗi ở đây là lỗi của MÃ: giữ nguyên dữ liệu, báo lên) ──
        try
        {
            // Chuỗi migration: mỗi bước nâng đúng một phiên bản; MigratedFromVersion = phiên bản GỐC của tài liệu.
            int? migratedFrom = version < Profile.CurrentVersion ? version : null;
            if (version == 1) MigrateV1ToV2(doc);
            if (version <= 2) MigrateV2ToV3(doc);
            if (version <= 3) MigrateV3ToV4(doc);
            var profile = (sanitize ?? ProfileSanitizer.SanitizeOrThrow)(doc);
            return new(migratedFrom is null ? ProfileReadStatus.Ok : ProfileReadStatus.Migrated, profile, migratedFrom, version, null);
        }
        catch (Exception ex)
        {
            return new(ProfileReadStatus.SanitizeFailed, null, null, version, ex);
        }
    }

    /// <summary>
    /// Bản rút gọn của <see cref="Read"/> cho nơi KHÔNG ghi lại kết quả (kiểm thử, mô phỏng): mọi trường hợp không dùng
    /// được → hồ sơ mới + Recovered = true. Tầng lưu trữ phải dùng <see cref="Read"/> để không ghi đè nhầm dữ liệu còn tốt.
    /// </summary>
    public static ProfileLoadResult Load(string? json)
    {
        var read = Read(json);
        return read.IsUsable
            ? new ProfileLoadResult(read.Profile!, false, read.MigratedFromVersion)
            : new ProfileLoadResult(ProfileFactory.CreateDefault(), true, null);
    }

    static void Materialize(JsonNode? node)
    {
        switch (node)
        {
            case JsonObject obj:
                foreach (var kv in obj) Materialize(kv.Value);
                break;
            case JsonArray arr:
                foreach (var item in arr) Materialize(item);
                break;
        }
    }

    /// <summary>Số nguyên ≥ 1; mọi thứ khác (thiếu, chuỗi, số lẻ, ≤ 0) → null.</summary>
    static int? ReadVersion(JsonNode? n)
    {
        if (n is not JsonValue v || v.GetValueKind() != JsonValueKind.Number) return null;
        if (!double.TryParse(n.ToJsonString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) return null;
        if (!double.IsFinite(d) || d != Math.Floor(d) || d < 1 || d > int.MaxValue) return null;
        return (int)d;
    }

    /// <summary>v1: settings.reduceMotion (bool) → reducedMotion; `policy` đơn → policies.{campaign,arena}.
    /// Các trường thiếu (recentRunTx, nextRunSeq, stats.heroUsage, endingSeen) lấy mặc định ở bước sanitize.</summary>
    static void MigrateV1ToV2(JsonObject doc)
    {
        if (doc["settings"] is JsonObject settings && settings["reduceMotion"] is JsonValue rm
            && rm.GetValueKind() is JsonValueKind.True or JsonValueKind.False)
            settings["reducedMotion"] = rm.GetValue<bool>() ? "on" : "system";

        if (doc["policy"] is JsonValue pv && pv.GetValueKind() == JsonValueKind.String)
        {
            var s = pv.GetValue<string>();
            doc["policies"] = new JsonObject { ["campaign"] = s, ["arena"] = s };
        }
        doc["version"] = 2;
    }

    /// <summary>
    /// v2 → v3 (thêm phe + mốc mở đầu tân thủ): hồ sơ cũ chưa từng chọn phe → `faction` null; MỌI tiến độ, tài nguyên,
    /// đội hình, thưởng đã nhận giữ nguyên (không đụng trường nào khác). `onboarding` để trống cho bước sanitize suy ra
    /// (<see cref="Onboarding.Normalize"/>): `common` nếu chưa qua màn nào và tutorial còn `battle`, ngược lại `faction`.
    /// </summary>
    static void MigrateV2ToV3(JsonObject doc)
    {
        doc.Remove("faction");
        doc.Remove("onboarding");
        doc["version"] = 3;
    }

    /// <summary>v3 → v4 (Trạm Tiếp Tế): thêm khối `supply` mặc định; KHÔNG đụng trường nào khác.
    /// Giá trị cụ thể do sanitize điền (mốc null → hồ sơ đã qua z1s3 thấy kho đầy sẵn).</summary>
    static void MigrateV3ToV4(JsonObject doc)
    {
        doc.Remove("supply");
        doc["version"] = 4;
    }
}
