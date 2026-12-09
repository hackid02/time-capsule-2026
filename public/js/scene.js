// The glass capsule. Owns the WebGL scene; the app talks to it through a small API.
import * as THREE from "three";
import { RoomEnvironment } from "/vendor/RoomEnvironment.js";

const HOMES = [
  [-1.05, -0.2, -0.22], [-0.53, 0.22, 0], [0.0, -0.2, 0.22], [0.52, 0.22, -0.22], [1.04, -0.2, 0],
];

export function createScene(host) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.35, 7.4);

  const ambient = new THREE.AmbientLight(0xffffff, 0.15); scene.add(ambient);
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd6ff, 2.2); rim.position.set(4, 1, -4); scene.add(rim);
  const core = new THREE.PointLight(0xffa860, 7, 5, 1.6); scene.add(core);

  const root = new THREE.Group(); scene.add(root);
  root.rotation.set(0.12, -0.5, 0.06);
  const shell = new THREE.Group(); shell.rotation.z = Math.PI / 2; root.add(shell);
  const R = 0.86, L = 1.9;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.32, ior: 1.48,
    clearcoat: 1, clearcoatRoughness: 0.04, attenuationColor: new THREE.Color(0xd8efff), attenuationDistance: 8,
    specularIntensity: 1, envMapIntensity: 1.3,
  });
  shell.add(new THREE.Mesh(new THREE.CapsuleGeometry(R, L, 32, 96), glassMat));
  const steel = new THREE.MeshStandardMaterial({ color: 0xd3d7dc, metalness: 1, roughness: 0.26, envMapIntensity: 1.2 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd8b685, metalness: 1, roughness: 0.32, emissive: 0xffa050, emissiveIntensity: 0 });
  [1, -1].forEach((s) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 96, 48, 0, Math.PI * 2, 0, Math.PI * 0.36), steel);
    cap.position.y = (s * L) / 2; if (s < 0) cap.rotation.x = Math.PI; shell.add(cap);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, 0.025, 16, 128), brass);
    lip.rotation.x = Math.PI / 2; lip.position.y = s * (L / 2 + R * 0.38); shell.add(lip);
  });
  const bandMat = steel.clone(); bandMat.side = THREE.DoubleSide;
  shell.add(new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.02, 0.26, 128, 1, true), bandMat));
  [0.14, -0.14].forEach((y) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(R * 1.025, 0.018, 16, 160), brass);
    t.rotation.x = Math.PI / 2; t.position.y = y; shell.add(t);
  });

  // warm light inside
  const gc = document.createElement("canvas"); gc.width = gc.height = 128;
  const g2 = gc.getContext("2d"); const grd = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,190,120,0.9)"); grd.addColorStop(0.4, "rgba(255,150,70,0.25)"); grd.addColorStop(1, "rgba(255,150,70,0)");
  g2.fillStyle = grd; g2.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.set(2.6, 1.5, 1); root.add(glow);

  // ---- paper tags ----
  function tagTexture(label, value) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 200; const x = c.getContext("2d");
    x.fillStyle = "#f3f1ec"; x.beginPath(); x.roundRect(0, 0, 512, 200, 18); x.fill();
    x.fillStyle = "#d9d5cb"; x.beginPath(); x.arc(44, 100, 14, 0, 7); x.fill();
    x.fillStyle = "#7b7f86"; x.font = '500 30px "Geist Mono", monospace'; x.fillText(label, 84, 78);
    x.fillStyle = "#14171b";
    let size = 54; const maxW = 400;
    do { x.font = `600 ${size}px "Bricolage Grotesque", sans-serif`; size -= 2; } while (x.measureText(value).width > maxW && size > 26);
    let v = value;
    { const ch = Array.from(v); while (x.measureText(v).width > maxW && ch.length > 3) { ch.pop(); v = ch.join("").trimEnd() + "…"; } } // whole characters, never half an emoji
    x.fillText(v, 84, 146);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const tagGeo = new THREE.PlaneGeometry(0.92, 0.36);
  const tags = [];
  function addTag(label, value, { instant = false } = {}) {
    const i = tags.length; if (i >= HOMES.length) return;
    // Two single-sided faces back to back, so the text reads correctly from either side
    const mat = new THREE.MeshStandardMaterial({ map: tagTexture(label, value), roughness: 0.85, side: THREE.FrontSide });
    const m = new THREE.Group();
    const front = new THREE.Mesh(tagGeo, mat);
    const back = new THREE.Mesh(tagGeo, mat); back.rotation.y = Math.PI; back.position.z = -0.002;
    m.add(front, back);
    m.material = mat;
    const home = new THREE.Vector3(...HOMES[i]);
    const rot = new THREE.Euler(0.2 * (i % 2 ? 1 : -1), 0.5 - i * 0.25, (i - 2) * 0.12);
    m.rotation.copy(rot);
    if (instant || reduce) { m.position.copy(home); m.scale.setScalar(1); }
    else { m.position.set(home.x, 2.4, home.z + 0.6); m.scale.setScalar(0.4); m.rotation.z += 1.2; }
    m.userData = { home, rot, ph: i * 1.3, born: clock.elapsedTime };
    root.add(m); tags.push(m);
    if (!instant) { flash = Math.max(flash, 0.5); vel += 0.05; }
  }
  function clearTags() {
    for (const m of tags) { root.remove(m); m.material.map.dispose(); m.material.dispose(); }
    tags.length = 0;
  }

  // ---- theme ----
  const look = { exposure: 1.05, glowMax: 1, rim: 2.2, core: 1 };
  function applyTheme() {
    const t = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    const light = t === "light";
    look.exposure = light ? 0.78 : 1.05; look.glowMax = light ? 0.18 : 1; look.rim = light ? 1.2 : 2.2; look.core = light ? 0.35 : 1;
    ambient.intensity = light ? 0.25 : 0.15;
    glassMat.envMapIntensity = light ? 0.55 : 1.3;
    glassMat.attenuationColor.set(light ? 0xb9d4ea : 0xd8efff);
    glassMat.attenuationDistance = light ? 2.2 : 8;
    rim.color.set(light ? 0x6aa8e8 : 0x9fd6ff);
  }
  applyTheme();
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", applyTheme);

  // ---- size ----
  let baseZ = 7.4;
  function size() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    baseZ = w < 520 ? 9.6 : 7.4; camera.updateProjectionMatrix();
  }
  new ResizeObserver(size).observe(host); size();

  // ---- drag to turn, with momentum ----
  let dragging = false, lastX = 0, vel = 0, tiltT = 0.12;
  host.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; vel = 0; host.setPointerCapture(e.pointerId); });
  host.addEventListener("pointermove", (e) => {
    if (dragging) { const dx = e.clientX - lastX; lastX = e.clientX; root.rotation.y += dx * 0.008; vel = dx * 0.008; }
    const r = host.getBoundingClientRect(); tiltT = 0.12 + ((e.clientY - r.top) / r.height - 0.5) * 0.25;
  });
  const end = () => (dragging = false);
  host.addEventListener("pointerup", end); host.addEventListener("pointercancel", end);
  host.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { vel -= 0.06; e.preventDefault(); } if (e.key === "ArrowRight") { vel += 0.06; e.preventDefault(); }
  });

  // ---- state ----
  let sealed = false, flash = 0, push = 0, visible = true;
  function setSealed(on, { ceremony = false } = {}) {
    sealed = on;
    if (ceremony) { flash = 1; push = 1; vel += 0.14; }
  }
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(host);

  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, k = 1 - Math.pow(0.02, dt);
    if (!visible) return;
    if (!dragging) { vel *= 0.94; root.rotation.y += vel + (reduce ? 0 : dt * 0.16); }
    root.rotation.x += (tiltT - root.rotation.x) * 0.05;
    if (!reduce) root.position.y = Math.sin(t * 0.8) * 0.05;
    flash *= Math.pow(0.08, dt); push *= Math.pow(0.25, dt);
    brass.emissiveIntensity = flash * 2.2;
    camera.position.z = baseZ - (reduce ? 0 : Math.sin(Math.min(push, 1) * Math.PI) * 0.6);
    renderer.toneMappingExposure += (look.exposure - renderer.toneMappingExposure) * k;
    rim.intensity += (look.rim - rim.intensity) * k;
    glassMat.roughness += ((sealed ? 0.38 : 0.02) - glassMat.roughness) * k;
    core.intensity += ((sealed ? 3 : 7) * look.core * (1 + flash) - core.intensity) * k;
    glow.material.opacity += ((sealed ? 0.45 : 1) * look.glowMax - glow.material.opacity) * k;
    const ka = 1 - Math.pow(0.004, dt);
    for (const m of tags) {
      const u = m.userData;
      const target = u.home.clone().multiplyScalar(sealed ? 0.45 : 1);
      if (!reduce) target.y += Math.sin(t * 0.9 + u.ph) * 0.05;
      m.position.lerp(target, ka);
      m.scale.setScalar(m.scale.x + (1 - m.scale.x) * ka);
      m.rotation.z += (u.rot.z + (reduce ? 0 : Math.sin(t * 0.7 + u.ph) * 0.08) - m.rotation.z) * ka;
    }
    renderer.render(scene, camera);
  }
  frame();

  return {
    addTag, clearTags, setSealed,
    get tagCount() { return tags.length; },
    nudge(v = 0.08) { vel += v; },
    /** PNG data URL of the current frame, for the share card */
    snapshot() { renderer.render(scene, camera); return renderer.domElement.toDataURL("image/png"); },
  };
}
