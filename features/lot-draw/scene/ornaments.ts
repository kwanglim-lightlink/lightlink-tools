import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Participant, Ticket } from "../types";
import type { Tree } from "./tree";
import { TAU, canvasTexture, seeded } from "./util";

export type Ornament = {
  ticket: Ticket;
  participant: Participant;
  /** 트리 묶음 기준 좌표 */
  position: THREE.Vector3;
  /** 트리를 -phi만큼 돌리면 정면(+z)에 온다 */
  phi: number;
  alive: boolean;
  onTree: boolean;
  style: number;
  slot: number;
  capSlot: number;
  flash: number;
  hover: boolean;
};

/** 인스턴스에서 떼어 낸 구슬. 날아가거나 혼자 빛나야 할 때 쓴다. */
export type OrnamentActor = {
  ornament: Ornament;
  object: THREE.Group;
  material: THREE.MeshStandardMaterial;
};

export class OrnamentPlacementError extends Error {
  constructor() {
    super("오너먼트를 걸 자리를 찾지 못했어요.");
    this.name = "OrnamentPlacementError";
  }
}

type Style = {
  color: string;
  glow: string;
  metalness: number;
  roughness: number;
  weight: number;
  pattern?: (g: CanvasRenderingContext2D, w: number, h: number) => void;
};

const STYLES: readonly Style[] = [
  {
    color: "#e01b24",
    glow: "#e01b24",
    metalness: 0.55,
    roughness: 0.18,
    weight: 22,
  },
  {
    color: "#f2b632",
    glow: "#a8760c",
    metalness: 0.85,
    roughness: 0.2,
    weight: 20,
  },
  // 밝은 색은 조금만 빛내도 하얗게 날아가서 발광색을 어둡게 잡는다
  {
    color: "#fbf0d6",
    glow: "#5e5238",
    metalness: 0.12,
    roughness: 0.3,
    weight: 16,
  },
  {
    color: "#b3122e",
    glow: "#b3122e",
    metalness: 0.6,
    roughness: 0.3,
    weight: 14,
  },
  {
    color: "#ffffff",
    glow: "#e01b24",
    metalness: 0.5,
    roughness: 0.2,
    weight: 14,
    pattern(g, w, h) {
      g.fillStyle = "#d51a22";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#f6c64a";
      g.fillRect(0, h * 0.3, w, h * 0.045);
      g.fillRect(0, h * 0.655, w, h * 0.045);
      g.strokeStyle = "#fff0c9";
      g.lineWidth = h * 0.03;
      g.lineJoin = "round";
      g.beginPath();
      const teeth = 16;
      for (let i = 0; i <= teeth; i++)
        g.lineTo((i / teeth) * w, h * (i % 2 ? 0.41 : 0.59));
      g.stroke();
    },
  },
  {
    color: "#ffffff",
    glow: "#5e5238",
    metalness: 0.15,
    roughness: 0.26,
    weight: 14,
    pattern(g, w, h) {
      g.fillStyle = "#f5ead0";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#c8201f";
      g.fillRect(0, h * 0.27, w, h * 0.035);
      g.fillRect(0, h * 0.695, w, h * 0.035);
      g.strokeStyle = "#c8201f";
      g.lineWidth = h * 0.022;
      g.lineCap = "round";
      const flakes = 8;
      for (let i = 0; i < flakes; i++) {
        const cx = ((i + 0.5) / flakes) * w;
        const cy = h / 2;
        for (let arm = 0; arm < 3; arm++) {
          const a = (arm * Math.PI) / 3;
          // 구의 UV는 가로가 세로의 두 배라서 가로 길이를 반으로 줄여야 눈꽃이 둥글게 보인다
          const dx = Math.cos(a) * h * 0.055;
          const dy = Math.sin(a) * h * 0.11;
          g.beginPath();
          g.moveTo(cx - dx, cy - dy);
          g.lineTo(cx + dx, cy + dy);
          g.stroke();
        }
      }
      g.fillStyle = "#e0b352";
      for (let i = 0; i < flakes; i++) {
        g.beginPath();
        g.arc((i / flakes) * w, h / 2, h * 0.022, 0, TAU);
        g.fill();
      }
    },
  },
];

const ENV_BOOST = 3;
const CAP_COLOR = "#e8c463";

function capGeometry(): THREE.BufferGeometry {
  const collar = new THREE.CylinderGeometry(0.24, 0.3, 0.26, 14).translate(
    0,
    1.08,
    0,
  );
  const ring = new THREE.TorusGeometry(0.13, 0.035, 6, 14).translate(0, 1.3, 0);
  return mergeGeometries([collar, ring]);
}

/** 티켓 수에 맞춰 구슬 크기를 줄여 트리에 겹치지 않게 건다. */
function radiusFor(count: number): number {
  return THREE.MathUtils.clamp(
    1.3 / Math.sqrt(Math.max(1, count)),
    0.045,
    0.14,
  );
}

