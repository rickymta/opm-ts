/**
 * Bảo đảm mọi khoá i18n TĨNH dùng trong `src/ui/screens/meta/` đều có trong `meta.json` hoặc
 * `common.json`:
 *  - `t('…')`, `tOr('…', '…')` với chuỗi thường;
 *  - mọi chuỗi thường có dạng khoá của meta (`hub.*`, `formation.*`, `meta.*`…) — vd. khoá đặt
 *    trong bảng dữ liệu rồi mới đưa vào `t()`;
 *  - khoá ĐỘNG dạng template (`t(\`hub.card.${step}.title\`)`): phải có ít nhất một khoá khớp mẫu.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import metaStrings from '../../../../locales/vi/meta.json';
import commonStrings from '../../../../locales/vi/common.json';

const ROOT = dirname(fileURLToPath(import.meta.url));
const META_PREFIXES = [
  'login',
  'intro',
  'hub',
  'campaign',
  'roster',
  'formation',
  'result',
  'contracts',
  'arena',
  'settings',
  'ending',
  'drill',
  'supply',
  'guild',
  'meta',
] as const;

const known = new Set<string>([...Object.keys(metaStrings), ...Object.keys(commonStrings)]);
const metaKeys = Object.keys(metaStrings as Record<string, string>);

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

/** Bỏ chú thích để không bắt nhầm ví dụ trong lời giải thích. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

interface Usage {
  file: string;
  key: string;
}

const KEY_SHAPE = new RegExp(`^(?:${META_PREFIXES.join('|')})\\.[A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)*$`);
const TEMPLATE_SHAPE = new RegExp(`^(?:${META_PREFIXES.join('|')})\\.`);

function collect(): { statics: Usage[]; templates: Usage[] } {
  const statics: Usage[] = [];
  const templates: Usage[] = [];
  for (const path of sourceFiles(ROOT)) {
    const file = relative(ROOT, path);
    const source = stripComments(readFileSync(path, 'utf8'));
    // t('key') / tOr('key', 'fallback') — khoá bất kỳ (kể cả của common.json).
    for (const match of source.matchAll(/\bt(?:Or)?\(\s*(['"])([^'"`$\n]+?)\1/g)) {
      statics.push({ file, key: match[2]! });
    }
    for (const match of source.matchAll(/\btOr\(\s*(['"])[^'"`\n]+?\1\s*,\s*(['"])([^'"`$\n]+?)\2/g)) {
      statics.push({ file, key: match[3]! });
    }
    // Mọi chuỗi thường có dạng khoá meta.
    for (const match of source.matchAll(/(['"])([A-Za-z0-9_.]+)\1/g)) {
      if (KEY_SHAPE.test(match[2]!)) statics.push({ file, key: match[2]! });
    }
    // Template có nội suy.
    for (const match of source.matchAll(/`([^`\n]*\$\{[^`\n]*)`/g)) {
      if (TEMPLATE_SHAPE.test(match[1]!)) templates.push({ file, key: match[1]! });
    }
  }
  return { statics, templates };
}

function templateToRegExp(template: string): RegExp {
  const parts = template.split(/\$\{[^}]*\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${parts.join('[A-Za-z0-9_.]+')}$`);
}

describe('khoá i18n của các màn meta', () => {
  const { statics, templates } = collect();

  it('tìm thấy khoá để kiểm (bộ quét còn hoạt động)', () => {
    expect(statics.length).toBeGreaterThan(5);
  });

  it('mọi khoá tĩnh đều có trong meta.json hoặc common.json', () => {
    const missing = statics.filter((usage) => !known.has(usage.key)).map((usage) => `${usage.file}: ${usage.key}`);
    expect([...new Set(missing)].sort()).toEqual([]);
  });

  it('mọi khoá động (template) có ít nhất một khoá khớp', () => {
    const missing = templates
      .filter((usage) => {
        const pattern = templateToRegExp(usage.key);
        return !metaKeys.some((key) => pattern.test(key));
      })
      .map((usage) => `${usage.file}: ${usage.key}`);
    expect([...new Set(missing)].sort()).toEqual([]);
  });

  it('khoá trong meta.json chỉ dùng tiền tố của các màn meta và không rỗng', () => {
    const bad = Object.entries(metaStrings as Record<string, string>)
      .filter(([key, value]) => !KEY_SHAPE.test(key) || value.trim().length === 0)
      .map(([key]) => key);
    expect(bad).toEqual([]);
  });

  it('các họ khoá dự phòng đủ mọi biến thể', () => {
    const families: Record<string, readonly string[]> = {
      'meta.skillKind': ['basic', 'active', 'passive', 'scripted'],
      'meta.range': [
        'none',
        'self',
        'enemy.single',
        'enemy.single.pierce',
        'enemy.column',
        'enemy.row',
        'enemy.row.pierce',
        'enemy.all',
        'ally.single',
        'ally.column',
        'ally.row',
        'ally.all',
      ],
      // Họ khoá động của từng màn (test "template" chỉ đòi MỘT khoá khớp nên phải liệt kê đủ ở đây).
      'hub.card': ['battle', 'reward', 'recruit', 'levelUp', 'nextBattle'].flatMap((step) => [
        `${step}.title`,
        `${step}.body`,
        `${step}.action`,
      ]),
      'hub.zone': ['locked', 'open', 'cleared'],
      'hub.shortcut': ['campaign', 'roster', 'contracts', 'arena'],
      'hub.other.tutorial': ['battle', 'reward', 'recruit', 'levelUp', 'nextBattle'],
      'hub.resource': ['materials', 'tokens'],
      'campaign.zone.state': ['locked', 'open', 'secured'],
      'campaign.stage.state': ['locked', 'open', 'cleared'],
      'contracts.state': ['signed', 'available', 'locked'],
      'contracts.kind': ['survival', 'protect'],
      'result.reason': ['enemiesDefeated', 'alliesDefeated', 'deviceDestroyed', 'survived', 'timeoutScore'],
      'result.rewardKind': ['firstClear', 'replay', 'arenaFirstWin', 'arenaRepeat'],
      'result.noReward': ['victory', 'defeat', 'draw', 'forfeited'],
      'result.stat': ['damageDealt', 'healingDone', 'shieldGiven', 'energyWasted', 'unitsLost'],
      'formation.msg': [
        'selectedHero',
        'selectedSlot',
        'selectedEmpty',
        'deselected',
        'placed',
        'moved',
        'swapped',
        'replaced',
        'blocked',
        'limit',
        'removed',
        'auto',
        'cleared',
      ],
      'formation.threat': ['column', 'row', 'rowPierce', 'pierce', 'all'].flatMap((kind) => [
        `${kind}.name`,
        `${kind}.desc`,
        `${kind}.toggle`,
      ]),
      'roster.compare': ['more', 'less', 'equal'],
      'arena.hint': ['above', 'below', 'even'],
      'result.milestone.go': ['zone', 'contract', 'challenge', 'arena', 'stage'],
      'intro.common': ['1', '2', '3', '4'],
      'intro.progress': ['common', 'faction', 'mentor'],
      'intro.faction.preview': ['marine', 'pirate'],
      'intro.faction.cardHint': ['marine', 'pirate'],
      'intro.mentor.marine': ['1', '2', '3', 'returning'],
      'intro.mentor.pirate': ['1', '2', '3', 'returning'],
      // Họ khoá của common.json mà các màn meta tra động.
      role: ['tank', 'striker', 'healer', 'support', 'controller', 'minion', 'boss', 'device'],
      formationError: ['notOwned', 'duplicateHero', 'tooManyUnits', 'emptyTeam', 'slotBlocked', 'invalidSlot'],
      stat: ['hp', 'atk', 'def', 'spd'],
      res: ['materials', 'tokens'],
      policy: ['reserve.name', 'reserve.desc', 'fortify.name', 'fortify.desc'],
      mentor: ['mentor_common', 'mentor_marine', 'mentor_pirate'].flatMap((id) => [`${id}.name`, `${id}.title`]),
      faction: ['marine.name', 'marine.desc', 'pirate.name', 'pirate.desc', 'note'],
      error: [
        'usernameInvalid',
        'passwordTooShort',
        'formationInvalid',
        'notEnoughMaterials',
        'notEnoughTokens',
        'maxLevel',
        'notOwned',
        'invalidCredentials',
        'locked',
        'usernameTaken',
        'alreadySigned',
        'battleInProgress',
        'rateLimited',
        'saveFailed',
        'internal',
        'network',
      ],
    };
    const missing: string[] = [];
    for (const [prefix, suffixes] of Object.entries(families)) {
      for (const suffix of suffixes) {
        if (!known.has(`${prefix}.${suffix}`)) missing.push(`${prefix}.${suffix}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
