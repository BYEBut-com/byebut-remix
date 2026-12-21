import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { AritaEmotion } from '../robotics/commands';
import {
  type AvatarAppearance,
  type CameraPreset,
  type ChassisMaterialId,
  type SimulationAction,
} from '../robotics/physics';
import { buildAritaHuman } from './aritaHuman';
import { buildAritaRobot, type AritaRobotRig } from './aritaRobot';
import {
  DEFAULT_POST_PROCESS,
  VignetteChromaticAberrationShader,
  type PostProcessConfig,
} from './postProcessing';
import { createContactShadowTexture, createFloorGridTexture } from './textures';

export interface SceneLiveParams {
  appearance: AvatarAppearance;
  cameraPreset: CameraPreset;
  chassisMaterial: ChassisMaterialId;
  heightM: number;
  action: SimulationAction;
  actionVariant?: string;
  degraded: boolean;
  loadPct: number;
  speaking: boolean;
  lipAmplitude: number;
  strideHz: number;
  jumpApexM: number;
  jumpSignal: number;
  comOffsetM?: number;
  emotion?: AritaEmotion;
  postProcess?: PostProcessConfig;
}

export interface SceneEngineCallbacks {
  onJumpImpact?: () => void;
  onModelLoaded?: (name: string) => void;
  onModelError?: (error: string) => void;
  onContextLost?: () => void;
  onSoftwareGlDetected?: (isSoftware: boolean) => void;
}

