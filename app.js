import * as THREE from 'three';
import { OrbitControls } from './node_modules/three/examples/jsm/controls/OrbitControls.js';
import { createPhysicsWorld } from './physics.js';

const STORAGE_KEY = 'spydr_video_engine_v09_state';
const viewport = document.querySelector('#viewport');
const loading = document.querySelector('#loading');
const captionOverlay = document.querySelector('#captionOverlay');
const captionInput = document.querySelector('#captionInput');
const captionPosSelect = document.querySelector('#captionPos');
const transitionSelect = document.querySelector('#transitionStyle');
const exportResSelect = document.querySelector('#exportRes');
const exportFpsSelect = document.querySelector('#exportFps');
const bitrateSelect = document.querySelector('#bitrateMode');
const loopBtn = document.querySelector('#loopBtn');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#91b9dc');
scene.fog = new THREE.Fog('#91b9dc', 18, 48);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(7, 6, 9);
const exportCamera = new THREE.PerspectiveCamera(35, 9 / 16, 0.1, 100);
const baseExportPos = new THREE.Vector3(0, 2.9, 7.2);
const baseExportTarget = new THREE.Vector3(0, 1.28, 0);
exportCamera.position.copy(baseExportPos);
exportCamera.lookAt(baseExportTarget);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
viewport.appendChild(renderer.domElement);

function createProceduralEnvironmentTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#397bb3'); gradient.addColorStop(0.48, '#9bc9e8');
  gradient.addColorStop(0.72, '#e5e6d5'); gradient.addColorStop(1, '#9ab7a0');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1024, 512);
  const glow = ctx.createRadialGradient(770, 150, 8, 770, 150, 150);
  glow.addColorStop(0, 'rgba(255,255,235,0.95)'); glow.addColorStop(0.14, 'rgba(255,244,210,0.4)'); glow.addColorStop(1, 'rgba(255,244,210,0)');
  ctx.fillStyle = glow; ctx.fillRect(600, 0, 340, 340);
  for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(255,255,255,0.11)'; ctx.beginPath(); ctx.ellipse(80+i*145,155+Math.sin(i*1.7)*36,95,18,0,0,Math.PI*2); ctx.fill(); }
  const t = new THREE.CanvasTexture(canvas); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function createFabricMaps() {
  const n=64, h=new Float32Array(n*n), normal=new Uint8Array(n*n*4), rough=new Uint8Array(n*n*4), ao=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,v=Math.sin(x*1.91)*.34+Math.cos(y*2.17)*.28+Math.sin((x+y)*.73)*.22;h[i]=v;const p=i*4,r=Math.max(0,Math.min(255,176+v*36)),a=Math.max(0,Math.min(255,228+v*14));rough[p]=rough[p+1]=rough[p+2]=r;rough[p+3]=255;ao[p]=ao[p+1]=ao[p+2]=a;ao[p+3]=255;}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,dx=h[y*n+(x+1)%n]-h[y*n+(x+n-1)%n],dy=h[((y+1)%n)*n+x]-h[((y+n-1)%n)*n+x];let nx=-dx*1.5,ny=-dy*1.5;const inv=1/Math.sqrt(nx*nx+ny*ny+1);nx*=inv;ny*=inv;const p=i*4;normal[p]=(nx*.5+.5)*255;normal[p+1]=(ny*.5+.5)*255;normal[p+2]=(inv*.5+.5)*255;normal[p+3]=255;}
  const make=data=>{const t=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;};
  return {normalMap:make(normal),roughnessMap:make(rough),aoMap:make(ao)};
}
function beveledBox(w,h,d){
  // One-segment chamfers soften hard edges without creating rounded corners.
  const bevel=Math.min(w,h,d)*0.035;
  const shape=new THREE.Shape();
  shape.moveTo(-w/2+bevel,-h/2+bevel);
  shape.lineTo(w/2-bevel,-h/2+bevel);
  shape.lineTo(w/2-bevel,h/2-bevel);
  shape.lineTo(-w/2+bevel,h/2-bevel);
  shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{
    depth:Math.max(0.001,d-2*bevel),
    steps:1,
    bevelEnabled:true,
    bevelSegments:1,
    bevelSize:bevel,
    bevelThickness:bevel,
    curveSegments:1
  });
  g.computeBoundingBox();
  const center=g.boundingBox.getCenter(new THREE.Vector3());
  g.translate(-center.x,-center.y,-center.z);
  g.computeVertexNormals();
  if(g.attributes.uv&&!g.attributes.uv2)g.setAttribute('uv2',g.attributes.uv.clone());
  return g;
}

const proceduralSkyTexture=createProceduralEnvironmentTexture();
const environmentGenerator=new THREE.PMREMGenerator(renderer);
environmentGenerator.compileEquirectangularShader();
const environmentTarget=environmentGenerator.fromEquirectangular(proceduralSkyTexture);
scene.environment=environmentTarget.texture;
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(90,48,24),new THREE.MeshBasicMaterial({map:proceduralSkyTexture,side:THREE.BackSide,depthWrite:false,fog:false}));
skyDome.name='spydr-procedural-hdri-sky';skyDome.renderOrder=-100;scene.add(skyDome);
environmentGenerator.dispose();

let exportW = 720;
let exportH = 1280;
const exportRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
exportRenderer.setPixelRatio(1);
exportRenderer.setSize(exportW, exportH, false);
exportRenderer.shadowMap.enabled = true;
exportRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
exportRenderer.outputColorSpace = THREE.SRGBColorSpace;
exportRenderer.toneMapping = THREE.ACESFilmicToneMapping;
exportRenderer.toneMappingExposure = 1.05;

const compositeCanvas = document.createElement('canvas');
compositeCanvas.width = exportW;
compositeCanvas.height = exportH;
const compositeCtx = compositeCanvas.getContext('2d');

function setExportResolution(spec) {
  const [w, h] = String(spec || '720x1280').split('x').map(Number);
  exportW = w === 1080 ? 1080 : 720;
  exportH = h === 1920 ? 1920 : 1280;
  exportRenderer.setSize(exportW, exportH, false);
  compositeCanvas.width = exportW;
  compositeCanvas.height = exportH;
}

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.25, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 3.5;
controls.maxDistance = 18;
controls.addEventListener('start', () => {
  window.__SPYDR_STORY_CAMERA_ACTIVE__ = false;
  controls.enabled = true;
});


const hemiLight = new THREE.HemisphereLight(0xffffff, 0x62718a, 2.0);
scene.add(hemiLight);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(5, 10, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.bias = -0.00015;
sun.shadow.normalBias = 0.025;
sun.shadow.camera.near = 0.5;
sun.shadow.camera.far = 42;
sun.shadow.camera.left = -14;
sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14;
sun.shadow.camera.bottom = -14;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);

const groundMat = new THREE.MeshStandardMaterial({ color: '#55a66a', roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.03;
ground.receiveShadow = true;
scene.add(ground);

// Roblox-style stud baseplate overlay: a tiled canvas texture of raised studs,
// toggled on/off without touching the ground's actual color or physics body.
function createStudTexture() {
  const tile = 64;
  const canvas = document.createElement('canvas');
  canvas.width = tile; canvas.height = tile;
  const c = canvas.getContext('2d');
  c.fillStyle = 'rgba(0,0,0,0)';
  c.fillRect(0, 0, tile, tile);
  const cx = tile / 2, cy = tile / 2, r = tile * 0.27;
  const grad = c.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  grad.addColorStop(0, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  c.fillStyle = grad;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}
const studTexture = createStudTexture();
let studsOn = false;
function setStuds(on) {
  studsOn = Boolean(on);
  groundMat.map = studsOn ? studTexture : null;
  groundMat.needsUpdate = true;
  const btn = document.querySelector('#studBaseplateBtn');
  if (btn) btn.textContent = `Show studs: ${studsOn ? 'ON' : 'OFF'}`;
}

const physics = createPhysicsWorld({ groundY: ground.position.y, groundSize: 180 });
const grid = new THREE.GridHelper(60, 60, 0x477a56, 0x6a9a70);
grid.position.y = 0.005;
scene.add(grid);

const town = new THREE.Group();
scene.add(town);

// Road running behind the character: asphalt strip + raised sidewalks + a
// dashed center line, so the town reads as a real street rather than a lawn.
const roadMat = new THREE.MeshStandardMaterial({ color: '#30343c', roughness: 0.95 });
const road = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.03, 58), roadMat);
road.position.set(0, 0.001, -20);
road.receiveShadow = true;
town.add(road);

const curbMat = new THREE.MeshStandardMaterial({ color: '#9aa0ab', roughness: 0.9 });
for (const side of [-1, 1]) {
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 58), curbMat);
  sidewalk.position.set(side * 3.85, 0.03, -20);
  sidewalk.castShadow = true; sidewalk.receiveShadow = true;
  town.add(sidewalk);
}
const lineMat = new THREE.MeshBasicMaterial({ color: '#f5e49a' });
for (let i = 0; i < 20; i++) {
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.001, 1.35), lineMat);
  dash.position.set(0, 0.018, -2 - i * 2.85);
  town.add(dash);
}

