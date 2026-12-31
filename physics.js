import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// Lightweight physics layer: one shared cannon-es world driving gravity and
// collisions for anything registered with addBody(). Visuals (Three.js
// meshes) are kept in sync every step(); nothing here owns the render loop.
export function createPhysicsWorld({ groundY = 0, groundSize = 100 } = {}) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.allowSleep = true;
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.broadphase.useBoundingBoxes = true;

  const material = new CANNON.Material('spydr-default');
  const contact = new CANNON.ContactMaterial(material, material, {
    friction: 0.45,
    restitution: 0.22,
  });
  world.defaultContactMaterial = contact;
  world.addContactMaterial(contact);

  const groundBody = new CANNON.Body({ mass: 0, material });
  groundBody.addShape(new CANNON.Box(new CANNON.Vec3(groundSize / 2, 0.1, groundSize / 2)));
  groundBody.position.set(0, groundY - 0.1, 0);
  world.addBody(groundBody);

  const bodies = new Map(); // THREE.Object3D -> CANNON.Body
  const box3 = new THREE.Box3();
  const size = new THREE.Vector3();

  function geometrySize(mesh) {
    const params = mesh.geometry?.parameters;
    if (params?.width != null) return { kind: 'box', x: params.width, y: params.height, z: params.depth };
    if (params?.radius != null && params.height == null) return { kind: 'sphere', radius: params.radius };
    if (params?.radiusTop != null) return { kind: 'cylinder', radiusTop: params.radiusTop, radiusBottom: params.radiusBottom, height: params.height };
    box3.setFromObject(mesh);
    box3.getSize(size);
    return { kind: 'box', x: size.x || 1, y: size.y || 1, z: size.z || 1 };
  }

  function buildShape(mesh, shapeHint) {
    const g = geometrySize(mesh);
    const s = mesh.scale;
    const kind = shapeHint || g.kind;
    if (kind === 'sphere') {
      return new CANNON.Sphere((g.radius || 0.5) * Math.max(s.x, s.y, s.z));
    }
    if (kind === 'cylinder') {
      return new CANNON.Cylinder(
        (g.radiusTop ?? 0.5) * s.x,
        (g.radiusBottom ?? 0.5) * s.x,
        (g.height ?? 1) * s.y,
        12
      );
    }
    return new CANNON.Box(new CANNON.Vec3((g.x || 1) * s.x / 2, (g.y || 1) * s.y / 2, (g.z || 1) * s.z / 2));
  }

  // mass 0 = static (never moves, but other bodies still collide with it).
  // mass > 0 = dynamic (falls under gravity, pushed by collisions).
  function addBody(mesh, { mass = 1, shape, friction, restitution, linearDamping = 0.02, angularDamping = 0.05 } = {}) {
    if (bodies.has(mesh)) return bodies.get(mesh);
    const bodyMat = (friction != null || restitution != null)
      ? new CANNON.Material('spydr-custom')
      : material;
    const body = new CANNON.Body({ mass, material: bodyMat, linearDamping, angularDamping });
    body.addShape(buildShape(mesh, shape));
    body.position.set(mesh.position.x, mesh.position.y, mesh.position.z);
    body.quaternion.set(mesh.quaternion.x, mesh.quaternion.y, mesh.quaternion.z, mesh.quaternion.w);
    if (bodyMat !== material) {
      world.addContactMaterial(new CANNON.ContactMaterial(material, bodyMat, {
        friction: friction ?? 0.45,
        restitution: restitution ?? 0.22,
      }));
    }
    world.addBody(body);
    bodies.set(mesh, body);
    mesh.userData.physicsBody = body;
    return body;
  }

  function removeBody(mesh) {
    const body = bodies.get(mesh);
    if (!body) return;
    world.removeBody(body);
    bodies.delete(mesh);
    delete mesh.userData.physicsBody;
  }

  // Call after a manual drag/gizmo edit so the body resumes from the mesh's
  // new transform instead of snapping back or fighting the user.
  function syncMeshToBody(mesh) {
    const body = bodies.get(mesh);
    if (!body) return;
    body.position.set(mesh.position.x, mesh.position.y, mesh.position.z);
    body.quaternion.set(mesh.quaternion.x, mesh.quaternion.y, mesh.quaternion.z, mesh.quaternion.w);
    body.velocity.set(0, 0, 0);
    body.angularVelocity.set(0, 0, 0);
    body.wakeUp();
  }

  function clear() {
    bodies.forEach((body, mesh) => { world.removeBody(body); delete mesh.userData.physicsBody; });
    bodies.clear();
  }

  function step(dt) {
    world.step(1 / 60, Math.min(0.1, dt || 0), 6);
    bodies.forEach((body, mesh) => {
      if (body.mass === 0) return; // static bodies never move the mesh
      mesh.position.set(body.position.x, body.position.y, body.position.z);
      mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    });
  }

  return { world, addBody, removeBody, syncMeshToBody, clear, step };
}
