// Một lô hình chữ nhật vẽ trong một lệnh. Mỗi chữ nhật là một đoạn của nét, một quầng sáng...
// Đổi dữ liệu thì ghi lại các mảng có sẵn; chỉ khi thiếu chỗ mới xin GPU vùng nhớ mới.

import * as THREE from "three";

export class QuadBatch<K extends string> {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private capacity = 0;
  private attributes = {} as Record<K, THREE.InstancedBufferAttribute>;

  constructor(private layout: Record<K, number>, material: THREE.ShaderMaterial, renderOrder: number, private dynamic: K[] = []) {
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), material);
    this.mesh.frustumCulled = false; // vị trí thật chỉ shader mới biết
    this.mesh.renderOrder = renderOrder;
    this.resize(0);
  }

  /** Đặt số chữ nhật sẽ vẽ. Gọi trước khi ghi vào các mảng. */
  resize(count: number): void {
    if (count > this.capacity || !this.capacity) {
      this.capacity = Math.max(16, Math.ceil(count * 1.4));
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      for (const key of Object.keys(this.layout) as K[]) {
        const attribute = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * this.layout[key]), this.layout[key]);
        if (this.dynamic.includes(key)) attribute.setUsage(THREE.DynamicDrawUsage);
        this.attributes[key] = attribute;
        geometry.setAttribute(key, attribute);
      }
      this.mesh.geometry.dispose();
      this.mesh.geometry = geometry;
    }
    this.mesh.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
  }

  array(key: K): Float32Array {
    return this.attributes[key].array as Float32Array;
  }

  commit(...keys: K[]): void {
    for (const key of keys) this.attributes[key].needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
