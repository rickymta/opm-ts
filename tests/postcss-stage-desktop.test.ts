import { describe, expect, it } from 'vitest';
import postcss from 'postcss';
import stageDesktop, { classifyMedia, excludePage, isUnclassifiedWidthQuery, scopeToPage } from '../scripts/postcss-stage-desktop';

const NOT = ':not(:where(.stage-page, .stage-page *))';
const run = (css: string): string => postcss([stageDesktop()]).process(css, { from: undefined }).css;
const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

describe('classifyMedia', () => {
  it('phân loại các truy vấn đang dùng', () => {
    expect(classifyMedia('(min-width: 1200px)')).toBe('up');
    expect(classifyMedia('(max-width: 1199px)')).toBe('down');
    expect(classifyMedia('(min-width: 768px) and (max-width: 1199px)')).toBe('down');
    expect(classifyMedia('(min-width: 1200px) and (max-width: 1359px)')).toBe('down');
    expect(classifyMedia('(min-width: 768px)')).toBe('keep');
    expect(classifyMedia('(min-width: 640px)')).toBe('keep');
    expect(classifyMedia('(min-width: 480px)')).toBe('keep');
    expect(classifyMedia('(max-width: 767px)')).toBe('keep');
    expect(classifyMedia('(max-width: 419px)')).toBe('keep');
    expect(classifyMedia('(prefers-reduced-motion: reduce)')).toBe('keep');
    expect(classifyMedia('(min-width: 1920px)')).toBe('down');
  });
});

describe('scopeToPage / excludePage', () => {
  it('bọc selector dưới :where(.stage-page)', () => {
    expect(scopeToPage('.a .b')).toBe(':where(.stage-page) .a .b');
    expect(scopeToPage('.a > .b::before')).toBe(':where(.stage-page) .a > .b::before');
  });
  it('ánh xạ :root / html / body về .stage-page', () => {
    expect(scopeToPage(':root')).toBe(':where(.stage-page)');
    expect(scopeToPage('html')).toBe(':where(.stage-page)');
    expect(scopeToPage('body .x')).toBe(':where(.stage-page) .x');
    expect(scopeToPage('html body .x')).toBe(':where(.stage-page) .x');
    expect(scopeToPage(':root > .x')).toBe(':where(.stage-page) > .x');
  });
  it('gốc có bộ lọc: giữ compound gốc, lớp trang là hậu duệ', () => {
    expect(scopeToPage("html[data-motion='reduced'] .x")).toBe(":where(.stage-page) .x".replace(':where(.stage-page) .x', "html[data-motion='reduced'] :where(.stage-page) .x"));
    expect(scopeToPage(':root:has(.shell--focus) .toasts')).toBe(':root:has(.shell--focus) :where(.stage-page) .toasts');
    expect(scopeToPage("html[data-x] body .y")).toBe("html[data-x] :where(.stage-page) .y");
    expect(scopeToPage('html.a')).toBe('html.a :where(.stage-page)');
  });
  it('thêm :not vào compound chủ thể, trước pseudo-element', () => {
    expect(excludePage('.a .b')).toBe(`.a .b${NOT}`);
    expect(excludePage('.a .b::before')).toBe(`.a .b${NOT}::before`);
    expect(excludePage('.a:hover::after')).toBe(`.a:hover${NOT}::after`);
    expect(excludePage('.a:before')).toBe(`.a${NOT}:before`);
    expect(excludePage('.a > .b:not(.c)::-webkit-scrollbar')).toBe(`.a > .b:not(.c)${NOT}::-webkit-scrollbar`);
    expect(excludePage('.a[data-x="a b>c"]')).toBe(`.a[data-x="a b>c"]${NOT}`);
  });
});

