import * as THREE from 'three';

export function createSceneHierarchy({
  scene,
  selectableObjects = [],
  onSelect = (obj) => {
    if (window.__SPYDR_GIZMO__) window.__SPYDR_GIZMO__.select(obj);
  },
  onChange = () => {},
}) {
  const counters = { Box: 0, Floor: 0, Wall: 0, Light: 0 };

  function register(obj, physicsOpts) {
    if (!obj) return;
    obj.userData.selectableRoot = true;
    if (!selectableObjects.includes(obj)) selectableObjects.push(obj);
    if (!obj.parent) scene.add(obj);
    if (physicsOpts) window.__SPYDR_CTX__?.physics?.addBody(obj, physicsOpts);
    renderList();
    onSelect(obj);
    onChange(selectableObjects);
  }

  function spawnBox() {
    counters.Box += 1;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5, metalness: 0.1 })
    );
    mesh.name = `Box ${counters.Box}`;
    mesh.position.set(0, 3, 0); // spawns above the scene and drops under gravity
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    register(mesh, { mass: 1, shape: 'box' });
    return mesh;
  }

  function spawnFloor() {
    counters.Floor += 1;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.05 })
    );
    mesh.name = `Floor ${counters.Floor}`;
    mesh.position.set(0, -0.1, 0);
    mesh.receiveShadow = true;
    register(mesh, { mass: 0, shape: 'box' }); // static: things can land on it
    return mesh;
  }

  function spawnWall() {
    counters.Wall += 1;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(6, 3, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75, metalness: 0.05 })
    );
    mesh.name = `Wall ${counters.Wall}`;
    mesh.position.set(0, 1.5, -2.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    register(mesh, { mass: 0, shape: 'box' }); // static: blocks/stops dynamic objects
    return mesh;
  }

  function spawnLight() {
    counters.Light += 1;
    const light = new THREE.PointLight(0xffffff, 18, 18, 2);
    light.name = `Light ${counters.Light}`;
    light.position.set(1.5, 3, 1.5);
    light.castShadow = true;

    // Small glowing bulb marker so it's easy to tap and drag in the viewport
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    bulb.name = `${light.name} Marker`;
    light.add(bulb);

    register(light);
    return light;
  }

  function duplicateObject(obj) {
    if (!obj) return null;
    const copy = obj.clone(true);
    copy.name = `${obj.name || 'Object'} Copy`;
    copy.position.x += 0.6;
    copy.position.z += 0.4;
    copy.position.y += 0.4; // nudge up so a duplicate dynamic body doesn't spawn inside its source
    const srcBody = obj.userData.physicsBody;
    register(copy, srcBody ? { mass: srcBody.mass, shape: undefined } : null);
    return copy;
  }

  function deleteObject(obj) {
    if (!obj) return;
    if (window.__SPYDR_GIZMO__ && window.__SPYDR_GIZMO__.controls.object === obj) {
      window.__SPYDR_GIZMO__.select(null);
    }
    window.__SPYDR_CTX__?.physics?.removeBody(obj);
    scene.remove(obj);
    const idx = selectableObjects.indexOf(obj);
    if (idx !== -1) selectableObjects.splice(idx, 1);
    renderList();
    onChange(selectableObjects);
  }

  let listEl = null;

  function renderList() {
    if (!listEl) return;
    listEl.innerHTML = '';

    const items = selectableObjects.filter(Boolean);
    if (!items.length) {
      const empty = document.createElement('div');
      empty.textContent = 'No objects in hierarchy yet.';
      empty.style.cssText = 'font-size:12px;color:#94a3b8;padding:4px 0;';
      listEl.appendChild(empty);
      return;
    }

    items.forEach((obj) => {
      const row = document.createElement('div');
      row.style.cssText = [
        'display:grid',
        'grid-template-columns:1fr auto auto',
        'gap:6px',
        'align-items:center',
        'padding:6px',
        'border-radius:6px',
        'background:rgba(15,23,42,0.75)',
        'border:1px solid rgba(255,255,255,0.1)',
      ].join(';');

      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.textContent = obj.name || obj.type;
      nameBtn.style.cssText = [
        'text-align:left',
        'background:transparent',
        'color:#e2e8f0',
        'border:0',
        'font-size:12px',
        'font-weight:600',
        'cursor:pointer',
        'overflow:hidden',
        'text-overflow:ellipsis',
        'white-space:nowrap',
      ].join(';');
      nameBtn.addEventListener('click', () => onSelect(obj));

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.textContent = 'Dup';
      dupBtn.style.cssText = 'min-height:30px;padding:4px 8px;font-size:11px;border-radius:5px;cursor:pointer;';
      dupBtn.addEventListener('click', () => duplicateObject(obj));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = 'Del';
      delBtn.style.cssText = 'min-height:30px;padding:4px 8px;font-size:11px;border-radius:5px;background:#7f1d1d;color:#fecaca;border:1px solid #ef4444;cursor:pointer;';
      delBtn.addEventListener('click', () => deleteObject(obj));

      row.append(nameBtn, dupBtn, delBtn);
      listEl.appendChild(row);
    });
  }

  function mountPanel(host = document.querySelector('#spydr-inspector') || document.body) {
    if (document.querySelector('#spydr-hierarchy-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'spydr-hierarchy-panel';
    panel.style.cssText = [
      'width:100%',
      'margin:10px 0',
      'padding:10px',
      'border-radius:8px',
      'background:rgba(15,23,42,0.55)',
      'border:1px solid rgba(255,255,255,0.12)',
      'display:flex',
      'flex-direction:column',
      'gap:8px',
    ].join(';');

    const title = document.createElement('div');
    title.textContent = 'Scene Hierarchy & Props';
    title.style.cssText = 'font-size:13px;font-weight:700;color:#f8fafc;';
    panel.appendChild(title);

    const spawnRow = document.createElement('div');
    spawnRow.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;';
    [
      ['+ Box', spawnBox],
      ['+ Floor', spawnFloor],
      ['+ Wall', spawnWall],
      ['+ Light', spawnLight],
    ].forEach(([label, fn]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = 'min-height:36px;padding:6px 4px;font-size:12px;font-weight:700;border-radius:6px;cursor:pointer;';
      btn.addEventListener('click', fn);
      spawnRow.appendChild(btn);
    });
    panel.appendChild(spawnRow);

    listEl = document.createElement('div');
    listEl.id = 'spydr-hierarchy-list';
    listEl.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;';
    panel.appendChild(listEl);

    host.appendChild(panel);
    renderList();
  }

  return {
    spawnBox,
    spawnFloor,
    spawnWall,
    spawnLight,
    duplicateObject,
    deleteObject,
    renderList,
    mountPanel,
  };
}
