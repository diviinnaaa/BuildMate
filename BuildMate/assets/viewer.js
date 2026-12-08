/* BuildMate 3D viewer. Procedural PC + desk setup built with three.js (r128).
   Config comes from window.BM_CONFIG (written by app.py):
   { mode: 'builder' | 'hero', rgb: '#2f80ff', autorotate: bool,
     parts:  { CPU, GPU, Motherboard, RAM, Storage, PSU, Case, Cooling },
     extras: { Monitor, Keyboard, Mouse, Mousepad, Headset, Speakers, Chair, Webcam } }
   Every part: { name, price, store, category, url, qty } or missing when not selected.
   Shapes are approximations chosen from the product name. They are not exact models. */
(function () {
  'use strict';
  const CFG = window.BM_CONFIG || {};
  const HERO = CFG.mode === 'hero';
  const P = CFG.parts || {};
  const X = CFG.extras || {};
  const stage = document.getElementById('stage');
  const loadingEl = document.getElementById('loading');

  function fail(msg) {
    stage.innerHTML = '<div class="fail">' + msg + '</div>';
    if (loadingEl) loadingEl.style.display = 'none';
  }
  if (typeof THREE === 'undefined' || !THREE.OrbitControls) {
    fail('The 3D viewer could not load three.js. Check the assets folder.');
    return;
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch (e) {
    fail('Your browser could not start WebGL, so the 3D view is not available.');
    return;
  }

  const nm = (s) => (P[s] && P[s].name) || '';
  const xn = (s) => (X[s] && X[s].name) || '';
  const has = (s) => !!P[s];
  const hasX = (s) => !!X[s];

  // ------------------------------------------------------------------ state
  const S = {
    rgbOn: true,
    rgbMode: 'static',
    base: new THREE.Color(CFG.rgb || '#2f80ff'),
    night: !!HERO || CFG.night === true,
    glass: true,
    accessories: true,
    chair: !!HERO,
    labels: false,
    vertical: false,
    autorotate: !!CFG.autorotate,
  };

  // remember the person's toggles when Streamlit reloads the viewer after a part change
  const OPT_KEYS = ['rgbOn', 'rgbMode', 'night', 'glass', 'accessories', 'chair', 'labels', 'vertical', 'autorotate'];
  function saveOpts() {
    if (HERO) return;
    try {
      const o = {}; OPT_KEYS.forEach((k) => (o[k] = S[k])); o.base = '#' + S.base.getHexString();
      sessionStorage.setItem('bm_opts', JSON.stringify(o));
    } catch (e) { /* storage not available */ }
  }
  if (!HERO) {
    try {
      const o = JSON.parse(sessionStorage.getItem('bm_opts') || 'null');
      if (o) { OPT_KEYS.forEach((k) => { if (k in o) S[k] = o[k]; }); if (o.base) S.base.set(o.base); }
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ renderer, scene, camera
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c11);
  scene.fog = new THREE.Fog(0x0a0c11, 260, 720);

  const camera = new THREE.PerspectiveCamera(HERO ? 34 : 40, 1, 1, 1600);
  const CASE_POS = new THREE.Vector3(70, 0, -5);
  const VIEWS = {
    show: { p: [132, 58, 104], t: [44, 22, -6] },
    setup: { p: [160, 80, 168], t: [14, 20, -4] },
    glass: { p: [140, 32, -2], t: [70, 26, -5] },
    front: { p: [64, 36, 140], t: [66, 25, 0] },
    top: { p: [40, 190, 40], t: [30, 0, -4] },
    inside: { p: [118, 38, 26], t: [66, 28, -6] },
  };
  const hv = HERO ? { p: [176, 84, 178], t: [20, 20, -4] } : VIEWS.show;
  camera.position.set(...hv.p);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 25;
  controls.maxDistance = 420;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.target.set(...hv.t);
  controls.autoRotate = S.autorotate;
  controls.autoRotateSpeed = HERO ? 0.9 : 1.2;
  if (HERO) { controls.enableZoom = false; controls.enablePan = false; }
  controls.update();

  // reflections: a small painted studio environment
  function makeEnv() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#222b3d'); gr.addColorStop(0.55, '#0d1018'); gr.addColorStop(1, '#06070a');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(50, 36, 110, 44); g.fillRect(300, 28, 130, 36);
    g.fillStyle = 'rgba(120,165,255,.65)'; g.fillRect(200, 84, 54, 110);
    g.fillStyle = 'rgba(175,115,255,.55)'; g.fillRect(440, 90, 44, 86);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromEquirectangular(tex).texture;
    pm.dispose();
    return env;
  }
  scene.environment = makeEnv();

  // lights
  const hemi = new THREE.HemisphereLight(0x9bb0d8, 0x0c0e12, 0.32);
  const key = new THREE.DirectionalLight(0xffffff, 0.85);
  key.position.set(110, 230, 170);
  key.target.position.set(10, -20, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 40, far: 620 });
  key.shadow.bias = -0.0006;
  const fill = new THREE.DirectionalLight(0x7fa0ff, 0.28);
  fill.position.set(-190, 90, 70);
  const rim = new THREE.DirectionalLight(0xa070ff, 0.35);
  rim.position.set(-70, 110, -210);
  scene.add(hemi, key, key.target, fill, rim);
  const baseLights = [[hemi, 0.32], [key, 0.85], [fill, 0.28], [rim, 0.35]];

  // floor
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(620, 64),
    new THREE.MeshStandardMaterial({ color: 0x10131a, roughness: 0.88, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -74;
  floor.receiveShadow = true;
  scene.add(floor);

  // ------------------------------------------------------------------ helpers
  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const GLOW = glowTexture();

  function M(color, o) {
    return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.55, metalness: 0.3 }, o || {}));
  }
  function B(w, h, d, mat, x, y, z, parent) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  // cylinder with its axis along x, y or z
  function CY(r, h, mat, axis, x, y, z, parent, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 32), mat);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  function textTex(lines, w, h, o) {
    o = o || {};
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = o.fg || '#fff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const arr = Array.isArray(lines) ? lines : [lines];
    const fs = o.size || Math.floor(h / (arr.length + 0.6));
    g.font = '700 ' + fs + 'px system-ui, Segoe UI, Arial, sans-serif';
    arr.forEach((t, i) => g.fillText(t, w / 2, (h / (arr.length + 1)) * (i + 1)));
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  // ------------------------------------------------------------------ scene registry (rebuilt on toggles)
  let world = null;
  let reg = null;
  const mats = {};

  function initMats() {
    mats.black = M(0x14161b, { roughness: 0.5, metalness: 0.5 });
    mats.dark = M(0x1c1f26, { roughness: 0.55, metalness: 0.4 });
    mats.gray = M(0x2b2f38, { roughness: 0.5, metalness: 0.5 });
    mats.metal = M(0xb9bfca, { roughness: 0.28, metalness: 0.95 });
    mats.fanFrame = M(0x101216, { roughness: 0.6, metalness: 0.3 });
    mats.cable = M(0x0a0a0c, { roughness: 0.85, metalness: 0.05 });
    mats.glass = new THREE.MeshPhysicalMaterial({
      color: 0xaec2dc, transparent: true, opacity: 0.09, roughness: 0.04, metalness: 0,
      envMapIntensity: 0.7, depthWrite: false, side: THREE.DoubleSide,
    });
  }

  // RGB-driven materials. kind 'a' = primary colour, 'b' = secondary
  function led(kind) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
    reg[kind || 'a'].push(m);
    return m;
  }
  function glow(parent, x, y, z, size, kind, op) {
    const mt = new THREE.SpriteMaterial({ map: GLOW, color: 0xffffff, transparent: true, opacity: op || 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(mt);
    s.scale.set(size, size, 1);
    s.position.set(x, y, z);
    parent.add(s);
    reg.glows.push({ m: mt, kind: kind || 'a', op: op || 0.5 });
    return s;
  }
  function pointLight(parent, x, y, z, kind, inten, dist) {
    const l = new THREE.PointLight(0xffffff, inten, dist, 1.4);
    l.position.set(x, y, z);
    parent.add(l);
    reg.lights.push({ l: l, kind: kind, base: inten });
    return l;
  }
  function tag(group, slot) {
    group.userData.slot = slot;
    reg.pick.push(group);
    reg.slots[slot] = group;
  }
  function cable(parent, pts, r) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r || 0.35, 8, false), mats.cable);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  // ------------------------------------------------------------------ fan
  // Faces +z. d = diameter in cm. Blades spin around local z.
  function makeFan(d, speed) {
    const g = new THREE.Group();
    const r = d / 2;
    const bar = 0.55;
    B(d, bar, 2.2, mats.fanFrame, 0, r - bar / 2, 0, g);
    B(d, bar, 2.2, mats.fanFrame, 0, -r + bar / 2, 0, g);
    B(bar, d - 2 * bar, 2.2, mats.fanFrame, r - bar / 2, 0, 0, g);
    B(bar, d - 2 * bar, 2.2, mats.fanFrame, -r + bar / 2, 0, 0, g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r * 0.93, 48), led('a'));
    ring.position.z = 1.12;
    g.add(ring);
    const rot = new THREE.Group();
    const bladeMat = M(0x2a2d35, { roughness: 0.5, metalness: 0.3 });
    const n = 9;
    for (let i = 0; i < n; i++) {
      const pv = new THREE.Group();
      pv.rotation.z = (i / n) * Math.PI * 2;
      const bl = new THREE.Mesh(new THREE.BoxGeometry(r * 0.72, r * 0.26, 0.1), bladeMat);
      bl.position.x = r * 0.55;
      bl.rotation.x = 0.55;
      pv.add(bl);
      rot.add(pv);
    }
    CY(r * 0.22, 0.5, mats.dark, 'z', 0, 0, 0.1, rot, 24);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.15, 24), led('b'));
    cap.position.z = 0.37;
    rot.add(cap);
    g.add(rot);
    reg.spin.push({ obj: rot, speed: speed || 9 });
    return g;
  }

  // ------------------------------------------------------------------ part specs (visual approximations from names)
  function gpuSpec(name) {
    const n = name.toLowerCase();
    if (/mini|itx|low.?profile|\bsff\b/.test(n)) return { fans: 1, len: 18, hc: 11, t: 3.6 };
    if (/5090|4090|3090|5080|4080|7900\s?xtx|7900\s?xt\b/.test(n)) return { fans: 3, len: 33, hc: 14, t: 6.0 };
    if (/5070\s?ti|4070\s?ti|9070|7800|3080|6800|5070|4070|3070/.test(n)) return { fans: 3, len: 30.5, hc: 12.8, t: 5.0 };
    return { fans: 2, len: 25, hc: 11.8, t: 4.2 };
  }
  function gpuLabel(name) {
    const m = name.match(/(RTX\s?\d{4}\s?(?:Ti)?\s?(?:SUPER)?|GTX\s?\d{4}|RX\s?\d{4}\s?(?:XTX|XT|GRE)?|ARC\s?[AB]\d{3})/i);
    return (m ? m[1] : name.split(' ').slice(0, 2).join(' ')).toUpperCase().replace(/\s+/g, ' ').trim();
  }
  const isWhite = (s) => /white|цагаан|ghost|arctic|\bice\b|snow/i.test(s || '');
  function ramSticks() {
    if (!has('RAM')) return 0;
    const n = nm('RAM');
    const m = n.match(/(\d)\s?[x×]\s?\d+\s?gb/i);
    const kit = m ? parseInt(m[1], 10) : (/\b(kit|dual)\b/i.test(n) ? 2 : 1);
    return Math.max(1, Math.min(4, kit * ((P.RAM && P.RAM.qty) || 1)));
  }

  // ------------------------------------------------------------------ tower case with internals
  function buildCase() {
    const g = new THREE.Group();
    g.position.copy(CASE_POS);
    const W = 22, H = 48, D = 46, y0 = 1.6;
    const white = isWhite(nm('Case'));
    const shell = M(white ? 0xdde1e8 : 0x16181d, { roughness: 0.42, metalness: 0.55 });
    const mid = y0 + (H - y0) / 2;

    const caseG = new THREE.Group();
    [[-8, -19], [8, -19], [-8, 19], [8, 19]].forEach((p) => CY(1.4, y0, mats.black, 'y', p[0], y0 / 2, p[1], caseG, 16));
    B(W, 0.8, D, shell, 0, y0 + 0.4, 0, caseG);
    B(W, 0.8, D, shell, 0, H - 0.4, 0, caseG);
    B(0.6, H - y0, D, shell, -W / 2 + 0.3, mid, 0, caseG);
    B(W, H - y0, 0.6, shell, 0, mid, -D / 2 + 0.3, caseG);
    const frontMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.4, metalness: 0.2, transparent: true, opacity: 0.5 });
    const front = B(W, H - y0, 0.8, frontMat, 0, mid, D / 2 - 0.4, caseG);
    front.castShadow = false;
    B(0.3, H - y0 - 6, 0.3, led('b'), W / 2 - 0.4, mid, D / 2 + 0.05, caseG);   // light bar by the glass
    // glass side panel (+x), shown or hidden by the toggle
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.4, H - y0 - 1.6, D - 1.4), mats.glass);
    glass.position.set(W / 2 - 0.2, mid, 0);
    glass.renderOrder = 10;
    glass.visible = S.glass;
    glass.userData.isGlass = true;
    caseG.add(glass);
    reg.glass = glass;
    tag(caseG, 'Case');
    g.add(caseG);

    // ---- PSU shroud (always part of the case)
    const psuG = new THREE.Group();
    const psuZ = -D / 2 + 0.6 + 13.5;
    B(W - 1.2, 11.5, 27, M(0x101216, { roughness: 0.5, metalness: 0.4 }), 0, y0 + 0.8 + 5.75, psuZ, psuG);
    B(W - 1.0, 0.2, 27.4, M(0x07080b, { roughness: 0.4, metalness: 0.6 }), 0, y0 + 0.8 + 11.5, psuZ, psuG);
    B(W - 1.0, 0.18, 0.3, led('b'), 0, y0 + 0.8 + 11.6, psuZ + 13.5, psuG);
    const watt = (nm('PSU').match(/(\d{3,4})\s?w/i) || [])[1];
    const vent = (function () {
      const c = document.createElement('canvas'); c.width = 512; c.height = 192;
      const x = c.getContext('2d');
      x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 4;
      for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(30, 20 + i * 18); x.lineTo(210, 20 + i * 18); x.stroke(); }
      x.fillStyle = has('PSU') ? '#e8ecf5' : '#59606f';
      x.font = '700 64px system-ui, Segoe UI, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(has('PSU') ? (watt ? watt + ' W' : 'PSU') : 'PSU', 372, 80);
      x.font = '500 26px system-ui, Segoe UI, Arial, sans-serif'; x.fillStyle = 'rgba(255,255,255,.45)';
      x.fillText(has('PSU') ? 'POWER SUPPLY' : 'NOT SELECTED', 372, 134);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    })();
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(22, 8.25), new THREE.MeshBasicMaterial({ map: vent, transparent: true }));
    lab.rotation.y = Math.PI / 2;
    lab.position.set(W / 2 - 0.6 + 0.06, y0 + 7.4, psuZ);
    psuG.add(lab);
    tag(psuG, 'PSU');
    g.add(psuG);

    // ---- motherboard
    const bx = -W / 2 + 1.2;                // board plane
    const surf = bx + 0.2;                  // component base surface
    const bd = new THREE.Group();
    const pcb = white ? 0xcfd3da : (has('Motherboard') ? 0x1a1e26 : 0x20242b);
    B(0.4, 24.4, 30.5, M(pcb, { roughness: 0.55, metalness: 0.3 }), bx, 30, -4, bd);
    const hsMat = M(has('Motherboard') ? (white ? 0xe6e9ee : 0x3a3f4b) : 0x2f333c, { roughness: 0.38, metalness: 0.85 });
    B(2.4, 3.6, 11, hsMat, surf + 1.2, 40.2, -12, bd);
    B(2.4, 15, 3.2, hsMat, surf + 1.2, 33, -16.7, bd);
    if (has('Motherboard')) {
      B(0.2, 0.3, 9, led('b'), surf + 2.4, 41.6, -12, bd);
      B(0.2, 12, 0.3, led('a'), surf + 2.4, 33, -16.7, bd);
    }
    B(3.4, 9, 0.7, mats.black, surf + 1.4, 38, -19.5, bd);                 // I/O cover
    B(1.4, 5.5, 6.5, hsMat, surf + 0.7, 20.9, 6, bd);                      // chipset heatsink
    B(0.9, 2.2, 9, hsMat, surf + 0.45, 28.6, -4, bd);                      // M.2 shield
    B(0.8, 1.0, 11, mats.gray, surf + 0.4, 24, -10, bd);                   // PCIe x16 slot
    for (let i = 0; i < 4; i++) B(1.0, 13.2, 0.45, mats.gray, surf + 0.5, 33.7, 2.4 + i * 0.95, bd); // RAM slots
    B(1.2, 6.4, 1.4, mats.black, surf + 0.6, 33, 10.2, bd);                // 24-pin
    B(1.2, 1.8, 4.2, mats.black, surf + 0.6, 41.3, -9, bd);                // CPU power
    tag(bd, 'Motherboard');
    g.add(bd);

    // ---- CPU
    const sockY = 33.6, sockZ = -8;
    const cpuG = new THREE.Group();
    B(0.3, 5.8, 5.8, mats.metal, surf + 0.15, sockY, sockZ, cpuG);
    if (has('CPU')) B(0.5, 3.8, 3.8, M(0xc4c9d2, { roughness: 0.25, metalness: 1 }), surf + 0.5, sockY, sockZ, cpuG);
    tag(cpuG, 'CPU');
    g.add(cpuG);

    // ---- cooling
    const coolG = new THREE.Group();
    const isLiquid = has('Cooling') && (P.Cooling.category === 'Liquid Cooling' || /\baio\b|liquid|water|(240|280|360)\s?mm|\b(240|280|360)\b/i.test(nm('Cooling')));
    let radFans = 0, fanD = 12;
    if (has('Cooling') && !isLiquid) {
      // dual tower air cooler: fin blocks on both sides of a 120 mm fan
      const finTex = (function () {
        const c = document.createElement('canvas'); c.width = 64; c.height = 128;
        const x = c.getContext('2d'); x.fillStyle = '#9aa1ad'; x.fillRect(0, 0, 64, 128);
        x.fillStyle = '#5a606b'; for (let i = 0; i < 128; i += 4) x.fillRect(0, i, 64, 2);
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2); return t;
      })();
      const finMat = new THREE.MeshStandardMaterial({ map: finTex, roughness: 0.4, metalness: 0.85 });
      const ch = 14, cx = surf + 0.6 + ch / 2;
      B(ch, 12, 3.6, finMat, cx, sockY, sockZ - 4.1, coolG);
      B(ch, 12, 3.6, finMat, cx, sockY, sockZ + 4.1, coolG);
      B(ch + 0.1, 12.2, 0.5, mats.dark, cx, sockY, sockZ - 6.1, coolG);
      B(1.2, 5.6, 5.6, M(0xb87333, { roughness: 0.3, metalness: 1 }), surf + 0.9, sockY, sockZ, coolG);
      B(0.4, 11, 11.2, M(0x181a20, { roughness: 0.35, metalness: 0.7 }), surf + 0.6 + ch + 0.2, sockY, sockZ, coolG);
      B(0.2, 7, 0.3, led('a'), surf + 0.6 + ch + 0.45, sockY, sockZ - 3, coolG);
      const f = makeFan(11.8, 8);
      f.position.set(cx, sockY, sockZ);
      coolG.add(f);
    } else if (has('Cooling') && isLiquid) {
      const m = nm('Cooling').match(/(240|280|360)\s?mm|\b(240|280|360)\b/);
      const size = m ? parseInt(m[1] || m[2], 10) : 240;
      radFans = size === 360 ? 3 : 2;
      fanD = size === 280 ? 14 : 12;
      CY(3.7, 2.6, M(0x16181e, { roughness: 0.35, metalness: 0.8 }), 'x', surf + 1.8, sockY, sockZ, coolG, 40);
      const pr = new THREE.Mesh(new THREE.RingGeometry(2.3, 3.2, 48), led('a'));
      pr.rotation.y = Math.PI / 2; pr.position.set(surf + 3.12, sockY, sockZ);
      coolG.add(pr);
      const pc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40), new THREE.MeshBasicMaterial({ map: textTex(['B'], 128, 128, { fg: '#cfd6e6', bg: '#0c0e13', size: 80 }) }));
      pc.rotation.y = Math.PI / 2; pc.position.set(surf + 3.13, sockY, sockZ);
      coolG.add(pc);
      glow(coolG, surf + 3.8, sockY, sockZ, 11, 'a', 0.5);
      const radH = radFans * fanD;
      B(12.4, radH, 2.7, M(0x1a1c22, { roughness: 0.5, metalness: 0.7 }), -1, 26, 17.9, coolG);
      cable(coolG, [[surf + 2, sockY + 3.2, sockZ], [-6.6, 41.4, -4], [-5.4, 44.2, 6], [-4.2, 44.4, 14], [-4, 44.2, 17.6]], 0.85);
      cable(coolG, [[surf + 2, sockY - 3.2, sockZ], [-3.6, 29.5, -2], [1.6, 38, 8], [1, 43, 14], [0.2, 44.2, 17.6]], 0.85);
    } else if (has('CPU')) {
      // CPU selected but no cooler chosen: a small stock cooler so the socket is not bare
      B(3.4, 8, 8, mats.dark, surf + 2, sockY, sockZ, coolG);
      CY(3.2, 0.5, mats.gray, 'x', surf + 3.8, sockY, sockZ, coolG, 24);
    }
    tag(coolG, 'Cooling');
    g.add(coolG);

    // ---- front fans (or radiator fans), rear fan
    const frontFans = radFans || 3;
    const fd = radFans ? fanD : 12;
    const fanG = new THREE.Group();
    for (let i = 0; i < frontFans; i++) {
      const f = makeFan(fd, 8 + i);
      const span = frontFans * fd;
      f.position.set(-1, 26 - span / 2 + fd / 2 + i * fd, 20.8);
      fanG.add(f);
      glow(fanG, f.position.x, f.position.y, 23.6, fd * 1.25, i % 2 ? 'b' : 'a', 0.38);
    }
    const rear = makeFan(12, 9);
    rear.position.set(0, 39, -D / 2 + 1.9);
    rear.rotation.y = Math.PI;
    fanG.add(rear);
    g.add(fanG);

    // ---- RAM
    const sticks = ramSticks();
    if (sticks) {
      const ramG = new THREE.Group();
      const order = sticks === 1 ? [1] : sticks === 2 ? [1, 3] : sticks === 3 ? [0, 1, 3] : [0, 1, 2, 3];
      const spread = M(isWhite(nm('RAM')) ? 0xe3e6ec : 0x3a3e49, { roughness: 0.35, metalness: 0.85 });
      const rgbRam = /rgb|argb|led|vengeance|trident|fury|lighting|aura|\bdominator\b/i.test(nm('RAM'));
      order.forEach((i) => {
        const z = 2.4 + i * 0.95;
        B(3.3, 13.3, 0.82, spread, surf + 1.65, 33.7, z, ramG);
        B(0.15, 12, 0.5, rgbRam ? led('b') : mats.gray, surf + 3.35, 33.7, z, ramG);
        if (rgbRam) glow(ramG, surf + 3.7, 33.7, z, 7, 'b', 0.35);
      });
      tag(ramG, 'RAM');
      g.add(ramG);
    }

    // ---- storage
    if (has('Storage')) {
      const stG = new THREE.Group();
      const cat = P.Storage.category;
      const n = nm('Storage');
      if (cat === 'HDD') {
        B(10.2, 2.6, 14.7, M(0xb8bdc7, { roughness: 0.3, metalness: 0.9 }), 0, 13.9 + 1.4, -8, stG);
      } else if (/sata|2\.5/i.test(n)) {
        B(7, 0.8, 10, M(0x15171c, { roughness: 0.4, metalness: 0.7 }), 0, 13.9 + 0.5, 4, stG);
      } else {
        B(0.9, 2.4, 7.6, M(0x23262d, { roughness: 0.35, metalness: 0.85 }), surf + 0.5, 19.6, -4, stG);
        B(0.2, 0.3, 6, led('a'), surf + 1.0, 20.6, -4, stG);
      }
      tag(stG, 'Storage');
      g.add(stG);
    }

    // ---- GPU
    let gpuConn = null;
    if (has('GPU')) {
      const gg = buildGPU(P.GPU);
      const sp = gg.userData.spec;
      const holder = new THREE.Group();
      holder.add(gg);
      const m4 = new THREE.Matrix4();
      if (!S.vertical) {
        m4.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0));
        holder.position.set(surf - 0.05 + sp.hc / 2, 24.3, -19.2 + sp.len / 2);
      } else {
        m4.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0));
        holder.position.set(W / 2 - 1.4 - sp.t / 2, 22 + sp.hc / 2 - 6, -19.2 + sp.len / 2);
      }
      gg.setRotationFromMatrix(m4);
      tag(holder, 'GPU');
      g.add(holder);
      g.updateMatrixWorld(true);
      const wp = new THREE.Vector3();
      gg.userData.conn.getWorldPosition(wp);
      gpuConn = g.worldToLocal(wp.clone());
    }

    // ---- cables (only when the parts they connect exist)
    if (has('Motherboard')) {
      cable(g, [[-3, 13.9, 2], [-5.5, 19, 6.5], [-8.2, 26, 10.6], [surf + 0.6, 30.2, 10.2]], 0.9);
      cable(g, [[-6, 13.9, -17], [-6.5, 26, -21.3], [-7, 43, -21.3], [-8, 44.4, -14], [surf + 0.6, 42, -10.5]], 0.45);
    }
    if (gpuConn) {
      const c = gpuConn;
      if (!S.vertical) cable(g, [[4, 13.9, 0], [6.4, 17.5, 1.5], [6, 22, 4.5], [c.x + 1.5, c.y - 0.5, c.z - 0.5], [c.x + 0.3, c.y, c.z]], 0.38);
      else cable(g, [[3, 13.9, 5], [2.6, 20, 9.6], [3, 27.5, 10], [c.x - 0.5, c.y + 1.2, c.z - 0.5], [c.x, c.y + 0.2, c.z]], 0.38);
    }

    // glow inside the case lights the desk and parts
    pointLight(g, 0, 28, 0, 'a', 0.55, 70);
    pointLight(g, 0, 24, 18, 'b', 0.3, 60);
    const inner = new THREE.PointLight(0xdfe8ff, 0.9, 60, 1.5);   // soft white light so parts stay readable
    inner.position.set(8, 30, 6);
    g.add(inner);
    return g;
  }

  // GPU in its own canonical frame:
  //  length along x (bracket at -x), height along y (logo edge -y, connector edge +y), thickness along z (fans +z)
  function buildGPU(part) {
    const sp = gpuSpec(part.name);
    const L = sp.len, H = sp.hc, T = sp.t, nF = sp.fans;
    const white = isWhite(part.name);
    const g = new THREE.Group();
    g.userData.spec = sp;
    const shell = M(white ? 0xe3e6ec : 0x181a20, { roughness: 0.42, metalness: 0.6 });
    const plate = M(white ? 0xc3c8d0 : 0x2b2e36, { roughness: 0.35, metalness: 0.85 });
    B(L, H, T - 0.6, shell, 0, 0, 0.3, g);
    B(L, H - 0.5, 0.5, plate, 0, 0, -T / 2 + 0.25, g);
    B(0.3, H + 1.2, T, mats.metal, -L / 2 - 0.15, 0, 0, g);        // I/O bracket
    const fd = H - 1.9;
    for (let i = 0; i < nF; i++) {
      const x = -L / 2 + 1.6 + ((L - 3.2) * (i + 0.5)) / nF;
      const f = makeFan(Math.min(fd, (L - 3.2) / nF - 0.4), 10);
      f.position.set(x, 0, T / 2 - 0.2);
      f.scale.z = 0.5;
      g.add(f);
    }
    const strip = B(L * 0.62, 0.14, 0.5, led('a'), L * 0.04, -H / 2 - 0.02, 0.2, g);
    strip.castShadow = false;
    glow(g, L * 0.04, -H / 2 - 0.6, 0.2, Math.max(7, L * 0.3), 'a', 0.55);
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(L * 0.4, Math.min(T * 0.5, 2.4)),
      new THREE.MeshBasicMaterial({ map: textTex([gpuLabel(part.name)], 512, 96, { fg: '#e9edf7', size: 64 }), transparent: true, side: THREE.DoubleSide })
    );
    decal.rotation.x = Math.PI / 2;
    decal.rotation.z = Math.PI;
    decal.position.set(-L * 0.18, -H / 2 - 0.06, 0.35);
    g.add(decal);
    const conn = new THREE.Object3D();
    conn.position.set(L / 2 - 4.5, -H / 2, 0.2);
    g.add(conn);
    B(3.2, 1.1, 1.7, mats.black, L / 2 - 4.5, -H / 2 - 0.45, 0.2, g);
    g.userData.conn = conn;
    return g;
  }

  // ------------------------------------------------------------------ desk and accessories
  function buildDesk() {
    const g = new THREE.Group();
    const top = M(0x16181e, { roughness: 0.8, metalness: 0.05 });
    const leg = M(0x15171c, { roughness: 0.6, metalness: 0.4 });
    B(200, 3, 80, top, 0, -1.5, 0, g);
    B(3, 71, 70, leg, -92, -38.5, 0, g);
    B(3, 71, 70, leg, 92, -38.5, 0, g);
    B(184, 28, 2, leg, 0, -20, -30, g);
    B(198, 0.4, 0.4, led('b'), 0, -3.2, 39.4, g);
    pointLight(g, 0, -14, 46, 'b', 0.3, 120);
    return g;
  }

  function monitorSize() {
    const n = xn('Monitor');
    let inch = 27;
    const m1 = n.match(/(\d{2}(?:\.\d)?)\s*(?:"|”|''|-?inch|in\b|дюйм)/i);
    if (m1) inch = parseFloat(m1[1]);
    else { const m2 = n.match(/\b(2[2-9]|3[0-9]|4[0-9])\b/); if (m2) inch = parseInt(m2[1], 10); }
    inch = Math.max(19, Math.min(49, inch));
    let ratio = 16 / 9;
    if (/32:9|dqhd|\bg9\b/i.test(n) || inch >= 45) ratio = 32 / 9;
    else if (inch >= 34 || /ultrawide|21:9|uwqhd|uwfhd/i.test(n)) ratio = 21 / 9;
    const d = inch * 2.54;
    const h = d / Math.sqrt(1 + ratio * ratio);
    return { w: h * ratio, h: h, inch: inch };
  }

  let screenCtx = null, screenTex = null, screenW = 1024, screenH = 576;
  function buildMonitor(mx, ms) {
    const g = new THREE.Group();
    const bez = M(0x0d0e12, { roughness: 0.5, metalness: 0.5 });
    const w = ms.w, h = ms.h, cy = 12 + h / 2;
    g.position.set(mx, 0, -20);
    B(w + 0.9, h + 0.9, 1.0, bez, 0, cy, 0, g);
    B(w * 0.55, h * 0.6, 2.4, bez, 0, cy, -1.7, g);
    const neckH = 12 + h * 0.25;
    B(4.5, neckH, 1.6, mats.metal, 0, neckH / 2, -3.6, g);
    B(28, 0.9, 18, mats.metal, 0, 0.45, -2, g);
    screenW = 1024; screenH = Math.round(1024 / (w / h));
    const c = document.createElement('canvas'); c.width = screenW; c.height = screenH;
    screenCtx = c.getContext('2d');
    screenTex = new THREE.CanvasTexture(c);
    screenTex.encoding = THREE.sRGBEncoding;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    scr.position.set(0, cy, 0.52);
    g.add(scr);
    drawScreen(0);
    const sl = new THREE.PointLight(0x6f8cff, 0.7, 90, 1.4);
    sl.position.set(0, cy - 5, 22);
    g.add(sl);
    reg.screenLight = sl;
    if (hasX('Webcam')) {
      B(5, 1.6, 2.2, mats.black, 0, cy + h / 2 + 1.2, 0.2, g);
      CY(0.5, 0.4, mats.dark, 'z', 0, cy + h / 2 + 1.2, 1.4, g, 16);
    }
    tag(g, 'Monitor');
    return g;
  }
  function drawScreen(t) {
    if (!screenCtx) return;
    const g = screenCtx, w = screenW, h = screenH;
    const hue = ((S.base.getHSL({}).h * 360) + Math.sin(t * 0.3) * 25 + 360) % 360;
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'hsl(' + hue + ',70%,16%)');
    gr.addColorStop(1, 'hsl(' + ((hue + 60) % 360) + ',70%,10%)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.lineWidth = 6;
    for (let k = 0; k < 4; k++) {
      g.strokeStyle = 'hsla(' + ((hue + k * 25) % 360) + ',90%,62%,' + (0.5 - k * 0.1) + ')';
      g.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = h * 0.62 + Math.sin(x * 0.008 + t * 0.9 + k) * h * 0.09 + Math.sin(x * 0.02 + t * 0.4) * h * 0.03 - k * 14;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#fff';
    g.font = '700 ' + Math.round(h * 0.12) + 'px system-ui, Arial';
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText('BuildMate', w * 0.06, h * 0.08);
    g.font = '500 ' + Math.round(h * 0.045) + 'px system-ui, Arial';
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.fillText('Build Your Perfect Setup.', w * 0.06, h * 0.22);
    const fps = 140 + Math.round(Math.sin(t * 1.3) * 12);
    g.textAlign = 'right';
    g.fillText(fps + ' FPS', w * 0.96, h * 0.08);
    screenTex.needsUpdate = true;
  }

  function buildKeyboard() {
    const n = xn('Keyboard').toLowerCase();
    const layout = /60%|\b60\b|mini|compact/.test(n) ? 'c' : /tkl|tenkeyless|80%|75%|87/.test(n) ? 't' : 'f';
    const main = [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
      [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
      [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
      [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
      [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25],
    ];
    const keys = [];
    const zOff = layout === 'c' ? 0 : 1.25;
    main.forEach((row, r) => { let x = 0; row.forEach((w) => { keys.push([x + w / 2, zOff + r, w]); x += w; }); });
    let width = 15;
    if (layout !== 'c') {
      let x = 0;
      const fr = [1, 'g', 1, 1, 1, 1, 'h', 1, 1, 1, 1, 'h', 1, 1, 1, 1];
      fr.forEach((w) => { if (w === 'g') x += 1; else if (w === 'h') x += 0.5; else { keys.push([x + 0.5, 0, 1]); x += 1; } });
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) { if (r === 3 && c !== 1) continue; keys.push([15.4 + c + 0.5, zOff + r, 1]); }
      width = 18.4;
    }
    if (layout === 'f') {
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) keys.push([width + 0.4 + c + 0.5, zOff + r, 1]);
      width = width + 4.4;
    }
    const depth = zOff + 5;
    const u = 1.9;
    const g = new THREE.Group();
    B(width * u + 1.4, 1.6, depth * u + 1.4, M(0x15171c, { roughness: 0.45, metalness: 0.6 }), 0, 0.8, 0, g);
    B(width * u + 1.5, 0.25, 0.3, led('a'), 0, 0.5, depth * u / 2 + 0.7, g);
    const keyMat = M(0x23262e, { roughness: 0.55, metalness: 0.15 });
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.9, 1), keyMat, keys.length);
    const dm = new THREE.Object3D();
    keys.forEach((k, i) => {
      dm.position.set(k[0] * u - (width * u) / 2, 1.95, k[1] * u - (depth * u) / 2 + u / 2);
      dm.scale.set(k[2] * u - 0.22, 1, u - 0.22);
      dm.updateMatrix();
      inst.setMatrixAt(i, dm.matrix);
    });
    inst.castShadow = true;
    g.add(inst);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(width * u, depth * u), led('b'));
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = 1.62;
    plate.material.opacity = 0.5; plate.material.transparent = true;
    g.add(plate);
    glow(g, 0, 3, 0, width * u * 0.9, 'a', 0.22);
    g.rotation.x = -0.07;
    const holder = new THREE.Group();
    holder.add(g);
    tag(holder, 'Keyboard');
    return { group: holder, w: width * u, d: depth * u };
  }

  function buildMouse() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), M(0x17191f, { roughness: 0.4, metalness: 0.4 }));
    body.scale.set(3.1, 1.8, 5.4);
    body.position.y = 1.3;
    body.castShadow = true;
    g.add(body);
    B(0.12, 0.2, 2.8, mats.black, 0, 3.05, -1.6, g);
    B(0.7, 0.2, 1.3, led('a'), 0, 3.1, -0.6, g);
    B(4.4, 0.2, 0.3, led('b'), 0, 1.0, 5.1, g);
    glow(g, 0, 1.2, 0, 9, 'b', 0.25);
    tag(g, 'Mouse');
    return g;
  }

  function buildPad(w, d) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * d / w);
    const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, c.width, c.height);
    gr.addColorStop(0, '#171a24'); gr.addColorStop(1, '#0e1017');
    x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = 'rgba(120,140,255,.10)'; x.lineWidth = 2;
    for (let i = 0; i < c.width; i += 48) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, c.height); x.stroke(); }
    for (let j = 0; j < c.height; j += 48) { x.beginPath(); x.moveTo(0, j); x.lineTo(c.width, j); x.stroke(); }
    x.strokeStyle = 'rgba(138,92,246,.55)'; x.lineWidth = 8; x.strokeRect(12, 12, c.width - 24, c.height - 24);
    x.fillStyle = 'rgba(255,255,255,.18)'; x.font = '700 54px system-ui, Arial'; x.textAlign = 'right';
    x.fillText('BuildMate', c.width - 40, c.height - 36);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    const m = B(w, 0.4, d, M(0x161821, { map: t, roughness: 0.9, metalness: 0 }), 0, 0.2, 0);
    const g = new THREE.Group(); g.add(m);
    tag(g, 'Mousepad');
    return g;
  }

  function buildHeadset() {
    const g = new THREE.Group();
    const col = M(0x181a20, { roughness: 0.45, metalness: 0.4 });
    CY(6.5, 0.8, mats.black, 'y', 0, 0.4, 0, g, 40);
    CY(0.9, 29, mats.metal, 'y', 0, 14.5, 0, g, 16);
    const band = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.8, 10, 40, Math.PI), col);
    band.position.y = 20.4;
    band.castShadow = true;
    g.add(band);
    [-1, 1].forEach((s) => {
      CY(4.6, 3.2, col, 'x', s * 9.5, 20.4, 0, g, 32);
      const r = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.4, 40), led('b'));
      r.rotation.y = s * Math.PI / 2; r.position.set(s * 11.15, 20.4, 0);
      g.add(r);
      glow(g, s * 12, 20.4, 0, 9, 'b', 0.3);
    });
    tag(g, 'Headset');
    return g;
  }

  function buildSpeaker() {
    const g = new THREE.Group();
    B(11, 20, 13, M(0x15171c, { roughness: 0.5, metalness: 0.3 }), 0, 10, 0, g);
    CY(4.2, 0.6, mats.dark, 'z', 0, 7, 6.6, g, 32);
    CY(1.6, 0.6, mats.dark, 'z', 0, 15.2, 6.6, g, 24);
    const r = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.7, 40), led('a'));
    r.position.set(0, 7, 6.95); g.add(r);
    return g;
  }

  function buildChair() {
    const g = new THREE.Group();
    const leather = M(0x13151a, { roughness: 0.6, metalness: 0.1 });
    const accent = M(0x2f80ff, { roughness: 0.6, metalness: 0.1 });
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = (i / 5) * Math.PI * 2;
      B(30, 2.4, 4, mats.black, 15, 6, 0, arm);
      const w = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10), mats.dark);
      w.position.set(30, 2.6, 0); w.castShadow = true;
      arm.add(w);
      g.add(arm);
    }
    CY(3, 30, mats.metal, 'y', 0, 21, 0, g, 20);
    B(50, 8, 48, leather, 0, 42, 0, g);
    B(30, 0.5, 40, accent, 0, 46.3, 0, g);
    const back = new THREE.Group();
    back.position.set(0, 47, 22);
    back.rotation.x = 0.16;
    B(46, 68, 10, leather, 0, 34, 0, back);
    B(8, 44, 12, leather, -21, 28, -1, back);
    B(8, 44, 12, leather, 21, 28, -1, back);
    B(26, 54, 0.6, accent, 0, 34, -5.2, back);
    B(24, 14, 8, accent, 0, 74, -2, back);
    g.add(back);
    [-1, 1].forEach((s) => { B(3, 18, 3, mats.black, s * 26, 56, 4, g); B(6, 3, 26, leather, s * 26, 66, -2, g); });
    tag(g, 'Chair');
    return g;
  }

  // ------------------------------------------------------------------ build / rebuild
  function buildScene() {
    if (world) scene.remove(world);
    world = new THREE.Group();
    reg = { spin: [], a: [], b: [], glows: [], lights: [], pick: [], slots: {}, glass: null, screenLight: null };
    initMats();
    world.add(buildDesk());
    world.add(buildCase());
    if (S.accessories) {
      const ms = monitorSize();
      const mx = Math.min(-8, 46 - ms.w / 2);
      world.add(buildMonitor(mx, ms));
      const spL = buildSpeaker(); spL.position.set(mx - ms.w / 2 - 12, 0, -22); spL.rotation.y = 0.12; world.add(spL);
      const spR = buildSpeaker(); spR.position.set(Math.min(mx + ms.w / 2 + 12, 40), 0, -22); spR.rotation.y = -0.12; world.add(spR);
      const kb = buildKeyboard();
      const pad = buildPad(Math.max(78, kb.w + 40), 38);
      pad.position.set(mx + 2, 0, 18);
      world.add(pad);
      kb.group.position.set(mx - 4, 0.4, 17);
      world.add(kb.group);
      const mouse = buildMouse();
      mouse.position.set(mx - 4 + kb.w / 2 + 14, 0.4, 17);
      world.add(mouse);
      const hs = buildHeadset(); hs.position.set(-86, 0, -4); world.add(hs);
      if (S.chair) {
        const ch = buildChair();
        ch.scale.setScalar(0.85);
        ch.position.set(mx - 70, -74, 96);
        ch.rotation.y = Math.PI - 0.7;
        world.add(ch);
      }
    }
    scene.add(world);
    applyNight();
    updateRgb(0);
  }

  // ------------------------------------------------------------------ lighting modes and RGB
  function applyNight() {
    const k = S.night ? 0.12 : 1;
    baseLights.forEach((b) => (b[0].intensity = b[1] * k));
    renderer.toneMappingExposure = S.night ? 1.05 : 1.0;
    scene.background.set(S.night ? 0x05060a : 0x0a0c11);
    scene.fog.color.set(S.night ? 0x05060a : 0x0a0c11);
    if (world) world.traverse((o) => { if (o.material && o.material.envMapIntensity !== undefined) o.material.envMapIntensity = S.night ? 0.25 : 0.55; });
  }
  const cA = new THREE.Color(), cB = new THREE.Color(), tmp = {};
  function updateRgb(t) {
    if (!reg) return;
    if (!S.rgbOn) { cA.setRGB(0.02, 0.02, 0.025); cB.copy(cA); }
    else if (S.rgbMode === 'rainbow') { cA.setHSL((t * 0.08) % 1, 1, 0.5); cB.setHSL((t * 0.08 + 0.3) % 1, 1, 0.5); }
    else {
      const hsl = S.base.getHSL(tmp);
      const k = S.rgbMode === 'breathing' ? 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.8)) : 1;
      cA.copy(S.base).multiplyScalar(k);
      cB.setHSL((hsl.h + 0.14) % 1, Math.min(1, hsl.s + 0.1), hsl.l).multiplyScalar(k);
    }
    const paint = (list, c) => list.forEach((m) => { if (m.emissive) m.emissive.copy(c); else m.color.copy(c); });
    paint(reg.a, cA); paint(reg.b, cB);
    reg.glows.forEach((g) => { g.m.color.copy(g.kind === 'a' ? cA : cB); g.m.opacity = S.rgbOn ? g.op * (S.night ? 1.5 : 1) : 0; });
    reg.lights.forEach((l) => { l.l.color.copy(l.kind === 'a' ? cA : cB); l.l.intensity = S.rgbOn ? l.base * (S.night ? 1.8 : 1) : 0; });
  }

  // ------------------------------------------------------------------ interaction: picking, labels, card
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const hl = new THREE.BoxHelper(new THREE.Object3D(), 0x4da3ff);
  hl.visible = false;
  scene.add(hl);
  const card = document.getElementById('card');
  const labelsEl = document.getElementById('labels');
  const SLOT_NAMES = { PSU: 'Power supply', Mousepad: 'Mousepad', Speakers: 'Speakers' };

  function partFor(slot) { return P[slot] || X[slot] || null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function showCard(slot) {
    if (!card) return;
    const part = partFor(slot);
    const label = SLOT_NAMES[slot] || slot;
    if (!part) {
      card.innerHTML = '<button class="x" aria-label="Close">×</button><div class="k">' + label + '</div><div class="n">Not selected yet</div><div class="s">Pick one in the list. The 3D view shows a generic placeholder.</div>';
    } else {
      const price = part.price ? Number(part.price).toLocaleString('en-US') + '₮' : '';
      card.innerHTML = '<button class="x" aria-label="Close">×</button><div class="k">' + label + '</div><div class="n">' + esc(part.name) + '</div>' +
        '<div class="s">' + esc(part.store || '') + (price ? ' · <b>' + price + '</b>' : '') + '</div>' +
        (part.url ? '<a href="' + esc(part.url) + '" target="_blank" rel="noopener">View at store</a>' : '');
    }
    card.style.display = 'block';
    card.querySelector('.x').onclick = clearSel;
  }
  let selected = null;
  function clearSel() { selected = null; hl.visible = false; if (card) card.style.display = 'none'; }
  function select(slot) {
    selected = slot;
    const grp = reg.slots[slot];
    if (!grp) return;
    hl.setFromObject(grp);
    hl.visible = true;
    showCard(slot);
  }
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (HERO || !downAt) return;
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(reg.pick, true).filter((h) => !h.object.userData.isGlass);
    if (!hits.length) { clearSel(); return; }
    let o = hits[0].object;
    while (o && !o.userData.slot) o = o.parent;
    if (o) select(o.userData.slot);
  });

  const labelDivs = {};
  function updateLabels() {
    if (!labelsEl) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    const box = new THREE.Box3(), v = new THREE.Vector3();
    Object.keys(reg.slots).forEach((slot) => {
      const part = partFor(slot);
      let el = labelDivs[slot];
      if (!el) { el = document.createElement('div'); el.className = 'lab'; labelsEl.appendChild(el); labelDivs[slot] = el; }
      if (!S.labels || !part || slot === 'Case' || slot === 'Chair' || slot === 'Mousepad') { el.style.display = 'none'; return; }
      box.setFromObject(reg.slots[slot]).getCenter(v);
      v.project(camera);
      if (v.z > 1) { el.style.display = 'none'; return; }
      el.style.display = 'block';
      el.textContent = (SLOT_NAMES[slot] || slot) + ': ' + (part.name.length > 28 ? part.name.slice(0, 27) + '…' : part.name);
      el.style.transform = 'translate(' + (((v.x + 1) / 2) * w) + 'px,' + (((1 - v.y) / 2) * h) + 'px) translate(-50%,-50%)';
    });
    Object.keys(labelDivs).forEach((k) => { if (!reg.slots[k]) labelDivs[k].style.display = 'none'; });
  }

  // camera fly
  let fly = null;
  function flyTo(v) {
    fly = { t0: performance.now(), dur: 900, p0: camera.position.clone(), t0v: controls.target.clone(), p1: new THREE.Vector3(...v.p), t1: new THREE.Vector3(...v.t) };
  }
  function saveCam() {
    if (HERO) return;
    try { sessionStorage.setItem('bm_cam', JSON.stringify({ p: camera.position.toArray(), t: controls.target.toArray() })); } catch (e) { /* storage not available */ }
  }
  controls.addEventListener('end', saveCam);
  if (!HERO) {
    try {
      const sv = JSON.parse(sessionStorage.getItem('bm_cam') || 'null');
      if (sv && sv.p && sv.t) { camera.position.fromArray(sv.p); controls.target.fromArray(sv.t); controls.update(); }
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ UI wiring
  const $ = (id) => document.getElementById(id);
  function sync() { const el = $('t-rotate'); if (el) el.checked = S.autorotate; }
  function bind() {
    document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { flyTo(VIEWS[b.dataset.view]); S.autorotate = false; controls.autoRotate = false; sync(); }));
    const tg = (id, k, after) => { const el = $(id); if (!el) return; el.onchange = () => { S[k] = el.checked; saveOpts(); if (after) after(); }; };
    tg('t-rotate', 'autorotate', () => { controls.autoRotate = S.autorotate; });
    tg('t-labels', 'labels');
    tg('t-glass', 'glass', () => { if (reg.glass) reg.glass.visible = S.glass; });
    tg('t-night', 'night', applyNight);
    tg('t-rgb', 'rgbOn');
    tg('t-acc', 'accessories', () => { clearSel(); buildScene(); });
    tg('t-chair', 'chair', () => { buildScene(); });
    tg('t-vert', 'vertical', () => { clearSel(); buildScene(); });
    const col = $('rgb-color');
    if (col) {
      col.value = '#' + S.base.getHexString();
      col.oninput = () => {
        S.base.set(col.value);
        if (S.rgbMode === 'rainbow') { S.rgbMode = 'static'; const m = $('rgb-mode'); if (m) m.value = 'static'; }
        saveOpts();
      };
    }
    const mode = $('rgb-mode');
    if (mode) { mode.value = S.rgbMode; mode.onchange = () => { S.rgbMode = mode.value; saveOpts(); }; }
    const shot = $('shot');
    if (shot) shot.onclick = () => {
      renderer.render(scene, camera);
      const a = document.createElement('a');
      a.href = renderer.domElement.toDataURL('image/png');
      a.download = 'buildmate-pc.png';
      a.click();
    };
  }
  function initChecks() {
    const set = (id, v) => { const el = $(id); if (el) el.checked = v; };
    set('t-rotate', S.autorotate); set('t-labels', S.labels); set('t-glass', S.glass); set('t-night', S.night);
    set('t-rgb', S.rgbOn); set('t-acc', S.accessories); set('t-chair', S.chair); set('t-vert', S.vertical);
  }

  // ------------------------------------------------------------------ resize + loop
  function resize() {
    const w = stage.clientWidth || 600, h = stage.clientHeight || 400;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  buildScene();
  initChecks();
  bind();

  const clock = new THREE.Clock();
  let lastScreen = 0, firstFrame = true;
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    if (fly) {
      let k = (performance.now() - fly.t0) / fly.dur;
      if (k >= 1) { k = 1; saveCam(); }
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(fly.p0, fly.p1, e);
      controls.target.lerpVectors(fly.t0v, fly.t1, e);
      if (k === 1) fly = null;
    }
    controls.update();
    reg.spin.forEach((s) => (s.obj.rotation.z += dt * s.speed));
    updateRgb(t);
    if (t - lastScreen > 0.1) { drawScreen(t); lastScreen = t; }
    if (selected && hl.visible && reg.slots[selected]) hl.setFromObject(reg.slots[selected]);
    if (!HERO) updateLabels();
    renderer.render(scene, camera);
    if (firstFrame) { firstFrame = false; if (loadingEl) loadingEl.style.display = 'none'; window.__bmReady = true; }
  }
  frame();
  window.__bm = { scene, camera, controls, S, VIEWS, flyTo: (v) => flyTo(VIEWS[v]), set: (p, t) => { camera.position.set(...p); controls.target.set(...t); controls.update(); } };
})();
