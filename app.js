import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ==================== 场景初始化 ====================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1a1a2e');
scene.fog = new THREE.Fog('#1a1a2e', 600, 1800);

// 相机
const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 10, 3000);
camera.position.set(400, 320, 400);

// 渲染器
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
container.appendChild(renderer.domElement);

// ==================== 光照 ====================
// 环境光 - 基础照明
const ambientLight = new THREE.AmbientLight('#b8c5d6', 1.6);
scene.add(ambientLight);

// 半球光 - 模拟天空/地面
const hemiLight = new THREE.HemisphereLight('#d0e0f0', '#3a3040', 0.8);
scene.add(hemiLight);

// 主方向光 - 产生阴影
const sunLight = new THREE.DirectionalLight('#fff8ec', 2.5);
sunLight.position.set(350, 500, 200);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 2000;
sunLight.shadow.camera.left = -600;
sunLight.shadow.camera.right = 600;
sunLight.shadow.camera.top = 600;
sunLight.shadow.camera.bottom = -600;
sunLight.shadow.bias = -0.0001;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);

// 辅助补光
const fillLight = new THREE.DirectionalLight('#ffe0c0', 0.8);
fillLight.position.set(-200, 150, -300);
scene.add(fillLight);

// ==================== 纹理加载 ====================
const textureLoader = new THREE.TextureLoader();

// 瓷砖贴图
const tileTexture = textureLoader.load('20210319125351_60542e5fe16cf.jpg');
tileTexture.wrapS = THREE.RepeatWrapping;
tileTexture.wrapT = THREE.RepeatWrapping;
tileTexture.repeat.set(1, 1);
tileTexture.colorSpace = THREE.SRGBColorSpace;

// 地漏金属格栅贴图（覆盖整个地漏砖面）
const drainTexture = textureLoader.load('234631u7209nFqQfCL0ce3.png');
drainTexture.wrapS = THREE.RepeatWrapping;
drainTexture.wrapT = THREE.RepeatWrapping;
drainTexture.repeat.set(1, 1);
drainTexture.colorSpace = THREE.SRGBColorSpace;

// 矢量花纹贴图
const patternTexture = textureLoader.load('对称花纹矢量_爱给网_aigei_com.png');
patternTexture.wrapS = THREE.ClampToEdgeWrapping;
patternTexture.wrapT = THREE.ClampToEdgeWrapping;
patternTexture.colorSpace = THREE.SRGBColorSpace;

// ==================== 常量 ====================
const TILE_SIZE = 300;       // 每块砖 300mm
const HALF_TILE = TILE_SIZE / 2;
const GRID_SPACING = TILE_SIZE;
const SLOPE_DEPTH = 60;      // 中心比边缘低60mm（加大弧度）
const DRAIN_RADIUS = 25;     // 地漏半径25mm（直径50mm）
const DRAIN_DISPLAY_RADIUS = DRAIN_RADIUS * 2.64; // 显示半径
const GROUT_WIDTH = 2;       // 砖缝宽度2mm

// ==================== 辅助函数 ====================

// 计算点到中心距离（用于坡度）
function distFromCenter(x, z) {
  return Math.sqrt(x * x + z * z);
}

// 计算坡度高度（线性斜坡，从边缘0到中心-SLOPE_DEPTH，无凹台）
function slopeHeight(x, z) {
  const d = distFromCenter(x, z);
  const t = Math.min(d / HALF_TILE, 1.0);
  return -SLOPE_DEPTH * (1 - t);
}

