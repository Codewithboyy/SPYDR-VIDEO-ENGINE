import * as THREE from 'three';

function parseColor(val, fallback = 0xffffff) {
  if (!val) return new THREE.Color(fallback);
  try {
    return new THREE.Color(val);
  } catch {
    return new THREE.Color(fallback);
  }
}

function finishToPbr(finish, fallbackRough = 0.6, fallbackMetal = 0.05) {
  const mode = String(finish || '').toLowerCase();
  if (mode === 'metallic' || mode === 'metal') return { roughness: 0.25, metalness: 0.85 };
  if (mode === 'glossy' || mode === 'shiny') return { roughness: 0.15, metalness: 0.2 };
  if (mode === 'matte') return { roughness: 0.92, metalness: 0.0 };
  if (mode === 'plastic') return { roughness: 0.42, metalness: 0.05 };
  return { roughness: fallbackRough, metalness: fallbackMetal };
}

function buildWeather(mode, intensity) {
  const amount = THREE.MathUtils.clamp(Number(intensity) || 0.4, 0, 1);
  const isSnow = mode === 'snow';
  const count = Math.round((isSnow ? 500 : 900) * Math.max(0.1, amount));
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const drift = new Float32Array(count);
  const spanXZ = 16;
  const spanY = 14;
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spanXZ * 2;
    positions[i * 3 + 1] = Math.random() * spanY;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spanXZ * 2;
    speeds[i] = isSnow ? 0.6 + Math.random() * 0.8 : 7 + Math.random() * 4;
    drift[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: isSnow ? 0xffffff : 0x9fc3ff,
    size: isSnow ? 0.12 : 0.05,
    transparent: true,
    opacity: isSnow ? 0.85 : 0.55,
    depthWrite: false,
  });
  if (!isSnow) {
    // Stretch rain into short streaks by rendering as thin vertical lines instead of dots.
    mat.size = 0.035;
  }
  const points = new THREE.Points(geo, mat);
  points.name = 'spydr-weather';
  points.renderOrder = 10;
  return { points, geo, mat, positions, speeds, drift, isSnow, spanXZ, spanY };
}

function updateWeather(weather, dt) {
  if (!weather) return;
  const { positions, speeds, drift, isSnow, spanXZ, spanY } = weather;
  const count = speeds.length;
  for (let i = 0; i < count; i++) {
    positions[i * 3 + 1] -= speeds[i] * dt;
    if (isSnow) {
      drift[i] += dt * 1.2;
      positions[i * 3] += Math.sin(drift[i]) * 0.15 * dt;
    }
    if (positions[i * 3 + 1] < 0) {
      positions[i * 3 + 1] = spanY;
      positions[i * 3] = (Math.random() - 0.5) * spanXZ * 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spanXZ * 2;
    }
  }
  weather.geo.attributes.position.needsUpdate = true;
}

