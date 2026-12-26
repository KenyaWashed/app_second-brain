// Máy quay: góc nhìn toàn cảnh, góc nhìn từng khung, đoạn mở đầu, và phần người dùng tự xoay, phóng.
// Mọi chuyển động đi qua một lò xo không nảy, nên đổi hướng giữa chừng vẫn mượt.

import * as THREE from "three";
import { FRAME_H, FRAME_W, OPEN_RADIUS, RING } from "./graph";
import { clamp, lerp, nearAngle, smoothstep, TAU } from "./math";
import { VALLEY } from "./landscape";
import type { FrameNode, World } from "./world";

export const FOV = 32;
export const INTRO_END = 5.4;
const HALF = Math.tan((FOV * Math.PI) / 360);

// Các con số của một góc nhìn: điểm nhìn, góc ngang, góc cao, khoảng cách, và ảnh dịch lên, dịch sang trái bao nhiêu điểm ảnh.
const X = 0, Y = 1, Z = 2, AZ = 3, EL = 4, D = 5, SHIFT = 6, SIDE = 7, SIZE = 8;

const NAME_MOST = 300; // tên việc của nhóm đang mở không rộng quá chừng này điểm ảnh

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 9000);
  readonly target = new THREE.Vector3();
  width = 1;
  height = 1;
  wide = 1; // 1 là màn hình ngang, 0 là màn hình dọc
  distance = 1100; // khoảng cách thấy đủ vòng khung
  land = 1; // thung lũng phải rộng bao nhiêu để máy quay không chui vào núi
  dragging = false;
  private now = new Float64Array(SIZE);
  private speed = new Float64Array(SIZE);
  private goal = new Float64Array(SIZE);
  private user = { az: 0, el: 0, zoom: 1, x: 0, y: 0 };
  private overviewAz = 0.18;
  private started = false;
  private point = { x: 0, z: 0 };
  private top = 60;
  private rest = 150; // chỗ cho thanh dưới và thanh hỏi lúc không có thẻ trả lời
  private bottom = 150; // chỗ chúng đang chiếm
  private right = 0; // cột bên phải: ghi chú hoặc bảng của nhóm
  private left = 0; // cột bên trái: trợ lý

  /** Báo cỡ khung vẽ và phần bị giao diện che ở bốn phía. */
  layout(width: number, height: number, top: number, bottom: number, rest: number, right: number, left: number): void {
    Object.assign(this, { width, height, top, bottom, rest, right, left });
    this.wide = smoothstep(width / height, 0.62, 1.15);
  }

  /** Bề ngang còn trống giữa hai cột bên. */
  private get freeWidth(): number {
    return this.width - this.right - this.left;
  }

  /** Các số đo phụ thuộc vòng khung đang rộng bao nhiêu. */
  measure(world: World): void {
    world.stretchX = lerp(0.62, 1, this.wide);
    world.stretchZ = lerp(1.5, 1, this.wide);
    // Hai cột bên che mất một phần bề ngang: vòng khung phải vừa phần còn lại.
    const aspect = Math.max(this.freeWidth, this.width * 0.45) / this.height, grow = world.ring / RING;
    const free = clamp((this.height - this.rest - this.top - 14) / this.height, 0.35, 1);
    const tall = (330 * grow * 0.98 * Math.max(1.02, 0.73 / free)) / HALF;
    this.distance = Math.max(tall, (world.ring * world.stretchX + (FRAME_W + 34) * world.scale) / (HALF * aspect));
    this.land = Math.max(1, (world.ring * world.stretchZ + this.focusDistance(world.scale) + 20) / VALLEY);
  }

  /** Lùi vừa đủ để cả khung, tên và vạch phần trăm nằm giữa top bar và thanh hỏi. */
  private focusDistance(scale: number): number {
    const unit = this.height / (2 * HALF);
    const room = Math.max(180, this.height - this.top - this.rest - 96);
    return Math.max(455 * scale * lerp(0.8, 1, this.wide), (2 * FRAME_H * scale * unit) / room, (2 * FRAME_W * scale * unit) / (this.freeWidth * 0.9));
  }

  /** Một điểm trước (z dương) hoặc sau lõi nằm cách giữa ảnh bao nhiêu điểm ảnh, dương là ở dưới. */
  private drop(y: number, z: number, el: number): number {
    const depth = this.distance - y * Math.sin(el) - z * Math.cos(el);
    return ((z * Math.sin(el) - y * Math.cos(el)) / Math.max(60, depth)) * (this.height / (2 * HALF));
  }

  /** Lùi vừa đủ để vòng việc của nhóm đang mở nằm gọn, còn dư hai bên cho tên việc. */
  private openDistance(scale: number): number {
    const unit = this.height / (2 * HALF), free = this.freeWidth;
    const tall = Math.max(120, this.height - this.top - this.bottom - 48), wide = this.openNames ? free - 2 * clamp(free * 0.23, 130, 230) : free - 40;
    return 2 * (OPEN_RADIUS + 8) * scale * unit / Math.min(tall, Math.max(120, wide));
  }

  /** Đủ rộng để ghi tên hai bên vòng việc. Hẹp hơn thì tên chỉ có ở bảng. */
  private get openNames(): boolean {
    return this.freeWidth > 560;
  }

  /** Mỗi tên việc của nhóm đang mở được rộng bao nhiêu điểm ảnh, đo ở hàng giữa vì hàng đó xa tâm nhất. 0 là không có chỗ. */
  nameRoom(scale: number, dot: number): number {
    if (!this.openNames) return 0;
    return Math.min(NAME_MOST, (this.freeWidth) / 2 - OPEN_RADIUS * this.openUnit(scale) - dot - 12);
  }

  /** Một đơn vị cảnh trên mặt phẳng của nhóm đang mở dài bao nhiêu điểm ảnh. */
  openUnit(scale: number): number {
    return (scale * this.height) / (2 * HALF) / this.openDistance(scale);
  }

  private viewGroup(frame: FrameNode, world: World): void {
    const g = this.goal;
    world.openPoint(frame, this.point);
    g[X] = this.point.x;
    g[Y] = frame.lift;
    g[Z] = this.point.z;
    g[AZ] = Math.atan2(this.point.x, this.point.z);
    g[EL] = 0.05;
    g[D] = this.openDistance(world.scale);
    g[SHIFT] = (this.bottom - this.top) / 2;
    g[SIDE] = (this.right - this.left) / 2;
  }

  private viewOverview(world: World, t: number, intro: number): void {
    const g = this.goal, e = intro < INTRO_END ? smoothstep(intro, 0.3, 5.2) : 1;
    const el = lerp(0.66, 0.33, this.wide), deep = world.ring * world.stretchZ;
    const low = this.drop(-20 - FRAME_H * world.scale, deep, el), high = -this.drop(FRAME_H * world.scale - 10, -deep, el) + 44;
    const free = this.height - this.top - this.rest - low - high;
    g[X] = 0;
    g[Y] = lerp(0, -22, e);
    g[Z] = 0;
    g[AZ] = lerp(this.overviewAz - 1.08, this.overviewAz + 0.16 * Math.sin(t * 0.045) * this.wide, e);
    g[EL] = lerp(0.05, el + 0.02 * Math.sin(t * 0.2), e);
    g[D] = lerp(this.distance * 0.42, this.distance, e);
    // Đáy của khung gần nhất đứng ngay trên thanh hỏi; dư chỗ thì đặt cả vòng vào giữa phần trống.
    g[SHIFT] = low - this.height / 2 + this.rest + 14 + Math.max(0, free - 14) / 2 + (this.bottom - this.rest) * 0.6;
    // Người dùng phóng vào thì tiến về phía lõi, không phải về mặt đất trống ở dưới nó.
    const close = clamp((1 - this.user.zoom) / 0.6, 0, 1);
    g[Y] = lerp(g[Y], 40, close);
    g[SHIFT] = lerp(g[SHIFT], (this.bottom - this.top) / 2, close);
    g[SIDE] = (this.right - this.left) / 2; // đứng giữa phần còn trống giữa hai cột
  }

  private viewFrame(frame: FrameNode, world: World): void {
    const g = this.goal, beside = 58 * world.scale * smoothstep((this.freeWidth) / this.height, 1.1, 1.55); // phần còn trống đủ rộng mới chừa chỗ cho khung kế bên
    world.ringPoint(frame, 0, this.point);
    const outward = Math.atan2(this.point.x, this.point.z);
    world.ringPoint(frame, -beside / world.ring, this.point); // chừa chỗ để thấy cả khung kế bên
    g[X] = this.point.x;
    g[Y] = frame.lift + 2;
    g[Z] = this.point.z;
    g[AZ] = outward + lerp(0.1, 0.24, this.wide);
    g[EL] = lerp(0.16, 0.07, this.wide);
    g[D] = this.focusDistance(world.scale);
    g[SHIFT] = (this.rest - this.top) / 2 - 22 + (this.bottom - this.rest) * 0.5;
    g[SIDE] = (this.right - this.left) / 2;
  }

  /** Đi tới một khung, hoặc về toàn cảnh. Bỏ phần người dùng đã tự xoay. */
  go(from: FrameNode | null, to: FrameNode | null): void {
    // Về toàn cảnh thì lùi thẳng ra, để khung vừa xem đứng ở phía trước.
    if (from && !to) this.overviewAz = this.wide > 0.5 ? this.now[AZ] - 0.24 : Math.round(this.now[AZ] / Math.PI) * Math.PI;
    this.user = { az: 0, el: 0, zoom: 1, x: 0, y: 0 };
  }

  /** Người dùng đã tự xoay hoặc phóng chưa. */
  get moved(): boolean {
    const u = this.user;
    return u.az !== 0 || u.el !== 0 || u.zoom !== 1 || u.x !== 0 || u.y !== 0;
  }

  orbit(dx: number, dy: number): void {
    this.user.az -= dx * 0.0045;
    this.user.el = clamp(this.user.el + dy * 0.003, -0.6, 1.1);
  }

  pan(dx: number, dy: number): void {
    const unit = (this.now[D] * 2 * HALF) / this.height;
    this.user.x = clamp(this.user.x - dx * unit, -320, 320);
    this.user.y = clamp(this.user.y + dy * unit, -160, 220);
  }

  zoom(factor: number): void {
    this.user.zoom = clamp(this.user.zoom * factor, 0.3, 2.4);
  }

  /** Chuyển máy quay tới gần đích thêm một bước. dt vô cực thì nhảy thẳng tới đích. */
  update(dt: number, t: number, intro: number, focus: FrameNode | null, world: World): void {
    const { now, speed, goal, user } = this;
    goal[SIDE] = 0;
    if (world.opened) this.viewGroup(world.opened.frame, world);
    else if (focus) this.viewFrame(focus, world);
    else this.viewOverview(world, t, intro);
    const playing = !focus && intro < INTRO_END;
    const c = Math.cos(goal[AZ] + user.az), s = Math.sin(goal[AZ] + user.az);
    goal[X] += c * user.x;
    goal[Z] -= s * user.x;
    goal[Y] += user.y;
    goal[AZ] = this.started ? nearAngle(goal[AZ] + user.az, now[AZ]) : goal[AZ] + user.az;
    goal[EL] = clamp(goal[EL] + user.el, 0.02, 1.25);
    goal[D] = clamp(goal[D] * user.zoom, 150, this.distance * 1.35);
    if (!this.started || playing || !Number.isFinite(dt)) {
      now.set(goal);
      speed.fill(0);
      this.started = true;
    } else {
      // Bay xa thì lùi ra giữa đường rồi mới tiến vào, để thấy mình đang đi đâu.
      goal[D] += Math.hypot(goal[X] - now[X], goal[Z] - now[Z]) * 0.45;
      const stiff = this.dragging ? 16 : 4.3, fade = Math.exp(-stiff * dt);
      for (let i = 0; i < SIZE; i++) {
        const gap = now[i] - goal[i], push = (speed[i] + stiff * gap) * dt;
        speed[i] = (speed[i] - stiff * push) * fade;
        now[i] = goal[i] + (gap + push) * fade;
      }
      if (Math.abs(now[AZ]) > TAU * 4) now[AZ] %= TAU;
    }
    this.target.set(now[X], now[Y], now[Z]);
    const flat = Math.cos(now[EL]) * now[D];
    this.camera.position.set(now[X] + Math.sin(now[AZ]) * flat, now[Y] + Math.sin(now[EL]) * now[D], now[Z] + Math.cos(now[AZ]) * flat);
    this.camera.lookAt(this.target);
    this.camera.aspect = this.width / this.height;
    this.camera.setViewOffset(this.width, this.height, now[SIDE], now[SHIFT], this.width, this.height);
    this.camera.updateMatrixWorld();
  }

  /** Máy quay đã đứng yên chưa (dùng cho test). */
  get settled(): boolean {
    let far = 0;
    for (let i = 0; i < SIZE; i++) far += Math.abs(this.speed[i]) * (i === AZ || i === EL ? 100 : 1);
    return far < 6;
  }
}
