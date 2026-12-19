import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TAU, canvasTexture, rr, seeded } from "./util";

const SNOW_COUNT = 700;
const SKY_LIGHT = 0.75;
const SUN_LIGHT = 1.7;
const FILL_LIGHT = 14;
const STAGE_LIGHT = 2;

export type Environment = {
  update(dt: number): void;
  /**
   * 주변 조명 밝기(0~1). 낮출수록 하늘과 눈밭이 어두워지고,
   * 그만큼 트리와 상자 위로 떨어지는 무대 조명이 밝아진다.
   */
  setHouseLights(level: number): void;
};

function backgroundPine(): THREE.BufferGeometry {
  const green = new THREE.Color("#0c3f2b");
  const frost = new THREE.Color("#8fb8aa");
  const parts: THREE.BufferGeometry[] = [];
  [
    { y: 0.9, r: 1.0, h: 1.5 },
    { y: 1.6, r: 0.78, h: 1.3 },
    { y: 2.25, r: 0.55, h: 1.1 },
  ].forEach((tier) => {
    const cone = new THREE.ConeGeometry(tier.r, tier.h, 18, 3).translate(
      0,
      tier.y + tier.h / 2,
      0,
    );
    const position = cone.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const v = (position.getY(i) - tier.y) / tier.h;
      color.copy(green).lerp(frost, v < 0.2 ? 0.45 : 0.06);
      colors.set([color.r, color.g, color.b], i * 3);
    }
    cone.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(cone);
  });
  const trunk = new THREE.CylinderGeometry(0.12, 0.15, 0.9, 6).translate(
    0,
    0.45,
    0,
  );
  const trunkColors = new Float32Array(
    trunk.getAttribute("position").count * 3,
  );
  for (let i = 0; i < trunkColors.length; i += 3)
    trunkColors.set([0.16, 0.1, 0.06], i);
  trunk.setAttribute("color", new THREE.BufferAttribute(trunkColors, 3));
  return mergeGeometries([...parts, trunk]);
}