function createFaceTexture(expression = 'smile') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.scale(2, 2);

  let mode = String(expression || 'smile').toLowerCase();
  if (mode === 'happy') mode = 'smile';
  if (mode === 'surprised') mode = 'shocked';
  if (mode === 'neutral') mode = 'serious';

  if (mode === 'none') {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  ctx.strokeStyle = '#263449';
  ctx.fillStyle = '#263449';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';

  const eyeRadius = mode === 'shocked' ? 19 : 15;

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(86, 106, eyeRadius + 2, eyeRadius + 5, 0, 0, Math.PI * 2);
  ctx.ellipse(170, 106, eyeRadius + 2, eyeRadius + 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#263449';
  ctx.beginPath();
  ctx.arc(88, 107, eyeRadius * 0.68, 0, Math.PI * 2);
  ctx.arc(172, 107, eyeRadius * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(89, 108, eyeRadius * 0.42, 0, Math.PI * 2);
  ctx.arc(173, 108, eyeRadius * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(94, 99, 4.5, 0, Math.PI * 2);
  ctx.arc(178, 99, 4.5, 0, Math.PI * 2);
  ctx.fill();

  if (mode === 'angry') {
    ctx.beginPath();
    ctx.moveTo(62, 74);
    ctx.lineTo(114, 92);
    ctx.moveTo(194, 74);
    ctx.lineTo(142, 92);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(128, 198, 34, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (mode === 'shocked') {
    ctx.beginPath();
    ctx.arc(128, 178, 24, 0, Math.PI * 2);
    ctx.stroke();
  } else if (mode === 'sad') {
    ctx.beginPath();
    ctx.arc(128, 220, 42, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
  } else if (mode === 'serious') {
    ctx.beginPath();
    ctx.moveTo(92, 176);
    ctx.lineTo(164, 176);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(128, 156, 42, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(225, 105, 100, 0.16)';
  ctx.beginPath(); ctx.ellipse(42, 160, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(214, 160, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(112, 67, 47, 0.72)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(128, 130); ctx.quadraticCurveTo(121, 143, 130, 146); ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

function createStoryFabricMaps(){const n=64,h=new Float32Array(n*n),normal=new Uint8Array(n*n*4),rough=new Uint8Array(n*n*4),ao=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,v=Math.sin(x*1.91)*.34+Math.cos(y*2.17)*.28+Math.sin((x+y)*.73)*.22;h[i]=v;const p=i*4,r=176+v*36,a=228+v*14;rough[p]=rough[p+1]=rough[p+2]=r;rough[p+3]=255;ao[p]=ao[p+1]=ao[p+2]=a;ao[p+3]=255;}for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,dx=h[y*n+(x+1)%n]-h[y*n+(x+n-1)%n],dy=h[((y+1)%n)*n+x]-h[((y+n-1)%n)*n+x];let nx=-dx*1.5,ny=-dy*1.5;const inv=1/Math.sqrt(nx*nx+ny*ny+1);nx*=inv;ny*=inv;const p=i*4;normal[p]=(nx*.5+.5)*255;normal[p+1]=(ny*.5+.5)*255;normal[p+2]=(inv*.5+.5)*255;normal[p+3]=255;}const make=data=>{const t=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;};return{normalMap:make(normal),roughnessMap:make(rough),aoMap:make(ao)};}
const storyFabricMaps=createStoryFabricMaps();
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
function makeFabricMat(color,finish='matte'){const p=finishToPbr(finish,.68,.02);return new THREE.MeshStandardMaterial({color:parseColor(color,0xffffff),roughness:p.roughness,metalness:p.metalness,normalMap:storyFabricMaps.normalMap,normalScale:new THREE.Vector2(.2,.2),roughnessMap:storyFabricMaps.roughnessMap,aoMap:storyFabricMaps.aoMap,aoMapIntensity:.4});}

function makeMat(colorHex, finish, fallbackRough = 0.6, fallbackMetal = 0.05) {
  const pbr = finishToPbr(finish, fallbackRough, fallbackMetal);
  return new THREE.MeshPhysicalMaterial({color:parseColor(colorHex,0xffffff),roughness:pbr.roughness,metalness:pbr.metalness,sheen:.08,sheenRoughness:.78,clearcoat:.04,clearcoatRoughness:.62});
}

function normalizeActorSpec(actorSpec = {}) {
  const v1 = actorSpec.colors || {};
  const body = actorSpec.body || {};
  const parts = body.parts || {};
  const props = body.proportions || {};
  const accessories = body.accessories || {};

  const skin = parts.head || v1.skin || '#FFD34E';
  return {
    finish: body.finish || actorSpec.finish || 'plastic',
    face: body.expression || body.face || actorSpec.expression || actorSpec.face || 'smile',
    proportions: {
      headScale: Number(props.headScale ?? 1),
      torsoScale: Number(props.torsoScale ?? 1),
      armScale: Number(props.armScale ?? 1),
      legScale: Number(props.legScale ?? 1),
    },
    parts: {
      head: skin,
      torso: parts.torso || v1.shirt || '#2878D0',
      leftArm: parts.leftArm || v1.skin || skin,
      rightArm: parts.rightArm || v1.skin || skin,
      leftLeg: parts.leftLeg || v1.pants || '#39A852',
      rightLeg: parts.rightLeg || v1.pants || '#39A852',
      leftShoe: parts.leftShoe || v1.shoe || '#252525',
      rightShoe: parts.rightShoe || v1.shoe || '#252525',
    },
    accessories,
  };
}


function buildDogRig(actorSpec = {}) {
  const bodySpec = actorSpec.body || {};
  const colors = actorSpec.colors || {};
  const parts = bodySpec.parts || {};
  const coatColor = parts.head || parts.torso || bodySpec.coatColor || colors.skin || '#D99A42';
  const darkColor = bodySpec.darkColor || '#70421F';
  const coatMat = makeMat(coatColor, 'matte', 0.88, 0.01);
  const darkMat = makeMat(darkColor, 'matte', 0.9, 0.01);
  const noseMat = makeMat('#211711', 'glossy', 0.28, 0.02);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#17120f', roughness: 0.28 });
  const root = new THREE.Group();
  root.name = 'spydr-dog-root';
  const body = new THREE.Group();
  root.add(body);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 14), coatMat);
  torso.name = 'dog-body';
  torso.scale.set(1.0, 0.78, 1.48);
  torso.position.set(0, 0.58, -0.02);
  torso.castShadow = true; torso.receiveShadow = true;
  body.add(torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), coatMat);
  chest.scale.set(0.9, 1.05, 0.8);
  chest.position.set(0, 0.58, 0.38);
  body.add(chest);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.83, 0.52);
  body.add(headPivot);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), coatMat);
  head.scale.set(0.94, 0.92, 1.02);
  head.castShadow = true; headPivot.add(head);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), darkMat);
  muzzle.scale.set(0.9, 0.68, 1.15);
  muzzle.position.set(0, -0.11, 0.29);
  headPivot.add(muzzle);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), noseMat);
  nose.position.set(0, -0.075, 0.45);
  headPivot.add(nose);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeMat);
    eye.position.set(side * 0.19, 0.07, 0.27);
    headPivot.add(eye);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), darkMat);
    ear.scale.set(0.62, 1.35, 0.48);
    ear.position.set(side * 0.245, 0.27, -0.015);
    ear.rotation.z = side * -0.28;
    headPivot.add(ear);
  }

  const legPivots = [];
  for (const x of [-0.29, 0.29]) {
    for (const z of [-0.43, 0.39]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.48, z);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.34, 5, 10), coatMat);
      upper.position.y = -0.19;
      upper.castShadow = true;
      pivot.add(upper);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), darkMat);
      paw.scale.set(1.0, 0.62, 1.25);
      paw.position.set(0, -0.43, 0.055);
      pivot.add(paw);
      body.add(pivot);
      legPivots.push(pivot);
    }
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.72, -0.62);
  body.add(tailPivot);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.12, -0.19),
    new THREE.Vector3(0, 0.30, -0.34),
    new THREE.Vector3(0, 0.28, -0.48)
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.075, 8, false), coatMat);
  tail.castShadow = true;
  tailPivot.add(tail);

  root.userData.parts = { isDog: true, body, headPivot, legPivots, tailPivot };
  root.userData.defaultFace = 'smile';
  root.userData.activeFace = 'smile';
  return root;
}

