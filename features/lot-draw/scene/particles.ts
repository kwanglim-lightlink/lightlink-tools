import * as THREE from "three";
import { TAU, pick, rr } from "./util";

const DUST_COUNT = 2000;
const CONFETTI_COUNT = 900;
type Rgb = readonly [number, number, number];
const GOLD: readonly Rgb[] = [
  [1.7, 1.3, 0.55],
  [1.6, 1.05, 0.3],
  [1.8, 1.6, 0.9],
];
/** 불꽃 색. 1보다 큰 값은 빛 번짐을 일으켜 불빛처럼 보인다. */
const SPARKS: readonly Rgb[] = [
  [2.2, 0.45, 0.35],
  [0.55, 1.9, 0.6],
  [2.0, 1.5, 0.6],
  [1.8, 1.8, 1.7],
  [2.1, 0.7, 1.3],
];
const PAPER = ["#f8d97f", "#e8433a", "#fff8e2", "#43a035", "#f0b93a"].map(
  (c) => new THREE.Color(c),
);

type Dust = {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
  drag: number;
};
type Confetto = {
  p: THREE.Vector3;
  v: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  life: number;
  gravity: number;
};

/** 금가루와 색종이. 고정 크기 풀을 돌려 써서 연출 중에 메모리를 새로 잡지 않는다. */
export class Particles {
  private readonly dustPositions = new Float32Array(DUST_COUNT * 3);
  private readonly dustColors = new Float32Array(DUST_COUNT * 3);
  private readonly dustState: Dust[] = Array.from(
    { length: DUST_COUNT },
    () => ({
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      r: 0,
      g: 0,
      b: 0,
      gravity: 0,
      drag: 0,
    }),
  );
  private readonly dustGeometry = new THREE.BufferGeometry();
  private dustCursor = 0;

  private readonly confetti: THREE.InstancedMesh;
  private readonly confettiState: Confetto[] = Array.from(
    { length: CONFETTI_COUNT },
    () => ({
      p: new THREE.Vector3(0, -99, 0),
      v: new THREE.Vector3(),
      rot: new THREE.Euler(),
      spin: new THREE.Vector3(),
      life: 0,
      gravity: 1.2,
    }),
  );
  private confettiCursor = 0;
  private readonly dummy = new THREE.Object3D();

  /** 지금 살아 있는 입자 수. 0이면 프레임 루프를 쉬어도 된다. */
  alive = 0;

