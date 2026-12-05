/**
 * Controller của THƯ MỤC bang + lập bang (chưa vào bang) — MỘT controller cho `GuildDirectoryScenePanel` và
 * `GuildDirectoryScreenPanel` (docs/DAC-TA-BANG-HOI.md 5.7, 6.3). Giữ: tải thư mục, tìm / lọc, chọn bang (tự chọn bang đầu có thể
 * gia nhập), chi tiết bang (Q2), gia nhập + lý do khoá + đếm ngược hạn chờ (`useServerNow`), thưởng chờ nhận, và hộp thoại LẬP BANG:
 * bản nháp (`createDraft`), kiểm tên tại chỗ (sau 400 ms ngừng gõ hoặc khi rời ô), lỗi server cạnh ô, phí + số ĐV đang có, gửi lệnh.
 * Panel không gọi `game.commands`; mọi luật hiển thị nằm ở đây hoặc ở `createDraft.ts` / `directoryLogic.ts` (thuần, có test).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GuildClaimable, GuildDirectoryEntry, GuildEmblemId, GuildPublicView } from '../../../../../contracts/guild';
import { useAuth, useGuild, useGuildView, useServerNow } from '../../../../../state/hooks';
import { formatNumber } from '../../_shared/format';
import { t, useContentIndex, useGame, useProfileView } from '../../_shared/platform';
import { formatDuration, joinBlock, msUntil } from '../logic';
import type { JoinBlock } from '../logic';
import { useGuildAction } from '../useGuildAction';
import { checkMotto, checkName, createDraft, isMottoServerError, missingMaterials, serverNameIssue, submitBlock } from './createDraft';
import type { MottoIssue, NameIssue, SubmitBlock } from './createDraft';
import { listKeyTarget } from './directoryLogic';

/** Lần tải thư mục gần nhất (module): chống tải lặp — giới hạn 30 truy vấn/phút dùng chung cho danh sách và chi tiết. */
const REFRESH_MIN_MS = 5000;
let lastFetch: { at: number; key: string } | null = null;
const queryKey = (q: string, onlyOpen: boolean): string => `${q}\u0000${onlyOpen ? 1 : 0}`;

