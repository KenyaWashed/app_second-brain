// Vài phép tính nhỏ dùng khắp cảnh 3D. Không phụ thuộc three.js nên test được trong Node.

export const TAU = Math.PI * 2;

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function smoothstep(v: number, from: number, to: number): number {
  const k = clamp((v - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
}

/** Từ 0 lên 1, bắt đầu lúc `at`, nhanh lúc đầu rồi chậm dần. */
export const easeOut = (now: number, at: number, duration: number) => 1 - (1 - clamp((now - at) / duration, 0, 1)) ** 4;

/** Tiến dần tới đích, tốc độ không phụ thuộc số khung hình mỗi giây. dt vô cực thì nhảy thẳng tới đích. */
export const damp = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-rate * dt));

/** Cùng một góc, nhưng viết ở vòng gần `near` nhất để máy quay không quay thừa một vòng. */
export const nearAngle = (angle: number, near: number) => near + Math.atan2(Math.sin(angle - near), Math.cos(angle - near));

/** Số giả ngẫu nhiên lặp lại được theo chuỗi, để vị trí không nhảy lung tung mỗi lần vẽ lại. */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h >>>= 0) % 10000) / 10000;
  };
}