// ==================== 地面参考平面 ====================
const groundGeo = new THREE.PlaneGeometry(2000, 2000);
const groundMat = new THREE.MeshStandardMaterial({
  color: '#2a2a38',
  roughness: 0.9,
  metalness: 0.1,
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -65;
ground.receiveShadow = true;
scene.add(ground);

// ==================== 创建9块地砖 ====================
const allTiles = new THREE.Group();
scene.add(allTiles);

// 普通瓷砖材质
const normalTileMaterial = new THREE.MeshStandardMaterial({
  map: tileTexture,
  roughness: 0.45,
  metalness: 0.05,
  color: '#fefefe',
});

// 斑点混合材质（用于普通砖）
const normalTileMat2 = new THREE.MeshStandardMaterial({
  map: tileTexture,
  roughness: 0.5,
  metalness: 0.03,
  color: '#fefefe',
});

// 生成3×3地砖
for (let row = 0; row < 3; row++) {
  for (let col = 0; col < 3; col++) {
    const cx = (col - 1) * GRID_SPACING;
    const cz = (row - 1) * GRID_SPACING;
    const isCenter = (row === 1 && col === 1);

    if (isCenter) {
      // ===== 中心地漏砖：带弧度的平面，从边缘向中心降低 =====
      const segments = 80;
      const geo = new THREE.PlaneGeometry(TILE_SIZE - GROUT_WIDTH, TILE_SIZE - GROUT_WIDTH, segments, segments);
      geo.rotateX(-Math.PI / 2);

      const positions = geo.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const z = positions.getZ(i);  // 旋转后 = -原始Y
        const depth = -z;             // 还原原始Y作为深度
        const y = slopeHeight(x, depth);
        positions.setY(i, y);
      }
      geo.computeVertexNormals();

      const tile = new THREE.Mesh(geo, normalTileMaterial);
      tile.position.set(cx, 0, cz);
      tile.castShadow = true;
      tile.receiveShadow = true;
      allTiles.add(tile);

      // ===== 地漏：平面圆形，银色金属光泽 + 原始贴图 =====
      const drainRadius = DRAIN_DISPLAY_RADIUS;
      const drainSegs = 64;
      const drainGeo = new THREE.CircleGeometry(drainRadius, drainSegs);
      drainGeo.rotateX(-Math.PI / 2);
      drainGeo.computeVertexNormals();
      const drainMat = new THREE.MeshStandardMaterial({
        map: drainTexture,
        roughness: 0.25,
        metalness: 0.9,
        color: '#e8e8e8',
        alphaTest: 0.3,
      });
      const drainMesh = new THREE.Mesh(drainGeo, drainMat);
      // 平面圆形放在曲面边缘高度，确保不被埋住
      const drainEdgeY = slopeHeight(drainRadius, 0);
      drainMesh.position.set(cx, drainEdgeY - 8, cz);
      drainMesh.renderOrder = 3;
      allTiles.add(drainMesh);

      // ===== 矢量花纹贴花（跟随坡度，UV旋转45度） =====
      const patternGeo = new THREE.PlaneGeometry(TILE_SIZE - GROUT_WIDTH, TILE_SIZE - GROUT_WIDTH, segments, segments);
      patternGeo.rotateX(-Math.PI / 2);
      const pPositions = patternGeo.attributes.position;
      for (let i = 0; i < pPositions.count; i++) {
        const px = pPositions.getX(i);
        const pz = pPositions.getZ(i);
        const pdepth = -pz;
        const py = slopeHeight(px, pdepth) + 0.5;
        pPositions.setY(i, py);
      }
      // 旋转UV 45度
      const pUv = patternGeo.attributes.uv;
      const cos45 = Math.cos(Math.PI / 4);
      const sin45 = Math.sin(Math.PI / 4);
      for (let i = 0; i < pUv.count; i++) {
        const u = pUv.getX(i) - 0.5;
        const v = pUv.getY(i) - 0.5;
        pUv.setXY(i, 0.5 + u * cos45 - v * sin45, 0.5 + u * sin45 + v * cos45);
      }
      patternGeo.computeVertexNormals();
      const patternOverlay = new THREE.Mesh(patternGeo, new THREE.MeshStandardMaterial({
        map: patternTexture,
        alphaTest: 0.5,
        roughness: 0.5,
        metalness: 0.02,
        depthWrite: false,
      }));
      patternOverlay.position.set(cx, 0, cz);
      patternOverlay.renderOrder = 2;
      allTiles.add(patternOverlay);

    } else {
      // --- 普通平面砖 ---
      const geo = new THREE.PlaneGeometry(TILE_SIZE - GROUT_WIDTH, TILE_SIZE - GROUT_WIDTH);
      geo.rotateX(-Math.PI / 2);
      const mat = (row + col) % 2 === 0 ? normalTileMaterial : normalTileMat2;
      const tile = new THREE.Mesh(geo, mat);
      tile.position.set(cx, 0, cz);
      tile.castShadow = true;
      tile.receiveShadow = true;
      allTiles.add(tile);
    }
  }
}

// ==================== 网格参考线（可选装饰） ====================
const gridHelper = new THREE.PolarGridHelper(450, 32, 16, 128, '#3a3a50', '#2a2a3a');
gridHelper.position.y = -64.5;
scene.add(gridHelper);

// ==================== OrbitControls ====================
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, -15, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 100;
controls.maxDistance = 1200;
controls.maxPolarAngle = Math.PI * 0.75;
controls.minPolarAngle = 0.1;
controls.update();

// 监听拖拽状态
let isDragging = false;
renderer.domElement.addEventListener('pointerdown', () => {
  isDragging = true;
  container.classList.add('dragging');
});
window.addEventListener('pointerup', () => {
  isDragging = false;
  container.classList.remove('dragging');
});

// ==================== 预设视角 ====================
const presets = {
  reset: {
    position: { x: 400, y: 320, z: 400 },
    target: { x: 0, y: -15, z: 0 },
  },
  top: {
    position: { x: 0, y: 550, z: 1 },
    target: { x: 0, y: -15, z: 0 },
  },
  side: {
    position: { x: 0, y: -15, z: 600 },
    target: { x: 0, y: -15, z: 0 },
  },
};

function animateToPreset(presetKey) {
  const preset = presets[presetKey];
  if (!preset) return;

  // 禁用controls阻尼以避免冲突
  controls.enableDamping = false;

  gsap.to(camera.position, {
    x: preset.position.x,
    y: preset.position.y,
    z: preset.position.z,
    duration: 1.2,
    ease: 'power2.inOut',
  });

  gsap.to(controls.target, {
    x: preset.target.x,
    y: preset.target.y,
    z: preset.target.z,
    duration: 1.2,
    ease: 'power2.inOut',
    onUpdate: () => controls.update(),
    onComplete: () => {
      controls.enableDamping = true;
    },
  });
}

// 按钮事件
document.getElementById('btn-reset').addEventListener('click', () => animateToPreset('reset'));
document.getElementById('btn-top').addEventListener('click', () => animateToPreset('top'));
document.getElementById('btn-side').addEventListener('click', () => animateToPreset('side'));

// 键盘快捷键
window.addEventListener('keydown', (e) => {
  switch (e.key.toLowerCase()) {
    case 'r': animateToPreset('reset'); break;
    case 't': animateToPreset('top'); break;
    case 's': animateToPreset('side'); break;
  }
});

// ==================== 提示文字淡出 ====================
const hintBar = document.getElementById('hint-bar');
let hintTimeout;

function showHintTemporarily() {
  hintBar.style.opacity = '1';
  clearTimeout(hintTimeout);
  hintTimeout = setTimeout(() => {
    hintBar.style.opacity = '0';
  }, 6000);
}

// 初始显示，然后淡出
showHintTemporarily();
setTimeout(() => { hintBar.style.opacity = '0'; }, 6000);

// 交互时重新显示提示
renderer.domElement.addEventListener('pointerdown', showHintTemporarily);
renderer.domElement.addEventListener('wheel', showHintTemporarily);

// ==================== 窗口大小响应 ====================
window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

// ==================== 3D水面动画 —— 点击放水，2秒内流完 ====================

// --- 水面着色器 ---
const waterVertexShader = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDist;
  uniform float uTime;
  uniform float uFlowSpeed;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float dist = length(pos.xz);
    vDist = dist;

    // 波浪随流速增强
    float speed = uFlowSpeed * 3.0;
    float wave = 0.0;
    wave += sin(pos.x * 0.03 + uTime * speed) * cos(pos.z * 0.025 + uTime * speed * 0.7) * 2.5;
    wave += sin(pos.z * 0.035 - uTime * speed * 0.8) * cos(pos.x * 0.028 + uTime * speed * 0.9) * 2.0;
    wave += sin(dist * 0.06 - uTime * speed * 1.2) * 1.8;
    float centerFade = smoothstep(0.0, 80.0, dist);
    pos.y += wave * centerFade;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const waterFragmentShader = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vDist;
  uniform float uTime;
  uniform vec3 uCameraPos;
  uniform float uWaterLevel;
  uniform float uDrainProgress;
  uniform float uFlowSpeed;
  uniform float uFlowStrength;

  void main() {
    float dist = length(vWorldPos.xz);

    // 水深颜色渐变
    vec3 shallow = vec3(0.50, 0.80, 0.95);
    vec3 deep    = vec3(0.10, 0.30, 0.60);
    float depthFactor = smoothstep(0.0, 450.0, dist);
    vec3 waterColor = mix(deep, shallow, 1.0 - depthFactor);

    // 径向流向纹理 —— 射线状流动线
    float angle = atan(vWorldPos.z, vWorldPos.x);
    float speed = uFlowSpeed * 4.0;

    // 放射状流线（多条从中心辐射的线随角度旋转流动）
    float rayCount = 16.0;
    float ray = sin(angle * rayCount - uTime * speed * 1.5) * 0.5 + 0.5;
    ray = smoothstep(0.35, 0.65, ray);
    ray *= smoothstep(50.0, 420.0, dist);
    waterColor += ray * 0.12 * uFlowStrength;

    // 同心圆波纹（向中心汇聚）
    float ring = sin(dist * 0.05 - uTime * speed * 1.2) * 0.5 + 0.5;
    ring = smoothstep(0.4, 0.6, ring);
    ring *= smoothstep(30.0, 430.0, dist);
    waterColor += ring * 0.08 * uFlowStrength;

    // 径向流动条纹（从外向内移动）
    float inward = fract(dist * 0.03 - uTime * speed * 0.8);
    inward = smoothstep(0.0, 0.15, inward) * smoothstep(1.0, 0.85, inward);
    inward *= smoothstep(40.0, 400.0, dist);
    waterColor += inward * 0.1 * uFlowStrength;

    // 菲涅尔效果
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    float fresnel = 1.0 - abs(dot(vNormal, viewDir));
    fresnel = pow(fresnel, 3.5);
    waterColor += fresnel * 0.15;

    // 高光闪烁（流速越快越明显）
    float sparkle = sin(vWorldPos.x * 0.5 + uTime * speed * 1.5) * cos(vWorldPos.z * 0.5 + uTime * speed * 1.3);
    sparkle = smoothstep(0.92, 1.0, sparkle) * 0.35 * uFlowStrength;
    waterColor += sparkle * fresnel;

    // 基础透明度
    float alpha = 0.55 + fresnel * 0.25;

    // 中心地漏孔洞
    float drainHole = smoothstep(20.0, 60.0, dist);
    alpha *= drainHole;

    // 排水动画：从中心向外扩大空洞
    float drainRadius = uDrainProgress * 470.0;
    float drainMask = smoothstep(drainRadius - 30.0, drainRadius + 30.0, dist);
    alpha *= drainMask;

    // 整体水位控制
    alpha *= uWaterLevel;

    gl_FragColor = vec4(waterColor, alpha);
  }
`;

// --- 创建水面网格 ---
const waterSurfaceGeo = new THREE.PlaneGeometry(
  TILE_SIZE * 3, TILE_SIZE * 3,
  120, 120
);
waterSurfaceGeo.rotateX(-Math.PI / 2);

const wPositions = waterSurfaceGeo.attributes.position;
for (let i = 0; i < wPositions.count; i++) {
  const x = wPositions.getX(i);
  const z = -wPositions.getZ(i);
  const d = Math.sqrt(x * x + z * z);
  const baseY = d <= HALF_TILE ? slopeHeight(x, z) + 2.5 : 2.5;
  wPositions.setY(i, baseY);
}
waterSurfaceGeo.computeVertexNormals();

const waterSurfaceMat = new THREE.ShaderMaterial({
  vertexShader: waterVertexShader,
  fragmentShader: waterFragmentShader,
  uniforms: {
    uTime: { value: 0 },
    uCameraPos: { value: new THREE.Vector3() },
    uWaterLevel: { value: 0 },
    uDrainProgress: { value: 0 },
    uFlowSpeed: { value: 0 },
    uFlowStrength: { value: 0 },
  },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
});

const waterSurface = new THREE.Mesh(waterSurfaceGeo, waterSurfaceMat);
waterSurface.renderOrder = 5;
waterSurface.position.y = 0;
allTiles.add(waterSurface);

// ==================== 3D水流束（从四边流向中心） ====================
const streamGroup = new THREE.Group();
streamGroup.renderOrder = 4;
streamGroup.visible = false;
allTiles.add(streamGroup);

const STREAM_COUNT = 40;

const streamVertexShader = /* glsl */`
  varying vec2 vUv;
  varying float vAlpha;
  uniform float uTime;
  uniform float uPhase;
  uniform float uSpeed;
  uniform float uGlobalSpeed;

  void main() {
    vUv = uv;
    float spd = uSpeed * (1.0 + uGlobalSpeed * 2.0);
    float flow = fract(uv.x * 2.5 - uTime * spd + uPhase);
    vAlpha = smoothstep(0.0, 0.15, flow) * smoothstep(1.0, 0.85, flow);
    vAlpha *= 0.7;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const streamFragmentShader = /* glsl */`
  varying vec2 vUv;
  varying float vAlpha;

  void main() {
    vec3 color = mix(vec3(0.35, 0.72, 0.95), vec3(0.75, 0.92, 1.0), vUv.y);
    gl_FragColor = vec4(color, vAlpha);
  }
`;

for (let s = 0; s < STREAM_COUNT; s++) {
  const angle = (s / STREAM_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
  const startR = HALF_TILE * 3 + 40;
  const endR = DRAIN_DISPLAY_RADIUS + 2;

  const sx = Math.cos(angle) * startR;
  const sz = Math.sin(angle) * startR;
  const ex = Math.cos(angle) * endR;
  const ez = Math.sin(angle) * endR;

  const curvePoints = [];
  const segs = 50;
  for (let j = 0; j <= segs; j++) {
    const t = j / segs;
    const cx = sx + (ex - sx) * t;
    const cz = sz + (ez - sz) * t;
    const d = Math.sqrt(cx * cx + cz * cz);
    const cy = d <= HALF_TILE ? slopeHeight(cx, cz) + 2.0 : 2.0;
    curvePoints.push(new THREE.Vector3(cx, cy, cz));
  }
  const curve = new THREE.CatmullRomCurve3(curvePoints);
  const tubeGeo = new THREE.TubeGeometry(curve, 50, 1.8, 6, false);

  const tubeMat = new THREE.ShaderMaterial({
    vertexShader: streamVertexShader,
    fragmentShader: streamFragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: Math.random() },
      uSpeed: { value: 1.5 + Math.random() * 3.0 },
      uGlobalSpeed: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
  });

  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  streamGroup.add(tube);
}

// ==================== 水花粒子（地漏处溅射） ====================
const SPLASH_COUNT = 150;
const splashGeo = new THREE.BufferGeometry();
const splashPositions = new Float32Array(SPLASH_COUNT * 3);
const splashData = new Float32Array(SPLASH_COUNT * 4);

const splashCanvas = document.createElement('canvas');
splashCanvas.width = 16;
splashCanvas.height = 16;
const sctx = splashCanvas.getContext('2d');
const sg = sctx.createRadialGradient(8, 8, 0, 8, 8, 8);
sg.addColorStop(0, 'rgba(255, 255, 255, 1)');
sg.addColorStop(0.2, 'rgba(180, 220, 255, 0.9)');
sg.addColorStop(0.6, 'rgba(60, 140, 220, 0.3)');
sg.addColorStop(1, 'rgba(0, 60, 160, 0)');
sctx.fillStyle = sg;
sctx.fillRect(0, 0, 16, 16);
const splashTex = new THREE.CanvasTexture(splashCanvas);

function resetSplash(i) {
  const angle = Math.random() * Math.PI * 2;
  const r = DRAIN_DISPLAY_RADIUS * (0.3 + Math.random() * 0.7);
  splashPositions[i * 3] = Math.cos(angle) * r;
  splashPositions[i * 3 + 1] = slopeHeight(r, 0) + 3;
  splashPositions[i * 3 + 2] = Math.sin(angle) * r;
  splashData[i * 4] = 0.3 + Math.random() * 0.5;
  splashData[i * 4 + 1] = splashData[i * 4];
  splashData[i * 4 + 2] = (Math.random() - 0.5) * 0.4;
  splashData[i * 4 + 3] = (Math.random() - 0.5) * 0.4;
}

for (let i = 0; i < SPLASH_COUNT; i++) resetSplash(i);

splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPositions, 3));
const splashMat = new THREE.PointsMaterial({
  size: 5,
  map: splashTex,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true,
  color: '#aaddff',
});
const splashPoints = new THREE.Points(splashGeo, splashMat);
splashPoints.renderOrder = 6;
splashPoints.visible = false;
allTiles.add(splashPoints);