  constructor(scene: THREE.Scene, glow: THREE.Texture) {
    this.dustGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(this.dustPositions, 3),
    );
    this.dustGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(this.dustColors, 3),
    );
    const points = new THREE.Points(
      this.dustGeometry,
      new THREE.PointsMaterial({
        size: 0.15,
        map: glow,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    );
    points.frustumCulled = false;
    scene.add(points);

    this.confetti = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.1, 0.055),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      CONFETTI_COUNT,
    );
    this.confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confetti.frustumCulled = false;
    this.dummy.position.set(0, -99, 0);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      this.confetti.setMatrixAt(i, this.dummy.matrix);
      this.confetti.setColorAt(i, PAPER[0]);
    }
    scene.add(this.confetti);
  }

  dust(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    gravity = 0,
    drag = 0,
    color: Rgb = pick(GOLD),
  ): void {
    const i = this.dustCursor;
    this.dustCursor = (this.dustCursor + 1) % DUST_COUNT;
    const state = this.dustState[i];
    const [r, g, b] = color;
    this.dustPositions.set([x, y, z], i * 3);
    Object.assign(state, { vx, vy, vz, life, gravity, drag, r, g, b });
    this.alive++;
  }

  fountain(origin: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const spread = rr(0, 1.5);
      this.dust(
        origin.x,
        origin.y,
        origin.z,
        Math.cos(a) * spread,
        rr(3.2, 7.2),
        Math.sin(a) * spread,
        rr(0.9, 1.8),
        6.5,
        0.6,
      );
    }
  }

  ring(origin: THREE.Vector3, speed = 1): void {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      const s = rr(1.2, 2.2) * speed;
      this.dust(
        origin.x,
        origin.y,
        origin.z,
        Math.cos(a) * s,
        Math.sin(a) * s,
        rr(-0.3, 0.6),
        0.6,
        0,
        3,
      );
    }
  }

  puff(x: number, z: number): void {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU;
      this.dust(
        x + Math.cos(a) * 0.6,
        0.08,
        z + Math.sin(a) * 0.6,
        Math.cos(a) * rr(0.8, 2),
        rr(0.4, 1.6),
        Math.sin(a) * rr(0.8, 2),
        rr(0.4, 0.8),
        3,
        2,
      );
    }
  }

  /** 바닥을 따라 둥글게 퍼져 나가는 금가루 고리 */
  shockwave(x: number, z: number, speed: number): void {
    const count = 72;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rr(-0.03, 0.03);
      const s = speed * rr(0.92, 1.08);
      this.dust(
        x + Math.cos(a) * 0.5,
        0.12,
        z + Math.sin(a) * 0.5,
        Math.cos(a) * s,
        rr(0, 0.5),
        Math.sin(a) * s,
        rr(0.7, 1),
        0.6,
        1.8,
      );
    }
  }

  /** 하늘에서 한 가지 색으로 둥글게 터지는 불꽃 */
  firework(origin: THREE.Vector3): void {
    const color = pick(SPARKS);
    for (let i = 0; i < 150; i++) {
      // 구면 위에 고르게 뿌려야 어느 쪽에서 봐도 둥글다
      const cos = rr(-1, 1);
      const sin = Math.sqrt(1 - cos * cos);
      const a = Math.random() * TAU;
      // 대부분은 같은 속도로 퍼져 껍질을 이루고, 일부만 느리게 남아 속을 채운다
      const s = Math.random() < 0.75 ? rr(2.1, 2.4) : rr(0.5, 1.8);
      this.dust(
        origin.x,
        origin.y,
        origin.z,
        Math.cos(a) * sin * s,
        cos * s,
        Math.sin(a) * sin * s,
        rr(1, 1.7),
        1.3,
        1.4,
        color,
      );
    }
  }

  trail(p: THREE.Vector3): void {
    for (let i = 0; i < 3; i++) {
      this.dust(
        p.x + rr(-0.06, 0.06),
        p.y + rr(-0.06, 0.06),
        p.z + rr(-0.06, 0.06),
        rr(-0.3, 0.3),
        rr(-0.2, 0.5),
        rr(-0.3, 0.3),
        rr(0.35, 0.7),
        1.2,
        1,
      );
    }
  }

  rain(): void {
    this.dust(
      rr(-5, 5),
      rr(6, 8),
      rr(1.5, 6.5),
      rr(-0.2, 0.2),
      rr(-1.8, -0.8),
      0,
      rr(2.4, 3.6),
      0.4,
      0.1,
    );
  }

  private confettiPiece(
    p: THREE.Vector3,
    v: THREE.Vector3,
    life: number,
    gravity: number,
  ): void {
    const i = this.confettiCursor;
    this.confettiCursor = (this.confettiCursor + 1) % CONFETTI_COUNT;
    const state = this.confettiState[i];
    state.p.copy(p);
    state.v.copy(v);
    state.life = life;
    state.gravity = gravity;
    state.rot.set(
      Math.random() * TAU,
      Math.random() * TAU,
      Math.random() * TAU,
    );
    state.spin.set(rr(-7, 7), rr(-7, 7), rr(-7, 7));
    this.confetti.setColorAt(i, pick(PAPER));
    if (this.confetti.instanceColor)
      this.confetti.instanceColor.needsUpdate = true;
    this.alive++;
  }

  confettiFall(count: number): void {
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      this.confettiPiece(
        p.set(rr(-4.5, 4.5), rr(5.5, 9), rr(1.5, 6.5)),
        v.set(rr(-0.4, 0.4), rr(-1.6, -0.4), rr(-0.3, 0.3)),
        rr(3.5, 5.5),
        1.1,
      );
    }
  }

  confettiCannons(): void {
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 70; i++) {
        this.confettiPiece(
          p.set(side * 3.6, 0.3, 5.5),
          v.set(-side * rr(1, 4.2), rr(5, 9.5), rr(-1.6, 0.6)),
          rr(2.6, 4.2),
          6.5,
        );
      }
    }
  }

  clear(): void {
    for (const state of this.dustState) state.life = 0;
    for (const state of this.confettiState) state.life = 0;
    this.dustColors.fill(0);
  }

  update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < DUST_COUNT; i++) {
      const s = this.dustState[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      const damp = 1 - Math.min(1, s.drag * dt);
      s.vx *= damp;
      s.vz *= damp;
      s.vy = s.vy * damp - s.gravity * dt;
      this.dustPositions[i * 3] += s.vx * dt;
      this.dustPositions[i * 3 + 1] += s.vy * dt;
      this.dustPositions[i * 3 + 2] += s.vz * dt;
      const fade = s.life <= 0 ? 0 : Math.min(1, s.life / 0.4);
      this.dustColors.set([s.r * fade, s.g * fade, s.b * fade], i * 3);
      if (s.life > 0) alive++;
    }
    this.dustGeometry.getAttribute("position").needsUpdate = true;
    this.dustGeometry.getAttribute("color").needsUpdate = true;

    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const s = this.confettiState[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      s.v.y -= s.gravity * dt;
      s.v.multiplyScalar(1 - Math.min(1, 0.9 * dt));
      s.p.addScaledVector(s.v, dt);
      s.rot.x += s.spin.x * dt;
      s.rot.y += s.spin.y * dt;
      s.rot.z += s.spin.z * dt;
      const visible = s.life > 0 && s.p.y > -0.1;
      if (!visible) s.life = 0;
      this.dummy.position.copy(s.p);
      this.dummy.rotation.copy(s.rot);
      this.dummy.scale.setScalar(visible ? Math.min(1, s.life / 0.4) : 0);
      this.dummy.updateMatrix();
      this.confetti.setMatrixAt(i, this.dummy.matrix);
      if (visible) alive++;
    }
    this.confetti.instanceMatrix.needsUpdate = true;
    this.alive = alive;
  }
}
