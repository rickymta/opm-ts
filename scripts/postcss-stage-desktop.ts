/**
 * PostCSS: ép bố cục "desktop" cho mọi thứ nằm trong lớp trang của cửa sổ game (`.stage-page`).
 *
 * Bên trong sân khấu, trang luôn rộng 1600px thiết kế (bị co bằng transform) nên phải dùng bố cục
 * desktop (≥ 1200) bất kể viewport thật; còn CSS cũ chọn bố cục bằng `@media` theo viewport THẬT.
 * Plugin viết lại từng stylesheet theo các luật sau (phần tử ngoài `.stage-page` không bị ảnh hưởng gì):
 *
 *  1. `@media` có điều kiện chiều rộng đúng với 1600px nhưng có thể sai ở viewport thật (vd. `min-width: 1200px`):
 *     giữ nguyên khối gốc và chèn NGAY SAU nó một bản sao không điều kiện, mỗi selector `S` thành
 *     `:where(.stage-page) S` (độ đặc hiệu thêm vào = 0 nên thứ tự cascade vẫn là thứ tự nguồn).
 *     Selector mở đầu bằng `:root` / `html` / `body` ánh xạ về chính `.stage-page`.
 *  2. `@media` chỉ đúng DƯỚI 1600px (vd. `max-width: 1199px`, `min-width: 768px and max-width: 1199px`,
 *     `min-width: 1200px and max-width: 1359px`): các luật bên trong không được áp dụng trong lớp trang —
 *     thêm `:not(:where(.stage-page, .stage-page *))` vào compound chủ thể của từng selector (trước pseudo-element).
 *  3. Giữ nguyên: truy vấn luôn đúng khi đã vào chế độ sân khấu (viewport thật ≥ 768: `min-width` ≤ 768 không có `max-width`),
 *     truy vấn không bao giờ đúng trong chế độ sân khấu (`max-width` < 768), và mọi truy vấn không chỉ gồm
 *     `min-width`/`max-width` bằng px (vd. `prefers-reduced-motion`).
 *  4. `@keyframes`, `@font-face`... không bị sửa; at-rule lồng nhau được xử lý đệ quy.
 *
 * Giới hạn đã biết:
 *  - Selector mở đầu bằng gốc tài liệu CÓ bộ lọc (`html[data-motion='reduced'] .x`, `:root:has(.shell--focus) .toasts`) được viết thành
 *    `html[…] :where(.stage-page) .x` (giữ nguyên compound gốc vì thuộc tính/quan hệ nằm trên `<html>`, phía trên lớp trang).
 *  - Selector mở đầu bằng thuộc tính nằm trên `<html>` mà KHÔNG nêu `html`/`:root` (`[data-motion='reduced'] .x`) không nhận ra được
 *    một cách tổng quát: bản chép thành `:where(.stage-page) [data-motion='reduced'] .x` sẽ không khớp. Hãy viết `html[data-motion=…]` hoặc
 *    tự viết luật cho `.stage-page` trong `stage-page.css`.
 *  - Trong khối "sai ở 1600" mà compound chủ thể là `:root`/`html`/`body` thì build báo lỗi (biến CSS đặt ở gốc sẽ rò vào lớp trang qua kế thừa).
 *  - Truy vấn có nhắc `width` nhưng không phân loại được (`screen and (min-width…)`, danh sách phẩy, cú pháp range, đơn vị `em`…) bị để
 *    theo viewport thật và phát cảnh báo PostCSS.
 */
import type { AtRule, ChildNode, Container, Plugin, Rule } from 'postcss';

/** Lớp trang của cửa sổ game. */
export const PAGE_CLASS = '.stage-page';
/** Bề rộng thiết kế của sân khấu (px). */
export const STAGE_DESIGN_WIDTH = 1600;
/** Viewport thật nhỏ nhất của chế độ sân khấu (px). */
export const STAGE_MIN_VIEWPORT = 768;

const PAGE_SCOPE = `:where(${PAGE_CLASS})`;
const NOT_IN_PAGE = `:not(:where(${PAGE_CLASS}, ${PAGE_CLASS} *))`;

/** Cách xử lý một truy vấn `@media`. */
export type MediaKind =
  /** giữ nguyên */
  | 'keep'
  /** đúng với trang 1600 nhưng có thể sai ở viewport thật → thêm bản sao không điều kiện */
  | 'up'
  /** sai với trang 1600 (chỉ đúng ở viewport hẹp) → loại luật khỏi lớp trang */
  | 'down';

const WIDTH_COND = /^\(\s*(min|max)-width\s*:\s*(\d+(?:\.\d+)?)px\s*\)$/i;