describe('plugin', () => {
  it('min-width:1200 → giữ khối gốc và chèn bản sao không điều kiện ngay sau', () => {
    const out = squash(run('@media (min-width: 1200px) { .a { color: red } .b, .c > .d { top: 0 } } .z { x: y }'));
    expect(out).toBe(
      '@media (min-width: 1200px) { .a { color: red } .b, .c > .d { top: 0 } } '
      + ':where(.stage-page) .a { color: red } :where(.stage-page) .b, :where(.stage-page) .c > .d { top: 0 } .z { x: y }',
    );
  });

  it('khai báo biến trên :root trong min-width:1200 thành .stage-page', () => {
    const out = squash(run('@media (min-width: 1200px) { :root { --page-gutter: 32px; --col-gap: 24px; } }'));
    expect(out).toContain(':where(.stage-page) { --page-gutter: 32px; --col-gap: 24px; }');
  });

  it('max-width:1199 và 768–1199 → :not(.stage-page) vào compound chủ thể, giữ pseudo-element, danh sách phẩy', () => {
    const a = squash(run('@media (max-width: 1199px) { .a .b, .c::after { top: 0 } }'));
    expect(a).toBe(`@media (max-width: 1199px) { .a .b${NOT}, .c${NOT}::after { top: 0 } }`);
    const b = squash(run('@media (min-width: 768px) and (max-width: 1199px) { .x:hover { top: 0 } }'));
    expect(b).toBe(`@media (min-width: 768px) and (max-width: 1199px) { .x:hover${NOT} { top: 0 } }`);
  });

  it('1200–1359 (cỡ Shell) bị loại khỏi lớp trang, không có bản sao', () => {
    const out = squash(run('@media (min-width: 1200px) and (max-width: 1359px) { .topbar__name { display: none } }'));
    expect(out).toBe(`@media (min-width: 1200px) and (max-width: 1359px) { .topbar__name${NOT} { display: none } }`);
  });

  it('không đụng truy vấn khác', () => {
    const css = '@media (min-width: 768px) { .a { b: c } } @media (min-width: 640px) { .a { b: c } } @media (min-width: 480px) { .a { b: c } } '
      + '@media (max-width: 767px) { .a { b: c } } @media (max-width: 419px) { .a { b: c } } @media (prefers-reduced-motion: reduce) { .a { b: c } } .a { b: c }';
    expect(run(css)).toBe(css);
  });

  it('at-rule lồng nhau', () => {
    const out = squash(run('@media (min-width: 768px) { @media (min-width: 1200px) { .a { b: c } } @media (max-width: 1199px) { .d { e: f } } }'));
    expect(out).toContain(':where(.stage-page) .a { b: c }');
    expect(out).toContain(`.d${NOT} { e: f }`);
    // @media (min-width: 768) bọc ngoài bản sao tách riêng, vẫn giữ nguyên truy vấn ngoài.
    const sup = squash(run('@media (min-width: 1200px) { @supports (display: grid) { .g { display: grid } } @media (prefers-reduced-motion: reduce) { .h { a: b } } }'));
    expect(sup).toContain('@supports (display: grid) { :where(.stage-page) .g { display: grid } }');
    expect(sup).toContain('@media (prefers-reduced-motion: reduce) { :where(.stage-page) .h { a: b } }');
  });

  it('bản sao bỏ luật nằm trong truy vấn lồng "down"', () => {
    const out = squash(run('@media (min-width: 1200px) { @media (max-width: 1359px) { .n { a: b } } .m { a: b } }'));
    expect(out.match(/:where\(\.stage-page\) \.n/g)).toBeNull();
    expect(out).toContain(':where(.stage-page) .m { a: b }');
  });

  it('@keyframes không bị sửa (cả trong khối down/up)', () => {
    const css = '@keyframes spin { from { opacity: 0 } to { opacity: 1 } }';
    expect(run(css)).toBe(css);
    const down = run('@media (max-width: 1199px) { @keyframes k { from { a: b } to { a: c } } .x { a: b } }');
    expect(squash(down)).toContain('@keyframes k { from { a: b } to { a: c } }');
    const up = squash(run('@media (min-width: 1200px) { @keyframes k { from { a: b } to { a: c } } }'));
    expect(up).not.toContain('stage-page');
  });

  it('luật ngoài @media không đổi', () => {
    const css = '.shell { min-height: 100%; } :root { --a: 1 }';
    expect(run(css)).toBe(css);
  });

  it('chủ thể là :root/html/body trong khối "sai ở 1600" → lỗi build nêu selector', () => {
    expect(() => run('@media (max-width: 1199px) { :root { --a: 1 } }')).toThrow(/":root".*chủ thể/);
    expect(() => run('@media (min-width: 768px) and (max-width: 1199px) { .x body.y { a: b } }')).toThrow(/body\.y/);
    expect(() => run('@media (max-width: 1199px) { html { a: b } }')).toThrow();
    // gốc chỉ là tổ tiên (không phải chủ thể) thì được
    expect(() => run('@media (max-width: 1199px) { :root .x { a: b } }')).not.toThrow();
  });

  it('truy vấn có width nhưng không phân loại được → cảnh báo, nội dung giữ nguyên', () => {
    const queries = ['screen and (min-width: 1200px)', '(min-width: 1200px), (max-width: 400px)', '(width >= 1200px)', '(min-width: 75em)'];
    for (const q of queries) {
      const css = `@media ${q} { .a { b: c } }`;
      const res = postcss([stageDesktop()]).process(css, { from: undefined });
      expect(res.css).toBe(css);
      expect(res.warnings().map((w) => w.text).join('\n')).toContain(q);
      expect(isUnclassifiedWidthQuery(q)).toBe(true);
    }
    const ok = postcss([stageDesktop()]).process('@media (prefers-reduced-motion: reduce) { .a { b: c } } @media (min-width: 768px) { .a { b: c } }', { from: undefined });
    expect(ok.warnings()).toHaveLength(0);
  });
});
