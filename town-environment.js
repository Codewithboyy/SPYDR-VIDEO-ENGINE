// Shared procedural town environment used by the editor and standalone Story Renderer.
// Geometry/material layout is ported directly from app.js to keep the same SPYDR look.
export function createSpydrTownEnvironment(THREE, scene) {
const town = new THREE.Group();
scene.add(town);

// Track emissive building materials and lamp lights so sunset/night presets illuminate the town.
const townWindowMats = [];
const townLampLights = [];
const townHeadlightMats = [];

// Road running behind the character: asphalt strip + cross-street intersection +
// raised sidewalks + crosswalks + dashed center lines.
const roadMat = new THREE.MeshStandardMaterial({ color: '#30343c', roughness: 0.95 });
const road = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.03, 72), roadMat);
road.position.set(0, 0.001, -24);
road.receiveShadow = true;
town.add(road);

const crossRoadZ = -18;
const crossRoad = new THREE.Mesh(new THREE.BoxGeometry(64, 0.029, 5.4), roadMat);
crossRoad.position.set(0, 0.0005, crossRoadZ);
crossRoad.receiveShadow = true;
town.add(crossRoad);

const curbMat = new THREE.MeshStandardMaterial({ color: '#9aa0ab', roughness: 0.9 });
for (const side of [-1, 1]) {
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 72), curbMat);
  sidewalk.position.set(side * 3.85, 0.03, -24);
  sidewalk.castShadow = true; sidewalk.receiveShadow = true;
  town.add(sidewalk);

  const crossWalkEdge = new THREE.Mesh(new THREE.BoxGeometry(27, 0.09, 1.35), curbMat);
  crossWalkEdge.position.set(side * 17.5, 0.03, crossRoadZ + 3.35);
  crossWalkEdge.castShadow = true; crossWalkEdge.receiveShadow = true;
  town.add(crossWalkEdge);

  const crossWalkEdgeFar = new THREE.Mesh(new THREE.BoxGeometry(27, 0.09, 1.35), curbMat);
  crossWalkEdgeFar.position.set(side * 17.5, 0.03, crossRoadZ - 3.35);
  crossWalkEdgeFar.castShadow = true; crossWalkEdgeFar.receiveShadow = true;
  town.add(crossWalkEdgeFar);
}
const lineMat = new THREE.MeshBasicMaterial({ color: '#f5e49a' });
for (let i = 0; i < 24; i++) {
  const z = -2 - i * 2.85;
  if (Math.abs(z - crossRoadZ) < 3.4) continue;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.001, 1.35), lineMat);
  dash.position.set(0, 0.018, z);
  town.add(dash);
}
for (let x = -28; x <= 28; x += 2.9) {
  if (Math.abs(x) < 4.2) continue;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.001, 0.16), lineMat);
  dash.position.set(x, 0.018, crossRoadZ);
  town.add(dash);
}
// Zebra crosswalk stripes around the intersection.
const crosswalkMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' });
for (let i = -3; i <= 3; i++) {
  const stripeNear = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.001, 1.3), crosswalkMat);
  stripeNear.position.set(i * 0.78, 0.019, crossRoadZ + 3.1);
  const stripeFar = stripeNear.clone();
  stripeFar.position.z = crossRoadZ - 3.1;
  town.add(stripeNear, stripeFar);

  const stripeLeft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.001, 0.42), crosswalkMat);
  stripeLeft.position.set(-3.45, 0.019, crossRoadZ + i * 0.68);
  const stripeRight = stripeLeft.clone();
  stripeRight.position.x = 3.45;
  town.add(stripeLeft, stripeRight);
}

// Buildings: a varied low-poly block each with a roof cap, a lit window grid,
// optional pitched roof or striped awning, and a door.
const buildingColors = ['#d6a46f', '#8ba5c7', '#c47d72', '#d5c58d', '#94b59c', '#b799c9', '#df9b7a', '#7fa8b8', '#c8b28d', '#a292bd'];
const roofColors = ['#7a5230', '#44546e', '#6e2f28', '#8a7a3e', '#2f5c43', '#4e3a63', '#8c3c2a', '#2e4e63', '#6b5b3c', '#493c66'];
const windowMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 0.6, roughness: 0.4 });
townWindowMats.push(windowMat);
const doorMat = new THREE.MeshStandardMaterial({ color: '#3f2d20', roughness: 0.7 });