export function createEnvironment(
  scene: THREE.Scene,
  glow: THREE.Texture,
): Environment {
  const fogColor = new THREE.Color("#0b3a28");
  const fog = new THREE.FogExp2(fogColor, 0.03);
  scene.fog = fog;
  scene.background = canvasTexture(512, 512, (g, s) => {
    const grad = g.createRadialGradient(
      s / 2,
      s * 0.42,
      0,
      s / 2,
      s * 0.42,
      s * 0.75,
    );
    grad.addColorStop(0, "#1b7350");
    grad.addColorStop(0.5, "#0d4732");
    grad.addColorStop(1, "#041a12");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });

  const sky = new THREE.HemisphereLight("#cfeaff", "#0b2a1e", SKY_LIGHT);
  scene.add(sky);
  const sun = new THREE.DirectionalLight("#fff0d4", SUN_LIGHT);
  sun.position.set(5, 10, 7);
  sun.target.position.set(0, 1, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -8;
  sun.shadow.camera.right = 8;
  sun.shadow.camera.top = 8;
  sun.shadow.camera.bottom = -8;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 32;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const fill = new THREE.PointLight("#ffe2b4", FILL_LIGHT, 16, 2);
  fill.position.set(-2.4, 2.4, 7);
  scene.add(fill);
  // 거리 감쇠를 끄면 세기를 햇빛과 같은 단위로 맞출 수 있다
  const stageLight = new THREE.SpotLight("#fff1d0", 0, 0, 0.34, 0.85, 0);
  stageLight.position.set(0, 11.5, 10);
  stageLight.target.position.set(0, 1.9, 1.6);
  scene.add(stageLight, stageLight.target);
  const starLight = new THREE.PointLight("#ffd27a", 7, 9, 2);
  starLight.position.set(0, 5.7, 0.6);
  scene.add(starLight);

  // 눈밭: 무대가 되는 가운데는 평평하게 두고 멀어질수록 완만한 언덕
  const groundGeometry = new THREE.PlaneGeometry(70, 70, 110, 110);
  groundGeometry.rotateX(-Math.PI / 2);
  const position = groundGeometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const far = THREE.MathUtils.smoothstep(Math.hypot(x, z), 4.4, 10);
    const hills =
      Math.sin(x * 0.55) * 0.22 +
      Math.cos(z * 0.45 + 1) * 0.2 +
      Math.sin((x + z) * 0.23) * 0.3;
    const ripples =
      0.03 * Math.sin(x * 2.3 + z * 1.1) * Math.sin(z * 2.9 - x * 0.7);
    position.setY(
      i,
      far * hills +
        ripples * THREE.MathUtils.smoothstep(Math.hypot(x, z), 2.6, 4.2),
    );
  }
  groundGeometry.computeVertexNormals();
  const ground = new THREE.Mesh(
    groundGeometry,
    new THREE.MeshStandardMaterial({
      color: "#d3e2de",
      roughness: 0.95,
      envMapIntensity: 0.3,
    }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const rnd = seeded(555);
  const pineSpots: { x: number; z: number; scale: number }[] = [];
  while (pineSpots.length < 14) {
    const x = (rnd() - 0.5) * 44;
    const z = -9 - rnd() * 12;
    // 주인공 트리 바로 뒤는 비워 윤곽이 겹쳐 보이지 않게 한다
    if (Math.abs(x) < 5) continue;
    pineSpots.push({ x, z, scale: 1.0 + rnd() * 0.9 });
  }
  const pines = new THREE.InstancedMesh(
    backgroundPine(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    pineSpots.length,
  );
  const dummy = new THREE.Object3D();
  pineSpots.forEach((spot, i) => {
    dummy.position.set(spot.x, -0.1, spot.z);
    dummy.rotation.y = rnd() * TAU;
    dummy.scale.setScalar(spot.scale);
    dummy.updateMatrix();
    pines.setMatrixAt(i, dummy.matrix);
  });
  scene.add(pines);

  const snowPositions = new Float32Array(SNOW_COUNT * 3);
  const snowSpeed = new Float32Array(SNOW_COUNT);
  const snowPhase = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPositions.set([rr(-11, 11), rr(0, 9.5), rr(-7, 9)], i * 3);
    snowSpeed[i] = rr(0.25, 0.8);
    snowPhase[i] = Math.random() * TAU;
  }
  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(snowPositions, 3),
  );
  const snowMaterial = new THREE.PointsMaterial({
    size: 0.085,
    map: glow,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    color: "#ffffff",
  });
  scene.add(new THREE.Points(snowGeometry, snowMaterial));

  const bokehCount = 54;
  const bokehPositions = new Float32Array(bokehCount * 3);
  for (let i = 0; i < bokehCount; i++)
    bokehPositions.set([rr(-15, 15), rr(0.5, 9), rr(-15, -6)], i * 3);
  const bokehGeometry = new THREE.BufferGeometry();
  bokehGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(bokehPositions, 3),
  );
  scene.add(
    new THREE.Points(
      bokehGeometry,
      new THREE.PointsMaterial({
        size: 1.5,
        map: glow,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        color: "#ffd98a",
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    ),
  );

  return {
    update(dt) {
      for (let i = 0; i < SNOW_COUNT; i++) {
        snowPhase[i] += dt;
        snowPositions[i * 3 + 1] -= snowSpeed[i] * dt;
        snowPositions[i * 3] += Math.sin(snowPhase[i]) * 0.12 * dt;
        if (snowPositions[i * 3 + 1] < -0.2) {
          snowPositions[i * 3 + 1] = 9.5;
          snowPositions[i * 3] = rr(-11, 11);
        }
      }
      snowGeometry.getAttribute("position").needsUpdate = true;
    },
    setHouseLights(level) {
      sky.intensity = SKY_LIGHT * level;
      sun.intensity = SUN_LIGHT * level;
      fill.intensity = FILL_LIGHT * level;
      stageLight.intensity = STAGE_LIGHT * (1 - level);
      scene.backgroundIntensity = level;
      fog.color.copy(fogColor).multiplyScalar(level);
      snowMaterial.color.setScalar(0.3 + 0.7 * level);
    },
  };
}
