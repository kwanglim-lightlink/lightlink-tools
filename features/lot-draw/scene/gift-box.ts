import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { PrizeCounts, PrizeTier } from "../types";
import { BOX_H, BOX_W, TIER_SCALE, prizePile } from "./prize-pile";
import { TAU, canvasTexture, seeded, shadowed } from "./util";

const WALL = 0.03;
const LID_H = 0.16;

const TIERS: readonly PrizeTier[] = [1, 2, 3];

type BoxLook = {
  ribbon: string;
  ribbonMetal: number;
  paper: (g: CanvasRenderingContext2D, s: number) => void;
};

function sparkle(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const r = k % 2 ? size * 0.28 : size;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}

function snowflake(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  g.lineWidth = size * 0.2;
  g.lineCap = "round";
  for (let arm = 0; arm < 3; arm++) {
    const a = (arm * Math.PI) / 3;
    g.beginPath();
    g.moveTo(x - Math.cos(a) * size, y - Math.sin(a) * size);
    g.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size);
    g.stroke();
  }
}

/** 어긋난 격자에 무늬를 찍는다. 이어 붙여도 끊기지 않게 한 칸 안에서만 흔든다. */
function scatter(
  s: number,
  cells: number,
  seed: number,
  stamp: (x: number, y: number, pick: number) => void,
): void {
  const rnd = seeded(seed);
  const cell = s / cells;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x =
        (col + 0.5 + (row % 2 ? 0.5 : 0)) * cell + (rnd() - 0.5) * cell * 0.18;
      const y = (row + 0.5) * cell + (rnd() - 0.5) * cell * 0.18;
      stamp(x % s, y, rnd());
    }
  }
}

const LOOKS: Record<PrizeTier, BoxLook> = {
  1: {
    ribbon: "#f0c45a",
    ribbonMetal: 0.5,
    paper(g, s) {
      g.fillStyle = "#c81f1f";
      g.fillRect(0, 0, s, s);
      scatter(s, 6, 11, (x, y, pick) => {
        g.fillStyle = pick < 0.5 ? "#f6cf6a" : "#e9a93a";
        if (pick < 0.62) sparkle(g, x, y, s * 0.03);
        else {
          g.beginPath();
          g.arc(x, y, s * 0.01, 0, TAU);
          g.fill();
        }
      });
    },
  },
  2: {
    ribbon: "#c8201f",
    ribbonMetal: 0.15,
    paper(g, s) {
      g.fillStyle = "#f4e4bd";
      g.fillRect(0, 0, s, s);
      scatter(s, 7, 23, (x, y, pick) => {
        g.fillStyle = pick < 0.7 ? "#dcae4c" : "#c8201f";
        g.beginPath();
        g.arc(x, y, s * (pick < 0.7 ? 0.019 : 0.012), 0, TAU);
        g.fill();
      });
    },
  },
  3: {
    ribbon: "#f0c45a",
    ribbonMetal: 0.5,
    paper(g, s) {
      g.fillStyle = "#3a9434";
      g.fillRect(0, 0, s, s);
      scatter(s, 6, 37, (x, y, pick) => {
        g.strokeStyle = g.fillStyle = pick < 0.5 ? "#f6dc8c" : "#e8f4dc";
        if (pick < 0.7) snowflake(g, x, y, s * 0.028);
        else {
          g.beginPath();
          g.arc(x, y, s * 0.009, 0, TAU);
          g.fill();
        }
      });
    },
  },
};

function paperTexture(tier: PrizeTier): THREE.CanvasTexture {
  const texture = canvasTexture(512, 512, (g, s) => LOOKS[tier].paper(g, s));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = 4;
  return texture;
}

