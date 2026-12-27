import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { SHIP_MODELS_3D, ShipModel3D } from '../data/shipModels3D';
import { Screen, ShipType, Vector3 } from '../types';
import { SHIP_VERT, SHIP_FRAG, LINE_VERT, LINE_FRAG, POINT_VERT, POINT_FRAG } from '../utils/webgl2/shaders';
import {
  ShipGeometryCache,
  SHIP_THRUSTER_CONES,
  STATION_BEACONS,
  findMainHullVertices,
  FLOATING_NORMAL_OFFSET,
} from '../utils/webgl2/shipGeometry';
import { ShipTextureAtlasCache } from '../utils/webgl2/shipSvgAtlas';
import { unit_vector } from '../utils/vector';

type RenderMode = 'LIT' | 'FLAT' | 'WIRE';

const SHIP_IDS = Object.keys(SHIP_MODELS_3D)
  .map(Number)
  .sort((a, b) => a - b);

const LIGHT_DIR: Vector3 = unit_vector({ x: 0.35, y: 0.55, z: -0.75 });
const NEAR_PLANE = 4.0;
const FAR_PLANE = 10000.0;

type IntMat3Cols = [Vector3, Vector3, Vector3];

const IDENTITY_COLS: IntMat3Cols = [
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 },
];

function isIdentityCols(cols: IntMat3Cols): boolean {
  return (
    cols[0].x === 1 && cols[0].y === 0 && cols[0].z === 0 &&
    cols[1].x === 0 && cols[1].y === 1 && cols[1].z === 0 &&
    cols[2].x === 0 && cols[2].y === 0 && cols[2].z === 1
  );
}

function applyAxisRot90(cols: IntMat3Cols, axis: 'X' | 'Y' | 'Z'): IntMat3Cols {
  const rotVec = (v: Vector3): Vector3 => {
    if (axis === 'X') return { x: v.x, y: -v.z, z: v.y };
    if (axis === 'Y') return { x: v.z, y: v.y, z: -v.x };
    return { x: -v.y, y: v.x, z: v.z };
  };
  return [rotVec(cols[0]), rotVec(cols[1]), rotVec(cols[2])];
}

function mulRotCols(a: [Vector3, Vector3, Vector3], b: IntMat3Cols): [Vector3, Vector3, Vector3] {
  const mulVec = (v: Vector3): Vector3 => ({
    x: a[0].x * v.x + a[1].x * v.y + a[2].x * v.z,
    y: a[0].y * v.x + a[1].y * v.y + a[2].y * v.z,
    z: a[0].z * v.x + a[1].z * v.y + a[2].z * v.z,
  });
  return [mulVec(b[0]), mulVec(b[1]), mulVec(b[2])];
}

