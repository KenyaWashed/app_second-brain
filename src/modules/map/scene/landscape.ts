// Mặt đất và dãy núi lưới quanh thung lũng. Dựng một lần, sau đó GPU tự vẽ.

import * as THREE from "three";
import { lerp, seeded, smoothstep } from "./math";
import { BACKGROUND, COMMON, FLOOR, GLOW, glsl, LAND, type Uniforms } from "./shaders";
import { ASIDE_LAND } from "./spot";

const SIZE = 4600;
const CELLS = 132;
export const VALLEY = 880; // trong bán kính này đất gần như phẳng, ngoài ra là núi

const vertexShader = /* glsl */ `
  varying float vA;
  ${COMMON}
  void main() {
    float r = length(position.xz), up = clamp((position.y - ${FLOOR.toFixed(1)}) / 260.0, 0.0, 1.0);
    float sweep = exp(-pow((r - mod(uT * 210.0, 2600.0)) / 60.0, 2.0)); // một nhịp sáng lan chậm trên mặt đất
    vA = (0.115 + 0.34 * up + 0.10 * sweep) * (1.0 - smoothstep(uNow * 900.0 - 260.0, uNow * 900.0, r)) * (1.0 - smoothstep(1400.0, 2200.0, r)) * (1.0 - max(0.6 * uDim, ${ASIDE_LAND.toFixed(2)} * uAside)); // mở nhóm hoặc đang xem một khung thì núi lùi lại
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const fragmentShader = `varying float vA; void main() { gl_FragColor = vec4(${glsl(LAND)} * vA, 1.0); }`;

export class Landscape {
  readonly group = new THREE.Group();
  private solid = new THREE.BufferGeometry();
  private wire = new THREE.BufferGeometry();
  private solidMaterial = new THREE.MeshBasicMaterial({ color: BACKGROUND, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 });
  private wireMaterial: THREE.ShaderMaterial;

  constructor(uniforms: Uniforms) {
    const step = SIZE / CELLS, random = seeded("ridge"), table = Array.from({ length: 4096 }, () => random());
    const height = (x: number, y: number) => table[(((x * 73 + y * 179) % 4096) + 4096) % 4096];
    const noise = (x: number, y: number) => {
      const i = Math.floor(x), j = Math.floor(y), u = smoothstep(x - i, 0, 1), w = smoothstep(y - j, 0, 1);
      return lerp(lerp(height(i, j), height(i + 1, j), u), lerp(height(i, j + 1), height(i + 1, j + 1), u), w);
    };
    const points: number[] = [], faces: number[] = [], lines: number[] = [];
    for (let j = 0; j <= CELLS; j++) {
      for (let i = 0; i <= CELLS; i++) {
        const x = (i - CELLS / 2) * step + (height(i, j) - 0.5) * step * 0.7, z = (j - CELLS / 2) * step + (height(j + 7, i) - 0.5) * step * 0.7;
        const ridge = (1 - Math.abs(noise(x / 230 + 40, z / 230 + 9) * 2 - 1)) ** 2.4, rise = smoothstep(Math.hypot(x, z), VALLEY, 1420);
        points.push(x, FLOOR + noise(x / 90 + 5, z / 90) * 14 + rise * (ridge * 400 + height(i + 3, j + 5) * 50), z);
      }
    }
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const a = j * (CELLS + 1) + i, b = a + 1, c = a + CELLS + 1, d = c + 1;
        faces.push(a, c, b, b, c, d);
        lines.push(a, b, a, c, b, c);
      }
    }
    const position = new THREE.Float32BufferAttribute(points, 3);
    this.solid.setAttribute("position", position).setIndex(faces);
    this.wire.setAttribute("position", position).setIndex(lines);
    this.wireMaterial = new THREE.ShaderMaterial({ ...GLOW, uniforms, vertexShader, fragmentShader });
    const ground = new THREE.Mesh(this.solid, this.solidMaterial); // mặt đặc màu nền, che các nét nằm sau núi
    ground.renderOrder = -5;
    const mesh = new THREE.LineSegments(this.wire, this.wireMaterial);
    mesh.renderOrder = -4;
    this.group.add(ground, mesh);
  }

  dispose(): void {
    this.solid.dispose();
    this.wire.dispose();
    this.solidMaterial.dispose();
    this.wireMaterial.dispose();
  }
}
