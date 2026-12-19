import * as THREE from "three";

export const TAU = Math.PI * 2;

export const rr = (min: number, max: number): number =>
  min + Math.random() * (max - min);

export const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)];

export type Easing = (t: number) => number;

export const ease = {
  lin: (t: number) => t,
  io: (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  in: (t: number) => t * t,
  back: (t: number) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  },
  bounce: (t: number) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  spin: (t: number) => 1 - Math.pow(1 - t, 3.4),
} satisfies Record<string, Easing>;

/**
 * 장식 배치용 시드 고정 난수(mulberry32). 새로고침해도 트리가 같은 모양으로
 * 나오게 하려는 것으로, 당첨자를 고르는 난수와는 무관하다.
 */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CanvasUnavailableError extends Error {
  constructor() {
    super("이 브라우저에서는 2D 캔버스를 만들 수 없어요.");
    this.name = "CanvasUnavailableError";
  }
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, width: number, height: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  if (!g) throw new CanvasUnavailableError();
  draw(g, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function softSpriteTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

export function shadowed<T extends THREE.Object3D>(object: T): T {
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

/** 장면을 걷어낼 때 GPU 자원을 함께 돌려준다. */
export function disposeTree(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as
      THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach((m) => materials.add(m));
    else if (material) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) value.dispose();
    }
    material.dispose();
  }
}
