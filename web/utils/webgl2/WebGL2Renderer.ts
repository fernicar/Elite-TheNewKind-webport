// Full WebGL2 3D Engine for Elite: The New Kind
// Features:
// - Native post-scale resolution with hardware MSAA & 24-bit Z-buffer
// - All 33 authentic Elite ship models (Solid shaded + hardware Hidden-Line Wireframe)
// - Raycasted/SDF 3D Planet (Wireframe, Green, SNES, 3D FBM Fractal) & Volumetric SDF Sun
// - Separated Deep-Space Static Celestial Starfield (at infinity) + 3D Velocity Space-Dust Particles
// - 3D GPU Particle Explosions, Laser Beams, and Crisp Vector HUD Reticles

import {
  UniverseObject, ShipType, Screen, FlightState, FlightMode, Matrix3, Vector3,
  FLG_DEAD, FLG_EXPLOSION, FLG_FIRING, FLG_ANGRY, FLG_POLICE, FLG_CLOAKED
} from '../../types';
import { SHIP_MODELS_3D } from '../../data/shipModels3D';
import { SHIP_DATA } from '../../data/shipData';
import { transform_for_view, rotate_vec_3d } from '../space';
import { unit_vector, mult_vector } from '../vector';
import { check_target } from '../swat';
import { HeadAimState, LaserFlashState } from '../../context/GameContext';
import {
  SHIP_VERT, SHIP_FRAG,
  LINE_VERT, LINE_FRAG,
  POINT_VERT, POINT_FRAG,
  QUAD_VERT, PLANET_FRAG, SUN_FRAG
} from './shaders';
import {
  ShipGeometryCache,
  SHIP_THRUSTER_CONES,
  STATION_BEACONS,
  POLICE_BEACONS,
} from './shipGeometry';
import { ShipTextureAtlasCache } from './shipSvgAtlas';

export interface RenderFrameParams {
  width: number;
  height: number;
  pixelRatio: number;
  screen: Screen;
  inFlight: boolean;
  isWireframe: boolean;
  planetStyle: number;
  planetSeed: number;
  universe: UniverseObject[];
  flightState: FlightState;
  flightMode: FlightMode;
  skyRotMat: Matrix3;
  headAim: HeadAimState;
  laserFlash: LaserFlashState;
  targetIndex: number | null;
  missileArmed?: boolean;
  witchspace?: boolean;
  warpPulse: boolean;
  timeSec: number;
  dtSec: number;
}

const LIGHT_DIR: Vector3 = unit_vector({ x: 0.35, y: 0.55, z: -0.75 });
const NEAR_PLANE = 8.0;
const FAR_PLANE = 80000.0;

const IDENTITY_MAT4 = new Float32Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]);

interface CelestialStar {
  dir: Vector3;
  r: number;
  g: number;
  b: number;
  a: number;
  size: number;
}