function buildBodyRig(actorSpec = {}) {
  const spec = normalizeActorSpec(actorSpec);
  const { parts, finish, face, proportions, accessories } = spec;

  const headMat=new THREE.MeshPhysicalMaterial({color:parseColor(parts.head,0xffffff),roughness:.48,sheen:.16,sheenColor:new THREE.Color('#ffd7bd'),sheenRoughness:.72,clearcoat:.06});
  const torsoMat=makeFabricMat(parts.torso,finish);
  const leftArmMat = makeMat(parts.leftArm, finish);
  const rightArmMat = makeMat(parts.rightArm, finish);
  const leftLegMat=makeFabricMat(parts.leftLeg,finish);
  const rightLegMat=makeFabricMat(parts.rightLeg,finish);
  const leftShoeMat = makeMat(parts.leftShoe, 'matte', 0.85, 0.05);
  const rightShoeMat = makeMat(parts.rightShoe, 'matte', 0.85, 0.05);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const torso=new THREE.Mesh(beveledBox(.9*proportions.torsoScale,1*proportions.torsoScale,.52*proportions.torsoScale,.12),torsoMat);
  torso.name='torso';torso.position.y=1.25;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Subtle shirt placket and pocket are attached to the torso, not the root,
  // so they remain aligned during animation and proportion changes.
  const shirtTrimMat = makeMat('#174f91', 'matte');
  const shirtDetailMat = makeMat('#d7e5f5', 'matte');
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.58, 0.018), shirtTrimMat);
  placket.position.set(0, 1.25, 0.249);
  placket.castShadow = true;
  body.add(placket);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.19, 0.022), shirtTrimMat);
  pocket.position.set(0.24, 1.34, 0.252);
  pocket.castShadow = true;
  body.add(pocket);
  const pocketFlap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.026), shirtDetailMat);
  pocketFlap.position.set(0.24, 1.45, 0.266);
  body.add(pocketFlap);

  const zipper=new THREE.Mesh(beveledBox(.025,.58,.02,.009),makeMat('#d7e5f5','matte'));zipper.position.set(0,1.25,.272);body.add(zipper);
  const jacketPocket=new THREE.Mesh(beveledBox(.2,.17,.025,.009),makeFabricMat('#174f91','matte'));jacketPocket.position.set(.25,1.3,.278);body.add(jacketPocket);
  const jacketFlap=new THREE.Mesh(beveledBox(.21,.045,.03,.012),makeMat('#d7e5f5','matte'));jacketFlap.position.set(.25,1.41,.294);body.add(jacketFlap);
  const jacketHem=new THREE.Mesh(beveledBox(.86,.09,.055,.025),makeFabricMat('#174f91','matte'));jacketHem.position.set(0,.79,.02);body.add(jacketHem);
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.08;
  headGroup.scale.setScalar(proportions.headScale);
  const head=new THREE.Mesh(beveledBox(.66,.66,.66,.095),headMat);head.name='head';
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  const faceTex = createFaceTexture(face);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, alphaTest: 0.02, depthWrite: false, toneMapped: false });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), faceMat);
  facePlane.position.set(0, 0, 0.335);
  headGroup.add(facePlane);
  body.add(headGroup);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.68, 1.7, 0);
  leftArmPivot.scale.setScalar(proportions.armScale);
  const armGeometry=beveledBox(.36,.84,.36,.075);
  const leftArm = new THREE.Mesh(armGeometry, leftArmMat);
  leftArm.name = 'arm';
  leftArm.position.y = -0.42;
  leftArm.castShadow = true;
  leftArm.receiveShadow = true;
  leftArmPivot.add(leftArm);
  const leftSleeve=new THREE.Mesh(beveledBox(.42,.28,.42,.075),torsoMat);leftSleeve.name='shirt-sleeve';
  leftSleeve.position.set(0, -0.06, 0);
  leftSleeve.castShadow = true;
  leftArmPivot.add(leftSleeve);
  const leftHand=new THREE.Mesh(beveledBox(.29,.25,.29,.065),leftArmMat);
  leftHand.name = 'hand';
  leftHand.position.set(0, -0.84, 0);
  leftHand.castShadow = true;
  leftArmPivot.add(leftHand);
  body.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.68, 1.7, 0);
  rightArmPivot.scale.setScalar(proportions.armScale);
  const rightArm = new THREE.Mesh(armGeometry, rightArmMat);
  rightArm.name = 'arm';
  rightArm.position.y = -0.42;
  rightArm.castShadow = true;
  rightArm.receiveShadow = true;
  rightArmPivot.add(rightArm);
  const rightSleeve=new THREE.Mesh(beveledBox(.42,.28,.42,.075),torsoMat);rightSleeve.name='shirt-sleeve';
  rightSleeve.position.set(0, -0.06, 0);
  rightSleeve.castShadow = true;
  rightArmPivot.add(rightSleeve);
  const rightHand=new THREE.Mesh(beveledBox(.29,.25,.29,.065),rightArmMat);
  rightHand.name = 'hand';
  rightHand.position.set(0, -0.84, 0);
  rightHand.castShadow = true;
  rightArmPivot.add(rightHand);
  body.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.23, 0.76, 0);
  leftLegPivot.scale.setScalar(proportions.legScale);
  const legGeometry=beveledBox(.38,.78,.36,.065);
  const leftLeg = new THREE.Mesh(legGeometry, leftLegMat);
  leftLeg.name = 'leg';
  leftLeg.position.y = -0.39;
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;
  const leftShoe=new THREE.Mesh(beveledBox(.44,.18,.52,.06),leftShoeMat);leftShoe.name='shoe';
  leftShoe.position.set(0, -0.73, 0.055);
  leftShoe.castShadow = true;
  const leftSole=new THREE.Mesh(beveledBox(.45,.07,.53,.025),makeMat('#111827','matte'));leftSole.name='shoe-sole';
  leftSole.position.set(0, -0.81, 0.055);
  leftLegPivot.add(leftLeg, leftShoe, leftSole);
  body.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.23, 0.76, 0);
  rightLegPivot.scale.setScalar(proportions.legScale);
  const rightLeg = new THREE.Mesh(legGeometry, rightLegMat);
  rightLeg.name = 'leg';
  rightLeg.position.y = -0.39;
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  const rightShoe=new THREE.Mesh(beveledBox(.44,.18,.52,.06),rightShoeMat);rightShoe.name='shoe';
  rightShoe.position.set(0, -0.73, 0.055);
  rightShoe.castShadow = true;
  const rightSole=new THREE.Mesh(beveledBox(.45,.07,.53,.025),makeMat('#111827','matte'));rightSole.name='shoe-sole';
  rightSole.position.set(0, -0.81, 0.055);
  rightLegPivot.add(rightLeg, rightShoe, rightSole);
  body.add(rightLegPivot);

  // Default short hair gives story actors a more finished silhouette.
  // Explicit accessories.hair.enabled=false keeps the original bald style available.
  if (accessories.hair?.enabled !== false) {
    const hairColor = accessories.hair?.color || '#38251d';
    const hairMat = makeMat(hairColor, 'matte', 0.9, 0.02);
    // Raised crown and swept tube locks; all strands clear the head surface.
    const hairCap = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.22, 16, 1, false), hairMat);
    hairCap.position.set(0, 0.37, -0.005);
    hairCap.castShadow = true;
    hairCap.receiveShadow = true;
    headGroup.add(hairCap);

    function addCurvedStoryHairLock(name, points, radius) {
      const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
      const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, radius, 8, false), hairMat);
      lock.name = name;
      lock.castShadow = true;
      lock.receiveShadow = true;
      headGroup.add(lock);
    }
    addCurvedStoryHairLock('hair-fringe-left', [[-0.27,0.27,0.36],[-0.20,0.34,0.39],[-0.09,0.36,0.41],[0.00,0.31,0.42]], 0.056);
    addCurvedStoryHairLock('hair-fringe-center', [[-0.10,0.32,0.40],[0.01,0.38,0.42],[0.12,0.34,0.39],[0.20,0.27,0.35]], 0.060);
    addCurvedStoryHairLock('hair-fringe-right', [[0.10,0.30,0.39],[0.20,0.33,0.35],[0.27,0.26,0.31]], 0.052);
    addCurvedStoryHairLock('hair-side-left', [[-0.35,0.27,0.08],[-0.37,0.18,0.06],[-0.35,0.06,0.02]], 0.048);
    addCurvedStoryHairLock('hair-side-right', [[0.35,0.27,0.08],[0.37,0.18,0.06],[0.35,0.06,0.02]], 0.048);
  }

  if (accessories.hat?.enabled) {
    const hatMat = makeMat(accessories.hat.color || '#ef4444', finish);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.22, 16), hatMat);
    hat.position.y = 0.4;
    hat.scale.setScalar(Number(accessories.hat.scale ?? 1));
    hat.castShadow = true;
    headGroup.add(hat);
  }

  if (accessories.backpack?.enabled) {
    const bpMat = makeMat(accessories.backpack.color || '#1e293b', 'matte');
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.26), bpMat);
    bp.position.set(0, 1.32, -0.36);
    bp.scale.setScalar(Number(accessories.backpack.scale ?? 1));
    body.add(bp);
  }

  root.userData.parts = { body, headGroup, facePlane, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot };
  root.userData.defaultFace = face;
  root.userData.activeFace = face;
  return root;
}

