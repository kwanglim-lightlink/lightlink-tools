import * as THREE from "three";
import { TAU, canvasTexture, seeded, shadowed } from "./util";

type Tier = { y: number; r: number; h: number; lobes: number; phase: number };

/** 아래에서 위로 쌓은 가지 층. y는 밑단 높이, r은 밑단 반지름, h는 층 높이. */
const TIERS: readonly Tier[] = [
  { y: 0.85, r: 2.2, h: 2.4, lobes: 13, phase: 0.0 },
  { y: 1.52, r: 1.9, h: 2.1, lobes: 12, phase: 1.1 },
  { y: 2.19, r: 1.6, h: 1.8, lobes: 11, phase: 2.3 },
  { y: 2.86, r: 1.3, h: 1.5, lobes: 9, phase: 0.6 },
  { y: 3.52, r: 1.0, h: 1.2, lobes: 8, phase: 1.9 },
  { y: 4.16, r: 0.7, h: 1.1, lobes: 6, phase: 0.3 },
];
const TREE_TOP = 5.26;
const LOBE_OUT = 0.15;
const LOBE_IN = 0.05;
const droopOf = (t: Tier): number => 0.02 + 0.075 * t.r;

export type Tree = {
  /** 룰렛처럼 돌리는 묶음. 오너먼트도 여기에 단다. */
  group: THREE.Group;
  /**
   * 오너먼트를 걸 자리를 하나 고른다. 위층 치마에 가리지 않는 띠 안에서
   * 넓이에 비례해 고르고, 표면에서 구슬 반지름만큼 띄운 중심을 out에 쓴다.
   *
   * @returns 고른 자리의 각 theta
   */
  sampleOrnamentSpot(
    rnd: () => number,
    radius: number,
    out: THREE.Vector3,
  ): number;
  update(dt: number, clock: number, twinkle: boolean): void;
};

/** 가지 끝(1)과 가지 사이 골(0)을 오가는 값. */
function lobeTip(t: Tier, theta: number): number {
  return Math.pow(0.5 + 0.5 * Math.cos(t.lobes * theta + t.phase), 1.5);
}

function surfacePoint(
  t: Tier,
  theta: number,
  v: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const tip = lobeTip(t, theta);
  // 밑단에 가까울수록 가지 끝이 바깥으로 뻗고 아래로 처진다
  const fall = Math.pow(1 - v, 2.4);
  const radius =
    t.r * Math.pow(1 - v, 1.1) * (1 + (LOBE_OUT * tip - LOBE_IN) * fall);
  return out.set(
    Math.sin(theta) * radius,
    t.y + v * t.h - droopOf(t) * tip * fall,
    Math.cos(theta) * radius,
  );
}