function buildBuilding(width, height, depth, wallColor, roofColor, opts = {}) {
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
  townWindowMats.push(glassMat);

  if (opts.pitched) {
    const pitchH = opts.pitchHeight || 1.35;
    const gable = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(width, depth) * 0.72, pitchH, 4),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.82 })
    );
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
    gable.position.y = height + pitchH / 2 + 0.18;
    gable.castShadow = true; gable.receiveShadow = true;
    group.add(gable);
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.9, 0.42),
      new THREE.MeshStandardMaterial({ color: '#7c4d3e', roughness: 0.92 })
    );
    chimney.position.set(width * 0.24, height + pitchH * 0.55 + 0.18, -depth * 0.16);
    chimney.castShadow = true;
    group.add(chimney);
  }

  if (opts.awningColor) {
    const stripeCount = 6;
    const awningW = width * 0.78;
    const segW = awningW / stripeCount;
    for (let s = 0; s < stripeCount; s++) {
      const matA = new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? opts.awningColor : '#f8fafc', roughness: 0.75 });
      const slat = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.08, 0.95), matA);
      slat.position.set(-awningW / 2 + segW * (s + 0.5), 1.98, depth / 2 + 0.42);
      slat.rotation.x = 0.28;
      slat.castShadow = true;
      group.add(slat);
    }
  }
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

// Main avenue buildings (varied heights, pitched roofs, Corner Café awning).
const buildingSpecs = [
  { side: -1, z: -8.5, w: 4.5, h: 5.4, d: 3.6, color: 0, roof: 0, awningColor: '#c93c3c' }, // Corner Café
  { side: 1, z: -8.5, w: 4.8, h: 6.4, d: 3.8, color: 1, roof: 1, pitched: true },
  { side: -1, z: -27.5, w: 4.6, h: 6.8, d: 3.8, color: 2, roof: 2 },
  { side: 1, z: -27.5, w: 5.0, h: 5.6, d: 3.9, color: 3, roof: 3, awningColor: '#2563eb' },
  { side: -1, z: -36.5, w: 4.8, h: 7.4, d: 3.8, color: 4, roof: 4 },
  { side: 1, z: -36.5, w: 4.5, h: 6.9, d: 3.6, color: 5, roof: 5, pitched: true },
  // Cross-street buildings extending the neighborhood left & right
  { side: -1, x: -16.5, z: -24.5, w: 4.6, h: 5.2, d: 3.6, color: 6, roof: 6, pitched: true, rotY: 0 },
  { side: 1, x: 16.5, z: -24.5, w: 5.0, h: 6.1, d: 3.8, color: 7, roof: 7, rotY: 0 },
  { side: -1, x: -16.5, z: -11.5, w: 4.4, h: 4.8, d: 3.5, color: 8, roof: 8, pitched: true, rotY: Math.PI },
  { side: 1, x: 16.5, z: -11.5, w: 4.8, h: 5.5, d: 3.7, color: 9, roof: 9, rotY: Math.PI },
];
buildingSpecs.forEach((spec) => {
  const b = buildBuilding(spec.w, spec.h, spec.d, buildingColors[spec.color], roofColors[spec.roof], {
    pitched: Boolean(spec.pitched),
    awningColor: spec.awningColor || null,
  });
  b.userData.spydrOcclusionTarget = true;
  if (typeof spec.x === 'number') {
    b.position.set(spec.x, 0, spec.z);
    b.rotation.y = spec.rotY ?? 0;
  } else {
    b.position.set(spec.side * (6.2 + spec.d * 0.5), 0, spec.z);
    b.rotation.y = spec.side === 1 ? -Math.PI / 2 : Math.PI / 2;
  }
  town.add(b);
});

