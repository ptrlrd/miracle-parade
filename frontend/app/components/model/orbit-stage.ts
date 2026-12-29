import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  NoToneMapping,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SkinnedMesh,
  Spherical,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { usesMeshopt } from "./glb-format";
import { frameOf, viewOf, type PhotoView } from "@/lib/passport-recipe";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

const FIELD_OF_VIEW = 26;
const AMBIENT = 1.75;
const HEMISPHERE = 0.55;
const KEY = 1.25;
const TURN_SPEED = 1.6;
const MAX_PIXEL_RATIO = 2;
const KEPT_FILES = 48;
const EASE = 9;
const ORBIT_STEP = MathUtils.degToRad(12);
const ZOOM_STEP = 0.82;
const PAN_STEP = 0.08;
const IDLE_FRAMES = 30;

const files = new Map<string, Promise<ArrayBuffer>>();

function fileBytes(url: string): Promise<ArrayBuffer> {
  const known = files.get(url);
  if (known) {
    files.delete(url);
    files.set(url, known);
    return known;
  }
  const request = fetch(url).then((response) => {
    if (!response.ok) throw new Error(`No model at ${url}`);
    return response.arrayBuffer();
  });
  files.set(url, request);
  request.catch(() => files.delete(url));
  if (files.size > KEPT_FILES) {
    for (const key of files.keys()) {
      files.delete(key);
      break;
    }
  }
  return request;
}

type Decoder = typeof import("three/examples/jsm/libs/meshopt_decoder.module.js").MeshoptDecoder;

let meshoptDecoder: Promise<Decoder> | null = null;

function loadMeshopt(): Promise<Decoder> {
  meshoptDecoder ??= import("three/examples/jsm/libs/meshopt_decoder.module.js").then(
    (module) => module.MeshoptDecoder,
  );
  return meshoptDecoder;
}

export async function loadModel(url: string): Promise<GLTF> {
  const bytes = await fileBytes(url);
  const loader = new GLTFLoader();
  if (usesMeshopt(bytes)) loader.setMeshoptDecoder(await loadMeshopt());
  return loader.parseAsync(bytes, "");
}

export function prefersStillness(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof Texture) {
      const image = value.image as { close?: () => void } | null;
      value.dispose();
      image?.close?.();
    }
  }
  material.dispose();
}

export function disposeObject(object: Object3D): void {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    if (child instanceof SkinnedMesh) child.skeleton.dispose();
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      disposeMaterial(material);
    }
  });
}

export function boundsOf(object: Object3D): Box3 {
  object.updateWorldMatrix(true, true);
  const bounds = new Box3();
  const part = new Box3();
  const visit = (child: Object3D) => {
    if (!child.visible) return;
    if (child instanceof Mesh) {
      if (child instanceof SkinnedMesh) {
        child.computeBoundingBox();
        if (child.boundingBox) part.copy(child.boundingBox);
      } else {
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        part.copy(child.geometry.boundingBox);
      }
      if (!part.isEmpty()) bounds.union(part.applyMatrix4(child.matrixWorld));
    }
    child.children.forEach(visit);
  };
  visit(object);
  return bounds;
}

export interface StageOptions {
  antialias?: boolean;
  pixelRatioCap?: number;
  frameCap?: number | null;
  touchAction?: string;
  autoRotate?: boolean;
  pan?: boolean;
}

export interface SnapshotOptions {
  width?: number;
  height?: number;
  type?: string;
  quality?: number;
}

interface Fit {
  halfHeight: number;
  halfWidth: number;
  margin: number;
  distance: number;
  center: Vector3;
  turn: number;
  tilt: number;
}

interface Goal {
  target: Vector3;
  distance: number;
  direction: Vector3 | null;
}