// Buildings: a varied low-poly block each with a roof cap, a lit window grid,
// and a door, instead of a single flat-colored box.
const buildingColors = ['#d6a46f', '#8ba5c7', '#c47d72', '#d5c58d', '#94b59c', '#b799c9'];
const roofColors = ['#7a5230', '#44546e', '#6e2f28', '#8a7a3e', '#2f5c43', '#4e3a63'];
const windowMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 0.6, roughness: 0.4 });
const doorMat = new THREE.MeshStandardMaterial({ color: '#3f2d20', roughness: 0.7 });

function buildBuilding(width, height, depth, wallColor, roofColor) {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88, metalness: 0.03 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#e7d8bd', roughness: 0.78 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: '#59483d', roughness: 0.82 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  wall.position.y = height / 2;
  wall.castShadow = true; wall.receiveShadow = true;
  group.add(wall);

  // A stepped foundation and layered roof give each block a stronger silhouette.
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.16, depth + 0.12), darkTrimMat);
  foundation.position.y = 0.08;
  foundation.castShadow = true; foundation.receiveShadow = true;
  group.add(foundation);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, 0.18, depth + 0.22),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.8 }));
  roof.position.y = height + 0.09;
  roof.castShadow = true; roof.receiveShadow = true;
  group.add(roof);
  const roofLip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.07, depth + 0.3), darkTrimMat);
  roofLip.position.y = height + 0.205;
  roofLip.castShadow = true;
  group.add(roofLip);

  const cols = Math.max(1, Math.round(width / 1.05));
  const rows = Math.max(1, Math.round((height - 1.2) / 1.35));
  const winW = 0.68, winH = 0.82;
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#b9d8e8', emissive: '#526d7a', emissiveIntensity: 0.16,
    roughness: 0.24, metalness: 0.12
  });
  function addWindow(x, y, z, rotationY = 0) {
    const frame = new THREE.Group();
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), glassMat);
    glass.position.z = 0.012;
    frame.add(glass);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.1, 0.045, 0.045), trimMat);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.045, winH + 0.08, 0.045), trimMat);
    const top = barH.clone(), bottom = barH.clone();
    top.position.y = winH / 2 + 0.025;
    bottom.position.y = -winH / 2 - 0.025;
    const left = barV.clone(), right = barV.clone();
    left.position.x = -winW / 2 - 0.025;
    right.position.x = winW / 2 + 0.025;
    frame.add(top, bottom, left, right);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.025, winH, 0.035), trimMat);
    frame.add(mullion);
    frame.position.set(x, y, z);
    frame.rotation.y = rotationY;
    frame.traverse(obj => { if (obj.isMesh) { obj.castShadow = true; obj.receiveShadow = true; } });
    group.add(frame);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.16, 0.055, 0.11), darkTrimMat);
    sill.position.set(x, y - winH / 2 - 0.07, z + (rotationY === Math.PI ? -0.035 : 0.035));
    if (Math.abs(rotationY) === Math.PI / 2) {
      sill.geometry.dispose();
      sill.geometry = new THREE.BoxGeometry(0.11, 0.055, winW + 0.16);
      sill.position.set(x + (rotationY > 0 ? -0.035 : 0.035), y - winH / 2 - 0.07, z);
    }
    group.add(sill);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = (c - (cols - 1) / 2) * (width / cols);
      const wy = 1.15 + r * 1.35;
      if (wy > height - 0.72) continue;
      addWindow(wx, wy, depth / 2 + 0.025, 0);
      addWindow(wx, wy, -depth / 2 - 0.025, Math.PI);
    }
  }

  // Side-facing windows make the buildings read correctly after rotation in the town.
  for (const side of [-1, 1]) {
    const sideRows = Math.max(1, Math.floor((height - 0.8) / 0.72));
    for (let r = 0; r < sideRows; r++) {
      addWindow(side * (width / 2 + 0.025), 0.76 + r * 0.66, 0, side > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.42, 0.09), doorMat);
  door.position.set(0, 0.71, depth / 2 + 0.055);
  door.castShadow = true;
  group.add(door);
  const doorFrame = new THREE.Group();
  const frameSide = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.52, 0.09), trimMat);
  const frameLeft = frameSide.clone();
  const frameRight = frameSide.clone();
  frameLeft.position.set(-0.46, 0.76, depth / 2 + 0.055);
  frameRight.position.set(0.46, 0.76, depth / 2 + 0.055);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.09, 0.09), trimMat);
  frameTop.position.set(0, 1.52, depth / 2 + 0.055);
  doorFrame.add(frameLeft, frameRight, frameTop);
  group.add(doorFrame);
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6),
    new THREE.MeshStandardMaterial({ color: '#d6ad55', metalness: 0.65, roughness: 0.28 }));
  handle.position.set(0.28, 0.72, depth / 2 + 0.11);
  group.add(handle);

  return group;
}
for (let i = 0; i < 6; i++) {
  const height = 5.8 + (i % 3) * 1.45;
  const width = 4.2 + (i % 2) * 1.2;
  const depth = 3.5 + (i % 2) * 0.65;
  const building = buildBuilding(width, height, depth, buildingColors[i], roofColors[i]);
  building.userData.spydrOcclusionTarget = true;
  const side = i % 2 ? 1 : -1;
  building.position.set(side * (5.95 + depth * 0.5), 0, -8 - Math.floor(i / 2) * 14);
  building.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
  town.add(building);
}

// Streetlamps along the sidewalk.
const poleMat = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.6, metalness: 0.3 });
const lampGlassMat = new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe9a8', emissiveIntensity: 1.1 });
for (const [x, z] of [[-3.1, -1.5], [3.1, -3.9], [-3.1, -6.3], [3.1, -8.7]]) {
  const lamp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), poleMat);
  pole.position.y = 1.2; pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.05), poleMat);
  arm.position.set(x > 0 ? -0.2 : 0.2, 2.35, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), lampGlassMat);
  bulb.position.set(x > 0 ? -0.4 : 0.4, 2.3, 0);
  const glow = new THREE.PointLight('#ffe9a8', 0.9, 4.5, 2);
  glow.position.copy(bulb.position);
  lamp.add(pole, arm, bulb, glow);
  lamp.position.set(x, 0, z);
  town.add(lamp);
}

// Lightweight procedural ground dressing. Instanced meshes keep draw calls low
// enough for mobile while breaking up the otherwise empty flat-green terrain.
const naturalDetails = new THREE.Group();
naturalDetails.name = 'spydr-natural-environment';
town.add(naturalDetails);

