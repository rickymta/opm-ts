using TramCongHuong.Content;

namespace TramCongHuong.Game;

public static class ArenaLadder
{
    /// <summary>Bot + người chơi (id `player`, nameKey null), điểm giảm dần; hoà điểm thì bot đứng trên; rank từ 1.
    /// wins/losses của bot tính theo góc nhìn bot (thắng của bot = thua của người chơi trước bot đó).</summary>
    public static IReadOnlyList<LadderEntry> Build(Profile profile)
    {
        var entries = new List<LadderEntry>();
        foreach (var bot in GameContent.ArenaBots)
        {
            profile.Arena.Bots.TryGetValue(bot.Id, out var rec);
            entries.Add(new LadderEntry
            {
                Id = bot.Id, NameKey = bot.NameKey, IsPlayer = false, Rating = bot.Rating,
                Wins = rec?.Losses ?? 0, Losses = rec?.Wins ?? 0,
            });
        }
        entries.Add(new LadderEntry
        {
            Id = "player", NameKey = null, IsPlayer = true, Rating = profile.Arena.Rating,
            Wins = profile.Arena.Wins, Losses = profile.Arena.Losses,
        });
        return entries
            .OrderByDescending(e => e.Rating).ThenBy(e => e.IsPlayer ? 1 : 0)
            .Select((e, i) => e with { Rank = i + 1 })
            .ToList();
    }
}
