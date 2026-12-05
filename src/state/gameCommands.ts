import { isApiFailure, RETRYABLE_CODES } from '../api/transport';
import type { GameTransport } from '../api/transport';
import type { GuildView } from '../contracts/guild';
import { resendAlreadyDone, resendCandidate } from './guildStore';
import { t } from '../i18n';
import { createStore } from './createStore';
import type { CommandName, CommandResult, GameCommands, ToastStore } from './types';

/**
 * Phân loại lệnh theo tính lũy đẳng khi GỬI LẠI. Server đẩy hub TRƯỚC khi trả 202, nên một phản
 * hồi bị mất (504 / rớt mạng sau commit) có thể nghĩa là lệnh ĐÃ được áp dụng.
 *  - `safe`: gửi lại vô hại (đồng bộ, hoặc server từ chối bản lặp: đã ký / đã có trận / cờ đã đặt)
 *    → lỗi thử lại được hiện toast "Thử lại".
 *  - `unsafe`: gửi lại có thể áp dụng HAI lần (lên cấp, xoá hồ sơ) hoặc ghi đè trạng thái mới hơn
 *    (đội hình, chính sách) → KHÔNG cho gửi lại; đồng bộ lại rồi báo "chưa chắc đã ghi nhận".
 *  - `inline`: gửi lại vô hại (như `safe`) NHƯNG lỗi do màn hình tự hiện tại chỗ và tự có nút thử lại
 *    (gọi lại chính lệnh) → `run` KHÔNG đẩy toast nào (cả lỗi thử lại được lẫn lỗi nghiệp vụ như
 *    `factionAlreadyChosen` / `validation`), chỉ trả `{ ok: false, code, error }`. Hiện chỉ `chooseFaction`.
 * (Hành động / bỏ cuộc trong trận nằm ở battleStore, được bảo vệ bằng `expectedSeq`.)
 */
export const COMMAND_RESEND_SAFETY: Readonly<Record<CommandName, 'safe' | 'unsafe' | 'inline'>> = {
  sync: 'safe',
  startBattle: 'safe',
  signContract: 'safe',
  tutorialRewardSeen: 'safe',
  tutorialSkip: 'safe',
  endingSeen: 'safe',
  onboardingCommonSeen: 'safe',
  onboardingMentorSeen: 'safe',
  chooseFaction: 'inline',
  levelUp: 'unsafe',
  resetProfile: 'unsafe',
  setFormation: 'unsafe',
  setPolicy: 'unsafe',
  // Gửi lại không bao giờ nhận lại cùng khoảng thời gian / cùng rương (tệ nhất 409).
  collectSupply: 'safe',
  claimSupplyDaily: 'safe',
  // Bang Hội (5.2): bản lặp bị server từ chối bằng mã nghiệp vụ hoặc là no-op; `raidGuildBoss` được `requestId` bảo vệ.
  guildSync: 'safe',
  createGuild: 'safe',
  joinGuild: 'safe',
  leaveGuild: 'safe',
  disbandGuild: 'safe',
  promoteMember: 'safe',
  demoteMember: 'safe',
  kickMember: 'safe',
  transferLeadership: 'safe',
  donateGuild: 'safe',
  claimGuildQuest: 'safe',
  claimGuildReward: 'safe',
  raidGuildBoss: 'safe',
  // Ghi đè bảng tin mới hơn của người khác / mua thêm một lượt.
  updateGuildSettings: 'unsafe',
  buyGuildOffer: 'unsafe',
};