function buildNaturalDetails() {
  let seed = 6307;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dummy = new THREE.Object3D();
  const grassGeometry = new THREE.ConeGeometry(0.035, 0.22, 3);
  const grassMaterials = [
    new THREE.MeshStandardMaterial({ color: '#4f8e43', roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: '#6da94f', roughness: 1 }),
    new THREE.MeshStandardMaterial({ color: '#39763b', roughness: 1 }),
  ];

  for (let palette = 0; palette < grassMaterials.length; palette++) {
    const count = 150;
    const grass = new THREE.InstancedMesh(grassGeometry, grassMaterials[palette], count);
    grass.name = `Grass tufts ${palette + 1}`;
    grass.castShadow = false;
    grass.receiveShadow = false;

    for (let i = 0; i < count; i++) {
      let x, z;
      if (random() < 0.72) {
        const side = random() < 0.5 ? -1 : 1;
        x = side * (9.2 + random() * 4.2);
        z = -48 + random() * 48;
      } else {
        x = -10 + random() * 20;
        z = 5 + random() * 12;
      }
      const height = 0.13 + random() * 0.2;
      dummy.position.set(x, height * 0.5 - 0.025, z);
      dummy.rotation.set(0, random() * Math.PI * 2, (random() - 0.5) * 0.24);
      dummy.scale.set(0.75 + random() * 0.6, height / 0.22, 0.75 + random() * 0.6);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
    }
    grass.instanceMatrix.needsUpdate = true;
    naturalDetails.add(grass);
  }

  const rockGeometry = new THREE.DodecahedronGeometry(0.18, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ color: '#77796f', roughness: 0.96 });
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 34);
  rocks.name = 'Low-poly terrain rocks';
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  for (let i = 0; i < 34; i++) {
    const side = random() < 0.5 ? -1 : 1;
    const x = side * (9.0 + random() * 4.0);
    const z = -48 + random() * 48;
    const scale = 0.45 + random() * 1.05;
    dummy.position.set(x, 0.055 * scale, z);
    dummy.rotation.set(random() * 0.35, random() * Math.PI * 2, random() * 0.3);
    dummy.scale.set(scale * (0.9 + random() * 0.5), scale * 0.65, scale);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  naturalDetails.add(rocks);

  const shrubGeometry = new THREE.IcosahedronGeometry(0.24, 1);
  const shrubMaterial = new THREE.MeshStandardMaterial({ color: '#347b43', roughness: 1 });
  const shrubs = new THREE.InstancedMesh(shrubGeometry, shrubMaterial, 18);
  shrubs.name = 'Low-poly shrubs';
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  for (let i = 0; i < 18; i++) {
    const side = random() < 0.5 ? -1 : 1;
    const scale = 0.65 + random() * 0.8;
    dummy.position.set(side * (9.0 + random() * 4.0), 0.17 * scale, -48 + random() * 48);
    dummy.rotation.set(0, random() * Math.PI * 2, 0);
    dummy.scale.set(scale * 1.3, scale * 0.8, scale);
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
  }
  shrubs.instanceMatrix.needsUpdate = true;
  naturalDetails.add(shrubs);
}

buildNaturalDetails();

// Layered low-poly trees replace the single-cone placeholders.
const trunkMat = new THREE.MeshStandardMaterial({ color: '#654329', roughness: 0.98 });
const barkLightMat = new THREE.MeshStandardMaterial({ color: '#8a603d', roughness: 0.98 });
const leafMats = [
  new THREE.MeshStandardMaterial({ color: '#286b3d', roughness: 0.94 }),
  new THREE.MeshStandardMaterial({ color: '#347f45', roughness: 0.94 }),
  new THREE.MeshStandardMaterial({ color: '#4a9850', roughness: 0.94 }),
];
const treeSpots = [[-10.5, -3.5, 1.35], [10.8, -7.5, 1.2], [-11.2, -16, 1.4], [11.1, -20, 1.3], [-10.8, -30, 1.25], [11.5, -34, 1.4], [-10.6, -44, 1.3], [10.9, -48, 1.2]];
for (let treeIndex = 0; treeIndex < treeSpots.length; treeIndex++) {
  const [x, z, scale] = treeSpots[treeIndex];
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.17, 1.55, 7), trunkMat);
  trunk.position.y = 0.76;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const branchGeometry = new THREE.CylinderGeometry(0.035, 0.065, 0.72, 6);
  for (let branch = 0; branch < 3; branch++) {
    const limb = new THREE.Mesh(branchGeometry, barkLightMat);
    const angle = branch * (Math.PI * 2 / 3) + treeIndex * 0.4;
    limb.position.set(Math.cos(angle) * 0.27, 1.23 + (branch % 2) * 0.12, Math.sin(angle) * 0.27);
    limb.rotation.z = -Math.cos(angle) * 0.72;
    limb.rotation.x = Math.sin(angle) * 0.72;
    limb.castShadow = true;
    tree.add(limb);
  }

  const crownGeometry = new THREE.IcosahedronGeometry(0.62, 1);
  const crownPositions = [
    [0, 1.92, 0, 1.0],
    [-0.38, 1.72, 0.05, 0.76],
    [0.38, 1.75, -0.04, 0.78],
    [-0.08, 2.25, 0.12, 0.72],
    [0.12, 1.78, 0.4, 0.72],
  ];
  for (let c = 0; c < crownPositions.length; c++) {
    const [cx, cy, cz, size] = crownPositions[c];
    const crown = new THREE.Mesh(crownGeometry, leafMats[(c + treeIndex) % leafMats.length]);
    crown.position.set(cx, cy, cz);
    crown.scale.set(size * (0.9 + (treeIndex % 3) * 0.08), size, size * 0.92);
    crown.rotation.y = c * 0.8 + treeIndex;
    crown.castShadow = true;
    crown.receiveShadow = true;
    tree.add(crown);
  }
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  town.add(tree);
}

const fabricMaps=createFabricMaps();
const occlusionRaycaster = new THREE.Raycaster();
const occlusionTargets = town.children.filter(obj => obj.userData.spydrOcclusionTarget);
let occlusionFrame = 0;
function belongsTo(root, object) {
  for (let node = object; node; node = node.parent) if (node === root) return true;
  return false;
}
function updateOcclusionCulling() {
  if (++occlusionFrame % 12 !== 0 || !occlusionTargets.length) return;
  scene.updateMatrixWorld();
  for (const target of occlusionTargets) {
    const bounds = new THREE.Box3().setFromObject(target);
    const center = bounds.getCenter(new THREE.Vector3());
    const direction = center.sub(camera.position);
    const distance = direction.length();
    if (distance < 0.01) { target.visible = true; continue; }
    occlusionRaycaster.set(camera.position, direction.normalize());
    const hits = occlusionRaycaster.intersectObject(town, true);
    const blocked = hits.some(hit => hit.distance < distance - 0.45 && !belongsTo(target, hit.object));
    target.visible = !blocked;
  }
}

function mat(color){return new THREE.MeshStandardMaterial({color,roughness:.82});}
function fabricMat(color,roughness=.72){return new THREE.MeshStandardMaterial({color,roughness,metalness:.02,normalMap:fabricMaps.normalMap,normalScale:new THREE.Vector2(.22,.22),roughnessMap:fabricMaps.roughnessMap,aoMap:fabricMaps.aoMap,aoMapIntensity:.42});}
function skinMat(color){return new THREE.MeshPhysicalMaterial({color,roughness:.48,metalness:0,sheen:.16,sheenColor:new THREE.Color('#ffd7bd'),sheenRoughness:.72,clearcoat:.06,clearcoatRoughness:.56});}
const materials={yellow:skinMat('#f4c83f'),blue:fabricMat('#2878d0'),green:fabricMat('#39a852'),shoe:new THREE.MeshPhysicalMaterial({color:'#202633',roughness:.34,metalness:.03,clearcoat:.22}),hair:new THREE.MeshPhysicalMaterial({color:'#38251d',roughness:.58,metalness:.01,sheen:.1}),trim:fabricMat('#174f91',.62),sole:mat('#111827'),detail:mat('#d7e5f5')};

