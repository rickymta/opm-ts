import { describe, expect, it } from 'vitest';
import type { LadderEntry } from '../../../../contracts/api';
import {
  arenaTeamUnits,
  botRecord,
  botStanding,
  botTeamUnits,
  campaignProgress,
  firstUnbeatenBot,
  firstWinClaimed,
  isBeaten,
  ladderRows,
  playerEntry,
} from './logic';

const arena = { bots: { b1: { wins: 2, losses: 1, draws: 0 }, b2: { wins: 0, losses: 3, draws: 1 } } };

describe('botRecord / isBeaten', () => {
  it('mặc định 0', () => {
    expect(botRecord(arena, 'zz')).toEqual({ wins: 0, losses: 0, draws: 0 });
    expect(botRecord(arena, 'b1')).toEqual({ wins: 2, losses: 1, draws: 0 });
  });
  it('đã thắng khi wins > 0', () => {
    expect(isBeaten(arena, 'b1')).toBe(true);
    expect(isBeaten(arena, 'b2')).toBe(false);
    expect(isBeaten(arena, 'zz')).toBe(false);
  });
});

const ladder: LadderEntry[] = [
  { id: 'b1', nameKey: 'bot.b1.name', isPlayer: false, rating: 1100, rank: 2, wins: 0, losses: 0 },
  { id: 'player', nameKey: null, isPlayer: true, rating: 1200, rank: 1, wins: 4, losses: 1 },
];

describe('bảng xếp hạng', () => {
  it('tìm người chơi', () => {
    expect(playerEntry(ladder)?.id).toBe('player');
    expect(playerEntry([])).toBeNull();
  });
  it('sắp theo hạng và gán tên', () => {
    const rows = ladderRows(ladder, 'quan');
    expect(rows.map((r) => r.id)).toEqual(['player', 'b1']);
    expect(rows[0]).toMatchObject({ name: 'quan', nameKey: null, isPlayer: true });
    expect(rows[1]).toMatchObject({ name: null, nameKey: 'bot.b1.name' });
  });
});

describe('botTeamUnits', () => {
  it('đổi heroId → defId và sắp theo ô', () => {
    const units = botTeamUnits({
      team: [
        { heroId: 'tia_noi', slot: 4, level: 6 },
        { heroId: 'de_chan', slot: 1, level: 7 },
      ],
    });
    expect(units).toEqual([
      { slot: 1, defId: 'de_chan', level: 7 },
      { slot: 4, defId: 'tia_noi', level: 6 },
    ]);
  });
});

describe('firstWinClaimed', () => {
  it('chỉ theo claimedTx, không theo số trận thắng', () => {
    expect(firstWinClaimed(['arena:b1:first'], 'b1')).toBe(true);
    expect(firstWinClaimed(['arena:b1:first'], 'b2')).toBe(false);
    expect(firstWinClaimed([], 'b1')).toBe(false);
    expect(firstWinClaimed(['arena:b1:repeat'], 'b1')).toBe(false);
  });
});

describe('arenaTeamUnits', () => {
  it('lấy ô có người, cấp từ roster (thiếu → 1)', () => {
    const units = arenaTeamUnits(['a', null, 'b', null, null, null], { a: { level: 7 } });
    expect(units).toEqual([
      { slot: 0, defId: 'a', level: 7 },
      { slot: 2, defId: 'b', level: 1 },
    ]);
  });
  it('trống / thiếu → rỗng', () => {
    expect(arenaTeamUnits([null, null, null, null, null, null], {})).toEqual([]);
    expect(arenaTeamUnits(undefined, {})).toEqual([]);
  });
});

describe('firstUnbeatenBot', () => {
  const bots = [{ id: 'b1' }, { id: 'b2' }];
  it('băng đầu tiên chưa thắng', () => {
    expect(firstUnbeatenBot(bots, { bots: { b1: { wins: 1, losses: 0, draws: 0 } } })?.id).toBe('b2');
  });
  it('thắng hết → băng đầu tiên; không có băng → null', () => {
    const all = { bots: { b1: { wins: 1, losses: 0, draws: 0 }, b2: { wins: 3, losses: 0, draws: 0 } } };
    expect(firstUnbeatenBot(bots, all)?.id).toBe('b1');
    expect(firstUnbeatenBot([], all)).toBeNull();
  });
});

describe('botStanding', () => {
  it('đứng trên / dưới người chơi', () => {
    expect(botStanding(ladder, 'b1')).toEqual({ rank: 2, relation: 'below' });
    const above: LadderEntry[] = [
      { id: 'b1', nameKey: 'k', isPlayer: false, rating: 1300, rank: 1, wins: 0, losses: 0 },
      { id: 'player', nameKey: null, isPlayer: true, rating: 1200, rank: 2, wins: 0, losses: 0 },
    ];
    expect(botStanding(above, 'b1')).toEqual({ rank: 1, relation: 'above' });
  });
  it('không có mục / không có người chơi', () => {
    expect(botStanding(ladder, 'zz')).toBeNull();
    expect(botStanding([ladder[0]!], 'b1')).toEqual({ rank: 2, relation: 'unknown' });
  });
});

describe('campaignProgress', () => {
  it('đếm màn đã qua', () => {
    expect(campaignProgress(['s1', 's2', 's3'], { s1: { clears: 2 }, s2: { clears: 0 } })).toEqual({ cleared: 1, total: 3 });
  });
});

import { initialBotId, ratingGap, stepIndex } from './logic';

describe('băng chọn sẵn (4.11)', () => {
  const bots = [
    { id: 'b1', rating: 1000 },
    { id: 'b2', rating: 1100 },
    { id: 'b3', rating: 1300 },
  ];
  it('băng chưa thắng có điểm gần nhất', () => {
    expect(initialBotId(bots, { bots: {} }, 1120)).toBe('b2');
    expect(initialBotId(bots, { bots: { b2: { wins: 1, losses: 0, draws: 0 } } }, 1120)).toBe('b1');
  });
  it('hoà khoảng cách → băng đứng trước', () => {
    expect(initialBotId(bots, { bots: {} }, 1050)).toBe('b1');
  });
  it('đã thắng hết → băng đầu; không có băng → null', () => {
    const won = { bots: { b1: { wins: 1, losses: 0, draws: 0 }, b2: { wins: 2, losses: 0, draws: 0 }, b3: { wins: 1, losses: 0, draws: 0 } } };
    expect(initialBotId(bots, won, 1100)).toBe('b1');
    expect(initialBotId([], { bots: {} }, 1000)).toBeNull();
  });
  it('chênh điểm và bước danh sách', () => {
    expect(ratingGap(1200, 1000)).toEqual({ kind: 'above', points: 200 });
    expect(ratingGap(900, 1000)).toEqual({ kind: 'below', points: 100 });
    expect(ratingGap(1000, 1000)).toEqual({ kind: 'even', points: 0 });
    expect(stepIndex(4, 3, 1)).toBe(3);
    expect(stepIndex(4, 0, -1)).toBe(0);
    expect(stepIndex(4, 1, 1)).toBe(2);
  });
});