/** Đọc truy vấn chỉ gồm `min-width`/`max-width` (px) nối bằng `and`; ngược lại `null`. */
function parseWidthQuery(params: string): { min: number; max: number } | null {
  let min = 0;
  let max = Infinity;
  for (const part of params.trim().split(/\s+and\s+/i)) {
    const m = WIDTH_COND.exec(part.trim());
    if (!m) return null;
    const value = Number(m[2]);
    if (m[1].toLowerCase() === 'min') min = Math.max(min, value);
    else max = Math.min(max, value);
  }
  return { min, max };
}

/** Truy vấn nhắc tới chiều rộng nhưng plugin không phân loại được (bị để theo viewport thật). */
export function isUnclassifiedWidthQuery(params: string): boolean {
  return /width/i.test(params) && parseWidthQuery(params) === null;
}

/** Phân loại chuỗi tham số của `@media`. */
export function classifyMedia(params: string): MediaKind {
  const q = parseWidthQuery(params);
  if (!q) return 'keep';
  const { min, max } = q;
  const matchesPage = min <= STAGE_DESIGN_WIDTH && STAGE_DESIGN_WIDTH <= max;
  if (matchesPage) return min <= STAGE_MIN_VIEWPORT && max === Infinity ? 'keep' : 'up';
  // Không bao giờ đúng khi đã vào chế độ sân khấu (viewport thật ≥ 768): không cần can thiệp.
  return max < STAGE_MIN_VIEWPORT ? 'keep' : 'down';
}

/* ───────────── phân tích selector ───────────── */

interface Token { kind: 'compound' | 'comb'; text: string }

/** Tách selector đơn (không có dấu phẩy ở mức ngoài cùng) thành compound và combinator. */
function tokenize(selector: string): Token[] {
  const tokens: Token[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  let comb = '';
  const flushCompound = (): void => {
    if (current) tokens.push({ kind: 'compound', text: current });
    current = '';
  };
  const flushComb = (): void => {
    if (comb) tokens.push({ kind: 'comb', text: comb });
    comb = '';
  };
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      current += ch;
      if (ch === '\\' && i + 1 < selector.length) { current += selector[i + 1]; i += 1; } else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '\\' && i + 1 < selector.length) { flushComb(); current += ch + selector[i + 1]; i += 1; continue; }
    if (ch === '"' || ch === "'") { flushComb(); quote = ch; current += ch; continue; }
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    if (depth === 0 && (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '>' || ch === '+' || ch === '~')) {
      flushCompound();
      comb += ch;
      continue;
    }
    flushComb();
    current += ch;
  }
  flushCompound();
  flushComb();
  return tokens;
}

function isDescendantOrChild(comb: string): boolean {
  const c = comb.trim();
  return c === '' || c === '>';
}

/** `:root` / `html` / `body` trần (không kèm bộ lọc khác). */
function isBareRoot(compound: string): boolean {
  return /^(?::root|html|body)$/i.test(compound);
}

function startsAtRoot(compound: string): boolean {
  return /^(?::root|html|body)(?![\w-])/i.test(compound);
}

/** Viết lại selector `S` thành `:where(.stage-page) S` (mở đầu bằng gốc tài liệu → chính `.stage-page`, xem đầu tệp). */
export function scopeToPage(selector: string): string {
  const sel = selector.trim();
  const tokens = tokenize(sel);
  if (tokens.length === 0) return sel;
  const first = tokens[0];
  if (first.kind === 'compound' && startsAtRoot(first.text)) {
    const bare = isBareRoot(first.text);
    const rest = tokens.slice(1);
    // `html body .x` → chỉ một `.stage-page`: bỏ các compound gốc trần liền sau.
    while (rest.length >= 2 && rest[0].kind === 'comb' && isDescendantOrChild(rest[0].text)
      && rest[1].kind === 'compound' && isBareRoot(rest[1].text)) rest.splice(0, 2);
    const tail = rest.map((tk) => tk.text).join('');
    // Gốc trần → chính `.stage-page`. Gốc có bộ lọc (thuộc tính/`:has`… nằm trên `<html>`) → giữ nó, lớp trang là hậu duệ.
    if (bare) return PAGE_SCOPE + tail;
    return `${first.text} ${PAGE_SCOPE}${tail}`;
  }
  return `${PAGE_SCOPE} ${sel}`;
}

/** Vị trí bắt đầu pseudo-element trong compound (mức ngoài cùng), hoặc -1. */
function pseudoElementIndex(compound: string): number {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < compound.length; i += 1) {
    const ch = compound[i];
    if (quote) { if (ch === '\\') i += 1; else if (ch === quote) quote = ''; continue; }
    if (ch === '\\') { i += 1; continue; }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (depth === 0 && ch === ':') {
      if (compound[i + 1] === ':') return i;
      if (/^:(?:before|after|first-line|first-letter)(?![\w-])/i.test(compound.slice(i))) return i;
    }
  }
  return -1;
}

