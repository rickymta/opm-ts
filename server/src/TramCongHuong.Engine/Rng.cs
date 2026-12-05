namespace TramCongHuong.Engine;

/// <summary>RNG mulberry32 có seed. Trạng thái là một số uint lưu trong BattleState.RngState.</summary>
public static class Rng
{
    public static uint Create(uint seed) => seed;

    /// <summary>Trả số thực [0, 1) và trạng thái kế tiếp.</summary>
    public static (double Value, uint State) Next(uint state)
    {
        unchecked
        {
            state += 0x6D2B79F5u;
            uint t = state;
            t = (t ^ (t >> 15)) * (t | 1u);
            t ^= t + (t ^ (t >> 7)) * (t | 61u);
            return ((t ^ (t >> 14)) / 4294967296.0, state);
        }
    }

    /// <summary>Băm chuỗi thành seed 32 bit ổn định (FNV-1a), dùng để sinh seed từ runId.</summary>
    public static uint HashSeed(string text)
    {
        unchecked
        {
            uint h = 2166136261u;
            foreach (char c in text) { h ^= c; h *= 16777619u; }
            return h;
        }
    }
}
