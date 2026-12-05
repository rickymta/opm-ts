/** Mỗi hàm một endpoint trong bảng của `contracts/api.ts`. */
import type {
  AuthRequest,
  AuthResponse,
  BattleActionRequest,
  ChooseFactionRequest,
  ContentCatalog,
  ResetProfileRequest,
  SetFormationRequest,
  SetPolicyRequest,
  SettingsPatch,
  StartBattleRequest,
} from '../contracts/api';
import type { PolicyId } from '../contracts/battle';
import type { HeroId } from '../contracts/content';
import type { FactionId, FormationSlots } from '../contracts/profile';
import type {
  CreateGuildRequest,
  DisbandGuildRequest,
  DonateRequest,
  GuildDirectoryPage,
  GuildDonationTier,
  GuildLogPage,
  GuildPublicView,
  GuildSettingsPatch,
  RaidRequest,
} from '../contracts/guild';
import type { Http } from './http';
import type { FormationKind } from './transport';

const enc = encodeURIComponent;

export function createCommands(http: Http) {
  const { request } = http;
  return {
    register: (req: AuthRequest) => request<AuthResponse>('POST', '/api/auth/register', req, { auth: false }),
    login: (req: AuthRequest) => request<AuthResponse>('POST', '/api/auth/login', req, { auth: false }),
    getContent: () => request<ContentCatalog>('GET', '/api/content', undefined, { auth: false }),
    sync: () => request<void>('POST', '/api/session/sync'),
    levelUp: (heroId: HeroId) => request<void>('POST', `/api/roster/${enc(heroId)}/level-up`),
    setFormation: (kind: FormationKind, slots: FormationSlots) => {
      const body: SetFormationRequest = { slots };
      return request<void>('PUT', `/api/formations/${enc(kind)}`, body);
    },
    setPolicy: (kind: FormationKind, policy: PolicyId) => {
      const body: SetPolicyRequest = { policy };
      return request<void>('PUT', `/api/policies/${enc(kind)}`, body);
    },
    signContract: (contractId: string) => request<void>('POST', `/api/contracts/${enc(contractId)}/sign`),
    patchSettings: (patch: SettingsPatch) => request<void>('PATCH', '/api/settings', patch),
    tutorialRewardSeen: () => request<void>('POST', '/api/tutorial/reward-seen'),
    tutorialSkip: () => request<void>('POST', '/api/tutorial/skip'),
    endingSeen: () => request<void>('POST', '/api/profile/ending-seen'),
    onboardingCommonSeen: () => request<void>('POST', '/api/onboarding/common-seen'),
    chooseFaction: (faction: FactionId) => {
      const body: ChooseFactionRequest = { faction };
      return request<void>('POST', '/api/onboarding/faction', body);
    },
    onboardingMentorSeen: () => request<void>('POST', '/api/onboarding/mentor-seen'),
    resetProfile: () => {
      const body: ResetProfileRequest = { confirm: true };
      return request<void>('POST', '/api/profile/reset', body);
    },
    collectSupply: () => request<void>('POST', '/api/supply/collect'),
    claimSupplyDaily: () => request<void>('POST', '/api/supply/daily'),
    startBattle: (req: StartBattleRequest) => request<void>('POST', '/api/battles', req),

    // Bang Hội (docs/DAC-TA-BANG-HOI.md 4.1)
    searchGuilds: (q: string, page: number, onlyOpen: boolean) => {
      const params = new URLSearchParams({ q, page: String(page), onlyOpen: String(onlyOpen) });
      return request<GuildDirectoryPage>('GET', `/api/guilds?${params.toString()}`);
    },
    getGuild: (id: string) => request<GuildPublicView>('GET', `/api/guilds/${enc(id)}`),
    getGuildLog: (beforeId: number) => {
      const params = new URLSearchParams({ beforeId: String(beforeId) });
      return request<GuildLogPage>('GET', `/api/guild/log?${params.toString()}`);
    },
    guildSync: () => request<void>('POST', '/api/guild/sync'),
    createGuild: (req: CreateGuildRequest) => request<void>('POST', '/api/guilds', req),
    joinGuild: (id: string) => request<void>('POST', `/api/guilds/${enc(id)}/join`),
    leaveGuild: () => request<void>('POST', '/api/guild/leave'),
    disbandGuild: () => {
      const body: DisbandGuildRequest = { confirm: true };
      return request<void>('POST', '/api/guild/disband', body);
    },
    updateGuildSettings: (patch: GuildSettingsPatch) => request<void>('PATCH', '/api/guild/settings', patch),
    promoteMember: (userId: string) => request<void>('POST', `/api/guild/members/${enc(userId)}/promote`),
    demoteMember: (userId: string) => request<void>('POST', `/api/guild/members/${enc(userId)}/demote`),
    kickMember: (userId: string) => request<void>('POST', `/api/guild/members/${enc(userId)}/kick`),
    transferLeadership: (userId: string) => request<void>('POST', `/api/guild/members/${enc(userId)}/transfer`),
    donate: (tier: GuildDonationTier) => {
      const body: DonateRequest = { tier };
      return request<void>('POST', '/api/guild/donate', body);
    },
    claimGuildQuest: (questId: string) => request<void>('POST', `/api/guild/quests/${enc(questId)}/claim`),
    raidGuildBoss: (requestId: string) => {
      const body: RaidRequest = { requestId };
      return request<void>('POST', '/api/guild/boss/raid', body);
    },
    buyGuildOffer: (offerId: string) => request<void>('POST', `/api/guild/shop/${enc(offerId)}/buy`),
    claimGuildReward: (claimableId: string) => request<void>('POST', `/api/guild/claimables/${enc(claimableId)}/claim`),
    battleAction: (battleId: string, req: BattleActionRequest) =>
      request<void>('POST', `/api/battles/${enc(battleId)}/actions`, req),
    forfeit: (battleId: string) => request<void>('POST', `/api/battles/${enc(battleId)}/forfeit`),
  };
}

export type Commands = ReturnType<typeof createCommands>;
