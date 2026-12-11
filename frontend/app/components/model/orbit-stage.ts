import {
  AmbientLight,
  Box3,
  DirectionalLight,
  MathUtils,
  Mesh,
  NoToneMapping,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

const FIELD_OF_VIEW = 26;
const AMBIENT = 2.15;
const KEY = 1.25;
const TURN_SPEED = 1.6;
const MAX_PIXEL_RATIO = 2;
const KEPT_FILES = 48;

const files = new Map<string, Promise<ArrayBuffer>>();

function fileBytes(url: string): Promise<ArrayBuffer> {
  const known = files.get(url);
  if (known) return known;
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

export async function loadModel(url: string): Promise<GLTF> {
  return new GLTFLoader().parseAsync(await fileBytes(url), "");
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

interface Fit {
  halfHeight: number;
  halfWidth: number;
  margin: number;
  distance: number;
}

export class OrbitStage {
  readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 200);
  private readonly renderer: WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly resizes: ResizeObserver;
  private readonly sight: IntersectionObserver;
  private fit: Fit | null = null;
  private stale = true;
  private seen = true;
  private loop = 0;
  private last = 0;

  constructor(
    private readonly host: HTMLElement,
    still: boolean,
  ) {
    this.renderer = new WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setClearColor(0, 0);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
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
    this.scene.add(new AmbientLight(undefined, AMBIENT), this.camera);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.9;
    this.controls.autoRotate = !still;
    this.controls.autoRotateSpeed = TURN_SPEED;
    this.controls.minPolarAngle = MathUtils.degToRad(12);
    this.controls.maxPolarAngle = MathUtils.degToRad(150);
    canvas.style.touchAction = "pan-y";
    this.controls.addEventListener("start", this.touched);
    this.controls.addEventListener("change", this.invalidate);

    this.resizes = new ResizeObserver(this.resize);
    this.resizes.observe(host);
    this.sight = new IntersectionObserver(([entry]) => {
      this.seen = entry.isIntersecting;
      if (this.seen) this.invalidate();
    });
    this.sight.observe(host);
    this.resize();
    this.loop = window.requestAnimationFrame(this.tick);
  }

  readonly invalidate = (): void => {
    this.stale = true;
  };

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  set orbiting(enabled: boolean) {
    this.controls.enabled = enabled;
  }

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
    this.controls.autoRotate = false;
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
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.multiplyScalar(this.fit.distance / before);
      this.camera.position.copy(this.controls.target).add(offset);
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
    this.controls.minDistance = distance * 0.35;
    this.controls.maxDistance = distance * 2.2;
  }

  frame(bounds: Box3, { margin = 1.04, turn = 24, tilt = 8 } = {}): void {
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const halfWidth = Math.max(Math.hypot(size.x, size.z) / 2, 1e-4);
    const halfHeight = Math.max(size.y / 2, 1e-4);
    const distance = this.distanceFor({ halfHeight, halfWidth, margin });
    const offset = this.camera.position.clone().sub(this.controls.target);
    if (this.fit) {
      offset.multiplyScalar(distance / this.fit.distance);
    } else {
      offset.setFromSphericalCoords(distance, MathUtils.degToRad(90 - tilt), MathUtils.degToRad(turn));
    }
    this.fit = { halfHeight, halfWidth, margin, distance };
    this.controls.target.copy(center);
    this.camera.position.copy(center).add(offset);
    this.camera.near = Math.max(distance / 200, 0.001);
    this.camera.far = distance * 20;
    this.camera.updateProjectionMatrix();
    this.limitZoom(distance);
    this.controls.update();
    this.invalidate();
  }

  snapshot(type = "image/webp", quality = 0.86): string {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL(type, quality);
  }

  private readonly tick = (now: number): void => {
    this.loop = window.requestAnimationFrame(this.tick);
    if (!this.seen) {
      this.last = now;
      return;
    }
    const delta = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    this.controls.update(delta);
    if (!this.stale) return;
    this.stale = false;
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    window.cancelAnimationFrame(this.loop);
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
