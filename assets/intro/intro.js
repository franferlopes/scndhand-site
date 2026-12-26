// Opening of scndhand.com: loose black pieces on the table sort themselves into letters, the letters slide
// into "ScndHnd" in the middle of the screen and "sorting out your calls." types itself underneath. A click,
// tap, scroll or key then shrinks the word into the header logo, rewrites the line into the page's headline
// and hands over the site. The moves are planned offline (video/letter-soup, plan.json): no piece ever slides
// over another. Skipped with ?intro=0, a #link, reduced motion, or no WebGL.
import * as THREE from "./three.module.min.js";
import { PIECES, PIECE_W, ADVANCE } from "./glyphs.js";

const root = document.documentElement;
const done = () => { root.classList.remove("intro-on"); document.getElementById("intro")?.remove(); };

async function start() {
  const which = new URLSearchParams(location.search).get("plan");
  const plan = await (await fetch("/assets/intro/plan" + (which ? "-" + which : "") + ".json")).json();
  const ov = document.getElementById("intro"), cap = document.getElementById("intro-cap"), head = document.querySelector("header");
  const h1 = document.querySelector(".hero h1"), logo = document.querySelector(".brand img");
  scrollTo(0, 0);

  // ------------------------------------------------------------ scene
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cv = renderer.domElement; cv.id = "intro-cv"; ov.prepend(cv);
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x262626, side: THREE.BackSide })));
    const box = (w, h, v, pos) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m); };
    box(14, 10, 7, [-22, 14, 16]); box(10, 14, 2, [24, 10, -10]); box(30, 4, 0.8, [0, 6, 30]);
    scene.environment = pmrem.fromScene(env, 0.02).texture;
  }
  const key = new THREE.DirectionalLight(0xffe6c8, 2.7); key.position.set(-7, 14, 8); scene.add(key);
  scene.add(new THREE.HemisphereLight(0xe8efff, 0xffffff, 0.55));
  const rim = new THREE.DirectionalLight(0xffffff, 0.8); rim.position.set(9, 5, -10); scene.add(rim);
  const FOV = 12, camera = new THREE.PerspectiveCamera(FOV, 1, 1, 600);

  // soft-touch matte black, a very fine grain
  let seed = 3; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gc = document.createElement("canvas"); gc.width = gc.height = 256;
  { const g = gc.getContext("2d"), img = g.createImageData(256, 256); for (let i = 0; i < img.data.length; i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = (0.5 + (rnd() - 0.5) * 0.5) * 255; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); }
  const grain = new THREE.CanvasTexture(gc); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(1 / 30, 1 / 30);
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x1a1a1b, metalness: 0, roughness: 0.85, bumpMap: grain, bumpScale: 0.15,
    sheen: 0.5, sheenRoughness: 0.8, sheenColor: 0x3a3a3c, envMapIntensity: 0.7 });

  // ------------------------------------------------------------ pieces (same geometry as the film)
  const S = 0.01, DEPTH = 40, SEAM = 2.2;
  function insetPoly(pts, d) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; area += x0 * y1 - x1 * y0; }
    const s = area > 0 ? 1 : -1, n = pts.length, out = [];
    const off = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); const nx = -dy / l * s * d, ny = dx / l * s * d; return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]]; };
    for (let i = 0; i < n; i++) {
      const [p1, p2] = off(pts[(i - 1 + n) % n], pts[i]), [q1, q2] = off(pts[i], pts[(i + 1) % n]);
      const d1 = [p2[0] - p1[0], p2[1] - p1[1]], d2 = [q2[0] - q1[0], q2[1] - q1[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < 1e-9) { out.push(p2); continue; }
      const t = ((q1[0] - p1[0]) * d2[1] - (q1[1] - p1[1]) * d2[0]) / den;
      out.push([p1[0] + d1[0] * t, p1[1] + d1[1] * t]);
    }
    return out;
  }
  const letters = [];
  {
    const WORD = "ScndHnd"; let x = 0;
    for (const [li, ch] of [...WORD].entries()) {
      const all = PIECES[ch].flat(), minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
      const lc = [PIECE_W[ch] / 2, (minY + maxY) / 2], L = { ...plan.letters[li], pieces: [] };
      PIECES[ch].forEach((poly, pi) => {
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(insetPoly(poly, SEAM).map(([a, b]) => new THREE.Vector2(a, b))),
          { depth: DEPTH, bevelEnabled: true, bevelThickness: 4.5, bevelSize: 3.6, bevelSegments: 6, curveSegments: 1 });
        geo.computeBoundingBox(); const c = new THREE.Vector3(); geo.boundingBox.getCenter(c); geo.translate(-c.x, -c.y, -c.z); geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; scene.add(m);
        L.pieces.push({ ...plan.letters[li].pieces[pi], m, off: new THREE.Vector3((c.x - lc[0]) * S, (c.y - lc[1]) * S, 0) });
      });
      letters.push(L); x += PIECE_W[ch] + ADVANCE;
    }
  }

  // ------------------------------------------------------------ playback
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const drag = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const turnK = u => easeOut(clamp01(u * 2.2));
  const angDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
  const P3 = ([x, z, a]) => ({ x, z, a });
  const poseAt = (from, to, t0, dur, t) => {
    from = P3(from); to = P3(to);
    if (t <= t0) return from; const u = (t - t0) / dur; if (u >= 1) return to;
    const k = drag(u), r = turnK(u); return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, a: from.a + angDiff(from.a, to.a) * r };
  };
  const Yax = new THREE.Vector3(0, 1, 0), qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const lying = a => new THREE.Quaternion().setFromAxisAngle(Yax, a).multiply(qFlat);
  const restY = DEPTH * S / 2 + 0.03, unitS = new THREE.Vector3(S, S, S), one = new THREE.Vector3(1, 1, 1), q0 = new THREE.Quaternion();
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), v = new THREE.Vector3();
  function poseAll(t) {
    for (const L of letters) {
      if (t < L.formed) { for (const P of L.pieces) { const p = poseAt(P.start, P.slot, P.t0, P.dur, t); P.m.matrix.compose(v.set(p.x, restY, p.z), lying(p.a), unitS); } continue; }
      const p = poseAt(L.home, L.final, L.t0, L.dur, t); mA.compose(v.set(p.x, restY, p.z), lying(p.a), one);
      for (const P of L.pieces) P.m.matrix.multiplyMatrices(mA, mB.compose(P.off, q0, unitS));
    }
  }
  const T_LINE = plan.T_LINE, LINE_END = plan.lineEnd, T_CAP = LINE_END + 0.35, CHAR_T = 0.045;
  const MOTTO = "sorting out your calls.", T_READY = T_CAP + MOTTO.length * CHAR_T + 0.2;

  // framing: the scattered cluster at the start, the finished word (a bit above centre) at the end
  const pts = letters.flatMap(L => [...L.pieces.map(P => P.start), L.home]);
  const bx0 = Math.min(...pts.map(p => p[0])) - 1.3, bx1 = Math.max(...pts.map(p => p[0])) + 1.3;
  const bz0 = Math.min(...pts.map(p => p[1])) - 1.3, bz1 = Math.max(...pts.map(p => p[1])) + 1.3;
  poseAll(1e9); scene.updateMatrixWorld(true);
  const word = new THREE.Box3(); for (const L of letters) for (const P of L.pieces) word.expandByObject(P.m);
  let aspect = 1, cam0, cam1;
  const tanH = Math.tan(FOV / 2 * Math.PI / 180);
  let bandTop = 0, bandH = 1;                                      // the strip where the headline sits, under the header
  function frame() {
    bandTop = head.getBoundingClientRect().bottom; bandH = Math.round(Math.max(320, Math.min(640, innerHeight * 0.6)));   // a tall stage
    const push = Math.max(0, bandTop + bandH - (h1.getBoundingClientRect().bottom + 14));      // the page below waits under the stage
    root.style.setProperty("--intro-push", push + "px");
    const W = innerWidth, H = bandH; aspect = W / H;
    Object.assign(ov.style, { top: bandTop + "px", height: bandH + "px" });
    Object.assign(cv.style, { top: bandTop + "px", height: bandH + "px" });
    renderer.setSize(W, H, false); camera.aspect = aspect; camera.updateProjectionMatrix();
    const ww = word.max.x - word.min.x, wh = word.max.z - word.min.z, wz = (word.min.z + word.max.z) / 2;
    const half1 = Math.max(ww / 1.0 / aspect, wh * 2.3);                                   // word: about half the width, centred on the stage
    cam0 = { half: Math.max((bz1 - bz0) / 2, (bx1 - bx0) / 2 / aspect / 0.86) * 1.04, z: (bz0 + bz1) / 2, x: (bx0 + bx1) / 2 };
    cam1 = { half: half1, z: wz + half1 * 0.12, x: (word.min.x + word.max.x) / 2 };
  }
  function cameraAt(t) {
    const k = ease(clamp01((t - T_LINE + 0.2) / (LINE_END - T_LINE + 0.6))), drift = 1 + 0.03 * (1 - clamp01(t / T_LINE));
    const half = (cam0.half * drift) + (cam1.half - cam0.half * drift) * k, z = cam0.z + (cam1.z - cam0.z) * k, x = cam0.x + (cam1.x - cam0.x) * k;
    camera.position.set(x, (half - restY * tanH) / tanH + restY, z); camera.up.set(0, 0, -1); camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
  }
  function wordRect() {                                             // the finished word on screen, in CSS px
    cameraAt(1e9); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [word.min.x, word.max.x]) for (const z of [word.min.z, word.max.z]) {
      v.set(x, word.max.y, z).project(camera);
      const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * bandH + bandTop;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // the line under the word is a copy of the headline, laid out exactly where the headline sits, shrunk and
  // lifted under the word; on the way up it grows into place while it is rewritten into the headline's words
  let capStart, leaving = false;
  function placeCap() {
    const r = h1.getBoundingClientRect(), wr = wordRect(), cs = getComputedStyle(h1);
    Object.assign(cap.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", font: cs.font, letterSpacing: cs.letterSpacing, lineHeight: cs.lineHeight });
    const sc = Math.max(13, wr.h * 0.24) / parseFloat(cs.fontSize);
    capStart = { sc, ty: wr.y + wr.h * 1.42 - r.top };
    if (!leaving) cap.style.transform = `translateY(${capStart.ty}px) scale(${capStart.sc})`;
  }
  const setCap = (s, caret = true) => { cap.textContent = s; if (caret) { const c = document.createElement("i"); c.className = "caret"; cap.append(c); } };

  frame(); placeCap();
  addEventListener("resize", () => { frame(); placeCap(); });

  // ------------------------------------------------------------ run
  let t = 0, last = performance.now(), speed = 1, leaveAt = 0;
  root.classList.add("intro-run");
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt * speed;
    if (!leaving) {
      poseAll(t); cameraAt(t); renderer.render(scene, camera);
      const n = t < T_CAP ? -1 : Math.min(MOTTO.length, Math.floor((t - T_CAP) / CHAR_T) + 1);
      if (n >= 0) setCap(MOTTO.slice(0, n), n < MOTTO.length || Math.floor(now / 530) % 2 === 0);
      if ((speed > 1 && t >= T_READY) || t > T_READY + 1.3) leave();        // a short hold on the word, then hand over
    } else if (!step(now)) return;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  const go = e => {
    if (leaving) return;
    if (e && e.type === "keydown" && ["Tab", "Shift", "Meta", "Control", "Alt"].includes(e.key)) return;
    if (t < T_READY) { speed = 6; return; }                          // still sorting: hurry it up, then hand over
    leave();
  };
  ["pointerdown", "wheel", "keydown", "touchstart"].forEach(ev => addEventListener(ev, go, { passive: true }));

  // ------------------------------------------------------------ hand over to the page
  let from, toRect, script = [], LEAVE = 1.15;
  function leave() {
    leaving = true; leaveAt = performance.now();
    poseAll(1e9); cameraAt(1e9); renderer.render(scene, camera);
    from = wordRect(); toRect = logo.getBoundingClientRect();
    // rewrite the line: keep what the two share ("your calls"), delete the rest, type the headline's words
    const A = MOTTO, B = h1.textContent.trim(), a = A.toLowerCase(), b = B.toLowerCase();
    let best = { len: 0, i: 0, j: 0 };
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { let k = 0; while (a[i + k] && a[i + k] === b[j + k]) k++; if (k > best.len) best = { len: k, i, j }; }
    let cur = A;
    if (best.len < 4) { while (cur) script.push(cur = cur.slice(0, -1)); for (let k = 1; k <= B.length; k++) script.push(B.slice(0, k)); }
    else {
      let pre = A.slice(0, best.i), mid = A.slice(best.i, best.i + best.len), suf = A.slice(best.i + best.len);
      while (suf) { suf = suf.slice(0, -1); script.push(pre + mid + suf); }
      while (pre) { pre = pre.slice(1); script.push(pre + mid); }
      const tp = B.slice(0, best.j), ts = B.slice(best.j + best.len);
      mid = B.slice(best.j, best.j + best.len); script.push(mid);
      for (let k = 1; k <= tp.length; k++) script.push(tp.slice(tp.length - k) + mid);
      for (let k = 1; k <= ts.length; k++) script.push(tp + mid + ts.slice(0, k));
    }
    cap.classList.add("wrap");
    root.classList.add("intro-leave");
  }
  function step(now) {
    const u = clamp01((now - leaveAt) / 1000 / LEAVE), k = ease(u);
    // the word: scale the whole canvas so the word lands on the header logo
    const s = (toRect.height / from.h) * k + (1 - k), cx0 = from.x + from.w / 2, cy0 = from.y + from.h / 2;
    const cx1 = toRect.left + toRect.width / 2, cy1 = toRect.top + toRect.height / 2;
    const tx = (cx1 - cx0) * k, ty = (cy1 - cy0) * k, ly = cy0 - bandTop;               // canvas-local centre of the word
    cv.style.transform = `translate(${cx0 + tx}px, ${ly + ty}px) scale(${s}) translate(${-cx0}px, ${-ly}px)`;
    // the line: grow into the headline while it is rewritten
    const sc = capStart.sc + (1 - capStart.sc) * k, cty = capStart.ty * (1 - k);
    cap.style.transform = `translateY(${cty}px) scale(${sc})`;
    setCap(script[Math.min(script.length - 1, Math.floor(clamp01(u * 1.08) * script.length))], u < 1);
    ov.style.background = `rgba(245,244,242,${1 - clamp01(u * 1.6)})`;
    if (u >= 1) {
      root.classList.add("intro-out");
      setTimeout(() => { renderer.dispose(); done(); }, 260);
      return false;
    }
    return true;
  }
}

const params = new URLSearchParams(location.search);
const gl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
if (params.get("intro") === "0" || (location.hash && location.hash !== "#") || matchMedia("(prefers-reduced-motion: reduce)").matches || !gl) done();
else start().catch(err => { console.warn("intro skipped: " + (err && err.stack || err)); done(); });
