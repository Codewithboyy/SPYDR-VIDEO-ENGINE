import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function createStudTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#6b7280';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);

  for (const cx of [32, 96]) {
    for (const cy of [32, 96]) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 3, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#7f8899';
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#a4aec0';
      ctx.beginPath();
      ctx.arc(cx - 2, cy - 2, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = 4;
  return tex;
}

const PRESETS = {
  town: {
    bg: '#8ec5fc',
    ground: '#4fa364',
    sunColor: '#fff7e6',
    sunIntensity: 2.35,
    sunPos: [6, 11, 7],
    hemiSky: '#d8f0ff',
    hemiGround: '#54685b',
    hemiIntensity: 1.65,
    fogNear: 20,
    fogFar: 56,
    showTown: true,
    showGrid: true,
    studs: false
  },
  sunset: {
    bg: '#e59872',
    ground: '#49785a',
    sunColor: '#ffd2a6',
    sunIntensity: 2.2,
    sunPos: [-10, 4.5, 6],
    hemiSky: '#ffd9b8',
    hemiGround: '#3d3442',
    hemiIntensity: 1.5,
    fogNear: 15,
    fogFar: 46,
    showTown: true,
    showGrid: true,
    studs: false
  },
  night: {
    bg: '#0a1224',
    ground: '#1f2d42',
    sunColor: '#8ab4ff',
    sunIntensity: 1.05,
    sunPos: [6, 9, -5],
    hemiSky: '#3b5998',
    hemiGround: '#121826',
    hemiIntensity: 0.75,
    fogNear: 12,
    fogFar: 40,
    showTown: true,
    showGrid: true,
    studs: false
  },
  studio: {
    bg: '#1e293b',
    ground: '#64748b',
    sunColor: '#ffffff',
    sunIntensity: 2.2,
    sunPos: [5, 10, 6],
    hemiSky: '#e2e8f0',
    hemiGround: '#334155',
    hemiIntensity: 1.7,
    fogNear: 24,
    fogFar: 64,
    showTown: false,
    showGrid: false,
    studs: true
  }
};

export function createEngineScene(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const fog = new THREE.Fog('#8ec5fc', 20, 56);
  scene.fog = fog;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.32;

  const hemi = new THREE.HemisphereLight(0xd8f0ff, 0x54685b, 1.65);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff7e6, 2.35);
  sun.position.set(6, 11, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  const cam = sun.shadow.camera;
  cam.near = 1;
  cam.far = 40;
  cam.left = -10;
  cam.right = 10;
  cam.top = 10;
  cam.bottom = -10;
  scene.add(sun);
  scene.add(sun.target);

  const groundMat = new THREE.MeshStandardMaterial({ color: '#4fa364', roughness: 0.92, metalness: 0.02 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(36, 36, 0x3f7d52, 0x679e76);
  grid.position.y = 0.005;
  scene.add(grid);

  const town = new THREE.Group();
  town.name = 'spydr-town';
  scene.add(town);
  const colors = ['#d6a46f', '#8ba5c7', '#c47d72', '#d5c58d', '#94b59c', '#b799c9'];
  for (let i = 0; i < 6; i++) {
    const h = 2.2 + (i % 3) * 1.1;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, h, 1.25),
      new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.88, metalness: 0.04 })
    );
    const side = i % 2 ? 1 : -1;
    b.position.set(side * (3.3 + (i % 3) * 0.4), h / 2, -4.2 - Math.floor(i / 2) * 2.1);
    b.castShadow = true;
    b.receiveShadow = true;
    town.add(b);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6e472b', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#2f8f4e', roughness: 0.82 });
  for (const x of [-2.4, 2.4]) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.9, 7), trunkMat);
    trunk.position.y = 0.45;
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.4, 7), leafMat);
    crown.position.y = 1.45;
    crown.castShadow = true;
    tree.add(trunk, crown);
    tree.position.set(x, 0, -1.8);
    town.add(tree);
  }

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 32),
    new THREE.MeshBasicMaterial({ color: 0x15241b, transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.012;
  scene.add(shadowDisc);

  // Selection wireframe helper (never attaches to TransformControls)
  const selectionBox = new THREE.BoxHelper(new THREE.Object3D(), 0x38bdf8);
  selectionBox.visible = false;
  selectionBox.name = 'spydr-selection-box';
  scene.add(selectionBox);

  let activePreset = { ...PRESETS.town, sunPos: [...PRESETS.town.sunPos] };
  let sunElevationDeg = null;
  let studBaseplate = null;
  let studTex = null;

  function setBaseplateStuds(enabled) {
    if (!studBaseplate) {
      studTex = createStudTexture();
      const geo = new THREE.PlaneGeometry(140, 140);
      const mat = new THREE.MeshStandardMaterial({
        map: studTex,
        roughness: 0.72,
        metalness: 0.06
      });
      studBaseplate = new THREE.Mesh(geo, mat);
      studBaseplate.rotation.x = -Math.PI / 2;
      studBaseplate.position.y = 0.005;
      studBaseplate.receiveShadow = true;
      scene.add(studBaseplate);
    }
    studBaseplate.visible = Boolean(enabled);
  }

  function applyPreset(name) {
    const p = PRESETS[name] || PRESETS.town;
    activePreset = { ...p, sunPos: [...p.sunPos] };
    scene.background = new THREE.Color(p.bg);
    fog.color.set(p.bg);
    fog.near = p.fogNear;
    fog.far = p.fogFar;
    groundMat.color.set(p.ground);
    sun.color.set(p.sunColor);
    sun.intensity = p.sunIntensity;
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiIntensity;
    town.visible = p.showTown;
    grid.visible = p.showGrid;
    setBaseplateStuds(Boolean(p.studs));
  }

  function applyStoryEnvironment(env = {}) {
    if (env.preset && PRESETS[env.preset]) applyPreset(env.preset);
    if (env.background) {
      scene.background = new THREE.Color(env.background);
      if (!env.fog?.color) fog.color.set(env.background);
    }
    const fogCfg = env.fog || {};
    if (fogCfg.enabled === false) {
      scene.fog = null;
    } else {
      scene.fog = fog;
      if (fogCfg.color) fog.color.set(fogCfg.color);
      if (typeof fogCfg.near === 'number') fog.near = fogCfg.near;
      if (typeof fogCfg.far === 'number') fog.far = fogCfg.far;
    }

    const lighting = env.lighting || {};
    if (lighting.hemisphere) {
      if (lighting.hemisphere.sky) hemi.color.set(lighting.hemisphere.sky);
      if (lighting.hemisphere.ground) hemi.groundColor.set(lighting.hemisphere.ground);
      if (typeof lighting.hemisphere.intensity === 'number') hemi.intensity = lighting.hemisphere.intensity;
    } else if (lighting.ambient?.intensity !== undefined) {
      hemi.intensity = Number(lighting.ambient.intensity);
    }

    const sunCfg = lighting.sun || env.sun;
    if (sunCfg) {
      if (sunCfg.color) sun.color.set(sunCfg.color);
      if (typeof sunCfg.intensity === 'number') sun.intensity = sunCfg.intensity;
      if (Array.isArray(sunCfg.position) && sunCfg.position.length === 3) {
        activePreset.sunPos = [...sunCfg.position];
        sun.position.set(...sunCfg.position);
      }
      if (typeof sunCfg.castShadow === 'boolean') sun.castShadow = sunCfg.castShadow;
    }

    const groundCfg = env.ground;
    if (groundCfg) {
      ground.visible = groundCfg.enabled !== false;
      if (groundCfg.color) groundMat.color.set(groundCfg.color);
      if (typeof groundCfg.y === 'number') ground.position.y = groundCfg.y - 0.03;
      const wantsStuds = groundCfg.kind === 'stud_baseplate' || Boolean(groundCfg.studs);
      setBaseplateStuds(wantsStuds && ground.visible);
    }

    if (typeof env.showTown === 'boolean') town.visible = env.showTown;
    if (typeof env.showGrid === 'boolean') grid.visible = env.showGrid;
  }

  function setSelectedObject(obj) {
    if (!obj || obj === ground || obj === studBaseplate) {
      selectionBox.visible = false;
      return;
    }
    selectionBox.setFromObject(obj);
    selectionBox.update();
    selectionBox.visible = true;
  }

  function updateShadowFrustum(targetPos, scale = 1, jumpY = 0) {
    const [sx, sy, sz] = activePreset.sunPos;
    const horizDist = Math.hypot(sx, sz) || 1;
    const elevRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(sunElevationDeg ?? (Math.atan2(sy, horizDist) * 180) / Math.PI, 8, 75)
    );
    const adjY = Math.max(1.2, Math.tan(elevRad) * horizDist);
    sun.target.position.set(targetPos.x, 0, targetPos.z);
    sun.position.set(targetPos.x + sx, adjY, targetPos.z + sz);
    sun.target.updateMatrixWorld();

    const radius = Math.max(5.0, 6.5 * scale);
    cam.left = -radius;
    cam.right = radius;
    cam.top = radius;
    cam.bottom = -radius;
    cam.updateProjectionMatrix();

    shadowDisc.position.x = targetPos.x;
    shadowDisc.position.z = targetPos.z;
    const jumpShrink = Math.max(0.45, 1 - jumpY * 0.18);
    shadowDisc.scale.setScalar(scale * jumpShrink);

    if (selectionBox.visible) selectionBox.update();
  }

  function dispose() {
    envTex.dispose();
    studTex?.dispose();
    pmrem.dispose();
  }

  applyPreset('town');
  function setSunElevation(deg) { sunElevationDeg = deg === null || deg === '' ? null : Number(deg); }

  return {
    scene,
    sun,
    hemi,
    town,
    grid,
    applyPreset,
    applyStoryEnvironment,
    setSelectedObject,
    setSunElevation,
    setBaseplateStuds,
    updateShadowFrustum,
    dispose
  };
}
