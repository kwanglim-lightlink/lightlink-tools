import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import {
  drawTicket,
  eligibleTickets,
  expandTickets,
  slotIndex,
} from "../lib/draw";
import { fitFontSize, widthInEm } from "../lib/fit";
import { secureRandomInt } from "../lib/random";
import { displayName } from "../lib/roster";
import { SoundBoard } from "../lib/sound";
import type {
  DrawPhase,
  Participant,
  PrizeCounts,
  PrizeTier,
  StageOrientation,
  Ticket,
  Winner,
} from "../types";
import { createEnvironment, type Environment } from "./environment";
import { createDecor, createHeroBox, type HeroBox } from "./gift-box";
import { OrnamentField, type Ornament, type OrnamentActor } from "./ornaments";
import { Particles } from "./particles";
import { BOX_H, BOX_W, HERO_Z } from "./prize-pile";
import { createTree, type Tree } from "./tree";
import {
  TAU,
  disposeTree,
  ease,
  rr,
  softSpriteTexture,
  type Easing,
} from "./util";

export type DrawSnapshot = {
  phase: DrawPhase;
  winners: Winner[];
  /** 이름 공개 연출까지 마친 당첨자 수 */
  revealed: number;
  /** 당첨자 칸에 이름이 들어간 사람 수. 공개 연출이 끝나야 늘어난다. */
  shown: number;
  ticketsLeft: number;
  peopleLeft: number;
  error: string | null;
  soundAvailable: boolean;
};

export type StageElements = {
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  banner: HTMLElement;
  bannerTitle: HTMLElement;
  bannerSub: HTMLElement;
  reveal: HTMLElement;
  revealBadge: HTMLElement;
  revealName: HTMLElement;
  revealSub: HTMLElement;
  toast: HTMLElement;
  tip: HTMLElement;
};

export type DirectorOptions = {
  elements: StageElements;
  participants: readonly Participant[];
  plan: readonly PrizeTier[];
  counts: PrizeCounts;
  /** 이어서 진행할 때 이미 뽑힌 당첨자 */
  winners: readonly Winner[];
  /** 그중 이름 공개까지 마친 수. 나머지는 이어서 진행할 때 상자를 다시 열어 공개한다. */
  revealed: number;
  eventTitle: string;
  fontFamily: string;
  orientation: StageOrientation;
  soundEnabled: boolean;
  ambientMotion: boolean;
  onChange(snapshot: DrawSnapshot): void;
  /** 당첨자가 정해진 직후(연출 시작 전)와 이름 공개가 끝난 뒤에 불린다. */
  onProgress(winners: Winner[], revealed: number): void;
};

export class WebGLUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super(
      "이 브라우저에서는 3D(WebGL)를 쓸 수 없어요. 크롬이나 엣지 최신 버전에서 열어 주세요.",
      options,
    );
    this.name = "WebGLUnavailableError";
  }
}

/** 화면을 떠난 뒤에 남은 연출을 끊는 신호. 사용자에게 보일 오류가 아니다. */
class DisposedSignal extends Error {}

type TierShow = {
  turns: number;
  spin: number;
  shake: number;
  dust: number;
  confetti: number;
  /** 멈출 듯하다가 한 번 더 움직이며 뜸을 들인다 */
  fake: boolean;
  /** 추첨하는 동안의 주변 조명(0~1). 낮을수록 트리와 상자만 무대 조명 속에 남는다. */
  houseLights: number;
  /** 흔들리는 동안 상자가 떠오르는 높이(상자 높이의 배수). 0이면 바닥에서만 흔들린다. */
  lift: number;
  /** 열리는 순간 화면이 번쩍이는 세기. 1이면 번쩍이지 않는다. */
  flash: number;
  shockwaves: number;
  cannons: number;
  fireworks: number;
  /** 금가루가 내리는 시간(ms) */
  rain: number;
};

/**
 * 등수가 높을수록 길고 화려하다. 3등은 밝은 무대에서 가볍게 열리고,
 * 2등은 조명이 내려간 채 상자가 떠올랐다 내려앉으며 열리고,
 * 1등은 암전 속에서 뜸을 들이다 불꽃놀이와 함께 열린다.
 */
const SHOW: Record<PrizeTier, TierShow> = {
  3: {
    turns: 2,
    spin: 2600,
    shake: 700,
    dust: 60,
    confetti: 50,
    fake: false,
    houseLights: 1,
    lift: 0,
    flash: 1,
    shockwaves: 0,
    cannons: 0,
    fireworks: 0,
    rain: 0,
  },
  2: {
    turns: 3.5,
    spin: 4600,
    shake: 1500,
    dust: 130,
    confetti: 170,
    fake: false,
    houseLights: 0.5,
    lift: 0.45,
    flash: 1.7,
    shockwaves: 1,
    cannons: 1,
    fireworks: 0,
    rain: 2000,
  },
  1: {
    turns: 5,
    spin: 7000,
    shake: 2800,
    dust: 230,
    confetti: 320,
    fake: true,
    houseLights: 0.16,
    lift: 1.15,
    flash: 2.8,
    shockwaves: 3,
    cannons: 3,
    fireworks: 16,
    rain: 9000,
  },
};

/** 이름 카드의 글자 크기(cqw)와, 긴 이름을 줄일 때 기준으로 삼는 카드 안쪽 너비 */
const CARD: Record<
  StageOrientation,
  Record<PrizeTier, { font: number; fit: number }>
> = {
  landscape: {
    1: { font: 11.5, fit: 44 },
    2: { font: 9, fit: 34 },
    3: { font: 7.6, fit: 28 },
  },
  portrait: {
    1: { font: 19, fit: 74 },
    2: { font: 16, fit: 66 },
    3: { font: 14, fit: 60 },
  },
};

/** 등수 안내 배너 제목의 기본 글자 크기(cqw)와 안쪽 너비 */
const BANNER: Record<
  StageOrientation,
  Record<PrizeTier, { font: number; fit: number }>
> = {
  landscape: {
    1: { font: 7.4, fit: 88 },
    2: { font: 6.4, fit: 88 },
    3: { font: 5.4, fit: 88 },
  },
  portrait: {
    1: { font: 12, fit: 88 },
    2: { font: 10.8, fit: 88 },
    3: { font: 9.6, fit: 88 },
  },
};