interface DustParticle {
  x: number;
  y: number;
  z: number;
  brightness: number;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile error: ${log}`);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`WebGL2 program link error: ${log}`);
  }
  return prog;
}

function hexToRgba(hex: string, alpha = 1): [number, number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
    alpha,
  ];
}

export class WebGL2Renderer {
  private gl: WebGL2RenderingContext;
  private shipCache: ShipGeometryCache;
  private atlasCache: ShipTextureAtlasCache;

  // Programs
  private shipProg: WebGLProgram;
  private lineProg: WebGLProgram;
  private pointProg: WebGLProgram;
  private planetProg: WebGLProgram;
  private sunProg: WebGLProgram;

  // Dynamic buffers & VAOs
  private quadVao: WebGLVertexArrayObject;
  private quadVbo: WebGLBuffer;

  private dynLineVao: WebGLVertexArrayObject;
  private dynLineVbo: WebGLBuffer;
  private dynLineBuf = new Float32Array(2048 * 7);

  private dynPointVao: WebGLVertexArrayObject;
  private dynPointVbo: WebGLBuffer;
  private dynPointBuf = new Float32Array(2048 * 8);

  // Uniform locations
  private uShip: Record<string, WebGLUniformLocation | null>;
  private uLine: Record<string, WebGLUniformLocation | null>;
  private uPoint: Record<string, WebGLUniformLocation | null>;
  private uPlanet: Record<string, WebGLUniformLocation | null>;
  private uSun: Record<string, WebGLUniformLocation | null>;

  // Separated Sky vs. Velocity Particles
  private celestialStars: CelestialStar[] = [];
  private dustParticles: DustParticle[] = [];
  private warpDecay = 0;

  constructor(canvas: HTMLCanvasElement, antialias: boolean) {
    const gl = canvas.getContext('webgl2', {
      antialias,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported by this browser.');
    }
    this.gl = gl;

    // Compile shader programs
    this.shipProg = createProgram(gl, SHIP_VERT, SHIP_FRAG);
    this.lineProg = createProgram(gl, LINE_VERT, LINE_FRAG);
    this.pointProg = createProgram(gl, POINT_VERT, POINT_FRAG);
    this.planetProg = createProgram(gl, QUAD_VERT, PLANET_FRAG);
    this.sunProg = createProgram(gl, QUAD_VERT, SUN_FRAG);

    this.uShip = {
      uProj: gl.getUniformLocation(this.shipProg, 'uProj'),
      uModelRot: gl.getUniformLocation(this.shipProg, 'uModelRot'),
      uModelPos: gl.getUniformLocation(this.shipProg, 'uModelPos'),
      uLightDir: gl.getUniformLocation(this.shipProg, 'uLightDir'),
      uDepthOnly: gl.getUniformLocation(this.shipProg, 'uDepthOnly'),
      uFlatMode: gl.getUniformLocation(this.shipProg, 'uFlatMode'),
      uTime: gl.getUniformLocation(this.shipProg, 'uTime'),
      uAtlas: gl.getUniformLocation(this.shipProg, 'uAtlas'),
      uAtlasMask: gl.getUniformLocation(this.shipProg, 'uAtlasMask'),
      uUseAtlas: gl.getUniformLocation(this.shipProg, 'uUseAtlas'),
      uCloakAlpha: gl.getUniformLocation(this.shipProg, 'uCloakAlpha'),
    };
    this.uLine = {
      uTransform: gl.getUniformLocation(this.lineProg, 'uTransform'),
      uDepthBias: gl.getUniformLocation(this.lineProg, 'uDepthBias'),
    };
    this.uPoint = {
      uProj: gl.getUniformLocation(this.pointProg, 'uProj'),
      uPixelRatio: gl.getUniformLocation(this.pointProg, 'uPixelRatio'),
      uSoftGlow: gl.getUniformLocation(this.pointProg, 'uSoftGlow'),
    };
    this.uPlanet = {
      uCenterNDC: gl.getUniformLocation(this.planetProg, 'uCenterNDC'),
      uHalfSizeNDC: gl.getUniformLocation(this.planetProg, 'uHalfSizeNDC'),
      uStyle: gl.getUniformLocation(this.planetProg, 'uStyle'),
      uSeed: gl.getUniformLocation(this.planetProg, 'uSeed'),
      uPlanetRot: gl.getUniformLocation(this.planetProg, 'uPlanetRot'),
      uLightDir: gl.getUniformLocation(this.planetProg, 'uLightDir'),
      uQuadMargin: gl.getUniformLocation(this.planetProg, 'uQuadMargin'),
      uPlanetDir: gl.getUniformLocation(this.planetProg, 'uPlanetDir'),
      uSinRadius: gl.getUniformLocation(this.planetProg, 'uSinRadius'),
      uProjScale: gl.getUniformLocation(this.planetProg, 'uProjScale'),
      uCyOffsetNDC: gl.getUniformLocation(this.planetProg, 'uCyOffsetNDC'),
    };
    this.uSun = {
      uCenterNDC: gl.getUniformLocation(this.sunProg, 'uCenterNDC'),
      uHalfSizeNDC: gl.getUniformLocation(this.sunProg, 'uHalfSizeNDC'),
      uTime: gl.getUniformLocation(this.sunProg, 'uTime'),
      uWireframe: gl.getUniformLocation(this.sunProg, 'uWireframe'),
    };

    // Upload all 33 authentic Elite ship models to GPU VAOs + lazy SVG decal atlas cache
    this.shipCache = new ShipGeometryCache(gl);
    this.atlasCache = new ShipTextureAtlasCache(gl);

    // Fullscreen / billboard quad VAO (-1..+1 triangle strip)
    this.quadVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.quadVao);
    this.quadVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Dynamic line/triangle VAO (x, y, z, r, g, b, a)
    this.dynLineVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.dynLineVao);
    this.dynLineVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.dynLineBuf.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 7 * 4, 3 * 4);

    // Dynamic point VAO (x, y, z, r, g, b, a, size)
    this.dynPointVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.dynPointVao);
    this.dynPointVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPointVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.dynPointBuf.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 8 * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 8 * 4, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 8 * 4, 7 * 4);

    gl.bindVertexArray(null);

    this.initCelestialStars();
    this.initDustParticles();
  }

  private initCelestialStars(): void {
    // Deterministic seeded celestial sphere (650 stars at infinity with subtle stellar spectral tints)
    let seed = 0x51a2e71;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    const tints: [number, number, number][] = [
      [0.78, 0.88, 1.0],  // Blue-white O/B
      [0.95, 0.97, 1.0],  // White A/F
      [1.0, 0.96, 0.86],  // Yellow-white G
      [1.0, 0.86, 0.68],  // Warm K
    ];

    this.celestialStars = [];
    for (let i = 0; i < 650; i++) {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const sqrtOneMinusU2 = Math.sqrt(Math.max(0, 1 - u * u));
      const dir: Vector3 = {
        x: sqrtOneMinusU2 * Math.cos(theta),
        y: u,
        z: sqrtOneMinusU2 * Math.sin(theta),
      };

      const tint = tints[Math.floor(rand() * tints.length)];
      const mag = Math.pow(rand(), 2.2); // Few bright stars, many subtle faint stars
      this.celestialStars.push({
        dir,
        r: tint[0],
        g: tint[1],
        b: tint[2],
        a: 0.32 + mag * 0.68,
        size: 1.05 + mag * 1.85,
      });
    }
  }

  private initDustParticles(): void {
    let seed = 0x1337beef;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    this.dustParticles = [];
    const BOX = 640;
    for (let i = 0; i < 180; i++) {
      this.dustParticles.push({
        x: (rand() * 2 - 1) * BOX,
        y: (rand() * 2 - 1) * BOX,
        z: (rand() * 2 - 1) * BOX,
        brightness: 0.35 + rand() * 0.55,
      });
    }
  }

  private buildProjection(w: number, h: number, fov: number, cyOffsetNDC: number): Float32Array {
    const sx = (2 * fov) / w;
    const sy = (2 * fov) / h;
    const A = (FAR_PLANE + NEAR_PLANE) / (FAR_PLANE - NEAR_PLANE);
    const B = -(2 * FAR_PLANE * NEAR_PLANE) / (FAR_PLANE - NEAR_PLANE);
    return new Float32Array([
      sx, 0, 0, 0,
      0, sy, 0, 0,
      0, cyOffsetNDC, A, 1,
      0, 0, B, 0,
    ]);
  }

  private buildModelViewProj(proj: Float32Array, rot: Matrix3, pos: Vector3): Float32Array {
    // M = [col0=rot[0], col1=rot[1], col2=rot[2], col3=pos]
    const m = [
      rot[0].x, rot[0].y, rot[0].z, 0,
      rot[1].x, rot[1].y, rot[1].z, 0,
      rot[2].x, rot[2].y, rot[2].z, 0,
      pos.x, pos.y, pos.z, 1,
    ];
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        out[col * 4 + row] =
          proj[0 * 4 + row] * m[col * 4 + 0] +
          proj[1 * 4 + row] * m[col * 4 + 1] +
          proj[2 * 4 + row] * m[col * 4 + 2] +
          proj[3 * 4 + row] * m[col * 4 + 3];
      }
    }
    return out;
  }

  private projectToNDC(
    p: Vector3,
    sx: number,
    sy: number,
    cyOffsetNDC: number
  ): { x: number; y: number; z: number } {
    const safeZ = p.z <= 1 ? 1 : p.z;
    return {
      x: (p.x * sx) / safeZ,
      y: (p.y * sy) / safeZ + cyOffsetNDC,
      z: p.z,
    };
  }

  private transformDirForView(v: Vector3, screen: Screen): Vector3 {
    if (screen === Screen.REAR_VIEW) return { x: -v.x, y: v.y, z: -v.z };
    if (screen === Screen.LEFT_VIEW) return { x: v.z, y: v.y, z: -v.x };
    if (screen === Screen.RIGHT_VIEW) return { x: -v.z, y: v.y, z: v.x };
    return { x: v.x, y: v.y, z: v.z };
  }

  private updateDustParticles(
    flightState: FlightState,
    dtSec: number,
    inFlight: boolean,
    screen: Screen,
    warpPulse: boolean
  ): void {
    if (warpPulse) this.warpDecay = 1.0;
    else this.warpDecay = Math.max(0, this.warpDecay - dtSec * 3.0);

    // 20 ticks/sec scale factor for smooth 60/120fps particle integration
    const tickScale = Math.min(dtSec * 20.0, 2.5);
    const isIntro = screen === Screen.INTRO_ONE || screen === Screen.INTRO_TWO;
    const speed = isIntro ? (screen === Screen.INTRO_TWO ? 14 : 6) : inFlight ? flightState.speed : 4;
    const warpSpeed = this.warpDecay * 140;
    const dz = (speed * 4.2 + warpSpeed) * tickScale;
    const dx = inFlight ? (flightState.strafeX ?? 0) * 3.8 * tickScale : 0;
    const dy = inFlight ? (flightState.strafeY ?? 0) * 3.8 * tickScale : 0;

    const alpha = inFlight ? (flightState.roll / 256.0) * tickScale : (screen === Screen.INTRO_ONE ? (1 / 256.0) * tickScale : 0);
    const beta = inFlight ? (flightState.climb / 256.0) * tickScale : 0;
    const gamma = inFlight ? ((flightState.yaw ?? 0) / 256.0) * tickScale : 0;

    const BOX = 640;
    const SPAN = BOX * 2;
    const tmp: Vector3 = { x: 0, y: 0, z: 0 };

    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      tmp.x = p.x;
      tmp.y = p.y;
      tmp.z = p.z;

      if (alpha !== 0 || beta !== 0 || gamma !== 0) {
        rotate_vec_3d(tmp, alpha, beta, gamma);
      }

      tmp.x -= dx;
      tmp.y -= dy;
      tmp.z -= dz;

      // Seamless periodic wrapping around [-BOX, +BOX]
      if (tmp.x > BOX) tmp.x -= SPAN;
      else if (tmp.x < -BOX) tmp.x += SPAN;
      if (tmp.y > BOX) tmp.y -= SPAN;
      else if (tmp.y < -BOX) tmp.y += SPAN;
      if (tmp.z > BOX) tmp.z -= SPAN;
      else if (tmp.z < -BOX) tmp.z += SPAN;

      p.x = tmp.x;
      p.y = tmp.y;
      p.z = tmp.z;
    }
  }

  public render(params: RenderFrameParams): void {
    const gl = this.gl;
    const {
      width, height, pixelRatio, screen, inFlight, isWireframe,
      planetStyle, planetSeed, universe, flightState, flightMode,
      skyRotMat, headAim, laserFlash, targetIndex, missileArmed = false,
      witchspace = false, warpPulse, timeSec, dtSec
    } = params;

    gl.viewport(0, 0, width, height);
    if (witchspace) {
      gl.clearColor(0.045, 0.0, 0.075, 1);
    } else {
      gl.clearColor(0, 0, 0, 1);
    }
    gl.clearDepth(1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const isIntro = screen === Screen.INTRO_ONE || screen === Screen.INTRO_TWO;
    const cyOffsetNDC = isIntro ? 0.06 : 0.0;
    const fov = Math.min(width, height) * 1.05;
    const sx = (2 * fov) / width;
    const sy = (2 * fov) / height;
    const proj = this.buildProjection(width, height, fov, cyOffsetNDC);

    const applyHead = inFlight && (Math.abs(headAim.yaw) > 0.0005 || Math.abs(headAim.pitch) > 0.0005);

    // =========================================================================
    // PASS 1: STATIC DEEP-SPACE CELESTIAL STARFIELD (at infinity)
    // =========================================================================
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    let pCount = 0;
    const pBuf = this.dynPointBuf;
    const R_SKY = 40000;

    for (let i = 0; i < this.celestialStars.length; i++) {
      if (witchspace && i % 24 !== 0) continue;
      const st = this.celestialStars[i];
      // Rotate fixed celestial direction by player's cumulative orientation
      let v: Vector3 = {
        x: st.dir.x * skyRotMat[0].x + st.dir.y * skyRotMat[1].x + st.dir.z * skyRotMat[2].x,
        y: st.dir.x * skyRotMat[0].y + st.dir.y * skyRotMat[1].y + st.dir.z * skyRotMat[2].y,
        z: st.dir.x * skyRotMat[0].z + st.dir.y * skyRotMat[1].z + st.dir.z * skyRotMat[2].z,
      };
      if (!isIntro && screen !== Screen.GAME_OVER) {
        v = this.transformDirForView(v, screen);
      }
      if (applyHead) {
        rotate_vec_3d(v, 0, headAim.pitch, headAim.yaw);
      }
      if (v.z <= 0.05) continue;

      const off = pCount * 8;
      pBuf[off] = v.x * R_SKY;
      pBuf[off + 1] = v.y * R_SKY;
      pBuf[off + 2] = v.z * R_SKY;
      pBuf[off + 3] = witchspace ? Math.min(1, st.r * 1.1) : st.r;
      pBuf[off + 4] = witchspace ? st.g * 0.65 : st.g;
      pBuf[off + 5] = witchspace ? Math.min(1, st.b * 1.25) : st.b;
      pBuf[off + 6] = st.a;
      pBuf[off + 7] = st.size;
      pCount++;
    }

    if (pCount > 0) {
      gl.useProgram(this.pointProg);
      gl.uniformMatrix4fv(this.uPoint.uProj, false, proj);
      gl.uniform1f(this.uPoint.uPixelRatio, pixelRatio);
      gl.uniform1i(this.uPoint.uSoftGlow, 0);
      gl.bindVertexArray(this.dynPointVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPointVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pBuf.subarray(0, pCount * 8));
      gl.drawArrays(gl.POINTS, 0, pCount);
    }

    // =========================================================================
    // PASS 2: RAYCASTED / SDF PLANET & VOLUMETRIC SUN (Deep Background)
    // =========================================================================
    const viewObjects: { obj: UniverseObject; origIdx: number }[] = [];
    for (let i = 0; i < universe.length; i++) {
      const raw = universe[i];
      if (!raw || (raw.type as number) === 0) continue;

      const viewObj: UniverseObject =
        isIntro || screen === Screen.GAME_OVER
          ? {
              ...raw,
              location: { ...raw.location },
              rotmat: [{ ...raw.rotmat[0] }, { ...raw.rotmat[1] }, { ...raw.rotmat[2] }],
            }
          : transform_for_view(raw, screen);

      if (applyHead) {
        rotate_vec_3d(viewObj.location, 0, headAim.pitch, headAim.yaw);
        rotate_vec_3d(viewObj.rotmat[0], 0, headAim.pitch, headAim.yaw);
        rotate_vec_3d(viewObj.rotmat[1], 0, headAim.pitch, headAim.yaw);
        rotate_vec_3d(viewObj.rotmat[2], 0, headAim.pitch, headAim.yaw);
      }

      viewObjects.push({ obj: viewObj, origIdx: i });
    }

    // Draw Sun and Planet sorted far -> near before 3D ships
    const bgBodies = viewObjects.filter(v => v.obj.type === ShipType.PLANET || v.obj.type === ShipType.SUN);
    bgBodies.sort((a, b) => b.obj.location.z - a.obj.location.z);
    const sunBody = bgBodies.find(v => v.obj.type === ShipType.SUN)?.obj;

    gl.bindVertexArray(this.quadVao);
    for (const { obj } of bgBodies) {
      if (obj.type === ShipType.SUN) {
        if (obj.location.z <= 200) continue;
        const ndc = this.projectToNDC(obj.location, sx, sy, cyOffsetNDC);
        const radiusPx = (6291456 / Math.max(1000, obj.distance)) * (fov / 256);
        const drawR = Math.min(Math.max(radiusPx * 1.9, 6 * pixelRatio), Math.max(width, height) * 2.4);
        const halfW = (drawR * 2) / width;
        const halfH = (drawR * 2) / height;
        if (ndc.x + halfW < -1 || ndc.x - halfW > 1 || ndc.y + halfH < -1 || ndc.y - halfH > 1) continue;

        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.sunProg);
        gl.uniform2f(this.uSun.uCenterNDC, ndc.x, ndc.y);
        gl.uniform2f(this.uSun.uHalfSizeNDC, halfW, halfH);
        gl.uniform1f(this.uSun.uTime, timeSec);
        gl.uniform1i(this.uSun.uWireframe, isWireframe ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (obj.type === ShipType.PLANET) {
        const dist = Math.hypot(obj.location.x, obj.location.y, obj.location.z);
        if (dist < 1) continue;

        // Unit direction from camera to planet center in view space
        const dx = obj.location.x / dist;
        const dy = obj.location.y / dist;
        const dz = obj.location.z / dist;

        // Rotation-invariant angular radius matching Elite's (24576 / dist) * fov apparent size
        const tanMin = (2.5 * pixelRatio) / Math.max(1, fov);
        const tanR = Math.max(24576 / Math.max(1000, dist), tanMin);
        const sinRadius = tanR / Math.sqrt(1 + tanR * tanR);

        // Extended glow frame (~22% larger than previous 1.16) so atmospheric halo fades cleanly without clipping
        const margin = planetStyle === 0 ? 1.06 : 1.42;
        const sinGlow = sinRadius * margin;

        // Skip if entire planet + glow sphere is strictly behind the camera
        if (dz + sinGlow <= 0) continue;

        // Exact perspective-projected NDC bounding box for the 3D glow sphere (dx, dy, dz, sinGlow)
        let minX = -1;
        let maxX = 1;
        let minY = -1;
        let maxY = 1;
        if (dz > sinGlow * 1.05) {
          const r2 = sinGlow * sinGlow;
          const denom = dz * dz - r2;
          const rootX = sinGlow * Math.sqrt(Math.max(0, dx * dx + denom));
          const rootY = sinGlow * Math.sqrt(Math.max(0, dy * dy + denom));
          const padX = 4 / Math.max(1, width);
          const padY = 4 / Math.max(1, height);
          minX = Math.max(-1, sx * ((dx * dz - rootX) / denom) - padX);
          maxX = Math.min(1, sx * ((dx * dz + rootX) / denom) + padX);
          minY = Math.max(-1, sy * ((dy * dz - rootY) / denom) + cyOffsetNDC - padY);
          maxY = Math.min(1, sy * ((dy * dz + rootY) / denom) + cyOffsetNDC + padY);
          if (minX >= maxX || minY >= maxY) continue;
        }

        const centerX = (minX + maxX) * 0.5;
        const centerY = (minY + maxY) * 0.5;
        const halfW = (maxX - minX) * 0.5;
        const halfH = (maxY - minY) * 0.5;

        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(this.planetProg);
        gl.uniform2f(this.uPlanet.uCenterNDC, centerX, centerY);
        gl.uniform2f(this.uPlanet.uHalfSizeNDC, halfW, halfH);
        gl.uniform1i(this.uPlanet.uStyle, planetStyle);
        gl.uniform1f(this.uPlanet.uSeed, planetSeed);
        gl.uniform1f(this.uPlanet.uQuadMargin, margin);
        gl.uniform3f(this.uPlanet.uPlanetDir, dx, dy, dz);
        gl.uniform1f(this.uPlanet.uSinRadius, sinRadius);
        gl.uniform2f(this.uPlanet.uProjScale, sx, sy);
        gl.uniform1f(this.uPlanet.uCyOffsetNDC, cyOffsetNDC);

        // Compute true view-space sunlight direction from the system's Sun to the Planet
        const m = obj.rotmat;
        let lx: number;
        let ly: number;
        let lz: number;
        if (sunBody) {
          const sxDir = sunBody.location.x - obj.location.x;
          const syDir = sunBody.location.y - obj.location.y;
          const szDir = sunBody.location.z - obj.location.z;
          const sLen = Math.hypot(sxDir, syDir, szDir);
          if (sLen > 1e-4) {
            lx = sxDir / sLen;
            ly = syDir / sLen;
            lz = szDir / sLen;
          } else {
            lx = LIGHT_DIR.x;
            ly = LIGHT_DIR.y;
            lz = LIGHT_DIR.z;
          }
        } else {
          // Fallback world-locked key light (accounts for create_init_matrix = diag(-1, 1, -1))
          lx = -m[0].x * LIGHT_DIR.x + m[1].x * LIGHT_DIR.y - m[2].x * LIGHT_DIR.z;
          ly = -m[0].y * LIGHT_DIR.x + m[1].y * LIGHT_DIR.y - m[2].y * LIGHT_DIR.z;
          lz = -m[0].z * LIGHT_DIR.x + m[1].z * LIGHT_DIR.y - m[2].z * LIGHT_DIR.z;
        }
        gl.uniform3f(this.uPlanet.uLightDir, lx, ly, lz);

        // Inverse (transpose) of planet view-space orientation matrix
        const invPlanetRot = new Float32Array([
          m[0].x, m[1].x, m[2].x,
          m[0].y, m[1].y, m[2].y,
          m[0].z, m[1].z, m[2].z,
        ]);
        gl.uniformMatrix3fv(this.uPlanet.uPlanetRot, false, invPlanetRot);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }

    // =========================================================================
    // PASS 3: 3D VELOCITY SPACE-DUST STREAKS (Thick Tapered Quads for Crisp Speed Feel!)
    // =========================================================================
    this.updateDustParticles(flightState, dtSec, inFlight, screen, warpPulse);

    const speedMag = isIntro
      ? (screen === Screen.INTRO_TWO ? 14 : 6)
      : inFlight
      ? Math.hypot(flightState.speed, (flightState.strafeX ?? 0) * 1.4, (flightState.strafeY ?? 0) * 1.4) + this.warpDecay * 140
      : 4;

    // Velocity tail vector in ship space (stretched behind motion direction)
    const tailLen = Math.min(220, 4 + speedMag * 2.4);
    const velShip: Vector3 = isIntro
      ? { x: 0, y: 0, z: tailLen }
      : inFlight
      ? {
          x: (flightState.strafeX ?? 0) * 2.4,
          y: (flightState.strafeY ?? 0) * 2.4,
          z: flightState.speed * 2.4 + this.warpDecay * 190 + (speedMag < 1 ? 2.5 : 0),
        }
      : { x: 0, y: 0, z: 8 };

    const velView = isIntro || screen === Screen.GAME_OVER ? { ...velShip } : this.transformDirForView(velShip, screen);
    if (applyHead) rotate_vec_3d(velView, 0, headAim.pitch, headAim.yaw);

    const pSx = proj[0];
    const pSy = proj[5];
    const pCy = proj[9];
    const pxW = 2 / Math.max(1, width);
    const pxH = 2 / Math.max(1, height);
    // Thickness scales with DPR and speed so streaks stay bold on high-DPI phones
    const baseHalfPx = Math.min(3.4, (1.1 + Math.min(1.8, speedMag * 0.045)) * Math.max(1, pixelRatio * 0.85));

    let streakVertCount = 0;
    const lBuf = this.dynLineBuf;
    const maxVerts = Math.floor(lBuf.length / 7) - 6;

    const pushVert = (idx: number, x: number, y: number, r: number, g: number, b: number, a: number) => {
      lBuf[idx] = x;
      lBuf[idx + 1] = y;
      lBuf[idx + 2] = 0;
      lBuf[idx + 3] = r;
      lBuf[idx + 4] = g;
      lBuf[idx + 5] = b;
      lBuf[idx + 6] = a;
    };

    for (let i = 0; i < this.dustParticles.length; i++) {
      if (streakVertCount >= maxVerts) break;
      const dp = this.dustParticles[i];
      let pView: Vector3 =
        isIntro || screen === Screen.GAME_OVER
          ? { x: dp.x, y: dp.y, z: dp.z }
          : this.transformDirForView(dp, screen);
      if (applyHead) rotate_vec_3d(pView, 0, headAim.pitch, headAim.yaw);

      if (pView.z < 18 || pView.z > 620) continue;

      const distFade = Math.max(0, Math.min(1, 1 - pView.z / 620));
      const nearFade = Math.min(1, (pView.z - 18) / 38);
      const speedFade = isIntro ? 0.68 : Math.min(1, 0.34 + speedMag * 0.045);
      const alpha = Math.min(0.95, dp.brightness * distFade * nearFade * speedFade * 1.15);
      if (alpha < 0.05) continue;

      const tailX = pView.x + velView.x;
      const tailY = pView.y + velView.y;
      const tailZ = Math.max(NEAR_PLANE + 1, pView.z + velView.z);

      const hNdcX = (pView.x * pSx) / pView.z;
      const hNdcY = (pView.y * pSy) / pView.z + pCy;
      const tNdcX = (tailX * pSx) / tailZ;
      const tNdcY = (tailY * pSy) / tailZ + pCy;

      // Skip streaks well outside viewport
      if (
        (hNdcX < -1.25 && tNdcX < -1.25) || (hNdcX > 1.25 && tNdcX > 1.25) ||
        (hNdcY < -1.25 && tNdcY < -1.25) || (hNdcY > 1.25 && tNdcY > 1.25)
      ) {
        continue;
      }

      // Compute direction & perpendicular normal directly in pixel space for exact thickness
      const hx = hNdcX / pxW;
      const hy = hNdcY / pxH;
      const tx = tNdcX / pxW;
      const ty = tNdcY / pxH;
      let dx = tx - hx;
      let dy = ty - hy;
      const segLenPx = Math.hypot(dx, dy);
      if (segLenPx < 0.01) {
        dx = 0;
        dy = 1;
      } else {
        dx /= segLenPx;
        dy /= segLenPx;
      }
      const nx = -dy;
      const ny = dx;

      const perspScale = 0.65 + 0.75 * distFade;
      const halfPx = baseHalfPx * perspScale;
      const hOffX = nx * halfPx * pxW;
      const hOffY = ny * halfPx * pxH;
      const tOffX = hOffX * 0.25;
      const tOffY = hOffY * 0.25;

      // Ensure even slow particles show a crisp elongated dash
      const minLenPx = 2.8 * Math.max(1, pixelRatio * 0.8);
      const endX = segLenPx < minLenPx ? hNdcX + dx * minLenPx * pxW : tNdcX;
      const endY = segLenPx < minLenPx ? hNdcY + dy * minLenPx * pxH : tNdcY;

      const hr = 0.86, hg = 0.96, hb = 1.0;
      const tr = 0.48, tg = 0.80, tb = 1.0;
      const ta = alpha * 0.14;

      const o = streakVertCount * 7;
      // Triangle 1: hL, hR, tR
      pushVert(o,      hNdcX - hOffX, hNdcY - hOffY, hr, hg, hb, alpha);
      pushVert(o + 7,  hNdcX + hOffX, hNdcY + hOffY, hr, hg, hb, alpha);
      pushVert(o + 14, endX + tOffX,  endY + tOffY,  tr, tg, tb, ta);
      // Triangle 2: hL, tR, tL
      pushVert(o + 21, hNdcX - hOffX, hNdcY - hOffY, hr, hg, hb, alpha);
      pushVert(o + 28, endX + tOffX,  endY + tOffY,  tr, tg, tb, ta);
      pushVert(o + 35, endX - tOffX,  endY - tOffY,  tr, tg, tb, ta);
      streakVertCount += 6;
    }

    if (streakVertCount > 0) {
      gl.disable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.uLine.uTransform, false, IDENTITY_MAT4);
      gl.uniform1f(this.uLine.uDepthBias, 0.0);
      gl.bindVertexArray(this.dynLineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lBuf.subarray(0, streakVertCount * 7));
      gl.drawArrays(gl.TRIANGLES, 0, streakVertCount);
    }

    // =========================================================================
    // PASS 4: 3D SHIPS & STATIONS (Hardware Z-Buffered Solid or Hidden-Line Wireframe!)
    // =========================================================================
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.frontFace(gl.CW);
    gl.cullFace(gl.BACK);

    const enemyLasers: { start: Vector3; end: Vector3; color: [number, number, number, number] }[] = [];
    const explosions: UniverseObject[] = [];
    let glareCount = 0;
    let trailVertCount = 0;
    const glareBuf = this.dynPointBuf;
    const trailBuf = this.dynLineBuf;
    const focalPx = sy * (height * 0.5);
    const maxGlarePx = Math.min(width, height) * 0.42;

    const pushGlare = (
      x: number, y: number, z: number,
      r: number, g: number, b: number, a: number,
      sizePx: number
    ) => {
      if (z <= NEAR_PLANE || glareCount >= 2040) return;
      const off = glareCount * 8;
      glareBuf[off] = x;
      glareBuf[off + 1] = y;
      glareBuf[off + 2] = z;
      glareBuf[off + 3] = r;
      glareBuf[off + 4] = g;
      glareBuf[off + 5] = b;
      glareBuf[off + 6] = a;
      glareBuf[off + 7] = sizePx;
      glareCount++;
    };

    const pushTrailSeg = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      r: number, g: number, b: number, a0: number, a1: number
    ) => {
      if (trailVertCount >= 2040) return;
      const off = trailVertCount * 7;
      trailBuf[off] = ax; trailBuf[off + 1] = ay; trailBuf[off + 2] = az;
      trailBuf[off + 3] = r; trailBuf[off + 4] = g; trailBuf[off + 5] = b; trailBuf[off + 6] = a0;
      trailBuf[off + 7] = bx; trailBuf[off + 8] = by; trailBuf[off + 9] = bz;
      trailBuf[off + 10] = r; trailBuf[off + 11] = g; trailBuf[off + 12] = b; trailBuf[off + 13] = a1;
      trailVertCount += 2;
    };

    for (let i = 0; i < viewObjects.length; i++) {
      const { obj } = viewObjects[i];
      if (obj.type <= 0) continue;

      if (obj.flags & FLG_EXPLOSION) {
        explosions.push(obj);
        continue;
      }
      if (obj.flags & FLG_DEAD) continue;
      if (obj.location.z <= 8) continue;

      const mesh = this.shipCache.get(obj.type);
      if (!mesh) continue;

      const m = obj.rotmat;
      const rotMat3 = new Float32Array([
        m[0].x, m[0].y, m[0].z,
        m[1].x, m[1].y, m[1].z,
        m[2].x, m[2].y, m[2].z,
      ]);

      if (mesh.doubleSided) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);

      const isCloaked = (obj.flags & FLG_CLOAKED) !== 0;
      const isFiring = (obj.flags & FLG_FIRING) !== 0;
      // Deterministic cloak shimmer pulse: briefly brightens while firing so combat remains readable
      const cloakWave =
        0.5 +
        0.32 * Math.sin(params.timeSec * 9.5 + obj.type * 1.7) +
        0.18 * Math.sin(params.timeSec * 23.0 - obj.location.z * 0.004);
      const cloakAlpha = isCloaked
        ? Math.max(0.06, Math.min(isFiring ? 0.78 : 0.56, isFiring ? 0.48 + cloakWave * 0.34 : cloakWave * 0.58 - 0.05))
        : 1.0;

      if (isWireframe) {
        if (isCloaked && !isFiring && cloakWave < 0.56) {
          // Classic strobing disappearance in wireframe mode
          continue;
        }
        // Pass 4a: Solid black occlusion into Z-buffer (skip for cloaked so stars shimmer through)
        if (!isCloaked) {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(1.5, 2.0);
          gl.useProgram(this.shipProg);
          gl.uniformMatrix4fv(this.uShip.uProj, false, proj);
          gl.uniformMatrix3fv(this.uShip.uModelRot, false, rotMat3);
          gl.uniform3f(this.uShip.uModelPos, obj.location.x, obj.location.y, obj.location.z);
          gl.uniform3f(this.uShip.uLightDir, LIGHT_DIR.x, LIGHT_DIR.y, LIGHT_DIR.z);
          gl.uniform1i(this.uShip.uDepthOnly, 1);
          gl.uniform1f(this.uShip.uCloakAlpha, 1.0);
          gl.bindVertexArray(mesh.solidVao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.solidVertexCount);
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }

        // Pass 4b: Crisp hidden-line wireframe edges
        const mvp = this.buildModelViewProj(proj, m, obj.location);
        gl.useProgram(this.lineProg);
        gl.uniformMatrix4fv(this.uLine.uTransform, false, mvp);
        gl.uniform1f(this.uLine.uDepthBias, 0.00015);
        gl.bindVertexArray(mesh.wireVao);
        gl.drawArrays(gl.LINES, 0, mesh.wireVertexCount);
      } else {
        if (isCloaked) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
        }

        // Pass 4a: Attached hull polygons & 3D thruster cones with exact hardware depth buffer
        const atlas = this.atlasCache.get(obj.type);
        gl.useProgram(this.shipProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, atlas.texture);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, atlas.maskTexture);
        gl.uniformMatrix4fv(this.uShip.uProj, false, proj);
        gl.uniformMatrix3fv(this.uShip.uModelRot, false, rotMat3);
        gl.uniform3f(this.uShip.uModelPos, obj.location.x, obj.location.y, obj.location.z);
        gl.uniform3f(this.uShip.uLightDir, LIGHT_DIR.x, LIGHT_DIR.y, LIGHT_DIR.z);
        gl.uniform1i(this.uShip.uDepthOnly, 0);
        gl.uniform1i(this.uShip.uFlatMode, 0);
        gl.uniform1f(this.uShip.uTime, params.timeSec);
        gl.uniform1i(this.uShip.uAtlas, 0);
        gl.uniform1i(this.uShip.uAtlasMask, 1);
        gl.uniform1i(this.uShip.uUseAtlas, atlas.ready ? 1 : 0);
        gl.uniform1f(this.uShip.uCloakAlpha, cloakAlpha);
        gl.bindVertexArray(mesh.solidVao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.solidVertexCount);

        // Pass 4b: Floating (unattached) n-gons — negative polygon offset guarantees they win the Z-depth fight!
        if (mesh.floatingVao && mesh.floatingVertexCount > 0) {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-2.0, -4.0);
          gl.bindVertexArray(mesh.floatingVao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.floatingVertexCount);
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }

        // Pass 4c: Detail lines (laser barrels, hull markings)
        if (!isCloaked && mesh.detailLineVao && mesh.detailLineVertexCount > 0) {
          const mvp = this.buildModelViewProj(proj, m, obj.location);
          gl.useProgram(this.lineProg);
          gl.uniformMatrix4fv(this.uLine.uTransform, false, mvp);
          gl.uniform1f(this.uLine.uDepthBias, 0.00015);
          gl.bindVertexArray(mesh.detailLineVao);
          gl.drawArrays(gl.LINES, 0, mesh.detailLineVertexCount);
        }

        if (isCloaked) {
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      }

      // Queue thruster lamp-post glare, vector exhaust trails & blinking station beacons (solid modes only; hidden while cloaked)
      if (!isWireframe && !isCloaked) {
        const cones = SHIP_THRUSTER_CONES[obj.type];
        if (cones) {
          for (let ci = 0; ci < cones.length; ci++) {
            const c = cones[ci];
            const [fr, fg, fb] = hexToRgba(c.flameColor, 1.0);
            const dx = c.dx;
            const dy = c.dy;
            const dz = c.dz;
            const wdx = dx * m[0].x + dy * m[1].x + dz * m[2].x;
            const wdy = dx * m[0].y + dy * m[1].y + dz * m[2].y;
            const wdz = dx * m[0].z + dy * m[1].z + dz * m[2].z;

            // Thruster mouth position (slightly aft of nozzle lip for clean depth-tested lamp-post glare)
            const mx = c.cx + dx * (c.bellLen + c.plumeLen * 0.28);
            const my = c.cy + dy * (c.bellLen + c.plumeLen * 0.28);
            const mz = c.cz + dz * (c.bellLen + c.plumeLen * 0.28);
            const wx = mx * m[0].x + my * m[1].x + mz * m[2].x + obj.location.x;
            const wy = mx * m[0].y + my * m[1].y + mz * m[2].y + obj.location.y;
            const wz = mx * m[0].z + my * m[1].z + mz * m[2].z + obj.location.z;

            const flick =
              0.82 +
              0.14 * Math.sin(params.timeSec * 29.0 + ci * 2.1 + obj.location.x * 0.03) +
              0.08 * Math.sin(params.timeSec * 43.0 - ci * 1.3);

            // Facing factor: bright from rear/side-rear, hidden when looking dead-on at nose
            const distToCam = Math.hypot(wx, wy, wz);
            const wDirLen = Math.hypot(wdx, wdy, wdz) || 1;
            const facing = distToCam > 1e-3 ? (-wx * wdx - wy * wdy - wz * wdz) / (distToCam * wDirLen) : 0;
            const vis = Math.max(0, Math.min(1, (facing + 0.25) / 0.55));

            if (vis > 0.02 && wz > NEAR_PLANE) {
              const radiusPx = (c.rx * 6.8 * focalPx) / wz;
              const sizePx = Math.max(8 * pixelRatio, Math.min(maxGlarePx, radiusPx * flick));
              pushGlare(wx, wy, wz, fr, fg, fb, vis * (0.72 + 0.24 * flick), sizePx);
            }

            // Crisp vector exhaust wake trails behind moving ships (or during the Intro parade!)
            const speedFactor = inFlight
              ? Math.max(0, Math.min(1.6, obj.velocity / 18))
              : params.screen === Screen.INTRO_TWO
              ? 0.55
              : 0;
            if (speedFactor > 0.05) {
              const tipOffset = c.bellLen + c.plumeLen * 0.65;
              const trailLen = (c.plumeLen * 1.8 + 42 * speedFactor) * (0.85 + 0.18 * flick);
              const sx0 = c.cx + dx * tipOffset;
              const sy0 = c.cy + dy * tipOffset;
              const sz0 = c.cz + dz * tipOffset;
              const tx = sx0 * m[0].x + sy0 * m[1].x + sz0 * m[2].x + obj.location.x;
              const ty = sx0 * m[0].y + sy0 * m[1].y + sz0 * m[2].y + obj.location.y;
              const tz = sx0 * m[0].z + sy0 * m[1].z + sz0 * m[2].z + obj.location.z;

              const ex = tx + wdx * trailLen;
              const ey = ty + wdy * trailLen;
              const ez = tz + wdz * trailLen;
              if (tz > NEAR_PLANE || ez > NEAR_PLANE) {
                const startZ = Math.max(NEAR_PLANE + 1, tz);
                const endZ = Math.max(NEAR_PLANE + 1, ez);
                pushTrailSeg(tx, ty, startZ, ex, ey, endZ, fr, fg, fb, 0.72 * Math.min(1, speedFactor + 0.25), 0.0);
                // Faint flickering inner white-hot plasma streak
                const hotLen = trailLen * 0.52;
                const hx = tx + wdx * hotLen;
                const hy = ty + wdy * hotLen;
                const hz = Math.max(NEAR_PLANE + 1, tz + wdz * hotLen);
                pushTrailSeg(tx, ty, startZ, hx, hy, hz, 1.0, 0.94, 0.76, 0.62 * flick, 0.0);
              }
            }
          }
        }

        const beacons = STATION_BEACONS[obj.type];
        if (beacons) {
          for (let bi = 0; bi < beacons.length; bi++) {
            const b = beacons[bi];
            const phase = params.timeSec * b.rate * Math.PI * 2 + b.phase;
            const s = 0.5 + 0.5 * Math.sin(phase);
            let lum = 1.0;
            if (b.mode === 'BLINK') {
              lum = s > 0.45 ? 1.0 : 0.14;
            } else if (b.mode === 'STROBE') {
              lum = Math.pow(s, 8.0) * 1.15 + 0.08;
            } else {
              lum = 0.25 + 0.75 * s;
            }

            const wx = b.x * m[0].x + b.y * m[1].x + b.z * m[2].x + obj.location.x;
            const wy = b.x * m[0].y + b.y * m[1].y + b.z * m[2].y + obj.location.y;
            const wz = b.x * m[0].z + b.y * m[1].z + b.z * m[2].z + obj.location.z;
            if (wz > NEAR_PLANE) {
              const [br, bg, bb] = hexToRgba(b.color, 1.0);
              const sizePx = Math.max(
                5 * pixelRatio,
                Math.min(maxGlarePx * 0.65, ((b.size * 4.2 * (0.7 + 0.45 * lum)) * focalPx) / wz)
              );
              pushGlare(wx, wy, wz, br, bg, bb, Math.min(1.0, lum), sizePx);
            }
          }
        }

        const policeBeacons = (obj.flags & FLG_POLICE) ? POLICE_BEACONS[obj.type] : undefined;
        if (policeBeacons) {
          const isPursuing = Boolean(obj.flags & FLG_ANGRY);
          const rateScale = isPursuing ? 1.55 : 0.65;
          for (let bi = 0; bi < policeBeacons.length; bi++) {
            const b = policeBeacons[bi];
            const phase = params.timeSec * b.rate * rateScale * Math.PI * 2 + b.phase;
            const s = 0.5 + 0.5 * Math.sin(phase);
            const lum =
              b.mode === 'STROBE'
                ? Math.pow(s, 6.0) * (isPursuing ? 1.25 : 0.75) + 0.05
                : s > 0.5
                  ? (isPursuing ? 1.0 : 0.65)
                  : 0.06;

            const wx = b.x * m[0].x + b.y * m[1].x + b.z * m[2].x + obj.location.x;
            const wy = b.x * m[0].y + b.y * m[1].y + b.z * m[2].y + obj.location.y;
            const wz = b.x * m[0].z + b.y * m[1].z + b.z * m[2].z + obj.location.z;
            if (wz > NEAR_PLANE) {
              const [br, bg, bb] = hexToRgba(b.color, 1.0);
              const sizePx = Math.max(
                4 * pixelRatio,
                Math.min(maxGlarePx * 0.5, ((b.size * 4.0 * (0.65 + 0.5 * lum)) * focalPx) / wz)
              );
              pushGlare(wx, wy, wz, br, bg, bb, Math.min(1.0, lum), sizePx);
            }
          }
        }
      }

      // Queue enemy laser beam if firing
      if (obj.flags & FLG_FIRING) {
        const model = SHIP_MODELS_3D[obj.type];
        const pt = model?.points[model.frontLaser] ?? model?.points[0];
        if (pt) {
          const lx = pt[0] * m[0].x + pt[1] * m[1].x + pt[2] * m[2].x + obj.location.x;
          const ly = pt[0] * m[0].y + pt[1] * m[1].y + pt[2] * m[2].y + obj.location.y;
          const lz = pt[0] * m[0].z + pt[1] * m[1].z + pt[2] * m[2].z + obj.location.z;
          if (lz > NEAR_PLANE) {
            const col: [number, number, number, number] =
              obj.type === ShipType.VIPER ? [0.0, 1.0, 1.0, 1.0] : [1.0, 0.92, 0.7, 1.0];
            enemyLasers.push({
              start: { x: lx, y: ly, z: lz },
              end: { x: obj.location.x > 0 ? -40 : 40, y: (Math.random() - 0.5) * 30, z: NEAR_PLANE + 2 },
              color: col,
            });
          }
        }
      }
    }

    gl.disable(gl.CULL_FACE);

    // Pass 4d: Depth-tested additive vector exhaust trails & optical lamp-post glare / blinking station beacons
    if (trailVertCount > 0 || glareCount > 0) {
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);

      if (trailVertCount > 0) {
        gl.useProgram(this.lineProg);
        gl.uniformMatrix4fv(this.uLine.uTransform, false, proj);
        gl.uniform1f(this.uLine.uDepthBias, 0.0);
        gl.bindVertexArray(this.dynLineVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, trailBuf.subarray(0, trailVertCount * 7));
        gl.drawArrays(gl.LINES, 0, trailVertCount);
      }

      if (glareCount > 0) {
        gl.useProgram(this.pointProg);
        gl.uniformMatrix4fv(this.uPoint.uProj, false, proj);
        gl.uniform1f(this.uPoint.uPixelRatio, 1.0);
        gl.uniform1i(this.uPoint.uSoftGlow, 2);
        gl.bindVertexArray(this.dynPointVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPointVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, glareBuf.subarray(0, glareCount * 8));
        gl.drawArrays(gl.POINTS, 0, glareCount);
      }

      gl.depthMask(true);
    }

    // =========================================================================
    // PASS 5: 3D EXPLOSION PARTICLE BURSTS & ENEMY LASER BEAMS
    // =========================================================================
    if (explosions.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);

      let expCount = 0;
      for (const obj of explosions) {
        if (obj.location.z <= 12) continue;
        const model = SHIP_MODELS_3D[obj.type];
        if (!model) continue;

        const m = obj.rotmat;
        const trans: Matrix3 = [
          { x: m[0].x, y: m[1].x, z: m[2].x },
          { x: m[0].y, y: m[1].y, z: m[2].y },
          { x: m[0].z, y: m[1].z, z: m[2].z },
        ];

        const progress = Math.min(1, obj.exp_delta / 252);
        const expand = obj.exp_delta * 2.4;
        const c1 = progress < 0.35 ? [1, 1, 1] : progress < 0.7 ? [1, 0.92, 0.28] : [1, 0.42, 0.08];
        const c2 = progress < 0.35 ? [1, 0.96, 0.5] : progress < 0.7 ? [1, 0.55, 0.12] : [0.85, 0.14, 0.02];
        const alpha = Math.max(0, 1 - progress * 0.85);

        let seed = (obj.exp_seed || 1337) & 0x7fffffff;
        const nextFloat = () => {
          seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
          return ((seed >>> 16) & 0x7fff) / 0x7fff - 0.5;
        };

        const step = Math.max(1, Math.floor(model.points.length / 16));
        for (let i = 0; i < model.points.length && expCount < 1900; i += step) {
          const pt = model.points[i];
          const vec: Vector3 = { x: pt[0], y: pt[1], z: pt[2] };
          mult_vector(vec, trans);
          const bx = vec.x + obj.location.x;
          const by = vec.y + obj.location.y;
          const bz = vec.z + obj.location.z;

          for (let k = 0; k < 10 && expCount < 1900; k++) {
            const px = bx + nextFloat() * expand;
            const py = by + nextFloat() * expand;
            const pz = bz + nextFloat() * expand;
            if (pz <= NEAR_PLANE) continue;
            const col = (k & 1) ? c1 : c2;
            const off = expCount * 8;
            pBuf[off] = px;
            pBuf[off + 1] = py;
            pBuf[off + 2] = pz;
            pBuf[off + 3] = col[0];
            pBuf[off + 4] = col[1];
            pBuf[off + 5] = col[2];
            pBuf[off + 6] = alpha;
            pBuf[off + 7] = 2.5 + (1 - progress) * 3.5;
            expCount++;
          }
        }
      }

      if (expCount > 0) {
        gl.useProgram(this.pointProg);
        gl.uniformMatrix4fv(this.uPoint.uProj, false, proj);
        gl.uniform1f(this.uPoint.uPixelRatio, pixelRatio);
        gl.uniform1i(this.uPoint.uSoftGlow, 1);
        gl.bindVertexArray(this.dynPointVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynPointVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pBuf.subarray(0, expCount * 8));
        gl.drawArrays(gl.POINTS, 0, expCount);
      }

      gl.depthMask(true);
    }

    if (enemyLasers.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      let cnt = 0;
      for (const l of enemyLasers) {
        const o = cnt * 7;
        lBuf[o] = l.start.x; lBuf[o + 1] = l.start.y; lBuf[o + 2] = l.start.z;
        lBuf[o + 3] = l.color[0]; lBuf[o + 4] = l.color[1]; lBuf[o + 5] = l.color[2]; lBuf[o + 6] = l.color[3];
        lBuf[o + 7] = l.end.x; lBuf[o + 8] = l.end.y; lBuf[o + 9] = l.end.z;
        lBuf[o + 10] = l.color[0]; lBuf[o + 11] = l.color[1]; lBuf[o + 12] = l.color[2]; lBuf[o + 13] = 0.25;
        cnt += 2;
      }
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.uLine.uTransform, false, proj);
      gl.uniform1f(this.uLine.uDepthBias, 0.0);
      gl.bindVertexArray(this.dynLineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lBuf.subarray(0, cnt * 7));
      gl.drawArrays(gl.LINES, 0, cnt);
    }

    // =========================================================================
    // PASS 6: IN-FLIGHT LASER BEAMS & NATIVE-RES VECTOR HUD RETICLES
    // =========================================================================
    if (inFlight) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const noseDir: Vector3 = { x: 0, y: 0, z: 1000 };
      if (applyHead) rotate_vec_3d(noseDir, 0, headAim.pitch, headAim.yaw);
      const noseNDC =
        noseDir.z > 10 ? this.projectToNDC(noseDir, sx, sy, cyOffsetNDC) : { x: 0, y: 0, z: -1 };

      // 6a. Player Laser Beams
      const now = performance.now();
      if (laserFlash.activeUntil > now && laserFlash.screen === screen) {
        const lx = noseNDC.x + (laserFlash.jitterX * 2) / (width / pixelRatio);
        const ly = noseNDC.y - (laserFlash.jitterY * 2) / (height / pixelRatio);
        const [lr, lg, lb] = hexToRgba(laserFlash.color, 1);

        if (isWireframe) {
          let vc = 0;
          const pushL = (x1: number, y1: number, x2: number, y2: number) => {
            const o = vc * 7;
            lBuf[o] = x1; lBuf[o + 1] = y1; lBuf[o + 2] = 0; lBuf[o + 3] = 1; lBuf[o + 4] = 1; lBuf[o + 5] = 1; lBuf[o + 6] = 1;
            lBuf[o + 7] = x2; lBuf[o + 8] = y2; lBuf[o + 9] = 0; lBuf[o + 10] = 1; lBuf[o + 11] = 1; lBuf[o + 12] = 1; lBuf[o + 13] = 1;
            vc += 2;
          };
          pushL(-0.76, -1, lx, ly);
          pushL(-0.64, -1, lx, ly);
          pushL(0.64, -1, lx, ly);
          pushL(0.76, -1, lx, ly);
          gl.useProgram(this.lineProg);
          gl.uniformMatrix4fv(this.uLine.uTransform, false, IDENTITY_MAT4);
          gl.uniform1f(this.uLine.uDepthBias, 0.0);
          gl.bindVertexArray(this.dynLineVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, lBuf.subarray(0, vc * 7));
          gl.drawArrays(gl.LINES, 0, vc);
        } else {
          // Solid glowing laser triangles + bright white core
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          let tc = 0;
          const pushTri = (
            x1: number, y1: number, x2: number, y2: number, x3: number, y3: number,
            r: number, g: number, b: number, a: number
          ) => {
            const o = tc * 7;
            lBuf[o] = x1; lBuf[o + 1] = y1; lBuf[o + 2] = 0; lBuf[o + 3] = r; lBuf[o + 4] = g; lBuf[o + 5] = b; lBuf[o + 6] = a;
            lBuf[o + 7] = x2; lBuf[o + 8] = y2; lBuf[o + 9] = 0; lBuf[o + 10] = r; lBuf[o + 11] = g; lBuf[o + 12] = b; lBuf[o + 13] = a;
            lBuf[o + 14] = x3; lBuf[o + 15] = y3; lBuf[o + 16] = 0; lBuf[o + 17] = r; lBuf[o + 18] = g; lBuf[o + 19] = b; lBuf[o + 20] = a;
            tc += 3;
          };
          // Outer colored beams
          pushTri(-0.78, -1, lx, ly, -0.62, -1, lr, lg, lb, 0.85);
          pushTri(0.62, -1, lx, ly, 0.78, -1, lr, lg, lb, 0.85);
          // Bright white inner core
          pushTri(-0.72, -1, lx, ly, -0.68, -1, 1, 1, 1, 0.95);
          pushTri(0.68, -1, lx, ly, 0.72, -1, 1, 1, 1, 0.95);

          gl.useProgram(this.lineProg);
          gl.uniformMatrix4fv(this.uLine.uTransform, false, IDENTITY_MAT4);
          gl.uniform1f(this.uLine.uDepthBias, 0.0);
          gl.bindVertexArray(this.dynLineVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, lBuf.subarray(0, tc * 7));
          gl.drawArrays(gl.TRIANGLES, 0, tc);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
      }

      // 6b. HUD Reticle, Target Lock Diamond, and Head-Look Tether
      let hc = 0;
      const pushSeg = (
        x1: number, y1: number, x2: number, y2: number,
        r: number, g: number, b: number, a: number
      ) => {
        const o = hc * 7;
        lBuf[o] = x1; lBuf[o + 1] = y1; lBuf[o + 2] = 0; lBuf[o + 3] = r; lBuf[o + 4] = g; lBuf[o + 5] = b; lBuf[o + 6] = a;
        lBuf[o + 7] = x2; lBuf[o + 8] = y2; lBuf[o + 9] = 0; lBuf[o + 10] = r; lBuf[o + 11] = g; lBuf[o + 12] = b; lBuf[o + 13] = a;
        hc += 2;
      };

      const pxX = (2 * pixelRatio) / width;
      const pxY = (2 * pixelRatio) / height;

      // Target Lock Diamond (on-screen) & Edge Directional Arrow (off-screen or behind)
      if (targetIndex !== null) {
        const lockedItem = viewObjects.find(v => v.origIdx === targetIndex);
        if (lockedItem) {
          const lr = missileArmed ? 1.0 : 0.22;
          const lg = missileArmed ? 0.22 : 0.92;
          const lb = missileArmed ? 0.22 : 1.0;
          const loc = lockedItem.obj.location;
          const tp = loc.z > 20 ? this.projectToNDC(loc, sx, sy, cyOffsetNDC) : null;
          const onScreen = tp !== null && Math.abs(tp.x) <= 0.92 && Math.abs(tp.y) <= 0.92;

          if (onScreen && tp) {
            const isStation =
              lockedItem.obj.type === ShipType.CORIOLIS ||
              lockedItem.obj.type === ShipType.DODEC;
            const objSize = SHIP_DATA[lockedItem.obj.type]?.size ?? 80;
            // Project world-space bounding radius into NDC so the frame grows accurately as you close in
            const projHalfX = (objSize * (isStation ? 0.85 : 0.65) * sx) / Math.max(20, loc.z);
            const projHalfY = (objSize * (isStation ? 0.85 : 0.65) * sy) / Math.max(20, loc.z);

            if (isStation) {
              const rx = Math.max(16 * pxX, Math.min(0.92, projHalfX));
              const ry = Math.max(16 * pxY, Math.min(0.92, projHalfY));
              const brX = Math.max(6 * pxX, Math.min(22 * pxX, rx * 0.34));
              const brY = Math.max(6 * pxY, Math.min(22 * pxY, ry * 0.34));

              // Outer corner docking brackets (keeps the station hull & slot completely unobstructed)
              const xL = Math.max(-0.95, tp.x - rx);
              const xR = Math.min(0.95, tp.x + rx);
              const yT = Math.min(0.95, tp.y + ry);
              const yB = Math.max(-0.95, tp.y - ry);

              // Top-left
              pushSeg(xL, yT, xL + brX, yT, lr, lg, lb, 0.95);
              pushSeg(xL, yT, xL, yT - brY, lr, lg, lb, 0.95);
              // Top-right
              pushSeg(xR, yT, xR - brX, yT, lr, lg, lb, 0.95);
              pushSeg(xR, yT, xR, yT - brY, lr, lg, lb, 0.95);
              // Bottom-left
              pushSeg(xL, yB, xL + brX, yB, lr, lg, lb, 0.95);
              pushSeg(xL, yB, xL, yB + brY, lr, lg, lb, 0.95);
              // Bottom-right
              pushSeg(xR, yB, xR - brX, yB, lr, lg, lb, 0.95);
              pushSeg(xR, yB, xR, yB + brY, lr, lg, lb, 0.95);
            } else {
              const rx = Math.max(14 * pxX, Math.min(64 * pxX, projHalfX));
              const ry = Math.max(14 * pxY, Math.min(64 * pxY, projHalfY));
              pushSeg(tp.x, tp.y + ry, tp.x + rx, tp.y, lr, lg, lb, 0.95);
              pushSeg(tp.x + rx, tp.y, tp.x, tp.y - ry, lr, lg, lb, 0.95);
              pushSeg(tp.x, tp.y - ry, tp.x - rx, tp.y, lr, lg, lb, 0.95);
              pushSeg(tp.x - rx, tp.y, tp.x, tp.y + ry, lr, lg, lb, 0.95);
            }
          } else {
            // Compute screen-space direction toward target (works whether left/right/above/below or behind ship)
            let dirX = loc.x;
            let dirY = loc.y;
            if (Math.hypot(dirX, dirY) < 1) {
              dirX = 0;
              dirY = loc.z < 0 ? -1 : 1;
            }
            const len = Math.hypot(dirX, dirY);
            dirX /= len;
            dirY /= len;

            const edgeR = 0.84;
            const ax = dirX * edgeR;
            const ay = dirY * edgeR;
            const nx = -dirY;
            const ny = dirX;
            const tipLen = 11;
            const baseBack = 4;
            const wingW = 7;

            const tipX = ax + dirX * tipLen * pxX;
            const tipY = ay + dirY * tipLen * pxY;
            const leftX = ax - dirX * baseBack * pxX + nx * wingW * pxX;
            const leftY = ay - dirY * baseBack * pxY + ny * wingW * pxY;
            const rightX = ax - dirX * baseBack * pxX - nx * wingW * pxX;
            const rightY = ay - dirY * baseBack * pxY - ny * wingW * pxY;

            pushSeg(tipX, tipY, leftX, leftY, lr, lg, lb, 0.95);
            pushSeg(tipX, tipY, rightX, rightY, lr, lg, lb, 0.95);
            pushSeg(leftX, leftY, rightX, rightY, lr, lg, lb, 0.85);
          }
        }
      }

      // Ship Nose Crosshair
      if (noseNDC.z > 10) {
        const inSights = check_target(universe, 0, screen) !== -1;
        const cr = inSights ? 1.0 : 1.0;
        const cg = inSights ? 0.25 : 1.0;
        const cb = inSights ? 0.25 : 1.0;
        const ca = inSights ? 0.95 : 0.82;

        const innerX = 4 * pxX, outerX = 12 * pxX;
        const innerY = 4 * pxY, outerY = 12 * pxY;
        pushSeg(noseNDC.x - outerX, noseNDC.y, noseNDC.x - innerX, noseNDC.y, cr, cg, cb, ca);
        pushSeg(noseNDC.x + innerX, noseNDC.y, noseNDC.x + outerX, noseNDC.y, cr, cg, cb, ca);
        pushSeg(noseNDC.x, noseNDC.y - outerY, noseNDC.x, noseNDC.y - innerY, cr, cg, cb, ca);
        pushSeg(noseNDC.x, noseNDC.y + innerY, noseNDC.x, noseNDC.y + outerY, cr, cg, cb, ca);
      }

      // Head-Aim Gaze Ring & Alignment Tether when looking away from ship nose
      if (headAim.locked && (Math.abs(headAim.yaw) > 0.01 || Math.abs(headAim.pitch) > 0.01)) {
        const isBattle = flightMode === 'BATTLE';
        const gr = isBattle ? 1.0 : 0.28;
        const gg = isBattle ? 0.86 : 0.92;
        const gb = isBattle ? 0.24 : 1.0;

        // Tether from ship nose crosshair to center of gaze (0, 0)
        pushSeg(noseNDC.x, noseNDC.y, 0, 0, gr, gg, gb, 0.45);

        // Octagonal gaze ring at screen center
        const ringR = 6;
        const segs = 12;
        for (let k = 0; k < segs; k++) {
          const a1 = (k / segs) * Math.PI * 2;
          const a2 = ((k + 1) / segs) * Math.PI * 2;
          pushSeg(
            Math.cos(a1) * ringR * pxX, Math.sin(a1) * ringR * pxY,
            Math.cos(a2) * ringR * pxX, Math.sin(a2) * ringR * pxY,
            gr, gg, gb, 0.9
          );
        }
      }

      if (hc > 0) {
        gl.useProgram(this.lineProg);
        gl.uniformMatrix4fv(this.uLine.uTransform, false, IDENTITY_MAT4);
        gl.uniform1f(this.uLine.uDepthBias, 0.0);
        gl.bindVertexArray(this.dynLineVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynLineVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, lBuf.subarray(0, hc * 7));
        gl.drawArrays(gl.LINES, 0, hc);
      }
    }

    gl.bindVertexArray(null);
  }

  public dispose(): void {
    const gl = this.gl;
    this.shipCache.dispose();
    this.atlasCache.dispose();
    gl.deleteProgram(this.shipProg);
    gl.deleteProgram(this.lineProg);
    gl.deleteProgram(this.pointProg);
    gl.deleteProgram(this.planetProg);
    gl.deleteProgram(this.sunProg);
    gl.deleteVertexArray(this.quadVao);
    gl.deleteBuffer(this.quadVbo);
    gl.deleteVertexArray(this.dynLineVao);
    gl.deleteBuffer(this.dynLineVbo);
    gl.deleteVertexArray(this.dynPointVao);
    gl.deleteBuffer(this.dynPointVbo);
  }
}