// A drawn canvas face (eyebrows + rounded eyes + a curved smile) reads much
// better up close than three flat painted boxes, and lets blinking swap a
// whole expression instead of squashing a box.
function drawFaceCanvas(blinking) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, size, size);
  c.save();
  c.scale(2, 2);
  c.strokeStyle = '#182235'; c.fillStyle = '#182235'; c.lineCap = 'round';

  c.lineWidth = 8;
  c.beginPath(); c.moveTo(68, 91); c.quadraticCurveTo(88, 78, 109, 89); c.stroke();
  c.beginPath(); c.moveTo(147, 89); c.quadraticCurveTo(168, 78, 188, 91); c.stroke();

  if (blinking) {
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(70, 120); c.lineTo(104, 120); c.stroke();
    c.beginPath(); c.moveTo(152, 120); c.lineTo(186, 120); c.stroke();
  } else {
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(87, 120, 16, 20, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(169, 120, 16, 20, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#263449';
    c.beginPath(); c.ellipse(89, 121, 10, 14, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(171, 121, 10, 14, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#0b1220';
    c.beginPath(); c.ellipse(90, 122, 6, 10, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(172, 122, 6, 10, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(94, 113, 4.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(176, 113, 4.5, 0, Math.PI * 2); c.fill();
  }

  c.fillStyle = 'rgba(225, 105, 100, 0.16)';
  c.beginPath(); c.ellipse(48, 158, 13, 6, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(208, 158, 13, 6, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(112, 67, 47, 0.72)'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(128, 130); c.quadraticCurveTo(121, 143, 130, 146); c.stroke();
  c.strokeStyle = '#713d2d'; c.lineWidth = 8;
  c.beginPath(); c.arc(128, 150, 43, 0.16 * Math.PI, 0.84 * Math.PI); c.stroke();
  c.restore();

  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  return tex;
}
const faceTexOpen = drawFaceCanvas(false);
const faceTexBlink = drawFaceCanvas(true);
const character = new THREE.Group();
scene.add(character);
const basePosition = new THREE.Vector3(0, 0, 0);
let characterScale = 1;

function block(parent, name, size, material, pos) {
  const mesh = new THREE.Mesh(beveledBox(size[0],size[1],size[2],Math.min(.055,Math.min(...size)*.22)),material);
  mesh.name = name; mesh.position.set(...pos);
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}
const torso = new THREE.Group();
torso.position.y = 1.35;
character.add(torso);
const torsoMesh = new THREE.Mesh(beveledBox(.98,.9,.58,.13),materials.blue);
torsoMesh.name='torso';
torsoMesh.castShadow = true;
torsoMesh.receiveShadow = true;
torso.add(torsoMesh);
// Small readable clothing details sit just above the shirt surface.
block(torso, 'shirt-placket', [0.055, 0.48, 0.018], materials.trim, [0, -0.015, 0.249]);
block(torso, 'shirt-pocket', [0.19, 0.2, 0.025], materials.trim, [0.25, -0.17, 0.25]);
block(torso,'shirt-pocket-flap',[.2,.045,.03],materials.detail,[.25,-.07,.266]);
block(torso,'jacket-front-panel',[.72,.62,.045],materials.trim,[0,-.1,.284]);
block(torso,'jacket-zipper',[.025,.58,.018],materials.detail,[0,-.09,.313]);
for(const side of [-1,1]){block(torso,'jacket-pocket',[.19,.16,.025],materials.blue,[side*.25,-.27,.315]);block(torso,'jacket-pocket-edge',[.2,.035,.028],materials.detail,[side*.25,-.18,.33]);block(torso,'jacket-shoulder-panel',[.24,.12,.035],materials.trim,[side*.35,.31,.245]);}
block(torso,'jacket-hem',[.88,.09,.06],materials.trim,[0,-.42,.02]);
const head = new THREE.Group();
head.position.y = 0.78;
torso.add(head);
const headMesh=new THREE.Mesh(beveledBox(.78,.72,.72,.105),materials.yellow);headMesh.name='head';
headMesh.position.set(0, 0.28, 0);
headMesh.castShadow = true;
headMesh.receiveShadow = true;
head.add(headMesh);

// Crown sits just above the head surface; curved tube locks stay in front of the face silhouette.
const hairCap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.39, 0.24, 16, 1, false), materials.hair);
hairCap.name = 'hair-cap';
hairCap.position.set(0, 0.70, -0.005);
hairCap.castShadow = true;
hairCap.receiveShadow = true;
head.add(hairCap);

function addCurvedHairLock(name, points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
  const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 8, false), materials.hair);
  lock.name = name;
  lock.castShadow = true;
  lock.receiveShadow = true;
  head.add(lock);
}
// Swept fringe is deliberately in front of the head's +Z face plane (z > 0.36).
addCurvedHairLock('hair-fringe-left', [[-0.34,0.59,0.34],[-0.25,0.68,0.40],[-0.12,0.70,0.43],[0.00,0.65,0.44]], 0.072);
addCurvedHairLock('hair-fringe-center', [[-0.13,0.66,0.43],[0.00,0.72,0.45],[0.14,0.68,0.42],[0.25,0.60,0.36]], 0.076);
addCurvedHairLock('hair-fringe-right', [[0.12,0.64,0.42],[0.25,0.67,0.38],[0.34,0.59,0.30]], 0.066);
addCurvedHairLock('hair-side-left', [[-0.35,0.60,0.12],[-0.40,0.49,0.10],[-0.39,0.35,0.05]], 0.062);
addCurvedHairLock('hair-side-right', [[0.35,0.60,0.12],[0.40,0.49,0.10],[0.39,0.35,0.05]], 0.062);

const faceMat = new THREE.MeshBasicMaterial({ map: faceTexOpen, transparent: true, alphaTest: 0.02, depthWrite: false, toneMapped: false });
const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.58), faceMat);
face.position.set(0, 0.3, 0.362);
head.add(face);

const arms = [];
const armGeometry=beveledBox(.29,.72,.3,.065);
const sleeveGeometry=beveledBox(.35,.29,.34,.075);
const handGeometry=beveledBox(.27,.22,.25,.065);
for (const side of [-1, 1]) {
  const pivot = new THREE.Group();
  pivot.position.set(side * 0.53, 0.28, 0);
  torso.add(pivot);

  const arm = new THREE.Mesh(armGeometry, materials.yellow);
  arm.name = 'arm';
  arm.position.y = -0.37;
  arm.castShadow = true;
  arm.receiveShadow = true;
  pivot.add(arm);

  const sleeve = new THREE.Mesh(sleeveGeometry, materials.blue);
  sleeve.name = 'shirt-sleeve';
  sleeve.position.set(0, -0.075, 0);
  sleeve.castShadow = true;
  pivot.add(sleeve);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.045, 14), materials.trim);
  cuff.name = 'sleeve-cuff';
  cuff.position.y = -0.245;
  cuff.castShadow = true;
  pivot.add(cuff);

  const hand = new THREE.Mesh(handGeometry, materials.yellow);
  hand.name = 'hand';
  hand.scale.set(0.14, 0.14, 0.14);
  hand.position.set(0, -0.755, 0);
  hand.castShadow = true;
  pivot.add(hand);
  arms.push({ pivot, side });
}
const legs = [];
const legGeometry=beveledBox(.34,.82,.35,.06);
const shoeGeometry=beveledBox(.38,.2,.48,.065);
for (const side of [-1, 1]) {
  const pivot = new THREE.Group();
  pivot.position.set(side * 0.24, 0.925, 0);
  character.add(pivot);

  const leg = new THREE.Mesh(legGeometry, materials.green);
  leg.name = 'leg';
  leg.position.y = -0.41;
  leg.castShadow = true;
  leg.receiveShadow = true;
  pivot.add(leg);

  block(pivot, 'pant-seam', [0.018, 0.62, 0.012], materials.trim, [side * -0.065, -0.41, 0.151]);

  const shoe = new THREE.Mesh(shoeGeometry, materials.shoe);
  shoe.name = 'shoe';
  shoe.position.set(0, -0.88, 0.055);
  shoe.castShadow = true;
  pivot.add(shoe);

  const sole = new THREE.Mesh(shoeGeometry, materials.sole);
  sole.name = 'shoe-sole';
  sole.scale.set(1,.18,1);
  sole.position.set(0, -0.965, 0.055);
  sole.castShadow = true;
  pivot.add(sole);
  legs.push({ pivot, side });
}
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.75, 32),
  new THREE.MeshBasicMaterial({ color: 0x243a2b, transparent: true, opacity: 0.18 })
);
shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012;
scene.add(shadow);

let showFrameGuide = true;
const resLabel = document.querySelector('.viewport-label');
function syncAspectFrame() {
  if (!showFrameGuide || !resLabel) return;
  resLabel.textContent = `REEL FRAME · ${exportW}×${exportH}`;
}

function resize() {
  const w = Math.max(1, viewport.clientWidth);
  const h = Math.max(1, viewport.clientHeight);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  syncAspectFrame();
}
window.addEventListener('resize', resize);
resize();
loading?.remove();

// Publish the live engine context immediately so the gizmo/hierarchy/story-director
// hooks in index.html attach to this real scene instead of timing out and building
// a throwaway fallback scene that replaces the viewport canvas.
window.__SPYDR_CTX__ = {
  scene, camera, renderer, controls, physics,
  characters: [character],
  selectableObjects: [character],
  ownsLoop: false,
  sceneController: { applyStoryEnvironment, setStuds },
};
Promise.all([import('./rig.js'), import('./clips.js')]).then(([rigMod, clipsMod]) => {
  if (window.__SPYDR_CTX__) {
    window.__SPYDR_CTX__.createCharacterRig = rigMod.createCharacterRig;
    window.__SPYDR_CTX__.createClipPlayer = clipsMod.createClipPlayer;
  }
}).catch(() => {});

function setSunElevation(deg) {
  const elevation = THREE.MathUtils.degToRad(Math.min(75, Math.max(8, deg)));
  const radius = 11;
  sun.position.set(Math.cos(elevation * 0.6) * radius * 0.55, Math.sin(elevation) * radius, Math.cos(elevation) * radius * 0.55 + 4);
}