export class OrnamentField {
  readonly ornaments: Ornament[] = [];
  readonly radius: number;

  private readonly tree: Tree;
  private readonly styleMeshes: THREE.InstancedMesh[] = [];
  private readonly styleMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly baseColors: THREE.Color[] = STYLES.map(
    (s) => new THREE.Color(s.color),
  );
  private readonly capMesh: THREE.InstancedMesh;
  private readonly capMaterial = new THREE.MeshStandardMaterial({
    color: CAP_COLOR,
    metalness: 0.9,
    roughness: 0.3,
  });
  private readonly actorCapMaterial = this.capMaterial.clone();
  private readonly sphere = new THREE.SphereGeometry(1, 22, 16);
  private readonly fineSphere = new THREE.SphereGeometry(1, 48, 32);
  private readonly cap = capGeometry();
  private readonly actors = new Set<OrnamentActor>();
  private readonly flashing = new Set<Ornament>();
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private hovered: string | null = null;

  constructor(
    tree: Tree,
    participants: readonly Participant[],
    tickets: readonly Ticket[],
  ) {
    this.tree = tree;
    this.radius = radiusFor(tickets.length);
    const rnd = seeded(20261220);
    const byId = new Map(participants.map((p) => [p.id, p]));

    // 한 사람의 티켓이 한곳에 몰리지 않도록 섞어서 건다
    const shuffled = [...tickets];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const spots = this.placeSpots(shuffled.length, rnd);
    const perStyle = STYLES.map(() => 0);
    const totalWeight = STYLES.reduce((sum, s) => sum + s.weight, 0);
    shuffled.forEach((ticket, index) => {
      const participant = byId.get(ticket.participantId);
      if (!participant) throw new Error(`명단에 없는 티켓이에요: ${ticket.id}`);
      let roll = rnd() * totalWeight;
      let style = 0;
      while (style < STYLES.length - 1 && roll > STYLES[style].weight)
        roll -= STYLES[style++].weight;
      this.ornaments.push({
        ticket,
        participant,
        position: spots[index].position,
        phi: spots[index].phi,
        alive: true,
        onTree: true,
        style,
        slot: perStyle[style]++,
        capSlot: index,
        flash: 0,
        hover: false,
      });
    });

    STYLES.forEach((style, i) => {
      const material = new THREE.MeshStandardMaterial({
        color: style.color,
        metalness: style.metalness,
        roughness: style.roughness,
        envMapIntensity: ENV_BOOST,
      });
      if (style.pattern) {
        material.map = canvasTexture(512, 256, style.pattern);
        material.map.wrapS = THREE.RepeatWrapping;
        material.map.anisotropy = 4;
      }
      this.styleMaterials.push(material);
      const mesh = new THREE.InstancedMesh(
        this.sphere,
        material,
        Math.max(1, perStyle[i]),
      );
      mesh.count = perStyle[i];
      mesh.castShadow = true;
      this.styleMeshes.push(mesh);
      tree.group.add(mesh);
    });
    this.capMesh = new THREE.InstancedMesh(
      this.cap,
      this.capMaterial,
      Math.max(1, this.ornaments.length),
    );
    this.capMesh.count = this.ornaments.length;
    tree.group.add(this.capMesh);

    const white = new THREE.Color(1, 1, 1);
    for (const o of this.ornaments) {
      this.writeMatrix(o, true);
      this.styleMeshes[o.style].setColorAt(o.slot, white);
    }
    this.flushMatrices();
  }

  private placeSpots(
    count: number,
    rnd: () => number,
  ): { position: THREE.Vector3; phi: number }[] {
    // Mitchell best-candidate: 후보 중 기존 점들과 가장 먼 점을 골라 고르게 퍼뜨린다
    const candidates = count > 400 ? 12 : count > 150 ? 24 : 50;
    const spots: { position: THREE.Vector3; phi: number }[] = [];
    const probe = new THREE.Vector3();
    for (let n = 0; n < count; n++) {
      let best: { position: THREE.Vector3; phi: number } | null = null;
      let bestDistance = -1;
      for (let c = 0; c < candidates; c++) {
        const phi = this.tree.sampleOrnamentSpot(rnd, this.radius, probe);
        let nearest = Infinity;
        for (const spot of spots)
          nearest = Math.min(nearest, spot.position.distanceToSquared(probe));
        if (nearest > bestDistance) {
          bestDistance = nearest;
          best = { position: probe.clone(), phi };
        }
      }
      if (!best) throw new OrnamentPlacementError();
      spots.push(best);
    }
    return spots;
  }

  private writeMatrix(o: Ornament, visible: boolean): void {
    this.dummy.position.copy(o.position);
    this.dummy.scale.setScalar(visible ? this.radius : 0);
    this.dummy.updateMatrix();
    this.styleMeshes[o.style].setMatrixAt(o.slot, this.dummy.matrix);
    this.capMesh.setMatrixAt(o.capSlot, this.dummy.matrix);
  }