/** 이름 카드의 자간(.revealName의 letter-spacing)만큼 넓게 잡는다 */
const NAME_SPACING = 1.04;
/** 당첨자의 남은 티켓이 차례로 내려오기 시작하는 데 쓰는 최대 시간(ms) */
const KIN_WINDOW = 1500;
const REFLECTIONS = 0.3;
const BLOOM_STRENGTH = 0.5;
/** 상자로 날아갈 때 구슬을 이 크기로 맞춘다. 티켓이 많아 구슬이 작아도 잘 보이게 한다. */
const SHOWCASE_RADIUS = 0.135;
/** 이보다 세게 빛내면 구슬의 광택과 무늬가 단색으로 날아간다. 눈에 띄게 하는 일은 후광이 맡는다. */
const LIT_GLOW = 0.55;
const V3 = THREE.Vector3;

type Shot = { pos: THREE.Vector3; look: THREE.Vector3 };
type ShotName = "home" | "spin" | "box" | "boxIn" | "grand" | "finale";
type CameraRig = { fov: number } & Record<ShotName, Shot>;

/**
 * 가로(16:9)와 세로(9:16)에서 트리와 선물 상자가 잘리지 않고
 * 위아래 여백(제목·당첨자 판) 사이에 알맞게 놓이도록 방향별로 카메라 구도를 둔다.
 */
const RIG: Record<StageOrientation, CameraRig> = {
  landscape: {
    fov: 32,
    home: { pos: new V3(0, 2.6, 13.3), look: new V3(0, 2.3, 0) },
    spin: { pos: new V3(0, 2.65, 12.3), look: new V3(0, 2.3, 0) },
    box: { pos: new V3(0, 2.2, 10.2), look: new V3(0, 1.45, HERO_Z) },
    boxIn: { pos: new V3(0, 2.15, 9.5), look: new V3(0, 1.5, HERO_Z) },
    /** 1등 공개 뒤 하늘의 불꽃까지 한 화면에 담는 넓은 구도 */
    grand: { pos: new V3(0, 3.2, 14.8), look: new V3(0, 2.7, 0) },
    finale: { pos: new V3(0, 3.6, 14.6), look: new V3(0, 2.7, 0) },
  },
  portrait: {
    fov: 46,
    home: { pos: new V3(0, 2.9, 15.6), look: new V3(0, 1.15, 0) },
    spin: { pos: new V3(0, 2.9, 14.8), look: new V3(0, 1.25, 0) },
    box: { pos: new V3(0, 2.25, 10.8), look: new V3(0, 0.35, HERO_Z) },
    boxIn: { pos: new V3(0, 2.2, 10.0), look: new V3(0, 0.4, HERO_Z) },
    grand: { pos: new V3(0, 3.1, 17.4), look: new V3(0, 1.55, 0) },
    finale: { pos: new V3(0, 3.4, 17.2), look: new V3(0, 1.65, 0) },
  },
};

type Tween = {
  elapsed: number;
  ms: number;
  fn: (eased: number, raw: number) => void;
  easing: Easing;
  resolve: () => void;
  reject: (reason: Error) => void;
};

export class DrawDirector {
  private readonly el: StageElements;
  private readonly options: DirectorOptions;
  private readonly participantsById: Map<string, Participant>;
  private readonly tickets: Ticket[];
  private readonly reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  readonly sound: SoundBoard;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly environment: Environment;
  private readonly tree: Tree;
  private readonly ornaments: OrnamentField;
  private readonly hero: HeroBox;
  private readonly particles: Particles;
  private readonly halo: THREE.Sprite;
  private readonly cam: Shot;
  private readonly raycaster = new THREE.Raycaster();
  private readonly scratch = new V3();

  private orientation: StageOrientation;
  private currentShot: ShotName = "home";
  private activeReveal: { name: string; tier: PrizeTier } | null = null;

  private readonly tweens = new Set<Tween>();
  private readonly timers = new Set<number>();
  private readonly cleanups: (() => void)[] = [];
  private frame = 0;
  private running = false;
  private visible = true;
  private disposed = false;
  private lastTime = 0;
  private clock = 0;
  private width = 1;
  private height = 1;

  private ambient: boolean;
  private spinning = false;
  private dragX: number | null = null;
  private pointer: { x: number; y: number } | null = null;
  private hovered: Ornament | null = null;
  private haloActor: OrnamentActor | null = null;
  private trailActor: OrnamentActor | null = null;
  private rainUntil = 0;
  private dim = 1;
  private lights = 1;
  private jolt = 0;
  private camRun = 0;
  private revealRun = 0;

  private phase: DrawPhase = "idle";
  private winners: Winner[];
  private revealed: number;
  private shown: number;
  /** 프레임 루프에서 예외가 난 뒤에는 다시 그리지 않는다. 같은 예외가 매 프레임 반복되기 때문이다. */
  private broken = false;
  private boxTier: PrizeTier | null = null;
  private pending: Winner | null = null;
  private error: string | null = null;