// Lets a loaded story.json drive the *real* shared scene (ground/sky/fog/lights/town)
// instead of story-engine.js drawing its own duplicate ground box on top of this one.
function applyStoryEnvironment(env = {}) {
  if (env.background) scene.background.set(env.background);
  const fogCfg = env.fog || {};
  if (fogCfg.enabled === false) {
    scene.fog = null;
  } else {
    if (!scene.fog) scene.fog = new THREE.Fog('#91b9dc', 18, 48);
    if (fogCfg.color) scene.fog.color.set(fogCfg.color);
    if (typeof fogCfg.near === 'number') scene.fog.near = fogCfg.near;
    if (typeof fogCfg.far === 'number') scene.fog.far = fogCfg.far;
  }
  const lighting = env.lighting || {};
  if (lighting.hemisphere) {
    if (lighting.hemisphere.sky) hemiLight.color.set(lighting.hemisphere.sky);
    if (lighting.hemisphere.ground) hemiLight.groundColor.set(lighting.hemisphere.ground);
    if (typeof lighting.hemisphere.intensity === 'number') hemiLight.intensity = lighting.hemisphere.intensity;
  } else if (lighting.ambient?.intensity !== undefined) {
    hemiLight.intensity = Number(lighting.ambient.intensity);
  }
  const sunCfg = lighting.sun || env.sun;
  if (sunCfg) {
    if (sunCfg.color) sun.color.set(sunCfg.color);
    if (typeof sunCfg.intensity === 'number') sun.intensity = sunCfg.intensity;
    if (Array.isArray(sunCfg.position) && sunCfg.position.length === 3) sun.position.set(...sunCfg.position);
  }
  const groundCfg = env.ground;
  if (groundCfg) {
    ground.visible = groundCfg.enabled !== false;
    if (groundCfg.color) groundMat.color.set(groundCfg.color);
    if (typeof groundCfg.y === 'number') ground.position.y = groundCfg.y - 0.03;
  }
  if (typeof env.showTown === 'boolean') town.visible = env.showTown;
  if (typeof env.showStuds === 'boolean') setStuds(env.showStuds);
}

function applyFinish(style) {
  const settings = {
    matte: { roughness: 0.9, metalness: 0 },
    satin: { roughness: 0.55, metalness: 0.08 },
    glossy: { roughness: 0.22, metalness: 0.18 },
  }[style] || { roughness: 0.82, metalness: 0 };
  [materials.yellow, materials.blue, materials.green, materials.shoe].forEach(m => {
    m.roughness = settings.roughness;
    m.metalness = settings.metalness;
    m.needsUpdate = true;
  });
}

let currentAnimation = 'idle';
let finishStyle = 'matte';
let currentCaption = '';
let captionPos = 'bottom';
let transitionStyle = 'cut';
let currentEnvironment = 'town';
let currentCameraPreset = 'threequarter';
let cameraMotion = 'static';
let exportFov = 35;
let sunElevation = 52;
let exportFps = 24;
let bitrateMode = 'balanced';
let loopPreview = false;
let quality = 0.75;
let playing = false;
let playingReel = false;
let reelIndex = 0;
let shots = [];
let isExporting = false;
let cancelRequested = false;
let elapsed = 0;
let last = performance.now();
let duration = 6;
const activeUrls = new Set();

const timeline = document.querySelector('#timeline');
const timeReadout = document.querySelector('#timeReadout');
const playBtn = document.querySelector('#playBtn');
const playShotsBtn = document.querySelector('#playShotsBtn');
const exportBtn = document.querySelector('#exportBtn');
const exportShotsBtn = document.querySelector('#exportShotsBtn');
const cancelExportBtn = document.querySelector('#cancelExportBtn');
const shotListEl = document.querySelector('#shotList');
const shotTotalsEl = document.querySelector('#shotTotals');
let recorder = null;

function syncLoopUI() {
  loopBtn.textContent = loopPreview ? 'Loop: ON' : 'Loop: OFF';
}

function getTargetBitrate() {
  if (exportW === 1080) return bitrateMode === 'high' ? 16000000 : 11000000;
  return bitrateMode === 'high' ? 10500000 : 7000000;
}

function getFadeAlpha(t) {
  if (transitionStyle !== 'fade' || duration <= 0) return 0;
  const fadeWindow = Math.min(0.6, duration * 0.15);
  if (t < fadeWindow) return 1 - t / fadeWindow;
  if (t > duration - fadeWindow) return 1 - (duration - t) / fadeWindow;
  return 0;
}

function syncCaptionUI() {
  const text = currentCaption.trim();
  captionOverlay.textContent = text;
  captionOverlay.style.display = text ? 'block' : 'none';
  captionOverlay.style.top = captionPos === 'top' ? '46px' : (captionPos === 'center' ? '46%' : 'auto');
  captionOverlay.style.bottom = captionPos === 'bottom' ? '10px' : 'auto';
  const alpha = getFadeAlpha(elapsed);
  captionOverlay.style.opacity = String(Math.max(0.15, 1 - alpha));
}

function getCaptionBoxY(scale, boxH) {
  if (captionPos === 'top') return 96 * scale;
  if (captionPos === 'center') return (exportH - boxH) / 2;
  return 1110 * scale;
}

function renderExportFrame() {
  exportRenderer.render(scene, exportCamera);
  if (!compositeCtx) return;
  compositeCtx.drawImage(exportRenderer.domElement, 0, 0, exportW, exportH);
  const text = currentCaption.trim();
  if (text) {
    const scale = exportW / 720;
    compositeCtx.save();
    compositeCtx.font = `700 ${Math.round(34 * scale)}px Inter, Roboto, Arial, sans-serif`;
    compositeCtx.textAlign = 'center'; compositeCtx.textBaseline = 'middle';
    const padX = 28 * scale;
    const maxW = (720 - 60) * scale;
    const metrics = compositeCtx.measureText(text);
    const boxW = Math.min(660 * scale, metrics.width + padX * 2);
    const boxH = 68 * scale;
    const boxX = (exportW - boxW) / 2;
    const boxY = getCaptionBoxY(scale, boxH);
    compositeCtx.fillStyle = 'rgba(11, 16, 32, 0.78)';
    compositeCtx.fillRect(boxX, boxY, boxW, boxH);
    compositeCtx.fillStyle = '#f8fafc';
    compositeCtx.fillText(text, exportW / 2, boxY + boxH / 2, maxW);
    compositeCtx.restore();
  }
  const fade = getFadeAlpha(elapsed);
  if (fade > 0.01) {
    compositeCtx.save();
    compositeCtx.fillStyle = `rgba(11, 16, 32, ${Math.min(1, fade).toFixed(3)})`;
    compositeCtx.fillRect(0, 0, exportW, exportH);
    compositeCtx.restore();
  }
}

function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

function updateExportCamera(t) {
  const p = duration > 0 ? easeInOut(Math.min(Math.max(t / duration, 0), 1)) : 0;
  const pos = baseExportPos.clone();
  const target = baseExportTarget.clone();
  if (cameraMotion === 'orbit') {
    const angle = (p - 0.5) * 0.65;
    const r = 7.2;
    pos.set(Math.sin(angle) * r, 2.9, Math.cos(angle) * r);
  } else if (cameraMotion === 'push') {
    pos.lerp(new THREE.Vector3(basePosition.x, 2.25, basePosition.z + 4.9), p);
    target.set(basePosition.x, 1.35, basePosition.z);
  }
  const impulse = currentAnimation === 'run'
    ? Math.sin(t * Math.PI * 2 * 2.7) * 0.03
    : (currentAnimation === 'jump' && character.position.y < 0.04 ? Math.sin(t * 28) * 0.025 : 0);
  pos.y += impulse;
  exportCamera.position.copy(pos);
  exportCamera.lookAt(target);
}