  private flushMatrices(): void {
    for (const mesh of this.styleMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.capMesh.instanceMatrix.needsUpdate = true;
  }

  private paint(o: Ornament): void {
    const boost = 1 + Math.max(o.flash * 1.3, o.hover ? 0.9 : 0);
    const mesh = this.styleMeshes[o.style];
    mesh.setColorAt(o.slot, this.tint.setScalar(boost));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  get remaining(): Ornament[] {
    return this.ornaments.filter((o) => o.alive);
  }

  findByTicket(ticketId: string): Ornament {
    const found = this.ornaments.find((o) => o.ticket.id === ticketId);
    if (!found) throw new Error(`트리에 없는 티켓이에요: ${ticketId}`);
    return found;
  }

  /** 인스턴스를 숨기고 같은 자리에 따로 움직일 수 있는 구슬을 세운다. */
  detach(o: Ornament): OrnamentActor {
    const style = STYLES[o.style];
    const source = this.styleMaterials[o.style];
    const material = new THREE.MeshStandardMaterial({
      color: this.baseColors[o.style],
      map: source.map,
      metalness: style.metalness,
      roughness: style.roughness,
      envMapIntensity: ENV_BOOST,
      emissive: style.glow,
      emissiveIntensity: 0,
    });
    const object = new THREE.Group();
    const ball = new THREE.Mesh(this.fineSphere, material);
    ball.castShadow = true;
    object.add(ball, new THREE.Mesh(this.cap, this.actorCapMaterial));
    object.position.copy(o.position);
    object.scale.setScalar(this.radius);
    this.tree.group.add(object);

    o.onTree = false;
    o.hover = false;
    this.writeMatrix(o, false);
    this.flushMatrices();

    const actor = { ornament: o, object, material };
    this.actors.add(actor);
    return actor;
  }

  release(actor: OrnamentActor): void {
    actor.object.removeFromParent();
    actor.material.dispose();
    this.actors.delete(actor);
  }

  /** 당첨 구슬만 돋보이도록 나머지를 어둡게 한다. k는 밝기 배율. */
  setDim(k: number): void {
    this.styleMaterials.forEach((material, i) => {
      material.color.copy(this.baseColors[i]).multiplyScalar(k);
      material.envMapIntensity = ENV_BOOST * k;
    });
    this.capMaterial.color.set(CAP_COLOR).multiplyScalar(k);
  }

  flashRandom(): void {
    if (this.ornaments.length === 0) return;
    const o = this.ornaments[Math.floor(Math.random() * this.ornaments.length)];
    if (!o.onTree) return;
    o.flash = 1.6;
    this.flashing.add(o);
  }

  setHover(participantId: string | null): void {
    if (participantId === this.hovered) return;
    this.hovered = participantId;
    for (const o of this.ornaments) {
      const hover = o.onTree && o.participant.id === participantId;
      if (hover === o.hover) continue;
      o.hover = hover;
      if (o.onTree) this.paint(o);
    }
  }

  update(dt: number): void {
    for (const o of this.flashing) {
      o.flash = Math.max(0, o.flash - dt * 5);
      if (o.onTree) this.paint(o);
      if (o.flash === 0) this.flashing.delete(o);
    }
  }

  worldPosition(o: Ornament, out: THREE.Vector3): THREE.Vector3 {
    return this.tree.group.localToWorld(out.copy(o.position));
  }

  /** 광선에 가장 먼저 닿는, 카메라 쪽을 향한 구슬을 찾는다. */
  hitTest(ray: THREE.Ray): Ornament | null {
    const center = new THREE.Vector3();
    const sphere = new THREE.Sphere(center, this.radius * 1.3);
    const axis = this.tree.group.getWorldPosition(new THREE.Vector3());
    let best: Ornament | null = null;
    let bestDistance = Infinity;
    for (const o of this.ornaments) {
      if (!o.onTree) continue;
      this.worldPosition(o, center);
      // 트리 뒤쪽에 걸린 구슬은 잎에 가려 보이지 않는다
      const facing =
        (center.x - axis.x) * -ray.direction.x +
        (center.z - axis.z) * -ray.direction.z;
      if (facing < 0.1) continue;
      if (!ray.intersectsSphere(sphere)) continue;
      const distance = center.distanceToSquared(ray.origin);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = o;
      }
    }
    return best;
  }

  dispose(): void {
    for (const actor of [...this.actors]) this.release(actor);
    for (const mesh of this.styleMeshes) mesh.removeFromParent();
    this.capMesh.removeFromParent();
    for (const material of this.styleMaterials) {
      material.map?.dispose();
      material.dispose();
    }
    this.capMaterial.dispose();
    this.actorCapMaterial.dispose();
    this.sphere.dispose();
    this.fineSphere.dispose();
    this.cap.dispose();
    for (const mesh of [...this.styleMeshes, this.capMesh]) mesh.dispose();
  }
}
