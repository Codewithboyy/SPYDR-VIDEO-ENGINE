import * as THREE from 'three';

function makeLimbMesh(material, radius, length, capSegments = 6, radialSegments = 14) {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.05, length), capSegments, radialSegments);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeSocket(material, radius = 0.16) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 12), material);
  mesh.castShadow = true;
  return mesh;
}

export function createCharacterRig(palette = {}) {
  const skinColor = palette.skin ?? 0xf4c83f;
  const shirtColor = palette.shirt ?? 0x2878d0;
  const pantsColor = palette.pants ?? 0x39a852;
  const shoeColor = palette.shoe ?? 0x202633;
  const jointColor = palette.joint ?? 0x1e293b;

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.45, metalness: 0.04 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.52, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.68, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.85, metalness: 0.05 });
  const jointMat = new THREE.MeshStandardMaterial({ color: jointColor, roughness: 0.78, metalness: 0.1 });

  const root = new THREE.Group();
  root.name = 'spydr-character-root';

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.88;
  root.add(pelvis);

  const torso = makeLimbMesh(shirtMat, 0.34, 0.36, 8, 18);
  torso.scale.set(1.18, 1.0, 0.74);
  torso.position.y = 0.42;
  pelvis.add(torso);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.11, 18), jointMat);
  collar.position.y = 0.86;
  pelvis.add(collar);

  const headPivot = new THREE.Group();
  headPivot.position.y = 1.24;
  pelvis.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 22, 18), skinMat);
  head.scale.set(0.96, 1.04, 0.96);
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  function buildArm(side) {
    const sign = side === 'left' ? -1 : 1;
    const pivot = new THREE.Group();
    pivot.position.set(sign * 0.52, 0.76, 0);

    pivot.add(makeSocket(jointMat, 0.15));

    const upper = makeLimbMesh(shirtMat, 0.135, 0.34, 6, 14);
    upper.position.y = -0.28;
    pivot.add(upper);

    const elbow = makeSocket(jointMat, 0.12);
    elbow.position.y = -0.52;
    pivot.add(elbow);

    const forearm = makeLimbMesh(skinMat, 0.115, 0.3, 6, 14);
    forearm.position.y = -0.74;
    pivot.add(forearm);

    return pivot;
  }

  function buildLeg(side) {
    const sign = side === 'left' ? -1 : 1;
    const pivot = new THREE.Group();
    pivot.position.set(sign * 0.21, -0.02, 0);

    pivot.add(makeSocket(jointMat, 0.145));

    const thigh = makeLimbMesh(pantsMat, 0.155, 0.34, 6, 14);
    thigh.position.y = -0.32;
    pivot.add(thigh);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.26, 6, 12), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.74, 0.07);
    shoe.scale.set(1.15, 1.0, 0.78);
    shoe.castShadow = true;
    shoe.receiveShadow = true;
    pivot.add(shoe);

    return pivot;
  }

  const leftArm = buildArm('left');
  const rightArm = buildArm('right');
  const leftLeg = buildLeg('left');
  const rightLeg = buildLeg('right');
  pelvis.add(leftArm, rightArm, leftLeg, rightLeg);

  return {
    root,
    pelvis,
    torso,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    materials: { skinMat, shirtMat, pantsMat, shoeMat, jointMat },
  };
}
