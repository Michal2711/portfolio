/** The 3D board, after `chess_ai/ui/board3d/view.py` and `camera.py`. */
import {
  BoxGeometry, type BufferGeometry, CanvasTexture, Color, ColorManagement, DirectionalLight, DoubleSide,
  Group, HemisphereLight, LinearSRGBColorSpace, Mesh, MeshPhongMaterial, PCFShadowMap, PerspectiveCamera,
  Raycaster, Scene as ThreeScene, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { heat } from '../../../lib/colors';
import { castlingRook, PLAY_POSE, type Pose, type Scene } from '../scene';
import { pieceGeometries, ring, turned } from './geometry';

// The colors are mixed as they appear on the screen, like in the desktop version.
ColorManagement.enabled = false;

const TARGET = new Vector3(0, -0.35, 0);
const TILE_HEIGHT = 0.06;
const BOARD_HALF = 4.32;
const COLUMN_HEIGHT = 2.6;
const COLUMN_GROWTH = 11;
const MOVE_SECONDS = 0.38;
const DEGREES_PER_PIXEL = 0.35;

const LIGHT_SQUARE = '#7a6d80';
const DARK_SQUARE = '#2a2435';
const LIGHT_LAST_MOVE = '#8e7a4c';
const DARK_LAST_MOVE = '#5f4c2b';
const GOLD = '#f7d13d';
const RED = '#cf4446';
const PIECE_COLORS = { white: ['#cec2c4', '#fffcf4'], black: ['#be2c3c', '#ff8050'] } as const;

const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);
const ease = (t: number): number => t * t * (3 - 2 * t);
const place = (square: number): [x: number, z: number] => [(square & 7) - 3.5, (square >> 3) - 3.5];
const isLight = (square: number): boolean => ((square >> 3) + (square & 7)) % 2 === 0;

/** Lit like the desktop version: a soft light on the edges and an optional glow. */
function material(color: string, options: { top?: string; glow?: number } = {}): MeshPhongMaterial {
  const { top, glow = 0 } = options;
  const result = new MeshPhongMaterial({ color, specular: '#0d0c0a', shininess: 42, side: DoubleSide });
  result.userData = { topColor: { value: new Color(top ?? color) }, glow: { value: glow } };
  result.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, result.userData);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float modelHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nmodelHeight = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float modelHeight;\nuniform vec3 topColor;\nuniform float glow;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, topColor, clamp(modelHeight, 0.0, 1.0));')
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        outgoingLight = mix(outgoingLight + diffuseColor.rgb * rim * 0.22, diffuseColor.rgb, glow);
        #include <opaque_fragment>`);
  };
  return result;
}

function paint(target: MeshPhongMaterial, color: string | Color, glow: number): void {
  target.color.set(color);
  target.userData.topColor.value.set(color);
  target.userData.glow.value = glow;
}

function label(text: string): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  context.font = '500 40px "JetBrains Mono", monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#b6aebc';
  context.fillText(text, 32, 34);
  const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), transparent: true }));
  sprite.scale.setScalar(0.62);
  return sprite;
}

interface Flight {
  mesh: Mesh;
  from: number;
  to: number;
  lift: number;
}

export class Board3D {
  private readonly renderer: WebGLRenderer;
  private readonly world = new ThreeScene();
  private readonly camera = new PerspectiveCamera(26, 1, 1, 80);
  private readonly tiles: Mesh<BoxGeometry, MeshPhongMaterial>[] = [];
  private readonly columns: Mesh<BoxGeometry, MeshPhongMaterial>[] = [];
  private readonly pieces = new Group();
  private readonly marks = new Group();
  private readonly files: Sprite[] = [];
  private readonly ranks: Sprite[] = [];
  private readonly pieceMaterials = {
    white: material(PIECE_COLORS.white[0], { top: PIECE_COLORS.white[1] }),
    black: material(PIECE_COLORS.black[0], { top: PIECE_COLORS.black[1] }),
  };
  private readonly markMaterial = material(GOLD, { glow: 0.45 });
  private readonly dot = turned([[0, 0.15], [0.03, 0.15], [0.04, 0.13], [0.04, 0]]);
  private readonly ring = ring(0.42, 0.035);
  private readonly frame = new Mesh(new BoxGeometry(0.97, 0.05, 0.97), material('#fcffa4', { glow: 0.8 }));

