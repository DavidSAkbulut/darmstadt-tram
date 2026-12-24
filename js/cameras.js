import * as THREE from 'three';

export const CAMERAS = Object.freeze(['cab', 'chase', 'seat', 'street']);
const CAB_TILT = Object.freeze({ analog: -0.36, mixed: -0.24, screens: -0.21 }); // göstergeler görünsün diye bakış eğimi
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

// Kabin, dış, yolcu koltuğu ve sokak kamerası. Sürüklemek bakışı çevirir.
export class CameraRig {
  constructor(camera, element) {
    this.camera = camera;
    this.mode = 'cab';
    this.look = { yaw: 0, pitch: 0 };
    this.orbit = { yaw: 0.55, pitch: 0.2, distance: 17 };
    this.street = null;
    this.menuTime = 0;
    let last = null;
    element.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; element.setPointerCapture(e.pointerId); });
    element.addEventListener('pointermove', (e) => { if (last) { this.drag(e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; } });
    ['pointerup', 'pointercancel'].forEach((n) => element.addEventListener(n, () => { last = null; }));
    element.addEventListener('wheel', (e) => { this.orbit = { ...this.orbit, distance: Math.max(7, Math.min(60, this.orbit.distance * (1 + Math.sign(e.deltaY) * 0.1))) }; }, { passive: true });
  }

  drag(dx, dy) {
    this.look = { yaw: Math.max(-2.4, Math.min(2.4, this.look.yaw + dx * 0.004)), pitch: Math.max(-0.7, Math.min(0.6, this.look.pitch + dy * 0.003)) };
    this.orbit = { ...this.orbit, yaw: this.orbit.yaw - dx * 0.006, pitch: Math.max(0.03, Math.min(1.2, this.orbit.pitch + dy * 0.004)) };
  }

  next() { this.mode = CAMERAS[(CAMERAS.indexOf(this.mode) + 1) % CAMERAS.length]; this.look = { yaw: 0, pitch: 0 }; this.street = null; return this.mode; }

  lens(fov, near) {
    if (this.camera.fov === fov && this.camera.near === near) return;
    this.camera.fov = fov; this.camera.near = near; this.camera.updateProjectionMatrix();
  }

  // Çarpma sarsıntısı; hareketi azaltmak isteyende hafif kalır
  jolt(speed) { this.shock = Math.min(1, speed / 9) * (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.15 : 1); this.shockTime = 0; }

  tremble(dt) {
    if (!(this.shock > 0.01)) return;
    this.shockTime += dt;
    this.shock *= Math.exp(-3.2 * dt);
    this.camera.rotation.x += Math.sin(this.shockTime * 47) * this.shock * 0.05;
    this.camera.rotation.z += Math.sin(this.shockTime * 38 + 1) * this.shock * 0.035;
  }

  menu(runner, dt) {
    this.menuTime += dt;
    const c = runner.path.at(runner.trip.motion.s - 5);
    const yaw = Math.atan2(-c.dx, -c.dz) - 0.62 + Math.sin(this.menuTime * 0.07) * 0.3;
    const d = 13.5;
    this.lens(this.camera.aspect < 0.9 ? 58 : 40, 0.3);
    this.camera.position.set(c.x - Math.sin(yaw) * d, 1.75, c.z - Math.cos(yaw) * d);
    this.camera.lookAt(c.x, 2.1, c.z);
    if (this.camera.aspect > 1.1) this.camera.rotateY(0.2);
  }

  update(runner, dt) {
    const { camera } = this;
    const { view, path, trip } = runner;
    if (this.mode === 'cab' || this.mode === 'seat') {
      const anchor = this.mode === 'cab' ? view.eye : view.seat;
      this.lens(this.camera.aspect < 1 ? 78 : 62, 0.12);
      anchor.updateWorldMatrix(true, false);
      anchor.getWorldPosition(camera.position);
      const base = anchor.parent.rotation.y;
      // Virajda sürücü rayın gittiği yere bakar.
      const far = path.at(trip.motion.s + 9);
      const lead = this.mode === 'cab' ? Math.atan2(Math.sin(Math.atan2(-far.dx, -far.dz) - base), Math.cos(Math.atan2(-far.dx, -far.dz) - base)) * 0.45 : 0.72;
      this.lead = damp(this.lead ?? 0, lead, 3, dt);
      const shake = Math.min(1, trip.motion.v / 14) * 0.0011;
      camera.rotation.set((this.mode === 'cab' ? CAB_TILT[trip.vehicle.dash] : -0.1) + this.look.pitch + Math.sin(trip.time * 31) * shake + trip.motion.a * 0.006, base + this.lead + this.look.yaw, 0, 'YXZ');
      return;
    }
    const c = path.at(trip.motion.s - trip.vehicle.length * 0.22);
    if (this.mode === 'chase') {
      this.lens(50, 0.3);
      const heading = Math.atan2(-c.dx, -c.dz);
      this.heading = this.heading === undefined ? heading : this.heading + Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)) * (1 - Math.exp(-2.2 * dt));
      const { yaw, pitch, distance } = this.orbit;
      const a = this.heading + yaw;
      camera.position.set(c.x + Math.sin(a) * Math.cos(pitch) * distance, 1.5 + Math.sin(pitch) * distance, c.z + Math.cos(a) * Math.cos(pitch) * distance);
      camera.lookAt(c.x, 1.9, c.z);
      return;
    }
    this.lens(38, 0.3);
    const front = path.at(trip.motion.s);
    if (!this.street || Math.hypot(this.street.x - front.x, this.street.z - front.z) > 75 || trip.motion.s - this.street.s > 48) {
      const s = Math.min(path.length - 3, trip.motion.s + 42);
      const p = path.at(s);
      const side = Math.sin(s) > 0 ? 3.1 : -5.6;
      this.street = { x: p.x - p.dz * side, z: p.z + p.dx * side, s, y: 1.3 + Math.abs(Math.sin(s * 3)) * 1.4 };
    }
    camera.position.set(this.street.x, this.street.y, this.street.z);
    camera.lookAt(front.x, 1.9, front.z);
  }
}
