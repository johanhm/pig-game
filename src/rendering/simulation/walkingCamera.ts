import type { Vector3Like } from "../../domain/model";

export type WalkingCameraOrbit = { yaw: number; tilt: number; revision: number };
export const initialWalkingCameraOrbit: WalkingCameraOrbit = { yaw: 0, tilt: 0, revision: 0 };

export function rotateWalkingCamera(
  orbit: WalkingCameraOrbit,
  yaw: number,
  tilt: number,
): WalkingCameraOrbit {
  return {
    yaw: Math.atan2(Math.sin(orbit.yaw + yaw), Math.cos(orbit.yaw + yaw)),
    tilt: Math.max(-0.45, Math.min(0.7, orbit.tilt + tilt)),
    revision: orbit.revision + (yaw !== 0 ? 1 : 0),
  };
}

export function rotateWalkingVector(vector: Vector3Like, yaw: number): Vector3Like {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return { x: vector.x * c + vector.z * s, y: vector.y, z: vector.z * c - vector.x * s };
}

export function walkingCameraOffset(
  height: number,
  distance: number,
  orbit: WalkingCameraOrbit,
): Vector3Like {
  const radius = Math.hypot(height, distance);
  const angle = Math.max(0.1, Math.min(1.25, Math.atan2(height, distance) + orbit.tilt));
  return rotateWalkingVector(
    { x: 0, y: radius * Math.sin(angle), z: radius * Math.cos(angle) },
    orbit.yaw,
  );
}

// Carry the camera along with its subject, independent of rendering frame rate.
export type FollowAnchor = { mode: string; position: Vector3Like };

export function followCameraPosition(
  camera: Vector3Like,
  previous: FollowAnchor | null,
  anchor: FollowAnchor,
  offset: Vector3Like,
  lerpAt60Hz: number,
  deltaSeconds: number,
): Vector3Like {
  const target = anchor.position;
  const goal = { x: target.x + offset.x, y: target.y + offset.y, z: target.z + offset.z };
  if (!previous) return goal;
  const dx = target.x - previous.position.x;
  const dy = target.y - previous.position.y;
  const dz = target.z - previous.position.z;
  const continuous = previous.mode === anchor.mode;
  // Teleports must immediately regain the subject rather than showing the old area.
  if (Math.hypot(dx, dy, dz) > 14) return goal;
  const alpha =
    1 - Math.pow(1 - Math.max(0, Math.min(1, lerpAt60Hz)), Math.max(0, deltaSeconds) * 60);
  // Only interpolate changes in framing/orbit; ordinary movement does not need
  // a trailing spring. This also keeps low-FPS devices responsive.
  const x = camera.x + (continuous ? dx : 0);
  const y = camera.y + (continuous ? dy : 0);
  const z = camera.z + (continuous ? dz : 0);
  return { x: x + (goal.x - x) * alpha, y: y + (goal.y - y) * alpha, z: z + (goal.z - z) * alpha };
}

// R3F click handlers still own taps. Only a genuine canvas drag captures the
// pointer, changes the view and suppresses the subsequent click.
export function attachWalkingCameraInput(
  canvas: HTMLCanvasElement,
  enabled: () => boolean,
  rotate: (yaw: number, tilt: number) => void,
) {
  let drag: { id: number; x: number; y: number; active: boolean } | null = null;
  let suppressClick = false;
  function down(event: PointerEvent) {
    if (drag || !enabled() || (event.button !== 0 && event.button !== 2)) return;
    suppressClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
  }
  function move(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    if (!enabled()) {
      drag = null;
      return;
    }
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (!drag.active && Math.hypot(dx, dy) < 6) return;
    if (!drag.active) {
      drag.active = true;
      suppressClick = true;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Window listeners also cover a pointer leaving the canvas.
      }
    }
    event.preventDefault();
    rotate(-dx * 0.008, dy * 0.006);
    drag.x = event.clientX;
    drag.y = event.clientY;
  }
  function end(event: PointerEvent) {
    if (drag?.id === event.pointerId) drag = null;
  }
  function click(event: MouseEvent) {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }
  function context(event: MouseEvent) {
    if (enabled()) event.preventDefault();
  }
  function blur() {
    drag = null;
    suppressClick = false;
  }
  canvas.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  canvas.addEventListener("click", click, true);
  canvas.addEventListener("contextmenu", context);
  window.addEventListener("blur", blur);
  return () => {
    canvas.removeEventListener("pointerdown", down);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    canvas.removeEventListener("click", click, true);
    canvas.removeEventListener("contextmenu", context);
    window.removeEventListener("blur", blur);
  };
}