const _headWorld = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class AritaSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private opticsPass: ShaderPass | null = null;
  private humanRig: AritaRobotRig;
  private robotRig: AritaRobotRig;
  private climbWall: THREE.Group;
  private climbHolds: THREE.Mesh[] = [];
  private danceRing: THREE.Mesh;
  private danceRingOuter: THREE.Mesh;
  private walkTrack: THREE.Group;
  private walkBars: THREE.Mesh[] = [];
  private zmpStage: THREE.Group;
  private zmpDot: THREE.Mesh;
  private customModel: THREE.Group | null = null;
  private customModelMaterials: Array<{
    mesh: THREE.Mesh;
    orig: THREE.Material | THREE.Material[];
  }> = [];
  private xrayCustomMat: THREE.MeshPhysicalMaterial;
  private contactShadow: THREE.Mesh;
  private rimLight: THREE.DirectionalLight;
  private floorTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private envRT: THREE.WebGLRenderTarget;
  private resizeObserver: ResizeObserver;

  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTs = 0;
  private elapsed = 0;
  private lastPreset: CameraPreset = 'full';
  private lastAppearance: AvatarAppearance = 'human';
  private lastMaterial: ChassisMaterialId = 'titanium';
  private lastHeight = 1.78;
  private lastJumpSignal = 0;
  private transitioningCamera = false;

  private params: SceneLiveParams;
  private callbacks: SceneEngineCallbacks;

  constructor(
    container: HTMLElement,
    initialParams: SceneLiveParams,
    callbacks: SceneEngineCallbacks = {}
  ) {
    this.container = container;
    this.params = { ...initialParams };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.callbacks.onSoftwareGlDetected?.(this.isSoftwareGl);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-label', 'Visor 3D interactivo de SuperARITA');
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b14');
    this.scene.fog = new THREE.FogExp2('#070b14', 0.088);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.5;
    this.controls.maxDistance = 6.5;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('start', () => {
      this.transitioningCamera = false;
    });

    // Cinematic portrait + studio lighting rig (flattering on both skin/bob hair and brushed titanium!)
    const hemi = new THREE.HemisphereLight('#c8dcff', '#0c1120', 1.05);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff1e3', 2.45);
    keyLight.position.set(2.4, 3.8, 3.6);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2.2;
      keyLight.shadow.camera.right = 2.2;
      keyLight.shadow.camera.top = 2.8;
      keyLight.shadow.camera.bottom = -0.8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Signature cyan edge rim light behind ARITA
    this.rimLight = new THREE.DirectionalLight('#22d3ee', 2.35);
    this.rimLight.position.set(-2.2, 2.4, -2.6);
    this.scene.add(this.rimLight);

    // Subtle cool-soft fill opposite key so cheekbones & hair stay sculpted
    const fillLight = new THREE.DirectionalLight('#93c5fd', 0.85);
    fillLight.position.set(-2.8, 1.5, 2.0);
    this.scene.add(fillLight);

    // Technical dark studio floor & pedestal
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.floorTex = createFloorGridTexture(1024, maxAniso);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({
        map: this.floorTex,
        roughness: 0.8,
        metalness: 0.14,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const pedestalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.485, 64),
      new THREE.MeshBasicMaterial({ color: '#06b6d4', transparent: true, opacity: 0.42 })
    );
    pedestalRing.rotation.x = -Math.PI / 2;
    pedestalRing.position.y = 0.006;
    this.scene.add(pedestalRing);

    // Dual harmonic dance floor pulse rings (visible during 122 BPM dance mode)
    this.danceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.665, 64),
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.danceRing.rotation.x = -Math.PI / 2;
    this.danceRing.position.y = 0.015;
    this.scene.add(this.danceRing);

    this.danceRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 0.955, 64),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
    this.danceRingOuter.rotation.x = -Math.PI / 2;
    this.danceRingOuter.position.y = 0.014;
    this.scene.add(this.danceRingOuter);

    // Scrolling treadmill calibration lane (visible during fast walk mode)
    this.walkTrack = new THREE.Group();
    this.walkTrack.visible = false;
    const walkRailGeo = new THREE.BoxGeometry(0.018, 0.008, 2.2);
    const walkRailMat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.45,
    });
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(walkRailGeo, walkRailMat);
      r.position.set(side * 0.42, 0.012, 0);
      this.walkTrack.add(r);
    }
    const barGeo = new THREE.BoxGeometry(0.76, 0.006, 0.032);
    const barMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.34,
    });
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Mesh(barGeo, barMat);
      b.position.set(0, 0.011, -1.0 + i * 0.28);
      this.walkTrack.add(b);
      this.walkBars.push(b);
    }
    this.scene.add(this.walkTrack);

    // Balance / Squat ZMP stability target stage (shifts dot with comOffsetM!)
    this.zmpStage = new THREE.Group();
    this.zmpStage.visible = false;
    const zmpRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.345, 48),
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      })
    );
    zmpRing.rotation.x = -Math.PI / 2;
    zmpRing.position.y = 0.018;
    this.zmpStage.add(zmpRing);
    this.zmpDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 24),
      new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide, toneMapped: false })
    );
    this.zmpDot.rotation.x = -Math.PI / 2;
    this.zmpDot.position.y = 0.022;
    this.zmpStage.add(this.zmpDot);
    this.scene.add(this.zmpStage);

    this.shadowTex = createContactShadowTexture(256);
    this.contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.56, 36),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.01;
    this.scene.add(this.contactShadow);

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.004, 8, 96),
      new THREE.MeshBasicMaterial({ color: '#0e7490', transparent: true, opacity: 0.28 })
    );
    haloRing.position.set(0, 1.18, -0.85);
    this.scene.add(haloRing);

    // Translucent virtual climbing wall rig (appears smoothly during 'climb' test!)
    this.climbWall = new THREE.Group();
    this.climbWall.visible = false;
    this.climbWall.position.set(0, 1.15, 0.56);
    const wallFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 2.26, 0.03),
      new THREE.MeshBasicMaterial({
        color: '#081222',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    this.climbWall.add(wallFrame);
    const railMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
    });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.014, 2.28, 0.042), railMat);
      rail.position.set(side * 0.535, 0, 0);
      this.climbWall.add(rail);
    }
    const rungMat = new THREE.MeshBasicMaterial({
      color: '#0e7490',
      transparent: true,
      opacity: 0.35,
    });
    for (let r = 0; r < 6; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.008, 0.012), rungMat);
      rung.position.set(0, -0.9 + r * 0.36, 0.01);
      this.climbWall.add(rung);
    }
    const holdMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#06b6d4',
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.35,
      toneMapped: false,
    });
    const holdGeo = new THREE.BoxGeometry(0.13, 0.036, 0.065);
    for (let i = 0; i < 8; i++) {
      const h = new THREE.Mesh(holdGeo, holdMat);
      h.position.set(i % 2 === 0 ? -0.24 : 0.24, -0.95 + i * 0.28, -0.04);
      this.climbWall.add(h);
      this.climbHolds.push(h);
    }
    this.scene.add(this.climbWall);

    // Build BOTH rigs: Humana ARITA + Mecánica Robot
    this.humanRig = buildAritaHuman();
    this.robotRig = buildAritaRobot(initialParams.chassisMaterial);
    this.humanRig.setHeightScale(initialParams.heightM);
    this.robotRig.setHeightScale(initialParams.heightM);
    this.scene.add(this.humanRig.root);
    this.scene.add(this.robotRig.root);

    this.applyAppearanceVisibility(initialParams.appearance);
    this.activeRig().setXRay(initialParams.cameraPreset === 'xray');

    this.xrayCustomMat = new THREE.MeshPhysicalMaterial({
      color: '#0ea5e9',
      emissive: '#0284c7',
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.28,
      roughness: 0.2,
      depthWrite: false,
      wireframe: true,
    });

    this.computeCameraPresetTargets(initialParams.cameraPreset, _targetCamPos, _targetLookAt);
    this.camera.position.copy(_targetCamPos);
    this.controls.target.copy(_targetLookAt);
    this.controls.update();

    this.lastPreset = initialParams.cameraPreset;
    this.lastAppearance = initialParams.appearance;
    this.lastMaterial = initialParams.chassisMaterial;
    this.lastHeight = initialParams.heightM;
    this.lastJumpSignal = initialParams.jumpSignal;

    if (!this.isSoftwareGl) {
      const pp = initialParams.postProcess ?? DEFAULT_POST_PROCESS;
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        pp.bloomStrength,
        0.32,
        0.88
      );
      this.composer.addPass(this.bloomPass);
      this.opticsPass = new ShaderPass(VignetteChromaticAberrationShader);
      this.opticsPass.uniforms.uVignette.value = pp.vignetteIntensity;
      this.opticsPass.uniforms.uChromaticAberration.value = pp.chromaticAberration;
      this.composer.addPass(this.opticsPass);
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTs = performance.now();
    this.tick();
  }

  private activeRig(): AritaRobotRig {
    return this.params.appearance === 'human' ? this.humanRig : this.robotRig;
  }

  private applyAppearanceVisibility(appearance: AvatarAppearance) {
    if (this.customModel) {
      this.humanRig.root.visible = false;
      this.robotRig.root.visible = false;
      return;
    }
    this.humanRig.root.visible = appearance === 'human';
    this.robotRig.root.visible = appearance === 'mechanical';
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private computeCameraPresetTargets(
    preset: CameraPreset,
    outPos: THREE.Vector3,
    outTarget: THREE.Vector3
  ) {
    const h = this.params.heightM;
    const scale = h / 1.78;
    if (preset === 'closeup') {
      this.activeRig().getHeadWorldPosition(_headWorld);
      const y = this.customModel ? h * 0.89 : _headWorld.y - 0.015;
      outTarget.set(0, y, 0.02);
      outPos.set(0.08, y + 0.025, 0.82 * Math.max(0.86, scale));
    } else if (preset === 'xray') {
      outTarget.set(0, h * 0.52, 0);
      outPos.set(1.22 * scale, h * 0.62, 2.75 * scale);
    } else {
      outTarget.set(0, h * 0.52, 0);
      outPos.set(0.45 * scale, h * 0.7, 3.25 * scale);
    }
  }

  public updateParams(next: SceneLiveParams) {
    this.params = { ...next };

    if (next.appearance !== this.lastAppearance) {
      this.lastAppearance = next.appearance;
      this.applyAppearanceVisibility(next.appearance);
      const xray = next.cameraPreset === 'xray';
      this.humanRig.setXRay(xray);
      this.robotRig.setXRay(xray);
      if (next.cameraPreset === 'closeup') {
        this.transitioningCamera = true;
      }
    }

    if (next.chassisMaterial !== this.lastMaterial) {
      this.lastMaterial = next.chassisMaterial;
      this.robotRig.setMaterial(next.chassisMaterial);
    }

    if (Math.abs(next.heightM - this.lastHeight) > 0.001) {
      this.lastHeight = next.heightM;
      this.humanRig.setHeightScale(next.heightM);
      this.robotRig.setHeightScale(next.heightM);
      if (this.customModel) {
        this.scaleAndGroundCustomModel(this.customModel, next.heightM);
      }
    }

    if (next.cameraPreset !== this.lastPreset) {
      this.lastPreset = next.cameraPreset;
      const xray = next.cameraPreset === 'xray';
      this.humanRig.setXRay(xray);
      this.robotRig.setXRay(xray);
      this.applyCustomModelXRay(xray);
      this.transitioningCamera = true;
    }

    if (next.jumpSignal !== this.lastJumpSignal) {
      this.lastJumpSignal = next.jumpSignal;
      this.humanRig.triggerJump();
      this.robotRig.triggerJump();
    }

    // Show dedicated 3D virtual test stages for climb, walk, balance, and recover
    this.climbWall.visible = next.action === 'climb' && !next.degraded;
    this.climbWall.rotation.x =
      next.action === 'climb' && next.actionVariant === 'overhang' ? -0.32 : 0;
    this.walkTrack.visible = next.action === 'walk' && !next.degraded;
    this.zmpStage.visible =
      (next.action === 'balance' || next.action === 'recover') && !next.degraded;

    if (next.postProcess) {
      if (this.bloomPass) {
        this.bloomPass.strength = next.postProcess.bloomStrength;
      }
      if (this.opticsPass) {
        this.opticsPass.uniforms.uVignette.value = next.postProcess.vignetteIntensity;
        this.opticsPass.uniforms.uChromaticAberration.value = next.postProcess.chromaticAberration;
      }
    }

    if (next.degraded) {
      this.rimLight.color.set('#f59e0b');
      this.rimLight.intensity = 1.95;
    } else if (next.action === 'dance') {
      this.rimLight.color.set('#38bdf8');
      this.rimLight.intensity = 2.85;
    } else {
      this.rimLight.color.set('#22d3ee');
      this.rimLight.intensity = 2.35;
    }
  }

  public async loadCustomModel(file: File): Promise<void> {
    const loader = new GLTFLoader();
    const buffer = await file.arrayBuffer();
    return new Promise<void>((resolve, reject) => {
      loader.parse(
        buffer,
        '',
        (gltf) => {
          this.clearCustomModel();
          const model = gltf.scene;
          this.customModelMaterials = [];
          model.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = !this.isSoftwareGl;
              mesh.receiveShadow = true;
              this.customModelMaterials.push({ mesh, orig: mesh.material });
            }
          });
          this.scaleAndGroundCustomModel(model, this.params.heightM);
          this.customModel = model;
          this.humanRig.root.visible = false;
          this.robotRig.root.visible = false;
          this.scene.add(model);
          if (this.params.cameraPreset === 'xray') {
            this.applyCustomModelXRay(true);
          }
          this.callbacks.onModelLoaded?.(file.name);
          resolve();
        },
        (err) => {
          const msg = err instanceof Error ? err.message : 'No se pudo parsear el archivo GLB/VRM.';
          this.callbacks.onModelError?.(msg);
          reject(new Error(msg));
        }
      );
    });
  }

  public restoreBaseRobot() {
    this.clearCustomModel();
    this.applyAppearanceVisibility(this.params.appearance);
    this.activeRig().setXRay(this.params.cameraPreset === 'xray');
  }

  private clearCustomModel() {
    if (!this.customModel) return;
    this.scene.remove(this.customModel);
    this.customModel.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry?.dispose();
      }
    });
    this.customModelMaterials = [];
    this.customModel = null;
  }

  private applyCustomModelXRay(enabled: boolean) {
    for (const entry of this.customModelMaterials) {
      entry.mesh.material = enabled ? this.xrayCustomMat : entry.orig;
    }
  }

  private scaleAndGroundCustomModel(model: THREE.Group, targetHeightM: number) {
    model.scale.setScalar(1);
    model.position.set(0, 0, 0);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const safeH = Math.max(0.01, size.y);
    const s = targetHeightM / safeH;
    model.scale.setScalar(s);
    model.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
      this.bloomPass?.resolution.set(width, height);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.elapsed += dt;

    this.activeRig().updateAnimation({
      dt,
      time: this.elapsed,
      action: this.params.action,
      actionVariant: this.params.actionVariant,
      degraded: this.params.degraded,
      loadPct: this.params.loadPct,
      speaking: this.params.speaking,
      lipAmplitude: this.params.lipAmplitude,
      strideHz: this.params.strideHz,
      jumpApexM: this.params.jumpApexM,
      emotion: this.params.emotion,
      onJumpImpact: this.callbacks.onJumpImpact,
    });

    // Scroll climbing holds downward smoothly during vertical climb simulation
    if (this.climbWall.visible) {
      const climbScroll = this.params.actionVariant === 'fast' ? 0.68 : 0.42;
      for (const hold of this.climbHolds) {
        hold.position.y -= dt * climbScroll;
        if (hold.position.y < -1.05) hold.position.y += 2.24;
      }
    }

    // Scroll treadmill calibration bars backward during walk test
    if (this.walkTrack.visible) {
      const speed = Math.max(0.8, this.params.strideHz * 0.95);
      for (const bar of this.walkBars) {
        bar.position.z -= dt * speed;
        if (bar.position.z < -1.08) bar.position.z += 2.24;
      }
    }

    // Live ZMP stability indicator dot during balance/squat & recover tests
    if (this.zmpStage.visible) {
      const comOff = this.params.comOffsetM ?? 0;
      const swayAmp =
        this.params.action === 'recover' || this.params.actionVariant === 'perturbation'
          ? 0.16
          : this.params.actionVariant === 'unipodal'
            ? 0.08
            : 0.032;
      const swayFreq = this.params.action === 'recover' ? 4.2 : 2.2;
      const sway = Math.sin(this.elapsed * swayFreq) * swayAmp;
      this.zmpDot.position.x = sway;
      this.zmpDot.position.z = Math.max(-0.26, Math.min(0.26, comOff * 2.4));
      const dotMat = this.zmpDot.material as THREE.MeshBasicMaterial;
      dotMat.color.set(
        Math.abs(comOff) >= 0.065 || this.params.action === 'recover' ? '#f59e0b' : '#10b981'
      );
    }

    // Pulse dual harmonic dance rings to selected dance BPM rhythm
    const danceMat = this.danceRing.material as THREE.MeshBasicMaterial;
    const danceOuterMat = this.danceRingOuter.material as THREE.MeshBasicMaterial;
    if (this.params.action === 'dance' && !this.params.degraded) {
      const bpm =
        this.params.actionVariant === 'energy'
          ? 148
          : this.params.actionVariant === 'soft'
            ? 96
            : 122;
      const beat = 0.5 + 0.5 * Math.sin(this.elapsed * (bpm / 60) * Math.PI * 2);
      const offBeat = 0.5 + 0.5 * Math.cos(this.elapsed * (bpm / 60) * Math.PI);
      danceMat.opacity = 0.25 + beat * 0.52;
      this.danceRing.scale.setScalar(1 + beat * 0.14);
      danceOuterMat.opacity = 0.12 + offBeat * 0.34;
      this.danceRingOuter.scale.setScalar(1 + offBeat * 0.08);
    } else {
      danceMat.opacity = 0;
      danceOuterMat.opacity = 0;
    }

    if (this.customModel) {
      this.customModel.rotation.y = Math.sin(this.elapsed * 0.45) * 0.08;
    }

    if (this.transitioningCamera) {
      this.computeCameraPresetTargets(this.params.cameraPreset, _targetCamPos, _targetLookAt);
      const dampLambda = this.isSoftwareGl ? 10 : 5.2;
      const k = 1 - Math.exp(-dampLambda * dt);
      this.camera.position.lerp(_targetCamPos, k);
      this.controls.target.lerp(_targetLookAt, k);
      if (
        this.camera.position.distanceToSquared(_targetCamPos) < 0.0004 &&
        this.controls.target.distanceToSquared(_targetLookAt) < 0.0004
      ) {
        this.transitioningCamera = false;
      }
    }

    this.controls.update();

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.clearCustomModel();
    this.humanRig.dispose();
    this.robotRig.dispose();
    this.xrayCustomMat.dispose();
    this.floorTex.dispose();
    this.shadowTex.dispose();
    this.envRT.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
