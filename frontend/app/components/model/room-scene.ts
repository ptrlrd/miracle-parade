import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Plane,
  PlaneGeometry,
  RepeatWrapping,
  Vector3,
  type Object3D,
  type Texture,
} from "three";
import { boundsOf, loadModel, OrbitStage } from "./orbit-stage";

export const TILE = 0.6;
const WALL_HEIGHT = 2.2;
const HUNG_AT = 1.25;
const HANGS_BELOW = -0.05;
const STAND_IN_HEIGHT = 0.4;
const FLOOR_TILES_PER_REPEAT = 2;
const WALL_TILES_PER_REPEAT = 2;
const DISPLAY_STAND = "zhanshi";

export interface RoomPiece {
  url: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  turn: number;
}

export interface RoomSpec {
  w: number;
  h: number;
  floor: string | null;
  wall: string | null;
  pieces: RoomPiece[];
  selected: number | null;
}

export interface RoomHandlers {
  onSelect: (index: number) => void;
  onMove: (index: number, x: number, y: number) => void;
}

interface Template {
  object: Object3D;
  hangs: boolean;
  depth: number;
}

function token(host: HTMLElement, name: string): Color {
  return new Color().setStyle(getComputedStyle(host).getPropertyValue(name).trim());
}

function across(piece: RoomPiece): number {
  return piece.turn % 2 === 1 ? piece.h : piece.w;
}

function deep(piece: RoomPiece): number {
  return piece.turn % 2 === 1 ? piece.w : piece.h;
}