function applyAnimation(t) {
  const moving = currentAnimation === 'walk' || currentAnimation === 'run';
  const running = currentAnimation === 'run';

  // Walking behaviour: earlier this slid the body sideways on a slow sine
  // wave while the legs cycled on a much faster, unrelated clock -- the legs
  // and the actual movement never matched, so it read as sliding/moonwalking.
  // Instead walk a small smooth loop so heading always matches the direction
  // of travel, and tie leg/arm cadence to that same loop speed so steps and
  // movement line up.
  const angularSpeed = running ? 1.15 : 0.62;
  const loopRadius = running ? 1.05 : 0.75;
  const strideHz = running ? 2.5 : 1.55;
  const phase = t * Math.PI * 2 * strideHz;
  const angle = t * angularSpeed;

  let px = basePosition.x;
  let pz = basePosition.z;
  let heading = 0;
  if (moving) {
    px += loopRadius * Math.sin(angle);
    pz += loopRadius * (1 - Math.cos(angle));
    const vx = Math.cos(angle);
    const vz = -Math.sin(angle);
    heading = Math.atan2(vx, vz);
  } else if (currentAnimation === 'dance') {
    heading = Math.sin(t * 3.2) * 0.35;
  }

  character.position.set(
    px,
    currentAnimation === 'jump' ? Math.max(0, Math.sin(t * Math.PI * 1.1)) * 0.9 : (moving ? Math.abs(Math.sin(phase)) * (running ? 0.075 : 0.045) : 0),
    pz
  );
  character.rotation.y = heading;
  torso.rotation.x = running ? 0.14 : (currentAnimation === 'jump' ? -0.08 : Math.sin(t * 1.7) * 0.012);
  torso.rotation.z=moving?Math.sin(phase)*.018:Math.sin(t*1.25)*.012;

  const strideAmp = running ? 0.92 : 0.58;
  const armAmp = running ? 0.8 : 0.48;
  legs.forEach(({ pivot, side }) => {
    if (moving) pivot.rotation.x = Math.sin(phase + (side === 1 ? Math.PI : 0)) * strideAmp;
    else if (currentAnimation === 'dance') pivot.rotation.x = Math.sin(t * 6.4 + side) * 0.25;
    else pivot.rotation.x = 0;
  });

  arms.forEach(({ pivot, side }) => {
    if (moving) { pivot.rotation.x = -Math.sin(phase + (side === 1 ? Math.PI : 0)) * armAmp; pivot.rotation.z = 0; }
    else if (currentAnimation === 'wave' && side === 1) { pivot.rotation.x = -2.45; pivot.rotation.z = Math.sin(t * 9) * 0.32; }
    else if (currentAnimation === 'dance') { pivot.rotation.x = -1.1 + Math.cos(t * 6.4 + side * Math.PI) * 0.55; pivot.rotation.z = side * 0.28; }
    else { pivot.rotation.x = currentAnimation === 'idle' ? Math.sin(t * 1.8) * 0.035 : 0; pivot.rotation.z = 0; }
  });

  head.rotation.y = moving ? 0 : Math.sin(t * 1.1) * 0.06;
  head.rotation.z = currentAnimation === 'dance' ? Math.sin(t * 3.2) * 0.12 : 0;
  const blinkCycle = t % 3.6;
  faceMat.map = blinkCycle > 3.45 ? faceTexBlink : faceTexOpen;

  shadow.position.x = character.position.x; shadow.position.z = character.position.z;
  const jumpShrink = currentAnimation === 'jump' ? Math.max(0.45, 1 - character.position.y * 0.18) : 1;
  shadow.scale.setScalar(characterScale * jumpShrink);
  updateExportCamera(t);
  syncCaptionUI();
}

function formatTime(s) {
  const sec = Math.floor(s);
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}
function updateTimeline() {
  timeline.value = elapsed;
  const prefix = playingReel ? `SHOT ${reelIndex + 1}/${shots.length} · ` : '';
  timeReadout.textContent = `${prefix}${formatTime(elapsed)} / ${formatTime(duration)}`;
}

function applyEnvironment(env) {
  currentEnvironment = env;
  skyDome.visible = env !== 'studio';
  if (env === 'studio') {
    groundMat.color.set('#68758c'); scene.background.set('#202b42'); scene.fog.color.set('#202b42');
    sun.color.set('#ffffff'); sun.intensity = 2.2; hemiLight.intensity = 2.0; grid.visible = false; town.visible = false;
  } else if (env === 'sunset') {
    groundMat.color.set('#4c7c5c'); scene.background.set('#e39b7b'); scene.fog.color.set('#e39b7b');
    sun.color.set('#ffd0a1'); sun.intensity = 2.1; hemiLight.intensity = 1.8; grid.visible = true; town.visible = true;
  } else if (env === 'night') {
    groundMat.color.set('#243347'); scene.background.set('#0b1324'); scene.fog.color.set('#0b1324');
    sun.color.set('#7fa6ff'); sun.intensity = 0.85; hemiLight.intensity = 0.7; grid.visible = true; town.visible = true;
  } else {
    groundMat.color.set('#55a66a'); scene.background.set('#91b9dc'); scene.fog.color.set('#91b9dc');
    sun.color.set('#ffffff'); sun.intensity = 2.2; hemiLight.intensity = 2.0; grid.visible = true; town.visible = true;
  }
}

function getShotSnapshot() {
  return {
    shirtColor: `#${materials.blue.color.getHexString()}`,
    pantsColor: `#${materials.green.color.getHexString()}`,
    skinColor: `#${materials.yellow.color.getHexString()}`,
    shoeColor: `#${materials.shoe.color.getHexString()}`,
    finishStyle,
    animation: currentAnimation, caption: currentCaption, captionPos, transitionStyle,
    positionX: basePosition.x, positionZ: basePosition.z, characterScale,
    environment: currentEnvironment, cameraPreset: currentCameraPreset, cameraMotion,
    exportFov, sunElevation, duration
  };
}

function getState() {
  return {
    ...getShotSnapshot(),
    quality,
    exportRes: `${exportW}x${exportH}`,
    exportFps,
    bitrateMode,
    loopPreview,
    studsOn,
    shots
  };
}

function applyShotSnapshot(state, resetElapsed = false) {
  if (!state || typeof state !== 'object') return;
  materials.blue.color.set(state.shirtColor || '#2878d0');
  materials.green.color.set(state.pantsColor || '#39a852');
  currentAnimation = state.animation || 'idle';
  currentCaption = typeof state.caption === 'string' ? state.caption.slice(0, 60) : '';
  captionPos = ['top', 'center', 'bottom'].includes(state.captionPos) ? state.captionPos : 'bottom';
  transitionStyle = state.transitionStyle === 'fade' ? 'fade' : 'cut';
  basePosition.x = Number(state.positionX) || 0; basePosition.z = Number(state.positionZ) || 0;
  characterScale = Math.min(1.5, Math.max(0.7, Number(state.characterScale) || 1));
  character.scale.setScalar(characterScale);
  currentCameraPreset = state.cameraPreset || 'threequarter';
  cameraMotion = state.cameraMotion || 'static';
  exportFov = Math.min(60, Math.max(24, Number(state.exportFov) || 35));
  sunElevation = Math.min(75, Math.max(8, Number(state.sunElevation) || 52));
  exportCamera.fov = exportFov;
  exportCamera.updateProjectionMatrix();
  setSunElevation(sunElevation);
  finishStyle = ['matte', 'satin', 'glossy'].includes(state.finishStyle) ? state.finishStyle : 'matte';
  materials.yellow.color.set(state.skinColor || '#f4c83f');
  materials.shoe.color.set(state.shoeColor || '#202633');
  applyFinish(finishStyle);
  duration = Number(state.duration) || 6;

  document.querySelector('#shirtColor').value = `#${materials.blue.color.getHexString()}`;
  document.querySelector('#pantsColor').value = `#${materials.green.color.getHexString()}`;
  document.querySelector('#skinColor').value = `#${materials.yellow.color.getHexString()}`;
  document.querySelector('#shoeColor').value = `#${materials.shoe.color.getHexString()}`;
  document.querySelector('#finishStyle').value = finishStyle;
  document.querySelector('#animation').value = currentAnimation;
  captionInput.value = currentCaption;
  captionPosSelect.value = captionPos;
  transitionSelect.value = transitionStyle;
  document.querySelector('#positionX').value = String(basePosition.x);
  document.querySelector('#positionZ').value = String(basePosition.z);
  document.querySelector('#positionXValue').textContent = basePosition.x.toFixed(1);
  document.querySelector('#positionZValue').textContent = basePosition.z.toFixed(1);
  document.querySelector('#characterScale').value = String(characterScale);
  document.querySelector('#characterScaleValue').textContent = `${characterScale.toFixed(1)}×`;
  document.querySelector('#environment').value = state.environment || 'town';
  document.querySelector('#cameraPreset').value = currentCameraPreset;
  document.querySelector('#cameraMotion').value = cameraMotion;
  document.querySelector('#exportFov').value = String(exportFov);
  document.querySelector('#exportFovValue').textContent = `${exportFov}°`;
  document.querySelector('#sunElevation').value = String(sunElevation);
  document.querySelector('#sunElevationValue').textContent = `${sunElevation}°`;
  document.querySelector('#duration').value = String(duration);
  timeline.max = duration;
  elapsed = resetElapsed ? 0 : Math.min(elapsed, duration);

  const envName = (!state.environment || state.environment === 'studio') ? 'town' : state.environment; document.querySelector('#environment').value = envName; applyEnvironment(envName); town.visible = true;
  applyAnimation(elapsed);
  updateTimeline();
}