// Clock Tower / Town Hall landmark anchoring the back-center vertical Reel vista.
const clockTower = new THREE.Group();
clockTower.name = 'spydr-clock-tower';
const towerWallMat = new THREE.MeshStandardMaterial({ color: '#e2d7c5', roughness: 0.86 });
const towerTrimMat = new THREE.MeshStandardMaterial({ color: '#695343', roughness: 0.82 });
const towerRoofMat = new THREE.MeshStandardMaterial({ color: '#2b4764', roughness: 0.72 });
const towerBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.6, 4.6), towerWallMat);
towerBase.position.y = 2.3; towerBase.castShadow = true; towerBase.receiveShadow = true;
const towerMid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 8.8, 3.2), towerWallMat);
towerMid.position.y = 7.4; towerMid.castShadow = true; towerMid.receiveShadow = true;
const towerCornice = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.35, 3.65), towerTrimMat);
towerCornice.position.y = 11.8;
const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(2.35, 4.2, 4), towerRoofMat);
towerSpire.rotation.y = Math.PI / 4; towerSpire.position.y = 14.0; towerSpire.castShadow = true;
const spireFinial = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8),
  new THREE.MeshStandardMaterial({ color: '#f5c542', metalness: 0.7, roughness: 0.25 }));
spireFinial.position.y = 16.2;
const clockFaceCanvas = document.createElement('canvas');
clockFaceCanvas.width = 256; clockFaceCanvas.height = 256;
const cCtx = clockFaceCanvas.getContext('2d');
cCtx.fillStyle = '#fff9e6'; cCtx.beginPath(); cCtx.arc(128, 128, 118, 0, Math.PI * 2); cCtx.fill();
cCtx.strokeStyle = '#334155'; cCtx.lineWidth = 10; cCtx.stroke();
for (let h = 0; h < 12; h++) {
  const a = (h / 12) * Math.PI * 2;
  cCtx.beginPath(); cCtx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
  cCtx.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); cCtx.stroke();
}
cCtx.strokeStyle = '#1e293b'; cCtx.lineWidth = 10; cCtx.lineCap = 'round';
cCtx.beginPath(); cCtx.moveTo(128, 128); cCtx.lineTo(128, 66); cCtx.stroke();
cCtx.lineWidth = 7;
cCtx.beginPath(); cCtx.moveTo(128, 128); cCtx.lineTo(176, 148); cCtx.stroke();
const clockFaceTex = new THREE.CanvasTexture(clockFaceCanvas);
clockFaceTex.colorSpace = THREE.SRGBColorSpace;
const clockFaceMat = new THREE.MeshStandardMaterial({
  map: clockFaceTex, emissive: '#fde68a', emissiveMap: clockFaceTex, emissiveIntensity: 0.35, roughness: 0.4
});
townWindowMats.push(clockFaceMat);
const clockFaceMesh = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), clockFaceMat);
clockFaceMesh.position.set(0, 9.6, 1.62);
clockTower.add(towerBase, towerMid, towerCornice, towerSpire, spireFinial, clockFaceMesh);
clockTower.position.set(0, 0, -48);
town.add(clockTower);

// Distant low-poly skyline silhouettes for depth behind the town.
const skylineMat = new THREE.MeshStandardMaterial({ color: '#5c728a', roughness: 0.96, metalness: 0.02 });
const skylineSpots = [
  [-26, -54, 6, 14, 5], [-18, -56, 7, 19, 5], [-10, -58, 6.5, 16, 5],
  [10, -58, 6, 18, 5], [18, -56, 7.5, 22, 5], [27, -54, 6, 15, 5],
  [-32, -46, 5.5, 12, 5], [32, -46, 5.5, 13, 5],
];
for (const [sx, sz, sw, sh, sd] of skylineSpots) {
  const skyB = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), skylineMat);
  skyB.position.set(sx, sh / 2, sz);
  town.add(skyB);
}

// Corner Café outdoor umbrella table right next to the sidewalk.
const patio = new THREE.Group();
const patioTableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.07, 14),
  new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.6 }));
patioTableTop.position.y = 0.72; patioTableTop.castShadow = true;
const patioPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8),
  new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.4, roughness: 0.5 }));
patioPole.position.y = 1.05;
const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.45, 8),
  new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.78 }));
umbrella.position.y = 2.15; umbrella.castShadow = true;
patio.add(patioTableTop, patioPole, umbrella);
for (const cs of [-0.72, 0.72]) {
  const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.42, 10),
    new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.85 }));
  stool.position.set(cs, 0.21, 0); stool.castShadow = true;
  patio.add(stool);
}
patio.position.set(-5.15, 0, -6.2);
town.add(patio);

