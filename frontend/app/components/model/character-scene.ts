import {
  Bone,
  Color,
  Group,
  ImageLoader,
  Mesh,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Source,
  Texture,
  type Material,
} from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  hiddenMeshes,
  type CharacterManifest,
  type CharacterPiece,
  type Outfit,
  type PoseStep,
  type TextureSwap,
  type WornPiece,
} from "@/lib/character";
import { boundsOf, disposeObject, loadModel, OrbitStage, prefersStillness } from "./orbit-stage";

const SPARE_PIECES = 16;
const KEPT_DYES = 4;
const FRAMING = { margin: 1.08, turn: 16, tilt: 4 };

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
  private readonly rest = new Map<Object3D, Quaternion>();
  private pose: readonly PoseStep[] = [];
  private turn = 0;
  private gone = false;

  private constructor(
    private readonly stage: OrbitStage,
    private readonly manifest: CharacterManifest,
    private readonly base: string,
    body: GLTF,
  ) {
    this.skinNames = new Set(manifest.body.skinMaterials);
    this.root.add(body.scene);
    stage.scene.add(this.root);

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
    this.remember(body.scene);

    this.strike(manifest.body.pose);
    stage.frame(boundsOf(this.root), FRAMING);
  }

  private bone(name: string): Object3D | undefined {
    return this.bones.get(name) ?? this.bones.get(plainName(name));
  }

  private strike(pose: readonly PoseStep[]): void {
    if (pose === this.pose) return;
    this.pose = pose;
    for (const [bone, rest] of this.rest) bone.quaternion.copy(rest);
    const turnBy = new Quaternion();
    for (const step of pose) {
      const bone = this.bone(step.bone);
      if (!bone) continue;
      if (!this.rest.has(bone)) this.rest.set(bone, bone.quaternion.clone());
      bone.quaternion.multiply(turnBy.fromArray(step.rotation).normalize());
    }
  }

  static async create(
    host: HTMLElement,
    manifest: CharacterManifest,
    base: string,
    still = prefersStillness(),
  ): Promise<CharacterScene> {
    const body = await loadModel(`${base}/${manifest.body.file}`);
    return new CharacterScene(new OrbitStage(host, still), manifest, base, body);
  }

  snapshot(): string {
    return this.stage.snapshot();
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
    const request = new ImageLoader()
      .loadAsync(`${this.base}/${file}`)
      .catch(() => null);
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
    for (const graft of piece.grafts) graft.parent.add(graft.bone);
    piece.holder.add(piece.scene);
    this.remember(piece.scene);
  }

  private takeOff(piece: LoadedPiece): void {
    piece.scene.removeFromParent();
    for (const graft of piece.grafts) graft.bone.removeFromParent();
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

  async show(outfit: Outfit): Promise<number> {
    const turn = ++this.turn;
    const ready = await Promise.all(outfit.worn.map((worn) => this.load(worn)));
    const pictures = await Promise.all(
      outfit.worn.map((worn, at) => {
        const piece = ready[at];
        return piece && worn.swap ? this.picture(piece, worn.swap.file) : null;
      }),
    );
    if (this.gone || turn !== this.turn) return 0;

    const next = new Map<string, LoadedPiece>();
    const pieces: CharacterPiece[] = [];
    outfit.worn.forEach((worn, at) => {
      const piece = ready[at];
      if (!piece) return;
      next.set(worn.file, piece);
      pieces.push(worn.piece);
      this.dye(piece, worn.swap, pictures[at]);
      for (const name of Object.keys(worn.piece.parts)) {
        for (const part of piece.named.get(name) ?? piece.named.get(plainName(name)) ?? []) {
          part.visible = !worn.hiddenParts.includes(name);
        }
      }
    });
    this.strike(outfit.pose);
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

    this.stage.frame(boundsOf(this.root), FRAMING);
    void this.trim();
    return outfit.worn.length - next.size;
  }

  dispose(): void {
    this.gone = true;
    for (const piece of this.shown.values()) this.takeOff(piece);
    for (const request of this.loaded.values()) {
      void request.then((piece) => piece && this.discard(piece));
    }
    this.loaded.clear();
    this.shown.clear();
    this.stage.dispose();
  }
}
