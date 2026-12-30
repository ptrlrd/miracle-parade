import {
  AnimationClip,
  AnimationMixer,
  Bone,
  Box3,
  CanvasTexture,
  Color,
  Group,
  ImageLoader,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PropertyBinding,
  Quaternion,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  Source,
  SRGBColorSpace,
  Texture,
  Vector3,
  VectorKeyframeTrack,
  type AnimationAction,
  type Material,
} from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  hiddenMeshes,
  isHeldPiece,
  type CharacterManifest,
  type CharacterPiece,
  type Outfit,
  type PoseStep,
  type TextureSwap,
  type WornPiece,
} from "@/lib/character";
import { IDLE_GROUP, type ActionEntry, type ActionStill } from "@/lib/character-actions";
import { dressVerdict } from "@/lib/dressed";
import { showOffSeconds } from "@/lib/show-off";
import { PLAYER_FRAMING, type StageFraming } from "@/lib/stage-framing";
import { swayAngle, swayPart, type SwayBone } from "@/lib/tail-sway";
import {
  boundsOf,
  disposeObject,
  loadModel,
  OrbitStage,
  prefersStillness,
  type SnapshotOptions,
  type StageOptions,
} from "./orbit-stage";

const SPARE_PIECES = 16;
const KEPT_DYES = 4;
const KEPT_CLIPS = 12;
const CROSSFADE = 0.25;
const EASE_IN = 0.3;
const HELD_POSE = "held-pose";
const REACH_SAMPLES = 12;
const WIDE_SHOW_OFF = 0.35;
const SHOW_OFF_ROOM = 0.4;
const REPLAY_PAUSE = 1.5;
const FIRST_PATIENCE = 8000;
const PATIENCE = 700;
const STRICT_PATIENCE = 30000;
const CLOSE_DISTANCE = 0.4;
const CLOSE_MARGIN = 1.12;
const HEAD = "Bip001 Head";
const CHEST = "Bip001 Neck";
const HIPS = "Bip001";

export type CameraPreset = "full" | "close";

export interface Motion {
  clip: ActionEntry | null;
  rest?: ActionEntry | null;
  still: ActionStill | null;
  handheldVisible: boolean;
  playing: boolean;
}

export interface SceneOptions extends StageOptions {
  still?: boolean;
  shadowColor?: string;
  framing?: StageFraming;
  clipBase?: string;
  trimTail?: boolean;
  lively?: boolean;
  easeIn?: boolean;
}

interface Graft {
  bone: Bone;
  parent: Object3D;
}

interface LoadedPiece {
  scene: Object3D;
  holder: Object3D;
  grafts: Graft[];
  named: Map<string, Object3D[]>;
  own: Map<Mapped, Texture>;
  dyed: Map<string, Promise<HTMLImageElement | null>>;
  made: Texture[];
  dye: string | null;
}

interface Ready {
  piece: LoadedPiece | null;
  picture: HTMLImageElement | null;
}

interface Playing {
  entry: ActionEntry;
  source: AnimationClip;
  clip: AnimationClip;
  action: AnimationAction;
  finishedAt: number | null;
  endsAt: number | null;
}

interface Reach {
  around: Vector3;
  up: number;
}

interface Swaying extends SwayBone {
  bone: Object3D;
  rest: Quaternion;
  axis: Vector3;
}

interface Rest {
  quaternion: Quaternion;
  position: Vector3;
}

type Mapped = Material & { map: Texture | null };

interface Tinted {
  material: Material & { color: Color };
  base: Color;
}

function plainName(name: string): string {
  return name.replace(/\s/g, "_").replace(/[[\].:/]/g, "");
}

function materialsOf(object: Object3D): Material[] {
  const found = new Set<Material>();
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      found.add(material);
    }
  });
  return [...found];
}

function namesOf(model: GLTF, object: Object3D): string[] {
  const names = [object.name, object.userData.name as string | undefined];
  const link = model.parser.associations.get(object);
  const json = model.parser.json as {
    nodes?: { name?: string }[];
    meshes?: { name?: string }[];
  };
  if (link?.nodes !== undefined) names.push(json.nodes?.[link.nodes]?.name);
  if (link?.meshes !== undefined) names.push(json.meshes?.[link.meshes]?.name);
  return names.filter((name): name is string => Boolean(name));
}

function delay(ms: number): Promise<void> {
  return new Promise((done) => window.setTimeout(done, ms));
}