function moveShot(from, to) {
  if (to < 0 || to >= shots.length) return;
  const [item] = shots.splice(from, 1);
  shots.splice(to, 0, item);
  saveAutosave(); renderShotList();
}

function renderShotList() {
  const totalSec = shots.reduce((sum, s) => sum + (Number(s.duration) || 6), 0);
  shotTotalsEl.textContent = `${shots.length} shot${shots.length === 1 ? '' : 's'} · ${formatTime(totalSec)}`;
  shotListEl.innerHTML = '';
  if (!shots.length) {
    const empty = document.createElement('div');
    empty.innerHTML = '<span>No shots queued yet. Click "+ Add current shot".</span>';
    shotListEl.appendChild(empty); return;
  }
  shots.forEach((shot, idx) => {
    const row = document.createElement('div');
    const label = document.createElement('span');
    const cap = shot.caption ? ` · "${shot.caption}"` : '';
    const tr = shot.transitionStyle === 'fade' ? ' · fade' : '';
    label.textContent = `#${idx + 1} · ${shot.animation} · ${shot.duration}s${tr}${cap}`;
    const actions = document.createElement('span');
    actions.style.display = 'flex'; actions.style.gap = '4px';
    const upBtn = document.createElement('button'); upBtn.textContent = '▲'; upBtn.className = 'secondary'; upBtn.disabled = idx === 0; upBtn.onclick = () => moveShot(idx, idx - 1);
    const dnBtn = document.createElement('button'); dnBtn.textContent = '▼'; dnBtn.className = 'secondary'; dnBtn.disabled = idx === shots.length - 1; dnBtn.onclick = () => moveShot(idx, idx + 1);
    const updBtn = document.createElement('button'); updBtn.textContent = 'Save'; updBtn.className = 'secondary'; updBtn.onclick = () => { shots[idx] = getShotSnapshot(); saveAutosave(); renderShotList(); };
    const dupBtn = document.createElement('button'); dupBtn.textContent = 'Dup'; dupBtn.className = 'secondary'; dupBtn.onclick = () => { shots.splice(idx + 1, 0, { ...shot }); saveAutosave(); renderShotList(); };
    const loadBtn = document.createElement('button'); loadBtn.textContent = 'Load'; loadBtn.className = 'secondary'; loadBtn.onclick = () => { playingReel = false; applyShotSnapshot(shot, true); };
    const delBtn = document.createElement('button'); delBtn.textContent = '×'; delBtn.className = 'secondary'; delBtn.onclick = () => { shots.splice(idx, 1); saveAutosave(); renderShotList(); };
    actions.append(upBtn, dnBtn, updBtn, dupBtn, loadBtn, delBtn);
    row.append(label, actions); shotListEl.appendChild(row);
  });
}

function applyState(state) {
  if (!state || typeof state !== 'object') return;
  quality = Number(state.quality) || 0.75;
  setExportResolution(state.exportRes || '720x1280');
  exportResSelect.value = `${exportW}x${exportH}`;
  exportFps = Number(state.exportFps) === 30 ? 30 : 24;
  exportFpsSelect.value = String(exportFps);
  bitrateMode = state.bitrateMode === 'high' ? 'high' : 'balanced';
  bitrateSelect.value = bitrateMode;
  loopPreview = Boolean(state.loopPreview);
  syncLoopUI();
  setStuds(Boolean(state.studsOn));
  shots = Array.isArray(state.shots) ? state.shots.filter(s => s && typeof s === 'object').slice(0, 20) : [];
  document.querySelector('#quality').value = String(quality);
  renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * quality, 1.5));
  resize(); applyShotSnapshot(state, false); renderShotList();
}

function saveAutosave() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(getState())); } catch {} }

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (playing && !isExporting) {
    elapsed += dt;
    if (elapsed >= duration) {
      if (playingReel && reelIndex + 1 < shots.length) {
        reelIndex += 1; elapsed = 0; applyShotSnapshot(shots[reelIndex], true);
      } else if (playingReel && loopPreview && shots.length) {
        reelIndex = 0; elapsed = 0; applyShotSnapshot(shots[0], true);
      } else if (!playingReel && loopPreview) {
        elapsed = 0;
      } else {
        elapsed = duration; playing = false; playingReel = false; playBtn.textContent = '▶ Play';
      }
    }
    applyAnimation(elapsed); updateTimeline();
  }
  physics.step(dt);
  window.__SPYDR_STORY_CAMERA_ACTIVE__ = false; controls.enabled = true; controls.update();
  updateOcclusionCulling();
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

function togglePlay() {
  if (isExporting) return;
  if (elapsed >= duration) elapsed = 0;
  playing = !playing; if (!playing) playingReel = false;
  playBtn.textContent = playing ? 'Ⅱ Pause' : '▶ Play';
}

document.addEventListener('keydown', e => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  if (e.code === 'Escape' && isExporting) { cancelRequested = true; if (recorder?.state === 'recording') recorder.stop(); }
});
window.addEventListener('beforeunload', () => { activeUrls.forEach(url => URL.revokeObjectURL(url)); activeUrls.clear(); });

timeline.addEventListener('input', () => { playingReel = false; elapsed = Number(timeline.value); applyAnimation(elapsed); updateTimeline(); });
playBtn.addEventListener('click', togglePlay);
loopBtn.addEventListener('click', () => { loopPreview = !loopPreview; syncLoopUI(); saveAutosave(); });
document.querySelector('#stopBtn').addEventListener('click', () => { playing = false; playingReel = false; reelIndex = 0; elapsed = 0; playBtn.textContent = '▶ Play'; applyAnimation(0); updateTimeline(); });
document.querySelector('#addShotBtn').addEventListener('click', () => { shots.push(getShotSnapshot()); saveAutosave(); renderShotList(); });
playShotsBtn.addEventListener('click', () => { if (!shots.length || isExporting) return; reelIndex = 0; playingReel = true; playing = true; playBtn.textContent = 'Ⅱ Pause'; applyShotSnapshot(shots[0], true); });
captionInput.addEventListener('input', e => { currentCaption = e.target.value.slice(0, 60); syncCaptionUI(); saveAutosave(); });
captionPosSelect.addEventListener('change', e => { captionPos = ['top', 'center', 'bottom'].includes(e.target.value) ? e.target.value : 'bottom'; syncCaptionUI(); saveAutosave(); });
transitionSelect.addEventListener('change', e => { transitionStyle = e.target.value === 'fade' ? 'fade' : 'cut'; syncCaptionUI(); saveAutosave(); });
exportResSelect.addEventListener('change', e => { setExportResolution(e.target.value); saveAutosave(); });
exportFpsSelect.addEventListener('change', e => { exportFps = Number(e.target.value) === 30 ? 30 : 24; saveAutosave(); });
bitrateSelect.addEventListener('change', e => { bitrateMode = e.target.value === 'high' ? 'high' : 'balanced'; saveAutosave(); });
document.querySelector('#animation').addEventListener('change', e => { currentAnimation = e.target.value; applyAnimation(elapsed); saveAutosave(); });
document.querySelector('#shirtColor').addEventListener('input', e => { materials.blue.color.set(e.target.value); saveAutosave(); });
document.querySelector('#pantsColor').addEventListener('input', e => { materials.green.color.set(e.target.value); saveAutosave(); });
document.querySelector('#skinColor').addEventListener('input', e => { materials.yellow.color.set(e.target.value); saveAutosave(); });
document.querySelector('#shoeColor').addEventListener('input', e => { materials.shoe.color.set(e.target.value); saveAutosave(); });
document.querySelector('#finishStyle').addEventListener('change', e => { finishStyle = e.target.value; applyFinish(finishStyle); saveAutosave(); });
document.querySelector('#exportFov').addEventListener('input', e => { exportFov = Number(e.target.value); exportCamera.fov = exportFov; exportCamera.updateProjectionMatrix(); document.querySelector('#exportFovValue').textContent = `${exportFov}°`; saveAutosave(); });
document.querySelector('#sunElevation').addEventListener('input', e => { sunElevation = Number(e.target.value); setSunElevation(sunElevation); document.querySelector('#sunElevationValue').textContent = `${sunElevation}°`; saveAutosave(); });
document.querySelector('#environment').addEventListener('change', e => { applyEnvironment(e.target.value); saveAutosave(); });
document.querySelector('#studBaseplateBtn').addEventListener('click', () => { setStuds(!studsOn); saveAutosave(); });
document.querySelector('#cameraMotion').addEventListener('change', e => { cameraMotion = e.target.value; updateExportCamera(elapsed); saveAutosave(); });
document.querySelector('#quality').addEventListener('change', e => { quality = Number(e.target.value); renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * quality, 1.5)); resize(); saveAutosave(); });
document.querySelector('#resetCamera').addEventListener('click', () => { window.__SPYDR_STORY_CAMERA_ACTIVE__ = false; camera.position.set(7, 6, 9); controls.target.set(0, 1.25, 0); controls.update(); });
document.querySelector('#cameraPreset').addEventListener('change', e => { window.__SPYDR_STORY_CAMERA_ACTIVE__ = false; currentCameraPreset = e.target.value; const presets = { threequarter: [7, 6, 9], front: [0, 3.1, 9], side: [9, 3.1, 0] }; camera.position.set(...presets[currentCameraPreset]); controls.target.set(basePosition.x, 1.25, basePosition.z); controls.update(); saveAutosave(); });
document.querySelector('#positionX').addEventListener('input', e => { basePosition.x = Number(e.target.value); document.querySelector('#positionXValue').textContent = basePosition.x.toFixed(1); applyAnimation(elapsed); saveAutosave(); });
document.querySelector('#positionZ').addEventListener('input', e => { basePosition.z = Number(e.target.value); document.querySelector('#positionZValue').textContent = basePosition.z.toFixed(1); applyAnimation(elapsed); saveAutosave(); });
document.querySelector('#characterScale').addEventListener('input', e => { characterScale = Number(e.target.value); character.scale.setScalar(characterScale); document.querySelector('#characterScaleValue').textContent = `${characterScale.toFixed(1)}×`; applyAnimation(elapsed); saveAutosave(); });
document.querySelector('#duration').addEventListener('change', e => { duration = Number(e.target.value); timeline.max = duration; if (elapsed > duration) elapsed = duration; updateTimeline(); saveAutosave(); });
document.querySelector('#addCharacter').addEventListener('click', () => { applyState({ environment: currentEnvironment, quality, exportRes: `${exportW}x${exportH}`, exportFps, bitrateMode, loopPreview, duration, shots }); saveAutosave(); });