// Town Park Plaza with animated stone fountain & wooden park benches.
const parkPlaza = new THREE.Group();
parkPlaza.name = 'spydr-park-plaza';
const plazaPad = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.95, 0.08, 20),
  new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.92 }));
plazaPad.position.y = 0.015; plazaPad.receiveShadow = true;
parkPlaza.add(plazaPad);
const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.05, 0.42, 16),
  new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }));
basin.position.y = 0.25; basin.castShadow = true; basin.receiveShadow = true;
const waterMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.25, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.88 });
const water = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.12, 16), waterMat);
water.position.y = 0.43;
const fountainColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.95, 12),
  new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 }));
fountainColumn.position.y = 0.72; fountainColumn.castShadow = true;
const fountainSpray = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.05, 8, 16),
  new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: 0.4, transparent: true, opacity: 0.8 }));
fountainSpray.rotation.x = Math.PI / 2;
fountainSpray.position.y = 1.24;
parkPlaza.add(basin, water, fountainColumn, fountainSpray);
for (const side of [-1, 1]) {
  const bench = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.42),
    new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.88 }));
  seat.position.y = 0.42; seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 0.07),
    new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.88 }));
  back.position.set(0, 0.66, -0.18); back.castShadow = true;
  for (const lx of [-0.48, 0.48]) {
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.36),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }));
    legB.position.set(lx, 0.21, 0);
    bench.add(legB);
  }
  bench.add(seat, back);
  bench.position.set(side * 2.15, 0, 0.1);
  bench.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
  parkPlaza.add(bench);
}
parkPlaza.position.set(7.6, 0, -2.5);
town.add(parkPlaza);

// Street props: traffic light at the intersection, red fire hydrant, blue mailbox.
const trafficLight = new THREE.Group();
const tlPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.2, 8),
  new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.4, roughness: 0.5 }));
tlPole.position.y = 1.6; tlPole.castShadow = true;
const tlBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.28),
  new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 }));
tlBox.position.y = 3.1; tlBox.castShadow = true;
const tlRed = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.25 }));
const tlYel = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.25 }));
const tlGrn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.4 }));
tlRed.position.set(0, 3.35, 0.14); tlYel.position.set(0, 3.1, 0.14); tlGrn.position.set(0, 2.85, 0.14);
trafficLight.add(tlPole, tlBox, tlRed, tlYel, tlGrn);
trafficLight.position.set(3.9, 0, crossRoadZ + 3.6);
town.add(trafficLight);

const hydrant = new THREE.Group();
const hBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.58, 10),
  new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45, metalness: 0.15 }));
hBody.position.y = 0.29; hBody.castShadow = true;
const hCap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8),
  new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 }));
hCap.position.y = 0.58;
const hNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8),
  new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.55, roughness: 0.35 }));
hNozzle.rotation.z = Math.PI / 2; hNozzle.position.y = 0.4;
hydrant.add(hBody, hCap, hNozzle);
hydrant.position.set(-3.35, 0, -4.4);
town.add(hydrant);

const mailbox = new THREE.Group();
const mbBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.42),
  new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.42, metalness: 0.2 }));
mbBody.position.y = 0.52; mbBody.castShadow = true;
const mbTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.42, 12),
  new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.42, metalness: 0.2 }));
mbTop.rotation.x = Math.PI / 2; mbTop.position.y = 0.88;
mailbox.add(mbBody, mbTop);
mailbox.position.set(3.95, 0, -5.2);
town.add(mailbox);

// Animated stylized low-poly car cruising along the cross-street.
const townCar = new THREE.Group();
townCar.name = 'spydr-town-car';
const carBodyMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.38, metalness: 0.28 });
const carGlassMat = new THREE.MeshStandardMaterial({ color: '#93c5fd', roughness: 0.2, metalness: 0.4 });
const carBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.35), carBodyMat);
carBody.position.y = 0.48; carBody.castShadow = true;
const carCabin = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 1.18), carGlassMat);
carCabin.position.set(-0.1, 0.96, 0); carCabin.castShadow = true;
const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 });
const carWheels = [];
for (const [wx, wz] of [[-0.82, 0.68], [0.82, 0.68], [-0.82, -0.68], [0.82, -0.68]]) {
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12), wheelMat);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(wx, 0.26, wz);
  wheel.castShadow = true;
  townCar.add(wheel);
  carWheels.push(wheel);
}
const headlightMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 0.5 });
townHeadlightMats.push(headlightMat);
for (const hz of [-0.42, 0.42]) {
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.24), headlightMat);
  hl.position.set(1.31, 0.52, hz);
  townCar.add(hl);
}
townCar.add(carBody, carCabin);
townCar.position.set(-14, 0, crossRoadZ - 1.25);
town.add(townCar);