function formatRot90Mapping(cols: IntMat3Cols): string {
  const rowExpr = (comp: 'x' | 'y' | 'z'): string => {
    const coeffs: [number, string][] = [
      [cols[0][comp], 'x'],
      [cols[1][comp], 'y'],
      [cols[2][comp], 'z'],
    ];
    for (const [c, name] of coeffs) {
      if (c === 1) return name;
      if (c === -1) return `-${name}`;
    }
    return '0';
  };
  return `(${rowExpr('x')},${rowExpr('y')},${rowExpr('z')})`;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader error: ${log}`);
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
    throw new Error(`Program link error: ${log}`);
  }
  return prog;
}

// Compute 3x3 rotation matrix columns [col0, col1, col2] for orbit yaw (Y) & pitch (X)
function buildOrbitRotCols(yaw: number, pitch: number): [Vector3, Vector3, Vector3] {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  // R = Rx(pitch) * Ry(yaw)
  // Ry(yaw) columns: (cy, 0, -sy), (0, 1, 0), (sy, 0, cy)
  // Rx(pitch) applied to each column: (x, y*cp - z*sp, y*sp + z*cp)
  return [
    { x: cy, y: sy * sp, z: -sy * cp },
    { x: 0, y: cp, z: sp },
    { x: sy, y: -cy * sp, z: cy * cp },
  ];
}

function buildProjection(w: number, h: number, fov: number): Float32Array {
  const sx = (2 * fov) / w;
  const sy = (2 * fov) / h;
  const A = (FAR_PLANE + NEAR_PLANE) / (FAR_PLANE - NEAR_PLANE);
  const B = -(2 * FAR_PLANE * NEAR_PLANE) / (FAR_PLANE - NEAR_PLANE);
  return new Float32Array([
    sx, 0, 0, 0,
    0, sy, 0, 0,
    0, 0, A, 1,
    0, 0, B, 0,
  ]);
}

function buildModelViewProj(
  proj: Float32Array,
  cols: [Vector3, Vector3, Vector3],
  dist: number
): Float32Array {
  const m = [
    cols[0].x, cols[0].y, cols[0].z, 0,
    cols[1].x, cols[1].y, cols[1].z, 0,
    cols[2].x, cols[2].y, cols[2].z, 0,
    0, 0, dist, 1,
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

function computeModelRadius(model: ShipModel3D): number {
  let maxR = 20;
  for (const pt of model.points) {
    const r = Math.hypot(pt[0], pt[1], pt[2]);
    if (r > maxR) maxR = r;
  }
  return maxR;
}

function getFaceOutwardNormal(model: ShipModel3D, faceIdx: number): [number, number, number] {
  const face = model.faces[faceIdx];
  const len = Math.hypot(face.nx, face.ny, face.nz);
  if (len > 1e-5) return [face.nx / len, face.ny / len, face.nz / len];
  if (face.pts.length >= 3) {
    const a = model.points[face.pts[0]];
    const b = model.points[face.pts[1]];
    const c = model.points[face.pts[2]];
    if (a && b && c) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl > 1e-5) return [nx / nl, ny / nl, nz / nl];
    }
  }
  return [0, 1, 0];
}

// Möller–Trumbore ray-triangle intersection (ray origin = (0,0,0), direction = dir)
function intersectRayTriangle(
  dir: Vector3,
  v0: Vector3,
  v1: Vector3,
  v2: Vector3
): number | null {
  const EPS = 1e-6;
  const e1x = v1.x - v0.x, e1y = v1.y - v0.y, e1z = v1.z - v0.z;
  const e2x = v2.x - v0.x, e2y = v2.y - v0.y, e2z = v2.z - v0.z;

  const px = dir.y * e2z - dir.z * e2y;
  const py = dir.z * e2x - dir.x * e2z;
  const pz = dir.x * e2y - dir.y * e2x;

  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < EPS) return null;

  const invDet = 1 / det;
  // T = origin - v0 = -v0
  const tx = -v0.x, ty = -v0.y, tz = -v0.z;
  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < -1e-4 || u > 1 + 1e-4) return null;

  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dir.x * qx + dir.y * qy + dir.z * qz) * invDet;
  if (v < -1e-4 || u + v > 1 + 1e-4) return null;

  const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  return t > NEAR_PLANE ? t : null;
}

export const ModelViewer = () => {
  const { setScreen, previousScreen, settings } = useGame();
  const [shipId, setShipId] = useState<number>(ShipType.COBRA3);
  const [renderMode, setRenderMode] = useState<RenderMode>('LIT');
  const [showDecals, setShowDecals] = useState<boolean>(true);
  const [showFwdArrow, setShowFwdArrow] = useState<boolean>(true);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [rot90Cols, setRot90Cols] = useState<IntMat3Cols>(IDENTITY_COLS);
  const [rotSteps, setRotSteps] = useState<string[]>([]);
  const [rotCopied, setRotCopied] = useState<boolean>(false);
  const [selectedFaceIdx, setSelectedFaceIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Orbit camera state stored in refs for 60fps interaction without React re-renders
  // Default: hero 3-quarter front view from slightly above (+Z nose faces toward camera)
  const orbitRef = useRef({
    yaw: Math.PI - 0.55,
    pitch: -0.36,
    zoom: 1.0,
    dragging: false,
    movedPx: 0,
    lastX: 0,
    lastY: 0,
  });

  const shipIdRef = useRef(shipId);
  const renderModeRef = useRef(renderMode);
  const showDecalsRef = useRef(showDecals);
  const showFwdArrowRef = useRef(showFwdArrow);
  const autoSpinRef = useRef(autoSpin);
  const rot90ColsRef = useRef(rot90Cols);
  const selectedFaceRef = useRef(selectedFaceIdx);

  useEffect(() => { shipIdRef.current = shipId; }, [shipId]);
  useEffect(() => { renderModeRef.current = renderMode; }, [renderMode]);
  useEffect(() => { showDecalsRef.current = showDecals; }, [showDecals]);
  useEffect(() => { showFwdArrowRef.current = showFwdArrow; }, [showFwdArrow]);
  useEffect(() => { autoSpinRef.current = autoSpin; }, [autoSpin]);
  useEffect(() => { rot90ColsRef.current = rot90Cols; }, [rot90Cols]);
  useEffect(() => { selectedFaceRef.current = selectedFaceIdx; }, [selectedFaceIdx]);

  const model = SHIP_MODELS_3D[shipId];
  const hullVerts = useMemo(() => findMainHullVertices(model), [model]);

  const closeViewer = useCallback(() => {
    const target =
      previousScreen !== Screen.MODEL_VIEWER ? previousScreen : Screen.CMDR_STATUS;
    setScreen(target);
  }, [previousScreen, setScreen]);

  const stepShip = useCallback((delta: number) => {
    setShipId(prev => {
      const idx = SHIP_IDS.indexOf(prev);
      const nextIdx = (idx + delta + SHIP_IDS.length) % SHIP_IDS.length;
      return SHIP_IDS[nextIdx];
    });
    setSelectedFaceIdx(null);
    setCopied(false);
    setRot90Cols(IDENTITY_COLS);
    setRotSteps([]);
    setRotCopied(false);
    orbitRef.current.yaw = Math.PI - 0.55;
    orbitRef.current.pitch = -0.36;
    orbitRef.current.zoom = 1.0;
  }, []);

  const rotateModel90 = useCallback((axis: 'X' | 'Y' | 'Z') => {
    const next = applyAxisRot90(rot90ColsRef.current, axis);
    rot90ColsRef.current = next;
    setRot90Cols(next);
    if (isIdentityCols(next)) {
      setRotSteps([]);
    } else {
      setRotSteps(s => [...s, `${axis}+90`]);
    }
    setRotCopied(false);
  }, []);

  const resetModelRot90 = useCallback(() => {
    setRot90Cols(IDENTITY_COLS);
    setRotSteps([]);
    setRotCopied(false);
  }, []);

  const stepFace = useCallback((delta: number) => {
    const total = SHIP_MODELS_3D[shipIdRef.current].faces.length;
    if (total === 0) return;
    setSelectedFaceIdx(prev => {
      if (prev === null) return delta > 0 ? 0 : total - 1;
      return (prev + delta + total) % total;
    });
    setCopied(false);
  }, []);

  const cycleRenderMode = useCallback(() => {
    setRenderMode(prev => (prev === 'FLAT' ? 'LIT' : prev === 'LIT' ? 'WIRE' : 'FLAT'));
  }, []);

  // Keyboard navigation inside Model Viewer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeViewer();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepShip(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepShip(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        stepFace(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        stepFace(1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        orbitRef.current.zoom = Math.max(0.35, orbitRef.current.zoom * 0.85);
      } else if (e.key === '-') {
        e.preventDefault();
        orbitRef.current.zoom = Math.min(3.0, orbitRef.current.zoom * 1.18);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeViewer, stepShip, stepFace]);

  // 3D Ray-pick surface at click position
  const pickSurfaceAt = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;

      const curModel = SHIP_MODELS_3D[shipIdRef.current];
      const curHullVerts = findMainHullVertices(curModel);
      const radius = computeModelRadius(curModel);
      const dist = Math.max(90, radius * 2.75) * orbitRef.current.zoom;
      const orbitCols = buildOrbitRotCols(orbitRef.current.yaw, orbitRef.current.pitch);
      const cols = mulRotCols(orbitCols, rot90ColsRef.current);

      const fov = Math.min(rect.width, rect.height) * 1.05;
      const sx = (2 * fov) / rect.width;
      const sy = (2 * fov) / rect.height;
      const rayDir = unit_vector({ x: ndcX / sx, y: ndcY / sy, z: 1.0 });

      const doubleSided = shipIdRef.current === ShipType.ALLOY;

      let bestFaceIdx: number | null = null;
      let bestScore = Infinity;

      const xform = (px: number, py: number, pz: number): Vector3 => ({
        x: px * cols[0].x + py * cols[1].x + pz * cols[2].x,
        y: px * cols[0].y + py * cols[1].y + pz * cols[2].y,
        z: px * cols[0].z + py * cols[1].z + pz * cols[2].z + dist,
      });

      for (let i = 0; i < curModel.faces.length; i++) {
        const face = curModel.faces[i];
        if (face.pts.length < 3) continue;

        const isFloating = !curHullVerts.has(face.pts[0]);
        const [nx, ny, nz] = getFaceOutwardNormal(curModel, i);
        const ox = isFloating ? nx * FLOATING_NORMAL_OFFSET : 0;
        const oy = isFloating ? ny * FLOATING_NORMAL_OFFSET : 0;
        const oz = isFloating ? nz * FLOATING_NORMAL_OFFSET : 0;

        const p0Raw = curModel.points[face.pts[0]];
        if (!p0Raw) continue;
        const v0 = xform(p0Raw[0] + ox, p0Raw[1] + oy, p0Raw[2] + oz);

        for (let k = 1; k < face.pts.length - 1; k++) {
          const p1Raw = curModel.points[face.pts[k]];
          const p2Raw = curModel.points[face.pts[k + 1]];
          if (!p1Raw || !p2Raw) continue;

          const v1 = xform(p1Raw[0] + ox, p1Raw[1] + oy, p1Raw[2] + oz);
          const v2 = xform(p2Raw[0] + ox, p2Raw[1] + oy, p2Raw[2] + oz);

          // Match WebGL gl.frontFace(gl.CW) culling check in NDC screen space
          if (!doubleSided && v0.z > 1 && v1.z > 1 && v2.z > 1) {
            const x0 = (v0.x * sx) / v0.z, y0 = (v0.y * sy) / v0.z;
            const x1 = (v1.x * sx) / v1.z, y1 = (v1.y * sy) / v1.z;
            const x2 = (v2.x * sx) / v2.z, y2 = (v2.y * sy) / v2.z;
            const signedArea2 = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
            // Positive = CCW (backface), negative = CW (frontface)
            if (signedArea2 > 0) continue;
          }

          const hitT = intersectRayTriangle(rayDir, v0, v1, v2);
          if (hitT !== null) {
            // Floating n-gons always win coplanar ties against the hull
            const score = hitT - (isFloating ? 1.5 : 0);
            if (score < bestScore) {
              bestScore = score;
              bestFaceIdx = i;
            }
          }
        }
      }

      setSelectedFaceIdx(bestFaceIdx);
      setCopied(false);
    },
    []
  );

  // WebGL2 Render Loop at native post-scale screen resolution
  const antiAliasEnabled = settings.antiAlias === 1;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext('webgl2', {
      antialias: antiAliasEnabled,
      alpha: false,
      depth: true,
      powerPreference: 'default',
    });
    if (!gl) return;

    const shipProg = createProgram(gl, SHIP_VERT, SHIP_FRAG);
    const lineProg = createProgram(gl, LINE_VERT, LINE_FRAG);
    const pointProg = createProgram(gl, POINT_VERT, POINT_FRAG);
    const cache = new ShipGeometryCache(gl);
    const atlasCache = new ShipTextureAtlasCache(gl);

    const uShip = {
      uProj: gl.getUniformLocation(shipProg, 'uProj'),
      uModelRot: gl.getUniformLocation(shipProg, 'uModelRot'),
      uModelPos: gl.getUniformLocation(shipProg, 'uModelPos'),
      uLightDir: gl.getUniformLocation(shipProg, 'uLightDir'),
      uDepthOnly: gl.getUniformLocation(shipProg, 'uDepthOnly'),
      uFlatMode: gl.getUniformLocation(shipProg, 'uFlatMode'),
      uTime: gl.getUniformLocation(shipProg, 'uTime'),
      uAtlas: gl.getUniformLocation(shipProg, 'uAtlas'),
      uAtlasMask: gl.getUniformLocation(shipProg, 'uAtlasMask'),
      uUseAtlas: gl.getUniformLocation(shipProg, 'uUseAtlas'),
      uCloakAlpha: gl.getUniformLocation(shipProg, 'uCloakAlpha'),
    };
    const uLine = {
      uTransform: gl.getUniformLocation(lineProg, 'uTransform'),
      uDepthBias: gl.getUniformLocation(lineProg, 'uDepthBias'),
    };
    const uPoint = {
      uProj: gl.getUniformLocation(pointProg, 'uProj'),
      uPixelRatio: gl.getUniformLocation(pointProg, 'uPixelRatio'),
      uSoftGlow: gl.getUniformLocation(pointProg, 'uSoftGlow'),
    };

    // Dynamic highlight VAO for selected surface fill + outline (x,y,z, r,g,b,a)
    const hlVao = gl.createVertexArray()!;
    gl.bindVertexArray(hlVao);
    const hlVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, hlVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 256 * 7 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 7 * 4, 3 * 4);

    // Dynamic glare VAO for thruster lamp-post halos & blinking station beacons (x,y,z, r,g,b,a, size)
    const glareVao = gl.createVertexArray()!;
    gl.bindVertexArray(glareVao);
    const glareVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, glareVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 64 * 8 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 8 * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 8 * 4, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 8 * 4, 7 * 4);
    gl.bindVertexArray(null);

    const hlBuf = new Float32Array(256 * 7);
    const glareBuf = new Float32Array(64 * 8);

    let backingW = 375;
    let backingH = 260;

    const syncSize = () => {
      const logicalW = Math.max(1, container.clientWidth || 375);
      const logicalH = Math.max(1, container.clientHeight || 240);
      let targetW: number;
      let targetH: number;
      if (antiAliasEnabled) {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        targetW = Math.max(1, Math.min(4096, Math.round((rect.width || logicalW) * dpr)));
        targetH = Math.max(1, Math.min(4096, Math.round((rect.height || logicalH) * dpr)));
      } else {
        // Authentic chunky 2x retro pixel scale when Anti-Alias is OFF
        targetW = Math.max(1, Math.round(logicalW * 0.5));
        targetH = Math.max(1, Math.round(logicalH * 0.5));
      }
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      backingW = targetW;
      backingH = targetH;
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);
    window.addEventListener('resize', syncSize);

    let animId = 0;
    let lastMs = performance.now();

    const render = (nowMs: number) => {
      animId = requestAnimationFrame(render);
      const dtSec = Math.min(0.1, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      if (autoSpinRef.current && !orbitRef.current.dragging) {
        orbitRef.current.yaw += dtSec * 0.75;
      }

      syncSize();
      gl.viewport(0, 0, backingW, backingH);
      gl.clearColor(0.03, 0.04, 0.06, 1.0);
      gl.clearDepth(1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const curId = shipIdRef.current;
      const curModel = SHIP_MODELS_3D[curId];
      const mesh = cache.get(curId);
      if (!curModel || !mesh) return;

      const radius = computeModelRadius(curModel);
      const dist = Math.max(90, radius * 2.75) * orbitRef.current.zoom;
      const orbitCols = buildOrbitRotCols(orbitRef.current.yaw, orbitRef.current.pitch);
      const cols = mulRotCols(orbitCols, rot90ColsRef.current);
      const fov = Math.min(backingW, backingH) * 1.05;
      const proj = buildProjection(backingW, backingH, fov);
      const mvp = buildModelViewProj(proj, cols, dist);
      const worldMvp = buildModelViewProj(proj, orbitCols, dist);

      const rotMat3 = new Float32Array([
        cols[0].x, cols[0].y, cols[0].z,
        cols[1].x, cols[1].y, cols[1].z,
        cols[2].x, cols[2].y, cols[2].z,
      ]);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND);
      gl.frontFace(gl.CW);
      gl.cullFace(gl.BACK);
      if (mesh.doubleSided) gl.disable(gl.CULL_FACE);
      else gl.enable(gl.CULL_FACE);

      const mode = renderModeRef.current;

      if (mode === 'WIRE') {
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.5, 2.0);
        gl.useProgram(shipProg);
        gl.uniformMatrix4fv(uShip.uProj, false, proj);
        gl.uniformMatrix3fv(uShip.uModelRot, false, rotMat3);
        gl.uniform3f(uShip.uModelPos, 0, 0, dist);
        gl.uniform3f(uShip.uLightDir, LIGHT_DIR.x, LIGHT_DIR.y, LIGHT_DIR.z);
        gl.uniform1i(uShip.uDepthOnly, 1);
        gl.uniform1i(uShip.uFlatMode, 0);
        gl.uniform1f(uShip.uCloakAlpha, 1.0);
        gl.bindVertexArray(mesh.solidVao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.solidVertexCount);
        gl.disable(gl.POLYGON_OFFSET_FILL);

        gl.useProgram(lineProg);
        gl.uniformMatrix4fv(uLine.uTransform, false, mvp);
        gl.uniform1f(uLine.uDepthBias, 0.00015);
        gl.bindVertexArray(mesh.wireVao);
        gl.drawArrays(gl.LINES, 0, mesh.wireVertexCount);
      } else {
        const atlas = atlasCache.get(curId);
        const curListIdx = SHIP_IDS.indexOf(curId);
        if (curListIdx >= 0) {
          atlasCache.prefetch(SHIP_IDS[(curListIdx + 1) % SHIP_IDS.length]);
          atlasCache.prefetch(SHIP_IDS[(curListIdx - 1 + SHIP_IDS.length) % SHIP_IDS.length]);
        }
        gl.useProgram(shipProg);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, atlas.texture);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, atlas.maskTexture);
        gl.uniformMatrix4fv(uShip.uProj, false, proj);
        gl.uniformMatrix3fv(uShip.uModelRot, false, rotMat3);
        gl.uniform3f(uShip.uModelPos, 0, 0, dist);
        gl.uniform3f(uShip.uLightDir, LIGHT_DIR.x, LIGHT_DIR.y, LIGHT_DIR.z);
        gl.uniform1i(uShip.uDepthOnly, 0);
        gl.uniform1i(uShip.uFlatMode, mode === 'FLAT' ? 1 : 0);
        gl.uniform1f(uShip.uTime, nowMs * 0.001);
        gl.uniform1i(uShip.uAtlas, 0);
        gl.uniform1i(uShip.uAtlasMask, 1);
        gl.uniform1i(uShip.uUseAtlas, showDecalsRef.current && atlas.ready ? 1 : 0);
        gl.uniform1f(uShip.uCloakAlpha, 1.0);
        gl.bindVertexArray(mesh.solidVao);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.solidVertexCount);

        if (mesh.floatingVao && mesh.floatingVertexCount > 0) {
          gl.enable(gl.POLYGON_OFFSET_FILL);
          gl.polygonOffset(-2.0, -4.0);
          gl.bindVertexArray(mesh.floatingVao);
          gl.drawArrays(gl.TRIANGLES, 0, mesh.floatingVertexCount);
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }

        if (mesh.detailLineVao && mesh.detailLineVertexCount > 0) {
          gl.useProgram(lineProg);
          gl.uniformMatrix4fv(uLine.uTransform, false, mvp);
          gl.uniform1f(uLine.uDepthBias, 0.00015);
          gl.bindVertexArray(mesh.detailLineVao);
          gl.drawArrays(gl.LINES, 0, mesh.detailLineVertexCount);
        }

        // Depth-tested additive lamp-post glare for thrusters & blinking station beacons
        const timeSec = nowMs * 0.001;
        const maxGlarePx = Math.min(backingW, backingH) * 0.45;
        let gc = 0;

        const pushHexGlare = (
          x: number, y: number, z: number,
          hex: string, a: number, sizePx: number
        ) => {
          if (z <= NEAR_PLANE || gc >= 64) return;
          const o = gc * 8;
          glareBuf[o] = x;
          glareBuf[o + 1] = y;
          glareBuf[o + 2] = z;
          glareBuf[o + 3] = parseInt(hex.slice(1, 3), 16) / 255;
          glareBuf[o + 4] = parseInt(hex.slice(3, 5), 16) / 255;
          glareBuf[o + 5] = parseInt(hex.slice(5, 7), 16) / 255;
          glareBuf[o + 6] = a;
          glareBuf[o + 7] = sizePx;
          gc++;
        };

        const cones = SHIP_THRUSTER_CONES[curId];
        if (cones) {
          for (let ci = 0; ci < cones.length; ci++) {
            const c = cones[ci];
            const wdx = c.dx * cols[0].x + c.dy * cols[1].x + c.dz * cols[2].x;
            const wdy = c.dx * cols[0].y + c.dy * cols[1].y + c.dz * cols[2].y;
            const wdz = c.dx * cols[0].z + c.dy * cols[1].z + c.dz * cols[2].z;
            const mx = c.cx + c.dx * (c.bellLen + c.plumeLen * 0.28);
            const my = c.cy + c.dy * (c.bellLen + c.plumeLen * 0.28);
            const mz = c.cz + c.dz * (c.bellLen + c.plumeLen * 0.28);
            const wx = mx * cols[0].x + my * cols[1].x + mz * cols[2].x;
            const wy = mx * cols[0].y + my * cols[1].y + mz * cols[2].y;
            const wz = mx * cols[0].z + my * cols[1].z + mz * cols[2].z + dist;
            const distCam = Math.hypot(wx, wy, wz);
            const dirLen = Math.hypot(wdx, wdy, wdz) || 1;
            const facing = distCam > 1e-3 ? (-wx * wdx - wy * wdy - wz * wdz) / (distCam * dirLen) : 0;
            const vis = Math.max(0, Math.min(1, (facing + 0.25) / 0.55));
            if (vis > 0.02 && wz > NEAR_PLANE) {
              const flick = 0.84 + 0.14 * Math.sin(timeSec * 29.0 + ci * 2.1) + 0.08 * Math.sin(timeSec * 43.0 - ci * 1.3);
              const sizePx = Math.max(8, Math.min(maxGlarePx, ((c.rx * 6.8 * fov) / wz) * flick));
              pushHexGlare(wx, wy, wz, c.flameColor, vis * (0.72 + 0.24 * flick), sizePx);
            }
          }
        }

        const beacons = STATION_BEACONS[curId];
        if (beacons) {
          for (let bi = 0; bi < beacons.length; bi++) {
            const b = beacons[bi];
            const phase = timeSec * b.rate * Math.PI * 2 + b.phase;
            const s = 0.5 + 0.5 * Math.sin(phase);
            let lum = 1.0;
            if (b.mode === 'BLINK') lum = s > 0.45 ? 1.0 : 0.14;
            else if (b.mode === 'STROBE') lum = Math.pow(s, 8.0) * 1.15 + 0.08;
            else lum = 0.25 + 0.75 * s;

            const wx = b.x * cols[0].x + b.y * cols[1].x + b.z * cols[2].x;
            const wy = b.x * cols[0].y + b.y * cols[1].y + b.z * cols[2].y;
            const wz = b.x * cols[0].z + b.y * cols[1].z + b.z * cols[2].z + dist;
            if (wz > NEAR_PLANE) {
              const sizePx = Math.max(6, Math.min(maxGlarePx * 0.6, ((b.size * 4.2 * (0.7 + 0.45 * lum)) * fov) / wz));
              pushHexGlare(wx, wy, wz, b.color, Math.min(1.0, lum), sizePx);
            }
          }
        }

        if (gc > 0) {
          gl.enable(gl.DEPTH_TEST);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          gl.depthMask(false);
          gl.useProgram(pointProg);
          gl.uniformMatrix4fv(uPoint.uProj, false, proj);
          gl.uniform1f(uPoint.uPixelRatio, 1.0);
          gl.uniform1i(uPoint.uSoftGlow, 2);
          gl.bindVertexArray(glareVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, glareVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, glareBuf.subarray(0, gc * 8));
          gl.drawArrays(gl.POINTS, 0, gc);
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      }

      // Highlight selected surface (pulsing cyan tint + crisp bright yellow perimeter outline)
      const selIdx = selectedFaceRef.current;
      if (selIdx !== null && selIdx >= 0 && selIdx < curModel.faces.length) {
        const face = curModel.faces[selIdx];
        const curHull = findMainHullVertices(curModel);
        const isFloating =
          face.pts.length >= 3
            ? !curHull.has(face.pts[0])
            : face.pts.length === 2 && !curHull.has(face.pts[0]) && !curHull.has(face.pts[1]);
        const [nx, ny, nz] = getFaceOutwardNormal(curModel, selIdx);
        const lift = isFloating ? FLOATING_NORMAL_OFFSET + 0.25 : 0.25;
        const ox = nx * lift;
        const oy = ny * lift;
        const oz = nz * lift;

        const pulse = 0.22 + 0.16 * Math.sin(nowMs * 0.008);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);
        gl.useProgram(lineProg);
        gl.uniformMatrix4fv(uLine.uTransform, false, mvp);
        gl.bindVertexArray(hlVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, hlVbo);

        // Translucent fill overlay for polygons
        if (face.pts.length >= 3) {
          let tc = 0;
          const p0 = curModel.points[face.pts[0]];
          for (let k = 1; k < face.pts.length - 1; k++) {
            const p1 = curModel.points[face.pts[k]];
            const p2 = curModel.points[face.pts[k + 1]];
            if (!p0 || !p1 || !p2) continue;
            const ptsTri = [p0, p1, p2];
            for (const p of ptsTri) {
              const o = tc * 7;
              hlBuf[o] = p[0] + ox;
              hlBuf[o + 1] = p[1] + oy;
              hlBuf[o + 2] = p[2] + oz;
              hlBuf[o + 3] = 0.0;
              hlBuf[o + 4] = 1.0;
              hlBuf[o + 5] = 1.0;
              hlBuf[o + 6] = pulse;
              tc++;
            }
          }
          if (tc > 0) {
            gl.uniform1f(uLine.uDepthBias, 0.0008);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, hlBuf.subarray(0, tc * 7));
            gl.drawArrays(gl.TRIANGLES, 0, tc);
          }
        }

        // Bright yellow perimeter outline (always visible, even if facing away!)
        if (face.pts.length >= 2) {
          let lc = 0;
          const n = face.pts.length;
          const edgeCount = n === 2 ? 1 : n;
          for (let k = 0; k < edgeCount; k++) {
            const pa = curModel.points[face.pts[k]];
            const pb = curModel.points[face.pts[(k + 1) % n]];
            if (!pa || !pb) continue;
            const o = lc * 7;
            hlBuf[o] = pa[0] + ox;
            hlBuf[o + 1] = pa[1] + oy;
            hlBuf[o + 2] = pa[2] + oz;
            hlBuf[o + 3] = 1.0;
            hlBuf[o + 4] = 1.0;
            hlBuf[o + 5] = 0.1;
            hlBuf[o + 6] = 1.0;
            hlBuf[o + 7] = pb[0] + ox;
            hlBuf[o + 8] = pb[1] + oy;
            hlBuf[o + 9] = pb[2] + oz;
            hlBuf[o + 10] = 1.0;
            hlBuf[o + 11] = 1.0;
            hlBuf[o + 12] = 0.1;
            hlBuf[o + 13] = 1.0;
            lc += 2;
          }
          if (lc > 0) {
            gl.disable(gl.DEPTH_TEST);
            gl.uniform1f(uLine.uDepthBias, 0.0);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, hlBuf.subarray(0, lc * 7));
            gl.drawArrays(gl.LINES, 0, lc);
          }
        }
      }

      // 3D Forward (+Z Cobra nose) & Up (+Y Cobra dorsal) reference arrows in world frame
      if (showFwdArrowRef.current) {
        const zStart = radius * 0.42;
        const zEnd = radius * 1.42;
        const headLen = radius * 0.24;
        const headRad = radius * 0.12;
        const yEnd = radius * 0.92;
        const yHead = radius * 0.14;
        const yRad = radius * 0.07;

        let ac = 0;
        const pushSeg = (
          ax: number, ay: number, az: number,
          bx: number, by: number, bz: number,
          r: number, g: number, b: number, a: number
        ) => {
          const o = ac * 7;
          hlBuf[o] = ax; hlBuf[o + 1] = ay; hlBuf[o + 2] = az;
          hlBuf[o + 3] = r; hlBuf[o + 4] = g; hlBuf[o + 5] = b; hlBuf[o + 6] = a;
          hlBuf[o + 7] = bx; hlBuf[o + 8] = by; hlBuf[o + 9] = bz;
          hlBuf[o + 10] = r; hlBuf[o + 11] = g; hlBuf[o + 12] = b; hlBuf[o + 13] = a;
          ac += 2;
        };

        // Bright emerald-lime +Z FORWARD arrow (exact Cobra MkIII nose direction)
        pushSeg(0, 0, zStart, 0, 0, zEnd, 0.22, 1.0, 0.45, 0.95);
        pushSeg(0, 0, zEnd, headRad, 0, zEnd - headLen, 0.22, 1.0, 0.45, 1.0);
        pushSeg(0, 0, zEnd, -headRad, 0, zEnd - headLen, 0.22, 1.0, 0.45, 1.0);
        pushSeg(0, 0, zEnd, 0, headRad, zEnd - headLen, 0.22, 1.0, 0.45, 1.0);
        pushSeg(0, 0, zEnd, 0, -headRad, zEnd - headLen, 0.22, 1.0, 0.45, 1.0);
        // Subtle rear -Z tail axis guide
        pushSeg(0, 0, -radius * 0.45, 0, 0, -radius * 1.05, 0.22, 1.0, 0.45, 0.35);

        // Cyan +Y UP reference arrow (Cobra dorsal spine)
        pushSeg(0, radius * 0.35, 0, 0, yEnd, 0, 0.28, 0.85, 1.0, 0.72);
        pushSeg(0, yEnd, 0, yRad, yEnd - yHead, 0, 0.28, 0.85, 1.0, 0.85);
        pushSeg(0, yEnd, 0, -yRad, yEnd - yHead, 0, 0.28, 0.85, 1.0, 0.85);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.DEPTH_TEST);
        gl.useProgram(lineProg);
        gl.uniformMatrix4fv(uLine.uTransform, false, worldMvp);
        gl.uniform1f(uLine.uDepthBias, 0.0005);
        gl.bindVertexArray(hlVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, hlVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, hlBuf.subarray(0, ac * 7));
        gl.drawArrays(gl.LINES, 0, ac);
      }

      gl.bindVertexArray(null);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      window.removeEventListener('resize', syncSize);
      cache.dispose();
      atlasCache.dispose();
      gl.deleteProgram(shipProg);
      gl.deleteProgram(lineProg);
      gl.deleteProgram(pointProg);
      gl.deleteVertexArray(hlVao);
      gl.deleteBuffer(hlVbo);
      gl.deleteVertexArray(glareVao);
      gl.deleteBuffer(glareVbo);
    };
  }, [antiAliasEnabled]);

  // Pointer drag-to-orbit & click-to-select handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    orbitRef.current.dragging = true;
    orbitRef.current.movedPx = 0;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!orbitRef.current.dragging) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    orbitRef.current.movedPx += Math.hypot(dx, dy);

    // Drag right -> front of ship moves right; drag up -> front moves up
    orbitRef.current.yaw -= dx * 0.012;
    orbitRef.current.pitch = Math.max(
      -Math.PI * 0.48,
      Math.min(Math.PI * 0.48, orbitRef.current.pitch - dy * 0.012)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!orbitRef.current.dragging) return;
    orbitRef.current.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (orbitRef.current.movedPx < 6) {
      pickSurfaceAt(e.clientX, e.clientY);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    orbitRef.current.zoom = Math.max(0.32, Math.min(3.2, orbitRef.current.zoom * factor));
  };

  // Selected surface metadata & clipboard location string
  const selectedFace =
    selectedFaceIdx !== null && selectedFaceIdx < model.faces.length
      ? model.faces[selectedFaceIdx]
      : null;

  const selectedFaceKind = useMemo(() => {
    if (!selectedFace) return '';
    if (selectedFace.pts.length === 2) return 'LINE';
    return !hullVerts.has(selectedFace.pts[0]) ? 'FLOAT' : 'HULL';
  }, [selectedFace, hullVerts]);

  const locationString = useMemo(() => {
    if (selectedFaceIdx === null || !selectedFace) return '';
    const colLabel = selectedFace.colName
      ? `${selectedFace.colName} (${selectedFace.color})`
      : selectedFace.color;
    const matLabel = selectedFace.material || 'HULL';
    return `SHIP #${shipId} (${model.name}) | data/shipModels3D.ts -> SHIP_MODELS_3D[${shipId}].faces[${selectedFaceIdx}] | source/shipface.c.txt face #${selectedFaceIdx} | color: ${colLabel} | mat: ${matLabel} | pts: [${selectedFace.pts.join(',')}] | normal: (${selectedFace.nx},${selectedFace.ny},${selectedFace.nz}) | type: ${selectedFaceKind}`;
  }, [shipId, model.name, selectedFaceIdx, selectedFace, selectedFaceKind]);

  const rot90Mapping = useMemo(() => formatRot90Mapping(rot90Cols), [rot90Cols]);
  const hasRot90 = useMemo(() => !isIdentityCols(rot90Cols), [rot90Cols]);

  const copyTextToClipboard = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        onDone();
      } catch {
        // ignore
      }
    }
  };

  const handleCopyLocation = async () => {
    if (!locationString) return;
    await copyTextToClipboard(locationString, () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const handleCopyRot90 = async () => {
    const seq = rotSteps.length > 0 ? rotSteps.join(' -> ') : 'NONE';
    const text = `SHIP #${shipId} (${model.name}) | rot90: (x,y,z) -> ${rot90Mapping} | steps: [${seq}]`;
    await copyTextToClipboard(text, () => {
      setRotCopied(true);
      window.setTimeout(() => setRotCopied(false), 1600);
    });
  };

  return (
    <div className="w-full h-full bg-black text-green-400 font-mono uppercase flex flex-col select-none">
      {/* Top Ship Selector Bar (with extra right padding so 3-dots icon never overlaps) */}
      <div className="shrink-0 flex items-center justify-between border-b border-green-700 bg-zinc-950 px-1 py-0.5 pr-7 text-[18px] leading-none">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => stepShip(-1)}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
            aria-label="Previous ship"
          >
            &lt;
          </button>
          <span className="text-yellow-400 font-bold truncate">
            #{shipId} {model.name}
          </span>
          <button
            type="button"
            onClick={() => stepShip(1)}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
            aria-label="Next ship"
          >
            &gt;
          </button>
        </div>

        <button
          type="button"
          onClick={closeViewer}
          className="px-1.5 py-0.5 bg-red-950 border border-red-700 text-white hover:bg-red-800 font-bold text-[16px]"
        >
          BACK
        </button>
      </div>

      {/* Compact Control Strip */}
      <div className="shrink-0 flex items-center justify-between border-b border-green-900 bg-black px-1 py-0.5 text-[15px] leading-none gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cycleRenderMode}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-700 text-cyan-300 hover:bg-green-900 hover:text-white font-bold"
          >
            {renderMode}
          </button>
          <button
            type="button"
            onClick={() => setShowDecals(d => !d)}
            className={`px-1.5 py-0.5 border font-bold ${
              showDecals
                ? 'bg-cyan-950 border-cyan-400 text-cyan-200'
                : 'bg-zinc-900 border-green-800 text-green-500'
            }`}
          >
            SVG
          </button>
          <button
            type="button"
            onClick={() => setShowFwdArrow(f => !f)}
            className={`px-1.5 py-0.5 border font-bold ${
              showFwdArrow
                ? 'bg-emerald-950 border-emerald-400 text-emerald-300'
                : 'bg-zinc-900 border-green-800 text-green-500'
            }`}
          >
            FWD
          </button>
          <button
            type="button"
            onClick={() => setAutoSpin(s => !s)}
            className={`px-1.5 py-0.5 border font-bold ${
              autoSpin
                ? 'bg-green-900 border-green-400 text-white'
                : 'bg-zinc-900 border-green-800 text-green-500'
            }`}
          >
            SPIN
          </button>
          <button
            type="button"
            onClick={() => { orbitRef.current.zoom = Math.max(0.32, orbitRef.current.zoom * 0.82); }}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-400 hover:bg-green-900 font-bold"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => { orbitRef.current.zoom = Math.min(3.2, orbitRef.current.zoom * 1.2); }}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-400 hover:bg-green-900 font-bold"
            aria-label="Zoom out"
          >
            -
          </button>
        </div>

        <div className="flex items-center gap-1">
          <span className="text-green-600">F:</span>
          <button
            type="button"
            onClick={() => stepFace(-1)}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-400 hover:bg-green-900 font-bold"
          >
            &lt;
          </button>
          <button
            type="button"
            onClick={() => stepFace(1)}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-400 hover:bg-green-900 font-bold"
          >
            &gt;
          </button>
        </div>
      </div>

      {/* 90-Degree Axis Orientation Strip */}
      <div className="shrink-0 flex items-center justify-between border-b border-green-900 bg-zinc-950 px-1 py-0.5 text-[14px] leading-none gap-1">
        <div className="flex items-center gap-1">
          <span className="text-green-500">90°:</span>
          <button
            type="button"
            onClick={() => rotateModel90('X')}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-300 hover:bg-green-900 font-bold"
          >
            +X
          </button>
          <button
            type="button"
            onClick={() => rotateModel90('Y')}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-300 hover:bg-green-900 font-bold"
          >
            +Y
          </button>
          <button
            type="button"
            onClick={() => rotateModel90('Z')}
            className="px-1.5 py-0.5 bg-zinc-900 border border-green-800 text-yellow-300 hover:bg-green-900 font-bold"
          >
            +Z
          </button>
          {hasRot90 && (
            <button
              type="button"
              onClick={resetModelRot90}
              className="px-1 py-0.5 bg-zinc-900 border border-red-800 text-red-300 hover:bg-red-900 font-bold"
            >
              0°
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-cyan-300 truncate">{rot90Mapping}</span>
          <button
            type="button"
            onClick={handleCopyRot90}
            className={`px-1.5 py-0.5 border font-bold shrink-0 ${
              rotCopied
                ? 'bg-green-700 border-green-300 text-white'
                : hasRot90
                ? 'bg-zinc-900 border-yellow-500 text-yellow-300 hover:bg-yellow-900'
                : 'bg-zinc-900 border-green-800 text-green-500 hover:bg-green-900'
            }`}
          >
            {rotCopied ? 'OK!' : 'COPY'}
          </button>
        </div>
      </div>

      {/* 3D WebGL2 Ship Viewport */}
      <div ref={containerRef} className="flex-1 min-h-0 w-full relative overflow-hidden bg-black">
        <canvas
          key={antiAliasEnabled ? 'mv-aa' : 'mv-px'}
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`w-full h-full block touch-none cursor-grab active:cursor-grabbing ${
            antiAliasEnabled ? '' : 'pixelated'
          }`}
        />
        {showFwdArrow && (
          <div className="absolute top-1 left-1.5 pointer-events-none flex items-center gap-2 text-[13px] leading-none bg-black/65 px-1.5 py-0.5 border border-green-900/70">
            <span className="text-emerald-400 font-bold">→ FWD (+Z COBRA)</span>
            <span className="text-cyan-400 font-bold">↑ UP (+Y)</span>
          </div>
        )}
        {selectedFaceIdx === null && (
          <div className="absolute bottom-1 left-1 right-1 text-center pointer-events-none text-[14px] text-green-300/80 bg-black/60 py-0.5">
            DRAG TO ROTATE • CLICK SURFACE TO SELECT
          </div>
        )}
      </div>

      {/* Bottom Surface Inspector & Copy Location Panel */}
      <div className="shrink-0 border-t border-green-700 bg-zinc-950 px-1.5 py-1 flex flex-col gap-1">
        {selectedFace !== null && selectedFaceIdx !== null ? (
          <>
            <div className="flex items-center justify-between text-[17px] leading-none">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-block w-4 h-4 border border-white shrink-0"
                  style={{ backgroundColor: selectedFace.color }}
                />
                <span className="text-white font-bold shrink-0">
                  F{selectedFaceIdx}/{model.faces.length - 1}
                </span>
                <span className="text-yellow-300 font-bold truncate">
                  {selectedFace.colName ? selectedFace.colName.replace('GFX_COL_', '') : selectedFace.color}{' '}
                  <span className="text-green-300 text-[14px]">{selectedFace.color}</span>
                </span>
              </div>
              <span
                className={`px-1 border text-[14px] font-bold ${
                  selectedFaceKind === 'FLOAT'
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-950/60'
                    : selectedFaceKind === 'LINE'
                    ? 'border-purple-400 text-purple-300 bg-purple-950/60'
                    : 'border-green-600 text-green-300 bg-green-950/60'
                }`}
              >
                {selectedFaceKind}
              </span>
            </div>

            <div className="text-[14px] leading-none text-green-300 truncate">
              MAT:{selectedFace.material || 'HULL'} PTS:[{selectedFace.pts.join(',')}] N:({selectedFace.nx},{selectedFace.ny},{selectedFace.nz})
            </div>

            <button
              type="button"
              onClick={handleCopyLocation}
              className={`w-full py-1 border font-bold text-[17px] leading-none transition-colors ${
                copied
                  ? 'bg-green-700 border-green-300 text-white'
                  : 'bg-zinc-900 border-yellow-500 text-yellow-300 hover:bg-yellow-900 hover:text-white'
              }`}
            >
              {copied ? 'COPIED TO CLIPBOARD!' : 'COPY SURFACE LOCATION'}
            </button>
          </>
        ) : (
          <div className="flex items-center justify-between text-[16px] leading-tight py-1 text-green-500">
            <span>FACES: {model.faces.length}</span>
            <span className="text-yellow-400">TAP ANY SURFACE</span>
          </div>
        )}
      </div>
    </div>
  );
};
