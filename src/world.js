import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/* ------------------------------------------------------------------ *
 *  Tiện ích dựng hình
 * ------------------------------------------------------------------ */

function makeRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function rbox(w, h, d, r = 0.07, seg = 3) {
  const radius = Math.min(r, Math.min(w, h, d) * 0.48);
  return new RoundedBoxGeometry(w, h, d, seg, radius);
}

function starShape(outer, inner, points = 5) {
  const shape = new THREE.Shape();
  const total = points * 2;
  for (let i = 0; i < total; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const a = (i / total) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function starGeometry(outer = 0.3, inner = 0.14, depth = 0.1) {
  const geo = new THREE.ExtrudeGeometry(starShape(outer, inner), {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.32,
    bevelSize: outer * 0.12,
    bevelSegments: 2,
    curveSegments: 2,
  });
  geo.center();
  return geo;
}

function std(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.02,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: (opts.emissiveIntensity ?? 1) * 0.5,
    flatShading: opts.flat ?? false,
  });
}

const glowMat = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

function glowSprite(color, size = 1, opacity = 0.7) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,.62)");
  g.addColorStop(0.55, "rgba(255,255,255,.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.setScalar(size);
  return sp;
}

function softDiscTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.5, "rgba(255,255,255,.82)");
  g.addColorStop(0.82, "rgba(255,255,255,.26)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ *
 *  Thế giới
 * ------------------------------------------------------------------ */

export function initWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.9));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05162b);
  scene.fog = new THREE.FogExp2(0x081a2c, 0.0085);

  const camera = new THREE.PerspectiveCamera(41, 1, 0.1, 260);
  camera.position.set(0, 2.0, 17);

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const rng = makeRng(20261224);
  const disc = softDiscTexture();
  const anim = []; // { update(t, dt) }

  /* ---------- Bầu trời ---------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x04162c) },
      uMid: { value: new THREE.Color(0x0b2f5c) },
      uLow: { value: new THREE.Color(0x40236a) },
      uGlow: { value: new THREE.Color(0xff9a70) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uGlow;
      uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0; float a = 0.5;
        for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 11.3; a *= 0.5; }
        return v;
      }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uLow, uMid, smoothstep(0.30, 0.56, h));
        col = mix(col, uTop, smoothstep(0.52, 0.92, h));
        // dải cực quang mềm phía trên
        float band = fbm(vec2(d.x * 2.1 + uTime * 0.018, d.z * 1.3 + h * 3.4));
        float veil = smoothstep(0.48, 0.86, band + (1.0 - abs(h - 0.66) * 3.0) * 0.26);
        vec3 aur = mix(vec3(0.18, 0.86, 0.68), vec3(1.0, 0.48, 0.62), smoothstep(0.55, 0.86, fbm(vec2(d.x * 1.4 - 3.0, d.y * 2.4 + uTime * 0.01))));
        col += aur * veil * 0.24;
        // ánh trăng vàng lan nhẹ phía chân trời
        float halo = smoothstep(0.3, 0.72, h) * (1.0 - smoothstep(0.54, 0.78, h));
        col += uGlow * halo * 0.075;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 40, 24), skyMat);
  scene.add(sky);
  anim.push((t) => { skyMat.uniforms.uTime.value = t; });

  /* ---------- Sao ---------- */
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starTint = [0xfff3d6, 0xbfe9ff, 0xffd0dc, 0xffe9a8];
  const sc = new THREE.Color();
  for (let i = 0; i < starCount; i += 1) {
    const r = 60 + rng() * 70;
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(1 - rng() * 1.25); // nghiêng về nửa trên
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r * 0.9 + 4;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    sc.setHex(starTint[Math.floor(rng() * starTint.length)]);
    const b = 0.55 + rng() * 0.5;
    starCol[i * 3] = sc.r * b;
    starCol[i * 3 + 1] = sc.g * b;
    starCol[i * 3 + 2] = sc.b * b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.62,
    map: disc,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);
  anim.push((t) => { starMat.opacity = 0.78 + Math.sin(t * 1.3) * 0.12; });

  /* ---------- Trăng ---------- */
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xffe19a, toneMapped: false });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.4, 36, 24), moonMat);
  moon.position.set(-13, 10.2, -34);
  scene.add(moon);
  const craterMat = new THREE.MeshBasicMaterial({ color: 0xf2b45a, toneMapped: false });
  [
    [-1.1, 0.9, 2.9, 0.62],
    [0.8, -0.7, 3.0, 0.8],
    [1.3, 1.1, 2.7, 0.4],
    [-0.3, -1.4, 2.85, 0.46],
    [-1.7, -0.4, 2.75, 0.3],
  ].forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), craterMat);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 40);
    moon.add(m);
  });
  const moonGlow = glowSprite(0xffcf78, 26, 0.42);
  moonGlow.position.copy(moon.position);
  scene.add(moonGlow);
  const moonHalo = glowSprite(0xff9d6c, 52, 0.16);
  moonHalo.position.copy(moon.position);
  scene.add(moonHalo);

  /* ---------- Mây xa ---------- */
  const cloudLayer = new THREE.Group();
  scene.add(cloudLayer);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xb9c6ee,
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    emissive: 0x33406e,
    emissiveIntensity: 0.55,
  });
  const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
  for (let i = 0; i < 16; i += 1) {
    const g = new THREE.Group();
    const parts = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < parts; j += 1) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set((j - parts / 2) * 1.5 + rng(), rng() * 0.4, rng() * 0.8);
      m.scale.set(1.5 + rng() * 1.2, 0.55 + rng() * 0.3, 0.9);
      g.add(m);
    }
    g.position.set((rng() * 2 - 1) * 34, -5 + rng() * 15, -22 - rng() * 24);
    g.scale.setScalar(1.5 + rng() * 2.2);
    g.userData.speed = 0.1 + rng() * 0.14;
    g.userData.x0 = g.position.x;
    cloudLayer.add(g);
    anim.push((t) => {
      g.position.x = g.userData.x0 + Math.sin(t * 0.05 + i) * 2.2 + t * g.userData.speed * 0.12;
    });
  }

  /* ---------- Sương tuyết bay ---------- */
  const snowCount = reduced ? 280 : 900;
  const snowGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(snowCount * 3);
  const sSeed = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i += 1) {
    sPos[i * 3] = (rng() * 2 - 1) * 24;
    sPos[i * 3 + 1] = (rng() * 2 - 1) * 13;
    sPos[i * 3 + 2] = (rng() * 2 - 1) * 16 - 2;
    sSeed[i * 3] = 0.35 + rng() * 0.9;
    sSeed[i * 3 + 1] = rng() * 6.28;
    sSeed[i * 3 + 2] = 0.06 + rng() * 0.2;
  }
  snowGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  const snowMat = new THREE.PointsMaterial({
    size: 0.2,
    map: disc,
    color: 0xfff6e8,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);
  anim.push((t, dt) => {
    const p = snowGeo.attributes.position.array;
    for (let i = 0; i < snowCount; i += 1) {
      const k = i * 3;
      const fall = sSeed[k] * 0.5;
      p[k + 1] -= fall * dt;
      p[k] += Math.sin(t * 0.6 + sSeed[k + 1]) * sSeed[k + 2] * dt + 0.12 * dt;
      if (p[k + 1] < -11) {
        p[k + 1] = 12.5;
        p[k] = (rng() * 2 - 1) * 24;
        p[k + 2] = (rng() * 2 - 1) * 16 - 2;
      }
      if (p[k] > 24) p[k] = -24;
    }
    snowGeo.attributes.position.needsUpdate = true;
  });

  /* ---------- Chất liệu dùng chung ---------- */
  const M = {
    snow: std(0xfff8ee, { roughness: 0.94, emissive: 0x3b4a78, emissiveIntensity: 0.32 }),
    snowShade: std(0xd7defa, { roughness: 0.96, emissive: 0x3b4a78, emissiveIntensity: 0.3 }),
    cloud: std(0xf1ecff, { roughness: 1, emissive: 0x6d6aa8, emissiveIntensity: 0.36 }),
    cloudShade: std(0xc7bdf2, { roughness: 1, emissive: 0x4b4884, emissiveIntensity: 0.32 }),
    rock: std(0x20224f, { roughness: 0.92, emissive: 0x120f30, emissiveIntensity: 0.5 }),
    rockLight: std(0x363878, { roughness: 0.9, emissive: 0x1a1845, emissiveIntensity: 0.45 }),
    berry: std(0xe5415a, { roughness: 0.52, emissive: 0x8c1528, emissiveIntensity: 0.32 }),
    berryDeep: std(0xb32642, { roughness: 0.58, emissive: 0x6e0e20, emissiveIntensity: 0.3 }),
    coral: std(0xff8a4c, { roughness: 0.56, emissive: 0xa63a10, emissiveIntensity: 0.34 }),
    gold: std(0xffd166, { roughness: 0.28, metalness: 0.72, emissive: 0xffa51f, emissiveIntensity: 0.72 }),
    goldMatte: std(0xffd166, { roughness: 0.6, emissive: 0xc27a00, emissiveIntensity: 0.55 }),
    pink: std(0xff8fa8, { roughness: 0.55, emissive: 0xa62e52, emissiveIntensity: 0.3 }),
    mint: std(0x59d8b2, { roughness: 0.5, emissive: 0x12856a, emissiveIntensity: 0.38 }),
    pineDark: std(0x11735f, { roughness: 0.82, emissive: 0x052f2a, emissiveIntensity: 0.5 }),
    pine: std(0x1a9c7f, { roughness: 0.8, emissive: 0x063a31, emissiveIntensity: 0.48 }),
    pineLight: std(0x45cfa2, { roughness: 0.76, emissive: 0x0a4a3c, emissiveIntensity: 0.48 }),
    wood: std(0x63392f, { roughness: 0.86, emissive: 0x2a130d, emissiveIntensity: 0.3 }),
    coal: std(0x141b2a, { roughness: 0.72 }),
    window: new THREE.MeshStandardMaterial({
      color: 0xffe09a,
      emissive: 0xffb23e,
      emissiveIntensity: 1.5,
      roughness: 0.4,
    }),
    star: new THREE.MeshStandardMaterial({
      color: 0xffe08a,
      emissive: 0xffc23e,
      emissiveIntensity: 1.55,
      roughness: 0.3,
      metalness: 0.3,
    }),
    lamp: new THREE.MeshStandardMaterial({
      color: 0xfff0c2,
      emissive: 0xffc65e,
      emissiveIntensity: 1.8,
      roughness: 0.4,
    }),
  };

  const addMesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  /* ================================================================
   *  ĐẢO MÂY — "một trời" (trên trái)
   * ================================================================ */
  const skyIsle = new THREE.Group();
  skyIsle.position.set(-7.8, 3.7, -2.6);
  skyIsle.rotation.y = 0.34;
  scene.add(skyIsle);

  const cloudBlobs = [
    [-2.7, 0.1, 0.2, 1.55],
    [-1.5, 0.55, -0.3, 1.85],
    [-0.1, 0.2, 0.4, 1.65],
    [1.2, 0.55, -0.2, 1.95],
    [2.5, 0.15, 0.3, 1.5],
    [3.4, -0.2, -0.4, 1.1],
    [-3.6, -0.25, -0.3, 1.15],
    [0.5, 0.9, -0.9, 1.5],
    [-1.1, 0.95, -0.8, 1.35],
    [2.1, 0.9, -0.8, 1.3],
    [0.6, -0.4, 0.7, 1.7],
    [-1.6, -0.45, 0.6, 1.55],
    [2.3, -0.45, 0.5, 1.45],
  ];
  const blobGeo = new THREE.IcosahedronGeometry(1, 2);
  cloudBlobs.forEach(([x, y, z, s], i) => {
    const m = addMesh(skyIsle, blobGeo, i % 4 === 0 ? M.cloudShade : M.cloud, x, y, z);
    m.scale.set(s, s * 0.82, s * 0.9);
    m.rotation.set(rng() * 3, rng() * 3, rng() * 3);
  });

  // Xe trượt tuyết
  const sleigh = new THREE.Group();
  sleigh.position.set(0.35, 1.62, 0.55);
  sleigh.rotation.set(-0.06, -0.1, 0.05);
  skyIsle.add(sleigh);

  // thân xe
  const sleighBody = addMesh(sleigh, rbox(2.5, 0.86, 1.05, 0.24, 4), M.berry, 0, 0.52, 0);
  sleighBody.rotation.x = 0.03;
  addMesh(sleigh, rbox(2.72, 0.22, 1.12, 0.1, 3), M.gold, 0.02, 0.15, 0);
  addMesh(sleigh, rbox(2.2, 0.1, 0.98, 0.05, 2), M.berryDeep, 0, 0.96, 0);
  // thành trước cong
  const prow = addMesh(sleigh, rbox(0.52, 1.18, 1.02, 0.24, 4), M.coral, 1.22, 0.78, 0);
  prow.rotation.z = -0.26;
  const prowTrim = addMesh(sleigh, new THREE.TorusGeometry(0.42, 0.075, 10, 28, Math.PI * 1.15), M.gold, 1.46, 1.34, 0);
  prowTrim.rotation.set(Math.PI / 2, 0, -0.55);
  // thành sau
  const stern = addMesh(sleigh, rbox(0.36, 0.72, 1.02, 0.16, 3), M.coral, -1.24, 0.86, 0);
  stern.rotation.z = 0.2;
  // ván trượt
  [-0.56, 0.56].forEach((z) => {
    const runner = addMesh(sleigh, new THREE.TorusGeometry(1.2, 0.065, 9, 26, Math.PI * 0.72), M.gold, 0, -0.26, z);
    runner.rotation.set(0, Math.PI / 2, Math.PI + 0.5);
    runner.scale.set(1, 0.68, 1);
    addMesh(sleigh, rbox(1.5, 0.08, 0.09, 0.04, 2), M.gold, -0.28, -0.3, z);
    addMesh(sleigh, rbox(0.1, 0.44, 0.1, 0.04, 2), M.gold, -0.75, 0.02, z);
    addMesh(sleigh, rbox(0.1, 0.44, 0.1, 0.04, 2), M.gold, 0.62, 0.02, z);
  });
  // quà trên xe
  const giftOnSleigh = (x, y, z, w, h, d, mat, mat2) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rng() * 0.8 - 0.4;
    sleigh.add(g);
    addMesh(g, rbox(w, h, d, 0.05, 2), mat, 0, h / 2, 0);
    addMesh(g, rbox(w + 0.02, h + 0.02, d * 0.2, 0.03, 2), mat2, 0, h / 2, 0);
    addMesh(g, rbox(w * 0.2, h + 0.02, d + 0.02, 0.03, 2), mat2, 0, h / 2, 0);
    addMesh(g, new THREE.SphereGeometry(w * 0.16, 8, 6), mat2, -w * 0.16, h + 0.06, 0);
    addMesh(g, new THREE.SphereGeometry(w * 0.16, 8, 6), mat2, w * 0.16, h + 0.06, 0);
  };
  giftOnSleigh(-0.52, 0.98, 0.05, 0.72, 0.62, 0.7, M.mint, M.gold);
  giftOnSleigh(0.32, 0.98, -0.08, 0.8, 0.78, 0.72, M.gold, M.berry);
  giftOnSleigh(-0.02, 1.74, 0.02, 0.5, 0.42, 0.5, M.pink, M.gold);
  giftOnSleigh(-0.88, 1.56, 0.12, 0.4, 0.32, 0.42, M.coral, M.window);

  // dây đèn quanh xe
  const fairylights = (parent, points, color, size = 0.34) => {
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const geo = new THREE.SphereGeometry(0.07, 8, 6);
    points.forEach((p) => { addMesh(parent, geo, mat, p[0], p[1], p[2]); });
    points.forEach((p) => {
      const s = glowSprite(color, size, 0.62);
      s.position.set(p[0], p[1], p[2]);
      parent.add(s);
    });
  };
  fairylights(sleigh, [
    [-1.15, 1.1, 0.6], [-0.5, 1.14, 0.62], [0.2, 1.1, 0.62], [0.9, 1.18, 0.6],
    [-0.95, 0.34, 0.66], [-0.2, 0.28, 0.68], [0.55, 0.32, 0.66],
  ], 0xffd97a, 0.42);

  // Ngôi sao trang trí treo trên đảo mây
  const skyStarGeo = starGeometry(0.52, 0.24, 0.18);
  const bigSkyStar = addMesh(skyIsle, skyStarGeo, M.star, 2.95, 2.6, 0.2);
  const bigSkyStarGlow = glowSprite(0xffd166, 4.6, 0.55);
  bigSkyStarGlow.position.set(2.95, 2.6, 0.2);
  skyIsle.add(bigSkyStarGlow);
  const smallStars = [
    [-3.15, 1.9, 0.5, 0.34], [-1.85, 2.45, -0.2, 0.26], [1.1, 2.35, 0.4, 0.3],
    [3.75, 1.4, -0.2, 0.24], [-2.45, 0.95, 0.8, 0.2],
  ];
  smallStars.forEach(([x, y, z, s], i) => {
    const m = addMesh(skyIsle, starGeometry(1, 0.46, 0.3), i % 2 ? M.goldMatte : M.star, x, y, z);
    m.scale.setScalar(s);
    m.rotation.y = -0.3;
    const gl = glowSprite(i % 2 ? 0xffe7a6 : 0xffd166, s * 6.5, 0.5);
    gl.position.set(x, y, z);
    skyIsle.add(gl);
  });

  // Chuỗi sao rủ xuống dưới đảo mây
  const drip = new THREE.Group();
  skyIsle.add(drip);
  const dripPts = [
    [-2.9, -0.95, 0.5, 0.2], [-2.55, -1.35, 0.55, 0.15], [-2.2, -1.15, 0.6, 0.24],
    [-0.9, -1.45, 0.6, 0.17], [-2.0, -0.9, 0.7, 0.12], [-3.35, -0.6, 0.4, 0.16],
  ];
  dripPts.forEach(([x, y, z, s], i) => {
    const m = addMesh(drip, starGeometry(1, 0.46, 0.3), M.goldMatte, x, y, z);
    m.scale.setScalar(s);
    m.rotation.z = i * 0.6;
  });

  fairylights(skyIsle, [
    [-3.6, 0.5, 0.9], [-2.5, 0.72, 1.05], [-1.2, 0.9, 1.1], [0.4, 0.86, 1.15],
    [1.6, 1.1, 1.05], [2.8, 0.9, 0.95], [3.8, 0.34, 0.6],
  ], 0xfff0c0, 0.5);

  skyIsle.userData.baseY = skyIsle.position.y;
  anim.push((t) => {
    if (reduced) return;
    skyIsle.position.y = skyIsle.userData.baseY + Math.sin(t * 0.62) * 0.22;
    skyIsle.rotation.z = Math.sin(t * 0.4) * 0.022;
    sleigh.rotation.z = 0.05 + Math.sin(t * 1.1) * 0.018;
    bigSkyStar.rotation.y = t * 0.5;
    bigSkyStarGlow.material.opacity = 0.5 + Math.sin(t * 2.1) * 0.12;
    drip.rotation.z = Math.sin(t * 0.7) * 0.035;
  });

  /* ================================================================
   *  ĐẢO TUYẾT — "một vực" (dưới phải)
   * ================================================================ */
  const valley = new THREE.Group();
  valley.position.set(3.5, -4.9, 0.4);
  scene.add(valley);

  // Mặt tuyết
  const cap = addMesh(valley, new THREE.CylinderGeometry(7.4, 6.7, 1.0, 56, 1), M.snow, 0, 0.45, 0);
  addMesh(valley, new THREE.CylinderGeometry(7.55, 7.25, 0.42, 56, 1), M.snow, 0, 0.86, 0);
  // gờ tuyết mềm
  const rimGeo = new THREE.SphereGeometry(1, 16, 12);
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI * 2;
    const r = 7.0 + Math.sin(i * 2.3) * 0.22;
    const m = addMesh(valley, rimGeo, i % 3 ? M.snow : M.snowShade, Math.cos(a) * r, 0.7, Math.sin(a) * r);
    const s = 0.75 + rng() * 0.55;
    m.scale.set(s, s * 0.42, s);
  }
  // Vách đá dưới
  const under = addMesh(valley, new THREE.ConeGeometry(6.8, 5.0, 32, 5), M.rock, 0, -2.5, 0);
  under.rotation.y = 0.3;
  for (let i = 0; i < 14; i += 1) {
    const a = rng() * Math.PI * 2;
    const rr = 3.6 + rng() * 2.4;
    const yy = -1.1 - rng() * 2.2;
    const k = addMesh(valley, new THREE.IcosahedronGeometry(1, 1), i % 2 ? M.rock : M.rockLight, Math.cos(a) * rr, yy, Math.sin(a) * rr);
    const s = 0.9 + rng() * 1.1;
    k.scale.set(s, s * 1.15, s);
    k.rotation.set(rng() * 3, rng() * 3, rng() * 3);
  }
  // lớp tuyết phủ mép vách
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2 + 0.1;
    const rr = 6.2 + Math.sin(i * 1.7) * 0.35;
    const m = addMesh(valley, rimGeo, M.snowShade, Math.cos(a) * rr, -0.32 - (i % 3) * 0.08, Math.sin(a) * rr);
    const s = 0.9 + rng() * 0.7;
    m.scale.set(s, s * 0.5, s);
  }

  // Đá lấp lánh quanh đảo
  const rockGlints = new THREE.Group();
  valley.add(rockGlints);
  [
    [-6.6, -0.2, 2.4, 0xffd166], [5.8, -0.9, 3.2, 0x8ff0d4], [-4.4, -1.5, 4.1, 0xff9bb2],
    [2.4, -2.6, 5.0, 0xffd166], [-1.2, -3.4, 4.4, 0x8ff0d4], [-5.2, -2.4, 2.2, 0xffd166],
  ].forEach(([x, y, z, c]) => {
    addMesh(rockGlints, new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), x, y, z);
  });

  // ----- Cabin -----
  const cabin = new THREE.Group();
  cabin.position.set(-1.85, 0.98, 0.55);
  cabin.rotation.y = 0.26;
  valley.add(cabin);

  addMesh(cabin, rbox(3.0, 1.95, 2.3, 0.1, 3), M.berry, 0, 1.02, 0);
  // các thanh gỗ ngang
  for (let i = 0; i < 3; i += 1) {
    addMesh(cabin, rbox(3.03, 0.07, 2.33, 0.03, 1), M.berryDeep, 0, 0.45 + i * 0.5, 0);
  }
  // mái dốc
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.05, 0);
  roofShape.lineTo(0, 1.45);
  roofShape.lineTo(2.05, 0);
  roofShape.lineTo(2.05, 0.26);
  roofShape.lineTo(0, 1.72);
  roofShape.lineTo(-2.05, 0.26);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 2.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
  roofGeo.center();
  const roof = addMesh(cabin, roofGeo, M.snow, 0, 2.34, -0.02);
  roof.rotation.y = 0;
  // viền mái đỏ bên dưới tuyết
  const roofShape2 = roofShape.clone();
  const roofTrim = addMesh(cabin, new THREE.ExtrudeGeometry(roofShape2, { depth: 2.72, bevelEnabled: false }), M.berryDeep, 0, 2.21, -0.03);
  roofTrim.scale.set(0.985, 0.9, 1);
  roofTrim.position.y = 2.16;
  // ống khói
  addMesh(cabin, rbox(0.5, 1.15, 0.52, 0.06, 2), M.berryDeep, 0.95, 3.25, -0.45);
  addMesh(cabin, rbox(0.68, 0.2, 0.68, 0.08, 2), M.snow, 0.95, 3.87, -0.45);
  // cửa
  addMesh(cabin, rbox(0.74, 1.04, 0.12, 0.08, 2), M.wood, 0.06, 0.62, 1.17);
  addMesh(cabin, new THREE.SphereGeometry(0.06, 10, 8), M.gold, 0.28, 0.64, 1.25);
  // cửa sổ
  const windowAt = (x, y, z, w, h, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    cabin.add(g);
    addMesh(g, rbox(w + 0.16, h + 0.16, 0.1, 0.06, 2), M.snow, 0, 0, 0);
    addMesh(g, rbox(w, h, 0.13, 0.04, 2), M.window, 0, 0, 0.01);
    addMesh(g, rbox(0.07, h, 0.15, 0.02, 1), M.wood, 0, 0, 0.04);
    addMesh(g, rbox(w, 0.07, 0.15, 0.02, 1), M.wood, 0, 0, 0.04);
    addMesh(g, rbox(w + 0.24, 0.09, 0.24, 0.04, 2), M.snow, 0, -h / 2 - 0.1, 0.05);
    const gl = glowSprite(0xffb347, 1.8 + w, 0.34);
    gl.position.set(0, 0, 0.22);
    g.add(gl);
  };
  windowAt(-0.86, 1.16, 1.16, 0.6, 0.64);
  windowAt(0.86, 1.16, 1.16, 0.6, 0.64);
  windowAt(1.51, 1.16, 0.0, 0.6, 0.64, Math.PI / 2);
  windowAt(-1.51, 1.16, 0.0, 0.6, 0.64, -Math.PI / 2);
  // vòng hoa trên cửa
  const wreath = addMesh(cabin, new THREE.TorusGeometry(0.17, 0.053, 9, 22), M.pineLight, 0.06, 0.92, 1.26);
  addMesh(wreath, new THREE.SphereGeometry(0.055, 8, 6), M.berry, 0, 0.17, 0.02);
  // đèn lồng trước cửa
  addMesh(cabin, rbox(0.05, 0.22, 0.05, 0.02, 1), M.wood, 0.6, 1.55, 1.3);
  addMesh(cabin, new THREE.SphereGeometry(0.11, 12, 10), M.lamp, 0.6, 1.4, 1.3);
  const porchGlow = glowSprite(0xffc45e, 1.9, 0.55);
  porchGlow.position.set(0.6, 1.4, 1.36);
  cabin.add(porchGlow);

  // khói ống khói
  const smokeTex = disc;
  const smokePuffs = [];
  for (let i = 0; i < 7; i += 1) {
    const sm = new THREE.SpriteMaterial({
      map: smokeTex, color: 0xf3e6ff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
    });
    const sp = new THREE.Sprite(sm);
    sp.userData.phase = i / 7;
    cabin.add(sp);
    smokePuffs.push(sp);
  }
  anim.push((t) => {
    smokePuffs.forEach((sp) => {
      const p = ((t * 0.16 + sp.userData.phase) % 1 + 1) % 1;
      sp.position.set(0.95 + Math.sin(p * 6.2 + sp.userData.phase * 9) * 0.28 * p, 4.0 + p * 3.0, -0.45 + Math.cos(p * 4 + 1) * 0.2);
      const s = 0.42 + p * 1.25;
      sp.scale.setScalar(s);
      sp.material.opacity = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.32;
      sp.material.rotation = p * 1.6;
    });
  });

  // ----- Hai người tuyết nắm tay -----
  const snowmen = new THREE.Group();
  snowmen.position.set(-0.55, 0.98, 2.56);
  snowmen.rotation.y = 0.12;
  valley.add(snowmen);

  const snowmanMat = std(0xffffff, { roughness: 0.88, emissive: 0x5a6ea8, emissiveIntensity: 0.3 });
  function buildSnowman(parent, { x, scale = 1, hat = "top", scarfMat = M.berry, lean = 0, flip = 1 }) {
    const g = new THREE.Group();
    g.position.x = x;
    g.scale.setScalar(scale);
    g.rotation.z = lean;
    parent.add(g);
    const ball = (r, y) => addMesh(g, new THREE.SphereGeometry(r, 22, 18), snowmanMat, 0, y, 0);
    ball(0.62, 0.58);
    ball(0.46, 1.34);
    ball(0.36, 1.98);
    // cúc áo
    [-0.02, 0.2].forEach((yy) => addMesh(g, new THREE.SphereGeometry(0.055, 10, 8), M.coal, 0.0, 0.56 + yy, 0.6 - yy * 0.35));
    addMesh(g, new THREE.SphereGeometry(0.055, 10, 8), M.coal, 0.0, 1.3, 0.45);
    // mắt, miệng
    [-0.13, 0.13].forEach((xx) => addMesh(g, new THREE.SphereGeometry(0.052, 10, 8), M.coal, xx, 2.08, 0.325));
    const nose = addMesh(g, new THREE.ConeGeometry(0.075, 0.34, 10), M.coral, 0, 1.98, 0.5);
    nose.rotation.x = Math.PI / 2;
    [-0.09, -0.03, 0.03, 0.09].forEach((xx, i) => {
      addMesh(g, new THREE.SphereGeometry(0.032, 8, 6), M.coal, xx, 1.83 - Math.abs(xx) * 0.3, 0.345 + (i === 1 || i === 2 ? 0.005 : 0));
    });
    // má hồng
    [-0.22, 0.22].forEach((xx) => {
      const cheek = addMesh(g, new THREE.SphereGeometry(0.07, 10, 8), std(0xff9db2, { emissive: 0xcc4566, emissiveIntensity: 0.5 }), xx, 1.9, 0.28);
      cheek.scale.set(1, 0.7, 0.4);
    });
    // khăn quàng
    const scarf = addMesh(g, new THREE.TorusGeometry(0.37, 0.085, 10, 26), scarfMat, 0, 1.62, 0);
    scarf.rotation.x = Math.PI / 2;
    scarf.scale.set(1, 1.05, 0.9);
    const tail = addMesh(g, rbox(0.17, 0.62, 0.09, 0.04, 2), scarfMat, 0.3 * flip, 1.32, 0.3);
    tail.rotation.z = -0.18 * flip;
    // mũ
    if (hat === "top") {
      addMesh(g, new THREE.CylinderGeometry(0.3, 0.32, 0.06, 20), M.coal, 0, 2.3, 0);
      addMesh(g, new THREE.CylinderGeometry(0.2, 0.22, 0.42, 20), M.coal, 0, 2.52, 0);
      addMesh(g, new THREE.CylinderGeometry(0.225, 0.225, 0.1, 20), M.berry, 0, 2.37, 0);
      addMesh(g, new THREE.SphereGeometry(0.1, 10, 8), M.goldMatte, 0, 2.27, 0.13);
    } else if (hat === "beanie") {
      const cap = addMesh(g, new THREE.SphereGeometry(0.37, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), M.berry, 0, 2.19, 0);
      cap.scale.set(1.04, 1.12, 1.04);
      addMesh(g, new THREE.TorusGeometry(0.35, 0.075, 10, 24), M.goldMatte, 0, 2.23, 0).rotation.x = Math.PI / 2;
      addMesh(g, new THREE.SphereGeometry(0.13, 12, 10), M.berry, 0, 2.58, 0);
      const brim = addMesh(g, new THREE.TorusGeometry(0.35, 0.075, 10, 26), M.berry, 0, 2.2, 0);
      brim.rotation.x = Math.PI / 2;
    }
    // tay gậy
    const arm = (side, angle, len = 0.78) => {
      const a = addMesh(g, new THREE.CylinderGeometry(0.035, 0.025, len, 7), M.wood, side * 0.34, 1.46, 0.04);
      a.rotation.z = side * -angle;
      a.position.x = side * (0.3 + Math.sin(angle) * len * 0.36);
      a.position.y = 1.46 + Math.cos(angle) * len * 0.36;
      [-1, 1].forEach((k) => {
        const twig = addMesh(g, new THREE.CylinderGeometry(0.022, 0.018, 0.2, 6), M.wood, side * (0.3 + Math.sin(angle) * len * 0.72), 1.46 + Math.cos(angle) * len * 0.7, 0.04);
        twig.rotation.z = side * (-angle + k * 0.6);
      });
    };
    arm(-flip, 0.5);
    arm(flip, 0.15);
    return g;
  }
  const snowA = buildSnowman(snowmen, { x: -0.72, scale: 0.88, hat: "top", scarfMat: M.berry, lean: -0.03, flip: 1 });
  const snowB = buildSnowman(snowmen, { x: 0.74, scale: 0.8, hat: "beanie", scarfMat: M.mint, lean: 0.035, flip: -1 });
  // hai bàn tay chạm nhau
  addMesh(snowmen, new THREE.SphereGeometry(0.085, 10, 8), M.wood, 0.0, 1.17, 0.3);
  const heart = addMesh(snowmen, new THREE.SphereGeometry(0.15, 14, 12), M.star, 0.01, 1.55, 0.34);
  heart.scale.set(1, 0.9, 0.6);
  const heartGlow = glowSprite(0xffc45e, 1.5, 0.6);
  heartGlow.position.set(0.01, 1.55, 0.4);
  snowmen.add(heartGlow);
  // đèn thả trước người tuyết
  fairylights(snowmen, [[-1.55, 2.5, 0.2], [-0.5, 2.85, 0.2], [0.6, 2.92, 0.2], [1.6, 2.5, 0.2]], 0xffd97a, 0.42);

  // ----- Cây thông chính -----
  const tree = new THREE.Group();
  tree.position.set(2.25, 0.95, 0.25);
  tree.rotation.y = -0.16;
  valley.add(tree);
  addMesh(tree, new THREE.CylinderGeometry(0.26, 0.38, 1.5, 14), M.wood, 0, 0.75, 0);
  const cone = (y, r, h, mat) => {
    const m = addMesh(tree, new THREE.ConeGeometry(r, h, 28, 1), mat, 0, y, 0);
    return m;
  };
  cone(2.0, 2.05, 2.2, M.pineDark);
  cone(3.15, 1.7, 2.05, M.pine);
  cone(4.2, 1.32, 1.9, M.pine);
  cone(5.2, 0.96, 1.75, M.pineLight);
  cone(6.05, 0.58, 1.4, M.pineLight);
  // tuyết bám từng tầng
  cone(1.42, 2.08, 0.5, M.snow);
  cone(2.42, 1.74, 0.46, M.snow);
  cone(3.52, 1.36, 0.42, M.snow);
  cone(4.57, 0.99, 0.4, M.snow);
  const snowTips = [
    [2.0, 3.25, 1.72], [4.2, 1.72, 0.4], [1.6, 2.26, 0.5], [3.0, 2.12, 0.5],
  ];
  // Ngôi sao đỉnh cây
  const treeStar = addMesh(tree, starGeometry(0.58, 0.27, 0.2), M.star, 0, 7.02, 0.02);
  const treeStarGlow = glowSprite(0xffcf5c, 5.4, 0.7);
  treeStarGlow.position.set(0, 7.02, 0.05);
  tree.add(treeStarGlow);
  const treeStarHalo = glowSprite(0xff9f4a, 10, 0.24);
  treeStarHalo.position.set(0, 7.02, 0.05);
  tree.add(treeStarHalo);

  // Ngọc trang trí
  const ornGeo = new THREE.SphereGeometry(0.165, 14, 12);
  const ornMats = [M.berry, M.gold, M.pink, M.mint, M.coral];
  const ornCount = 42;
  const ornaments = [];
  for (let i = 0; i < ornCount; i += 1) {
    const level = Math.floor(rng() * 5);
    const y = 1.55 + level * 0.95 + rng() * 0.45;
    const maxR = [1.78, 1.46, 1.1, 0.78, 0.44][level] - 0.22;
    const a = rng() * Math.PI * 2;
    const rr = maxR * (0.55 + rng() * 0.45);
    const m = addMesh(tree, ornGeo, ornMats[Math.floor(rng() * ornMats.length)], Math.cos(a) * rr, y, Math.sin(a) * rr);
    m.scale.setScalar(0.8 + rng() * 0.55);
    if (i % 3 === 0) {
      const gl = glowSprite(0xffd88a, 0.9, 0.32);
      gl.position.copy(m.position);
      tree.add(gl);
    }
    ornaments.push(m);
  }
  // dây kim tuyến vàng
  const tinselMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffb02e, emissiveIntensity: 0.9, roughness: 0.36, metalness: 0.5 });
  [2.1, 3.1, 4.1, 5.1].forEach((y, i) => {
    const r = [1.9, 1.55, 1.18, 0.8][i];
    const pts = [];
    for (let j = 0; j <= 22; j += 1) {
      const a = (j / 22) * Math.PI * 2;
      pts.push(V3(Math.cos(a) * r, y + Math.sin(a * 3 + i) * 0.08, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    addMesh(tree, new THREE.TubeGeometry(curve, 90, 0.035, 6, true), tinselMat);
  });
  // đèn nhấp nháy trên cây
  const treeLights = new THREE.Group();
  tree.add(treeLights);
  const lightCols = [0xffd166, 0xff8fa8, 0x7ff0cf, 0xff9a5a];
  const lightPts = [];
  for (let i = 0; i < 30; i += 1) {
    const level = Math.floor(rng() * 5);
    const y = 1.5 + level * 0.95 + rng() * 0.5;
    const r = ([1.95, 1.6, 1.25, 0.9, 0.5][level]) * (0.7 + rng() * 0.3);
    const a = rng() * Math.PI * 2;
    lightPts.push([Math.cos(a) * r, y, Math.sin(a) * r, lightCols[i % lightCols.length]]);
  }
  lightPts.forEach(([x, y, z, c], i) => {
    addMesh(treeLights, new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), x, y, z);
    const gl = glowSprite(c, 0.75, 0.55);
    gl.position.set(x, y, z);
    gl.userData.ph = i * 0.7;
    treeLights.add(gl);
  });
  anim.push((t) => {
    treeLights.children.forEach((c) => {
      if (c.isSprite) c.material.opacity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.2 + c.userData.ph));
    });
    treeStar.rotation.y = t * 0.65;
    treeStarGlow.material.opacity = 0.58 + Math.sin(t * 2.4) * 0.14;
    treeStarHalo.material.opacity = 0.2 + Math.sin(t * 1.2) * 0.06;
  });

  // Quà dưới cây
  const giftAt = (parent, x, y, z, w, h, d, mat, ribbon, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    parent.add(g);
    addMesh(g, rbox(w, h, d, 0.06, 2), mat, 0, h / 2, 0);
    addMesh(g, rbox(w + 0.03, h + 0.03, d * 0.2, 0.03, 2), ribbon, 0, h / 2, 0);
    addMesh(g, rbox(w * 0.2, h + 0.03, d + 0.03, 0.03, 2), ribbon, 0, h / 2, 0);
    [-1, 1].forEach((k) => addMesh(g, new THREE.SphereGeometry(w * 0.18, 9, 7), ribbon, k * w * 0.18, h + 0.08, 0).scale.set(1, 0.7, 0.7));
    return g;
  };
  giftAt(valley, 2.35, 0.98, 2.35, 0.8, 0.62, 0.72, M.mint, M.gold, 0.3);
  giftAt(valley, 3.25, 0.98, 2.0, 0.68, 0.52, 0.64, M.gold, M.berry, -0.25);
  giftAt(valley, 1.55, 0.98, 1.98, 0.62, 0.46, 0.58, M.pink, M.gold, 0.5);
  giftAt(valley, 2.85, 0.98, 1.36, 0.55, 0.42, 0.52, M.coral, M.window, 0.1);

  // ----- Cây thông nhỏ & đèn vườn -----
  const miniPines = [
    [-5.3, 0.95, 1.1, 0.82], [-4.3, 0.95, 3.0, 0.7], [5.2, 0.95, 1.6, 0.86],
    [4.6, 0.95, 3.4, 0.68], [-2.4, 0.95, 4.2, 0.62], [0.9, 0.95, 4.35, 0.72],
    [-5.8, 0.95, -1.6, 0.78], [-0.4, 0.95, -2.4, 0.85], [3.3, 0.95, -2.8, 0.8],
    [5.8, 0.95, -0.8, 0.7], [0.9, 0.95, -4.0, 0.7],
  ];
  miniPines.forEach(([x, y, z, s], i) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    g.rotation.y = rng() * 2;
    valley.add(g);
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.17, 0.5, 8), M.wood, 0, 0.25, 0);
    addMesh(g, new THREE.ConeGeometry(0.78, 1.15, 14), M.pineDark, 0, 1.0, 0);
    addMesh(g, new THREE.ConeGeometry(0.6, 1.0, 14), M.pine, 0, 1.72, 0);
    addMesh(g, new THREE.ConeGeometry(0.42, 0.9, 14), M.pineLight, 0, 2.36, 0);
    addMesh(g, new THREE.ConeGeometry(0.44, 0.28, 14), M.snow, 0, 0.6 + 0.68, 0);
    addMesh(g, new THREE.ConeGeometry(0.34, 0.24, 14), M.snow, 0, 1.42 + 0.54, 0);
    addMesh(g, new THREE.SphereGeometry(0.1, 8, 6), i % 2 ? M.gold : M.star, 0, 2.85, 0);
  });

  const lampPositions = [
    [-3.4, 0.98, 3.5], [1.45, 0.98, 4.25], [4.1, 0.98, 2.75], [5.7, 0.98, -0.3], [-4.6, 0.98, -0.8],
  ];
  lampPositions.forEach(([x, y, z], i) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    valley.add(g);
    addMesh(g, new THREE.CylinderGeometry(0.045, 0.065, 1.25, 8), M.coal, 0, 0.62, 0);
    addMesh(g, new THREE.CylinderGeometry(0.14, 0.1, 0.08, 10), M.gold, 0, 1.28, 0);
    addMesh(g, new THREE.SphereGeometry(0.16, 14, 10), i === 1 ? M.berry : M.lamp, 0, 1.48, 0);
    addMesh(g, new THREE.ConeGeometry(0.19, 0.16, 10), M.snow, 0, 1.66, 0);
    const gl = glowSprite(i === 1 ? 0xff8fa1 : 0xffc65e, 1.55, 0.5);
    gl.position.set(0, 1.48, 0);
    g.add(gl);
  });

  valley.userData.baseY = valley.position.y;
  anim.push((t) => {
    if (reduced) return;
    valley.position.y = valley.userData.baseY + Math.sin(t * 0.5 + 1.4) * 0.16;
    valley.rotation.z = Math.sin(t * 0.36 + 0.6) * 0.012;
    heart.scale.y = 0.9 + Math.sin(t * 3.1) * 0.08;
    heartGlow.material.opacity = 0.45 + Math.sin(t * 3.1) * 0.14;
    snowA.rotation.z = -0.03 + Math.sin(t * 1.2) * 0.012;
    snowB.rotation.z = 0.035 + Math.sin(t * 1.2 + 0.6) * 0.012;
    snowA.position.y = Math.sin(t * 1.6) * 0.02;
    snowB.position.y = Math.sin(t * 1.6 + 0.8) * 0.02;
    rockGlints.children.forEach((m, i) => {
      m.rotation.y = t * (0.6 + i * 0.1);
      m.material.opacity = 1;
      m.scale.setScalar(0.85 + Math.sin(t * 2 + i) * 0.25);
    });
  });

  /* ---------- Dải lụa vàng nối hai thế giới ---------- */
  const ribbonPts = [
    V3(-4.4, 3.9, 0.4), V3(-3.4, 3.1, 1.0), V3(-2.2, 1.5, 1.5), V3(-1.0, -0.4, 1.5),
    V3(0.2, -2.2, 1.2), V3(1.2, -2.95, 0.9), V3(2.0, -2.62, 0.75),
  ];
  const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPts, false, "catmullrom", 0.5);
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xffd166, emissive: 0xffae2b, emissiveIntensity: 1.15, roughness: 0.3, metalness: 0.35,
  });
  const ribbon = addMesh(scene, new THREE.TubeGeometry(ribbonCurve, 180, 0.052, 8, false), ribbonMat);
  const ribbonGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc45e, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const ribbonGlow = addMesh(scene, new THREE.TubeGeometry(ribbonCurve, 180, 0.17, 8, false), ribbonGlowMat);
  // đom đóm vàng dọc dải lụa
  const ribSparks = [];
  for (let i = 0; i < 22; i += 1) {
    const sp = glowSprite(i % 3 === 0 ? 0xfff3d0 : 0xffc45e, 0.5 + rng() * 0.5, 0.75);
    scene.add(sp);
    ribSparks.push({ sp, off: rng(), speed: 0.03 + rng() * 0.035, side: (rng() * 2 - 1) * 0.3 });
  }
  const ribTmp = new THREE.Vector3();
  anim.push((t) => {
    ribbonMat.emissiveIntensity = 1.05 + Math.sin(t * 2.1) * 0.22;
    ribbonGlowMat.opacity = 0.18 + Math.sin(t * 2.1) * 0.05;
    ribSparks.forEach(({ sp, off, speed, side }) => {
      const p = (off + t * speed) % 1;
      ribbonCurve.getPointAt(p, ribTmp);
      sp.position.set(ribTmp.x + Math.sin(p * 22 + t) * side, ribTmp.y + Math.cos(p * 15) * 0.15, ribTmp.z + Math.sin(p * 18) * side);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + off * 30);
      sp.material.opacity = 0.35 + pulse * 0.55;
      sp.scale.setScalar((0.4 + pulse * 0.4) * (0.7 + Math.sin(p * Math.PI) * 0.5));
    });
  });

  /* ---------- Ánh sáng ---------- */
  const hemi = new THREE.HemisphereLight(0xa8c2ff, 0x3a1b46, 0.62);
  scene.add(hemi);

  const moonLight = new THREE.DirectionalLight(0xffe7c2, 1.55);
  moonLight.position.set(-12, 12, 9);
  scene.add(moonLight);

  const rimLight = new THREE.DirectionalLight(0x7f6dff, 0.7);
  rimLight.position.set(9, 5, -8);
  scene.add(rimLight);

  const warmCabin = new THREE.PointLight(0xff9a45, 11, 13, 1.9);
  warmCabin.position.set(1.6, -3.2, 1.5);
  scene.add(warmCabin);

  const warmTree = new THREE.PointLight(0xffb347, 5.5, 11, 1.9);
  warmTree.position.set(5.4, -2.3, 4.2);
  scene.add(warmTree);

  const skyGlow = new THREE.PointLight(0xff6f9a, 9, 13, 2);
  skyGlow.position.set(-7.4, 4.6, -0.8);
  scene.add(skyGlow);

  const skyTeal = new THREE.PointLight(0x5fe6c2, 6, 10, 2);
  skyTeal.position.set(-9.8, 2.2, 2.0);
  scene.add(skyTeal);

  anim.push((t) => {
    warmCabin.intensity = 11 + Math.sin(t * 5.3) * 1.2 + Math.sin(t * 11.7) * 0.6;
    warmTree.intensity = 5.5 + Math.sin(t * 2.1) * 0.9;
    skyGlow.intensity = 9 + Math.sin(t * 1.4) * 1.5;
  });

  /* ---------- Vòng cung sao băng (burst) ---------- */
  const burstSets = [];
  const BURST_N = 150;
  for (let b = 0; b < 3; b += 1) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(BURST_N * 3);
    const col = new Float32Array(BURST_N * 3);
    const vel = new Float32Array(BURST_N * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: disc,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    scene.add(pts);
    burstSets.push({ geo, mat, pts, pos, col, vel, life: 0, active: false, colors: [0xffd166, 0xff8fa8, 0x59d8b2, 0xff8a4c, 0xfff3de] });
  }
  let burstCursor = 0;
  const burstOrigin = new THREE.Vector3();
  function triggerBurst(origin) {
    const set = burstSets[burstCursor % burstSets.length];
    burstCursor += 1;
    if (origin) burstOrigin.copy(origin);
    else treeStar.getWorldPosition(burstOrigin);
    const c = new THREE.Color();
    for (let i = 0; i < BURST_N; i += 1) {
      const k = i * 3;
      const a = rng() * Math.PI * 2;
      const el = Math.acos(2 * rng() - 1) - Math.PI / 2;
      const sp = 1.6 + rng() * 6.2;
      set.pos[k] = burstOrigin.x + (rng() - 0.5) * 0.25;
      set.pos[k + 1] = burstOrigin.y + (rng() - 0.5) * 0.25;
      set.pos[k + 2] = burstOrigin.z + (rng() - 0.5) * 0.25;
      set.vel[k] = Math.cos(a) * Math.cos(el) * sp;
      set.vel[k + 1] = Math.sin(el) * sp + 1.2;
      set.vel[k + 2] = Math.sin(a) * Math.cos(el) * sp * 0.7;
      c.setHex(set.colors[Math.floor(rng() * set.colors.length)]);
      set.col[k] = c.r;
      set.col[k + 1] = c.g;
      set.col[k + 2] = c.b;
    }
    set.geo.attributes.position.needsUpdate = true;
    set.geo.attributes.color.needsUpdate = true;
    set.life = 0;
    set.active = true;
    set.pts.visible = true;
  }
  anim.push((t, dt) => {
    burstSets.forEach((set) => {
      if (!set.active) return;
      set.life += dt / 2.1;
      const p = set.life;
      if (p >= 1) {
        set.active = false;
        set.pts.visible = false;
        set.mat.opacity = 0;
        return;
      }
      for (let i = 0; i < BURST_N; i += 1) {
        const k = i * 3;
        set.vel[k + 1] -= 2.6 * dt;
        const drag = 1 - 1.15 * dt;
        set.vel[k] *= drag; set.vel[k + 1] *= drag; set.vel[k + 2] *= drag;
        set.pos[k] += set.vel[k] * dt;
        set.pos[k + 1] += set.vel[k + 1] * dt;
        set.pos[k + 2] += set.vel[k + 2] * dt;
      }
      set.geo.attributes.position.needsUpdate = true;
      set.mat.opacity = Math.sin(Math.min(1, p * 1.05) * Math.PI) * 0.95;
      set.mat.size = 0.42 * (1 - p * 0.45);
    });
  });

  /* ---------- Hậu kỳ ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.3, 0.6, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---------- Góc máy theo chương ---------- */
  const SHOTS_DESKTOP = [
    { pos: V3(0.0, 1.6, 24.5), look: V3(-0.6, -1.0, 0), fov: 41 },
    { pos: V3(-5.0, 4.7, 12.8), look: V3(-7.7, 3.5, -1.6), fov: 40 },
    { pos: V3(2.0, -0.6, 10.9), look: V3(2.95, -2.65, 2.2), fov: 38 },
    { pos: V3(5.7, 0.9, 16.4), look: V3(5.85, -0.45, 0.9), fov: 40 },
    { pos: V3(0.2, 1.9, 26.0), look: V3(-0.6, -0.8, 0), fov: 41 },
  ];
  const SHOTS_MOBILE = [
    { pos: V3(0.0, 1.4, 27.5), look: V3(-0.7, -1.0, 0), fov: 50 },
    { pos: V3(-6.2, 4.8, 13.8), look: V3(-7.5, 3.6, -2.0), fov: 46 },
    { pos: V3(0.4, -0.6, 11.4), look: V3(2.6, -2.8, 1.7), fov: 45 },
    { pos: V3(5.4, 1.0, 15.0), look: V3(5.85, -0.5, 1.0), fov: 45 },
    { pos: V3(0.2, 1.7, 28.5), look: V3(-0.7, -0.8, 0), fov: 50 },
  ];

  let isMobile = false;
  let chapter = 0;
  const curPos = SHOTS_DESKTOP[0].pos.clone();
  const curLook = SHOTS_DESKTOP[0].look.clone();
  const dstPos = SHOTS_DESKTOP[0].pos.clone();
  const dstLook = SHOTS_DESKTOP[0].look.clone();
  let curFov = SHOTS_DESKTOP[0].fov;
  let dstFov = SHOTS_DESKTOP[0].fov;
  let snapNext = true;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  function shots() {
    return isMobile ? SHOTS_MOBILE : SHOTS_DESKTOP;
  }

  function applyShot(immediate) {
    const s = shots()[Math.max(0, Math.min(shots().length - 1, chapter))];
    dstPos.copy(s.pos);
    dstLook.copy(s.look);
    dstFov = s.fov;
    if (immediate || snapNext) {
      curPos.copy(dstPos);
      curLook.copy(dstLook);
      curFov = dstFov;
      snapNext = false;
    }
  }

  function setChapter(i, immediate = false) {
    chapter = Math.max(0, Math.min(4, i));
    applyShot(immediate);
  }

  /* ---------- Kích thước ---------- */
  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const aspect = w / h;
    isMobile = w < 1024 || aspect < 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 2 : 1.9));
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = aspect;
    if (!isMobile && aspect > 1.15) {
      // đẩy thế giới 3D lệch sang phải để nhường chỗ cho lá thư
      camera.setViewOffset(w, h, -w * 0.1, 0, w, h);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    applyShot(true);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);

  /* ---------- Vòng lặp render ---------- */
  let raf = 0;
  let last = performance.now();
  let clock = 0;
  let paused = false;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (paused) {
      last = now;
      return;
    }
    const rawDt = Math.min(0.3, Math.max(0.001, (now - last) / 1000));
    const dt = Math.min(0.05, rawDt);
    last = now;
    clock += dt;

    anim.forEach((fn) => fn(clock, dt));

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, rawDt * 3.4);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, rawDt * 3.4);

    const k = snapNext ? 1 : 1 - Math.exp(-rawDt * 2.6);
    curPos.lerp(dstPos, k);
    curLook.lerp(dstLook, k);
    curFov += (dstFov - curFov) * k;

    const px = reduced ? 0 : pointer.x;
    const py = reduced ? 0 : pointer.y;
    const drift = reduced ? 0 : Math.sin(clock * 0.17) * 0.16;
    camera.position.set(curPos.x + px * 0.62 + drift, curPos.y - py * 0.42 + (reduced ? 0 : Math.sin(clock * 0.23) * 0.08), curPos.z);
    camera.lookAt(curLook.x + px * 0.26, curLook.y - py * 0.16, curLook.z);
    if (Math.abs(camera.fov - curFov) > 0.01) {
      camera.fov = curFov;
      camera.updateProjectionMatrix();
    }
    composer.render();
  }

  resize();
  raf = requestAnimationFrame(frame);

  return {
    setChapter,
    triggerBurst,
    resize,
    setPaused(v) { paused = Boolean(v); last = performance.now(); },
    getChapter: () => chapter,
    debug: () => ({ cam: camera.position.toArray(), look: curLook.toArray(), fov: camera.fov, aspect: camera.aspect, snow: snowmen.getWorldPosition(new THREE.Vector3()).toArray(), tree: tree.getWorldPosition(new THREE.Vector3()).toArray(), view: camera.view }),
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      burstSets.forEach((s) => { s.geo.dispose(); s.mat.dispose(); });
      renderer.dispose();
    },
  };
}