function setActorFace(actor, faceName) {
  const facePlane = actor?.userData?.parts?.facePlane;
  if (!facePlane || !faceName) return;

  let expression = String(faceName).toLowerCase();
  if (expression === 'happy') expression = 'smile';
  if (expression === 'surprised') expression = 'shocked';
  if (expression === 'neutral') expression = 'serious';

  if (actor.userData.activeFace === expression) return;

  actor.userData.activeFace = expression;
  const prev = facePlane.material.map;
  facePlane.material.map = createFaceTexture(expression);
  facePlane.material.needsUpdate = true;
  if (prev) prev.dispose();
}
function applyProceduralAnim(actor, animName, clockSec, movement = null) {
  const parts = actor?.userData?.parts;
  if (!parts) return;

  const name = (animName || 'idle').toLowerCase();
  const time = Math.max(0, Number(clockSec) || 0);
  const fade = THREE.MathUtils.smoothstep(time, 0, 0.22);

  if (parts.isDog) {
    const { body, headPivot, legPivots, tailPivot } = parts;
    body.position.y = 0;
    body.rotation.set(0, 0, 0);
    headPivot.rotation.set(0, 0, 0);
    tailPivot.rotation.set(0, 0, 0);
    const moving = name === 'walk' || name === 'run';
    const running = name === 'run';
    const distance = Math.max(0, Number(movement?.distance) || 0);
    const progress = THREE.MathUtils.clamp(Number(movement?.progress) || 0, 0, 1);
    const phase = movement && Number.isFinite(movement.distance)
      ? distance * progress * (Math.PI * 2 / (running ? 1.05 : 1.35))
      : time * (running ? 13 : 8);
    if (moving) {
      const power = movement ? THREE.MathUtils.smoothstep(progress, 0, 0.06) * (1 - THREE.MathUtils.smoothstep(progress, 0.94, 1)) : fade;
      legPivots.forEach((pivot, index) => {
        const offset = (index === 0 || index === 3) ? 0 : Math.PI;
        pivot.rotation.x = Math.sin(phase + offset) * (running ? 0.78 : 0.48) * power;
      });
      body.position.y = Math.abs(Math.sin(phase * 2)) * (running ? 0.10 : 0.045) * power;
      body.rotation.x = running ? 0.08 * power : 0.025 * power;
      tailPivot.rotation.x = Math.sin(phase * 0.65) * 0.12;
    } else if (name === 'jump') {
      const lift = Math.max(0, Math.sin(time * 4.2)) * fade;
      body.position.y = lift * 0.28;
      legPivots.forEach((pivot, index) => { pivot.rotation.x = (index < 2 ? 0.35 : -0.35) * lift; });
      tailPivot.rotation.x = 0.25;
    } else {
      legPivots.forEach(pivot => pivot.rotation.x = 0);
      body.position.y = Math.sin(time * 2.0) * 0.008 * fade;
      headPivot.rotation.x = Math.sin(time * 1.7) * 0.025 * fade;
      tailPivot.rotation.x = Math.sin(time * 4.2) * 0.38;
      tailPivot.rotation.y = Math.sin(time * 2.7) * 0.16;
    }
    return;
  }

  const {
    body, leftArmPivot, rightArmPivot,
    leftLegPivot, rightLegPivot
  } = parts;

  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  leftArmPivot.rotation.set(0, 0, 0);
  rightArmPivot.rotation.set(0, 0, 0);
  leftLegPivot.rotation.set(0, 0, 0);
  rightLegPivot.rotation.set(0, 0, 0);

  if (name === 'walk' || name === 'run') {
    const running = name === 'run';
    const speed = running ? 11.5 : 7.5;
    const stride = running ? 0.88 : 0.58;
    const armSwing = running ? 0.72 : 0.48;
    const bob = running ? 0.075 : 0.035;

    let phase;
    let strength = 1;

    if (movement && Number.isFinite(movement.distance)) {
      const progress = THREE.MathUtils.clamp(movement.progress, 0, 1);
      const distance = Math.max(0, movement.distance);
      const cycleDistance = running ? 1.45 : 1.15;

      // Synchronize each gait cycle with actual traveled distance.
      phase = distance * progress * (Math.PI * 2 / cycleDistance);

      // Stop the gait cleanly at the beginning and end of movement.
      strength = distance > 0.0001
        ? THREE.MathUtils.smoothstep(progress, 0, 0.08) *
          (1 - THREE.MathUtils.smoothstep(progress, 0.92, 1))
        : 0;
    } else {
      // Explicit walk/run animations without a moveTo remain in-place.
      phase = time * speed;
    }

    const swing = Math.sin(phase);
    const power = fade * strength;

    leftLegPivot.rotation.x = swing * stride * power;
    rightLegPivot.rotation.x = -swing * stride * power;

    leftArmPivot.rotation.x = -swing * armSwing * power;
    rightArmPivot.rotation.x = swing * armSwing * power;

    body.position.y = Math.abs(Math.cos(phase * 2)) * bob * power;
    body.rotation.x = (running ? 0.13 : 0.055) * power;
    body.rotation.z = Math.sin(phase) * 0.025 * power;

  } else if (name === 'jump') {
    const duration = 1.15;
    const u = Math.min(time / duration, 1);

    let lift = 0;
    let crouch = 0;
    let arms = 0;

    if (u < 0.18) {
      crouch = u / 0.18;
    } else if (u < 0.72) {
      lift = Math.sin(((u - 0.18) / 0.54) * Math.PI * 0.5);
      arms = lift;
    } else if (u < 1) {
      const k = (u - 0.72) / 0.28;
      lift = Math.cos(k * Math.PI * 0.5);
      arms = lift;
      crouch = Math.sin(k * Math.PI);
    }

    body.position.y = lift * 0.52 * fade;
    body.rotation.x = -crouch * 0.12 * fade;
    leftArmPivot.rotation.x = -1.8 * arms * fade;
    rightArmPivot.rotation.x = -1.8 * arms * fade;
    leftLegPivot.rotation.x = 0.28 * lift * fade;
    rightLegPivot.rotation.x = -0.28 * lift * fade;

  } else if (name === 'wave') {
    // Raise the character's anatomical right arm outward from the torso.
    // Positive Z swings the +X right arm away from the body; the previous
    // negative angle folded it inward across the chest.
    const wave = Math.sin(time * 8.5);
    rightArmPivot.rotation.z = 2.05 * fade;
    rightArmPivot.rotation.x = (-0.18 + wave * 0.28) * fade;
    rightArmPivot.rotation.y = (0.08 + Math.sin(time * 4.25) * 0.06) * fade;
    leftArmPivot.rotation.set(0, 0, 0);

  } else if (name === 'dance') {
    const phase = time * 5;
    body.position.y = Math.abs(Math.sin(phase)) * 0.09 * fade;
    body.rotation.y = Math.sin(phase) * 0.22 * fade;
    body.rotation.z = Math.sin(phase * 0.5) * 0.08 * fade;
    leftArmPivot.rotation.x = (-1.0 + Math.sin(phase) * 0.45) * fade;
    rightArmPivot.rotation.x = (-1.0 - Math.sin(phase) * 0.45) * fade;
    leftArmPivot.rotation.z = -0.35 * fade;
    rightArmPivot.rotation.z = 0.35 * fade;
    leftLegPivot.rotation.x = Math.sin(phase) * 0.28 * fade;
    rightLegPivot.rotation.x = -Math.sin(phase) * 0.28 * fade;

  } else {
    // Stable idle: only very subtle breathing.
    body.position.y = Math.sin(time * 1.8) * 0.006 * fade;
  }
}
export function validateStoryJson(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return ['Root must be a JSON object'];
  if (!Array.isArray(data.shots) || data.shots.length === 0) {
    errors.push('shots must be a non-empty array');
  }
  return errors;
}