// Drifting puffy low-poly clouds.
const townClouds = new THREE.Group();
townClouds.name = 'spydr-clouds';
const cloudMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.95, metalness: 0 });
for (let i = 0; i < 6; i++) {
  const cloud = new THREE.Group();
  for (const [cx, cy, cz, cr] of [[0, 0, 0, 1.3], [-1.1, -0.15, 0.1, 0.95], [1.15, -0.2, -0.1, 1.0], [0.3, 0.35, -0.15, 0.85]]) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), cloudMat);
    puff.position.set(cx, cy, cz);
    puff.scale.set(1.25, 0.72, 0.9);
    cloud.add(puff);
  }
  cloud.position.set(-22 + i * 9, 14 + (i % 3) * 2.8, -28 - (i % 2) * 14);
  cloud.userData.speed = 0.35 + (i % 3) * 0.18;
  townClouds.add(cloud);
}
town.add(townClouds);

// Streetlamps along the main sidewalk and intersection.
const poleMat = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.6, metalness: 0.3 });
const lampGlassMat = new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe9a8', emissiveIntensity: 1.1 });
townWindowMats.push(lampGlassMat);
for (const [x, z] of [[-3.1, -1.5], [3.1, -3.9], [-3.1, -9.8], [3.1, -12.6], [-3.1, -24.5], [3.1, -29.0]]) {
  const lamp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), poleMat);
  pole.position.y = 1.2; pole.castShadow = true;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.05), poleMat);
  arm.position.set(x > 0 ? -0.2 : 0.2, 2.35, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), lampGlassMat);
  bulb.position.set(x > 0 ? -0.4 : 0.4, 2.3, 0);
  const glow = new THREE.PointLight('#ffe9a8', 0.9, 5.2, 2);
  glow.position.copy(bulb.position);
  townLampLights.push(glow);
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
        if (Math.abs(z - crossRoadZ) < 4.5) z += z < crossRoadZ ? -5.0 : 5.0;
      } else {
        const side = random() < 0.5 ? -1 : 1;
        x = side * (5.2 + random() * 6.5);
        z = 5 + random() * 12;
      }
      if (Math.hypot(x - 7.6, z + 2.5) < 3.2) x += 3.5;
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

  // Colorful instanced flower patches around the park plaza & sidewalks.
  const flowerGeo = new THREE.DodecahedronGeometry(0.06, 0);
  const flowerColors = ['#facc15', '#fb7185', '#c084fc', '#fb923c'];
  for (let fc = 0; fc < flowerColors.length; fc++) {
    const fCount = 24;
    const fMat = new THREE.MeshStandardMaterial({ color: flowerColors[fc], roughness: 0.75 });
    const flowers = new THREE.InstancedMesh(flowerGeo, fMat, fCount);
    flowers.name = `Flower blossoms ${fc + 1}`;
    for (let i = 0; i < fCount; i++) {
      const aroundPark = i < 12;
      let fx, fz;
      if (aroundPark) {
        const a = random() * Math.PI * 2;
        const r = 3.0 + random() * 2.2;
        fx = 7.6 + Math.cos(a) * r;
        fz = -2.5 + Math.sin(a) * r;
      } else {
        const side = random() < 0.5 ? -1 : 1;
        fx = side * (4.8 + random() * 3.8);
        fz = -14 + random() * 16;
      }
      const fs = 0.75 + random() * 0.65;
      dummy.position.set(fx, 0.08 * fs, fz);
      dummy.rotation.set(random(), random() * Math.PI, random());
      dummy.scale.setScalar(fs);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
    }
    flowers.instanceMatrix.needsUpdate = true;
    naturalDetails.add(flowers);
  }
}

buildNaturalDetails();

