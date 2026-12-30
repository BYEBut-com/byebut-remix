import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Configuración para la carga y renderizado de avatares GLB.
 */
export interface AritaGlbAvatarConfig {
  /** URL del archivo GLB */
  url: string;
  /** Nombre del clip de animación por defecto (ej: 'Idle') */
  defaultClipName?: string;
  /** Escala objetivo del avatar (por defecto 1.74m para altura humana estándar) */
  targetScale?: number;
  /** Opción para centrar el modelo en el origen */
  centerModel?: boolean;
}

/**
 * Estado de carga del avatar GLB.
 */
export type AritaGlbAvatarState = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Clase que encapsula la carga, preparación y control de animación
 * de un avatar GLB para el motor de escena de Arita.
 */
export class AritaGlbAvatar {
  private config: AritaGlbAvatarConfig;
  private scene: THREE.Scene;
  private mixer: THREE.AnimationMixer | null = null;
  private action: THREE.AnimationAction | null = null;
  private model: THREE.Group | null = null;
  private state: AritaGlbAvatarState = 'idle';
  private loader: GLTFLoader;
  private clips: Map<string, THREE.AnimationClip> = new Map();

  constructor(scene: THREE.Scene, config: AritaGlbAvatarConfig) {
    this.scene = scene;
    this.config = {
      ...config,
      targetScale: config.targetScale ?? 1.74,
      centerModel: config.centerModel ?? true,
    };
    this.loader = new GLTFLoader();
  }

  /**
   * Obtiene el estado actual de carga.
   */
  public getState(): AritaGlbAvatarState {
    return this.state;
  }

  /**
   * Obtiene el grupo de escena del modelo cargado.
   */
  public getModel(): THREE.Group | null {
    return this.model;
  }

  /**
   * Carga el archivo GLB de forma asíncrona.
   * @returns Promesa que se resuelve cuando el modelo está listo para renderizar.
   */
  public async load(): Promise<void> {
    if (this.state === 'loading' || this.state === 'ready') {
      return;
    }

    this.state = 'loading';

    try {
      const gltf: GLTF = await this.loader.loadAsync(this.config.url);
      this.processModel(gltf.scene, gltf.animations);
      this.state = 'ready';
    } catch (error) {
      this.state = 'error';
      throw new Error(`Error al cargar el avatar GLB: ${error instanceof Error ? error.message : 'Desconocido'}`);
    }
  }

  /**
   * Procesa el modelo GLTF: normaliza escala, centra y extrae clips de animación.
   */
  private processModel(scene: THREE.Group, animations: THREE.AnimationClip[]): void {
    // 1. Extraer y mapear clips de animación
    if (animations && animations.length > 0) {
      animations.forEach((clip) => {
        this.clips.set(clip.name, clip);
      });
    }

    // 2. Normalizar escala y posición
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Calcular escala para que la altura sea targetScale (asumiendo que el eje Y es la altura)
    if (size.y > 0) {
      const scale = (this.config.targetScale ?? 1.74) / size.y;
      scene.scale.setScalar(scale);
    }

    // 3. Centrar el modelo si se solicita
    if (this.config.centerModel) {
      // Recalcular bounding box tras la escala
      const newBox = new THREE.Box3().setFromObject(scene);
      const newCenter = new THREE.Vector3();
      newBox.getCenter(newCenter);
      scene.position.sub(newCenter);
    }

    // 4. Agregar al escenario
    this.model = scene;
    this.scene.add(this.model);

    // 5. Inicializar mixer y acción por defecto
    this.mixer = new THREE.AnimationMixer(this.model);
    const defaultClipName = this.config.defaultClipName ?? 'Idle';
    const clip = this.clips.get(defaultClipName) ?? Array.from(this.clips.values())[0];

    if (clip) {
      this.action = this.mixer.clipAction(clip);
      this.action.play();
    }
  }

  /**
   * Cambia a una animación específica por nombre.
   * @param clipName Nombre del clip de animación.
   * @returns true si la animación fue encontrada y activada, false en caso contrario.
   */
  public playAnimation(clipName: string): boolean {
    if (!this.mixer || this.state !== 'ready') {
      return false;
    }

    const clip = this.clips.get(clipName);
    if (!clip) {
      return false;
    }

    const newAction = this.mixer.clipAction(clip);

    if (this.action) {
      this.action.fadeOut(0.25);
    }

    newAction.reset();
    newAction.fadeIn(0.25);
    newAction.play();

    this.action = newAction;
    return true;
  }

  /**
   * Actualiza el mixer de animación. Debe llamarse en el bucle de renderizado.
   * @param delta Tiempo transcurrido desde el último frame.
   */
  public update(delta: number): void {
    if (this.mixer) {
      this.mixer.update(delta);
    }
  }

  /**
   * Limpia recursos: elimina el modelo del escenario y libera la memoria.
   */
  public dispose(): void {
    if (this.model) {
      this.scene.remove(this.model);
      this.model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((mat) => mat.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      this.model = null;
    }

    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }

    this.action = null;
    this.clips.clear();
    this.state = 'idle';
  }

  /**
   * Obtiene la lista de nombres de clips disponibles.
   */
  public getAvailableClips(): string[] {
    return Array.from(this.clips.keys());
  }
}