function gridLines(w: number, h: number, color: Color): LineSegments {
  const points: number[] = [];
  const halfW = (w * TILE) / 2;
  const halfH = (h * TILE) / 2;
  for (let column = 0; column <= w; column += 1) {
    const x = column * TILE - halfW;
    points.push(x, 0.003, -halfH, x, 0.003, halfH);
  }
  for (let row = 0; row <= h; row += 1) {
    const z = row * TILE - halfH;
    points.push(-halfW, 0.003, z, halfW, 0.003, z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return new LineSegments(geometry, new LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
}

function patternOf(object: Object3D): Texture | null {
  let found: Texture | null = null;
  object.traverse((child) => {
    if (found || !(child instanceof Mesh)) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      const map = (material as { map?: Texture | null }).map;
      if (map && !material.name.toLowerCase().includes(DISPLAY_STAND)) {
        found = map;
        return;
      }
    }
  });
  return found;
}

export class RoomScene {
  private readonly stage: OrbitStage;
  private readonly templates = new Map<string, Promise<Template | null>>();
  private readonly patterns = new Map<string, Promise<Texture | null>>();
  private readonly shell = new Group();
  private readonly furniture = new Group();
  private readonly marker: Mesh;
  private holders: Group[] = [];
  private spec: RoomSpec | null = null;
  private shape = "";
  private lineup = "";
  private run = 0;
  private held: { index: number; dx: number; dz: number } | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly handlers: RoomHandlers,
  ) {
    this.stage = new OrbitStage(host, true);
    this.marker = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ color: token(host, "--action-bright"), transparent: true, opacity: 0.45 }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.position.y = 0.006;
    this.marker.visible = false;
    this.stage.scene.add(this.shell, this.furniture, this.marker);
    const canvas = this.stage.canvas;
    canvas.addEventListener("pointerdown", this.grab, { capture: true });
    canvas.addEventListener("pointermove", this.drag);
    canvas.addEventListener("pointerup", this.release);
    canvas.addEventListener("pointercancel", this.release);
    canvas.addEventListener("touchstart", this.holdPage, { passive: false });
  }

  private pieceAt(clientX: number, clientY: number): number {
    const hits = this.stage.rayThrough(clientX, clientY).intersectObjects(this.holders, true);
    for (const hit of hits) {
      let node: Object3D | null = hit.object;
      while (node && node.parent !== this.furniture) node = node.parent;
      const index = node ? this.holders.indexOf(node as Group) : -1;
      if (index >= 0) return index;
    }
    return -1;
  }

  private floorPoint(clientX: number, clientY: number): Vector3 | null {
    return this.stage
      .rayThrough(clientX, clientY)
      .ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
  }

  private readonly holdPage = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (event.touches.length === 1 && touch && this.pieceAt(touch.clientX, touch.clientY) >= 0) {
      event.preventDefault();
    }
  };

  private readonly grab = (event: PointerEvent): void => {
    const index = this.pieceAt(event.clientX, event.clientY);
    const point = index >= 0 ? this.floorPoint(event.clientX, event.clientY) : null;
    if (index < 0 || !point || !this.spec) return;
    const holder = this.holders[index];
    this.held = { index, dx: point.x - holder.position.x, dz: point.z - holder.position.z };
    this.stage.orbiting = false;
    this.stage.canvas.setPointerCapture(event.pointerId);
    this.handlers.onSelect(index);
  };

  private readonly drag = (event: PointerEvent): void => {
    const point = this.held ? this.floorPoint(event.clientX, event.clientY) : null;
    const piece = this.held && this.spec ? this.spec.pieces[this.held.index] : null;
    if (!this.held || !point || !piece || !this.spec) return;
    const x = Math.round((point.x - this.held.dx) / TILE + this.spec.w / 2 - across(piece) / 2);
    const y = Math.round((point.z - this.held.dz) / TILE + this.spec.h / 2 - deep(piece) / 2);
    if (x !== piece.x || y !== piece.y) this.handlers.onMove(this.held.index, x, y);
  };

  private readonly release = (): void => {
    this.held = null;
    this.stage.orbiting = true;
  };

  private template(url: string): Promise<Template | null> {
    const known = this.templates.get(url);
    if (known) return known;
    const pending = loadModel(url)
      .then((model): Template => {
        model.scene.traverse((child) => {
          child.frustumCulled = false;
        });
        const bounds = boundsOf(model.scene);
        return {
          object: model.scene,
          hangs: bounds.min.y < HANGS_BELOW,
          depth: bounds.max.z - bounds.min.z,
        };
      })
      .catch(() => null);
    this.templates.set(url, pending);
    return pending;
  }

  private pattern(url: string): Promise<Texture | null> {
    const known = this.patterns.get(url);
    if (known) return known;
    const pending = loadModel(url)
      .then((model) => patternOf(model.scene))
      .catch(() => null);
    this.patterns.set(url, pending);
    return pending;
  }

  private surface(texture: Texture | null, fallback: string, repeatX: number, repeatY: number, shade = 1) {
    if (!texture) return new MeshBasicMaterial({ color: token(this.host, fallback), side: DoubleSide });
    const map = texture.clone();
    map.wrapS = RepeatWrapping;
    map.wrapT = RepeatWrapping;
    map.repeat.set(repeatX, repeatY);
    map.needsUpdate = true;
    return new MeshBasicMaterial({ map, color: new Color(shade, shade, shade), side: DoubleSide });
  }

  private async buildShell(spec: RoomSpec, run: number): Promise<void> {
    const [floorPattern, wallPattern] = await Promise.all([
      spec.floor ? this.pattern(spec.floor) : null,
      spec.wall ? this.pattern(spec.wall) : null,
    ]);
    if (run !== this.run) return;
    const width = spec.w * TILE;
    const depth = spec.h * TILE;
    for (const child of [...this.shell.children]) {
      this.shell.remove(child);
      if (child instanceof Mesh || child instanceof LineSegments) {
        child.geometry.dispose();
        const material = child.material as MeshBasicMaterial | LineBasicMaterial;
        if (material instanceof MeshBasicMaterial) material.map?.dispose();
        material.dispose();
      }
    }
    const floor = new Mesh(
      new PlaneGeometry(width, depth),
      this.surface(floorPattern, "--paper", spec.w / FLOOR_TILES_PER_REPEAT, spec.h / FLOOR_TILES_PER_REPEAT),
    );
    floor.rotation.x = -Math.PI / 2;
    const back = new Mesh(
      new PlaneGeometry(width, WALL_HEIGHT),
      this.surface(wallPattern, "--panel", spec.w / WALL_TILES_PER_REPEAT, 1),
    );
    back.position.set(0, WALL_HEIGHT / 2, -depth / 2);
    const side = new Mesh(
      new PlaneGeometry(depth, WALL_HEIGHT),
      this.surface(wallPattern, "--panel-edge", spec.h / WALL_TILES_PER_REPEAT, 1, 0.9),
    );
    side.rotation.y = Math.PI / 2;
    side.position.set(-width / 2, WALL_HEIGHT / 2, 0);
    this.shell.add(floor, back, side);
    if (!floorPattern) this.shell.add(gridLines(spec.w, spec.h, token(this.host, "--line")));
  }

  private place(holder: Group, piece: RoomPiece, spec: RoomSpec): void {
    const hang = holder.userData.hang as { depth: number } | undefined;
    const x = (piece.x + across(piece) / 2 - spec.w / 2) * TILE;
    const z = (piece.y + deep(piece) / 2 - spec.h / 2) * TILE;
    if (!hang) {
      holder.position.set(x, 0, z);
      holder.rotation.y = (-piece.turn * Math.PI) / 2;
      return;
    }
    const halfW = (spec.w * TILE) / 2;
    const halfH = (spec.h * TILE) / 2;
    const inset = hang.depth / 2 + 0.01;
    const walls = [
      { gap: z + halfH, at: [x, -halfH + inset], turn: 0 },
      { gap: x + halfW, at: [-halfW + inset, z], turn: Math.PI / 2 },
      { gap: halfH - z, at: [x, halfH - inset], turn: Math.PI },
      { gap: halfW - x, at: [halfW - inset, z], turn: -Math.PI / 2 },
    ];
    const nearest = walls.reduce((best, wall) => (wall.gap < best.gap ? wall : best));
    holder.position.set(nearest.at[0], HUNG_AT, nearest.at[1]);
    holder.rotation.y = nearest.turn;
  }

  private standIn(piece: RoomPiece): Mesh {
    const box = new Mesh(
      new BoxGeometry(piece.w * TILE * 0.9, STAND_IN_HEIGHT, piece.h * TILE * 0.9),
      new MeshBasicMaterial({ color: token(this.host, "--tile-plum") }),
    );
    box.position.y = STAND_IN_HEIGHT / 2;
    return box;
  }

  private async buildFurniture(spec: RoomSpec, run: number): Promise<number> {
    const templates = await Promise.all(
      spec.pieces.map((piece) => (piece.url ? this.template(piece.url) : null)),
    );
    if (run !== this.run) return 0;
    this.furniture.clear();
    let missing = 0;
    this.holders = spec.pieces.map((piece, index) => {
      const template = templates[index];
      const holder = new Group();
      if (template) {
        holder.add(template.object.clone(true));
        if (template.hangs) holder.userData.hang = { depth: template.depth };
      } else {
        if (piece.url) missing += 1;
        holder.add(this.standIn(piece));
      }
      this.furniture.add(holder);
      return holder;
    });
    return missing;
  }

  async show(spec: RoomSpec): Promise<number | null> {
    this.run += 1;
    const run = this.run;
    this.spec = spec;
    const shape = `${spec.w}x${spec.h}|${spec.floor}|${spec.wall}`;
    const lineup = spec.pieces.map((piece) => `${piece.url}|${piece.w}|${piece.h}`).join(",");
    const resized = !this.shape.startsWith(`${spec.w}x${spec.h}|`);
    let missing: number | null = null;
    if (shape !== this.shape) {
      await this.buildShell(spec, run);
      if (run !== this.run) return null;
      this.shape = shape;
    }
    if (lineup !== this.lineup) {
      missing = await this.buildFurniture(spec, run);
      if (run !== this.run) return null;
      this.lineup = lineup;
    }
    spec.pieces.forEach((piece, index) => this.place(this.holders[index], piece, spec));
    const chosen = spec.selected !== null ? spec.pieces[spec.selected] : undefined;
    this.marker.visible = Boolean(chosen);
    if (chosen) {
      this.marker.scale.set(across(chosen) * TILE, deep(chosen) * TILE, 1);
      this.marker.position.x = (chosen.x + across(chosen) / 2 - spec.w / 2) * TILE;
      this.marker.position.z = (chosen.y + deep(chosen) / 2 - spec.h / 2) * TILE;
    }
    if (resized) this.stage.frame(boundsOf(this.shell), { tilt: 34, turn: 38, margin: 0.92 });
    this.stage.invalidate();
    return missing;
  }

  dispose(): void {
    this.run += 1;
    const canvas = this.stage.canvas;
    canvas.removeEventListener("pointerdown", this.grab, { capture: true });
    canvas.removeEventListener("pointermove", this.drag);
    canvas.removeEventListener("pointerup", this.release);
    canvas.removeEventListener("pointercancel", this.release);
    canvas.removeEventListener("touchstart", this.holdPage);
    this.shell.traverse((child) => {
      if (child instanceof LineSegments) {
        child.geometry.dispose();
        child.material.dispose();
      }
    });
    this.stage.dispose();
  }
}