/** Thêm `:not(:where(.stage-page, .stage-page *))` vào compound chủ thể (trước pseudo-element nếu có). */
export function excludePage(selector: string): string {
  const sel = selector.trim();
  const tokens = tokenize(sel);
  let idx = tokens.length - 1;
  while (idx >= 0 && tokens[idx].kind !== 'compound') idx -= 1;
  if (idx < 0) return sel;
  const subject = tokens[idx].text;
  const at = pseudoElementIndex(subject);
  tokens[idx] = {
    kind: 'compound',
    text: at < 0 ? subject + NOT_IN_PAGE : subject.slice(0, at) + NOT_IN_PAGE + subject.slice(at),
  };
  return tokens.map((tk) => tk.text).join('');
}

/** Compound chủ thể (cuối cùng) bắt đầu bằng `:root`/`html`/`body`. */
function subjectIsRoot(selector: string): boolean {
  const tokens = tokenize(selector.trim());
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    if (tokens[i].kind === 'compound') return startsAtRoot(tokens[i].text);
  }
  return false;
}

function mapSelectors(rule: Rule, fn: (s: string) => string): void {
  rule.selectors = rule.selectors.map(fn);
}

/* ───────────── duyệt cây ───────────── */

/** At-rule không chứa luật có selector: giữ nguyên, không sửa. */
function isOpaqueAtRule(node: AtRule): boolean {
  return /keyframes$/i.test(node.name) || /^(?:font-face|property|counter-style|page|font-feature-values)$/i.test(node.name);
}

/** Thêm loại trừ `.stage-page` vào mọi luật trong `container` (đệ quy, bỏ qua keyframes). */
function excludeIn(container: Container): void {
  for (const node of container.nodes ?? []) {
    if (node.type === 'rule') {
      for (const sel of node.selectors) {
        if (subjectIsRoot(sel)) {
          throw node.error(
            `postcss-stage-desktop: selector "${sel.trim()}" nằm trong @media chỉ-dưới-1200 nhưng chủ thể là :root/html/body — `
            + 'biến CSS/kiểu đặt ở gốc sẽ rò vào lớp trang qua kế thừa. Đưa luật sang khối không điều kiện hoặc đổi selector.',
          );
        }
      }
      mapSelectors(node, excludePage);
    }
    else if (node.type === 'atrule' && !isOpaqueAtRule(node)) excludeIn(node);
  }
}

/** Bản sao của `nodes` dùng cho lớp trang: selector bám dưới `.stage-page`, `@media` được đánh giá ở bề rộng 1600. */
function pageCopy(nodes: readonly ChildNode[]): ChildNode[] {
  const out: ChildNode[] = [];
  for (const node of nodes) {
    if (node.type === 'rule') {
      const copy = node.clone();
      mapSelectors(copy, scopeToPage);
      out.push(copy);
    } else if (node.type === 'atrule') {
      if (isOpaqueAtRule(node)) {
        out.push(node.clone());
      } else if (node.name.toLowerCase() === 'media') {
        const kind = classifyMedia(node.params);
        if (kind === 'down') continue;
        const inner = pageCopy(node.nodes ?? []);
        if (kind === 'up') out.push(...inner);
        else if (inner.length > 0) out.push(wrap(node, inner));
      } else if (node.nodes) {
        const inner = pageCopy(node.nodes);
        if (inner.length > 0) out.push(wrap(node, inner));
      }
    }
  }
  return out;
}

function wrap(atRule: AtRule, children: ChildNode[]): AtRule {
  const shell = atRule.clone();
  shell.removeAll();
  shell.append(children);
  return shell;
}

function transform(container: Container, warn: (node: AtRule, message: string) => void): void {
  for (const node of [...(container.nodes ?? [])]) {
    if (node.type !== 'atrule' || isOpaqueAtRule(node) || !node.nodes) continue;
    if (node.name.toLowerCase() === 'media') {
      const kind = classifyMedia(node.params);
      if (kind === 'keep' && isUnclassifiedWidthQuery(node.params)) {
        warn(node, `postcss-stage-desktop: không phân loại được truy vấn "@media ${node.params}" — giữ theo viewport thật (không ép desktop trong .stage-page).`);
      }
      if (kind === 'down') { excludeIn(node); continue; }
      if (kind === 'up') {
        const copies = pageCopy(node.nodes);
        transform(node, warn);
        let ref: ChildNode = node;
        for (const copy of copies) { ref.after(copy); ref = copy; }
        continue;
      }
    }
    transform(node, warn);
  }
}

/** Plugin PostCSS 8 (cấu trúc, không phụ thuộc runtime vào `postcss`). */
export function stageDesktop(): Plugin {
  return {
    postcssPlugin: 'postcss-stage-desktop',
    Once(root, { result }) {
      transform(root, (node, message) => { result.warn(message, { node }); });
    },
  };
}
stageDesktop.postcss = true as const;

export default stageDesktop;