export function createGameCommands(deps: {
  transport: GameTransport;
  toasts: ToastStore;
  guildView?: () => GuildView | null;
  /** Chờ `guildUpdated` kế tiếp (hoặc một `guildSync`) tối đa vài giây; dùng khi quyết định kết quả gửi lại. */
  settleGuildView?: () => Promise<void>;
}): GameCommands {
  const { transport, toasts } = deps;
  const pending = createStore<Partial<Record<CommandName, number>>>({});

  function bump(name: CommandName, delta: number): void {
    pending.set((p) => {
      const next = { ...p, [name]: Math.max(0, (p[name] ?? 0) + delta) };
      if (next[name] === 0) delete next[name];
      return next;
    });
  }

  /** Chạy lệnh; không ném. Lỗi thử lại được → toast với nút chạy lại ĐÚNG lệnh này. */
  async function run(name: CommandName, fn: () => Promise<void>, isRetry = false): Promise<CommandResult> {
    bump(name, 1);
    try {
      await fn();
      return { ok: true };
    } catch (error) {
      const failure = isApiFailure(error) ? error : null;
      const code = failure?.code ?? 'internal';
      // Gửi lại sau khi lần đầu đã commit: mã "đã xong" + view đúng trạng thái đích ⇒ thành công.
      if (isRetry && resendCandidate(name, code)) {
        // Lần đầu có thể đã commit mà `guildUpdated` chưa về: nếu view chưa phản ánh, chờ bản kế tiếp (có giới hạn) rồi mới quyết định.
        if (!resendAlreadyDone(name, code, deps.guildView?.() ?? null) && deps.settleGuildView) await deps.settleGuildView();
        if (resendAlreadyDone(name, code, deps.guildView?.() ?? null)) return { ok: true };
      }
      if (COMMAND_RESEND_SAFETY[name] === 'inline') {
        // Màn hình tự xử lý lỗi tại chỗ: không toast, không đồng bộ.
      } else if (RETRYABLE_CODES.includes(code) && COMMAND_RESEND_SAFETY[name] === 'unsafe') {
        // Không biết lệnh đã được áp dụng chưa: lấy trạng thái thật, không đề nghị gửi lại.
        try {
          await transport.sync();
        } catch {
          // im lặng: toast bên dưới đã nói rõ là chưa chắc
        }
        toasts.push({ kind: 'info', message: t('common.unconfirmedSynced'), sticky: true });
      } else if (RETRYABLE_CODES.includes(code)) {
        toasts.push({
          kind: 'error',
          message: t(`error.${code}`),
          action: {
            label: t('common.retry'),
            run: () => {
              void run(name, fn, true);
            },
          },
        });
      }
      return { ok: false, code, error: failure?.error ?? null };
    } finally {
      bump(name, -1);
    }
  }

  return {
    pending,
    sync: () => run('sync', () => transport.sync()),
    levelUp: (heroId) => run('levelUp', () => transport.levelUp(heroId)),
    setFormation: (kind, slots) => run('setFormation', () => transport.setFormation(kind, slots)),
    setPolicy: (kind, policy) => run('setPolicy', () => transport.setPolicy(kind, policy)),
    signContract: (id) => run('signContract', () => transport.signContract(id)),
    tutorialRewardSeen: () => run('tutorialRewardSeen', () => transport.tutorialRewardSeen()),
    tutorialSkip: () => run('tutorialSkip', () => transport.tutorialSkip()),
    endingSeen: () => run('endingSeen', () => transport.endingSeen()),
    onboardingCommonSeen: () => run('onboardingCommonSeen', () => transport.onboardingCommonSeen()),
    chooseFaction: (faction) => run('chooseFaction', () => transport.chooseFaction(faction)),
    onboardingMentorSeen: () => run('onboardingMentorSeen', () => transport.onboardingMentorSeen()),
    resetProfile: () => run('resetProfile', () => transport.resetProfile()),
    collectSupply: () => run('collectSupply', () => transport.collectSupply()),
    claimSupplyDaily: () => run('claimSupplyDaily', () => transport.claimSupplyDaily()),
    startBattle: (req) => run('startBattle', () => transport.startBattle(req)),
    guildSync: () => run('guildSync', () => transport.guildSync()),
    createGuild: (req) => run('createGuild', () => transport.createGuild(req)),
    joinGuild: (id) => run('joinGuild', () => transport.joinGuild(id)),
    leaveGuild: () => run('leaveGuild', () => transport.leaveGuild()),
    disbandGuild: () => run('disbandGuild', () => transport.disbandGuild()),
    updateGuildSettings: (patch) => run('updateGuildSettings', () => transport.updateGuildSettings(patch)),
    promoteMember: (userId) => run('promoteMember', () => transport.promoteMember(userId)),
    demoteMember: (userId) => run('demoteMember', () => transport.demoteMember(userId)),
    kickMember: (userId) => run('kickMember', () => transport.kickMember(userId)),
    transferLeadership: (userId) => run('transferLeadership', () => transport.transferLeadership(userId)),
    donateGuild: (tier) => run('donateGuild', () => transport.donate(tier)),
    claimGuildQuest: (questId) => run('claimGuildQuest', () => transport.claimGuildQuest(questId)),
    raidGuildBoss: (requestId) => run('raidGuildBoss', () => transport.raidGuildBoss(requestId)),
    buyGuildOffer: (offerId) => run('buyGuildOffer', () => transport.buyGuildOffer(offerId)),
    claimGuildReward: (id) => run('claimGuildReward', () => transport.claimGuildReward(id)),
  };
}
