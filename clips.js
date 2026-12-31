export const CLIPS = ['idle', 'walk', 'run', 'jump', 'wave', 'dance', 'strafeLeft', 'strafeRight'];

export function createClipPlayer(rig) {
  let activeClip = 'idle';
  let time = 0;
  let strafeDir = 1;

  function resetPose() {
    rig.pelvis.position.set(0, 0.88, 0);
    rig.pelvis.rotation.set(0, 0, 0);
    rig.headPivot.rotation.set(0, 0, 0);
    rig.leftArm.rotation.set(0, 0, 0);
    rig.rightArm.rotation.set(0, 0, 0);
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
  }

  function setClip(name, opts = {}) {
    if (name === 'strafeLeft') {
      activeClip = 'strafe';
      strafeDir = -1;
      return;
    }
    if (name === 'strafeRight') {
      activeClip = 'strafe';
      strafeDir = 1;
      return;
    }
    activeClip = CLIPS.includes(name) ? name : 'idle';
    if (typeof opts.strafeDir === 'number') strafeDir = opts.strafeDir >= 0 ? 1 : -1;
  }

  function clampStrafeZ(val, dir) {
    const biased = val + dir * 0.08;
    return Math.max(-0.55, Math.min(0.55, biased));
  }

  function update(dt) {
    const step = Math.min(0.05, Math.max(0, dt || 0));
    time += step;
    resetPose();

    if (activeClip === 'walk' || activeClip === 'run') {
      const speed = activeClip === 'run' ? 13 : 8.5;
      const amp = activeClip === 'run' ? 0.95 : 0.62;
      const s = Math.sin(time * speed);
      const c = Math.cos(time * speed);

      rig.pelvis.position.y = 0.88 + Math.abs(c) * (activeClip === 'run' ? 0.12 : 0.05);
      rig.pelvis.rotation.y = s * 0.12;
      rig.leftLeg.rotation.x = s * amp;
      rig.rightLeg.rotation.x = -s * amp;
      rig.leftArm.rotation.x = -s * amp * 0.85;
      rig.rightArm.rotation.x = s * amp * 0.85;
      rig.headPivot.rotation.y = -s * 0.08;
    } else if (activeClip === 'strafe') {
      const freq = 9.5;
      const s = Math.sin(time * freq);
      const c = Math.cos(time * freq);
      const dir = strafeDir;

      rig.pelvis.position.y = 0.88 + Math.abs(c) * 0.055;
      rig.pelvis.rotation.z = -dir * s * 0.08;
      rig.pelvis.rotation.y = dir * 0.14 * c;

      rig.leftLeg.rotation.z = clampStrafeZ(s * 0.42, dir);
      rig.rightLeg.rotation.z = clampStrafeZ(-s * 0.42, dir);
      rig.leftLeg.rotation.x = c * 0.18;
      rig.rightLeg.rotation.x = -c * 0.18;

      rig.leftArm.rotation.z = -s * 0.35 + dir * 0.12;
      rig.rightArm.rotation.z = s * 0.35 + dir * 0.12;
      rig.headPivot.rotation.y = -dir * 0.16;
    } else if (activeClip === 'jump') {
      const hop = Math.abs(Math.sin(time * 5));
      rig.pelvis.position.y = 0.88 + hop * 0.52;
      rig.leftArm.rotation.z = 0.85 * hop;
      rig.rightArm.rotation.z = -0.85 * hop;
      rig.leftLeg.rotation.x = 0.45 * hop;
      rig.rightLeg.rotation.x = -0.35 * hop;
    } else if (activeClip === 'wave') {
      rig.rightArm.rotation.z = -2.45;
      rig.rightArm.rotation.x = Math.sin(time * 10) * 0.35;
      rig.pelvis.rotation.z = -0.04;
    } else if (activeClip === 'dance') {
      const b = Math.sin(time * 6);
      rig.pelvis.position.y = 0.88 + Math.abs(Math.cos(time * 6)) * 0.1;
      rig.pelvis.rotation.y = b * 0.35;
      rig.leftArm.rotation.z = 0.6 + b * 0.5;
      rig.rightArm.rotation.z = -0.6 - b * 0.5;
      rig.leftLeg.rotation.x = b * 0.35;
      rig.rightLeg.rotation.x = -b * 0.35;
    } else {
      const idle = Math.sin(time * 2.4);
      rig.pelvis.position.y = 0.88 + idle * 0.025;
      rig.leftArm.rotation.z = 0.06 + idle * 0.03;
      rig.rightArm.rotation.z = -0.06 - idle * 0.03;
    }
  }

  return { setClip, update, getClip: () => activeClip };
}