function setStatus(message) { document.querySelector('#exportStatus').textContent = message; }
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob); activeUrls.add(url);
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => { URL.revokeObjectURL(url); activeUrls.delete(url); }, 5000);
}

document.querySelector('#snapPngBtn').addEventListener('click', () => {
  applyAnimation(elapsed); renderExportFrame();
  compositeCanvas.toBlob(blob => {
    if (!blob) return;
    downloadBlob(blob, `spydr-cover-${exportW}x${exportH}.png`);
    setStatus(`Saved cover PNG (${exportW}×${exportH}).`);
  }, 'image/png');
});

document.querySelector('#manifestBtn').addEventListener('click', () => {
  const items = shots.length ? shots : [getShotSnapshot()];
  const manifest = {
    engine: 'SPYDR-VIDEO-ENGINE',
    version: '0.9.0-dev',
    fps: exportFps,
    bitrateMbps: Number((getTargetBitrate() / 1000000).toFixed(1)),
    resolution: { width: exportW, height: exportH },
    totalDurationSec: items.reduce((sum, s) => sum + (Number(s.duration) || 6), 0),
    shots: items.map((s, i) => ({
      index: i + 1,
      file: shots.length ? `spydr-reel-9x16-shot-${String(i + 1).padStart(2, '0')}.webm` : 'spydr-reel-9x16.webm',
      durationSec: Number(s.duration) || 6,
      animation: s.animation,
      environment: s.environment,
      cameraMotion: s.cameraMotion,
      transitionStyle: s.transitionStyle || 'cut',
      caption: s.caption || '',
      captionPos: s.captionPos || 'bottom'
    }))
  };
  downloadBlob(new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }), 'spydr-reel-manifest.json');
  setStatus('Saved spydr-reel-manifest.json.');
});

document.querySelector('#saveProjectBtn').addEventListener('click', () => { downloadBlob(new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' }), 'spydr-project-v0.9.json'); setStatus('Project JSON saved.'); });
const projectFileInput = document.querySelector('#projectFileInput');
document.querySelector('#loadProjectBtn').addEventListener('click', () => projectFileInput.click());
projectFileInput.addEventListener('change', async e => { const file = e.target.files?.[0]; if (!file) return; try { applyState(JSON.parse(await file.text())); saveAutosave(); setStatus(`Loaded ${file.name}.`); } catch { setStatus('Invalid project JSON file.'); } projectFileInput.value = ''; });

function setExportLock(locked) {
  isExporting = locked; exportBtn.disabled = locked; exportShotsBtn.disabled = locked; cancelExportBtn.hidden = !locked;
  document.querySelectorAll('#animation,#duration,#cameraMotion,#environment,#captionInput,#captionPos,#exportRes,#exportFps,#bitrateMode,#transitionStyle').forEach(el => { el.disabled = locked; });
}

function recordSingleShot(shot, filename, labelPrefix = '') {
  return new Promise((resolve, reject) => {
    if (!compositeCanvas.captureStream || !window.MediaRecorder) { reject(new Error('Canvas recording unsupported')); return; }
    const stream = compositeCanvas.captureStream(exportFps);
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mime) { stream.getTracks().forEach(t => t.stop()); reject(new Error('WebM unsupported')); return; }
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: getTargetBitrate() });
    recorder = rec;
    rec.ondataavailable = e => { if (e.data.size && !cancelRequested) chunks.push(e.data); };
    rec.onerror = e => { stream.getTracks().forEach(t => t.stop()); reject(e.error || new Error('Recording failed')); };
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); recorder = null;
      if (cancelRequested || !chunks.length) { resolve(null); return; }
      const blob = new Blob(chunks, { type: 'video/webm' }); downloadBlob(blob, filename); resolve(blob);
    };
    applyShotSnapshot(shot, true); renderExportFrame(); rec.start(100);
    const start = performance.now();
    const step = now => {
      if (cancelRequested || rec.state !== 'recording') { if (rec.state === 'recording') rec.stop(); return; }
      elapsed = Math.min((now - start) / 1000, duration);
      applyAnimation(elapsed); renderExportFrame(); updateTimeline();
      const pct = Math.round((elapsed / Math.max(duration, 0.001)) * 100);
      setStatus(`${labelPrefix}Recording ${exportW}×${exportH} @ ${exportFps}fps · ${pct}%`);
      if (elapsed < duration) requestAnimationFrame(step); else rec.stop();
    };
    requestAnimationFrame(step);
  });
}

cancelExportBtn.addEventListener('click', () => { cancelRequested = true; if (recorder?.state === 'recording') recorder.stop(); });

exportBtn.addEventListener('click', async () => {
  if (isExporting) return;
  cancelRequested = false; playing = false; playingReel = false; playBtn.textContent = '▶ Play'; setExportLock(true);
  try {
    const blob = await recordSingleShot(getShotSnapshot(), 'spydr-reel-9x16.webm', 'Shot · ');
    setStatus(blob ? `Exported ${(blob.size / 1024 / 1024).toFixed(1)} MB WebM.` : 'Export cancelled.');
  } catch (err) { setStatus(`Export failed: ${err.message}`); } finally { setExportLock(false); }
});

exportShotsBtn.addEventListener('click', async () => {
  if (isExporting || !shots.length) return;
  cancelRequested = false; playing = false; playingReel = false; playBtn.textContent = '▶ Play'; setExportLock(true);
  const savedCurrent = getShotSnapshot();
  try {
    for (let i = 0; i < shots.length; i++) {
      if (cancelRequested) break;
      await recordSingleShot(shots[i], `spydr-reel-9x16-shot-${String(i + 1).padStart(2, '0')}.webm`, `Shot ${i + 1}/${shots.length} · `);
    }
    setStatus(cancelRequested ? 'Batch export cancelled.' : `Exported ${shots.length} shot WebM files.`);
  } catch (err) { setStatus(`Batch export failed: ${err.message}`); } finally { applyShotSnapshot(savedCurrent, true); setExportLock(false); }
});

setSunElevation(sunElevation);
try { const saved = localStorage.getItem(STORAGE_KEY); if (saved) applyState(JSON.parse(saved)); else { renderShotList(); applyAnimation(0); } } catch { renderShotList(); applyAnimation(0); }
updateTimeline();