/** 중심선과 폭 방향으로 리본 띠를 만든다. 양면 재질과 함께 쓴다. */
function ribbonStrip(
  points: THREE.Vector3[],
  sides: THREE.Vector3[],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  points.forEach((p, i) => {
    positions.push(
      p.x - sides[i].x,
      p.y - sides[i].y,
      p.z - sides[i].z,
      p.x + sides[i].x,
      p.y + sides[i].y,
      p.z + sides[i].z,
    );
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 매듭에서 나가 둥글게 돌아오는 고리 한 개. heading은 고리가 뻗는 수평 방향 각. */
function bowLoop(
  length: number,
  height: number,
  width: number,
  tilt: number,
  heading: number,
): THREE.BufferGeometry {
  const steps = 30;
  const points: THREE.Vector3[] = [];
  const sides: THREE.Vector3[] = [];
  const out = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const across = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const along = length * Math.sin(Math.PI * t);
    const lift = height * 0.5 * Math.sin(TAU * t);
    const x = along * Math.cos(tilt) - lift * Math.sin(tilt);
    const y = along * Math.sin(tilt) + lift * Math.cos(tilt);
    points.push(
      out
        .clone()
        .multiplyScalar(x)
        .setY(y + 0.05),
    );
    // 매듭 쪽은 좁게 묶이고 고리 끝에서 넓어진다
    sides.push(
      across
        .clone()
        .multiplyScalar(
          (width / 2) * (0.45 + 0.55 * Math.pow(Math.sin(Math.PI * t), 0.6)),
        ),
    );
  }
  return ribbonStrip(points, sides);
}

function bowTail(
  length: number,
  width: number,
  heading: number,
): THREE.BufferGeometry {
  const steps = 14;
  const points: THREE.Vector3[] = [];
  const sides: THREE.Vector3[] = [];
  const out = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const across = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push(
      out
        .clone()
        .multiplyScalar(length * t)
        .setY(
          0.06 * (1 - t) * (1 - t) + 0.012 + 0.02 * Math.sin(t * Math.PI * 2.4),
        ),
    );
    sides.push(across.clone().multiplyScalar((width / 2) * (0.6 + 0.4 * t)));
  }
  return ribbonStrip(points, sides);
}

/** 뚜껑 윗면(y=0)에 얹는 리본 매듭. 아래 큰 고리 둘, 그 위 작은 고리 둘, 앞으로 늘어진 꼬리 둘. */
function bowGeometry(): THREE.BufferGeometry {
  const knot = new THREE.SphereGeometry(0.085, 18, 14)
    .scale(0.85, 0.75, 1.1)
    .translate(0, 0.085, 0);
  knot.deleteAttribute("uv");
  return mergeGeometries([
    bowLoop(0.36, 0.24, 0.18, 0.42, Math.PI / 2),
    bowLoop(0.36, 0.24, 0.18, 0.42, -Math.PI / 2),
    bowLoop(0.25, 0.17, 0.14, 1.0, Math.PI / 2 - 0.25),
    bowLoop(0.25, 0.17, 0.14, 1.0, -Math.PI / 2 + 0.25),
    bowTail(0.46, 0.13, 0.62),
    bowTail(0.44, 0.13, -0.68),
    knot,
  ]);
}

function tagTexture(tier: PrizeTier, fontFamily: string): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 4, 0, TAU);
    g.fillStyle = "#e0b352";
    g.fill();
    g.beginPath();
    g.arc(s / 2, s / 2, s / 2 - 20, 0, TAU);
    g.fillStyle = "#fffaea";
    g.fill();
    g.fillStyle = "#8a1c1c";
    g.font = `104px ${fontFamily}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(`${tier}등`, s / 2, s / 2 + 6);
  });
}

export type HeroBox = {
  /** 연출이 움직이는 손잡이. 등수별 크기는 이 안쪽에서 따로 맞추므로 scale 1이 제 크기다. */
  group: THREE.Group;
  /** 지금 등수의 상자 배율. 상자 높이나 입구 위치를 잴 때 곱한다. */
  size: number;
  /** 네 옆면의 경첩. rotation.x를 키우면 바깥으로 펼쳐진다. */
  hinges: THREE.Group[];
  /** 뒤쪽 모서리를 축으로 삼은 뚜껑. rotation.x가 음수면 앞이 들린다. */
  lidPivot: THREE.Group;
  ribbon: THREE.MeshStandardMaterial;
  innerLight: THREE.PointLight;
  beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  papers: Record<PrizeTier, THREE.Texture>;
  bow: THREE.BufferGeometry;
  setTier(tier: PrizeTier): void;
  resetPose(): void;
  drawTags(fontFamily: string): void;
};

export function createHeroBox(): HeroBox {
  const group = new THREE.Group();
  const sized = new THREE.Group();
  group.add(sized);
  const papers = { 1: paperTexture(1), 2: paperTexture(2), 3: paperTexture(3) };
  const body = new THREE.MeshStandardMaterial({
    color: "#e4e4e4",
    roughness: 0.58,
    metalness: 0.04,
  });
  const lidPaper = new THREE.MeshStandardMaterial({
    roughness: 0.52,
    metalness: 0.04,
  });
  const ribbon = new THREE.MeshStandardMaterial({
    roughness: 0.32,
    emissive: "#ffcf70",
    emissiveIntensity: 0,
    side: THREE.DoubleSide,
  });
  const tag = new THREE.MeshBasicMaterial({ transparent: true });
  const tags: Partial<Record<PrizeTier, THREE.Texture>> = {};
  let currentTier: PrizeTier = 3;

  const floor = shadowed(
    new THREE.Mesh(new THREE.BoxGeometry(BOX_W, WALL, BOX_W), body),
  );
  floor.position.y = WALL / 2;
  sized.add(floor);

  const hinges: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const side = new THREE.Group();
    side.rotation.y = (i * Math.PI) / 2;
    const hinge = new THREE.Group();
    hinge.position.set(0, WALL, BOX_W / 2);
    const panel = shadowed(
      new THREE.Mesh(new THREE.BoxGeometry(BOX_W, BOX_H, WALL), body),
    );
    panel.position.y = BOX_H / 2;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, BOX_H, WALL + 0.014),
      ribbon,
    );
    band.position.y = BOX_H / 2;
    hinge.add(panel, band);
    if (i === 0) {
      const seal = new THREE.Mesh(new THREE.CircleGeometry(0.25, 48), tag);
      seal.position.set(0, BOX_H / 2, WALL / 2 + 0.016);
      hinge.add(seal);
    }
    side.add(hinge);
    sized.add(side);
    hinges.push(hinge);
  }

  const lidPivot = new THREE.Group();
  const lid = new THREE.Group();
  lid.position.z = BOX_W / 2;
  const top = shadowed(
    new THREE.Mesh(
      new RoundedBoxGeometry(BOX_W + 0.1, LID_H, BOX_W + 0.1, 3, 0.022),
      lidPaper,
    ),
  );
  top.position.y = LID_H / 2;
  const bandA = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, LID_H + 0.012, BOX_W + 0.112),
    ribbon,
  );
  const bandB = new THREE.Mesh(
    new THREE.BoxGeometry(BOX_W + 0.112, LID_H + 0.012, 0.2),
    ribbon,
  );
  bandA.position.y = bandB.position.y = LID_H / 2;
  const bow = bowGeometry();
  const bowMesh = new THREE.Mesh(bow, ribbon);
  bowMesh.position.y = LID_H;
  bowMesh.castShadow = true;
  lid.add(top, bandA, bandB, bowMesh);
  lidPivot.add(lid);
  sized.add(lidPivot);

  const innerLight = new THREE.PointLight("#ffe2a0", 0, 9, 2);
  innerLight.position.set(0, 0.7, 0);
  sized.add(innerLight);

  const beamMap = canvasTexture(8, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(255,226,150,0)");
    grad.addColorStop(0.55, "rgba(255,226,150,.3)");
    grad.addColorStop(1, "rgba(255,238,190,1)");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 0.42, 6, 48, 1, true).translate(0, 3, 0),
    new THREE.MeshBasicMaterial({
      map: beamMap,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    }),
  );
  beam.position.y = 0.25;
  sized.add(beam);

  const box: HeroBox = {
    group,
    size: TIER_SCALE[3],
    hinges,
    lidPivot,
    ribbon,
    innerLight,
    beam,
    papers,
    bow,
    setTier(tier) {
      currentTier = tier;
      box.size = TIER_SCALE[tier];
      sized.scale.setScalar(box.size);
      body.map = lidPaper.map = papers[tier];
      body.needsUpdate = lidPaper.needsUpdate = true;
      ribbon.color.set(LOOKS[tier].ribbon);
      ribbon.metalness = LOOKS[tier].ribbonMetal;
      tag.map = tags[tier] ?? null;
      tag.needsUpdate = true;
    },
    resetPose() {
      group.rotation.set(0, 0, 0);
      group.scale.setScalar(1);
      hinges.forEach((hinge) => {
        hinge.rotation.x = 0;
      });
      lidPivot.position.set(0, BOX_H + WALL, -BOX_W / 2);
      lidPivot.rotation.set(0, 0, 0);
      lidPivot.visible = true;
      ribbon.emissiveIntensity = 0;
      innerLight.intensity = 0;
      beam.material.opacity = 0;
    },
    drawTags(fontFamily) {
      for (const tier of TIERS) {
        tags[tier]?.dispose();
        tags[tier] = tagTexture(tier, fontFamily);
      }
      box.setTier(currentTier);
    },
  };
  box.resetPose();
  return box;
}

function candyCane(): THREE.Mesh {
  const points: THREE.Vector3[] = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.45, 0),
    new THREE.Vector3(0, 0.8, 0),
  ];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI * 1.1;
    points.push(
      new THREE.Vector3(0.15 - Math.cos(a) * 0.15, 0.8 + Math.sin(a) * 0.15, 0),
    );
  }
  const stripes = canvasTexture(64, 64, (g, s) => {
    g.fillStyle = "#fbf6ee";
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#d0202a";
    // 둘레를 한 바퀴 돌면 정확히 한 주기만큼 밀려야 이음매 없이 나선이 이어진다
    for (const shift of [-s, 0]) {
      g.beginPath();
      g.moveTo(shift, 0);
      g.lineTo(shift + s / 2, 0);
      g.lineTo(shift + s * 1.5, s);
      g.lineTo(shift + s, s);
      g.fill();
    }
  });
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  stripes.repeat.set(7, 1);
  return shadowed(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.05, 12),
      new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.25 }),
    ),
  );
}

/** 트리 둘레에 쌓아 두는 경품 더미와 지팡이 사탕. 상자의 개수와 크기가 실제 경품과 같다. */
export function createDecor(hero: HeroBox, counts: PrizeCounts): THREE.Group {
  const group = new THREE.Group();
  const materials = new Map<
    PrizeTier,
    { paper: THREE.MeshStandardMaterial; ribbon: THREE.MeshStandardMaterial }
  >();
  const materialsOf = (tier: PrizeTier) => {
    let found = materials.get(tier);
    if (!found) {
      found = {
        paper: new THREE.MeshStandardMaterial({
          map: hero.papers[tier],
          roughness: 0.6,
        }),
        ribbon: new THREE.MeshStandardMaterial({
          color: LOOKS[tier].ribbon,
          roughness: 0.35,
          metalness: LOOKS[tier].ribbonMetal,
          side: THREE.DoubleSide,
        }),
      };
      materials.set(tier, found);
    }
    return found;
  };

  for (const spot of prizePile(counts)) {
    const w = BOX_W * spot.scale;
    const h = BOX_H * spot.scale;
    const { paper, ribbon } = materialsOf(spot.tier);
    const gift = new THREE.Group();
    const lidH = LID_H * spot.scale;
    const body = shadowed(
      new THREE.Mesh(new RoundedBoxGeometry(w, h, w, 2, 0.015), paper),
    );
    body.position.y = h / 2;
    const lid = shadowed(
      new THREE.Mesh(
        new RoundedBoxGeometry(w + 0.06, lidH, w + 0.06, 2, 0.015),
        paper,
      ),
    );
    lid.position.y = h - lidH / 2 + 0.01;
    const bandW = w * 0.2;
    const bandA = new THREE.Mesh(
      new THREE.BoxGeometry(bandW, h + 0.024, w + 0.072),
      ribbon,
    );
    const bandB = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.072, h + 0.024, bandW),
      ribbon,
    );
    bandA.position.y = bandB.position.y = h / 2;
    const bow = new THREE.Mesh(hero.bow, ribbon);
    bow.position.y = h + 0.02;
    bow.scale.setScalar(spot.scale);
    bow.castShadow = true;
    gift.add(body, lid, bandA, bandB, bow);
    gift.position.set(spot.x, 0, spot.z);
    gift.rotation.y = spot.turn;
    group.add(gift);
  }

  const caneA = candyCane();
  caneA.position.set(-5.25, -0.05, 0.1);
  caneA.rotation.set(0.1, 0.6, 0.22);
  const caneB = candyCane();
  caneB.position.set(5.25, -0.05, 0.2);
  caneB.rotation.set(0.08, 2.4, 0.2);
  group.add(caneA, caneB);
  return group;
}