export class OrbitStage {
  readonly scene = new Scene();
  animator: ((delta: number) => boolean) | null = null;
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 200);
  private readonly renderer: WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly resizes: ResizeObserver;
  private readonly sight: IntersectionObserver;
  private fit: Fit | null = null;
  private goal: Goal | null = null;
  private stale = true;
  private seen = true;
  private running = false;
  private loop = 0;
  private last = 0;
  private waited = 0;
  private idleFrames = 0;
  private pixelCap: number;
  private cap: number | null;

  constructor(
    private readonly host: HTMLElement,
    private readonly still: boolean,
    options: StageOptions = {},
  ) {
    this.renderer = new WebGLRenderer({ alpha: true, antialias: options.antialias ?? true });
    this.renderer.setClearColor(0, 0);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.pixelCap = options.pixelRatioCap ?? MAX_PIXEL_RATIO;
    this.cap = options.frameCap ?? null;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.pixelCap));
    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.cursor = "grab";
    host.appendChild(canvas);

    const key = new DirectionalLight(undefined, KEY);
    key.position.set(-0.6, 1.1, 1.6);
    this.camera.add(key, key.target);
    key.target.position.set(0, 0, -1);
    const fill = new HemisphereLight(undefined, new Color().setScalar(0.62), HEMISPHERE);
    this.scene.add(new AmbientLight(undefined, AMBIENT), fill, this.camera);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = options.pan ?? false;
    this.controls.screenSpacePanning = true;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.9;
    this.controls.autoRotate = (options.autoRotate ?? true) && !still;
    this.controls.autoRotateSpeed = TURN_SPEED;
    this.controls.minPolarAngle = MathUtils.degToRad(12);
    this.controls.maxPolarAngle = MathUtils.degToRad(150);
    canvas.style.touchAction = options.touchAction ?? "pan-y";
    this.controls.addEventListener("start", this.touched);
    this.controls.addEventListener("change", this.invalidate);

    this.resizes = new ResizeObserver(this.resize);
    this.resizes.observe(host);
    this.sight = new IntersectionObserver(([entry]) => {
      this.seen = entry.isIntersecting;
      if (this.seen) this.invalidate();
    });
    this.sight.observe(host);
    document.addEventListener("visibilitychange", this.invalidate);
    this.resize();
    this.wake();
  }

  readonly invalidate = (): void => {
    this.stale = true;
    this.wake();
  };

  private wake(): void {
    if (this.running || !this.seen || document.hidden) return;
    this.running = true;
    this.last = 0;
    this.idleFrames = 0;
    this.loop = window.requestAnimationFrame(this.tick);
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  set orbiting(enabled: boolean) {
    this.controls.enabled = enabled;
  }

  set autoRotate(enabled: boolean) {
    this.controls.autoRotate = enabled && !this.still;
    this.invalidate();
  }

  set pixelRatioCap(cap: number) {
    if (cap === this.pixelCap) return;
    this.pixelCap = cap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.resize();
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  set frameCap(cap: number | null) {
    this.cap = cap;
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  setLimits(pixelRatioCap: number, frameCap: number | null): void {
    this.pixelRatioCap = pixelRatioCap;
    this.cap = frameCap;
    this.invalidate();
  }

  set onTouch(listener: (() => void) | null) {
    this.touchListener = listener;
  }

  private touchListener: (() => void) | null = null;

  rayThrough(clientX: number, clientY: number): Raycaster {
    const box = this.renderer.domElement.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(
      new Vector2(
        ((clientX - box.left) / box.width) * 2 - 1,
        -((clientY - box.top) / box.height) * 2 + 1,
      ),
      this.camera,
    );
    return ray;
  }

  private readonly touched = (): void => {
    this.goal = null;
    if (this.controls.autoRotate) {
      this.controls.autoRotate = false;
      this.touchListener?.();
    }
    this.renderer.domElement.style.cursor = "grabbing";
    window.addEventListener(
      "pointerup",
      () => {
        this.renderer.domElement.style.cursor = "grab";
      },
      { once: true },
    );
  };

  private readonly resize = (): void => {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.fit) {
      const before = this.fit.distance;
      this.fit.distance = this.distanceFor(this.fit);
      const scale = this.fit.distance / before;
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.multiplyScalar(scale);
      this.camera.position.copy(this.controls.target).add(offset);
      if (this.goal) this.goal.distance *= scale;
      this.limitZoom(this.fit.distance);
    }
    this.invalidate();
  };

  private distanceFor(fit: Pick<Fit, "halfHeight" | "halfWidth" | "margin">): number {
    const vertical = Math.tan(MathUtils.degToRad(this.camera.fov) / 2);
    const horizontal = vertical * this.camera.aspect;
    const needed = Math.max(fit.halfHeight / vertical, fit.halfWidth / horizontal);
    return needed * fit.margin + fit.halfWidth * 0.6;
  }

  private limitZoom(distance: number): void {
    this.controls.minDistance = distance * 0.22;
    this.controls.maxDistance = distance * 2.2;
  }

  frame(bounds: Box3, { margin = 1.04, turn = 24, tilt = 8 } = {}, center = bounds.getCenter(new Vector3())): void {
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(new Vector3());
    const halfWidth = Math.max(Math.hypot(size.x, size.z) / 2, 1e-4);
    const halfHeight = Math.max(size.y / 2, 1e-4);
    const distance = this.distanceFor({ halfHeight, halfWidth, margin });
    const offset = this.camera.position.clone().sub(this.controls.target);
    const before = this.fit;
    if (before) {
      offset.multiplyScalar(distance / before.distance);
    } else {
      offset.setFromSphericalCoords(distance, MathUtils.degToRad(90 - tilt), MathUtils.degToRad(turn));
    }
    this.fit = { halfHeight, halfWidth, margin, distance, center: center.clone(), turn, tilt };
    if (before && !this.still) {
      const moved =
        before.center.distanceTo(center) > distance * 1e-3 ||
        Math.abs(before.distance - distance) > distance * 1e-3;
      if (moved) {
        this.goal = {
          target: center.clone(),
          distance: this.goal ? this.goal.distance * (distance / before.distance) : offset.length(),
          direction: this.goal?.direction ?? null,
        };
      }
    } else if (!this.goal) {
      this.controls.target.copy(center);
      this.camera.position.copy(center).add(offset);
    }
    this.camera.near = Math.max(distance / 200, 0.001);
    this.camera.far = distance * 20;
    this.camera.updateProjectionMatrix();
    this.limitZoom(distance);
    this.controls.update();
    this.invalidate();
  }

  get framed(): Pick<Fit, "center" | "halfHeight" | "halfWidth" | "distance"> | null {
    return this.fit
      ? {
          center: this.fit.center.clone(),
          halfHeight: this.fit.halfHeight,
          halfWidth: this.fit.halfWidth,
          distance: this.fit.distance,
        }
      : null;
  }

  private settle(goal: Goal, instant: boolean): void {
    if (instant || this.still) {
      const direction =
        goal.direction ?? this.camera.position.clone().sub(this.controls.target).normalize();
      this.controls.target.copy(goal.target);
      this.camera.position.copy(goal.target).addScaledVector(direction, goal.distance);
      this.goal = null;
      this.controls.update();
      this.invalidate();
      return;
    }
    this.goal = goal;
    this.invalidate();
  }

  focus(target: Vector3, distance: number, instant = false): void {
    this.settle({ target: target.clone(), distance, direction: null }, instant);
  }

  showWhole(instant = false): void {
    if (!this.fit) return;
    this.settle({ target: this.fit.center.clone(), distance: this.fit.distance, direction: null }, instant);
  }

  resetView(instant = false): void {
    if (!this.fit) return;
    const direction = new Vector3().setFromSphericalCoords(
      1,
      MathUtils.degToRad(90 - this.fit.tilt),
      MathUtils.degToRad(this.fit.turn),
    );
    this.settle({ target: this.fit.center.clone(), distance: this.fit.distance, direction }, instant);
  }

  zoom(steps: number): void {
    const current = this.goal?.distance ?? this.camera.position.distanceTo(this.controls.target);
    const distance = MathUtils.clamp(
      current * ZOOM_STEP ** steps,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    this.settle(
      {
        target: (this.goal?.target ?? this.controls.target).clone(),
        distance,
        direction: this.goal?.direction ?? null,
      },
      false,
    );
  }

  pan(right: number, up: number): void {
    if (this.controls.autoRotate) {
      this.controls.autoRotate = false;
      this.touchListener?.();
    }
    this.goal = null;
    this.camera.updateMatrix();
    const reach = this.camera.position.distanceTo(this.controls.target);
    const height = 2 * reach * Math.tan(MathUtils.degToRad(this.camera.fov) / 2) * PAN_STEP;
    const shift = new Vector3()
      .setFromMatrixColumn(this.camera.matrix, 0)
      .multiplyScalar(right * height)
      .addScaledVector(new Vector3().setFromMatrixColumn(this.camera.matrix, 1), up * height);
    this.controls.target.add(shift);
    this.camera.position.add(shift);
    this.controls.update();
    this.invalidate();
  }

  orbit(turns: number, tilts: number): void {
    if (this.controls.autoRotate) {
      this.controls.autoRotate = false;
      this.touchListener?.();
    }
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new Spherical().setFromVector3(this.goal?.direction ?? offset);
    spherical.theta += turns * ORBIT_STEP;
    spherical.phi = MathUtils.clamp(
      spherical.phi + tilts * ORBIT_STEP * 0.6,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle,
    );
    spherical.radius = 1;
    this.settle(
      {
        target: (this.goal?.target ?? this.controls.target).clone(),
        distance: this.goal?.distance ?? offset.length(),
        direction: new Vector3().setFromSpherical(spherical),
      },
      false,
    );
  }

  readView(): PhotoView | null {
    const fit = this.fit;
    if (!fit) return null;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const target = this.goal?.target ?? this.controls.target;
    const direction = this.goal?.direction ?? offset.clone().normalize();
    return viewOf(
      {
        target: target.toArray(),
        direction: direction.toArray(),
        distance: this.goal?.distance ?? offset.length(),
      },
      { center: fit.center.toArray(), distance: fit.distance },
    );
  }

  showView(view: PhotoView): boolean {
    const fit = this.fit;
    if (!fit) return false;
    const frame = frameOf(view, { center: fit.center.toArray(), distance: fit.distance });
    this.controls.autoRotate = false;
    this.settle(
      {
        target: new Vector3().fromArray(frame.target),
        distance: MathUtils.clamp(frame.distance, this.controls.minDistance, this.controls.maxDistance),
        direction: new Vector3().fromArray(frame.direction),
      },
      true,
    );
    return true;
  }

  follow(target: Vector3, delta: number): void {
    const step = 1 - Math.exp(-delta * 4);
    const shift = target.clone().sub(this.goal?.target ?? this.controls.target).multiplyScalar(step);
    if (this.goal) {
      this.goal.target.add(shift);
      return;
    }
    this.controls.target.add(shift);
    this.camera.position.add(shift);
  }

  private ease(delta: number): boolean {
    const goal = this.goal;
    if (!goal) return false;
    const step = 1 - Math.exp(-delta * EASE);
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = MathUtils.lerp(offset.length(), goal.distance, step);
    const direction = offset.normalize();
    if (goal.direction) direction.lerp(goal.direction, step).normalize();
    this.controls.target.lerp(goal.target, step);
    this.camera.position.copy(this.controls.target).addScaledVector(direction, distance);
    const done =
      this.controls.target.distanceTo(goal.target) < goal.distance * 1e-3 &&
      Math.abs(distance - goal.distance) < goal.distance * 1e-3 &&
      (!goal.direction || direction.angleTo(goal.direction) < 2e-3);
    if (done) this.goal = null;
    return true;
  }

  snapshot({ width, height, type = "image/webp", quality = 0.86 }: SnapshotOptions = {}): string {
    this.controls.update();
    if (!width || !height) {
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL(type, quality);
    }
    const size = this.renderer.getSize(new Vector2());
    const ratio = this.renderer.getPixelRatio();
    const aspect = this.camera.aspect;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    const picture = this.renderer.domElement.toDataURL(type, quality);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(size.x, size.y, false);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.invalidate();
    return picture;
  }

  private readonly tick = (now: number): void => {
    if (!this.seen || document.hidden) {
      this.running = false;
      return;
    }
    this.loop = window.requestAnimationFrame(this.tick);
    let delta = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    if (this.cap) {
      this.waited += delta;
      if (this.waited < 1 / this.cap - 0.004) return;
      delta = Math.min(this.waited, 0.1);
      this.waited = 0;
    }
    const eased = this.ease(delta);
    const moved = this.controls.update(delta);
    const animating = this.animator ? this.animator(delta) : false;
    if (eased || moved || animating) this.stale = true;
    if (!this.stale) {
      if (!this.controls.autoRotate && !this.animator && ++this.idleFrames > IDLE_FRAMES) {
        this.running = false;
        window.cancelAnimationFrame(this.loop);
      }
      return;
    }
    this.idleFrames = 0;
    this.stale = false;
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    window.cancelAnimationFrame(this.loop);
    this.running = false;
    document.removeEventListener("visibilitychange", this.invalidate);
    this.resizes.disconnect();
    this.sight.disconnect();
    this.controls.removeEventListener("start", this.touched);
    this.controls.removeEventListener("change", this.invalidate);
    this.controls.dispose();
    disposeObject(this.scene);
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