// Lightweight weather particle system: clear, rain, snow, fireflies.
const WEATHER_COUNT = 260;
const weatherPositions = new Float32Array(WEATHER_COUNT * 3);
const weatherVelocities = new Float32Array(WEATHER_COUNT);
for (let i = 0; i < WEATHER_COUNT; i++) {
  weatherPositions[i * 3] = (Math.random() - 0.5) * 26;
  weatherPositions[i * 3 + 1] = Math.random() * 12 + 0.3;
  weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 28 - 4;
  weatherVelocities[i] = 0.7 + Math.random() * 0.6;
}
const weatherGeo = new THREE.BufferGeometry();
weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPositions, 3));
const particleCanvas = document.createElement('canvas');
particleCanvas.width = 64; particleCanvas.height = 64;
const pCtx = particleCanvas.getContext('2d');
const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
pGrad.addColorStop(0, 'rgba(255,255,255,1)');
pGrad.addColorStop(0.4, 'rgba(255,255,255,0.85)');
pGrad.addColorStop(1, 'rgba(255,255,255,0)');
pCtx.fillStyle = pGrad;
pCtx.fillRect(0, 0, 64, 64);
const weatherTex = new THREE.CanvasTexture(particleCanvas);
const weatherMat = new THREE.PointsMaterial({ color: '#bae6fd', map: weatherTex, size: 0.22, transparent: true, opacity: 0.85, alphaTest: 0.01, depthWrite: false });
const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
weatherPoints.name = 'spydr-weather';
weatherPoints.visible = false;
scene.add(weatherPoints);
let weatherMode = 'clear';
let livingTown = true;

function applyWeather(mode) {
  weatherMode = ['clear', 'rain', 'snow', 'fireflies'].includes(mode) ? mode : 'clear';
  weatherPoints.visible = weatherMode !== 'clear';
  if (weatherMode === 'rain') {
    weatherMat.color.set('#bae6fd'); weatherMat.size = 0.12; weatherMat.opacity = 0.72;
  } else if (weatherMode === 'snow') {
    weatherMat.color.set('#f8fafc'); weatherMat.size = 0.18; weatherMat.opacity = 0.9;
  } else if (weatherMode === 'fireflies') {
    weatherMat.color.set('#fde047'); weatherMat.size = 0.24; weatherMat.opacity = 0.85;
  }
}

function updateLivingWorld(t, dt) {
  if (livingTown && town.visible) {
    // Car cruises along cross-street and wraps smoothly.
    townCar.position.x += dt * 4.2;
    if (townCar.position.x > 26) townCar.position.x = -26;
    carWheels.forEach((w) => { w.rotation.y -= dt * 10; });

    // Fountain spray shimmer & pulse.
    fountainSpray.scale.setScalar(0.92 + Math.sin(t * 4.5) * 0.14);
    fountainSpray.position.y = 1.2 + Math.sin(t * 5.2) * 0.05;

    // Gentle cloud drift.
    townClouds.children.forEach((c) => {
      c.position.x += dt * (c.userData.speed || 0.4);
      if (c.position.x > 34) c.position.x = -34;
    });
  }

  if (weatherMode !== 'clear') {
    const pos = weatherGeo.attributes.position.array;
    for (let i = 0; i < WEATHER_COUNT; i++) {
      const idx = i * 3;
      const v = weatherVelocities[i];
      if (weatherMode === 'rain') {
        pos[idx + 1] -= dt * 11 * v;
        pos[idx] += dt * 0.6;
        if (pos[idx + 1] < 0) {
          pos[idx + 1] = 12 + Math.random() * 2;
          pos[idx] = (Math.random() - 0.5) * 26;
        }
      } else if (weatherMode === 'snow') {
        pos[idx + 1] -= dt * 1.6 * v;
        pos[idx] += Math.sin(t * 1.3 + i) * dt * 0.45;
        if (pos[idx + 1] < 0) {
          pos[idx + 1] = 11 + Math.random() * 2;
          pos[idx] = (Math.random() - 0.5) * 26;
        }
      } else if (weatherMode === 'fireflies') {
        pos[idx] += Math.sin(t * 1.1 + i * 0.7) * dt * 0.45;
        pos[idx + 1] = 1.0 + Math.abs(Math.sin(t * 0.65 + i * 0.9)) * 3.8;
        pos[idx + 2] += Math.cos(t * 0.9 + i * 0.5) * dt * 0.35;
      }
    }
    weatherGeo.attributes.position.needsUpdate = true;
  }
}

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


  return town;
}