// ==================== 放水动画状态机（总时长约1.8秒，2秒内完成） ====================
const WATER_STATES = { IDLE: 0, SURGE: 1, FLOWING: 2, DRAINING: 3 };
let waterState = WATER_STATES.IDLE;
let waterAnimTime = 0;

const SURGE_DURATION = 1.0;    // 水涌出
const FLOW_DURATION = 2.0;     // 水流动
const DRAIN_DURATION = 1.2;    // 水排干 → 总4.2秒

const btnWater = document.getElementById('btn-water');

function startWaterFlow() {
  if (waterState !== WATER_STATES.IDLE) return;

  waterState = WATER_STATES.SURGE;
  waterAnimTime = 0;
  btnWater.disabled = true;

  streamGroup.visible = true;
  splashPoints.visible = true;

  waterSurfaceMat.uniforms.uWaterLevel.value = 0;
  waterSurfaceMat.uniforms.uDrainProgress.value = 0;
  waterSurfaceMat.uniforms.uFlowSpeed.value = 0;
  waterSurfaceMat.uniforms.uFlowStrength.value = 0;
}

btnWater.addEventListener('click', startWaterFlow);

// ==================== 水流更新 ====================
function updateWater(delta) {
  const dt = Math.min(delta, 0.1);
  const time = performance.now() * 0.001;

  waterSurfaceMat.uniforms.uTime.value = time;
  waterSurfaceMat.uniforms.uCameraPos.value.copy(camera.position);

  streamGroup.children.forEach((tube) => {
    tube.material.uniforms.uTime.value = time;
  });

  if (waterState !== WATER_STATES.IDLE) {
    waterAnimTime += dt;

    switch (waterState) {
      case WATER_STATES.SURGE: {
        // 水从四边快速涌入
        const progress = Math.min(waterAnimTime / SURGE_DURATION, 1.0);
        const eased = 1 - Math.pow(1 - progress, 3); // ease-out
        waterSurfaceMat.uniforms.uWaterLevel.value = eased;
        waterSurfaceMat.uniforms.uDrainProgress.value = 0;
        waterSurfaceMat.uniforms.uFlowSpeed.value = 1.0 + progress;
        waterSurfaceMat.uniforms.uFlowStrength.value = progress;
        // 更新流束全局速度
        streamGroup.children.forEach((tube) => {
          tube.material.uniforms.uGlobalSpeed.value = progress;
        });
        if (progress >= 1.0) {
          waterState = WATER_STATES.FLOWING;
          waterAnimTime = 0;
        }
        break;
      }
      case WATER_STATES.FLOWING: {
        // 水全量流动，向中心汇聚
        waterSurfaceMat.uniforms.uWaterLevel.value = 1.0;
        waterSurfaceMat.uniforms.uDrainProgress.value = 0;
        waterSurfaceMat.uniforms.uFlowSpeed.value = 1.5;
        waterSurfaceMat.uniforms.uFlowStrength.value = 1.0;
        streamGroup.children.forEach((tube) => {
          tube.material.uniforms.uGlobalSpeed.value = 1.0;
        });
        if (waterAnimTime >= FLOW_DURATION) {
          waterState = WATER_STATES.DRAINING;
          waterAnimTime = 0;
        }
        break;
      }
      case WATER_STATES.DRAINING: {
        // 水从中心快速排干
        const progress = Math.min(waterAnimTime / DRAIN_DURATION, 1.0);
        const eased = progress * progress; // ease-in 加速
        waterSurfaceMat.uniforms.uWaterLevel.value = 1.0 - eased;
        waterSurfaceMat.uniforms.uDrainProgress.value = eased;
        // 排水时流速加快
        waterSurfaceMat.uniforms.uFlowSpeed.value = 1.5 + progress * 2.0;
        waterSurfaceMat.uniforms.uFlowStrength.value = 1.0 - eased;
        streamGroup.children.forEach((tube) => {
          tube.material.uniforms.uGlobalSpeed.value = 1.0 + progress;
        });
        if (progress >= 1.0) {
          waterSurfaceMat.uniforms.uWaterLevel.value = 0;
          waterSurfaceMat.uniforms.uDrainProgress.value = 0;
          waterSurfaceMat.uniforms.uFlowSpeed.value = 0;
          waterSurfaceMat.uniforms.uFlowStrength.value = 0;
          streamGroup.children.forEach((tube) => {
            tube.material.uniforms.uGlobalSpeed.value = 0;
          });
          streamGroup.visible = false;
          splashPoints.visible = false;
          waterState = WATER_STATES.IDLE;
          waterAnimTime = 0;
          btnWater.disabled = false;
        }
        break;
      }
    }
  }

  // 水花粒子
  if (waterState !== WATER_STATES.IDLE) {
    const sAttr = splashGeo.attributes.position;
    const sArr = sAttr.array;
    const splashSpeed = waterState === WATER_STATES.DRAINING ? 2.0 : 1.0;
    for (let i = 0; i < SPLASH_COUNT; i++) {
      splashData[i * 4] -= dt * splashSpeed;
      if (splashData[i * 4] <= 0) {
        resetSplash(i);
        continue;
      }
      const progress = 1 - splashData[i * 4] / splashData[i * 4 + 1];
      sArr[i * 3] += splashData[i * 4 + 2] * dt * 40;
      sArr[i * 3 + 1] += dt * (10 - progress * 15);
      sArr[i * 3 + 2] += splashData[i * 4 + 3] * dt * 40;
      sArr[i * 3 + 1] -= dt * 20 * progress;
    }
    sAttr.needsUpdate = true;
  }
}

// ==================== 渲染循环 ====================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  updateWater(delta);

  controls.update();
  renderer.render(scene, camera);
}

animate();

// ==================== 调试信息 ====================
console.log('地漏砖3D交互系统已就绪');
console.log('操作: 拖拽旋转 | 滚轮缩放 | 右键平移');
console.log('快捷键: R=重置视角 T=俯视 S=侧视');