export function createStoryEngine({
  scene,
  camera,
  selectableObjects = [],
  actorsMap = new Map(),
  physics = null,
  onCaption = () => {},
  onShotChange = () => {},
  onStatus = () => {},
}) {
  const storyGroup = new THREE.Group();
  storyGroup.name = 'spydr-story-root';
  scene.add(storyGroup);

  let currentStory = null;
  let playing = false;
  let elapsed = 0;
  let lastTick = performance.now();
  let activeShotIndex = -1;
  const actorBasePose = new Map();
  let weatherSystem = null;

  function clearWeather() {
    if (!weatherSystem) return;
    storyGroup.remove(weatherSystem.points);
    weatherSystem.geo.dispose();
    weatherSystem.mat.dispose();
    weatherSystem = null;
  }

  function clearStoryObjects() {
    clearWeather();
    while (storyGroup.children.length > 0) {
      const child = storyGroup.children[0];
      physics?.removeBody(child);
      storyGroup.remove(child);
      const idx = selectableObjects.indexOf(child);
      if (idx !== -1) selectableObjects.splice(idx, 1);
    }
    actorsMap.clear();
    actorBasePose.clear();
  }

  function applyEnvironment(env = {}) {
    const ctrl = window.__SPYDR_CTX__?.sceneController;
    if (ctrl && typeof ctrl.applyStoryEnvironment === 'function') {
      // Real shared scene (ground/sky/fog/lights/town) handles itself; this
      // engine still owns weather below, so fall through instead of early-returning.
      ctrl.applyStoryEnvironment(env);
      clearWeather();
      const weather = env.weather;
      if (weather && weather.mode && weather.mode !== 'none') {
        weatherSystem = buildWeather(weather.mode, weather.intensity);
        storyGroup.add(weatherSystem.points);
      }
      return;
    }
    if (env.background) scene.background = parseColor(env.background, 0x0f172a);

    const fog = env.fog || {};
    if (fog.enabled !== false && fog.color) {
      scene.fog = new THREE.Fog(
        parseColor(fog.color, 0x0f172a),
        Number(fog.near ?? 20),
        Number(fog.far ?? 65)
      );
    } else if (fog.enabled === false) {
      scene.fog = null;
    }

    const lighting = env.lighting || {};
    const ambient = lighting.ambient || env.ambient;
    if (ambient) {
      const amb = new THREE.AmbientLight(
        parseColor(ambient.color, 0xffffff),
        Number(ambient.intensity ?? 0.7)
      );
      storyGroup.add(amb);
    }

    if (lighting.hemisphere) {
      const hemi = new THREE.HemisphereLight(
        parseColor(lighting.hemisphere.sky, 0xbae6fd),
        parseColor(lighting.hemisphere.ground, 0x475569),
        Number(lighting.hemisphere.intensity ?? 0.5)
      );
      storyGroup.add(hemi);
    }

    const sun = lighting.sun || env.sun;
    if (sun) {
      const dir = new THREE.DirectionalLight(
        parseColor(sun.color, 0xfff1c1),
        Number(sun.intensity ?? 1.5)
      );
      const [x = 10, y = 18, z = 8] = sun.position || [];
      dir.position.set(x, y, z);
      dir.castShadow = sun.castShadow !== false;
      storyGroup.add(dir);
    }

    const ground = env.ground;
    if (ground && ground.enabled !== false) {
      const [gw = 40, gd = 40] = ground.size || [40, 40];
      const groundMat = new THREE.MeshStandardMaterial({
        color: parseColor(ground.color, 0x475569),
        roughness: 0.9,
        metalness: 0.05,
      });
      const groundMesh = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.2, gd), groundMat);
      groundMesh.name = ground.kind === 'stud_baseplate' ? 'Stud Baseplate' : 'Ground';
      groundMesh.position.set(0, Number(ground.y ?? 0) - 0.1, 0);
      groundMesh.receiveShadow = true;
      storyGroup.add(groundMesh);
    }

    clearWeather();
    const weather = env.weather;
    if (weather && weather.mode && weather.mode !== 'none') {
      weatherSystem = buildWeather(weather.mode, weather.intensity);
      storyGroup.add(weatherSystem.points);
    }
  }

  function buildProps(props = []) {
    (props || []).forEach((p, i) => {
      const id = p.id || `prop_${i}`;
      const matCfg = p.material || {};
      const colorVal = matCfg.color ?? p.color ?? 0x64748b;
      const finishVal = matCfg.finish ?? p.finish;

      let obj;
      if (p.type === 'light') {
        const light = new THREE.PointLight(
          parseColor(colorVal, 0xffffff),
          Number(p.intensity ?? 12),
          Number(p.distance ?? 20),
          2
        );
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 10),
          new THREE.MeshBasicMaterial({ color: parseColor(colorVal, 0xfde047) })
        );
        light.add(bulb);
        obj = light;
      } else {
        const [sx = 1, sy = 1, sz = 1] = p.size || [1, 1, 1];
        const geo =
          p.type === 'sphere'
            ? new THREE.SphereGeometry(sx * 0.5, 18, 14)
            : p.type === 'cylinder'
              ? new THREE.CylinderGeometry(sx * 0.5, sx * 0.5, sy, 18)
              : new THREE.BoxGeometry(sx, sy, sz);
        const pbr = finishToPbr(finishVal, Number(matCfg.roughness ?? p.roughness ?? 0.7), Number(matCfg.metalness ?? p.metalness ?? 0.1));
        const mat = new THREE.MeshStandardMaterial({
          color: parseColor(colorVal, 0x64748b),
          roughness: pbr.roughness,
          metalness: pbr.metalness,
          emissive: parseColor(matCfg.emissive || '#000000', 0x000000),
          emissiveIntensity: Number(matCfg.emissiveIntensity ?? 0),
        });
        obj = new THREE.Mesh(geo, mat);
        const phys = p.physics || {};
        obj.castShadow = phys.castShadow !== false;
        obj.receiveShadow = phys.receiveShadow !== false;
      }

      obj.name = p.name || id;
      obj.userData.storyId = id;
      obj.userData.selectableRoot = true;

      const [px = 0, py = 0, pz = 0] = p.position || [0, 0, 0];
      obj.position.set(px, py, pz);
      if (Array.isArray(p.rotation)) obj.rotation.set(p.rotation[0] || 0, p.rotation[1] || 0, p.rotation[2] || 0);
      if (Array.isArray(p.scale)) obj.scale.set(p.scale[0] ?? 1, p.scale[1] ?? 1, p.scale[2] ?? 1);

      storyGroup.add(obj);
      if (!selectableObjects.includes(obj)) selectableObjects.push(obj);

      // "physics": { "dynamic": true, "mass": 1 } on a prop makes it fall/tumble
      // and collide with the ground and other physics bodies; omit (or
      // dynamic:false) to leave it fixed in place, as before.
      if (physics && p.type !== 'light' && p.physics?.dynamic) {
        const shapeForType = p.type === 'sphere' ? 'sphere' : p.type === 'cylinder' ? 'cylinder' : 'box';
        physics.addBody(obj, { mass: Number(p.physics.mass ?? 1), shape: shapeForType });
      }
    });
  }

  function applyActors(actors = []) {
    (actors || []).forEach((a, i) => {
      const id = a.id || `actor_${i}`;
      const isDog = String(a.kind || '').toLowerCase() === 'dog'
        || String(a.species || '').toLowerCase() === 'dog'
        || String(a.body?.rigType || '').toLowerCase() === 'dog';
      const rig = isDog ? buildDogRig(a) : buildBodyRig(a);
      rig.name = a.name || id;
      rig.userData.storyId = id;
      rig.userData.selectableRoot = true;

      const defaultPosition = Array.isArray(a.defaultPosition) ? a.defaultPosition : a.position;
      const [x = 0, y = 0, z = 0] = defaultPosition || [0, 0, 0];
      const rotY = Number(a.defaultRotationY ?? a.rotationY ?? 0);
      const sc = Number(a.scale ?? 1);

      rig.position.set(x, y, z);
      rig.rotation.y = rotY;
      rig.userData.defaultPosition = new THREE.Vector3(x, y, z);
      rig.userData.defaultRotationY = rotY;
      rig.scale.set(sc, sc, sc);
      rig.userData.storyAnim = 'idle';

      storyGroup.add(rig);
      actorsMap.set(id, rig);
      actorBasePose.set(id, { x, y, z, rotY });
      if (!selectableObjects.includes(rig)) selectableObjects.push(rig);
    });
  }

  function getActorPoseAtShot(actorId, shotIndex) {
    const base = actorBasePose.get(actorId) || { x: 0, y: 0, z: 0, rotY: 0 };
    let x = base.x, y = base.y, z = base.z, rotY = base.rotY;
    const shots = currentStory?.shots || [];
    for (let i = 0; i < shotIndex; i += 1) {
      const acts = shots[i]?.actions || [];
      for (const act of acts) {
        if (act.actorId !== actorId) continue;
        if (Array.isArray(act.moveTo)) {
          const [nx, ny, nz] = act.moveTo;
          const dx = nx - x;
          const dz = nz - z;
          if (Math.hypot(dx, dz) > 0.0001) rotY = Math.atan2(dx, dz);
          [x, y, z] = [nx, ny, nz];
        }
        if (typeof act.turnTo === 'number') rotY = act.turnTo;
      }
    }
    return { x, y, z, rotY };
  }

  function loadStory(story) {
    const errors = validateStoryJson(story);
    if (errors.length) {
      onStatus(`Invalid JSON: ${errors.join('; ')}`);
      return { ok: false, errors };
    }
    clearStoryObjects();
    currentStory = story;
    elapsed = 0;
    activeShotIndex = -1;

    applyEnvironment(story.environment);
    buildProps(story.props);
    applyActors(story.actors);

    seek(0);
    onStatus(`Loaded "${story.title || 'Untitled'}" (${story.shots.length} shots, ${story.actors?.length || 0} actors)`);
    return { ok: true, errors: [] };
  }

  function getTotalDuration() {
    if (!currentStory?.shots?.length) return 0;
    return currentStory.shots.reduce((max, s) => Math.max(max, Number(s.start ?? 0) + Number(s.duration ?? 2)), 0);
  }

  function seek(timeSec) {
    if (!currentStory?.shots?.length) return;
    elapsed = Math.max(0, Number(timeSec) || 0);
    const shots = currentStory.shots;

    let idx = shots.findIndex((s) => {
      const start = Number(s.start ?? 0);
      const end = start + Number(s.duration ?? 2);
      return elapsed >= start && elapsed <= end;
    });
    if (idx === -1) idx = shots.length - 1;

    if (idx !== activeShotIndex) {
      activeShotIndex = idx;
      onShotChange(shots[idx], idx);
    }

    const shot = shots[idx];
    const dur = Math.max(0.001, Number(shot.duration ?? 2));
    const t = THREE.MathUtils.clamp((elapsed - Number(shot.start ?? 0)) / dur, 0, 1);
  const smoothT = t * t * (3 - 2 * t);

    if (shot.camera && camera) {
      const cam = shot.camera;
      if (cam.fov && camera.fov !== Number(cam.fov)) {
        camera.fov = Number(cam.fov);
        camera.updateProjectionMatrix();
      }
      const from = cam.from || [0, 2.5, 8];
      const to = cam.to || from;
      camera.position.set(
        THREE.MathUtils.lerp(from[0], to[0], smoothT),
        THREE.MathUtils.lerp(from[1], to[1], smoothT),
        THREE.MathUtils.lerp(from[2], to[2], smoothT)
      );
      const look = cam.lookAt || [0, 1, 0];
      camera.lookAt(look[0], look[1], look[2]);
    }

    onCaption(shot.caption || '');

    actorsMap.forEach((actor, id) => {
      const p = getActorPoseAtShot(id, idx);
      actor.position.set(p.x, p.y, p.z);
      actor.rotation.y = p.rotY;
      actor.userData.storyAnim = 'idle';
      actor.userData.storyMove = null;
      actor.userData.storyHandPose = null;
      setActorFace(actor, actor.userData.defaultFace || 'smile');
    });

    (shot.actions || []).forEach((act) => {
      const actor = actorsMap.get(act.actorId);
      if (!actor) return;
      const startPose = getActorPoseAtShot(act.actorId, idx);
      const actionSpeed = THREE.MathUtils.clamp(Number(act.speed ?? 1), 0.25, 3);
      const actionT = THREE.MathUtils.smoothstep(THREE.MathUtils.clamp(t * actionSpeed, 0, 1), 0, 1);
      actor.userData.storyHandPose = act.handPose && typeof act.handPose === 'object' ? act.handPose : null;
      if (act.anim) actor.userData.storyAnim = act.anim;

      const expression = act.expression || act.face;
      if (expression) setActorFace(actor, expression);

      let targetHeading = startPose.rotY;
      let hasHeadingTarget = false;
      if (Array.isArray(act.moveTo)) {
        const dx = act.moveTo[0] - startPose.x;
        const dz = act.moveTo[2] - startPose.z;
        const distance = Math.hypot(dx, dz);
        actor.userData.storyMove = { distance, progress: actionT };
        actor.position.set(
          THREE.MathUtils.lerp(startPose.x, act.moveTo[0], actionT),
          THREE.MathUtils.lerp(startPose.y, act.moveTo[1], actionT),
          THREE.MathUtils.lerp(startPose.z, act.moveTo[2], actionT)
        );
        if (distance > 0.0001) {
          targetHeading = Math.atan2(dx, dz);
          hasHeadingTarget = true;
        }
      }
      // An explicit turnTo is honoured even when the same action also moves.
      if (typeof act.turnTo === 'number' && Number.isFinite(act.turnTo)) {
        targetHeading = act.turnTo;
        hasHeadingTarget = true;
      }
      if (hasHeadingTarget) {
        const angleDelta = Math.atan2(
          Math.sin(targetHeading - startPose.rotY),
          Math.cos(targetHeading - startPose.rotY)
        );
        actor.rotation.y = startPose.rotY + angleDelta * actionT;
      }
    });

    const shotLocalTime = Math.max(
      0,
      elapsed - Number(shot.start ?? 0)
    );

    actorsMap.forEach((actor) => {
      applyProceduralAnim(
        actor,
        actor.userData.storyAnim,
        shotLocalTime,
        actor.userData.storyMove
      );
      const handPose = actor.userData.storyHandPose;
      if (handPose && actor.userData.parts?.leftArmPivot && actor.userData.parts?.rightArmPivot) {
        const left = Array.isArray(handPose.left) ? handPose.left : [0, 0];
        const right = Array.isArray(handPose.right) ? handPose.right : [0, 0];
        const toRad = THREE.MathUtils.degToRad;
        actor.userData.parts.leftArmPivot.rotation.x += toRad(THREE.MathUtils.clamp(Number(left[0]) || 0, -120, 120));
        actor.userData.parts.leftArmPivot.rotation.z += toRad(THREE.MathUtils.clamp(Number(left[1]) || 0, -90, 90));
        actor.userData.parts.rightArmPivot.rotation.x += toRad(THREE.MathUtils.clamp(Number(right[0]) || 0, -120, 120));
        actor.userData.parts.rightArmPivot.rotation.z += toRad(THREE.MathUtils.clamp(Number(right[1]) || 0, -90, 90));
      }
    });
  }

  function play() {
    if (!currentStory) return;
    playing = true;
    lastTick = performance.now();
    if (activeShotIndex >= 0) {
      onShotChange(currentStory.shots[activeShotIndex], activeShotIndex);
    }
    onStatus(`Playing "${currentStory.title || 'Story'}"...`);
  }

  function stop() {
    playing = false;
    onStatus(`Paused at ${elapsed.toFixed(1)}s`);
  }

  function update() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;
    if (weatherSystem) updateWeather(weatherSystem, dt);
    if (!playing || !currentStory) return;

    elapsed += dt;
    const total = getTotalDuration();
    if (total > 0 && elapsed > total) elapsed = 0;
    seek(elapsed);
  }

  return { loadStory, seek, play, stop, update, getTotalDuration, root: storyGroup };
}