export function useGuildDirectoryController() {
  const game = useGame();
  const { directory, detail } = useGuild();
  const view = useGuildView();
  const auth = useAuth();
  const content = useContentIndex();
  const config = content.catalog.guild;
  const profile = useProfileView();
  const personal = view?.personal;
  const cooldownUntil = personal?.joinCooldownUntil ?? null;
  // Đếm ngược sống: mỗi giây khi còn hạn chờ, thưa hơn khi không có.
  const now = useServerNow(cooldownUntil ? 1000 : 30_000);
  const [q, setQ] = useState(directory.q);
  const [onlyOpen, setOnlyOpen] = useState(directory.onlyOpen);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const joinAction = useGuildAction();
  const createAction = useGuildAction();
  const claimAction = useGuildAction();
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const autoSelected = useRef(false);

  const waitFresh = useRef(false);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;
  /**
   * Tải lại thư mục (giữ hàng cũ trên màn trong lúc tải): bỏ qua khi đang tải, hoặc khi cùng truy vấn vừa tải < 5 giây
   * (trừ khi `force` — người bấm Tìm/Thử lại/đổi bộ lọc). Tải lại cả chi tiết bang đang chọn.
   */
  const refresh = (force = false): boolean => {
    const dir = game.guild.get().directory;
    if (dir.status === 'loading') return false;
    const key = queryKey(dir.q, dir.onlyOpen);
    if (!force && dir.status === 'ready' && lastFetch && lastFetch.key === key && Date.now() - lastFetch.at < REFRESH_MIN_MS) return false;
    lastFetch = { at: Date.now(), key };
    void game.guild.search(dir.q, dir.onlyOpen);
    if (selectedRef.current) void game.guild.openDetail(selectedRef.current);
    return true;
  };
  // Mỗi lần thư mục thành màn đang mở (vào #/guild chưa có bang, quay lại sau rời / bị mời rời / giải tán, từ cảnh khác về): tải lại.
  useEffect(() => {
    if (refresh()) waitFresh.current = true;
    // Rời thư mục (vào sảnh, sang cảnh khác) làm kết quả cũ hết giá trị: lần mở lại luôn tải lại (vẫn một chuyến bay một lúc).
    return () => {
      lastFetch = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  const items = directory.items;
  // Tự chọn bang đầu tiên có thể gia nhập (mở, còn chỗ) trong trang 1 — một lần, sau khi lần tải lại đầu tiên xong.
  useEffect(() => {
    if (waitFresh.current) {
      if (directory.status === 'loading') waitFresh.current = false;
      return;
    }
    if (autoSelected.current || directory.status !== 'ready') return;
    autoSelected.current = true;
    const first = items.find((e) => e.open && e.memberCount < e.capacity);
    if (first) setSelectedId(first.id);
  }, [directory.status, items]);
  useEffect(() => {
    void game.guild.openDetail(selectedId);
  }, [game, selectedId]);

  const selected: GuildDirectoryEntry | null = items.find((e) => e.id === selectedId) ?? null;
  const publicView: GuildPublicView | null = selected && detail.id === selected.id && detail.status === 'ready' ? detail.data : null;
  const cooldownMs = msUntil(cooldownUntil, now);
  const block: JoinBlock | null = selected ? joinBlock(selected, cooldownUntil, now) : null;
  const joinReason = block === 'closed'
    ? t('guild.dir.joinBlocked.closed')
    : block === 'full' && selected
      ? t('guild.dir.joinBlocked.full', { max: selected.capacity })
      : block === 'cooldown'
        ? t('guild.dir.joinBlocked.cooldown', { time: formatDuration(cooldownMs) })
        : null;
  const cooldownText = cooldownMs > 0 ? t('guild.dir.joinBlocked.cooldown', { time: formatDuration(cooldownMs) }) : null;

  // ── Hộp thoại lập bang ──
  const draft = useSyncExternalStore(createDraft.subscribe, createDraft.get);
  const [createOpen, setCreateOpen] = useState(false);
  const [settledName, setSettledName] = useState<string | null>(null);
  const [serverName, setServerName] = useState<{ name: string; issue: NameIssue | 'taken' } | null>(null);
  const [serverMotto, setServerMotto] = useState<{ motto: string; text: string } | null>(null);
  const nameMin = config.nameMinLength;
  const nameMax = config.nameMaxLength;
  const mottoMax = config.mottoMaxLength;
  const cost = config.createCostMaterials;
  const materials = profile.profile.resources.materials;

  // Xoá bản nháp khi đăng xuất / hết phiên.
  useEffect(() => {
    if (auth.status === 'anonymous') createDraft.reset();
  }, [auth.status]);
  // Kiểm tên sau 400 ms ngừng gõ (tên rỗng chưa báo lỗi cho tới khi rời ô).
  useEffect(() => {
    if (!createOpen || draft.name === '') return undefined;
    const id = setTimeout(() => setSettledName(draft.name), 400);
    return () => clearTimeout(id);
  }, [createOpen, draft.name]);

  const nameCheck = checkName(draft.name);
  const mottoCheck = checkMotto(draft.motto);
  const localIssue: NameIssue | null = settledName === draft.name && !nameCheck.ok ? nameCheck.issue : null;
  const serverIssue = serverName && serverName.name === draft.name ? serverName.issue : null;
  const issue = serverIssue ?? localIssue;
  const nameError = issue
    ? issue === 'taken' ? t('guild.create.error.taken') : t(`guild.create.error.${issue}`, { min: nameMin, max: nameMax })
    : null;
  const mottoText = (issue: MottoIssue): string => (issue === 'blocked' ? t('guild.create.error.mottoBlocked') : t('guild.create.error.motto', { max: mottoMax }));
  const mottoError = serverMotto && serverMotto.motto === draft.motto
    ? serverMotto.text
    : mottoCheck.ok ? null : mottoText(mottoCheck.issue);
  const blockKind: SubmitBlock | null = submitBlock({
    nameOk: nameCheck.ok && serverIssue === null,
    mottoOk: mottoCheck.ok,
    cooldownMs,
    materials,
    cost,
    busy: createAction.busy,
  });
  const short = missingMaterials(materials, cost);
  /** Lỗi chung của hộp thoại (không thuộc ô tên/khẩu hiệu): 429, hạn chờ, thiếu ĐV từ server… */
  const createGeneralError = createAction.error && serverIssue === null && !(serverMotto && serverMotto.motto === draft.motto) ? createAction.error : null;

  const createOpenAction = (): void => {
    createAction.clear();
    setServerName(null);
    setServerMotto(null);
    setCreateOpen(true);
  };
  const submitCreate = async (): Promise<void> => {
    if (blockKind || !nameCheck.ok || !mottoCheck.ok) return;
    const name = nameCheck.name;
    const submittedName = draft.name;
    const submittedMotto = draft.motto;
    setSettledName(draft.name);
    const result = await createAction.run(
      () => game.commands.createGuild({ name, emblemId: draft.emblemId, motto: mottoCheck.text }),
      () => {
        game.toasts.push({ kind: 'success', message: t('guild.create.ok', { name }) });
        createDraft.reset();
        setCreateOpen(false);
      },
    );
    if (result.ok) return;
    const detailText = result.error?.detail ?? null;
    const nameIssue = serverNameIssue(result.code, detailText);
    if (nameIssue) setServerName({ name: submittedName, issue: nameIssue });
    else if (isMottoServerError(result.code, detailText)) {
      setServerMotto({ motto: submittedMotto, text: mottoText(detailText === 'motto:blocked' ? 'blocked' : 'length') });
    }
  };

  const claimables: GuildClaimable[] = personal?.claimables ?? [];

  return {
    directory,
    detail,
    items,
    selected,
    selectedId,
    /** Bản chi tiết đầy đủ (Phó bang, ngày lập, bậc boss) khi đã tải; null khi đang tải/lỗi. */
    publicView,
    detailLoading: detail.status === 'loading' && detail.id === selectedId,
    select: setSelectedId,
    /** Phím mũi tên / Home / End trong danh sách: chọn hàng mới và trả id để panel chuyển focus; null = phím không xử lý. */
    moveSelection: (key: string): string | null => {
      const at = items.findIndex((e) => e.id === selectedId);
      const target = listKeyTarget(key, at, items.length);
      const next = target === null ? undefined : items[target];
      if (!next) return null;
      setSelectedId(next.id);
      return next.id;
    },
    q,
    setQ,
    onlyOpen,
    setOnlyOpen: (next: boolean) => {
      setOnlyOpen(next);
      lastFetch = { at: Date.now(), key: queryKey(q, next) };
      void game.guild.search(q, next);
    },
    /** Enter trong ô tìm = Tìm. */
    // Tìm/chi tiết bị giới hạn 30 lượt/phút/người: không gửi lại khi truy vấn không đổi hoặc đang tải; ô tìm chỉ nhận ≤ 16 ký tự.
    submitSearch: () => {
      const next = q.trim().slice(0, 16);
      if (directory.status === 'loading' || (directory.status === 'ready' && next === directory.q && onlyOpen === directory.onlyOpen)) return;
      lastFetch = { at: Date.now(), key: queryKey(next, onlyOpen) };
      void game.guild.search(next, onlyOpen);
    },
    loadMore: () => void game.guild.loadMore(),
    retry: () => {
      refresh(true);
    },
    cooldownMs,
    /** Câu "Bạn vừa rời bang — có thể gia nhập lại sau {thời gian}" khi còn hạn chờ; null khi hết. */
    cooldownText,
    /** Lý do khoá "Gia nhập" (null = gia nhập được). */
    joinBlock: block,
    /** Câu lý do khoá "Gia nhập" (đúng chữ i18n); null khi gia nhập được. */
    joinReason,
    joinBusy: joinAction.busy,
    joinError: joinAction.error,
    join: () => {
      if (!selected || block) return Promise.resolve();
      return joinAction.run(() => game.commands.joinGuild(selected.id), () => {
        game.toasts.push({ kind: 'success', message: t('guild.dir.joined', { name: selected.name }) });
      }).then(() => undefined);
    },
    /** "Lập bang mới" là nút CHÍNH khi danh sách trống hoặc chưa chọn bang (và hộp thoại chưa mở). */
    createIsPrimary: !selected && !createOpen,
    // ── Hộp thoại lập bang ──
    createOpen,
    openCreate: createOpenAction,
    closeCreate: () => {
      setCreateOpen(false);
      refresh();
    },
    draft,
    emblems: config.emblems as GuildEmblemId[],
    nameMin,
    nameMax,
    mottoMax,
    setName: (name: string) => createDraft.set({ name }),
    setEmblem: (emblemId: GuildEmblemId) => createDraft.set({ emblemId }),
    setMotto: (motto: string) => createDraft.set({ motto }),
    /** Rời ô tên: báo lỗi ngay (kể cả tên rỗng). */
    blurName: () => setSettledName(draft.name),
    nameError,
    /** Tên đã chuẩn hoá khác chữ đã gõ → hiện "Tên hiển thị: …"; null khi trùng hoặc chưa hợp lệ. */
    namePreview: nameCheck.ok && nameCheck.name !== draft.name ? nameCheck.name : null,
    mottoError,
    cost,
    materials,
    costText: t('guild.create.cost', { cost: formatNumber(cost), have: formatNumber(materials) }),
    short,
    shortText: short > 0 ? t('guild.create.short', { n: formatNumber(short) }) : null,
    createBlock: blockKind,
    createGeneralError,
    createBusy: createAction.busy,
    submitCreate,
    // ── Thưởng chờ nhận ──
    claimables,
    claimingId,
    claim: (id: string) => {
      setClaimingId(id);
      return claimAction.run(() => game.commands.claimGuildReward(id), () => {
        game.toasts.push({ kind: 'success', message: t('guild.claim.ok') });
      }).then((result) => {
        setClaimingId(null);
        return result;
      });
    },
    claimError: claimAction.error,
    now,
  };
}

export type GuildDirectoryController = ReturnType<typeof useGuildDirectoryController>;