function shadowTexture(color: string): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.55, color);
    gradient.addColorStop(1, "transparent");
    context.globalAlpha = 1;
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export class CharacterScene {
  private readonly root = new Group();
  private readonly bones = new Map<string, Object3D>();
  private readonly bodyParts = new Map<string, Object3D[]>();
  private readonly loaded = new Map<string, Promise<LoadedPiece | null>>();
  private readonly shown = new Map<string, LoadedPiece>();
  private readonly skinNames: Set<string>;
  private readonly tinted = new Map<Material, Tinted>();
  private readonly bases = new WeakMap<Material, Color>();
  private readonly tone = new Color();
  private readonly rest = new Map<Object3D, Rest>();
  private readonly graftRest = new Map<Object3D, Rest>();
  private readonly mixer: AnimationMixer;
  private readonly clips = new Map<string, Promise<AnimationClip>>();
  private readonly retired: { action: AnimationAction; clip: AnimationClip }[] = [];
  private readonly shadow: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private outfit: Outfit | null = null;
  private motion: Motion | null = null;
  private playing: Playing | null = null;
  private mode: "static" | "still" | "clip" = "static";
  private posed: readonly PoseStep[] | ActionStill | null = null;
  private preset: CameraPreset = "full";
  private closeLift = 0;
  private resting: { action: AnimationAction; clip: AnimationClip } | null = null;
  private restTurn = 0;
  private graftKey = "";
  private revealed = false;
  private turn = 0;
  private clipTurn = 0;
  private gone = false;
  private readonly swaying: Swaying[] = [];
  private readonly swayTurn = new Quaternion();
  private swaySeconds = 0;
  private reach: Reach | null = null;
  refusedPieces = 0;
  onReveal: (() => void) | null = null;
  onClipFailed: ((id: string) => void) | null = null;

  private constructor(
    private readonly stage: OrbitStage,
    private readonly manifest: CharacterManifest,
    private readonly base: string,
    body: GLTF,
    shadowColor: string,
    private readonly framing: StageFraming,
    private readonly clipBase: string,
    private readonly trimTail: boolean,
    private readonly lively: boolean,
    private readonly easeIn: boolean,
  ) {
    this.skinNames = new Set(manifest.body.skinMaterials);
    this.root.add(body.scene);
    this.root.visible = false;
    stage.scene.add(this.root);
    this.mixer = new AnimationMixer(this.root);
    this.mixer.addEventListener("finished", this.finished);

    body.scene.traverse((child) => {
      child.frustumCulled = false;
      if (child.name && (child instanceof Bone || !this.bones.has(child.name))) {
        this.bones.set(child.name, child);
      }
      for (const name of namesOf(body, child)) {
        for (const key of new Set([name, plainName(name)])) {
          this.bodyParts.set(key, [...(this.bodyParts.get(key) ?? []), child]);
        }
      }
    });
    this.turnBones(manifest.body.stance ?? []);
    body.scene.traverse((child) => {
      this.rest.set(child, { quaternion: child.quaternion.clone(), position: child.position.clone() });
    });
    this.remember(body.scene);
    if (lively && !prefersStillness()) this.findSwaying();

    this.shadow = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        map: shadowTexture(shadowColor),
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.renderOrder = -1;
    this.shadow.visible = false;
    stage.scene.add(this.shadow);

    this.strike(manifest.body.pose);
    stage.frame(boundsOf(this.root), this.framing);
  }

  static async create(
    host: HTMLElement,
    manifest: CharacterManifest,
    base: string,
    options: SceneOptions | boolean = {},
  ): Promise<CharacterScene> {
    const settings: SceneOptions = typeof options === "boolean" ? { still: options } : options;
    const still = settings.still ?? prefersStillness();
    const shadowColor =
      settings.shadowColor ?? (getComputedStyle(host).getPropertyValue("--scrim").trim() || "gray");
    const body = await loadModel(`${base}/${manifest.body.file}`);
    return new CharacterScene(
      new OrbitStage(host, still, settings),
      manifest,
      base,
      body,
      shadowColor,
      settings.framing ?? PLAYER_FRAMING,
      settings.clipBase ?? base,
      settings.trimTail ?? false,
      settings.lively ?? false,
      settings.easeIn ?? false,
    );
  }

  get view(): OrbitStage {
    return this.stage;
  }

  get pixelRatio(): number {
    return this.stage.pixelRatio;
  }

  snapshot(options?: SnapshotOptions): string {
    return this.stage.snapshot(options);
  }

  private bone(name: string): Object3D | undefined {
    return this.bones.get(name) ?? this.bones.get(plainName(name));
  }

  private resetBody(): void {
    for (const [node, rest] of this.rest) {
      node.quaternion.copy(rest.quaternion);
      node.position.copy(rest.position);
    }
    for (const [node, rest] of this.graftRest) {
      node.quaternion.copy(rest.quaternion);
      node.position.copy(rest.position);
    }
  }

  private turnBones(pose: readonly PoseStep[]): void {
    const turnBy = new Quaternion();
    for (const step of pose) {
      const bone = this.bone(step.bone);
      if (bone) bone.quaternion.multiply(turnBy.fromArray(step.rotation).normalize());
    }
  }

  private findSwaying(): void {
    this.root.updateWorldMatrix(true, true);
    const sideways = new Vector3(1, 0, 0);
    const upright = new Vector3(0, 1, 0);
    const turned = new Quaternion();
    const chains = new Map<Object3D, Swaying[]>();
    for (const [bone, rest] of this.rest) {
      const part = bone instanceof Bone ? swayPart(bone.name) : null;
      if (!part) continue;
      bone.getWorldQuaternion(turned);
      const along = new Vector3(1, 0, 0).applyQuaternion(turned);
      const axis = along.clone().cross(sideways);
      if (axis.lengthSq() < 0.05) axis.copy(upright);
      axis.normalize().applyQuaternion(turned.invert());
      const chain = (bone.parent && chains.get(bone.parent)) ?? [];
      const entry = {
        bone,
        rest: rest.quaternion,
        axis,
        part,
        side: chain[0]?.side ?? this.swaying.filter((other) => other.part === part && other.link === 0).length,
        link: chain.length,
        links: 1,
      };
      chain.push(entry);
      chains.set(bone, chain);
      this.swaying.push(entry);
    }
    for (const chain of new Set(chains.values())) for (const entry of chain) entry.links = chain.length;
  }

  private swayBy(delta: number): void {
    if (this.swaying.length === 0 || this.mixer.timeScale === 0) return;
    this.swaySeconds += delta;
    for (const entry of this.swaying) {
      this.swayTurn.setFromAxisAngle(entry.axis, swayAngle(this.swaySeconds, entry));
      entry.bone.quaternion.copy(entry.rest).multiply(this.swayTurn);
    }
  }

  private strike(pose: readonly PoseStep[]): void {
    if (pose === this.posed) return;
    this.posed = pose;
    this.resetBody();
    this.turnBones(pose);
  }

  private holdStill(still: ActionStill): void {
    if (still === this.posed) return;
    this.posed = still;
    this.resetBody();
    this.turnBones(still.pose);
    const hips = this.bone(HIPS);
    if (hips && still.hips) {
      hips.position.add(new Vector3().fromArray(still.hips).multiplyScalar(this.manifest.body.retarget?.hips ?? 1));
    }
  }

  private staticPose(): readonly PoseStep[] {
    return this.outfit?.pose ?? this.manifest.body.pose;
  }

  private settlePose(): void {
    if (this.mode === "clip") return;
    const still = this.mode === "still" ? this.motion?.still : null;
    if (still) this.holdStill(still);
    else this.strike(this.staticPose());
  }

  private remember(object: Object3D): void {
    for (const material of materialsOf(object)) {
      const colored = material as Material & { color?: Color };
      if (this.skinNames.has(material.name) && colored.color instanceof Color) {
        const base = this.bases.get(material) ?? colored.color.clone();
        this.bases.set(material, base);
        this.tinted.set(material, { material: colored as Tinted["material"], base });
      }
    }
  }

  private forget(object: Object3D): void {
    for (const material of materialsOf(object)) this.tinted.delete(material);
  }

  private bind(scene: Object3D): Graft[] {
    const grafts: Graft[] = [];
    const made = new Map<Object3D, Object3D | null>();
    const counterpart = (bone: Object3D): Object3D | null => {
      const own = bone.name ? this.bones.get(bone.name) : undefined;
      if (own) return own;
      if (made.has(bone)) return made.get(bone) ?? null;
      const parent = bone.parent && bone.parent !== scene ? counterpart(bone.parent) : null;
      if (!parent) {
        made.set(bone, null);
        return null;
      }
      const copy = new Bone();
      copy.name = bone.name;
      copy.position.copy(bone.position);
      copy.quaternion.copy(bone.quaternion);
      copy.scale.copy(bone.scale);
      made.set(bone, copy);
      grafts.push({ bone: copy, parent });
      return copy;
    };
    scene.traverse((child) => {
      child.frustumCulled = false;
      if (!(child instanceof SkinnedMesh)) return;
      const bones = child.skeleton.bones.map((bone) => (counterpart(bone) ?? bone) as Bone);
      child.bind(new Skeleton(bones, child.skeleton.boneInverses), child.bindMatrix.clone());
    });
    return grafts;
  }

  private async prepare(worn: WornPiece): Promise<LoadedPiece | null> {
    const { piece, file } = worn;
    const holder = piece.attach ? this.bone(piece.attach) : this.root;
    if (!holder) return null;
    try {
      const model = await loadModel(`${this.base}/${file}`);
      if (this.gone) {
        disposeObject(model.scene);
        return null;
      }
      if (piece.attach && piece.fit) {
        new Matrix4()
          .fromArray(piece.fit)
          .decompose(model.scene.position, model.scene.quaternion, model.scene.scale);
      }
      const named = new Map<string, Object3D[]>();
      model.scene.traverse((child) => {
        for (const name of namesOf(model, child)) {
          named.set(name, [...(named.get(name) ?? []), child]);
        }
      });
      return {
        scene: model.scene,
        holder,
        grafts: piece.attach ? [] : this.bind(model.scene),
        named,
        own: new Map(),
        dyed: new Map(),
        made: [],
        dye: null,
      };
    } catch {
      return null;
    }
  }

  private picture(piece: LoadedPiece, file: string): Promise<HTMLImageElement | null> {
    const known = piece.dyed.get(file);
    if (known) return known;
    const request = new ImageLoader().loadAsync(`${this.base}/${file}`).catch(() => null);
    piece.dyed.set(file, request);
    return request;
  }

  private dye(piece: LoadedPiece, swap: TextureSwap | null, picture: HTMLImageElement | null): void {
    const wanted = swap && picture ? swap.file : null;
    if (wanted === piece.dye) return;
    piece.dye = wanted;
    for (const [material, map] of piece.own) {
      if (material.map !== map) {
        material.map = map;
        material.needsUpdate = true;
      }
    }
    if (!swap || !picture) return;
    for (const material of materialsOf(piece.scene) as Mapped[]) {
      if (material.name !== swap.material || !(material.map instanceof Texture)) continue;
      const own = piece.own.get(material) ?? material.map;
      piece.own.set(material, own);
      const map = own.clone();
      map.source = new Source(picture);
      map.needsUpdate = true;
      piece.made.push(map);
      material.map = map;
      material.needsUpdate = true;
    }
    while (piece.made.length > KEPT_DYES) piece.made.shift()?.dispose();
  }

  private discard(piece: LoadedPiece): void {
    this.dye(piece, null, null);
    for (const map of piece.made) map.dispose();
    disposeObject(piece.scene);
  }

  private load(worn: WornPiece): Promise<LoadedPiece | null> {
    const known = this.loaded.get(worn.file);
    if (known) return known;
    const request = this.prepare(worn);
    this.loaded.set(worn.file, request);
    void request.then((piece) => {
      if (!piece) this.loaded.delete(worn.file);
    });
    return request;
  }

  private putOn(piece: LoadedPiece): void {
    for (const graft of piece.grafts) {
      if (!this.graftRest.has(graft.bone)) {
        this.graftRest.set(graft.bone, {
          quaternion: graft.bone.quaternion.clone(),
          position: graft.bone.position.clone(),
        });
      }
      graft.parent.add(graft.bone);
    }
    piece.holder.add(piece.scene);
    this.remember(piece.scene);
  }

  private takeOff(piece: LoadedPiece): void {
    piece.scene.removeFromParent();
    for (const graft of piece.grafts) {
      graft.bone.removeFromParent();
      this.graftRest.delete(graft.bone);
    }
    this.forget(piece.scene);
  }

  private async trim(): Promise<void> {
    for (const [file, request] of [...this.loaded]) {
      if (this.loaded.size - this.shown.size <= SPARE_PIECES) return;
      if (this.shown.has(file)) continue;
      this.loaded.delete(file);
      const piece = await request;
      if (piece && !this.shown.has(file)) this.discard(piece);
    }
  }

  private apply(outfit: Outfit, ready: readonly (Ready | undefined)[]): number {
    const next = new Map<string, LoadedPiece>();
    const pieces: CharacterPiece[] = [];
    outfit.worn.forEach((worn, at) => {
      const piece = ready[at]?.piece;
      if (!piece) return;
      next.set(worn.file, piece);
      pieces.push(worn.piece);
      this.dye(piece, worn.swap, ready[at]?.picture ?? null);
      for (const name of Object.keys(worn.piece.parts)) {
        for (const part of piece.named.get(name) ?? piece.named.get(plainName(name)) ?? []) {
          part.visible = !worn.hiddenParts.includes(name);
        }
      }
    });
    for (const [file, piece] of [...this.shown]) {
      if (next.get(file) === piece) continue;
      this.takeOff(piece);
      this.shown.delete(file);
    }
    for (const [file, piece] of next) {
      if (this.shown.has(file)) continue;
      this.putOn(piece);
      this.shown.set(file, piece);
    }

    const hidden = hiddenMeshes(this.manifest, pieces);
    for (const meshes of Object.values(this.manifest.body.segments)) {
      for (const name of meshes) {
        for (const part of this.bodyParts.get(name) ?? this.bodyParts.get(plainName(name)) ?? []) {
          part.visible = !hidden.has(name);
        }
      }
    }

    this.tone.setRGB(1, 1, 1);
    if (outfit.skin && outfit.baseSkin && outfit.skin.id !== outfit.baseSkin.id) {
      const base = new Color(outfit.baseSkin.color);
      this.tone.set(outfit.skin.color);
      this.tone.setRGB(
        this.tone.r / Math.max(base.r, 1e-3),
        this.tone.g / Math.max(base.g, 1e-3),
        this.tone.b / Math.max(base.b, 1e-3),
      );
    }
    for (const { material, base } of this.tinted.values()) {
      material.color.copy(base).multiply(this.tone);
    }

    this.posed = null;
    this.settlePose();
    this.showHandheld();
    this.rebindIfGrafted();
    const first = !this.revealed;
    if (first) {
      this.revealed = true;
      this.root.visible = true;
      this.shadow.visible = true;
    }
    this.reframe();
    if (first) this.onReveal?.();
    this.stage.invalidate();
    return outfit.worn.length - next.size;
  }

  get hasShown(): boolean {
    return this.revealed;
  }

  async show(
    outfit: Outfit,
    strict = false,
    onLate?: (missing: number) => void,
  ): Promise<number | null> {
    const turn = ++this.turn;
    if (!strict) this.outfit = outfit;
    const ready: (Ready | undefined)[] = new Array(outfit.worn.length);
    const requests = outfit.worn.map((worn, at) =>
      this.load(worn).then(async (piece) => {
        const picture = piece && worn.swap ? await this.picture(piece, worn.swap.file) : null;
        ready[at] = { piece, picture };
      }),
    );
    const bodyLook = new Set(this.manifest.slots.filter((slot) => slot.bodyLook).map((slot) => slot.id));
    const gate = strict
      ? Promise.race([Promise.all(requests), delay(STRICT_PATIENCE)])
      : this.revealed
        ? Promise.race([Promise.all(requests), delay(PATIENCE)])
        : Promise.all(requests.filter((_, at) => bodyLook.has(outfit.worn[at].piece.slot))).then(() =>
            Promise.race([Promise.all(requests), delay(FIRST_PATIENCE)]),
          );
    await gate;
    if (this.gone || turn !== this.turn) return 0;
    if (strict) {
      const loaded = outfit.worn.map((_, at) => Boolean(ready[at]?.piece));
      if (dressVerdict(outfit.worn, loaded) === "refuse") {
        this.refusedPieces = loaded.filter((there) => !there).length;
        const slow = requests.filter((_, at) => ready[at] === undefined);
        if (slow.length > 0) {
          void Promise.all(slow).then(() => {
            if (this.gone || turn !== this.turn) return;
            const arrived = outfit.worn.map((_, at) => Boolean(ready[at]?.piece));
            this.refusedPieces = arrived.filter((there) => !there).length;
            if (dressVerdict(outfit.worn, arrived) === "refuse") return;
            this.outfit = outfit;
            const missing = this.apply(outfit, ready);
            void this.trim();
            onLate?.(missing);
          });
        }
        return null;
      }
      this.outfit = outfit;
    }
    let missing = this.apply(outfit, ready);
    const pending = requests.filter((_, at) => ready[at] === undefined);
    for (const request of pending) {
      await request;
      if (this.gone || turn !== this.turn) return 0;
      missing = this.apply(outfit, ready);
    }
    void this.trim();
    return missing;
  }

  private boundsFor(pose: readonly PoseStep[], hips: readonly number[] | null) {
    this.stand(pose, hips);
    return boundsOf(this.root);
  }

  private stand(pose: readonly PoseStep[], hips: readonly number[] | null): void {
    this.resetBody();
    this.turnBones(pose);
    const hip = hips ? this.bone(HIPS) : undefined;
    if (hip && hips) hip.position.add(new Vector3().fromArray(hips).multiplyScalar(this.manifest.body.retarget?.hips ?? 1));
  }

  private keepingPose<Result>(measure: () => Result): Result {
    const nodes = [...this.rest.keys(), ...this.graftRest.keys()];
    const saved = nodes.map((node) => ({
      node,
      quaternion: node.quaternion.clone(),
      position: node.position.clone(),
    }));
    const result = measure();
    for (const entry of saved) {
      entry.node.quaternion.copy(entry.quaternion);
      entry.node.position.copy(entry.position);
    }
    this.root.updateWorldMatrix(true, true);
    return result;
  }

  private neutralBounds() {
    return this.keepingPose(() => {
      const bounds = this.boundsFor(this.staticPose(), null);
      const still = this.motion?.still;
      if (still && still.pose.length > 0) bounds.union(this.boundsFor(still.pose, still.hips));
      return bounds;
    });
  }

  private spreadBones(box: Box3): void {
    this.root.updateWorldMatrix(true, true);
    const at = new Vector3();
    for (const node of this.rest.keys()) if (node instanceof Bone) box.expandByPoint(at.setFromMatrixPosition(node.matrixWorld));
  }

  private reachOf(source: AnimationClip): Reach {
    return this.keepingPose(() => {
      const near = new Box3();
      this.stand(this.staticPose(), null);
      this.spreadBones(near);
      const still = this.motion?.still;
      if (still && still.pose.length > 0) {
        this.stand(still.pose, still.hips);
        this.spreadBones(near);
      }
      this.resetBody();
      const far = near.clone();
      const mixer = new AnimationMixer(this.root);
      mixer.clipAction(this.bound(source)).play();
      for (let at = 0; at < REACH_SAMPLES; at++) {
        mixer.setTime((source.duration * at) / REACH_SAMPLES);
        this.spreadBones(far);
      }
      mixer.stopAllAction();
      mixer.uncacheRoot(this.root);
      const before = near.min.sub(far.min);
      const after = far.max.sub(near.max);
      return { around: new Vector3(Math.max(before.x, after.x), 0, Math.max(before.z, after.z)), up: after.y };
    });
  }

  private makeRoom(reach: Reach | null): void {
    if (!this.lively) return;
    const before = this.reach;
    this.reach = reach;
    if (this.revealed && (before || reach)) this.reframe();
  }

  private showOffReach(source: AnimationClip): Reach | null {
    const { around, up } = this.reachOf(source);
    if (around.x < WIDE_SHOW_OFF * (this.stage.framed?.halfWidth ?? 0)) return null;
    return { around: around.multiplyScalar(SHOW_OFF_ROOM), up: up * SHOW_OFF_ROOM };
  }

  private reframe(): void {
    const visible = this.handhelds().map((piece) => [piece, piece.scene.visible] as const);
    for (const [piece] of visible) piece.scene.visible = false;
    const tails = this.trimTail ? this.tailMeshes() : [];
    for (const mesh of tails) mesh.visible = false;
    let body = this.neutralBounds();
    if (this.trimTail) {
      const hats = this.hatPieces();
      for (const hat of hats) hat.scene.visible = false;
      const slim = this.neutralBounds();
      for (const hat of hats) hat.scene.visible = true;
      if (!slim.isEmpty() && !body.isEmpty()) {
        body = new Box3(
          new Vector3(slim.min.x, Math.min(body.min.y, slim.min.y), slim.min.z),
          new Vector3(slim.max.x, Math.max(body.max.y, slim.max.y), slim.max.z),
        );
      }
    }
    for (const mesh of tails) mesh.visible = true;
    for (const [piece, shown] of visible) piece.scene.visible = shown;
    if (body.isEmpty()) return;
    const size = body.getSize(new Vector3());
    const center = body.getCenter(new Vector3());
    const floor = body.min.y;
    if (this.reach) {
      body.expandByVector(this.reach.around);
      body.max.y += this.reach.up;
      center.y += this.reach.up / 2;
    }
    this.stage.frame(body, this.framing, this.lively ? this.facingCenter(center) : center);
    const span = Math.max(size.x, size.z, size.y * 0.28) * 1.35;
    this.shadow.scale.set(span, span * 0.62, 1);
    this.shadow.position.set(center.x, floor + size.y * 0.004, center.z);
    if (this.preset === "close") this.focusClose(true);
  }

  private facingCenter(center: Vector3): Vector3 {
    const tails = this.tailMeshes();
    if (tails.length === 0) return center;
    for (const mesh of tails) mesh.visible = false;
    const slim = this.neutralBounds();
    for (const mesh of tails) mesh.visible = true;
    if (slim.isEmpty()) return center;
    const middle = slim.getCenter(new Vector3());
    return new Vector3(middle.x, center.y, (middle.z + center.z) / 2);
  }

  private tailMeshes(): Object3D[] {
    const found: Object3D[] = [];
    this.root.traverse((node) => {
      if (node.visible && /tail/i.test(node.name) && "isMesh" in node) found.push(node);
    });
    return found;
  }

  private hatPieces(): LoadedPiece[] {
    const hats: LoadedPiece[] = [];
    for (const worn of this.outfit?.worn ?? []) {
      const piece = worn.piece.slot === "hat" ? this.shown.get(worn.file) : undefined;
      if (piece) hats.push(piece);
    }
    return hats;
  }

  private handhelds(): LoadedPiece[] {
    const held: LoadedPiece[] = [];
    for (const worn of this.outfit?.worn ?? []) {
      const piece = isHeldPiece(worn.piece) ? this.shown.get(worn.file) : undefined;
      if (piece) held.push(piece);
    }
    return held;
  }

  private showHandheld(): void {
    const current = this.playing;
    const visible =
      current && current.endsAt !== null
        ? current.entry.handheld === "show"
        : this.motion
          ? this.motion.handheldVisible
          : true;
    for (const piece of this.handhelds()) piece.scene.visible = visible;
  }

  private anchor(): Vector3 | null {
    const head = this.bone(HEAD);
    if (!head) return null;
    this.root.updateWorldMatrix(true, true);
    return head.getWorldPosition(new Vector3()).add(new Vector3(0, this.closeLift, 0));
  }

  private focusClose(instant: boolean): void {
    const framed = this.stage.framed;
    const head = this.bone(HEAD);
    if (!framed || !head) return;
    this.root.updateWorldMatrix(true, true);
    const headAt = head.getWorldPosition(new Vector3());
    const chestAt = this.bone(CHEST)?.getWorldPosition(new Vector3()) ?? headAt.clone();
    const top = Math.max(framed.center.y + framed.halfHeight, headAt.y);
    const bottom = Math.min(chestAt.y, headAt.y) - framed.halfHeight * 0.22;
    const half = ((top - bottom) / 2) * CLOSE_MARGIN;
    this.closeLift = (top + bottom) / 2 - headAt.y;
    const distance = Math.max(
      framed.distance * (half / framed.halfHeight),
      framed.distance * CLOSE_DISTANCE * 0.6,
    );
    this.stage.focus(headAt.add(new Vector3(0, this.closeLift, 0)), distance, instant);
  }

  setCamera(preset: CameraPreset, instant = false): void {
    this.preset = preset;
    if (preset === "close") this.focusClose(instant);
    else this.stage.showWhole(instant);
  }

  playingClip(): string | null {
    return this.mode === "clip" && this.playing ? this.playing.entry.id : null;
  }

  playbackTime(): number | null {
    return this.mode === "clip" && this.playing ? this.playing.action.time : null;
  }

  seek(time: number): boolean {
    const current = this.playing;
    if (this.mode !== "clip" || !current) return false;
    current.action.time = Math.min(Math.max(time, 0), current.clip.duration);
    this.mixer.update(0);
    this.stage.invalidate();
    return true;
  }

  setFrozen(frozen: boolean): void {
    this.mixer.timeScale = frozen ? 0 : 1;
    if (frozen) this.stage.setAutoRotate(false);
    this.stage.invalidate();
  }

  setMotion(motion: Motion | null): void {
    const leaving = this.reach !== null && motion?.clip?.id !== this.motion?.clip?.id;
    if (leaving) this.reach = null;
    const reframe = leaving || motion?.still !== this.motion?.still;
    this.motion = motion;
    this.showHandheld();
    if (reframe && this.revealed) this.reframe();
    if (!motion || !motion.playing || !motion.clip) {
      this.clipTurn++;
      this.stopClips();
      this.mode = motion ? "still" : "static";
      this.posed = null;
      this.settlePose();
      this.stage.invalidate();
      return;
    }
    void this.play(motion.clip);
  }

  async showOff(entry: ActionEntry): Promise<void> {
    const idle = this.motion?.clip;
    if (this.mode !== "clip" || !idle || this.playing?.entry.id !== idle.id) return;
    const want = ++this.clipTurn;
    const source = await this.clipFor(entry).catch(() => null);
    if (!source || this.gone || want !== this.clipTurn || this.mode !== "clip") return;
    this.makeRoom(this.lively ? this.showOffReach(source) : null);
    this.fadeTo(entry, source);
    if (this.playing) this.playing.endsAt = this.mixer.time + showOffSeconds(entry) - CROSSFADE;
    this.showHandheld();
  }

  endShowOff(): void {
    if (this.mode === "clip" && this.motion?.clip) void this.play(this.motion.clip);
  }

  private clipFor(entry: ActionEntry): Promise<AnimationClip> {
    const known = this.clips.get(entry.file);
    if (known) {
      this.clips.delete(entry.file);
      this.clips.set(entry.file, known);
      return known;
    }
    const request = loadModel(`${this.clipBase}/${entry.file}`).then((model) => {
      const clip = model.animations.find((animation) => animation.name === entry.id) ?? model.animations[0];
      if (!clip) throw new Error(`No animation in ${entry.file}`);
      return this.retargeted(clip);
    });
    this.clips.set(entry.file, request);
    request.catch(() => this.clips.delete(entry.file));
    while (this.clips.size > KEPT_CLIPS) {
      const oldest = this.clips.keys().next().value;
      if (oldest === undefined) break;
      this.clips.delete(oldest);
    }
    return request;
  }

  private retargeted(clip: AnimationClip): AnimationClip {
    const retarget = this.manifest.body.retarget;
    if (!retarget) return clip;
    const turn = new Quaternion();
    const by = new Quaternion();
    const tracks = clip.tracks.map((track) => {
      const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
      if (propertyName === "quaternion" && retarget.rotations[nodeName]) {
        const values = Float32Array.from(track.values);
        by.fromArray(retarget.rotations[nodeName]);
        for (let at = 0; at < values.length; at += 4) {
          turn.fromArray(values, at).premultiply(by).normalize().toArray(values, at);
        }
        return new QuaternionKeyframeTrack(track.name, Array.from(track.times), Array.from(values));
      }
      if (propertyName === "position" && nodeName === HIPS) {
        const values = Float32Array.from(track.values, (value) => value * retarget.hips);
        return new VectorKeyframeTrack(track.name, Array.from(track.times), Array.from(values));
      }
      return track;
    });
    return new AnimationClip(clip.name, clip.duration, tracks);
  }

  private bound(source: AnimationClip): AnimationClip {
    const tracks = source.tracks.filter((track) => {
      const { nodeName } = PropertyBinding.parseTrackName(track.name);
      return Boolean(PropertyBinding.findNode(this.root, nodeName));
    });
    return tracks.length === source.tracks.length
      ? source
      : new AnimationClip(source.name, source.duration, tracks);
  }

  private start(entry: ActionEntry, source: AnimationClip, at = 0): AnimationAction {
    const clip = this.bound(source);
    const action = this.mixer.clipAction(clip, this.root);
    const kept = this.retired.findIndex((entry) => entry.action === action);
    if (kept >= 0) this.retired.splice(kept, 1);
    action.reset();
    action.setLoop(entry.loop ? LoopRepeat : LoopOnce, Infinity);
    action.clampWhenFinished = !entry.loop;
    action.time = at;
    action.play();
    this.playing = { entry, source, clip, action, finishedAt: null, endsAt: null };
    return action;
  }

  private async play(entry: ActionEntry): Promise<void> {
    const want = ++this.clipTurn;
    if (this.playing?.entry.id === entry.id && this.mode === "clip") return;
    let source: AnimationClip;
    try {
      source = await this.clipFor(entry);
    } catch {
      if (!this.gone && want === this.clipTurn) this.onClipFailed?.(entry.id);
      return;
    }
    if (this.gone || want !== this.clipTurn) return;
    const held = this.mode !== "clip" && this.easeIn && this.revealed ? this.heldPose(source) : null;
    if (this.mode !== "clip") {
      this.stopClips();
      this.resetBody();
      this.posed = null;
      this.swaySeconds = 0;
    }
    this.mode = "clip";
    this.makeRoom(this.lively && entry.group !== IDLE_GROUP ? this.reachOf(source) : null);
    this.fadeTo(entry, source, held);
    this.showHandheld();
  }

  private heldPose(source: AnimationClip): AnimationClip | null {
    const tracks = this.bound(source).tracks.flatMap((track) => {
      const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
      const node = PropertyBinding.findNode(this.root, nodeName) as Object3D | null;
      if (!node) return [];
      if (propertyName === "quaternion") {
        const now = node.quaternion.toArray();
        return [new QuaternionKeyframeTrack(track.name, [0, 1], [...now, ...now])];
      }
      if (propertyName === "position" || propertyName === "scale") {
        const now = node[propertyName].toArray();
        return [new VectorKeyframeTrack(track.name, [0, 1], [...now, ...now])];
      }
      return [];
    });
    return tracks.length > 0 ? new AnimationClip(HELD_POSE, 1, tracks) : null;
  }

  private fadeTo(entry: ActionEntry, source: AnimationClip, held: AnimationClip | null = null): void {
    const previous = this.playing;
    this.retireRest();
    const action = this.start(entry, source);
    if (previous && previous.action !== action) {
      action.crossFadeFrom(previous.action, CROSSFADE, false);
      this.retired.push({ action: previous.action, clip: previous.clip });
    } else if (held) {
      const still = this.mixer.clipAction(held, this.root);
      still.reset().play();
      action.crossFadeFrom(still, EASE_IN, false);
      this.retired.push({ action: still, clip: held });
    }
    this.stage.animator = this.animate;
    this.stage.invalidate();
  }

  private stopClips(): void {
    this.stage.animator = null;
    this.restTurn++;
    this.resting = null;
    if (!this.playing && this.retired.length === 0) return;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.retired.length = 0;
    this.playing = null;
  }

  private retireRest(): void {
    this.restTurn++;
    const rest = this.resting;
    this.resting = null;
    if (!rest) return;
    rest.action.fadeOut(CROSSFADE);
    this.retired.push(rest);
  }

  private async restAfter(after: Playing): Promise<void> {
    const entry = this.motion?.rest;
    if (!entry || entry.id === after.entry.id) return;
    const turn = ++this.restTurn;
    let source: AnimationClip;
    try {
      source = await this.clipFor(entry);
    } catch {
      return;
    }
    if (this.gone || turn !== this.restTurn || this.playing !== after || after.finishedAt === null) return;
    const clip = this.bound(source);
    const action = this.mixer.clipAction(clip, this.root);
    const kept = this.retired.findIndex((retired) => retired.action === action);
    if (kept >= 0) this.retired.splice(kept, 1);
    action.reset();
    action.setLoop(LoopRepeat, Infinity);
    action.play();
    action.crossFadeFrom(after.action, CROSSFADE, false);
    this.resting = { action, clip };
  }

  private rebindIfGrafted(): void {
    const key = [...this.graftRest.keys()].map((bone) => bone.uuid).sort().join(",");
    if (key === this.graftKey) return;
    this.graftKey = key;
    const current = this.playing;
    if (this.mode !== "clip" || !current) return;
    const time = current.action.time;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.retired.length = 0;
    this.restTurn++;
    this.resting = null;
    this.resetBody();
    this.start(current.entry, current.source, time);
    if (this.playing) this.playing.endsAt = current.endsAt;
  }

  private readonly finished = (event: { action: AnimationAction }): void => {
    const current = this.playing;
    if (current?.action !== event.action) return;
    current.finishedAt = this.mixer.time;
    void this.restAfter(current);
  };

  private readonly animate = (delta: number): boolean => {
    this.mixer.update(delta);
    this.swayBy(delta);
    const current = this.playing;
    if (current && current.endsAt !== null && this.mixer.time >= current.endsAt) this.endShowOff();
    if (current && current.finishedAt !== null && this.mixer.time - current.finishedAt > REPLAY_PAUSE) {
      current.finishedAt = null;
      const rest = this.resting;
      this.retireRest();
      current.action.reset().play();
      if (rest) current.action.crossFadeFrom(rest.action, CROSSFADE, false);
    }
    for (let at = this.retired.length - 1; at >= 0; at--) {
      const { action, clip } = this.retired[at];
      if (action.isRunning() && action.getEffectiveWeight() > 0) continue;
      action.stop();
      if (action !== this.playing?.action) this.mixer.uncacheAction(clip, this.root);
      this.retired.splice(at, 1);
    }
    if (this.preset === "close") {
      const anchor = this.anchor();
      if (anchor) this.stage.follow(anchor, delta);
    }
    return true;
  };

  dispose(): void {
    this.gone = true;
    this.stopClips();
    this.mixer.removeEventListener("finished", this.finished);
    for (const piece of this.shown.values()) this.takeOff(piece);
    for (const request of this.loaded.values()) {
      void request.then((piece) => piece && this.discard(piece));
    }
    this.loaded.clear();
    this.shown.clear();
    this.clips.clear();
    this.shadow.material.map?.dispose();
    this.stage.dispose();
  }
}
