// Opening of scndhand.com: loose black pieces on the table sort themselves into letters, the letters slide
// into "ScndHnd" in the middle of the screen and "sorting out your calls." types itself underneath. A click,
// tap, scroll or key then shrinks the word into the header logo, rewrites the line into the page's headline
// and hands over the site. The moves are planned offline (video/letter-soup, plan.json): no piece ever slides
// over another. Skipped with ?intro=0, a #link, reduced motion, or no WebGL.
import * as THREE from "./three.module.min.js?v=170";
import { PIECES, PIECE_W, ADVANCE } from "./glyphs.js?v=2";

const root = document.documentElement;
const END = +new URLSearchParams(location.search).get("end") || 3;   // 1 words in place · 2 type, then grow · 3 smaller zoom
let h1Html = null;
const done = () => { const hh = document.querySelector(".hero h1"); if (hh && h1Html !== null) { hh.innerHTML = h1Html; hh.removeAttribute("style"); } root.classList.remove("intro-on", "intro-run", "intro-leave", "intro-out", "intro-sub", "intro-rise"); document.getElementById("intro")?.remove(); const l = document.querySelector(".brand img"); if (l) { l.style.opacity = ""; l.style.transform = ""; l.style.transformOrigin = ""; l.style.willChange = ""; } };

