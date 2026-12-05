/*
 * Rig vector của Akainu (Sakazuki) — chạy TRONG TRÌNH DUYỆT (được `akainu-sprites.mjs` nạp vào Chromium).
 *
 * Hợp đồng khung (dùng chung cho mọi tệp):
 *   - ô vuông CELL px; nhân vật cao 62% ô (100 đơn vị rig); đường chân ở 93% chiều cao ô;
 *   - trục lật ở 50% chiều rộng ô; các sheet 4 × 2 quay mặt sang phải, thứ tự hàng trước cột sau.
 * Hệ toạ độ rig: x sang phải (hướng nhìn), y hướng LÊN, gốc là điểm đặt chân tại trục lật.
 */
(() => {
  'use strict';

  const CELL = 512;
  const UNIT = (CELL * 0.62) / 100;
  const BASE = Math.round(CELL * 0.93);
  const PIVOT = CELL / 2;
  const COLS = 4;
  const ROWS = 2;

  const THIGH = 24;
  const SHIN = 22;
  const SPINE = 31;
  const SHOULDER = 27;
  const UPPER = 17;
  const FORE = 14;
  const LW = 0.82;
  /** Đầu vẽ to hơn tỉ lệ thật cho dễ đọc ở cỡ nhỏ; FIGURE co cả hình về đúng 100 đơn vị chiều cao. */
  const HEAD = 1.22;
  const FIGURE = 100 / 105.4;

  const C = {
    line: '#1b1216',
    suit: '#ab232d', suitShade: '#821823', suitFar: '#74151f', suitFarShade: '#5c0f18',
    skin: '#c98b5c', skinShade: '#a66d45', skinFar: '#a66d45',
    cap: '#f6f3eb', capShade: '#d3cdbf',
    coat: '#f4f1e8', coatShade: '#d6d0c2', coatIn: '#b9b2a3',
    navy: '#2c4a86', gold: '#e4b43e', goldShade: '#b3832a',
    glove: '#27232c', gloveHi: '#514b5a', shoe: '#211e26', shoeHi: '#4b4653',
    hair: '#241a1a', rose: '#ea839d', roseShade: '#c45a79', leaf: '#4f8a4a',
    shirt: '#c43d22', flower: '#f7a63c',
  };

  // ── Toán ──
  const rad = (d) => (d * Math.PI) / 180;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  /** Quay ngược chiều kim đồng hồ (hệ y hướng lên). */
  const rot = (v, deg) => {
    const c = Math.cos(rad(deg));
    const s = Math.sin(rad(deg));
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
  };
  /** Vectơ đơn vị lệch `deg` độ so với hướng thẳng xuống; dương = đưa ra trước. */
  const down = (deg) => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ── Nét vẽ cơ bản ──
  function outline(g, build, fill, lw = LW) {
    g.beginPath();
    build(g);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = C.line;
    g.lineWidth = lw * 2;
    g.stroke();
    g.fillStyle = fill;
    g.fill();
  }
  function poly(g, pts) {
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }
  /** Đường cong mượt đi qua các điểm (Catmull-Rom → Bézier). */
  function spline(g, pts, closed = true, k = 1 / 6) {
    const n = pts.length;
    const at = (i) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
    g.moveTo(pts[0][0], pts[0][1]);
    const count = closed ? n : n - 1;
    for (let i = 0; i < count; i += 1) {
      const p0 = at(i - 1);
      const p1 = at(i);
      const p2 = at(i + 1);
      const p3 = at(i + 2);
      g.bezierCurveTo(
        p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k,
        p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k,
        p2[0], p2[1],
      );
    }
    if (closed) g.closePath();
  }
  function capsuleParts(a, b, ra, rb) {
    const d = sub(b, a);
    const L = len(d) || 1;
    const n = [-d[1] / L, d[0] / L];
    return [
      (g) => poly(g, [add(a, mul(n, ra)), add(b, mul(n, rb)), sub(b, mul(n, rb)), sub(a, mul(n, ra))]),
      (g) => g.arc(a[0], a[1], ra, 0, Math.PI * 2),
      (g) => g.arc(b[0], b[1], rb, 0, Math.PI * 2),
    ];
  }
  function capsule(g, a, b, ra, rb, fill, lw = LW) {
    const parts = capsuleParts(a, b, ra, rb);
    g.lineJoin = 'round';
    g.strokeStyle = C.line;
    g.lineWidth = lw * 2;
    for (const part of parts) { g.beginPath(); part(g); g.stroke(); }
    g.fillStyle = fill;
    for (const part of parts) { g.beginPath(); part(g); g.fill(); }
  }
  function disc(g, p, r, fill, lw = LW) {
    outline(g, (c) => c.arc(p[0], p[1], r, 0, Math.PI * 2), fill, lw);
  }
  function dot(g, p, r, fill) {
    g.beginPath();
    g.arc(p[0], p[1], r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  }
  function stroke(g, pts, color, lw, curved = false) {
    g.beginPath();
    if (curved) spline(g, pts, false);
    else {
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
    }
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = color;
    g.lineWidth = lw;
    g.stroke();
  }
  function text(g, value, p, size, color) {
    g.save();
    g.translate(p[0], p[1]);
    g.scale(1, -1);
    g.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(value, 0, 0);
    g.restore();
  }

  // ── Khung xương nhìn nghiêng ──
  const FOOT_HEEL = [-3.4, -4.2];
  const FOOT_TOE = [8.8, -4.2];
  const footLow = (pitch) => Math.min(rot(FOOT_HEEL, pitch)[1], rot(FOOT_TOE, pitch)[1]);

  function ik(hip, ankle) {
    const d = sub(ankle, hip);
    const reach = Math.min(len(d), THIGH + SHIN - 0.05);
    const u = mul(d, 1 / (len(d) || 1));
    const cosA = clamp((THIGH * THIGH + reach * reach - SHIN * SHIN) / (2 * THIGH * reach), -1, 1);
    const angle = (Math.acos(cosA) * 180) / Math.PI;
    const k1 = add(hip, mul(rot(u, angle), THIGH));
    const k2 = add(hip, mul(rot(u, -angle), THIGH));
    return { knee: k1[0] > k2[0] ? k1 : k2, ankle: add(hip, mul(u, reach)) };
  }

  /**
   * Tư thế → toạ độ khớp. Chân có hai kiểu khai báo:
   *   FK `{ t, k, f }`  góc đùi (so với thẳng xuống, dương = ra trước), độ gập gối, độ chúc mũi bàn chân;
   *   IK `{ x, y, f }`  vị trí cổ chân theo trục x, độ nhấc của điểm thấp nhất bàn chân, độ chúc mũi.
   * Có `hy` thì hông đặt đúng độ cao đó (dùng với IK); không có thì tự hạ sao cho bàn chân thấp nhất chạm đất + `lift`.
   */
  function solve(p) {
    const lean = p.lean ?? 0;
    const up = [Math.sin(rad(lean)), Math.cos(rad(lean))];
    const fw = [Math.cos(rad(lean)), -Math.sin(rad(lean))];
    const hipX = p.x ?? 0;

    const legAt = (spec, hip) => {
      const pitch = spec.f ?? 0;
      if (spec.t !== undefined) {
        const knee = add(hip, mul(down(spec.t), THIGH));
        const ankle = add(knee, mul(down(spec.t - (spec.k ?? 0)), SHIN));
        return { hip, knee, ankle, pitch };
      }
      const target = [spec.x, (spec.y ?? 0) - footLow(pitch)];
      const solved = ik(hip, target);
      return { hip, knee: solved.knee, ankle: solved.ankle, pitch };
    };

    let hipY = p.hy;
    if (hipY === undefined) {
      const probe = [p.nl, p.fl].map((spec) => legAt(spec, [hipX, 0]));
      const low = Math.min(...probe.map((leg) => leg.ankle[1] + footLow(leg.pitch)));
      hipY = (p.lift ?? 0) - low;
    }
    const hip = [hipX, hipY];
    const neck = add(hip, mul(up, SPINE));
    const shoulder = add(hip, mul(up, SHOULDER));
    const headAngle = lean * 0.5 + (p.head ?? 0);
    const headUp = [Math.sin(rad(headAngle)), Math.cos(rad(headAngle))];

    const armAt = (spec, s) => {
      const elbow = add(s, mul(down(spec.a), UPPER));
      const dir = down(spec.a + (spec.e ?? 0));
      const wrist = add(elbow, mul(dir, FORE));
      return { s, elbow, wrist, fist: add(wrist, mul(dir, 3)), dir };
    };

    return {
      lean, up, fw, hip, neck, shoulder,
      head: { c: add(neck, mul(headUp, 8.5 * HEAD)), angle: headAngle, up: headUp },
      legs: { n: legAt(p.nl, hip), f: legAt(p.fl, add(hip, [1.6, 0])) },
      arms: {
        n: armAt(p.na, add(shoulder, mul(fw, p.nsh ?? 0))),
        f: armAt(p.fa, add(shoulder, mul(fw, 2 - (p.nsh ?? 0)))),
      },
    };
  }

  // ── Vẽ nhìn nghiêng ──
  function drawLeg(g, leg, far) {
    const cloth = far ? C.suitFar : C.suit;
    capsule(g, leg.hip, leg.knee, 7.4, 5.9, cloth);
    capsule(g, leg.knee, leg.ankle, 5.7, 3.5, cloth);
    g.save();
    g.translate(leg.ankle[0], leg.ankle[1]);
    g.rotate(rad(leg.pitch));
    outline(g, (c) => poly(c, [[-3.9, -4.2], [9.4, -4.2], [10.5, -2.8], [8.4, -0.4], [3.4, 1.7], [-2.8, 2.2], [-4.3, -1.3]]), C.shoe);
    stroke(g, [[-3.4, -3.5], [9.6, -3.5]], far ? C.shoe : C.shoeHi, 0.5);
    g.restore();
  }

  function drawArm(g, arm, far) {
    const cloth = far ? C.suitFar : C.suit;
    capsule(g, arm.s, arm.elbow, 6, 5.1, cloth);
    capsule(g, arm.elbow, arm.wrist, 5.1, 4.3, cloth);
    disc(g, arm.fist, 5.1, C.glove);
    if (!far) {
      const side = [-arm.dir[1], arm.dir[0]];
      stroke(g, [add(arm.fist, add(mul(arm.dir, 1.6), mul(side, 2.4))), add(arm.fist, add(mul(arm.dir, 3), mul(side, 0.2)))], C.gloveHi, 0.7);
      stroke(g, [add(arm.wrist, mul(side, 3.9)), sub(arm.wrist, mul(side, 3.9))], C.line, 0.5);
    }
  }

  function drawCoatBack(g, J, coat = {}) {
    const psi = coat.psi ?? 4;
    const wave = coat.wave ?? 0;
    const amp = coat.amp ?? 1.4;
    const sleeve = coat.sleeve ?? psi * 1.25;
    const back = mul(J.fw, -1);
    const floor = (pt) => [pt[0], Math.max(2.5, pt[1])];
    const top = add(add(J.neck, mul(back, 5.5)), mul(J.up, 0.6));
    const front = add(J.shoulder, mul(J.fw, 5));
    const backDir = down(-(psi + 9));
    const frontDir = down(-psi * 0.55);
    const hemBack = floor(add(top, mul(backDir, 64)));
    const hemFront = floor(add(front, mul(frontDir, 58)));
    const bulge = add(lerp(top, hemBack, 0.5), mul(back, 3 + Math.abs(psi) * 0.1));
    const hem1 = add(lerp(hemBack, hemFront, 0.33), [0, amp * 2.6 * Math.sin(wave)]);
    const hem2 = add(lerp(hemBack, hemFront, 0.66), [0, amp * 2.6 * Math.sin(wave + 2.2)]);
    const body = (c) => {
      c.moveTo(top[0], top[1]);
      c.quadraticCurveTo(bulge[0], bulge[1], hemBack[0], hemBack[1]);
      c.bezierCurveTo(hem1[0], hem1[1], hem2[0], hem2[1], hemFront[0], hemFront[1]);
      c.lineTo(front[0], front[1]);
      c.closePath();
    };
    outline(g, body, C.coat);
    g.save();
    g.beginPath();
    body(g);
    g.clip();
    // mặt trong (phía gần thân) sẫm hơn, cùng vài nếp gấp
    g.beginPath();
    poly(g, [front, hemFront, lerp(hemFront, hemBack, 0.42), lerp(front, top, 0.5)]);
    g.fillStyle = C.coatShade;
    g.fill();
    stroke(g, [lerp(top, front, 0.25), lerp(bulge, hem1, 0.5), lerp(hemBack, hemFront, 0.2)], C.coatShade, 0.6, true);
    g.restore();

    // ống tay rỗng buông theo đà
    const root = add(add(J.shoulder, mul(back, 5.5)), mul(J.up, 0.5));
    const dir = down(-(sleeve + 7));
    const end = floor(add(root, mul(dir, 35)));
    capsule(g, root, end, 4.3, 3.7, C.coat);
    const cuff = lerp(root, end, 0.82);
    capsule(g, cuff, end, 3.9, 3.9, C.navy);
    const side = [-dir[1], dir[0]];
    const band = lerp(cuff, end, 0.5);
    stroke(g, [add(band, mul(side, 3.6)), sub(band, mul(side, 3.6))], C.gold, 0.9);
  }

  const TORSO = [
    [-8.6, -5.5], [-8.9, 3], [-10.6, 14], [-10.2, 24], [-7, 29.8], [-2.5, 32],
    [3.8, 31.4], [8.8, 28], [12.2, 21], [12.4, 13], [10.4, 4], [9.6, -6],
  ];

  function drawTorso(g, J) {
    // cổ
    capsule(g, sub(J.neck, mul(J.up, 1.5)), add(J.head.c, rot([-1.4 * HEAD, -4.4 * HEAD], -J.head.angle)), 5, 4.9, C.skinShade);
    g.save();
    g.translate(J.hip[0], J.hip[1]);
    g.rotate(-rad(J.lean));
    const body = (c) => spline(c, TORSO, true);
    outline(g, body, C.suit);
    g.save();
    g.beginPath();
    body(g);
    g.clip();
    g.beginPath();
    spline(g, [[-12, -8], [-4.5, -8], [-3.2, 8], [-4.4, 20], [-2, 33], [-12, 33]], true);
    g.fillStyle = C.suitShade;
    g.fill();
    // áo hoa lộ ở cổ
    g.beginPath();
    poly(g, [[2.6, 32.5], [9.5, 27.4], [5.2, 23.6]]);
    g.fillStyle = C.shirt;
    g.fill();
    dot(g, [5.6, 28.4], 0.75, C.flower);
    dot(g, [6.9, 26.6], 0.6, C.flower);
    g.restore();
    stroke(g, [[2.4, 31.4], [5.2, 23.6], [8.4, 14]], C.line, 0.45, true);
    stroke(g, [[-8.1, -1.2], [9.3, -1.6]], C.suitShade, 0.5);
    // hàng khuy vàng và bông hồng cài ngực
    for (const p of [[9.2, 11], [8.8, 5.4]]) disc(g, p, 1, C.gold, 0.3);
    disc(g, [7.4, 19.4], 2.2, C.rose, 0.4);
    stroke(g, [[6.4, 19.6], [7.4, 20.4], [8.3, 19.4], [7.4, 18.6], [6.9, 19.4]], C.roseShade, 0.4, true);
    g.restore();
  }

  function drawHeadSide(g, J) {
    g.save();
    g.translate(J.head.c[0], J.head.c[1]);
    g.rotate(-rad(J.head.angle));
    g.scale(HEAD, HEAD);
    outline(g, (c) => poly(c, [
      [-8.3, 3], [-8.5, -1.5], [-6.8, -5.6], [-1, -7.4], [5.2, -9.3], [7.8, -8], [8.3, -6.2], [7.7, -5.4],
      [8.6, -4.4], [8.4, -3.3], [10.9, -2.3], [8.8, 1], [8.6, 4.5], [-8.3, 4.5],
    ]), C.skin);
    // tóc gáy, râu quai nón
    g.beginPath();
    poly(g, [[-8.7, 3.6], [-2.1, 3.6], [-1.8, -0.4], [-3.2, -4.7], [-6.9, -5.9], [-8.8, -1.5]]);
    g.fillStyle = C.hair;
    g.fill();
    g.beginPath();
    poly(g, [[-0.6, -2.4], [0.9, -2.8], [1, -6.1], [4.6, -7.5], [6.5, -6.5], [7.9, -6.6], [8, -8], [5.2, -9.5], [-1.1, -7.6], [-1.4, -4.4]]);
    g.fill();
    outline(g, (c) => c.ellipse(-1.7, -0.9, 1.6, 2.3, 0, 0, Math.PI * 2), C.skin, 0.35);
    stroke(g, [[7.9, -5.4], [5.9, -5.95]], C.line, 0.55);
    stroke(g, [[4.3, -1.6], [5.3, -4]], C.skinShade, 0.5);
    // bóng vành mũ che mắt
    g.beginPath();
    poly(g, [[1.4, 3.6], [8.7, 3.6], [8.8, 0.9], [7, -0.4], [2.2, 0.1]]);
    g.fillStyle = 'rgba(52, 24, 22, 0.58)';
    g.fill();
    stroke(g, [[4.7, 2.5], [8.3, 1.6]], C.line, 0.8);
    stroke(g, [[5.5, 1.3], [7.6, 0.9]], '#f1e3cf', 0.5);
    // mũ Hải quân
    const dome = (c) => {
      c.moveTo(-9.1, 2.7);
      c.bezierCurveTo(-9.7, 9.6, -3, 11.6, 2, 11);
      c.bezierCurveTo(6, 10.6, 8.9, 8, 9.1, 3.5);
      c.lineTo(9.1, 2.7);
      c.closePath();
    };
    outline(g, dome, C.cap);
    g.save();
    g.beginPath();
    dome(g);
    g.clip();
    g.beginPath();
    spline(g, [[-11, 1], [-5.5, 2.4], [-4, 7], [-6, 12.5], [-11, 12.5]], true);
    g.fillStyle = C.capShade;
    g.fill();
    g.restore();
    text(g, 'MARINE', [2.6, 6.2], 2.5, C.navy);
    outline(g, (c) => poly(c, [[6, 4.1], [15.8, 2], [16, 0.9], [6.3, 2.4]]), C.cap, 0.6);
    stroke(g, [[6.6, 2.5], [15.6, 1.05]], C.capShade, 0.6);
    g.restore();
  }

  function drawShoulderCape(g, J, anchor) {
    g.save();
    g.translate(anchor[0], anchor[1]);
    g.rotate(-rad(J.lean));
    outline(g, (c) => spline(c, [[-10.6, -0.8], [-10, 3], [-5, 4.5], [1.6, 3.8], [4.6, 0.8], [4, -3], [-1, -4.6], [-7.4, -4]], true), C.coat);
    outline(g, (c) => poly(c, [[-8.8, 2.6], [-7.2, 6.2], [-2.6, 5.6], [-1.4, 3.4]]), C.coat, 0.6);
    for (let x = -7.6; x <= 2.6; x += 1.5) stroke(g, [[x, 2.6], [x - 0.2, -0.6]], C.goldShade, 0.75);
    outline(g, (c) => c.ellipse(-2.5, 3.3, 6.2, 1.8, 0, 0, Math.PI * 2), C.gold, 0.45);
    stroke(g, [[-6.4, 3.7], [1.4, 3.7]], '#f6dc8a', 0.5);
    g.restore();
  }

  function drawSide(g, pose) {
    const J = solve(pose);
    drawCoatBack(g, J, pose.coat);
    drawArm(g, J.arms.f, true);
    drawLeg(g, J.legs.f, true);
    drawLeg(g, J.legs.n, false);
    drawTorso(g, J);
    drawHeadSide(g, J);
    drawArm(g, J.arms.n, false);
    drawShoulderCape(g, J, J.arms.n.s);
    return J;
  }

  // ── Vẽ chính diện (đứng) ──
  function mirrored(g, draw) {
    draw(g);
    g.save();
    g.scale(-1, 1);
    draw(g);
    g.restore();
  }

  function drawFront(g) {
    // áo choàng: lớp lót phía sau, hai vạt trắng, hai ống tay rỗng
    outline(g, (c) => spline(c, [
      [-23, 79], [-27.2, 60], [-27.8, 36], [-25.4, 15], [-14, 13.4], [0, 14.6], [14, 13.4], [25.4, 15],
      [27.8, 36], [27.2, 60], [23, 79], [10, 84], [-10, 84],
    ], true), C.coatIn);
    mirrored(g, (c) => {
      capsule(c, [-27, 76], [-31.2, 45], 4.4, 3.8, C.coat);
      capsule(c, [-30.5, 50.4], [-31.2, 45], 4, 4, C.navy);
      stroke(c, [[-34.7, 47.3], [-27.3, 48.3]], C.gold, 0.9);
      outline(c, (d) => spline(d, [[-23, 79], [-27.2, 60], [-27.8, 36], [-25.4, 15], [-17, 13.8], [-16.4, 40], [-15, 70], [-13, 80]], true), C.coat);
      stroke(c, [[-22, 72], [-22.6, 44], [-21.4, 17]], C.coatShade, 0.6, true);
    });
    // chân, giày
    mirrored(g, (c) => {
      outline(c, (d) => poly(d, [[-13.6, 50], [-0.9, 50], [-2.4, 26], [-3.9, 5], [-12.6, 5], [-13.2, 26]]), C.suit);
      c.beginPath();
      poly(c, [[-13.6, 50], [-10.6, 50], [-10.4, 26], [-10.6, 5], [-12.6, 5], [-13.2, 26]]);
      c.fillStyle = C.suitShade;
      c.fill();
      outline(c, (d) => spline(d, [[-13.4, 5.2], [-3.4, 5.2], [-2.6, 2.2], [-3.8, 0], [-14.8, 0], [-15.4, 2.3]], true, 1 / 8), C.shoe);
      stroke(c, [[-14.4, 0.9], [-4, 0.9]], C.shoeHi, 0.5);
    });
    // tay buông hai bên, nắm tay đeo găng đen
    mirrored(g, (c) => {
      capsule(c, [-19.6, 75], [-21.6, 60], 5.4, 4.8, C.suit);
      capsule(c, [-21.6, 60], [-21.2, 46.5], 4.7, 4, C.suit);
      disc(c, [-21.2, 42.4], 4.6, C.glove);
      stroke(c, [[-23.6, 41], [-21.4, 39.6]], C.gloveHi, 0.7);
      stroke(c, [[-24.9, 46.4], [-17.5, 46.4]], C.line, 0.5);
    });
    // thân áo đỏ hai hàng khuy
    const body = (c) => spline(c, [
      [-17, 79], [-18, 70], [-15.6, 58], [-13.6, 52], [-14.6, 45], [0, 44], [14.6, 45], [13.6, 52],
      [15.6, 58], [18, 70], [17, 79], [8, 82.6], [-8, 82.6],
    ], true);
    outline(g, body, C.suit);
    g.save();
    g.beginPath();
    body(g);
    g.clip();
    mirrored(g, (c) => {
      c.beginPath();
      spline(c, [[-20, 82], [-13.6, 82], [-12.4, 62], [-10.8, 44], [-20, 44]], true);
      c.fillStyle = C.suitShade;
      c.fill();
    });
    g.beginPath();
    poly(g, [[-5, 83.5], [5, 83.5], [0, 67.6]]);
    g.fillStyle = C.shirt;
    g.fill();
    for (const p of [[-1.6, 78.6], [1.9, 76], [-0.3, 72.6], [2.4, 80.6]]) dot(g, p, 0.85, C.flower);
    g.restore();
    mirrored(g, (c) => {
      outline(c, (d) => poly(d, [[-5, 82.6], [-9.4, 80.4], [-6.2, 68.6], [0, 67.6]]), C.suitShade, 0.4);
    });
    stroke(g, [[0, 67.6], [2.6, 44.6]], C.line, 0.5);
    for (const p of [[-4.6, 61.6], [4.6, 61.6], [-4.4, 54.4], [4.8, 54.4]]) disc(g, p, 1.1, C.gold, 0.3);
    stroke(g, [[-14.2, 49.2], [14.2, 49.2]], C.suitShade, 0.5);
    stroke(g, [[8.2, 68.6], [9.6, 71]], C.leaf, 1.3);
    disc(g, [9.8, 72.4], 2.6, C.rose, 0.4);
    stroke(g, [[8.6, 72.6], [9.8, 73.6], [10.9, 72.4], [9.8, 71.4], [9.2, 72.3]], C.roseShade, 0.45, true);
    // áo choàng vắt vai, cầu vai vàng
    mirrored(g, (c) => {
      outline(c, (d) => poly(d, [[-23.4, 79], [-13, 81.6], [-9.4, 83.8], [-11, 79], [-16, 76.4], [-23.8, 75.8]]), C.coat, 0.6);
      c.save();
      c.translate(-20.4, 80.4);
      c.rotate(rad(9));
      for (let x = -5.4; x <= 5.4; x += 1.5) stroke(c, [[x, -0.6], [x - 0.1, -4]], C.goldShade, 0.75);
      outline(c, (d) => d.ellipse(0, 0, 6.5, 2, 0, 0, Math.PI * 2), C.gold, 0.45);
      stroke(c, [[-4.4, 0.5], [4.4, 0.5]], '#f6dc8a', 0.5);
      c.restore();
    });
    // cổ, tai, mặt
    capsule(g, [0, 80.6], [0, 85], 5.4, 5.2, C.skinShade);
    g.save();
    g.translate(0, 82.6);
    g.scale(HEAD, HEAD);
    g.translate(0, -82.6);
    mirrored(g, (c) => outline(c, (d) => d.ellipse(-8.4, 89.5, 1.4, 2.2, 0, 0, Math.PI * 2), C.skin, 0.4));
    outline(g, (c) => poly(c, [[-7.6, 95], [-7.9, 89], [-6.3, 84.8], [-3, 82.6], [3, 82.6], [6.3, 84.8], [7.9, 89], [7.6, 95]]), C.skin);
    g.fillStyle = C.hair;
    g.beginPath();
    poly(g, [[-7.9, 93.6], [-7.9, 89.4], [-6.3, 84.7], [-3, 82.5], [3, 82.5], [6.3, 84.7], [7.9, 89.4], [7.9, 93.6], [6.5, 93.6],
      [6.4, 89.4], [5.2, 85.9], [2.7, 84.3], [-2.7, 84.3], [-5.2, 85.9], [-6.4, 89.4], [-6.5, 93.6]]);
    g.fill();
    g.beginPath();
    poly(g, [[-1.3, 84.3], [1.3, 84.3], [1, 85.3], [-1, 85.3]]);
    g.fill();
    mirrored(g, (c) => {
      stroke(c, [[-2.7, 86.5], [-2.9, 84.4]], C.hair, 0.7);
      stroke(c, [[-4.7, 89.3], [-3.7, 87.5]], C.skinShade, 0.5);
    });
    g.beginPath();
    g.moveTo(-2.7, 86.3);
    g.quadraticCurveTo(0, 87.3, 2.7, 86.3);
    g.strokeStyle = C.line;
    g.lineWidth = 0.6;
    g.stroke();
    stroke(g, [[-1, 88.7], [0, 88.2], [1, 88.7]], C.skinShade, 0.55);
    // bóng vành mũ che mắt, ánh mắt xếch
    g.beginPath();
    poly(g, [[-7.7, 92.6], [7.7, 92.6], [7.8, 90.4], [4, 89.5], [0, 90.3], [-4, 89.5], [-7.8, 90.4]]);
    g.fillStyle = 'rgba(52, 24, 22, 0.58)';
    g.fill();
    mirrored(g, (c) => {
      stroke(c, [[-5.9, 92.3], [-1.5, 91.3]], C.line, 0.8);
      stroke(c, [[-5.1, 91.1], [-2.3, 90.6]], '#f1e3cf', 0.55);
    });
    // mũ Hải quân
    outline(g, (c) => {
      c.moveTo(-9.1, 93.4);
      c.bezierCurveTo(-9.7, 99.4, -5, 100.6, 0, 100.6);
      c.bezierCurveTo(5, 100.6, 9.7, 99.4, 9.1, 93.4);
      c.closePath();
    }, C.cap);
    text(g, 'MARINE', [0, 96.8], 2.9, C.navy);
    outline(g, (c) => spline(c, [[-9.8, 93.7], [-8.8, 92.1], [-4, 91.3], [0, 91.1], [4, 91.3], [8.8, 92.1], [9.8, 93.7], [4, 94.3], [-4, 94.3]], true, 1 / 8), C.cap, 0.6);
    stroke(g, [[-8.4, 92.2], [-4, 91.6], [0, 91.4], [4, 91.6], [8.4, 92.2]], C.capShade, 0.5, true);
    g.restore();
  }

  // ── Tư thế ──
  const STAND = {
    x: 0, lean: 2, nl: { t: -3, k: 3 }, fl: { t: 4, k: 3 }, na: { a: 6, e: 14 }, fa: { a: -4, e: 12 }, coat: { psi: 3 },
  };

  const RUN_KEYS = [
    // pha, góc đùi, gập gối, chúc mũi chân
    [0, 32, 12, 12], [0.12, 14, 36, 0], [0.25, -6, 22, 0], [0.4, -30, 10, -30],
    [0.52, -30, 52, -50], [0.68, 8, 98, -30], [0.85, 42, 60, -5], [1, 32, 12, 12],
  ];
  function runLeg(phase) {
    const p = ((phase % 1) + 1) % 1;
    let i = 0;
    while (i < RUN_KEYS.length - 2 && RUN_KEYS[i + 1][0] <= p) i += 1;
    const a = RUN_KEYS[i];
    const b = RUN_KEYS[i + 1];
    const raw = (p - a[0]) / (b[0] - a[0]);
    const t = raw * raw * (3 - 2 * raw);
    return { t: mix(a[1], b[1], t), k: mix(a[2], b[2], t), f: mix(a[3], b[3], t) };
  }
  function runPose(index) {
    const phase = index / 7;
    const swing = Math.cos(phase * Math.PI * 2);
    const air = ((phase * 2) % 1 + 1) % 1;
    return {
      x: -6,
      lean: 13,
      head: -8,
      lift: air > 0.84 ? 2.4 * Math.sin((Math.PI * (air - 0.84)) / 0.16) : 0,
      nl: runLeg(phase),
      fl: runLeg(phase + 0.5),
      na: { a: 4 - 36 * swing, e: 78 + 10 * -swing },
      fa: { a: 4 + 36 * swing, e: 78 + 10 * swing },
      nsh: -1.5 * swing,
      coat: {
        psi: 36 + 7 * Math.sin(phase * Math.PI * 4),
        wave: phase * Math.PI * 4,
        amp: 1.8,
        sleeve: 50 + 9 * Math.sin(phase * Math.PI * 4 + 1.1),
      },
    };
  }

  const NEAR_BACK = -16;
  const ATTACK = [
    // 0 thủ thế
    { x: -4, hy: 46, lean: 4, nl: { x: NEAR_BACK }, fl: { x: 6 }, na: { a: 25, e: 105 }, fa: { a: 45, e: 85 }, coat: { psi: 5 } },
    // 1 lấy đà
    { x: -7, hy: 44.5, lean: -4, head: 2, nl: { x: NEAR_BACK }, fl: { x: 6 }, na: { a: -60, e: 140 }, fa: { a: 60, e: 60 }, nsh: -2, coat: { psi: -5, sleeve: -2 } },
    // 2 bước tới
    { x: 0, hy: 45, lean: 9, nl: { x: NEAR_BACK }, fl: { x: 15, y: 4.5, f: 8 }, na: { a: -42, e: 126 }, fa: { a: 50, e: 70 }, nsh: -1, coat: { psi: 14, wave: 1, sleeve: 22 } },
    // 3 đấm thẳng (khung chạm)
    { x: 10, hy: 41, lean: 18, head: -10, nl: { x: -15, f: -30 }, fl: { x: 24 }, na: { a: 90, e: 0 }, fa: { a: -50, e: 120 }, nsh: 4, coat: { psi: 30, wave: 2.4, amp: 2, sleeve: 44 } },
    // 4 giữ đòn
    { x: 11, hy: 40.5, lean: 20, head: -11, nl: { x: -15, f: -32 }, fl: { x: 24 }, na: { a: 92, e: 0 }, fa: { a: -52, e: 122 }, nsh: 4.6, coat: { psi: 21, wave: 4.2, amp: 2, sleeve: 28 } },
    // 5 thu tay
    { x: 6, hy: 43, lean: 10, head: -5, nl: { x: NEAR_BACK }, fl: { x: 24 }, na: { a: 35, e: 100 }, fa: { a: 10, e: 100 }, nsh: 1, coat: { psi: 8, wave: 5.4, sleeve: 6 } },
    // 6 lùi chân
    { x: 0, hy: 45.5, lean: 4, nl: { x: NEAR_BACK }, fl: { x: 14, y: 3, f: -8 }, na: { a: 25, e: 95 }, fa: { a: 40, e: 85 }, coat: { psi: -4, sleeve: -6 } },
    // 7 về thế đứng
    { x: -1, hy: 48, lean: 2, nl: { x: -6 }, fl: { x: 5 }, na: { a: 8, e: 20 }, fa: { a: 0, e: 18 }, coat: { psi: 2 } },
  ];

  const SKILL = [
    // 0 sẵn sàng
    { x: -2, hy: 47.5, lean: 3, nl: { x: -7 }, fl: { x: 5 }, na: { a: 10, e: 35 }, fa: { a: 15, e: 45 }, coat: { psi: 3 } },
    // 1 lùi chân, xuống tấn
    { x: -10, hy: 45, lean: 0, nl: { x: -28 }, fl: { x: 4 }, na: { a: -25, e: 22 }, fa: { a: 35, e: 70 }, coat: { psi: 6, wave: 0.5, sleeve: 4 } },
    // 2 tích dung nham ở nắm tay
    { x: -13, hy: 43.5, lean: -5, head: 2, nl: { x: -28 }, fl: { x: 4 }, na: { a: -42, e: 46 }, fa: { a: 50, e: 55 }, nsh: -1, coat: { psi: 12, wave: 1.8, amp: 2, sleeve: 14 } },
    // 3 dung nham lan tới khuỷu
    { x: -15, hy: 42, lean: -8, head: 3, nl: { x: -28 }, fl: { x: 4 }, na: { a: -56, e: 84 }, fa: { a: 60, e: 45 }, nsh: -2, coat: { psi: 18, wave: 3.2, amp: 2.4, sleeve: 24 } },
    // 4 tích đầy cả cánh tay
    { x: -17, hy: 40.5, lean: -12, head: 5, nl: { x: -28 }, fl: { x: 4 }, na: { a: -72, e: 134 }, fa: { a: 72, e: 25 }, nsh: -3, coat: { psi: 24, wave: 4.6, amp: 2.8, sleeve: 34 } },
    // 5 tung cú đấm dung nham (khung chạm)
    { x: 1, hy: 40, lean: 22, head: -12, nl: { x: -27, f: -32 }, fl: { x: 15 }, na: { a: 93, e: 0 }, fa: { a: -45, e: 100 }, nsh: 5, coat: { psi: 40, wave: 0.6, amp: 2.6, sleeve: 56 } },
    // 6 theo đà
    { x: 0, hy: 41.5, lean: 16, head: -8, nl: { x: -27, f: -28 }, fl: { x: 15 }, na: { a: 66, e: 10 }, fa: { a: -25, e: 85 }, nsh: 3, coat: { psi: 18, wave: 2.6, amp: 2, sleeve: 20 } },
    // 7 thu thế
    { x: 0, hy: 47.5, lean: 3, nl: { x: -6 }, fl: { x: 7 }, na: { a: 12, e: 28 }, fa: { a: 5, e: 30 }, coat: { psi: -4, sleeve: -6 } },
  ];

  // ── Lớp dung nham ──
  const LAVA = ['#4a1008', '#c92a0c', '#f2601a', '#ffb52e', '#fff0a0'];
  function lava(g, blobs) {
    const pass = (color, scale, grow, off) => {
      g.fillStyle = color;
      for (const b of blobs) {
        const r = b.r * scale + grow;
        if (r <= 0.15) continue;
        g.beginPath();
        g.arc(b.p[0] + off[0] * b.r, b.p[1] + off[1] * b.r, r, 0, Math.PI * 2);
        g.fill();
      }
    };
    pass(LAVA[0], 1, 0.9, [0, 0]);
    pass(LAVA[1], 1, 0, [0, 0]);
    pass(LAVA[2], 0.74, 0, [0.06, 0.1]);
    pass(LAVA[3], 0.46, 0, [0.1, 0.16]);
    pass(LAVA[4], 0.2, 0, [0.14, 0.22]);
  }
  function along(a, b, ra, rb, count, rand, jitter = 0.8) {
    const out = [];
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0 : i / (count - 1);
      const p = lerp(a, b, t);
      out.push({ p: [p[0] + (rand() - 0.5) * jitter * 2, p[1] + (rand() - 0.5) * jitter * 2], r: mix(ra, rb, t) * (0.86 + 0.28 * rand()) });
    }
    return out;
  }
  function glow(g, p, r, alpha) {
    const fill = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
    fill.addColorStop(0, `rgba(255, 190, 70, ${alpha})`);
    fill.addColorStop(0.45, `rgba(255, 100, 24, ${alpha * 0.55})`);
    fill.addColorStop(1, 'rgba(255, 60, 10, 0)');
    g.fillStyle = fill;
    g.beginPath();
    g.arc(p[0], p[1], r, 0, Math.PI * 2);
    g.fill();
  }
  function embers(g, origin, count, spread, rand, drift = [0, 0.6]) {
    for (let i = 0; i < count; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = spread * (0.35 + 0.65 * rand());
      const p = [origin[0] + Math.cos(angle) * dist + drift[0] * spread * rand(), origin[1] + Math.sin(angle) * dist * 0.8 + drift[1] * spread * rand()];
      const r = 0.45 + rand() * 0.85;
      dot(g, p, r + 0.4, LAVA[1]);
      dot(g, p, r, rand() > 0.5 ? LAVA[3] : LAVA[2]);
    }
  }
  /** Giọt dung nham: cổ mảnh ở trên, phình dần xuống đầu giọt. */
  function drip(g, p, length, r) {
    const blobs = [];
    for (let i = 0; i <= 7; i += 1) blobs.push({ p: [p[0], p[1] - (length * i) / 7], r: r * mix(0.42, 1, (i / 7) ** 2) });
    lava(g, blobs);
  }
  function smoke(g, p, r, alpha, rand) {
    for (let i = 0; i < 4; i += 1) {
      g.fillStyle = `rgba(74, 62, 64, ${alpha * (0.55 + 0.45 * rand())})`;
      g.beginPath();
      g.arc(p[0] + (rand() - 0.5) * r * 1.6, p[1] + i * r * 0.7 + rand() * r * 0.4, r * (0.55 + 0.5 * rand()), 0, Math.PI * 2);
      g.fill();
    }
  }
  function splash(g, c, r, rand) {
    const spikes = 12;
    const ring = (scale, color) => {
      g.beginPath();
      for (let i = 0; i < spikes * 2; i += 1) {
        // toả về phía trước nhiều hơn phía sau
        const angle = (i / (spikes * 2)) * Math.PI * 2;
        const forward = 0.75 + 0.45 * Math.cos(angle);
        const reach = (i % 2 === 0 ? r : r * 0.52) * scale * forward;
        const x = c[0] + Math.cos(angle) * reach;
        const y = c[1] + Math.sin(angle) * reach * 0.86;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.lineJoin = 'round';
      g.fillStyle = color;
      g.fill();
    };
    ring(1.08, LAVA[0]);
    ring(1, LAVA[1]);
    ring(0.8, LAVA[2]);
    ring(0.58, LAVA[3]);
    void rand;
  }
  function cracks(g, c, r, rand) {
    for (let i = 0; i < 5; i += 1) {
      const a = rand() * Math.PI * 2;
      const p0 = [c[0] + Math.cos(a) * r * 0.25, c[1] + Math.sin(a) * r * 0.25];
      const p1 = [c[0] + Math.cos(a + 0.5) * r * 0.62, c[1] + Math.sin(a + 0.5) * r * 0.62];
      const p2 = [c[0] + Math.cos(a + 0.2) * r * 0.92, c[1] + Math.sin(a + 0.2) * r * 0.92];
      stroke(g, [p0, p1, p2], '#8a1c08', 0.55, true);
    }
  }

  function drawSkillFx(g, index) {
    if (index === 0) return;
    const arm = solve(SKILL[index]).arms.n;
    const rand = rng(977 + index * 131);
    const { s, elbow, wrist, fist, dir } = arm;
    if (index === 1) {
      glow(g, fist, 10, 0.5);
      lava(g, along(fist, fist, 3.2, 3.2, 3, rand, 1.4));
      embers(g, fist, 4, 7, rand);
    } else if (index === 2) {
      glow(g, fist, 15, 0.6);
      lava(g, along(add(fist, mul(dir, 1)), lerp(wrist, elbow, 0.45), 5.6, 4.4, 6, rand));
      drip(g, add(fist, [0.5, -3.5]), 6, 1.4);
      embers(g, fist, 7, 11, rand);
    } else if (index === 3) {
      glow(g, lerp(fist, elbow, 0.4), 20, 0.62);
      lava(g, along(add(fist, mul(dir, 1.4)), elbow, 6.8, 5.4, 9, rand, 1));
      drip(g, add(wrist, [0, -4]), 8, 1.6);
      drip(g, add(elbow, [1, -4.6]), 5, 1.2);
      embers(g, lerp(fist, elbow, 0.5), 10, 15, rand);
    } else if (index === 4) {
      const core = add(fist, mul(dir, 2));
      glow(g, lerp(core, elbow, 0.3), 28, 0.7);
      lava(g, [...along(s, elbow, 5.6, 6.4, 6, rand, 1), ...along(elbow, wrist, 6.6, 7.4, 6, rand, 1), ...along(core, core, 9.4, 9.4, 4, rand, 1.8)]);
      cracks(g, core, 9, rand);
      drip(g, add(elbow, [0.4, -5.6]), 9, 1.8);
      drip(g, add(lerp(elbow, wrist, 0.6), [0, -6]), 6, 1.4);
      drip(g, add(lerp(s, elbow, 0.6), [0, -5]), 5, 1.2);
      embers(g, core, 14, 19, rand);
    } else if (index === 5) {
      const core = add(fist, mul(dir, 5));
      glow(g, core, 25, 0.8);
      // vệt lửa kéo ngược theo đà đấm
      for (let i = 0; i < 5; i += 1) {
        const from = add(lerp(s, wrist, 0.15 + rand() * 0.6), [0, 5 + rand() * 6]);
        stroke(g, [from, add(from, [-(9 + rand() * 9), 1.5 + rand() * 2])], LAVA[2], 1.1);
        stroke(g, [add(from, [1, 0]), add(from, [-(4 + rand() * 5), 0.8])], LAVA[3], 0.6);
      }
      splash(g, add(core, mul(dir, 3)), 15.5, rand);
      lava(g, [...along(s, elbow, 6, 7, 6, rand, 0.9), ...along(elbow, wrist, 7.4, 9, 6, rand, 0.9), ...along(core, core, 13, 13, 5, rand, 2.2)]);
      cracks(g, core, 12.5, rand);
      embers(g, add(core, mul(dir, 6)), 16, 11, rand, [0.3, 0.3]);
      drip(g, add(lerp(elbow, wrist, 0.5), [0, -7]), 7, 1.6);
    } else if (index === 6) {
      const core = add(fist, mul(dir, 2));
      glow(g, core, 20, 0.5);
      smoke(g, add(core, [2, 7]), 4.2, 0.42, rand);
      lava(g, [...along(lerp(elbow, wrist, 0.3), wrist, 4.6, 5.2, 4, rand, 0.8), ...along(core, core, 7, 7, 3, rand, 1.6)]);
      // giọt dung nham văng ra trước rồi rơi xuống
      for (let i = 0; i < 6; i += 1) {
        const p = add(core, [7 + rand() * 15, 4 - rand() * 22]);
        lava(g, [{ p, r: 1.3 + rand() * 1.8 }]);
      }
      drip(g, add(core, [-1, -6]), 9, 1.7);
      embers(g, add(core, [7, 0]), 9, 10, rand, [0.4, -0.3]);
    } else {
      glow(g, fist, 7, 0.16);
      smoke(g, add(fist, [3, 12]), 2.2, 0.22, rand);
      embers(g, add(fist, [0, 4]), 4, 6, rand);
    }
  }

  // ── Xuất sheet ──
  function makeCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  function cell(g, index, draw) {
    const column = index % COLS;
    const row = Math.floor(index / COLS);
    g.save();
    g.beginPath();
    g.rect(column * CELL, row * CELL, CELL, CELL);
    g.clip();
    g.setTransform(UNIT * FIGURE, 0, 0, -UNIT * FIGURE, column * CELL + PIVOT, row * CELL + BASE);
    draw(g);
    g.restore();
  }
  function sheet(draw) {
    const canvas = makeCanvas(CELL * COLS, CELL * ROWS);
    const g = canvas.getContext('2d');
    for (let i = 0; i < COLS * ROWS; i += 1) cell(g, i, (c) => draw(c, i));
    return canvas;
  }
  function single(draw) {
    const canvas = makeCanvas(CELL, CELL);
    cell(canvas.getContext('2d'), 0, draw);
    return canvas;
  }
  /** Soát từng ô: mép 3 px phải trong suốt; trả hộp bao của phần có màu. */
  function audit(canvas, columns, rows) {
    const g = canvas.getContext('2d');
    const report = [];
    for (let i = 0; i < columns * rows; i += 1) {
      const x0 = (i % columns) * CELL;
      const y0 = Math.floor(i / columns) * CELL;
      const data = g.getImageData(x0, y0, CELL, CELL).data;
      let minX = CELL; let minY = CELL; let maxX = -1; let maxY = -1; let edge = 0;
      for (let y = 0; y < CELL; y += 1) {
        for (let x = 0; x < CELL; x += 1) {
          if (data[(y * CELL + x) * 4 + 3] < 8) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x < 3 || y < 3 || x >= CELL - 3 || y >= CELL - 3) edge += 1;
        }
      }
      report.push({ index: i, empty: maxX < 0, box: [minX, minY, maxX, maxY], edge });
    }
    return report;
  }
  function preview(layers, columns, rows, background) {
    const canvas = makeCanvas(CELL * columns, CELL * rows);
    const g = canvas.getContext('2d');
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1;
    for (let i = 0; i < columns * rows; i += 1) {
      const x = (i % columns) * CELL;
      const y = Math.floor(i / columns) * CELL;
      g.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
      g.beginPath();
      g.moveTo(x, y + BASE + 0.5);
      g.lineTo(x + CELL, y + BASE + 0.5);
      g.moveTo(x + PIVOT + 0.5, y + BASE - 8);
      g.lineTo(x + PIVOT + 0.5, y + BASE + 8);
      g.stroke();
    }
    for (const layer of layers) g.drawImage(layer, 0, 0);
    return canvas;
  }

  function render() {
    const idle = single((g) => drawFront(g));
    const run = sheet((g, i) => drawSide(g, i === 0 ? STAND : runPose(i - 1)));
    const attack = sheet((g, i) => drawSide(g, ATTACK[i]));
    const skill = sheet((g, i) => drawSide(g, SKILL[i]));
    const skillFx = sheet((g, i) => drawSkillFx(g, i));
    const png = (canvas) => canvas.toDataURL('image/png');
    return {
      contract: { cell: CELL, columns: COLS, rows: ROWS, baseline: BASE / CELL, pivot: PIVOT / CELL, unit: UNIT },
      files: {
        'akainu-idle': png(idle),
        'akainu-run': png(run),
        'akainu-attack': png(attack),
        'akainu-skill': png(skill),
        'akainu-skill-fx': png(skillFx),
      },
      audit: {
        'akainu-idle': audit(idle, 1, 1),
        'akainu-run': audit(run, COLS, ROWS),
        'akainu-attack': audit(attack, COLS, ROWS),
        'akainu-skill': audit(skill, COLS, ROWS),
        'akainu-skill-fx': audit(skillFx, COLS, ROWS),
      },
      previews: {
        'akainu-idle': png(preview([idle], 1, 1, '#2f6f73')),
        'akainu-run': png(preview([run], COLS, ROWS, '#2f6f73')),
        'akainu-attack': png(preview([attack], COLS, ROWS, '#2f6f73')),
        'akainu-skill': png(preview([skill, skillFx], COLS, ROWS, '#2f6f73')),
        'akainu-skill-fx': png(preview([skillFx], COLS, ROWS, '#16242a')),
      },
    };
  }

  window.AkainuRig = { render };
})();