  private pose: [number, number, number];
  private goal: Pose | null = null;
  private heights = new Float32Array(64);
  private heightGoals = new Float32Array(64);
  private current = -1;
  private flights: Flight[] = [];
  private flown = 1;
  private lastMove: Scene['lastMove'];
  private frameRequest = 0;
  private lastTime = 0;
  private isOnScreen = true;
  private readonly observers: { disconnect(): void }[] = [];
  private readonly abort = new AbortController();

  /** Throws when the browser has no WebGL. */
  static async create(canvas: HTMLCanvasElement, home: Pose = PLAY_POSE): Promise<Board3D> {
    const geometries = await pieceGeometries();
    return new Board3D(canvas, geometries, home);
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly geometries: BufferGeometry[],
    private home: Pose,
  ) {
    this.pose = [...home];
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.build();
    this.observe();
  }

  private build(): void {
    const { world } = this;
    // The shader of the desktop version does not divide the light by pi.
    const sun = new DirectionalLight('#e0d1bd', Math.PI);
    sun.position.set(-0.9, 1.15, 0.35).normalize().multiplyScalar(20);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.radius = 3;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -7.6, right: 7.6, top: 7.6, bottom: -7.6, near: 8, far: 32 });
    world.add(sun, new HemisphereLight('#6b6175', '#3d2b47', Math.PI));

    const size = BOARD_HALF * 2;
    const slab = new Mesh(new BoxGeometry(size, 0.42, size).translate(0, 0.21, 0), material('#1e1a28', { top: '#8a789d' }));
    slab.position.y = -0.42;
    slab.receiveShadow = true;
    world.add(slab);

    const tile = new BoxGeometry(0.985, TILE_HEIGHT, 0.985).translate(0, TILE_HEIGHT / 2, 0);
    const column = new BoxGeometry(0.93, 1, 0.93).translate(0, 0.5, 0);
    for (let square = 0; square < 64; square++) {
      const [x, z] = place(square);
      const tileMesh = new Mesh(tile, material(LIGHT_SQUARE));
      tileMesh.position.set(x, 0, z);
      tileMesh.receiveShadow = true;
      tileMesh.userData.square = square;
      const columnMesh = new Mesh(column, material(GOLD, { glow: 0.25 }));
      columnMesh.position.set(x, TILE_HEIGHT, z);
      columnMesh.castShadow = columnMesh.receiveShadow = true;
      columnMesh.visible = false;
      this.tiles.push(tileMesh);
      this.columns.push(columnMesh);
    }
    for (let i = 0; i < 8; i++) {
      this.files.push(label('abcdefgh'[i]));
      this.ranks.push(label(String(8 - i)));
    }
    this.frame.visible = false;
    world.add(...this.tiles, ...this.columns, ...this.files, ...this.ranks, this.pieces, this.marks, this.frame);
  }

  private observe(): void {
    const size = new ResizeObserver(() => this.resize());
    size.observe(this.canvas);
    const visibility = new IntersectionObserver((entries) => {
      this.isOnScreen = entries[entries.length - 1].isIntersecting;
      if (this.isOnScreen) this.invalidate();
    });
    visibility.observe(this.canvas);
    this.observers.push(size, visibility);
  }

  // --- What the board shows ---

  show(scene: Scene): void {
    const isNewMove = scene.lastMove !== this.lastMove && scene.lastMove !== undefined;
    this.lastMove = scene.lastMove;
    for (let square = 0; square < 64; square++) {
      let color = isLight(square) ? LIGHT_SQUARE : DARK_SQUARE;
      let glow = 0;
      if (square === scene.lastMove?.from || square === scene.lastMove?.to) {
        color = isLight(square) ? LIGHT_LAST_MOVE : DARK_LAST_MOVE;
      }
      if (square === scene.check) [color, glow] = [RED, 0.3];
      if (square === scene.selected) [color, glow] = [GOLD, 0.35];
      paint(this.tiles[square].material, color, glow);
    }
    this.placePieces(scene, isNewMove);
    this.marks.clear();
    for (const [square, isCapture] of scene.targets) {
      const mark = new Mesh(isCapture ? this.ring : this.dot, this.markMaterial);
      const [x, z] = place(square);
      mark.position.set(x, TILE_HEIGHT + (isCapture ? 0.03 : 0), z);
      this.marks.add(mark);
    }
    this.invalidate();
  }

  private placePieces(scene: Scene, isNewMove: boolean): void {
    this.pieces.clear();
    const { lastMove } = scene;
    const rook = isNewMove && lastMove ? castlingRook(lastMove) : null;
    const wasFlying = this.flown < 1;
    this.flights = [];
    scene.squares.forEach((piece, square) => {
      if (!piece) return;
      const kind = Math.abs(piece);
      const mesh = new Mesh(this.geometries[kind], piece > 0 ? this.pieceMaterials.white : this.pieceMaterials.black);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.square = square;
      if (kind === 2) mesh.rotation.y = piece > 0 ? -Math.PI / 2 + 0.8 : Math.PI / 2 + 0.8;
      const [x, z] = place(square);
      mesh.position.set(x, this.floor(square), z);
      this.pieces.add(mesh);
      if ((isNewMove || wasFlying) && square === lastMove?.to) {
        this.flights.push({ mesh, from: lastMove.from, to: square, lift: kind === 2 ? 1.1 : 0.35 });
      }
      if (square === rook?.to) this.flights.push({ mesh, from: rook.from, to: square, lift: 0 });
    });
    if (isNewMove) this.flown = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    this.fly();
  }

  /** Raises squares: 1 is the highest column. `current` gets a bright frame. */
  raise(goals: ArrayLike<number>, current = -1): void {
    this.heightGoals.set(goals);
    this.current = current;
    this.invalidate();
  }

  private floor(square: number): number {
    return TILE_HEIGHT + this.heights[square] * COLUMN_HEIGHT;
  }

  private fly(): void {
    const share = ease(this.flown);
    for (const { mesh, from, to, lift } of this.flights) {
      const [x0, z0] = place(from);
      const [x1, z1] = place(to);
      mesh.position.set(x0 + (x1 - x0) * share, this.floor(to) + Math.sin(share * Math.PI) * lift, z0 + (z1 - z0) * share);
    }
  }

  // --- Camera ---

  rotate(dx: number, dy: number): void {
    this.goal = null;
    this.pose[0] -= dx * DEGREES_PER_PIXEL;
    this.pose[1] = clamp(this.pose[1] + dy * DEGREES_PER_PIXEL, 6, 89);
    this.invalidate();
  }

  zoom(steps: number): void {
    this.goal = null;
    this.pose[2] = clamp(this.pose[2] * 0.92 ** steps, 11, 42);
    this.invalidate();
  }

  /** Glides to a position, taking the shorter way round. */
  goHome(home: Pose = this.home): void {
    this.home = home;
    this.pose[0] = home[0] + ((((this.pose[0] - home[0] + 180) % 360) + 360) % 360) - 180;
    this.goal = home;
    this.invalidate();
  }

  private aim(): void {
    const [yaw, pitch] = this.pose.map((degrees) => (degrees * Math.PI) / 180);
    // A narrow canvas needs a camera that stands further away.
    const distance = this.pose[2] * Math.max(1, 1.22 / this.camera.aspect);
    this.camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance)
      .add(TARGET);
    this.camera.lookAt(TARGET);
    // Letters and digits stand on the edges that are closer to the camera.
    const edge = BOARD_HALF + 0.36;
    const { x, z } = this.camera.position;
    this.files.forEach((sprite, i) => sprite.position.set(i - 3.5, -0.2, z < 0 ? -edge : edge));
    this.ranks.forEach((sprite, i) => sprite.position.set(x < 0 ? -edge : edge, -0.2, i - 3.5));
  }

  /** Lets the visitor turn the board. Calls `onTap` with the squares under a click, the nearest first. */
  listen(onTap: (squares: number[]) => void): void {
    const { canvas } = this;
    const { signal } = this.abort;
    let start: { x: number; y: number; isDrag: boolean } | null = null;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button === 0 && event.isPrimary) start = { x: event.clientX, y: event.clientY, isDrag: false };
    }, { signal });
    canvas.addEventListener('pointermove', (event) => {
      if (!start || !event.isPrimary) return;
      const [dx, dy] = [event.clientX - start.x, event.clientY - start.y];
      if (!start.isDrag && Math.hypot(dx, dy) < 6) return;
      if (!start.isDrag) canvas.setPointerCapture(event.pointerId);
      this.rotate(dx, dy);
      start = { x: event.clientX, y: event.clientY, isDrag: true };
    }, { signal });
    canvas.addEventListener('pointerup', (event) => {
      if (start && !start.isDrag) onTap(this.pick(event));
      start = null;
    }, { signal });
    canvas.addEventListener('pointercancel', () => { start = null; }, { signal });
    // The plain wheel scrolls the page. Pinching a touchpad arrives as Ctrl and the wheel.
    canvas.addEventListener('wheel', (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      this.zoom(-event.deltaY / 12);
    }, { signal, passive: false });
  }

  private pick(event: MouseEvent): number[] {
    const box = this.canvas.getBoundingClientRect();
    const point = new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    const raycaster = new Raycaster();
    raycaster.setFromCamera(point, this.camera);
    const hits = raycaster.intersectObjects([...this.pieces.children, ...this.tiles], false);
    return [...new Set(hits.map((hit) => hit.object.userData.square as number))];
  }

  // --- Drawing ---

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private invalidate(): void {
    if (this.frameRequest || !this.isOnScreen) return;
    this.lastTime = 0;
    this.frameRequest = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    const seconds = this.lastTime ? Math.min(0.06, (now - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = now;
    const isMoving = this.advance(seconds);
    this.render();
    this.frameRequest = isMoving && this.isOnScreen ? requestAnimationFrame(this.tick) : 0;
  };

  /** Advances the animations. Returns true while anything moves. */
  private advance(seconds: number): boolean {
    let isMoving = false;
    if (this.goal) {
      const share = 1 - Math.exp(-9 * seconds);
      let rest = 0;
      this.goal.forEach((goal, i) => {
        this.pose[i] += (goal - this.pose[i]) * share;
        rest = Math.max(rest, Math.abs(goal - this.pose[i]));
      });
      if (rest < 0.02) {
        this.pose = [...this.goal];
        this.goal = null;
      } else isMoving = true;
    }

    const growth = 1 - Math.exp(-COLUMN_GROWTH * seconds);
    let isGrowing = false;
    for (let square = 0; square < 64; square++) {
      const rest = this.heightGoals[square] - this.heights[square];
      if (!rest) continue;
      if (Math.abs(rest) < 0.002) this.heights[square] = this.heightGoals[square];
      else {
        this.heights[square] += rest * growth;
        isMoving = true;
      }
      isGrowing = true;
    }
    if (isGrowing) this.pieces.children.forEach((piece) => { piece.position.y = this.floor(piece.userData.square); });

    if (this.flown < 1) {
      this.flown = Math.min(1, this.flown + seconds / MOVE_SECONDS);
      isMoving = true;
    }
    this.fly();
    return isMoving;
  }

  private render(): void {
    this.columns.forEach((column, square) => {
      const height = this.heights[square];
      column.visible = height > 0.002;
      if (!column.visible) return;
      column.scale.y = height * COLUMN_HEIGHT;
      const [r, g, b] = heat(0.12 + 0.8 * height);
      paint(column.material, new Color(r / 255, g / 255, b / 255), 0.25);
    });
    this.frame.visible = this.current >= 0;
    if (this.current >= 0) {
      const [x, z] = place(this.current);
      this.frame.position.set(x, this.floor(this.current) + 0.026, z);
    }
    this.aim();
    this.renderer.render(this.world, this.camera);
  }

  dispose(): void {
    this.abort.abort();
    this.observers.forEach((observer) => observer.disconnect());
    cancelAnimationFrame(this.frameRequest);
    this.geometries.forEach((geometry) => geometry.dispose());
    this.renderer.dispose();
  }
}