async function start() {
  const portrait = innerWidth / innerHeight < 0.9;                  // phones get their own upright layout
  const which = new URLSearchParams(location.search).get("plan") || (portrait ? "phone" : null);
  const plan = await (await fetch("/assets/intro/plan" + (which ? "-" + which : "") + ".json", { cache: "no-cache" })).json();
  const ov = document.getElementById("intro"), cap = document.getElementById("intro-cap"), head = document.querySelector("header");
  const h1 = document.querySelector(".hero h1"), logo = document.querySelector(".brand img"), sub = document.querySelector(".hero .sub");
  const subCap = null;   // the paragraph stays on the page the whole time (it just waits a little lower)
  if (subCap) ov.append(subCap);
  if (subCap) root.classList.add("intro-sub");
  scrollTo(0, 0);

  // ------------------------------------------------------------ scene
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const cv = renderer.domElement; cv.id = "intro-cv"; cv.style.opacity = "0"; ov.prepend(cv);
  let shown = false;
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
  const soft = u => (1 - Math.cos(Math.PI * u)) / 2;
  const angDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
  const P3 = ([x, z, a]) => ({ x, z, a });
  const poseAt = (from, to, t0, dur, t, turn = turnK) => {
    from = P3(from); to = P3(to);
    if (t <= t0) return from; const u = (t - t0) / dur; if (u >= 1) return to;
    const k = drag(u), r = turn(u); return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, a: from.a + angDiff(from.a, to.a) * r };
  };
  const Yax = new THREE.Vector3(0, 1, 0), qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const lying = a => new THREE.Quaternion().setFromAxisAngle(Yax, a).multiply(qFlat);
  const restY = DEPTH * S / 2 + 0.03, unitS = new THREE.Vector3(S, S, S), one = new THREE.Vector3(1, 1, 1), q0 = new THREE.Quaternion();
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), v = new THREE.Vector3();
  function poseAll(t) {
    for (const L of letters) {
      if (t < L.formed) { for (const P of L.pieces) { const p = poseAt(P.start, P.slot, P.t0, P.dur, t); P.m.matrix.compose(v.set(p.x, restY, p.z), lying(p.a), unitS); } continue; }
      const p = poseAt(L.home, L.final, L.t0, L.dur, t, drag); mA.compose(v.set(p.x, restY, p.z), lying(p.a), one);
      for (const P of L.pieces) P.m.matrix.multiplyMatrices(mA, mB.compose(P.off, q0, unitS));
    }
  }
  const T_LINE = plan.T_LINE, LINE_END = plan.lineEnd, T_CAP = LINE_END - 0.1, CHAR_T = END === 2 ? 0.035 : 0.055;               // the line starts typing as the last letter lands
  const MOTTO = h1.textContent.trim().replace(/\s+/g, " "), T_READY = T_CAP + MOTTO.length * CHAR_T;
  const T_GO = END === 1 ? LINE_END + 0.3 : END === 2 ? T_READY + 0.35 : Math.max(LINE_END + 0.05, T_CAP + 0.3);              // the logo starts rising a third of the way into the typing
  const typeCap = () => { if (subCap) subCap.style.opacity = soft(clamp01((t - T_CAP - 0.35) / 0.8)); if (END === 1) return; const n = t < T_CAP ? -1 : Math.min(MOTTO.length, Math.floor((t - T_CAP) / CHAR_T) + 1); if (n >= 0) { if (!capArmed) { capArmed = true; cap.style.transform = `translateY(${capStart.ty}px) scale(${capStart.sc})`; } setCap(MOTTO.slice(0, n), n < MOTTO.length); } };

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
    bandTop = head.getBoundingClientRect().bottom; bandH = Math.round(portrait ? Math.max(320, Math.min(innerHeight * 0.66, innerWidth * (bz1 - bz0) / (bx1 - bx0) * 1.05)) : Math.max(360, Math.min(720, innerHeight * 0.68)));   // a tall stage (phones: as tall as the scatter needs)
    const push = Math.max(0, bandTop + bandH - (h1.getBoundingClientRect().bottom + 14));      // the page below waits under the stage
    root.style.setProperty("--intro-push", push + "px");
    const W = innerWidth, H = bandH; aspect = W / H;
    Object.assign(ov.style, { top: bandTop + "px", height: bandH + "px" });
    Object.assign(cv.style, { top: bandTop + "px", height: bandH + "px" });
    renderer.setSize(W, H, false); camera.aspect = aspect; camera.updateProjectionMatrix();
    const ww = word.max.x - word.min.x, wh = word.max.z - word.min.z, wz = (word.min.z + word.max.z) / 2;
    const half1 = portrait ? Math.max(ww / 1.76 / aspect, wh * 1.9) : Math.max(ww / 1.0 / aspect, wh * 2.3);   // phones: the word fills most of the width                                   // word: about half the width, centred on the stage
    cam0 = { half: Math.max((bz1 - bz0) / 2, (bx1 - bx0) / 2 / aspect / 0.86) * 1.04, z: (bz0 + bz1) / 2, x: (bx0 + bx1) / 2 };
    cam1 = { half: half1, z: wz + half1 * 0.24, x: (word.min.x + word.max.x) / 2 };
  }
  function cameraAt(t) {
    const k = ease(clamp01((t - T_LINE + 0.6) / (LINE_END - T_LINE + 0.9))), drift = 1 + 0.03 * (1 - clamp01((t - 0.9) / (T_LINE - 0.9)));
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
  let capStart, subStart, leaving = false, capArmed = false;
  function placeCap() {
    const r = h1.getBoundingClientRect(), wr = wordRect(), cs = getComputedStyle(h1);
    Object.assign(cap.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", font: cs.font, letterSpacing: cs.letterSpacing, lineHeight: cs.lineHeight });
    const sc = END === 3 ? 0.5 : Math.max(11, wr.h * 0.2) / parseFloat(cs.fontSize);                          // the headline, small, under the word
    capStart = { sc, ty: wr.y + wr.h * 1.35 - r.top };
    if (!leaving && capArmed) cap.style.transform = `translateY(${capStart.ty}px) scale(${capStart.sc})`;
    if (subCap) {                                              // the paragraph: under the small headline, a bit more spaced
      const push = parseFloat(root.style.getPropertyValue("--intro-push")) || 0, sr = sub.getBoundingClientRect(), ss = getComputedStyle(sub);
      const top = sr.top - push;                               // where it sits on the finished page
      Object.assign(subCap.style, { left: sr.left + "px", top: top + "px", width: sr.width + "px", font: ss.font, letterSpacing: ss.letterSpacing, lineHeight: ss.lineHeight, color: ss.color });
      const SUB_SC = 0.8, startTop = r.top + capStart.ty + r.height * capStart.sc + 46;
      subStart = { sc: SUB_SC, ty: startTop - top };
      if (!leaving) subCap.style.transform = `translateY(${subStart.ty}px) scale(${SUB_SC})`;
    }
  }
  let capShown = null;
  const setCap = (s, caret = true) => { const key = s + (caret ? "|" : ""); if (key === capShown) return; capShown = key; cap.textContent = s; if (caret) { const c = document.createElement("i"); c.className = "caret"; cap.append(c); } };

  frame(); placeCap();
  addEventListener("resize", () => { frame(); placeCap(); });

  // ------------------------------------------------------------ run
  let t = 0.9, last = performance.now(), speed = 1, leaveAt = 0;                  // skip the still opening: motion from the first frame
  root.classList.add("intro-run");
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt * speed;
    if (!leaving) {
      poseAll(t); cameraAt(t); renderer.render(scene, camera);
      if (!shown) { shown = true; cv.style.transition = "opacity .7s ease"; requestAnimationFrame(() => { cv.style.opacity = "1"; }); setTimeout(() => { cv.style.transition = ""; }, 800); }   // the pieces fade in
      typeCap();
      if (t >= T_GO) leave();                                    // hand over while the headline is still typing: one motion
    } else { typeCap(); if (!step(now)) return; }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  const go = e => {
    if (leaving) return;
    if (e && e.type === "keydown" && ["Tab", "Shift", "Meta", "Control", "Alt"].includes(e.key)) return;
    if (t < T_GO) { speed = 6; return; }                             // still sorting: hurry it up, then hand over
    leave();
  };
  ["pointerdown", "wheel", "keydown", "touchstart"].forEach(ev => addEventListener(ev, go, { passive: true }));

  // ------------------------------------------------------------ hand over to the page
  let flyer, from, toRect, LEAVE = 2.6, RISE_AT = 0.6, risen = false;                                   // same pace as the sorting
  function leave() {
    leaving = true; leaveAt = performance.now();
    poseAll(1e9); cameraAt(1e9); renderer.render(scene, camera);
    from = wordRect(); toRect = logo.getBoundingClientRect();
    flyer = logo.cloneNode(); flyer.removeAttribute("id"); flyer.alt = "";             // a copy of the logo flies; the real one waits in place, untouched
    Object.assign(flyer.style, { position: "fixed", left: toRect.left + "px", top: toRect.top + "px", width: toRect.width + "px", height: toRect.height + "px", margin: "0", opacity: "0", transformOrigin: "50% 50%", pointerEvents: "none" });
    ov.append(flyer);
    root.classList.add("intro-leave");
    if (END === 1) {                                           // the headline appears in its own place, word by word, as the logo rises
      cap.style.display = "none"; h1Html = h1.innerHTML;
      const words = h1.textContent.trim().split(/\s+/), step = (LEAVE - 1.7) / words.length;           // first word once the logo has cleared the headline
      h1.innerHTML = words.map((w, i) => `<span style="display:inline-block;opacity:0;transform:translateY(.22em);transition:opacity .8s ease ${(1.05 + i * step).toFixed(2)}s, transform 1s cubic-bezier(.2,.7,.2,1) ${(1.05 + i * step).toFixed(2)}s">${w}</span>`).join(" ");
      h1.style.visibility = "visible"; h1.getBoundingClientRect();
      h1.querySelectorAll("span").forEach(sp => { sp.style.opacity = 1; sp.style.transform = "none"; });
    }
  }
  function step(now) {
    const u = clamp01((now - leaveAt) / 1000 / LEAVE), k = soft(u);              // gentle all the way: no fast middle
    // the word: scale the whole canvas so the word lands on the header logo
    const sx = 1 + (toRect.width / from.w - 1) * k, sy = 1 + (toRect.height / from.h - 1) * k;   // lands exactly on the logo's own box
    const cx0 = from.x + from.w / 2, cy0 = from.y + from.h / 2;
    const cx1 = toRect.left + toRect.width / 2, cy1 = toRect.top + toRect.height / 2;
    const tx = (cx1 - cx0) * k, ty = (cy1 - cy0) * k, ly = cy0 - bandTop;               // canvas-local centre of the word
    cv.style.transform = `translate(${cx0 + tx}px, ${ly + ty}px) scale(${sx}, ${sy}) translate(${-cx0}px, ${-ly}px)`;
    // the real logo rides along on exactly the same box and takes over during the flight: nothing to swap on arrival
    const lw = from.w * sx / toRect.width, lh = from.h * sy / toRect.height;
    flyer.style.transform = `translate(${cx0 + tx - cx1}px, ${cy0 + ty - cy1}px) scale(${lw}, ${lh})`;
    const x = soft(clamp01((u - 0.45) / 0.35));
    flyer.style.opacity = x; cv.style.opacity = 1 - x;
    // the headline grows from under the word to its full size, in its own place (laid out there all along: no reflow)
    if (END !== 1) cap.style.transform = `translateY(${capStart.ty * (1 - k)}px) scale(${capStart.sc + (1 - capStart.sc) * k})`;
    if (subCap) subCap.style.transform = `translateY(${subStart.ty * (1 - k)}px) scale(${subStart.sc + (1 - subStart.sc) * k})`;
    ov.style.background = `rgba(245,244,242,${1 - clamp01(u * 1.6)})`;
    if (u >= RISE_AT && !risen) { risen = true; root.classList.add("intro-rise"); }                        // the rest of the page starts its slow rise near the end
    if (u >= 1) {
      logo.style.opacity = 1; cv.style.opacity = "0";             // the crisp logo is in place underneath; the copy on top dissolves into it with the stage
      root.classList.add("intro-out");
      setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { done(); renderer.dispose(); }), (RISE_AT * LEAVE + 2.2 - LEAVE) * 1000 + 350);
      return false;
    }
    return true;
  }
}

