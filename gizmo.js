import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export function createGizmoController({
  scene,
  camera,
  renderer,
  orbitControls = null,
  pickRoots = () => scene.children,
  onSelect = () => {},
  onTransform = () => {},
}) {
  const dom = renderer.domElement;
  const controls = new TransformControls(camera, dom);
  const helper = controls.getHelper ? controls.getHelper() : controls;
  helper.name = 'spydr-transform-gizmo';
  scene.add(helper);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let selected = null;
  let downPos = null;
  let isDraggingGizmo = false;
  let snapEnabled = false;

  controls.addEventListener('dragging-changed', (event) => {
    isDraggingGizmo = Boolean(event.value);
    if (orbitControls) orbitControls.enabled = !isDraggingGizmo;
    // When a drag ends, hand the object's new transform back to the physics
    // body (if it has one) so gravity picks up from where the user left it
    // instead of fighting the drag or leaving the body behind.
    if (!isDraggingGizmo && selected) {
      window.__SPYDR_CTX__?.physics?.syncMeshToBody(selected);
    }
  });

  controls.addEventListener('objectChange', () => {
    if (selected) onTransform(selected, controls.getMode());
  });

  function isGizmoDescendant(obj) {
    let cur = obj;
    while (cur) {
      if (cur === helper || cur === controls) return true;
      cur = cur.parent;
    }
    return false;
  }

  function findSelectableRoot(hitObject) {
    const roots = Array.isArray(pickRoots) ? pickRoots : pickRoots();
    const rootSet = new Set(roots.filter(Boolean));
    let cur = hitObject;
    while (cur) {
      if (rootSet.has(cur)) return cur;
      if (cur.userData && cur.userData.selectableRoot) return cur;
      cur = cur.parent;
    }
    return null;
  }

  function select(obj) {
    selected = obj || null;
    if (selected) {
      controls.attach(selected);
    } else {
      controls.detach();
    }
    onSelect(selected);
  }

  function setMode(mode) {
    if (['translate', 'rotate', 'scale'].includes(mode)) {
      controls.setMode(mode);
    }
  }

  function toggleSpace() {
    const next = controls.space === 'local' ? 'world' : 'local';
    controls.setSpace(next);
    return next;
  }

  function setSnap(enabled) {
    snapEnabled = Boolean(enabled);
    controls.setTranslationSnap(snapEnabled ? 0.5 : null);
    controls.setRotationSnap(snapEnabled ? THREE.MathUtils.degToRad(15) : null);
    controls.setScaleSnap(snapEnabled ? 0.1 : null);
  }

  function onPointerDown(e) {
    downPos = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e) {
    if (!downPos || isDraggingGizmo || controls.axis) {
      downPos = null;
      return;
    }
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist > 8) return; // Ignore orbit/pan drags

    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const roots = (Array.isArray(pickRoots) ? pickRoots : pickRoots()).filter(Boolean);
    const hits = raycaster.intersectObjects(roots, true);
    const hit = hits.find((item) => !isGizmoDescendant(item.object) && item.object.visible);

    if (!hit) {
      select(null);
      return;
    }
    const target = findSelectableRoot(hit.object) || hit.object;
    select(target);
  }

  dom.addEventListener('pointerdown', onPointerDown, { passive: true });
  dom.addEventListener('pointerup', onPointerUp, { passive: true });

  function mountToolbar(host = document.querySelector('#spydr-inspector') || document.body) {
    if (document.querySelector('#spydr-gizmo-bar')) return;

    const bar = document.createElement('div');
    bar.id = 'spydr-gizmo-bar';
    bar.style.cssText = [
      'display:grid',
      'grid-template-columns:repeat(5,minmax(0,1fr))',
      'gap:6px',
      'width:100%',
      'margin:8px 0',
    ].join(';');

    const mkBtn = (id, label, onClick) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = id;
      btn.textContent = label;
      btn.style.cssText = 'min-height:36px;padding:6px;font-size:12px;font-weight:700;border-radius:6px;cursor:pointer;';
      btn.addEventListener('click', onClick);
      bar.appendChild(btn);
      return btn;
    };

    const modeBtns = {
      translate: mkBtn('gizmoMoveBtn', 'Move', () => syncUi('translate')),
      rotate: mkBtn('gizmoRotateBtn', 'Rotate', () => syncUi('rotate')),
      scale: mkBtn('gizmoScaleBtn', 'Scale', () => syncUi('scale')),
    };
    const spaceBtn = mkBtn('gizmoSpaceBtn', 'World', () => {
      const s = toggleSpace();
      spaceBtn.textContent = s === 'local' ? 'Local' : 'World';
    });
    const snapBtn = mkBtn('gizmoSnapBtn', 'Snap:Off', () => {
      setSnap(!snapEnabled);
      snapBtn.textContent = snapEnabled ? 'Snap:On' : 'Snap:Off';
    });

    const status = document.createElement('div');
    status.id = 'gizmoTargetReadout';
    status.textContent = 'Selected: None (tap a rig or prop)';
    status.style.cssText = 'grid-column:1 / -1;font-size:12px;color:#94a3b8;';
    bar.appendChild(status);

    function syncUi(nextMode = controls.getMode()) {
      setMode(nextMode);
      Object.entries(modeBtns).forEach(([m, b]) => {
        b.style.outline = m === controls.getMode() ? '2px solid #60a5fa' : 'none';
      });
    }

    const origOnSelect = onSelect;
    onSelect = (obj) => {
      status.textContent = obj ? `Selected: ${obj.name || obj.type}` : 'Selected: None (tap a rig or prop)';
      origOnSelect(obj);
    };

    syncUi('translate');
    host.prepend(bar);
  }

  function dispose() {
    dom.removeEventListener('pointerdown', onPointerDown);
    dom.removeEventListener('pointerup', onPointerUp);
    controls.dispose();
    scene.remove(helper);
  }

  return {
    controls,
    helper,
    select,
    setMode,
    toggleSpace,
    setSnap,
    mountToolbar,
    dispose,
  };
}