function needleTexture(): THREE.CanvasTexture {
  const rnd = seeded(77);
  const texture = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#d9d9d9";
    g.fillRect(0, 0, w, h);
    g.lineCap = "round";
    for (let i = 0; i < 5200; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const len = 10 + rnd() * 22;
      const lean = (rnd() - 0.5) * 0.9;
      const shade = Math.floor(120 + rnd() * 135);
      g.strokeStyle = `rgb(${shade},${shade},${shade})`;
      g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.sin(lean) * len, y + Math.cos(lean) * len);
      g.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function tierGeometry(t: Tier, index: number): THREE.BufferGeometry {
  const radial = t.lobes * 14;
  const rows = 16;
  const under = 3;
  const cols = radial + 1;
  const ringCount = under + rows + 1;
  const positions = new Float32Array(ringCount * cols * 3);
  const colors = new Float32Array(ringCount * cols * 3);
  const uvs = new Float32Array(ringCount * cols * 2);

  const deep = new THREE.Color("#0d4a30");
  const mid = new THREE.Color("#1b7448");
  const bright = new THREE.Color("#3fae6c");
  const snow = new THREE.Color("#f3f8f6");
  const shade = new THREE.Color("#07271a");
  const color = new THREE.Color();
  const point = new THREE.Vector3();

  for (let ring = 0; ring < ringCount; ring++) {
    for (let i = 0; i < cols; i++) {
      const theta = (i / radial) * TAU;
      const k = ring * cols + i;
      if (ring < under) {
        // 밑면: 밑단에서 줄기 쪽으로 살짝 올라가며 말려 들어가는 어두운 면
        const inward = (under - ring) / under;
        surfacePoint(t, theta, 0, point);
        point.x *= 1 - 0.55 * inward;
        point.z *= 1 - 0.55 * inward;
        point.y += 0.2 * inward;
        color.copy(shade);
      } else {
        const v = (ring - under) / rows;
        surfacePoint(t, theta, v, point);
        const tip = lobeTip(t, theta);
        const fall = Math.pow(1 - v, 2.4);
        color.copy(mid).lerp(deep, THREE.MathUtils.smoothstep(v, 0.04, 0.42));
        color.lerp(bright, 0.75 * tip * fall);
        color.lerp(snow, 0.3 * snowAmount(t, index, theta, v));
      }
      positions.set([point.x, point.y, point.z], k * 3);
      colors.set([color.r, color.g, color.b], k * 3);
      uvs.set([(i / radial) * t.lobes * 0.9, (ring / rows) * t.h * 1.3], k * 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  finishRingGrid(geometry, ringCount, radial);
  return geometry;
}

/** 가지 끝에 소복이 얹힌 눈. 잎 표면에서 살짝 띄운 껍질을 만들고, 눈이 없는 곳은 알파로 잘라 낸다. */
function snowGeometry(t: Tier, index: number): THREE.BufferGeometry {
  const radial = t.lobes * 14;
  const rows = 10;
  const top = 0.4;
  const cols = radial + 1;
  const ringCount = rows + 2;
  const positions = new Float32Array(ringCount * cols * 3);
  const colors = new Float32Array(ringCount * cols * 4);
  const point = new THREE.Vector3();

  for (let ring = 0; ring < ringCount; ring++) {
    for (let i = 0; i < cols; i++) {
      const theta = (i / radial) * TAU;
      const k = ring * cols + i;
      // 첫 고리는 밑단 아래로 말려 들어가 눈 껍질의 단면을 막는다
      const v = ring === 0 ? 0 : ((ring - 1) / rows) * top;
      const amount = snowAmount(t, index, theta, v);
      surfacePoint(t, theta, v, point);
      const lift = ring === 0 ? -0.02 : 0.012 + 0.045 * amount;
      point.x += Math.sin(theta) * lift * 0.7;
      point.y += lift * 0.75;
      point.z += Math.cos(theta) * lift * 0.7;
      positions.set([point.x, point.y, point.z], k * 3);
      // 순백으로 두면 조명을 받아 빛 번짐 기준을 넘고 화면 전체가 뿌옇게 뜬다. 눈밭과 비슷한 밝기로 맞춘다.
      colors.set([0.72, 0.8, 0.78, amount], k * 4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4));
  finishRingGrid(geometry, ringCount, radial);
  return geometry;
}

function snowAmount(t: Tier, index: number, theta: number, v: number): number {
  const grain =
    0.08 * Math.sin(theta * 37 + index * 2.1) +
    0.06 * Math.sin(theta * 91 + v * 40);
  return THREE.MathUtils.smoothstep(
    lobeTip(t, theta) * Math.pow(1 - v, 2.4) + grain,
    0.42,
    0.78,
  );
}

/** 고리를 차례로 쌓은 정점 격자에 면과 법선을 채운다. */
function finishRingGrid(
  geometry: THREE.BufferGeometry,
  ringCount: number,
  radial: number,
): void {
  const cols = radial + 1;
  const indices: number[] = [];
  for (let ring = 0; ring < ringCount - 1; ring++) {
    for (let i = 0; i < radial; i++) {
      const a = ring * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // 첫 열과 끝 열은 같은 자리의 다른 정점이라 법선이 갈라져 이음매가 보인다. 평균으로 맞춘다.
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let ring = 0; ring < ringCount; ring++) {
    const first = ring * cols;
    const last = first + radial;
    a.fromBufferAttribute(normal, first)
      .add(b.fromBufferAttribute(normal, last))
      .normalize();
    normal.setXYZ(first, a.x, a.y, a.z);
    normal.setXYZ(last, a.x, a.y, a.z);
  }
}

/** 치마 가장자리에 삐죽 나온 잔가지. 매끈한 윤곽을 침엽수처럼 거칠게 만든다. */
function buildFringe(group: THREE.Group, needles: THREE.Texture): void {
  const rnd = seeded(4242);
  const spots: { tier: Tier; theta: number; v: number }[] = [];
  for (const t of TIERS) {
    const count = Math.round(t.lobes * 7);
    for (let i = 0; i < count; i++) {
      spots.push({
        tier: t,
        theta: ((i + rnd() * 0.8) / count) * TAU,
        v: rnd() * 0.05,
      });
    }
  }
  // 원뿔을 납작하게 눌러 잎사귀 모양으로 만든다. 눌린 쪽이 표면 법선을 향하도록 아래에서 방향을 잡는다.
  const geometry = new THREE.ConeGeometry(0.1, 0.4, 7, 1);
  geometry.translate(0, 0.2, 0);
  geometry.scale(1, 1, 0.3);
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: needles,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const dummy = new THREE.Object3D();
  const green = new THREE.Color();
  const dark = new THREE.Color("#145c3a");
  const light = new THREE.Color("#3aa566");
  spots.forEach((spot, i) => {
    const tip = lobeTip(spot.tier, spot.theta);
    surfacePoint(spot.tier, spot.theta, spot.v + 0.07, dummy.position);
    // 접선 축으로 먼저 눕히고 나서 둘레 방향으로 돌려야 납작한 면이 가지 표면에 붙는다
    const down = 0.55 + 0.35 * tip + (rnd() - 0.5) * 0.3;
    dummy.rotation.set(
      Math.atan2(1, -down),
      spot.theta + (rnd() - 0.5) * 0.5,
      0,
      "YXZ",
    );
    const size = (0.5 + rnd() * 0.4) * (0.55 + 0.2 * spot.tier.r);
    dummy.scale.set(size, size * (0.8 + 0.5 * tip), size);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    green.copy(dark).lerp(light, rnd() * 0.8);
    mesh.setColorAt(i, green);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function starGeometry(
  outer: number,
  inner: number,
  depth: number,
): THREE.BufferGeometry {
  const rim: THREE.Vector3[] = [];
  for (let k = 0; k < 10; k++) {
    const angle = Math.PI / 2 + (k * Math.PI) / 5;
    const radius = k % 2 ? inner : outer;
    rim.push(
      new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0),
    );
  }
  const front = new THREE.Vector3(0, 0, depth);
  const back = new THREE.Vector3(0, 0, -depth);
  const points: THREE.Vector3[] = [];
  for (let k = 0; k < 10; k++) {
    const a = rim[k];
    const b = rim[(k + 1) % 10];
    points.push(front, a, b, back, b, a);
  }
  // 정점을 공유하지 않아야 면마다 법선이 따로 잡혀 보석처럼 각이 진다
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

type Garland = { materials: THREE.MeshBasicMaterial[] };

function buildGarland(group: THREE.Group): Garland {
  const materials = [0, 1, 2].map(
    () => new THREE.MeshBasicMaterial({ toneMapped: false }),
  );
  const groups: THREE.Vector3[][] = [[], [], []];
  const wireMaterial = new THREE.MeshStandardMaterial({
    color: "#0a2f20",
    roughness: 0.8,
  });
  const point = new THREE.Vector3();
  let serial = 0;

  TIERS.forEach((t, index) => {
    const count = Math.round((TAU * t.r) / 0.21);
    const loop: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * TAU;
      const v = 0.075 + 0.04 * Math.sin(theta * 2 + index * 1.7);
      surfacePoint(t, theta, v, point);
      const p = point
        .clone()
        .add(
          new THREE.Vector3(
            Math.sin(theta),
            0.5,
            Math.cos(theta),
          ).multiplyScalar(0.035),
        );
      loop.push(p);
      groups[serial++ % 3].push(p);
    }
    const curve = new THREE.CatmullRomCurve3(loop, true);
    group.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, count * 3, 0.008, 5, true),
        wireMaterial,
      ),
    );
  });

  const bulb = new THREE.SphereGeometry(0.036, 10, 8);
  const dummy = new THREE.Object3D();
  groups.forEach((points, g) => {
    const mesh = new THREE.InstancedMesh(bulb, materials[g], points.length);
    points.forEach((p, i) => {
      dummy.position.copy(p);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    group.add(mesh);
  });
  return { materials };
}

export function createTree(glow: THREE.Texture): Tree {
  const group = new THREE.Group();
  const needles = needleTexture();
  const foliage = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    map: needles,
    bumpMap: needles,
    bumpScale: 1.4,
  });
  // 정점 색의 알파가 0.5 아래인 곳은 그리지 않아 눈 덩어리의 가장자리가 생긴다
  const snowCap = new THREE.MeshStandardMaterial({
    vertexColors: true,
    alphaTest: 0.5,
    roughness: 0.82,
    envMapIntensity: 0.5,
  });
  TIERS.forEach((t, index) => {
    group.add(shadowed(new THREE.Mesh(tierGeometry(t, index), foliage)));
    const snow = new THREE.Mesh(snowGeometry(t, index), snowCap);
    snow.receiveShadow = true;
    group.add(snow);
  });
  buildFringe(group, needles);

  const bark = canvasTexture(128, 256, (g, w, h) => {
    const rnd = seeded(9);
    g.fillStyle = "#6b4226";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle =
        rnd() < 0.5 ? "rgba(40,22,10,.55)" : "rgba(150,104,66,.4)";
      g.lineWidth = 1 + rnd() * 2.5;
      const x = rnd() * w;
      const y = rnd() * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rnd() - 0.5) * 6, y + 20 + rnd() * 50);
      g.stroke();
    }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  bark.repeat.set(3, 1);
  const trunk = shadowed(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.36, 1.1, 18),
      new THREE.MeshStandardMaterial({
        map: bark,
        bumpMap: bark,
        bumpScale: 2,
        roughness: 0.92,
      }),
    ),
  );
  trunk.position.y = 0.5;
  group.add(trunk);

  // 줄기 둘레에 쌓인 눈. 가장자리가 눈밭과 같은 높이·기울기로 끝나야 경계가 보이지 않는다.
  const moundRings = new THREE.RingGeometry(0.001, 2.6, 48, 14).rotateX(
    -Math.PI / 2,
  );
  const moundPosition = moundRings.getAttribute("position");
  for (let i = 0; i < moundPosition.count; i++) {
    const d = Math.hypot(moundPosition.getX(i), moundPosition.getZ(i));
    moundPosition.setY(
      i,
      0.004 +
        0.2 *
          Math.exp(-(d * d) / 0.75) *
          (1 - THREE.MathUtils.smoothstep(d, 1.6, 2.6)),
    );
  }
  moundRings.computeVertexNormals();
  const mound = new THREE.Mesh(
    moundRings,
    new THREE.MeshStandardMaterial({
      color: "#d3e2de",
      roughness: 0.95,
      envMapIntensity: 0.3,
    }),
  );
  mound.receiveShadow = true;
  group.add(mound);

  const garland = buildGarland(group);

  const star = new THREE.Group();
  star.position.y = TREE_TOP + 0.34;
  const starBody = new THREE.Mesh(
    starGeometry(0.44, 0.19, 0.17),
    new THREE.MeshStandardMaterial({
      color: "#ffd766",
      emissive: "#ffae1a",
      emissiveIntensity: 0.85,
      metalness: 0.65,
      roughness: 0.22,
    }),
  );
  const starGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: new THREE.Color(1.5, 1.05, 0.4),
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
  );
  starGlow.scale.setScalar(1.5);
  const holder = new THREE.Mesh(
    new THREE.ConeGeometry(0.07, 0.3, 10),
    new THREE.MeshStandardMaterial({
      color: "#e8c463",
      metalness: 0.85,
      roughness: 0.3,
    }),
  );
  holder.position.y = -0.36;
  star.add(starBody, starGlow, holder);
  group.add(star);

  // 위층 치마 밑으로 들어가는 구간은 정면에서 보이지 않아 오너먼트를 걸지 않는다
  const bands = TIERS.map((t, index) => {
    const above = TIERS[index + 1];
    const vMax = above ? (above.y - droopOf(above) - 0.1 - t.y) / t.h : 0.62;
    return { vMax, weight: t.r * vMax * t.h };
  });
  const bandTotal = bands.reduce((sum, band) => sum + band.weight, 0);

  const base = new THREE.Color(2.3, 1.7, 0.75);
  return {
    group,
    sampleOrnamentSpot(rnd, radius, out) {
      let roll = rnd() * bandTotal;
      let tier = 0;
      while (tier < bands.length - 1 && roll > bands[tier].weight)
        roll -= bands[tier++].weight;
      const theta = rnd() * TAU;
      surfacePoint(
        TIERS[tier],
        theta,
        0.012 + rnd() * (bands[tier].vMax - 0.012),
        out,
      );
      out.x += Math.sin(theta) * radius * 0.72;
      out.y += radius * 0.4;
      out.z += Math.cos(theta) * radius * 0.72;
      return theta;
    },
    update(dt, clock, twinkle) {
      // 한 바퀴를 다 돌리면 옆모습일 때 가시처럼 보여서 좌우로만 흔든다
      starBody.rotation.y = twinkle ? Math.sin(clock * 0.9) * 0.6 : 0;
      garland.materials.forEach((material, i) => {
        const wave = twinkle ? Math.sin(clock * 2.1 + (i * TAU) / 3) : 0;
        material.color.copy(base).multiplyScalar(0.7 + 0.3 * wave);
      });
    },
  };
}
