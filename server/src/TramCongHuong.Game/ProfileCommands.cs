namespace TramCongHuong.Game;

public static class ProfileCommands
{
    public static Profile ApplySettings(Profile profile, SettingsPatch patch)
    {
        var p = ProfileJson.Clone(profile);
        var s = p.Settings;
        if (patch.Muted is { } m) s.Muted = m;
        if (patch.Volume is { } v) s.Volume = double.IsNaN(v) ? s.Volume : Math.Clamp(v, 0, 1);
        if (patch.ReducedMotion is { } r) s.ReducedMotion = r;
        if (patch.BattleSpeed is { } b) s.BattleSpeed = b;
        if (patch.AutoBattle is { } a) s.AutoBattle = a;
        if (patch.LogCollapsed is { } l) s.LogCollapsed = l;
        return p;
    }

    public static Profile EndingSeen(Profile profile)
    {
        var p = ProfileJson.Clone(profile);
        p.EndingSeen = true;
        return p;
    }

    /// <summary>Hồ sơ mới (kể cả phe: faction null, onboarding `common`), GIỮ settings âm thanh/chuyển động (muted, volume, reducedMotion) và `supply.lastDailyDay`.</summary>
    public static Profile Reset(Profile profile)
    {
        var p = ProfileFactory.CreateDefault();
        p.Settings.Muted = profile.Settings.Muted;
        p.Settings.Volume = profile.Settings.Volume;
        p.Settings.ReducedMotion = profile.Settings.ReducedMotion;
        // Giữ ngày rương gần nhất: đặt lại hồ sơ không mở lại được rương của cùng ngày.
        p.Supply.LastDailyDay = profile.Supply.LastDailyDay;
        return p;
    }
}