const params = new URLSearchParams(location.search);
// preview only (?pick): a little switcher to compare the arrangement options; never shown on the real site
if (params.has("pick")) addEventListener("DOMContentLoaded", () => {
  const cur = params.get("plan") || "C", bar = document.createElement("div");
  bar.style.cssText = "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2000;display:flex;gap:6px;padding:6px;border-radius:999px;background:rgba(17,17,17,.88);font:600 13px 'Inter Tight',sans-serif";
  const names = { A: "A · cluster", B: "B · wide", C: "C · even", D: "D · wide + even" };
  for (const k of Object.keys(names)) {
    const b = document.createElement("a"); b.textContent = names[k]; b.href = "?pick&plan=" + k;
    b.style.cssText = `padding:8px 14px;border-radius:999px;color:${k === cur ? "#111" : "#fff"};background:${k === cur ? "#fff" : "transparent"}`;
    bar.append(b);
  }
  const curE = params.get("end") || "3", ends = { 1: "1 · words in place", 2: "2 · type, then grow", 3: "3 · smaller zoom" };
  const sep = document.createElement("span"); sep.style.cssText = "width:1px;background:rgba(255,255,255,.25);margin:4px 4px"; bar.append(sep);
  for (const k of Object.keys(ends)) {
    const b = document.createElement("a"); b.textContent = ends[k]; b.href = `?pick&plan=${cur}&end=${k}`;
    b.style.cssText = `padding:8px 14px;border-radius:999px;color:${k === curE ? "#111" : "#fff"};background:${k === curE ? "#fff" : "transparent"}`;
    bar.append(b);
  }
  bar.querySelectorAll("a").forEach(a => { if (/plan=/.test(a.href) && !/end=/.test(a.href)) a.href += "&end=" + curE; });
  document.body.append(bar);
});
const gl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
if (params.get("intro") === "0" || (location.hash && location.hash !== "#") || matchMedia("(prefers-reduced-motion: reduce)").matches || !gl) done();
else start().catch(err => { console.warn("intro skipped: " + (err && err.stack || err)); done(); });