  constructor(options: DirectorOptions) {
    this.options = options;
    this.el = options.elements;
    this.orientation = options.orientation;
    const initialRig = RIG[this.orientation];
    this.camera = new THREE.PerspectiveCamera(
      initialRig.fov,
      this.orientation === "portrait" ? 9 / 16 : 16 / 9,
      0.1,
      80,
    );
    this.cam = {
      pos: initialRig.home.pos.clone(),
      look: initialRig.home.look.clone(),
    };
    this.participantsById = new Map(options.participants.map((p) => [p.id, p]));
    this.tickets = expandTickets(options.participants);
    this.winners = [...options.winners];
    this.revealed = Math.min(options.revealed, this.winners.length);
    this.shown = this.revealed;
    if (this.winners.length > 0) this.phase = "revealed";
    this.ambient = options.ambientMotion;
    this.sound = new SoundBoard(() => this.emit());
    this.sound.enabled = options.soundEnabled;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.el.canvas,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch (cause) {
      throw new WebGLUnavailableError({ cause });
    }
    // 생성자가 던지면 호출한 쪽은 dispose할 인스턴스를 받지 못하므로,
    // 여기서부터 실패하면 그때까지 만든 GPU 자원과 이벤트 리스너를 직접 정리하고 나간다.
    try {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      this.renderer.toneMappingExposure = 1;

      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const room = new RoomEnvironment();
      this.scene.environment = pmrem.fromScene(room, 0.04).texture;
      this.scene.environmentIntensity = REFLECTIONS;
      room.dispose();
      pmrem.dispose();

      const glow = softSpriteTexture();
      this.environment = createEnvironment(this.scene, glow);
      this.tree = createTree(glow);
      this.scene.add(this.tree.group);
      this.ornaments = new OrnamentField(
        this.tree,
        options.participants,
        eligibleTickets(this.tickets, this.winners),
      );
      this.hero = createHeroBox();
      this.hero.group.position.set(0, 0, HERO_Z);
      this.hero.group.visible = false;
      this.hero.drawTags(options.fontFamily);
      this.scene.add(this.hero.group, createDecor(this.hero, options.counts));
      this.particles = new Particles(this.scene, glow);

      // 붉은 구슬은 밝기가 낮아 빛 번짐만으로는 티가 안 나서 금빛 후광을 따로 얹는다
      this.halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color: new THREE.Color(1.9, 1.3, 0.55),
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          fog: false,
        }),
      );
      this.halo.visible = false;
      this.scene.add(this.halo);

      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(
        new THREE.Vector2(512, 512),
        BLOOM_STRENGTH,
        0.7,
        1.15,
      );
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());

      this.bind();
      this.resize();
    } catch (error) {
      this.teardown();
      throw error;
    }
    this.emit();
    this.kick();

    // 웹폰트가 늦게 도착하면 상자 꼬리표 글자를 그 폰트로 다시 그린다
    document.fonts
      .load(`104px ${options.fontFamily}`, "1등2등3등")
      .then(() => {
        if (this.disposed) return;
        this.hero.drawTags(options.fontFamily);
        this.kick();
      })
      .catch((error: unknown) =>
        console.warn("꼬리표 글꼴을 불러오지 못해 기본 글꼴로 그려요.", error),
      );
  }

  /** 다음 단계로 진행한다. 연출 중이면 아무 일도 하지 않는다. */
  next(): void {
    if (
      this.phase === "busy" ||
      this.phase === "error" ||
      this.phase === "finale"
    )
      return;
    this.sound.unlock();
    this.step().catch((error: unknown) => {
      if (error instanceof DisposedSignal || this.disposed) return;
      console.error(error);
      this.error = error instanceof Error ? error.message : String(error);
      this.phase = "error";
      this.emit();
    });
  }

  setAmbient(on: boolean): void {
    this.ambient = on;
    this.kick();
  }

  setSound(on: boolean): void {
    this.sound.enabled = on;
    if (on) this.sound.unlock();
    this.emit();
  }

  setOrientation(orientation: StageOrientation): void {
    if (this.orientation === orientation) return;
    this.orientation = orientation;
    const rig = this.rig;
    this.camera.fov = rig.fov;
    this.camera.updateProjectionMatrix();
    if (this.phase !== "busy") {
      const target = rig[this.currentShot];
      this.cam.pos.copy(target.pos);
      this.cam.look.copy(target.look);
    }
    this.applyRevealFont();
    this.resize();
    this.kick();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    const stop = new DisposedSignal();
    for (const tween of this.tweens) tween.reject(stop);
    this.tweens.clear();
    for (const element of [this.el.banner, this.el.reveal, this.el.toast])
      this.clearAnimations(element);
    this.teardown();
  }

  /** 생성 도중 실패했을 때도 부르므로 아직 만들어지지 않은 것이 있을 수 있다. */
  private teardown(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups.length = 0;
    this.sound.dispose();
    (this.ornaments as OrnamentField | undefined)?.dispose();
    disposeTree(this.scene);
    if (this.scene.background instanceof THREE.Texture)
      this.scene.background.dispose();
    this.scene.environment?.dispose();
    (this.composer as EffectComposer | undefined)?.dispose();
    this.renderer.dispose();
  }

  private fail(error: unknown): void {
    console.error(error);
    const reason = error instanceof Error ? error : new Error(String(error));
    this.broken = true;
    this.running = false;
    // 기다리던 연출을 깨워 주지 않으면 진행 중인 추첨이 '추첨 중'에서 영영 멈춘다
    const waiting = [...this.tweens];
    this.tweens.clear();
    for (const tween of waiting) tween.reject(reason);
    this.error = reason.message;
    this.phase = "error";
    this.emit();
  }

  private emit(): void {
    if (this.disposed) return;
    const remaining = this.ornaments.remaining;
    this.options.onChange({
      phase: this.phase,
      winners: [...this.winners],
      revealed: this.revealed,
      shown: this.shown,
      ticketsLeft: remaining.length,
      peopleLeft: new Set(remaining.map((o) => o.participant.id)).size,
      error: this.error,
      soundAvailable: this.sound.available,
    });
  }

  private participant(id: string): Participant {
    const found = this.participantsById.get(id);
    if (!found) throw new Error(`명단에 없는 참가자예요: ${id}`);
    return found;
  }

  private get reduced(): boolean {
    return this.reducedMotion.matches;
  }

  /** 모션 줄이기 설정에서는 이동 연출의 길이를 0으로 만들어 결과 상태만 남긴다. */
  private m(ms: number): number {
    return this.reduced ? 0 : ms;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.timers.delete(timer);
        if (this.disposed) reject(new DisposedSignal());
        else resolve();
      }, ms);
      this.timers.add(timer);
    });
  }

  private later(ms: number, fn: () => void): void {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      if (!this.disposed) fn();
    }, ms);
    this.timers.add(timer);
  }

  private tween(
    ms: number,
    fn: (eased: number, raw: number) => void,
    easing: Easing = ease.io,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.tweens.add({ elapsed: 0, ms, fn, easing, resolve, reject });
      this.kick();
    });
  }

  /** 기다리지 않고 흘려보내는 연출. 화면을 떠나며 끊긴 것은 오류로 치지 않는다. */
  private background(promise: Promise<unknown>): void {
    promise.catch((error: unknown) => {
      // 화면을 떠나며 끊긴 것과, fail()이 이미 알린 오류로 함께 멈춘 것은 다시 알리지 않는다
      if (error instanceof DisposedSignal || this.disposed || this.broken)
        return;
      console.error(error);
    });
  }

  private get rig(): CameraRig {
    return RIG[this.orientation];
  }

  private applyRevealFont(): void {
    if (!this.activeReveal) return;
    const { name, tier } = this.activeReveal;
    const card = CARD[this.orientation][tier];
    this.el.revealName.style.fontSize = `${fitFontSize(card.font, card.fit, widthInEm(name) * NAME_SPACING)}cqw`;
  }

  private shotTo(
    name: ShotName,
    ms: number,
    easing: Easing = ease.io,
  ): Promise<void> {
    this.currentShot = name;
    return this.camTo(this.rig[name], ms, easing);
  }

  private camTo(
    target: Shot,
    ms: number,
    easing: Easing = ease.io,
  ): Promise<void> {
    const pos = this.cam.pos.clone();
    const look = this.cam.look.clone();
    // 앞선 카메라 이동이 덜 끝났을 때 둘이 번갈아 위치를 덮어쓰면 화면이 떨린다
    const run = ++this.camRun;
    return this.tween(
      this.m(ms),
      (p) => {
        if (run !== this.camRun) return;
        this.cam.pos.lerpVectors(pos, target.pos, p);
        this.cam.look.lerpVectors(look, target.look, p);
      },
      easing,
    );
  }

  private lightsTo(level: number, ms: number): Promise<void> {
    const from = this.lights;
    if (from === level) return Promise.resolve();
    return this.tween(ms, (p) => {
      this.lights = from + (level - from) * p;
      this.environment.setHouseLights(this.lights);
      // 반사광까지 다 끄면 무대 조명 아래의 구슬이 광택을 잃고 납작해 보인다
      this.scene.environmentIntensity = REFLECTIONS * (0.4 + 0.6 * this.lights);
    });
  }

  private rumble(amount: number, ms: number): void {
    if (this.reduced || amount <= 0) return;
    this.background(
      this.tween(
        ms,
        (p) => {
          this.jolt = amount * (1 - p);
        },
        ease.lin,
      ),
    );
  }

  /** 노출과 빛 번짐을 잠깐 끌어올려 화면 전체를 번쩍이게 한다. */
  private flash(strength: number): void {
    if (this.reduced || strength <= 1) return;
    this.background(
      this.tween(
        900,
        (p) => {
          const k = (strength - 1) * (1 - p) * (1 - p);
          this.renderer.toneMappingExposure = 1 + k;
          this.bloom.strength = BLOOM_STRENGTH + k * 0.5;
        },
        ease.lin,
      ),
    );
  }

  private async play(
    element: HTMLElement,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ): Promise<void> {
    await element.animate(frames, {
      fill: "forwards",
      easing: "ease",
      ...options,
    }).finished;
    if (this.disposed) throw new DisposedSignal();
  }

  private clearAnimations(element: HTMLElement): void {
    for (const animation of element.getAnimations()) animation.cancel();
  }

  private toScreen(world: THREE.Vector3): { x: number; y: number } {
    this.scratch.copy(world).project(this.camera);
    return {
      x: ((this.scratch.x + 1) / 2) * this.width,
      y: ((1 - this.scratch.y) / 2) * this.height,
    };
  }

  private kick(): void {
    if (this.running || !this.visible || this.disposed || this.broken) return;
    this.running = true;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }

  private readonly loop = (time: number): void => {
    if (this.disposed || !this.visible) {
      this.running = false;
      return;
    }
    // 첫 프레임의 시각은 kick()이 적어 둔 시각보다 이를 수 있어서 음수가 되지 않게 막는다
    const dt = Math.max(0, Math.min(0.05, (time - this.lastTime) / 1000));
    this.lastTime = time;
    try {
      this.advance(dt);
      this.composer.render();
    } catch (error) {
      this.fail(error);
      return;
    }
    const idle =
      !this.ambient &&
      this.tweens.size === 0 &&
      this.particles.alive === 0 &&
      !this.trailActor &&
      this.dragX === null &&
      performance.now() >= this.rainUntil;
    if (idle) {
      this.running = false;
      return;
    }
    this.frame = requestAnimationFrame(this.loop);
  };

  private renderOnce(): void {
    if (this.disposed || this.running || this.broken) return;
    try {
      this.advance(0);
      this.composer.render();
    } catch (error) {
      this.fail(error);
    }
  }

  private advance(dt: number): void {
    this.clock += dt;
    for (const tween of [...this.tweens]) {
      tween.elapsed += dt * 1000;
      const raw = tween.ms <= 0 ? 1 : Math.min(1, tween.elapsed / tween.ms);
      tween.fn(tween.easing(raw), raw);
      if (raw >= 1) {
        this.tweens.delete(tween);
        tween.resolve();
      }
    }

    if (this.ambient) {
      if (!this.spinning && this.dragX === null)
        this.tree.group.rotation.y += dt * 0.12;
      this.environment.update(dt);
    }
    this.tree.update(dt, this.clock, this.ambient);
    this.ornaments.update(dt);

    if (this.trailActor) this.particles.trail(this.trailActor.object.position);
    if (performance.now() < this.rainUntil && Math.random() < 0.8)
      this.particles.rain();
    this.particles.update(dt);

    this.halo.visible =
      this.haloActor !== null && this.haloActor.object.visible;
    if (this.haloActor && this.halo.visible) {
      this.haloActor.object.getWorldPosition(this.halo.position);
      this.halo.scale.setScalar(
        5.6 *
          this.haloActor.object.scale.x *
          (1 + 0.07 * Math.sin(this.clock * 6)),
      );
    }

    const sway = this.ambient && this.phase !== "busy" ? 1 : 0;
    const jolt = this.jolt;
    this.camera.position.set(
      this.cam.pos.x +
        Math.sin(this.clock * 0.25) * 0.35 * sway +
        rr(-jolt, jolt),
      this.cam.pos.y +
        Math.sin(this.clock * 0.18) * 0.1 * sway +
        rr(-jolt, jolt),
      this.cam.pos.z,
    );
    this.camera.lookAt(this.cam.look);
    this.camera.updateMatrixWorld();
    this.updateHover();
  }

  private resize(): void {
    this.width = this.el.stage.clientWidth;
    this.height = this.el.stage.clientHeight;
    if (!this.width || !this.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderOnce();
  }

  private bind(): void {
    const { stage } = this.el;
    const listen = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
    ) => {
      stage.addEventListener(type, handler);
      this.cleanups.push(() => stage.removeEventListener(type, handler));
    };
    const endDrag = () => {
      this.dragX = null;
    };
    listen("pointerdown", (event) => {
      if (this.phase === "busy" || this.phase === "finale") return;
      this.dragX = event.clientX;
      stage.setPointerCapture(event.pointerId);
      this.kick();
    });
    listen("pointermove", (event) => {
      const rect = stage.getBoundingClientRect();
      this.pointer = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      if (this.dragX !== null) {
        this.tree.group.rotation.y += (event.clientX - this.dragX) * 0.008;
        this.dragX = event.clientX;
      }
      this.renderOnce();
    });
    listen("pointerup", endDrag);
    listen("pointercancel", endDrag);
    listen("pointerleave", () => {
      this.pointer = null;
      this.renderOnce();
    });

    const resizeObserver = new ResizeObserver(() => this.resize());
    resizeObserver.observe(stage);
    const intersectionObserver = new IntersectionObserver((entries) => {
      this.visible = entries[0].isIntersecting && !document.hidden;
      this.kick();
    });
    intersectionObserver.observe(stage);
    const onVisibility = () => {
      this.visible = !document.hidden;
      this.kick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.cleanups.push(
      () => resizeObserver.disconnect(),
      () => intersectionObserver.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisibility),
    );
  }

  private updateHover(): void {
    let hit: Ornament | null = null;
    if (
      this.pointer &&
      this.phase !== "busy" &&
      this.phase !== "finale" &&
      this.dragX === null
    ) {
      const ndc = new THREE.Vector2(
        (this.pointer.x / this.width) * 2 - 1,
        -(this.pointer.y / this.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(ndc, this.camera);
      hit = this.ornaments.hitTest(this.raycaster.ray);
    }
    const { tip } = this.el;
    if (hit !== this.hovered) {
      this.hovered = hit;
      this.ornaments.setHover(hit ? hit.participant.id : null);
      tip.dataset.on = hit ? "1" : "0";
      if (hit)
        tip.textContent = `${displayName(hit.participant)} · 티켓 ${hit.participant.tickets}장`;
    }
    if (this.hovered) {
      const screen = this.toScreen(
        this.ornaments.worldPosition(this.hovered, new V3()),
      );
      tip.style.left = `${screen.x}px`;
      tip.style.top = `${screen.y}px`;
    }
  }

  private async step(): Promise<void> {
    this.phase = "busy";
    this.emit();
    const { plan } = this.options;
    const unrevealed: Winner | undefined = this.winners[this.revealed];
    const upcoming: PrizeTier | undefined =
      unrevealed?.tier ?? plan[this.winners.length];
    // 앞사람 이름표를 치우는 동안 다음 추첨의 분위기로 조명을 미리 바꿔 둔다
    this.background(
      this.lightsTo(upcoming ? SHOW[upcoming].houseLights : 1, 900),
    );
    if (this.pending) await this.collect(this.pending);

    if (unrevealed) {
      // 새로고침 전에 뽑히기만 하고 공개되지 못한 당첨자. 다시 뽑지 않고 상자만 열어 보인다.
      if (unrevealed.tier !== this.boxTier)
        await this.introTier(unrevealed.tier);
      await this.openBox(unrevealed);
    } else if (this.winners.length >= plan.length) {
      await this.showFinale();
      this.phase = "finale";
      this.emit();
      return;
    } else {
      const tier = plan[this.winners.length];
      if (tier !== this.boxTier) await this.introTier(tier);
      await this.drawOne(tier);
    }
    this.phase = "revealed";
    this.emit();
  }

  private async openBox(entry: Winner): Promise<void> {
    const show = SHOW[entry.tier];
    await this.shake(show);
    await this.reveal(this.participant(entry.participantId), entry.tier, show);
    this.pending = entry;
    this.revealed += 1;
    this.options.onProgress([...this.winners], this.revealed);
    this.emit();
  }

  private async introTier(tier: PrizeTier): Promise<void> {
    const show = SHOW[tier];
    const { group } = this.hero;
    const { banner, bannerTitle, bannerSub } = this.el;
    if (this.boxTier !== null) {
      await this.tween(
        this.m(300),
        (p) => group.scale.setScalar(1 - p),
        ease.in,
      );
    }
    this.hero.setTier(tier);
    this.hero.resetPose();
    group.position.set(0, 0, HERO_Z);
    group.visible = true;
    this.boxTier = tier;

    if (show.fake && !this.reduced) {
      // 어두워진 무대에서 심장 소리만 두 번 들려준 뒤에 상자를 내려보낸다
      group.visible = false;
      await this.sleep(500);
      this.sound.thud();
      await this.sleep(600);
      this.sound.thud();
      await this.sleep(500);
      group.visible = true;
    }

    banner.dataset.tier = String(tier);
    const titleText = `${tier}등 ${this.options.eventTitle}`;
    bannerTitle.textContent = titleText;
    const bannerFit = BANNER[this.orientation][tier];
    bannerTitle.style.fontSize = `${fitFontSize(bannerFit.font, bannerFit.fit, widthInEm(titleText))}cqw`;
    bannerSub.textContent = show.fake
      ? `마지막 추첨 · 단 ${this.options.counts[tier]}명`
      : `${this.options.counts[tier]}명 추첨`;
    this.clearAnimations(banner);
    banner.hidden = false;
    this.background(
      this.play(
        banner,
        this.reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: "scale(.8)" },
              { opacity: 1, transform: "scale(1)" },
            ],
        { duration: 500, easing: "cubic-bezier(.2,1.4,.4,1)" },
      ),
    );
    if (!this.reduced) {
      // bounce 이징에서 바닥에 처음 닿는 시점(1/2.75)에 맞춰 소리와 눈 먼지를 낸다
      this.later(950 / 2.75, () => {
        if (show.shockwaves > 0) {
          this.sound.boom();
          this.particles.shockwave(0, HERO_Z, 3 + show.shockwaves);
          this.rumble(0.04 * show.shockwaves, 500);
        } else {
          this.sound.thud();
        }
        this.particles.puff(0, HERO_Z);
      });
      await this.tween(
        950,
        (_, raw) => {
          group.position.y = 7.5 * (1 - ease.bounce(raw));
          group.rotation.y = (1 - ease.out(raw)) * 1.4;
        },
        ease.lin,
      );
    }
    await this.sleep(1100);
    await this.play(banner, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 300,
    });
    banner.hidden = true;
  }

  private async spinTo(winner: Ornament, show: TierShow): Promise<void> {
    const spin = this.tree.group.rotation;
    this.spinning = true;
    const from = spin.y;
    if (this.reduced) {
      // 가장 가까운 방향으로 천천히 돌려 정면에 세운다
      let target = -winner.phi;
      target += Math.round((from - target) / TAU) * TAU;
      await this.tween(1400, (p) => {
        spin.y = from + (target - from) * p;
      });
      return;
    }
    await this.tween(
      380,
      (p) => {
        spin.y = from - 0.32 * p;
      },
      ease.out,
    );
    const start = from - 0.32;
    let end = -winner.phi;
    end += Math.ceil((start + show.turns * TAU - end) / TAU) * TAU;
    const stopAt = show.fake ? end - 0.6 : end;
    const tick = Math.PI / 6;
    let lastTick = start;
    this.sound.whoosh();
    await this.tween(
      show.spin,
      (p, raw) => {
        const angle = start + (stopAt - start) * p;
        spin.y = angle;
        while (angle - lastTick > tick) {
          lastTick += tick;
          this.sound.bell(raw);
          this.ornaments.flashRandom();
        }
      },
      ease.spin,
    );
    if (show.fake) {
      this.sound.thud();
      await this.sleep(600);
      this.sound.thud();
      await this.sleep(600);
      await this.tween(1200, (p) => {
        spin.y = stopAt + (end - stopAt) * p;
      });
      this.sound.bell(0.9);
    }
  }

  private async flyToBox(actor: OrnamentActor): Promise<void> {
    const { object } = actor;
    const { lidPivot, group } = this.hero;
    this.scene.attach(object);
    if (this.reduced) {
      await this.sleep(350);
      object.visible = false;
      this.haloActor = null;
      this.currentShot = "box";
      this.cam.pos.copy(this.rig.box.pos);
      this.cam.look.copy(this.rig.box.look);
      return;
    }
    const size = this.hero.size;
    const p0 = object.position.clone();
    const p2 = new V3(0, BOX_H * size + 0.85, HERO_Z);
    const p1 = new V3(
      p0.x * 0.4,
      Math.max(p0.y, p2.y) + 1.3,
      (p0.z + HERO_Z) / 2 + 0.5,
    );
    const p3 = new V3(0, 0.4 * size, HERO_Z);
    const scale0 = object.scale.x;
    this.background(this.shotTo("box", 1150));
    this.background(
      this.tween(
        380,
        (p) => {
          lidPivot.rotation.x = -1.05 * p;
        },
        ease.back,
      ),
    );
    this.trailActor = actor;
    this.sound.whoosh();
    await this.tween(900, (p) => {
      const q = 1 - p;
      object.position.set(
        q * q * p0.x + 2 * q * p * p1.x + p * p * p2.x,
        q * q * p0.y + 2 * q * p * p1.y + p * p * p2.y,
        q * q * p0.z + 2 * q * p * p1.z + p * p * p2.z,
      );
      object.scale.setScalar(
        THREE.MathUtils.lerp(scale0, SHOWCASE_RADIUS, p) *
          (1 + 0.5 * Math.sin(p * Math.PI)),
      );
    });
    await this.tween(
      260,
      (p) => {
        object.position.lerpVectors(p2, p3, p);
      },
      ease.in,
    );
    this.trailActor = null;
    object.visible = false;
    this.haloActor = null;
    await this.tween(
      220,
      (p) => {
        lidPivot.rotation.x = -1.05 * (1 - p);
      },
      ease.in,
    );
    this.sound.thud();
    await this.tween(
      260,
      (p) => {
        const squash = Math.sin(p * Math.PI) * 0.07;
        group.scale.set(1 + squash, 1 - squash, 1 + squash);
      },
      ease.lin,
    );
  }

  private async shake(show: TierShow): Promise<void> {
    const { group, ribbon, innerLight, size } = this.hero;
    this.background(
      this.tween(
        show.shake * 0.9,
        (p) => {
          ribbon.emissiveIntensity = 1.5 * p;
        },
        ease.in,
      ),
    );
    if (this.reduced) {
      await this.sleep(700);
      return;
    }
    const peak = show.lift * BOX_H * size;
    const boxIn = this.rig.boxIn;
    this.currentShot = "boxIn";
    this.background(
      this.camTo(
        {
          pos: boxIn.pos,
          look: new V3(0, boxIn.look.y + peak * 0.5, HERO_Z),
        },
        show.shake + 600,
        ease.lin,
      ),
    );
    const rounds = show.fake
      ? [show.shake * 0.45, show.shake * 0.55]
      : [show.shake];
    const pause = 650;
    const total = rounds.reduce((sum, ms) => sum + ms, 0);
    if (show.fake)
      this.sound.swell((total + pause * (rounds.length - 1)) / 1000);
    const under = new V3();
    let done = 0;
    for (let round = 0; round < rounds.length; round++) {
      const ms = rounds[round];
      const seconds = ms / 1000;
      const amplitude = round ? 1.6 : 1;
      const before = done;
      const rattle = window.setInterval(() => this.sound.rattle(), 90);
      try {
        await this.tween(
          ms,
          (_, raw) => {
            const k = raw >= 1 ? 0 : (0.35 + 0.65 * raw) * amplitude;
            const t = raw * seconds;
            const overall = ease.io((before + raw * ms) / total);
            const height = peak * overall;
            group.rotation.z = Math.sin(t * 41) * 0.075 * k;
            group.rotation.x = Math.sin(t * 33 + 1) * 0.04 * k;
            group.position.x = Math.sin(t * 37) * 0.035 * k;
            group.position.y = height + Math.abs(Math.sin(t * 20)) * 0.05 * k;
            if (peak <= 0) return;
            if (show.fake) group.rotation.y = TAU * overall;
            innerLight.intensity = 1.2 * overall;
            if (Math.random() < 0.6) {
              this.particles.trail(
                under.set(
                  rr(-0.45, 0.45) * size,
                  height,
                  HERO_Z + rr(-0.45, 0.45) * size,
                ),
              );
            }
          },
          ease.lin,
        );
      } finally {
        window.clearInterval(rattle);
      }
      done += ms;
      if (round < rounds.length - 1) await this.sleep(pause);
    }
    if (peak <= 0) {
      await this.sleep(180);
      return;
    }
    // 떠오른 채 숨을 죽였다가 내리꽂는다. 이 정적이 길수록 열리는 순간이 크게 느껴진다.
    await this.sleep(show.fake ? 750 : 220);
    await this.tween(
      170,
      (p) => {
        group.position.y = peak * (1 - p);
      },
      ease.in,
    );
    group.rotation.y = 0;
    this.sound.boom();
    this.particles.shockwave(0, HERO_Z, 3 + show.shockwaves);
    this.rumble(0.05 * show.shockwaves, 600);
  }

  private async reveal(
    person: Participant,
    tier: PrizeTier,
    show: TierShow,
  ): Promise<void> {
    const { reveal, revealBadge, revealName, revealSub, stage } = this.el;
    const { lidPivot, hinges, beam, innerLight, size } = this.hero;
    const grand = show.fireworks > 0;
    // 흘려보낸 연출이 끝나기 전에 다음 단계로 넘어가면, 정리 중인 상자를 뒤늦게 덮어쓰지 않도록 멈춘다
    const run = this.revealRun;
    const live = () => run === this.revealRun;
    revealBadge.textContent = `${tier}등 당첨`;
    revealName.textContent = person.name;
    // 이름이 길면 카드 너비에 맞춰 글자를 줄인다
    this.activeReveal = { name: person.name, tier };
    this.applyRevealFont();
    revealSub.textContent = person.note
      ? `${person.note} · 티켓 ${person.tickets}장`
      : `티켓 ${person.tickets}장`;
    reveal.dataset.tier = String(tier);
    this.clearAnimations(reveal);
    reveal.hidden = false;
    // 1등은 양옆 하늘의 불꽃이 보여야 해서 가장자리를 덜 가린다
    stage.dataset.dim = grand ? "2" : "1";
    this.sound.pop();
    this.flash(show.flash);
    this.background(this.lightsTo(0.4 + 0.6 * show.houseLights, 600));

    const lidY = lidPivot.position.y;
    const lidZ = lidPivot.position.z;
    this.background(
      this.tween(
        this.m(800),
        (p) => {
          if (!live()) return;
          lidPivot.position.y = lidY + 7.5 * p;
          lidPivot.position.z = lidZ - 2.6 * p;
          lidPivot.rotation.x = -3.2 * p;
        },
        ease.out,
      ).then(() => {
        if (live()) lidPivot.visible = false;
      }),
    );
    hinges.forEach((hinge, i) => {
      this.later(this.reduced ? 0 : 90 + i * 70, () =>
        this.background(
          this.tween(
            this.m(750),
            (p) => {
              if (live()) hinge.rotation.x = 1.46 * p;
            },
            ease.back,
          ),
        ),
      );
    });
    const glow0 = innerLight.intensity;
    const glow1 = 1.6 + 0.6 * (show.flash - 1);
    this.background(
      this.tween(
        450,
        (p) => {
          if (!live()) return;
          beam.material.opacity = (0.22 + 0.03 * show.flash) * p;
          beam.scale.set(1, this.reduced ? 1 : 0.2 + 0.8 * p, 1);
          innerLight.intensity = glow0 + (glow1 - glow0) * p;
        },
        ease.out,
      ),
    );
    const mouth = new V3(0, BOX_H * size * 0.8, HERO_Z);
    this.sound.chime(tier);
    if (this.reduced) {
      await this.play(reveal, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 350,
      });
      return;
    }
    this.particles.fountain(mouth, show.dust);
    for (let i = 1; i < show.shockwaves; i++) {
      this.later(i * 240, () => {
        this.particles.shockwave(0, HERO_Z, 3 + i * 1.6);
        this.kick();
      });
    }
    const from = this.toScreen(mouth);
    const card = reveal.getBoundingClientRect();
    const frame = stage.getBoundingClientRect();
    const cx = card.left - frame.left + card.width / 2;
    const cy = card.top - frame.top + card.height / 2;
    await this.play(
      reveal,
      [
        {
          opacity: 0,
          transform: `translate(${from.x - cx}px,${from.y - cy}px) scale(.1)`,
        },
        { opacity: 1, offset: 0.3 },
        ...(grand
          ? [{ transform: "translate(0,0) scale(1.16)", offset: 0.7 }]
          : []),
        { opacity: 1, transform: "translate(0,0) scale(1)" },
      ],
      {
        duration: grand ? 1250 : 850,
        easing: "cubic-bezier(.2,1.25,.35,1)",
      },
    );
    this.particles.confettiFall(show.confetti);
    for (let i = 0; i < show.cannons; i++) {
      this.later(i * 700, () => {
        this.particles.confettiCannons();
        this.sound.pop();
        this.kick();
      });
    }
    if (show.rain > 0) this.rainUntil = performance.now() + show.rain;
    if (grand) {
      this.background(this.shotTo("grand", 2600));
      // 가까이서는 빛기둥이 상자를 돋보이게 하지만, 멀리서 보면 트리를 통째로 뿌옇게 덮는다
      const beam0 = beam.material.opacity;
      this.background(
        this.tween(2600, (p) => {
          if (live()) beam.material.opacity = beam0 * (1 - 0.6 * p);
        }),
      );
      for (let i = 0; i < show.fireworks; i++) {
        // 이름 카드가 가운데 위를 가리므로 양옆에서 번갈아 터뜨린다.
        // 입자가 작아서 카메라 가까이에서 터뜨려야 불꽃답게 보인다.
        const side = i % 2 ? 1 : -1;
        this.later(350 + i * 480 + rr(0, 220), () => {
          const portrait = this.orientation === "portrait";
          this.particles.firework(
            new V3(
              side * (portrait ? rr(1.1, 2.5) : rr(2.9, 4.6)),
              portrait ? rr(3.4, 6.0) : rr(3.3, 5.1),
              rr(4, 6),
            ),
          );
          this.sound.pop();
          this.kick();
        });
      }
    }
    this.kick();
  }

  private async drawOne(tier: PrizeTier): Promise<void> {
    const show = SHOW[tier];
    const ticket = drawTicket(this.tickets, this.winners, secureRandomInt);
    const winner = this.ornaments.findByTicket(ticket.id);
    const person = winner.participant;
    const entry: Winner = { participantId: person.id, tier };

    // 연출이 끝나기 전에 새로고침해도 결과가 바뀌지 않도록 뽑자마자 기록한다
    this.winners.push(entry);
    // 경품은 1인 1개라서 당첨자의 남은 티켓도 이후 추첨에서 뺀다
    for (const o of this.ornaments.ornaments) {
      if (o.participant.id === person.id) o.alive = false;
    }
    this.options.onProgress([...this.winners], this.revealed);

    this.background(this.shotTo("spin", show.spin, ease.out));
    await this.spinTo(winner, show);

    const actor = this.ornaments.detach(winner);
    actor.material.emissiveIntensity = LIT_GLOW;
    this.haloActor = actor;
    const smallScale = actor.object.scale.x;
    const shownScale = Math.max(smallScale, 0.1);
    this.background(
      this.tween(
        450,
        (p) => {
          this.dim = 1 - 0.68 * p;
          this.ornaments.setDim(this.dim);
          actor.object.scale.setScalar(
            THREE.MathUtils.lerp(smallScale, shownScale, p),
          );
        },
        ease.out,
      ),
    );
    const world = this.ornaments.worldPosition(winner, new V3());
    if (!this.reduced) this.particles.ring(world, shownScale / SHOWCASE_RADIUS);
    this.sound.bell(1);
    const distance =
      Math.min(3.1, 3.1 * Math.max(0.75, shownScale / SHOWCASE_RADIUS)) *
      (this.orientation === "portrait" ? 0.85 : 1);
    // 낮게 달린 구슬은 앞의 상자에 가리므로, 시선이 리본 위를 넘어가도록 카메라를 올려 내려다본다.
    // 상자가 클수록 더 높이 올라가야 한다.
    const boxTop = (BOX_H + 0.5) * this.hero.size;
    const overBox =
      ((boxTop + 0.25 - world.y) * distance) / Math.max(0.4, HERO_Z - world.z);
    const lift = THREE.MathUtils.clamp(
      Math.max(2.6 - world.y, overBox),
      0.12,
      3.2,
    );
    await this.camTo(
      {
        pos: new V3(world.x, world.y + lift, world.z + distance),
        look: world,
      },
      950,
    );
    await this.sleep(this.reduced ? 500 : 550);

    await this.flyToBox(actor);
    this.ornaments.release(actor);
    this.spinning = false;
    this.background(
      this.tween(500, (p) => {
        this.dim = 0.32 + 0.68 * p;
        this.ornaments.setDim(this.dim);
      }),
    );
    await this.openBox(entry);
  }

  private async collect(entry: Winner): Promise<void> {
    const { reveal, stage, toast } = this.el;
    const { beam, innerLight, ribbon, hinges, lidPivot } = this.hero;
    const person = this.participant(entry.participantId);
    const nth = slotIndex(this.winners, this.shown);
    const slot = stage.querySelector<HTMLElement>(
      `[data-slot="${entry.tier}-${nth}"]`,
    );
    if (!slot) throw new Error(`${entry.tier}등 자리가 모두 찼어요.`);
    this.pending = null;
    this.activeReveal = null;
    this.revealRun += 1;

    stage.dataset.dim = "0";
    const beam0 = beam.material.opacity;
    const light0 = innerLight.intensity;
    const glow0 = ribbon.emissiveIntensity;
    this.background(
      this.tween(350, (p) => {
        beam.material.opacity = beam0 * (1 - p);
        innerLight.intensity = light0 * (1 - p);
        ribbon.emissiveIntensity = glow0 * (1 - p);
      }),
    );
    this.background(this.shotTo("home", 1000));
    if (this.reduced) {
      await this.play(reveal, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 250,
      });
    } else {
      const a = reveal.getBoundingClientRect();
      const b = slot.getBoundingClientRect();
      const dx = b.left + b.width / 2 - a.left - a.width / 2;
      const dy = b.top + b.height / 2 - a.top - a.height / 2;
      await this.play(
        reveal,
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          {
            transform: `translate(${dx}px,${dy}px) scale(${b.width / a.width})`,
            opacity: 0.2,
          },
        ],
        { duration: 600, easing: "cubic-bezier(.5,0,.3,1)" },
      );
    }
    reveal.hidden = true;
    this.shown += 1;
    this.emit();
    this.sound.bell(0.6);

    // 상자를 다시 접고 뚜껑을 덮는다
    for (const hinge of hinges) {
      const open = hinge.rotation.x;
      this.background(
        this.tween(this.m(450), (p) => {
          hinge.rotation.x = open * (1 - p);
        }),
      );
    }
    lidPivot.visible = true;
    lidPivot.rotation.set(0, 0, 0);
    lidPivot.position.z = -BOX_W / 2;
    const lidRest = BOX_H + 0.03;
    this.background(
      this.tween(
        this.m(520),
        (p) => {
          lidPivot.position.y = lidRest + 4 * (1 - p);
        },
        ease.in,
      ),
    );

    const kin = this.ornaments.ornaments.filter(
      (o) => o.participant.id === person.id && o.onTree,
    );
    if (kin.length === 0) {
      await this.sleep(650);
      return;
    }
    toast.textContent = `${person.name}님의 남은 티켓 ${kin.length}장은 트리에서 내려와요`;
    this.clearAnimations(toast);
    toast.hidden = false;
    this.background(
      this.play(toast, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 }),
    );
    const actors = kin.map((o) => {
      const actor = this.ornaments.detach(o);
      actor.material.emissiveIntensity = LIT_GLOW;
      return actor;
    });
    await this.sleep(650);
    await Promise.all(
      actors.map(async (actor, i) => {
        const { object } = actor;
        this.scene.attach(object);
        const start = object.position.clone();
        const out = new V3(start.x, 0, start.z).normalize();
        const scale0 = object.scale.x;
        // 티켓이 아주 많은 사람도 다 내려오는 데 걸리는 시간이 늘어지지 않게 간격을 좁힌다
        if (!this.reduced)
          await this.sleep(i * Math.min(130, KIN_WINDOW / actors.length));
        await this.tween(
          this.m(700),
          (p) => {
            object.position.set(
              start.x + out.x * 0.5 * p,
              start.y * (1 - p * p),
              start.z + out.z * 0.5 * p,
            );
            object.scale.setScalar(scale0 * (1 - 0.7 * p));
          },
          ease.lin,
        );
        this.ornaments.release(actor);
      }),
    );
    await this.sleep(450);
    await this.play(toast, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
    toast.hidden = true;
  }

  private async showFinale(): Promise<void> {
    const { group } = this.hero;
    if (this.boxTier !== null) {
      await this.tween(
        this.m(300),
        (p) => group.scale.setScalar(1 - p),
        ease.in,
      );
    }
    group.visible = false;
    this.boxTier = null;
    this.background(this.shotTo("finale", 1400));
    this.sound.chime(1);
    if (!this.reduced) {
      this.particles.confettiFall(220);
      this.rainUntil = performance.now() + 4000;
    }
    this.kick();
  }
}
