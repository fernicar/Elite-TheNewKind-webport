// Procedural + Hand-Crafted Hero SVG Texture Atlas Generator & WebGL2 Cache
// Projects each ship's exact 3D polygons into a 1024x1024 4-quadrant SVG atlas
// (TOP 0..512,0..512 | BOTTOM 512..1024,0..512 | REAR 0..512,512..1024 | SIDE 512..1024,512..1024)
// and layers crisp vector panel seams, rivets, cockpit canopies, racing stripes,
// shark-mouth pirate graffiti, GalCop markings, station bay chevrons, and alien bio-veins.

import { SHIP_MODELS_3D, ShipFace3D, ShipModel3D } from '../../data/shipModels3D';
import { ShipType } from '../../types';
import {
  CORIOLIS_SHARED_SQUARE_LOCAL,
  CORIOLIS_SHARED_TRI_LOCAL,
  DODEC_PENT_RADIUS_LOCAL,
  DODEC_SHARED_PENT_LOCAL,
  ProjectionView,
  STATION_BAY_RECT_LOCAL,
  ShipBounds,
  computeFaceAtlasUVs,
  computeShipBounds,
  localQuadToSvgPx,
} from './shipProjection';
import { findMainHullVertices, has3dThrusterCones } from './shipGeometry';

interface ProjectedFaceInfo {
  idx: number;
  face: ShipFace3D;
  view: ProjectionView;
  pts: [number, number][]; // 1024x1024 SVG coords
  cx: number;
  cy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function shadeHex(hex: string, factor: number): string {
  const r = Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function fmtPts(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function insetPoly(pts: [number, number][], cx: number, cy: number, ratio: number): [number, number][] {
  return pts.map(([x, y]) => [cx + (x - cx) * ratio, cy + (y - cy) * ratio]);
}

function projectAllFaces(shipId: number, model: ShipModel3D, bounds: ShipBounds): ProjectedFaceInfo[] {
  const out: ProjectedFaceInfo[] = [];
  for (let i = 0; i < model.faces.length; i++) {
    const face = model.faces[i];
    if (face.pts.length < 3) continue;
    const { view, uvs } = computeFaceAtlasUVs(shipId, model, face, bounds);

    const pts: [number, number][] = [];
    let sx = 0, sy = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (let k = 0; k < face.pts.length; k++) {
      const [au, av] = uvs[k];
      const px = au * 1024;
      const py = av * 1024;
      pts.push([px, py]);
      sx += px;
      sy += py;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    if (pts.length < 3) continue;
    out.push({
      idx: i,
      face,
      view,
      pts,
      cx: sx / pts.length,
      cy: sy / pts.length,
      minX,
      maxX,
      minY,
      maxY,
    });
  }
  return out;
}

// ============================================================================
// BASE PROCEDURAL VECTOR PANELING (APPLIED TO EVERY PROJECTED FACE)
// ============================================================================
function renderBaseFaceSvg(
  shipId: number,
  pf: ProjectedFaceInfo,
  defs: string[],
  hullVerts: Set<number>
): string {
  const { idx, face, pts, cx, cy, minX, maxX, minY, maxY } = pf;
  const mat = face.material || 'HULL';
  const baseColor = face.color;
  const polyStr = fmtPts(pts);
  const w = Math.max(8, maxX - minX);
  const h = Math.max(8, maxY - minY);

  // Docking bay slot: pure abyssal black with crisp metallic rim frame
  if (mat === 'BAY') {
    const inner = insetPoly(pts, cx, cy, 0.84);
    return `
      <polygon points="${polyStr}" fill="#05070a" stroke="#f5b82e" stroke-width="4" stroke-linejoin="miter"/>
      <polygon points="${fmtPts(inner)}" fill="#000000" stroke="#1e2a38" stroke-width="2"/>
    `;
  }

  // Thruster flat patch: skip floating decals when real 3D cones exist, and render attached mounts as gunmetal
  if (mat === 'THRUSTER') {
    if (has3dThrusterCones(shipId)) {
      const isFloating = !hullVerts.has(face.pts[0]);
      if (isFloating) return '';
      return `<polygon points="${polyStr}" fill="#2e3642" stroke="#1b222c" stroke-width="2.5"/>`;
    }
    const gid = `tg_${shipId}_${idx}`;
    defs.push(`
      <radialGradient id="${gid}" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#fff4b8"/>
        <stop offset="45%" stop-color="${baseColor}"/>
        <stop offset="100%" stop-color="${shadeHex(baseColor, 0.35)}"/>
      </radialGradient>
    `);
    return `<polygon points="${polyStr}" fill="url(#${gid})" stroke="#2a1612" stroke-width="2.5"/>`;
  }

  // Rocky asteroid / boulder / mineral facet: strata, craters, gritty rock fracture lines
  if (mat === 'ROCK') {
    const gid = `rg_${shipId}_${idx}`;
    const clipId = `rc_${shipId}_${idx}`;
    defs.push(`
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${shadeHex(baseColor, 1.18)}"/>
        <stop offset="55%" stop-color="${baseColor}"/>
        <stop offset="100%" stop-color="${shadeHex(baseColor, 0.68)}"/>
      </linearGradient>
      <clipPath id="${clipId}"><polygon points="${polyStr}"/></clipPath>
    `);
    // Deterministic seeded craters & mineral fracture veins per face
    const s1 = ((idx * 73 + shipId * 19) % 100) / 100;
    const s2 = ((idx * 41 + shipId * 37) % 100) / 100;
    const r1 = Math.min(w, h) * (0.12 + s1 * 0.12);
    const r2 = Math.min(w, h) * (0.08 + s2 * 0.09);
    const c1x = cx + (s1 - 0.5) * w * 0.38;
    const c1y = cy + (s2 - 0.5) * h * 0.38;
    const c2x = cx - (s2 - 0.5) * w * 0.35;
    const c2y = cy + (s1 - 0.5) * h * 0.32;
    const dark = shadeHex(baseColor, 0.52);
    const light = shadeHex(baseColor, 1.32);

    return `
      <g clip-path="url(#${clipId})">
        <polygon points="${polyStr}" fill="url(#${gid})" stroke="${dark}" stroke-width="3"/>
        <path d="M ${minX.toFixed(1)} ${(cy - h * 0.18).toFixed(1)} L ${cx.toFixed(1)} ${(cy + h * 0.05).toFixed(1)} L ${maxX.toFixed(1)} ${(cy - h * 0.08).toFixed(1)}" fill="none" stroke="${dark}" stroke-width="2.2" opacity="0.65"/>
        <path d="M ${(cx - w * 0.15).toFixed(1)} ${minY.toFixed(1)} L ${(cx + w * 0.08).toFixed(1)} ${cy.toFixed(1)} L ${(cx - w * 0.1).toFixed(1)} ${maxY.toFixed(1)}" fill="none" stroke="${light}" stroke-width="1.6" opacity="0.4"/>
        <circle cx="${c1x.toFixed(1)}" cy="${c1y.toFixed(1)}" r="${r1.toFixed(1)}" fill="${dark}" opacity="0.55" stroke="${light}" stroke-width="1.6"/>
        <circle cx="${c2x.toFixed(1)}" cy="${c2y.toFixed(1)}" r="${r2.toFixed(1)}" fill="${dark}" opacity="0.48" stroke="${light}" stroke-width="1.2"/>
      </g>
    `;
  }

  // Glossy canopy glass / crystal facet: specular diagonal glare + canopy frame mullions
  if (mat === 'GLASS') {
    const gid = `gg_${shipId}_${idx}`;
    const clipId = `gc_${shipId}_${idx}`;
    defs.push(`
      <linearGradient id="${gid}" x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stop-color="${shadeHex(baseColor, 1.38)}"/>
        <stop offset="45%" stop-color="${baseColor}"/>
        <stop offset="100%" stop-color="${shadeHex(baseColor, 0.48)}"/>
      </linearGradient>
      <clipPath id="${clipId}"><polygon points="${polyStr}"/></clipPath>
    `);
    const inner = insetPoly(pts, cx, cy, 0.86);
    return `
      <polygon points="${polyStr}" fill="url(#${gid})" stroke="#131c28" stroke-width="4"/>
      <g clip-path="url(#${clipId})">
        <line x1="${(minX + w * 0.15).toFixed(1)}" y1="${minY.toFixed(1)}" x2="${(minX + w * 0.45).toFixed(1)}" y2="${maxY.toFixed(1)}" stroke="#ffffff" stroke-width="${Math.max(4, w * 0.08).toFixed(1)}" opacity="0.32"/>
        <line x1="${(minX + w * 0.32).toFixed(1)}" y1="${minY.toFixed(1)}" x2="${(minX + w * 0.56).toFixed(1)}" y2="${maxY.toFixed(1)}" stroke="#ffffff" stroke-width="${Math.max(2, w * 0.03).toFixed(1)}" opacity="0.45"/>
        <polygon points="${fmtPts(inner)}" fill="none" stroke="#182230" stroke-width="2.5" opacity="0.8"/>
        <line x1="${cx.toFixed(1)}" y1="${minY.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${maxY.toFixed(1)}" stroke="#16202e" stroke-width="2.8" opacity="0.85"/>
      </g>
    `;
  }

  // Metallic Spacecraft Hull Panel: directional alloy gradient + recessed seam + structural panel grid + rivets
  const gid = `hg_${shipId}_${idx}`;
  const clipId = `hc_${shipId}_${idx}`;
  const light = shadeHex(baseColor, 1.18);
  const dark = shadeHex(baseColor, 0.72);
  const seam = shadeHex(baseColor, 0.42);
  const hiEdge = shadeHex(baseColor, 1.38);

  defs.push(`
    <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="55%" stop-color="${baseColor}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <clipPath id="${clipId}"><polygon points="${polyStr}"/></clipPath>
  `);

  const inner1 = insetPoly(pts, cx, cy, 0.90);
  const inner2 = insetPoly(pts, cx, cy, 0.62);

  // Subtle corner rivets on inset polygon vertices
  const rivets = inner1
    .map(([rx, ry]) => `<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="2.1" fill="${seam}" opacity="0.72"/>`)
    .join('');

  // Cross-panel structural seam lines across larger hull panels
  let crossLines = '';
  if (w > 55 && h > 55) {
    crossLines = `
      <line x1="${minX.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${maxX.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${seam}" stroke-width="2.0" opacity="0.52"/>
      <line x1="${minX.toFixed(1)}" y1="${(cy + 2).toFixed(1)}" x2="${maxX.toFixed(1)}" y2="${(cy + 2).toFixed(1)}" stroke="${hiEdge}" stroke-width="1.2" opacity="0.28"/>
      <line x1="${cx.toFixed(1)}" y1="${minY.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${maxY.toFixed(1)}" stroke="${seam}" stroke-width="1.8" opacity="0.45"/>
      <polygon points="${fmtPts(inner2)}" fill="none" stroke="${seam}" stroke-width="1.5" stroke-dasharray="10 5" opacity="0.38"/>
    `;
  }

  // Slight bleed stroke on outer polygon prevents black texel bleeding across triangle edges
  return `
    <polygon points="${polyStr}" fill="url(#${gid})" stroke="${baseColor}" stroke-width="4" stroke-linejoin="round"/>
    <g clip-path="url(#${clipId})">
      ${crossLines}
      <polygon points="${fmtPts(inner1)}" fill="none" stroke="${seam}" stroke-width="2.4" opacity="0.65"/>
      <polygon points="${polyStr}" fill="none" stroke="${hiEdge}" stroke-width="2.4" opacity="0.30"/>
      ${rivets}
    </g>
  `;
}

// ============================================================================
// HAND-CRAFTED HERO SVG DECAL OVERLAYS (IN EXACT PROJECTED QUADRANT COORDS!)
// ============================================================================

// Cobra MkIII (#11 Trader & #24 Pirate Shark-Mouth / Graffiti Variant)
function renderCobra3HeroOverlay(isPirate: boolean): string {
  // TOP quadrant (0..512, 0..512):
  //   Nose triangle f0: (200,79)-(312,79)-(256,259)
  //   Inner upper wings f1/f2: (101,481)-(200,79)-(256,259) & mirror
  //   Mid outer wings f3/f4: (45,370)-(200,79)-(101,481) & mirror
  //   Dorsal spine f5/f6: (101,481)-(256,259)-(411,481)
  //   Outer wing tips f7/f8: (31,481)-(45,370)-(101,481) & mirror
  // BOTTOM quadrant (+512, 0):
  //   Center crimson belly f11: (712,79)..(824,481)
  // REAR quadrant (0, +512):
  //   Rear bulkhead f9: (31..481, 543..993)

  const cockpitSvg = `
    <!-- Multi-pane recessed armored cockpit canopy on nose f0 -->
    <polygon points="222,102 290,102 272,188 240,188" fill="#091526" stroke="#182738" stroke-width="4"/>
    <polygon points="227,108 285,108 269,180 243,180" fill="#1b4d80" stroke="#7dd4ff" stroke-width="1.8"/>
    <!-- Cyan cockpit glass reflection & HUD glow -->
    <polygon points="231,112 254,112 248,174 244,174" fill="#6ee2ff" opacity="0.45"/>
    <polygon points="260,112 270,112 262,174 256,174" fill="#ffffff" opacity="0.28"/>
    <line x1="256" y1="103" x2="256" y2="188" stroke="#182738" stroke-width="4"/>
    <line x1="230" y1="142" x2="282" y2="142" stroke="#182738" stroke-width="3"/>
    <!-- Forward laser mount cowling -->
    <rect x="249" y="79" width="14" height="22" fill="#3a4552" stroke="#121820" stroke-width="2"/>
    <circle cx="256" cy="90" r="3" fill="#ff3b2f"/>
  `;

  const traderTopArt = `
    <!-- Faulcon deLacy swept twin racing stripes along inner wings f1/f2 -->
    <polygon points="184,155 196,155 138,476 122,476" fill="#eaf3ff" opacity="0.88"/>
    <polygon points="170,185 178,185 116,476 106,476" fill="#ffd233" opacity="0.85"/>
    <polygon points="328,155 316,155 374,476 390,476" fill="#eaf3ff" opacity="0.88"/>
    <polygon points="342,185 334,185 396,476 406,476" fill="#ffd233" opacity="0.85"/>

    <!-- Wingtip port (red) & starboard (green) navigation strips -->
    <polygon points="56,368 68,350 96,474 82,474" fill="#ff382e" opacity="0.9"/>
    <polygon points="456,368 444,350 416,474 430,474" fill="#2ee86c" opacity="0.9"/>

    <!-- Dorsal reactor radiator grilles on f5/f6 -->
    <g fill="#222c38" stroke="#5b6a7a" stroke-width="1.4">
      <rect x="194" y="348" width="52" height="12" rx="2"/>
      <rect x="182" y="370" width="64" height="12" rx="2"/>
      <rect x="170" y="392" width="76" height="12" rx="2"/>
      <rect x="158" y="414" width="88" height="12" rx="2"/>
      <rect x="266" y="348" width="52" height="12" rx="2"/>
      <rect x="266" y="370" width="64" height="12" rx="2"/>
      <rect x="266" y="392" width="76" height="12" rx="2"/>
      <rect x="266" y="414" width="88" height="12" rx="2"/>
    </g>
    <!-- Reactor energy slits -->
    <g stroke="#56d4ff" stroke-width="2" opacity="0.72">
      <line x1="200" y1="354" x2="240" y2="354"/>
      <line x1="188" y1="376" x2="240" y2="376"/>
      <line x1="272" y1="354" x2="312" y2="354"/>
      <line x1="272" y1="376" x2="324" y2="376"/>
    </g>
    <!-- Dorsal hull registration stencil -->
    <text x="256" y="462" fill="#182230" font-family="monospace" font-weight="bold" font-size="22" text-anchor="middle" letter-spacing="4">COBRA MK-III</text>
    <text x="255" y="461" fill="#e6f2ff" font-family="monospace" font-weight="bold" font-size="22" text-anchor="middle" letter-spacing="4">COBRA MK-III</text>
  `;

  const pirateTopArt = `
    <!-- PIRATE SHARK MOUTH & RAZOR TEETH swept along both leading wing edges! -->
    <!-- Left shark jaw on f1/f3 -->
    <path d="M 192,100 L 146,245 L 104,355 L 138,340 L 178,225 L 204,116 Z" fill="#b8101c" stroke="#14080a" stroke-width="3.5"/>
    <polygon points="186,125 198,136 177,156 190,168 168,188 182,202 158,224 172,238 148,262 162,276 136,302 150,316 118,344 134,296 156,232 174,174" fill="#fff9ea" stroke="#180c0e" stroke-width="2"/>
    <!-- Angry yellow-crimson shark eye (left) -->
    <polygon points="164,132 184,122 178,144" fill="#ffe12b" stroke="#12080a" stroke-width="2.5"/>
    <circle cx="174" cy="133" r="3.5" fill="#14080a"/>

    <!-- Right shark jaw on f2/f4 -->
    <path d="M 320,100 L 366,245 L 408,355 L 374,340 L 334,225 L 308,116 Z" fill="#b8101c" stroke="#14080a" stroke-width="3.5"/>
    <polygon points="326,125 314,136 335,156 322,168 344,188 330,202 354,224 340,238 364,262 350,276 376,302 362,316 394,344 378,296 356,232 338,174" fill="#fff9ea" stroke="#180c0e" stroke-width="2"/>
    <!-- Angry yellow-crimson shark eye (right) -->
    <polygon points="348,132 328,122 334,144" fill="#ffe12b" stroke="#12080a" stroke-width="2.5"/>
    <circle cx="338" cy="133" r="3.5" fill="#14080a"/>

    <!-- Pirate yellow/black hazard graffiti stripes on outer wings -->
    <g stroke="#141414" stroke-width="2">
      <polygon points="62,366 84,330 98,338 76,374" fill="#ffcf1c"/>
      <polygon points="74,406 96,370 110,378 88,414" fill="#ffcf1c"/>
      <polygon points="450,366 428,330 414,338 436,374" fill="#ffcf1c"/>
      <polygon points="438,406 416,370 402,378 424,414" fill="#ffcf1c"/>
    </g>

    <!-- Pirate skull & crossbones spray-painted on dorsal rear f5/f6 -->
    <g transform="translate(256, 385)">
      <line x1="-42" y1="-26" x2="42" y2="26" stroke="#fff6e0" stroke-width="8" stroke-linecap="round"/>
      <line x1="42" y1="-26" x2="-42" y2="26" stroke="#fff6e0" stroke-width="8" stroke-linecap="round"/>
      <circle cx="0" cy="-6" r="24" fill="#fff6e0" stroke="#141010" stroke-width="3"/>
      <rect x="-13" y="10" width="26" height="14" rx="3" fill="#fff6e0" stroke="#141010" stroke-width="3"/>
      <circle cx="-9" cy="-8" r="6" fill="#141010"/>
      <circle cx="9" cy="-8" r="6" fill="#141010"/>
      <polygon points="0,0 -4,8 4,8" fill="#141010"/>
      <line x1="-6" y1="14" x2="-6" y2="23" stroke="#141010" stroke-width="2.5"/>
      <line x1="0" y1="14" x2="0" y2="23" stroke="#141010" stroke-width="2.5"/>
      <line x1="6" y1="14" x2="6" y2="23" stroke="#141010" stroke-width="2.5"/>
    </g>
    <!-- Laser scorch battle scars -->
    <path d="M 218,222 L 244,274 M 292,288 L 336,318" stroke="#101012" stroke-width="6" stroke-linecap="round" opacity="0.65"/>
    <path d="M 218,222 L 244,274 M 292,288 L 336,318" stroke="#ff5522" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>
  `;

  // Bottom belly cargo scoop hatch & landing skids (BOTTOM quadrant offset +512, 0)
  const bottomArt = `
    <rect x="734" y="160" width="68" height="128" fill="#72141a" stroke="#1e0a0c" stroke-width="4"/>
    <rect x="742" y="168" width="52" height="112" fill="#461015" stroke="#f0b828" stroke-width="2.5" stroke-dasharray="10 6"/>
    <line x1="768" y1="168" x2="768" y2="280" stroke="#14080a" stroke-width="3.5"/>
    <text x="768" y="318" fill="#ffd233" font-family="monospace" font-weight="bold" font-size="16" text-anchor="middle">CARGO BAY</text>
    <!-- Ventral landing pad plates -->
    <rect x="652" y="370" width="44" height="72" fill="#3a434e" stroke="#182028" stroke-width="3"/>
    <rect x="840" y="370" width="44" height="72" fill="#3a434e" stroke="#182028" stroke-width="3"/>
  `;

  // Rear engine bulkhead armored frame & cooling vents (REAR quadrant offset 0, +512)
  const rearArt = `
    <rect x="186" y="654" width="140" height="278" fill="#343d48" stroke="#141a22" stroke-width="4" opacity="0.55"/>
    <g stroke="#1b222c" stroke-width="3">
      <line x1="256" y1="548" x2="256" y2="990"/>
      <line x1="120" y1="775" x2="392" y2="775"/>
    </g>
    <text x="256" y="618" fill="#ffd233" font-family="monospace" font-weight="bold" font-size="18" text-anchor="middle" letter-spacing="3">CAUTION BLAST</text>
  `;

  return cockpitSvg + (isPirate ? pirateTopArt : traderTopArt) + bottomArt + rearArt;
}

// Viper (#16) — GalCop Police Interceptor
function renderViperHeroOverlay(): string {
  // TOP quadrant:
  //   f1 (left wing): (143,481)-(31,481)-(256,31)-(256,256)
  //   f2 (right wing): (481,481)-(369,481)-(256,256)-(256,31)
  //   f0 (center spine): (369,481)-(143,481)-(256,256)
  return `
    <!-- Armored interceptor twin-slit cockpit -->
    <polygon points="256,120 292,238 256,262 220,238" fill="#0b1829" stroke="#e8f2ff" stroke-width="3"/>
    <polygon points="256,130 284,234 256,252 228,234" fill="#2c84d6"/>
    <polygon points="256,134 274,228 256,242" fill="#82e4ff" opacity="0.48"/>
    <line x1="256" y1="120" x2="256" y2="262" stroke="#0c1522" stroke-width="4"/>

    <!-- GalCop crisp white interceptor chevron stripes on wings -->
    <polygon points="222,126 234,158 106,476 80,476" fill="#f0f6ff" opacity="0.92"/>
    <polygon points="290,126 278,158 406,476 432,476" fill="#f0f6ff" opacity="0.92"/>

    <!-- Police red & blue strobe bar across dorsal spine f0 -->
    <rect x="200" y="342" width="54" height="18" rx="3" fill="#ff2a38" stroke="#181014" stroke-width="2.5"/>
    <rect x="258" y="342" width="54" height="18" rx="3" fill="#2296ff" stroke="#101824" stroke-width="2.5"/>
    <rect x="208" y="346" width="38" height="6" fill="#ff9ca4" opacity="0.7"/>
    <rect x="266" y="346" width="38" height="6" fill="#a8dcff" opacity="0.7"/>

    <!-- GALCOP dorsal insignia -->
    <text x="256" y="420" fill="#101c2e" font-family="monospace" font-weight="bold" font-size="28" text-anchor="middle" letter-spacing="3">GALCOP</text>
    <text x="255" y="419" fill="#f4f8ff" font-family="monospace" font-weight="bold" font-size="28" text-anchor="middle" letter-spacing="3">GALCOP</text>
    <text x="256" y="446" fill="#ffd233" font-family="monospace" font-weight="bold" font-size="16" text-anchor="middle" letter-spacing="4">INTERCEPTOR</text>

    <!-- Bottom GalCop stripes (BOTTOM quadrant +512, 0) -->
    <polygon points="734,140 746,172 618,476 592,476" fill="#f0f6ff" opacity="0.82"/>
    <polygon points="802,140 790,172 918,476 944,476" fill="#f0f6ff" opacity="0.82"/>
    <text x="768" y="424" fill="#eaf3ff" font-family="monospace" font-weight="bold" font-size="24" text-anchor="middle" letter-spacing="3">POLICE</text>
  `;
}

// ============================================================================
// DEDICATED OVERLAPPED-UV STATION SVG ATLASES (CORIOLIS #2 & DODEC #33)
// ============================================================================

function regularPolyPts(
  cx: number,
  cy: number,
  r: number,
  sides: number,
  startAngle = -Math.PI / 2
): [number, number][] {
  return Array.from({ length: sides }, (_, k) => {
    const ang = startAngle - k * ((Math.PI * 2) / sides);
    return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r] as [number, number];
  });
}

// Shared recessed HORIZONTAL docking hangar slot interior (Quad 4 / SIDE: 512..1024, 512..1024)
function buildStationBaySlotSvg(): string {
  const bayPts = STATION_BAY_RECT_LOCAL.map(([u, v]) => localQuadToSvgPx('SIDE', u, v));
  const x0 = Math.min(...bayPts.map(p => p[0]));
  const x1 = Math.max(...bayPts.map(p => p[0]));
  const y0 = Math.min(...bayPts.map(p => p[1]));
  const y1 = Math.max(...bayPts.map(p => p[1]));
  const w = x1 - x0;
  const h = y1 - y0;
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  return `
    <!-- Dedicated horizontal docking tunnel slot (Quad 4) -->
    <rect x="512" y="512" width="512" height="512" fill="#06080d"/>
    <rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="#04060a" stroke="#2c3a4a" stroke-width="10"/>
    <!-- Receding hangar bay depth frames -->
    <rect x="${(x0 + w * 0.10).toFixed(1)}" y="${(y0 + h * 0.14).toFixed(1)}" width="${(w * 0.80).toFixed(1)}" height="${(h * 0.72).toFixed(1)}" fill="#020306" stroke="#182433" stroke-width="5"/>
    <rect x="${(x0 + w * 0.20).toFixed(1)}" y="${(y0 + h * 0.28).toFixed(1)}" width="${(w * 0.60).toFixed(1)}" height="${(h * 0.44).toFixed(1)}" fill="#010203" stroke="#101a26" stroke-width="4"/>
    <!-- Perspective approach guide rails -->
    <line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(x0 + w * 0.24).toFixed(1)}" y2="${(y0 + h * 0.34).toFixed(1)}" stroke="#f5b82e" stroke-width="3" opacity="0.65"/>
    <line x1="${x1.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${(x1 - w * 0.24).toFixed(1)}" y2="${(y0 + h * 0.34).toFixed(1)}" stroke="#f5b82e" stroke-width="3" opacity="0.65"/>
    <line x1="${x0.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x0 + w * 0.24).toFixed(1)}" y2="${(y1 - h * 0.34).toFixed(1)}" stroke="#f5b82e" stroke-width="3" opacity="0.65"/>
    <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x1 - w * 0.24).toFixed(1)}" y2="${(y1 - h * 0.34).toFixed(1)}" stroke="#f5b82e" stroke-width="3" opacity="0.65"/>
    <!-- Distant interior hangar runway light strips -->
    <line x1="${(cx - w * 0.24).toFixed(1)}" y1="${(cy - h * 0.14).toFixed(1)}" x2="${(cx + w * 0.24).toFixed(1)}" y2="${(cy - h * 0.14).toFixed(1)}" stroke="#6ee2ff" stroke-width="3" stroke-dasharray="10 10" opacity="0.65"/>
    <line x1="${(cx - w * 0.24).toFixed(1)}" y1="${(cy + h * 0.14).toFixed(1)}" x2="${(cx + w * 0.24).toFixed(1)}" y2="${(cy + h * 0.14).toFixed(1)}" stroke="#6ee2ff" stroke-width="3" stroke-dasharray="10 10" opacity="0.65"/>
  `;
}

// Coriolis Space Station (#2):
//   TOP    (0..512, 0..512)    -> Square WITH horizontal docking bay hole (f13, diamond-oriented, no text)
//   BOTTOM (512..1024, 0..512) -> ALL 5 non-docking squares overlapped onto one canonical square
//   REAR   (0..512, 512..1024) -> ALL 8 equilateral corner triangles overlapped onto one triangle
//   SIDE   (512..1024,512..1024)-> Floating horizontal docking bay slot (f14)
function buildCoriolisAtlasSvg(): string {
  // Quad 1: Docking square diamond f13: (481.3,256), (256,30.7), (30.7,256), (256,481.3)
  const dockDiamond: [number, number][] = [
    [481.3, 256],
    [256, 30.7],
    [30.7, 256],
    [256, 481.3],
  ];
  const dockInner1 = insetPoly(dockDiamond, 256, 256, 0.88);
  const dockInner2 = insetPoly(dockDiamond, 256, 256, 0.66);

  // Quad 2: Overlapped shared hull square (x5 faces)
  const sqPts = CORIOLIS_SHARED_SQUARE_LOCAL.map(([u, v]) => localQuadToSvgPx('BOTTOM', u, v));
  const sqX0 = sqPts[0][0], sqY0 = sqPts[0][1];
  const sqX1 = sqPts[2][0], sqY1 = sqPts[2][1];
  const sqW = sqX1 - sqX0;
  const sqCx = (sqX0 + sqX1) * 0.5;
  const sqCy = (sqY0 + sqY1) * 0.5;

  // Build 4-fold symmetric window banks along all 4 sides of the shared Coriolis square
  const makeSideWindows = (rotDeg: number) => `
    <g transform="rotate(${rotDeg} ${sqCx.toFixed(1)} ${sqCy.toFixed(1)})">
      <rect x="${(sqCx - 148).toFixed(1)}" y="${(sqY0 + 24).toFixed(1)}" width="296" height="44" fill="#5e6b78" stroke="#2c3540" stroke-width="3"/>
      <g fill="#ffebb0" opacity="0.86">
        <rect x="${(sqCx - 130).toFixed(1)}" y="${(sqY0 + 36).toFixed(1)}" width="22" height="8" rx="1"/>
        <rect x="${(sqCx - 98).toFixed(1)}" y="${(sqY0 + 36).toFixed(1)}" width="22" height="8" rx="1"/>
        <rect x="${(sqCx - 66).toFixed(1)}" y="${(sqY0 + 36).toFixed(1)}" width="22" height="8" rx="1"/>
        <rect x="${(sqCx + 44).toFixed(1)}" y="${(sqY0 + 36).toFixed(1)}" width="22" height="8" rx="1"/>
        <rect x="${(sqCx + 76).toFixed(1)}" y="${(sqY0 + 36).toFixed(1)}" width="22" height="8" rx="1"/>
        <rect x="${(sqCx + 108).toFixed(1)}" y="${(sqY0 + 36).toFixed(1)}" width="22" height="8" rx="1"/>
      </g>
      <g fill="#7be6ff" opacity="0.72">
        <rect x="${(sqCx - 24).toFixed(1)}" y="${(sqY0 + 34).toFixed(1)}" width="48" height="12" rx="2"/>
      </g>
      <g stroke="#2a333e" stroke-width="2.5">
        <line x1="${(sqCx - 120).toFixed(1)}" y1="${(sqY0 + 56).toFixed(1)}" x2="${(sqCx - 20).toFixed(1)}" y2="${(sqY0 + 56).toFixed(1)}"/>
        <line x1="${(sqCx + 20).toFixed(1)}" y1="${(sqY0 + 56).toFixed(1)}" x2="${(sqCx + 120).toFixed(1)}" y2="${(sqY0 + 56).toFixed(1)}"/>
      </g>
      <polygon points="${sqX0.toFixed(1)},${sqY0.toFixed(1)} ${(sqX0 + 68).toFixed(1)},${sqY0.toFixed(1)} ${sqX0.toFixed(1)},${(sqY0 + 68).toFixed(1)}" fill="#778494" stroke="#2c3540" stroke-width="3"/>
      <circle cx="${(sqX0 + 20).toFixed(1)}" cy="${(sqY0 + 20).toFixed(1)}" r="4.5" fill="#2b3440"/>
    </g>
  `;

  // Quad 3: Overlapped equilateral corner triangle (x8 faces)
  const triPts = CORIOLIS_SHARED_TRI_LOCAL.map(([u, v]) => localQuadToSvgPx('REAR', u, v));
  const triCx = (triPts[0][0] + triPts[1][0] + triPts[2][0]) / 3;
  const triCy = (triPts[0][1] + triPts[1][1] + triPts[2][1]) / 3;
  const triInner1 = insetPoly(triPts, triCx, triCy, 0.85);
  const triInner2 = insetPoly(triPts, triCx, triCy, 0.56);

  const triSpokes = [0, 120, 240].map(deg => `
    <g transform="rotate(${deg} ${triCx.toFixed(1)} ${triCy.toFixed(1)})">
      <line x1="${triCx.toFixed(1)}" y1="${(triCy - 56).toFixed(1)}" x2="${triCx.toFixed(1)}" y2="${(triCy - 216).toFixed(1)}" stroke="#242d38" stroke-width="6"/>
      <line x1="${triCx.toFixed(1)}" y1="${(triCy - 56).toFixed(1)}" x2="${triCx.toFixed(1)}" y2="${(triCy - 216).toFixed(1)}" stroke="#96a5b5" stroke-width="1.6" opacity="0.5"/>
      <circle cx="${triCx.toFixed(1)}" cy="${(triCy - 142).toFixed(1)}" r="15" fill="#2c3542" stroke="#909fae" stroke-width="2.5"/>
      <circle cx="${triCx.toFixed(1)}" cy="${(triCy - 142).toFixed(1)}" r="7" fill="#141a22"/>
      <circle cx="${triCx.toFixed(1)}" cy="${(triCy - 174).toFixed(1)}" r="4.5" fill="#ffd233"/>
      <rect x="${(triCx - 42).toFixed(1)}" y="${(triCy + 64).toFixed(1)}" width="84" height="16" rx="2" fill="#3a4552" stroke="#1e2630" stroke-width="2.5"/>
      <rect x="${(triCx - 28).toFixed(1)}" y="${(triCy + 69).toFixed(1)}" width="56" height="6" fill="#ffdf8a" opacity="0.72"/>
    </g>
  `).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="cor_dock_bg" cx="50%" cy="50%" r="60%">
      <stop offset="0%" stop-color="#dfe8f2"/>
      <stop offset="65%" stop-color="#bcc7d4"/>
      <stop offset="100%" stop-color="#8b98a8"/>
    </radialGradient>
    <radialGradient id="cor_sq_bg" cx="50%" cy="50%" r="65%">
      <stop offset="0%" stop-color="#b4c0ce"/>
      <stop offset="65%" stop-color="#8e9ba9"/>
      <stop offset="100%" stop-color="#6c7886"/>
    </radialGradient>
    <radialGradient id="cor_tri_bg" cx="50%" cy="52%" r="60%">
      <stop offset="0%" stop-color="#7c8a98"/>
      <stop offset="65%" stop-color="#5d6976"/>
      <stop offset="100%" stop-color="#444f5c"/>
    </radialGradient>
    <clipPath id="cor_dock_clip"><polygon points="${fmtPts(dockDiamond)}"/></clipPath>
    <clipPath id="cor_tri_clip"><polygon points="${fmtPts(triPts)}"/></clipPath>
  </defs>

  <!-- QUAD 1 (TOP 0..512, 0..512): Docking Face Square WITH Horizontal Slot (f13) -->
  <rect x="0" y="0" width="512" height="512" fill="#9eaab8"/>
  <polygon points="${fmtPts(dockDiamond)}" fill="url(#cor_dock_bg)" stroke="#c8d4e0" stroke-width="14" stroke-linejoin="miter"/>
  <g clip-path="url(#cor_dock_clip)">
    <polygon points="${fmtPts(dockInner1)}" fill="none" stroke="#44505e" stroke-width="5"/>
    <polygon points="${fmtPts(dockInner2)}" fill="none" stroke="#5c6a7a" stroke-width="3.5" stroke-dasharray="18 8"/>
    <!-- Structural cross-ribs framing horizontal docking bay -->
    <line x1="31" y1="256" x2="176" y2="256" stroke="#3c4754" stroke-width="5"/>
    <line x1="336" y1="256" x2="481" y2="256" stroke="#3c4754" stroke-width="5"/>
    <line x1="256" y1="31" x2="256" y2="210" stroke="#3c4754" stroke-width="5"/>
    <line x1="256" y1="302" x2="256" y2="481" stroke="#3c4754" stroke-width="5"/>
    <!-- Armored docking control decks above & below horizontal slot -->
    <rect x="218" y="146" width="76" height="54" rx="4" fill="#5b6775" stroke="#26303c" stroke-width="3"/>
    <rect x="218" y="312" width="76" height="54" rx="4" fill="#5b6775" stroke="#26303c" stroke-width="3"/>
    <g fill="#ffe9a6" opacity="0.9">
      <rect x="228" y="156" width="12" height="34"/><rect x="246" y="156" width="20" height="34" fill="#7be6ff"/><rect x="272" y="156" width="12" height="34"/>
      <rect x="228" y="322" width="12" height="34"/><rect x="246" y="322" width="20" height="34" fill="#7be6ff"/><rect x="272" y="322" width="12" height="34"/>
    </g>
    <!-- Exact horizontal recessed collar framing physical bay f14 (x:213.8..298.2, y:241.9..270.1) -->
    <rect x="192" y="220" width="128" height="72" fill="#2a333e" stroke="#ffd233" stroke-width="5" stroke-dasharray="12 7"/>
    <rect x="206" y="234" width="100" height="44" fill="#121820" stroke="#7c8a98" stroke-width="3"/>
    <!-- Approach alignment beacons (green starboard, red port, amber top/bottom) -->
    <circle cx="340" cy="256" r="7.5" fill="#32ff7e" stroke="#102216" stroke-width="2"/>
    <circle cx="172" cy="256" r="7.5" fill="#ff3b30" stroke="#240e0e" stroke-width="2"/>
    <circle cx="256" cy="204" r="6" fill="#ffd233" stroke="#221a08" stroke-width="2"/>
    <circle cx="256" cy="308" r="6" fill="#ffd233" stroke="#221a08" stroke-width="2"/>
  </g>

  <!-- QUAD 2 (BOTTOM 512..1024, 0..512): ALL 5 Non-Docking Squares OVERLAPPED! -->
  <rect x="512" y="0" width="512" height="512" fill="url(#cor_sq_bg)"/>
  <rect x="${sqX0.toFixed(1)}" y="${sqY0.toFixed(1)}" width="${sqW.toFixed(1)}" height="${sqW.toFixed(1)}" fill="url(#cor_sq_bg)" stroke="#303a46" stroke-width="6"/>
  <rect x="${(sqX0 + 18).toFixed(1)}" y="${(sqY0 + 18).toFixed(1)}" width="${(sqW - 36).toFixed(1)}" height="${(sqW - 36).toFixed(1)}" fill="none" stroke="#cfdbe8" stroke-width="2" opacity="0.45"/>
  ${makeSideWindows(0)}
  ${makeSideWindows(90)}
  ${makeSideWindows(180)}
  ${makeSideWindows(270)}
  <rect x="${(sqCx - 118).toFixed(1)}" y="${(sqCy - 118).toFixed(1)}" width="236" height="236" fill="#778492" stroke="#2b3540" stroke-width="5"/>
  <rect x="${(sqCx - 92).toFixed(1)}" y="${(sqCy - 92).toFixed(1)}" width="184" height="184" fill="#63707e" stroke="#a6b4c4" stroke-width="2.5"/>
  <line x1="${(sqCx - 118).toFixed(1)}" y1="${sqCy.toFixed(1)}" x2="${(sqCx + 118).toFixed(1)}" y2="${sqCy.toFixed(1)}" stroke="#2c3642" stroke-width="4"/>
  <line x1="${sqCx.toFixed(1)}" y1="${(sqCy - 118).toFixed(1)}" x2="${sqCx.toFixed(1)}" y2="${(sqCy + 118).toFixed(1)}" stroke="#2c3642" stroke-width="4"/>
  <circle cx="${sqCx.toFixed(1)}" cy="${sqCy.toFixed(1)}" r="48" fill="#465260" stroke="#c8d6e4" stroke-width="4"/>
  <circle cx="${sqCx.toFixed(1)}" cy="${sqCy.toFixed(1)}" r="22" fill="#222c38" stroke="#6ee2ff" stroke-width="3"/>

  <!-- QUAD 3 (REAR 0..512, 512..1024): ALL 8 Equilateral Corner Triangles OVERLAPPED! -->
  <rect x="0" y="512" width="512" height="512" fill="#525d69"/>
  <polygon points="${fmtPts(triPts)}" fill="url(#cor_tri_bg)" stroke="#5c6876" stroke-width="18" stroke-linejoin="round"/>
  <g clip-path="url(#cor_tri_clip)">
    <polygon points="${fmtPts(triInner1)}" fill="none" stroke="#252e38" stroke-width="5"/>
    <polygon points="${fmtPts(triInner2)}" fill="none" stroke="#9aa8b8" stroke-width="2.5" stroke-dasharray="14 7" opacity="0.6"/>
    ${triSpokes}
    <circle cx="${triCx.toFixed(1)}" cy="${triCy.toFixed(1)}" r="54" fill="#3a4552" stroke="#1e2630" stroke-width="5"/>
    <circle cx="${triCx.toFixed(1)}" cy="${triCy.toFixed(1)}" r="34" fill="#566474" stroke="#b6c4d4" stroke-width="2.5"/>
    <circle cx="${triCx.toFixed(1)}" cy="${triCy.toFixed(1)}" r="13" fill="#5ce2ff" stroke="#1a2430" stroke-width="3"/>
  </g>

  ${buildStationBaySlotSvg()}
</svg>`;
}

// Dodec Space Station (#33):
//   TOP    (0..512, 0..512)    -> Pentagon WITH horizontal docking bay hole (f0, rotated +90° Z so apex points left, no text)
//   BOTTOM (512..1024, 0..512) -> ALL 11 non-docking pentagons overlapped onto ONE canonical regular pentagon!
//   SIDE   (512..1024,512..1024)-> Floating horizontal docking bay slot (f12)
function buildDodecAtlasSvg(): string {
  const pentR = DODEC_PENT_RADIUS_LOCAL * 512; // ~220.2px

  // Quad 1 (Docking pentagon f0 after rotZ +90°: apex points LEFT = angle Math.PI!)
  const dockOuter = regularPolyPts(256, 256, pentR, 5, Math.PI);
  const dockBleed = regularPolyPts(256, 256, pentR + 22, 5, Math.PI);
  const dockTier1 = regularPolyPts(256, 256, pentR * 0.89, 5, Math.PI);
  const dockTier2 = regularPolyPts(256, 256, pentR * 0.72, 5, Math.PI);
  const dockTier3 = regularPolyPts(256, 256, pentR * 0.52, 5, Math.PI);

  // 5-fold pentagonal perimeter elements rotated -90° so they align 100% with f0's left-pointing apex!
  const dockEdgeDetails = Array.from({ length: 5 }, (_, k) => {
    const deg = k * 72 - 90;
    return `
      <g transform="rotate(${deg} 256 256)">
        <line x1="256" y1="${(256 - pentR).toFixed(1)}" x2="256" y2="${(256 - pentR * 0.52).toFixed(1)}" stroke="#394452" stroke-width="5"/>
        <line x1="257.5" y1="${(256 - pentR).toFixed(1)}" x2="257.5" y2="${(256 - pentR * 0.52).toFixed(1)}" stroke="#edf4fc" stroke-width="1.5" opacity="0.45"/>
        <rect x="190" y="${(256 + pentR * 0.66).toFixed(1)}" width="132" height="16" rx="2" fill="#43505e" stroke="#222b36" stroke-width="2.2"/>
        <g fill="#ffebb0" opacity="0.88">
          <rect x="200" y="${(256 + pentR * 0.66 + 4).toFixed(1)}" width="18" height="7"/>
          <rect x="224" y="${(256 + pentR * 0.66 + 4).toFixed(1)}" width="18" height="7"/>
          <rect x="248" y="${(256 + pentR * 0.66 + 4).toFixed(1)}" width="18" height="7"/>
          <rect x="272" y="${(256 + pentR * 0.66 + 4).toFixed(1)}" width="18" height="7"/>
          <rect x="296" y="${(256 + pentR * 0.66 + 4).toFixed(1)}" width="18" height="7"/>
        </g>
        <circle cx="256" cy="${(256 - pentR * 0.80).toFixed(1)}" r="4.5" fill="#7be6ff"/>
      </g>
    `;
  }).join('\n');

  // Quad 2 (ALL 11 overlapped hull pentagons, centered at 768, 256)
  const hullOuter = DODEC_SHARED_PENT_LOCAL.map(([u, v]) => localQuadToSvgPx('BOTTOM', u, v));
  const hullBleed = regularPolyPts(768, 256, pentR + 22, 5);
  const hullTier1 = regularPolyPts(768, 256, pentR * 0.90, 5);
  const hullTier2 = regularPolyPts(768, 256, pentR * 0.73, 5);
  const hullTier3 = regularPolyPts(768, 256, pentR * 0.46, 5);
  const hullInner = regularPolyPts(768, 256, pentR * 0.24, 5);

  const hullPentDetails = Array.from({ length: 5 }, (_, k) => {
    const deg = k * 72;
    return `
      <g transform="rotate(${deg} 768 256)">
        <line x1="768" y1="${(256 - pentR).toFixed(1)}" x2="768" y2="${(256 - pentR * 0.24).toFixed(1)}" stroke="#2d3744" stroke-width="6"/>
        <line x1="769.8" y1="${(256 - pentR).toFixed(1)}" x2="769.8" y2="${(256 - pentR * 0.24).toFixed(1)}" stroke="#dce7f4" stroke-width="1.6" opacity="0.45"/>
        <line x1="768" y1="${(256 - pentR * 0.72).toFixed(1)}" x2="768" y2="${(256 - pentR * 0.48).toFixed(1)}" stroke="#5be0ff" stroke-width="3.2" opacity="0.82"/>
        <circle cx="768" cy="${(256 - pentR * 0.83).toFixed(1)}" r="5" fill="#222b36" stroke="#c8d6e4" stroke-width="1.6"/>
        <rect x="692" y="${(256 + pentR * 0.64).toFixed(1)}" width="152" height="22" rx="2" fill="#525f6e" stroke="#222b36" stroke-width="2.5"/>
        <g fill="#ffebb0" opacity="0.88">
          <rect x="702" y="${(256 + pentR * 0.64 + 6).toFixed(1)}" width="18" height="9"/>
          <rect x="726" y="${(256 + pentR * 0.64 + 6).toFixed(1)}" width="18" height="9"/>
          <rect x="750" y="${(256 + pentR * 0.64 + 6).toFixed(1)}" width="36" height="9" fill="#7be8ff"/>
          <rect x="792" y="${(256 + pentR * 0.64 + 6).toFixed(1)}" width="18" height="9"/>
          <rect x="816" y="${(256 + pentR * 0.64 + 6).toFixed(1)}" width="18" height="9"/>
        </g>
        <rect x="728" y="${(256 + pentR * 0.44).toFixed(1)}" width="80" height="12" rx="2" fill="#3b4654" stroke="#1e2630" stroke-width="2"/>
        <line x1="736" y1="${(256 + pentR * 0.44 + 6).toFixed(1)}" x2="800" y2="${(256 + pentR * 0.44 + 6).toFixed(1)}" stroke="#9eb0c2" stroke-width="2" stroke-dasharray="10 6"/>
      </g>
    `;
  }).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="dod_dock_bg" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#e2ecf6"/>
      <stop offset="62%" stop-color="#becad7"/>
      <stop offset="100%" stop-color="#8b98a8"/>
    </radialGradient>
    <radialGradient id="dod_hull_bg" cx="50%" cy="50%" r="58%">
      <stop offset="0%" stop-color="#b4c0ce"/>
      <stop offset="60%" stop-color="#8b98a8"/>
      <stop offset="100%" stop-color="#647180"/>
    </radialGradient>
    <clipPath id="dod_dock_clip"><polygon points="${fmtPts(dockOuter)}"/></clipPath>
    <clipPath id="dod_hull_clip"><polygon points="${fmtPts(hullOuter)}"/></clipPath>
  </defs>

  <!-- QUAD 1 (TOP 0..512, 0..512): Docking Bay Pentagon WITH Horizontal Slot (f0, no text) -->
  <rect x="0" y="0" width="512" height="512" fill="#98a6b5"/>
  <polygon points="${fmtPts(dockBleed)}" fill="url(#dod_dock_bg)"/>
  <g clip-path="url(#dod_dock_clip)">
    <polygon points="${fmtPts(dockOuter)}" fill="url(#dod_dock_bg)" stroke="#333e4c" stroke-width="6"/>
    <polygon points="${fmtPts(dockTier1)}" fill="none" stroke="#424f5e" stroke-width="4.5"/>
    <polygon points="${fmtPts(dockTier2)}" fill="#a7b5c4" fill-opacity="0.45" stroke="#364250" stroke-width="4"/>
    ${dockEdgeDetails}
    <!-- Central pentagonal bay terrace (all bay collar markings strictly inside this inner pentagon!) -->
    <polygon points="${fmtPts(dockTier3)}" fill="#7f8e9e" stroke="#242e3a" stroke-width="5"/>
    <!-- Inner horizontal docking collar framing physical slot f12 (x:209..303, y:232.5..279.5) -->
    <rect x="192" y="216" width="128" height="80" fill="#2a3440" stroke="#ffd233" stroke-width="5" stroke-dasharray="12 7"/>
    <rect x="204" y="228" width="104" height="56" fill="#10161e" stroke="#90a0b0" stroke-width="2.5"/>
    <!-- Approach guidance beacons -->
    <circle cx="336" cy="256" r="6.5" fill="#32ff7e" stroke="#102016" stroke-width="2"/>
    <circle cx="176" cy="256" r="6.5" fill="#ff3b30" stroke="#240e0e" stroke-width="2"/>
    <circle cx="256" cy="200" r="5.5" fill="#ffd233" stroke="#241a08" stroke-width="2"/>
    <circle cx="256" cy="312" r="5.5" fill="#ffd233" stroke="#241a08" stroke-width="2"/>
  </g>

  <!-- QUAD 2 (BOTTOM 512..1024, 0..512): ALL 11 Non-Docking Pentagons OVERLAPPED! -->
  <rect x="512" y="0" width="512" height="512" fill="#788696"/>
  <polygon points="${fmtPts(hullBleed)}" fill="url(#dod_hull_bg)"/>
  <g clip-path="url(#dod_hull_clip)">
    <polygon points="${fmtPts(hullOuter)}" fill="url(#dod_hull_bg)" stroke="#2c3642" stroke-width="6"/>
    <polygon points="${fmtPts(hullTier1)}" fill="none" stroke="#cfdbe8" stroke-width="2.2" opacity="0.45"/>
    <polygon points="${fmtPts(hullTier2)}" fill="#778594" fill-opacity="0.52" stroke="#2f3a48" stroke-width="4.5"/>
    ${hullPentDetails}
    <polygon points="${fmtPts(hullTier3)}" fill="#5f6c7b" stroke="#232c38" stroke-width="4.5"/>
    <polygon points="${fmtPts(hullInner)}" fill="#3e4958" stroke="#a6b6c8" stroke-width="3"/>
    <circle cx="768" cy="256" r="24" fill="#222c38" stroke="#68e0ff" stroke-width="3.5"/>
    <circle cx="768" cy="256" r="9" fill="#8ef0ff"/>
  </g>

  <!-- QUAD 3 unused on Dodec, filled cleanly -->
  <rect x="0" y="512" width="512" height="512" fill="#5d6a78"/>

  ${buildStationBaySlotSvg()}
</svg>`;
}

// Dedicated Thargoid (#29) Horizontal Octagonal Saucer Atlas:
// Renders unified 8-sided upper dome and 8-sided ventral base aligned dead-on with the +Z FWD arrow
// (eliminating the 22.5-degree internal quad-split chord lines from f4/f5/f6 and f11/f12/f13!).
function buildThargoidAtlasSvg(): string {
  const outerR = 0.44 * 512; // 225.28px (matches X/Z [-164..164] with 0.06 pad)
  const domeR = (68 / 164) * outerR; // 93.41px (exact upper dome ring radius)

  // Vertex-forward octagon: k=0 is at angle -PI/2 (straight UP = +Z FWD arrow!)
  const makeOct = (cx: number, cy: number, r: number) => regularPolyPts(cx, cy, r, 8, -Math.PI / 2);

  // Build 8 sloped outer wedges on TOP quadrant matching exact crimson (#cc1e3a) / gunmetal (#5e6a78) alternation
  const topWedges: string[] = [];
  for (let k = 0; k < 8; k++) {
    // Stepping clockwise from -90° (+Z FWD): wedge 0 is front-right (f10 grey), wedge 1 is crimson (f0), etc.
    const a0 = -Math.PI / 2 + k * (Math.PI / 4);
    const a1 = a0 + Math.PI / 4;
    const isCrimson = k % 2 === 1;
    const fill = isCrimson ? 'url(#thg_red)' : 'url(#thg_slate)';
    const p0: [number, number] = [256 + Math.cos(a0) * domeR, 256 + Math.sin(a0) * domeR];
    const p1: [number, number] = [256 + Math.cos(a1) * domeR, 256 + Math.sin(a1) * domeR];
    const p2: [number, number] = [256 + Math.cos(a1) * (outerR + 14), 256 + Math.sin(a1) * (outerR + 14)];
    const p3: [number, number] = [256 + Math.cos(a0) * (outerR + 14), 256 + Math.sin(a0) * (outerR + 14)];
    topWedges.push(`<polygon points="${fmtPts([p0, p1, p2, p3])}" fill="${fill}" stroke="#16221c" stroke-width="3.5"/>`);

    // Glowing emerald bio-vein along each octagon vertex ridge & crimson energy pod centered in each wedge
    const vx2 = 256 + Math.cos(a0) * (outerR * 0.97);
    const vy2 = 256 + Math.sin(a0) * (outerR * 0.97);
    const vx1 = 256 + Math.cos(a0) * (domeR * 0.56);
    const vy1 = 256 + Math.sin(a0) * (domeR * 0.56);
    topWedges.push(`<line x1="${vx1.toFixed(1)}" y1="${vy1.toFixed(1)}" x2="${vx2.toFixed(1)}" y2="${vy2.toFixed(1)}" stroke="#3aff9a" stroke-width="4" opacity="0.86"/>`);

    const aMid = (a0 + a1) * 0.5;
    const px = 256 + Math.cos(aMid) * ((domeR + outerR) * 0.52);
    const py = 256 + Math.sin(aMid) * ((domeR + outerR) * 0.52);
    topWedges.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="12" fill="${isCrimson ? '#220a14' : '#c81c3a'}" stroke="#3aff9a" stroke-width="2.5"/>`);
  }

  // Build 8-fold radial bio-veins on BOTTOM flat 8-sided carapace aligned straight with +Z FWD arrow
  const botSpokes: string[] = [];
  for (let k = 0; k < 8; k++) {
    const a0 = -Math.PI / 2 + k * (Math.PI / 4);
    const vx1 = 768 + Math.cos(a0) * 52;
    const vy1 = 256 + Math.sin(a0) * 52;
    const vx2 = 768 + Math.cos(a0) * (outerR * 0.96);
    const vy2 = 256 + Math.sin(a0) * (outerR * 0.96);
    botSpokes.push(`<line x1="${vx1.toFixed(1)}" y1="${vy1.toFixed(1)}" x2="${vx2.toFixed(1)}" y2="${vy2.toFixed(1)}" stroke="#3aff9a" stroke-width="3.6" opacity="0.78"/>`);
    const aMid = a0 + Math.PI / 8;
    const px = 768 + Math.cos(aMid) * (outerR * 0.68);
    const py = 256 + Math.sin(aMid) * (outerR * 0.68);
    botSpokes.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="10" fill="#d41e3c" stroke="#3aff9a" stroke-width="2.2"/>`);
  }

  const topOuterOct = makeOct(256, 256, outerR);
  const topDomeOct = makeOct(256, 256, domeR);
  const topDomeInner = makeOct(256, 256, domeR * 0.68);
  const botOuterOct = makeOct(768, 256, outerR);
  const botMidOct = makeOct(768, 256, outerR * 0.78);
  const botInnerOct = makeOct(768, 256, outerR * 0.45);

  // Ventral Thargon launch bay rail coords in BOTTOM quad: x = ±64, z = ±80 -> SVG dx = ±87.9, dy = ±109.9
  const railDx = (64 / 164) * outerR;
  const railDy = (80 / 164) * outerR;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="thg_red" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#e82e4c"/>
      <stop offset="100%" stop-color="#8e1226"/>
    </radialGradient>
    <radialGradient id="thg_slate" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#768392"/>
      <stop offset="100%" stop-color="#424c58"/>
    </radialGradient>
    <radialGradient id="thg_dome" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#525e6b"/>
      <stop offset="70%" stop-color="#3a434e"/>
      <stop offset="100%" stop-color="#272f38"/>
    </radialGradient>
    <clipPath id="thg_top_clip"><polygon points="${fmtPts(makeOct(256, 256, outerR + 12))}"/></clipPath>
    <clipPath id="thg_bot_clip"><polygon points="${fmtPts(makeOct(768, 256, outerR + 12))}"/></clipPath>
  </defs>

  <rect width="1024" height="1024" fill="#2c343e"/>

  <!-- QUAD 1 (TOP 0..512, 0..512): Upper 8-Sided Saucer Dome aligned straight with +Z FWD -->
  <g clip-path="url(#thg_top_clip)">
    ${topWedges.join('\n')}
    <polygon points="${fmtPts(topOuterOct)}" fill="none" stroke="#3aff9a" stroke-width="4" opacity="0.72"/>
    <!-- Seamless unified upper 8-sided dome polygon (zero 22.5° internal split lines!) -->
    <polygon points="${fmtPts(topDomeOct)}" fill="url(#thg_dome)" stroke="#3aff9a" stroke-width="4.5"/>
    <polygon points="${fmtPts(topDomeInner)}" fill="none" stroke="#ff3868" stroke-width="3.5" opacity="0.88"/>
    <!-- Forward +Z alien apex sensor chevron pointing straight toward FWD arrow -->
    <polygon points="256,168 272,202 256,192 240,202" fill="#3aff9a" opacity="0.92"/>
    <!-- Central pulsing alien ocular reactor core -->
    <circle cx="256" cy="256" r="42" fill="#140812" stroke="#3aff9a" stroke-width="4"/>
    <circle cx="256" cy="256" r="24" fill="#4cffaa"/>
    <circle cx="256" cy="256" r="10" fill="#ffffff"/>
  </g>

  <!-- QUAD 2 (BOTTOM 512..1024, 0..512): Ventral 8-Sided Carapace & Thargon Launch Bay aligned with +Z FWD -->
  <g clip-path="url(#thg_bot_clip)">
    <polygon points="${fmtPts(makeOct(768, 256, outerR + 14))}" fill="url(#thg_dome)"/>
    <polygon points="${fmtPts(botOuterOct)}" fill="none" stroke="#3aff9a" stroke-width="4.5" opacity="0.75"/>
    <polygon points="${fmtPts(botMidOct)}" fill="none" stroke="#ff3868" stroke-width="3.5" opacity="0.78"/>
    ${botSpokes.join('\n')}
    <polygon points="${fmtPts(botInnerOct)}" fill="#262e38" stroke="#3aff9a" stroke-width="3.5"/>
    <!-- Ventral Thargon drone launch bay glowing frame aligned along Z -->
    <rect x="${(768 - railDx).toFixed(1)}" y="${(256 - railDy).toFixed(1)}" width="${(railDx * 2).toFixed(1)}" height="${(railDy * 2).toFixed(1)}" fill="#141a20" fill-opacity="0.62" stroke="#5affae" stroke-width="3.5" stroke-dasharray="14 8"/>
    <circle cx="768" cy="256" r="36" fill="#120810" stroke="#3aff9a" stroke-width="4"/>
    <circle cx="768" cy="256" r="18" fill="#4cffaa"/>
    <circle cx="768" cy="256" r="8" fill="#ffffff"/>
  </g>
</svg>`;
}

// Thargon (#30) — Horizontal Pentagonal Alien Interceptor Drone
function renderThargonHeroOverlay(): string {
  const drawDrone = (ox: number) => `
    <g transform="translate(${ox}, 0)">
      <!-- Forward alien bio-vein chevrons converging on +Z nose (256, 31) -->
      <path d="M 256,56 L 146,246 L 196,422 M 256,56 L 366,246 L 316,422" fill="none" stroke="#3aff9a" stroke-width="4.5" opacity="0.86"/>
      <path d="M 256,110 L 190,262 L 222,402 M 256,110 L 322,262 L 290,402" fill="none" stroke="#ff2e5c" stroke-width="3.2" opacity="0.82"/>
      <line x1="256" y1="54" x2="256" y2="418" stroke="#3aff9a" stroke-width="3.5" opacity="0.78"/>
      <!-- Raised dorsal/ventral alien ocular core -->
      <circle cx="256" cy="316" r="46" fill="#180a14" stroke="#3aff9a" stroke-width="4"/>
      <circle cx="256" cy="316" r="24" fill="#ff2e5c" stroke="#3aff9a" stroke-width="2.5"/>
      <circle cx="256" cy="316" r="10" fill="#a8ffd2"/>
    </g>
  `;
  return drawDrone(0) + drawDrone(512);
}

// Sidewinder (#17) — Industrial Hazard Scout
function renderSidewinderHeroOverlay(): string {
  return `
    <!-- Armored triangular cockpit glass -->
    <polygon points="256,162 292,250 220,250" fill="#0d1b2a" stroke="#221a10" stroke-width="4"/>
    <polygon points="256,174 282,242 230,242" fill="#2c7ec4"/>
    <polygon points="256,178 266,238 236,238" fill="#82e2ff" opacity="0.45"/>
    <line x1="256" y1="164" x2="256" y2="250" stroke="#18202c" stroke-width="3.5"/>
    <!-- Black tactical hazard chevrons along leading wings -->
    <g fill="#1c1a16" opacity="0.86">
      <polygon points="150,74 176,74 114,228 96,228"/>
      <polygon points="362,74 336,74 398,228 416,228"/>
      <rect x="206" y="340" width="100" height="16"/>
      <rect x="220" y="368" width="72" height="12"/>
    </g>
    <text x="256" y="424" fill="#1b1812" font-family="monospace" font-weight="bold" font-size="22" text-anchor="middle" letter-spacing="3">SIDEWINDER</text>
  `;
}

// Python (#12 Trader & #26 Pirate Freighter)
function renderPythonHeroOverlay(isPirate: boolean): string {
  const markings = isPirate
    ? `
      <!-- Pirate jagged teeth & red slash across forward nose -->
      <polygon points="212,150 238,170 218,195 244,218 224,244 256,220 288,244 268,218 294,195 274,170 300,150 256,120" fill="#b81420" stroke="#16080a" stroke-width="3"/>
      <polygon points="222,162 240,178 228,196 248,210 256,182 264,210 284,196 272,178 290,162 256,138" fill="#fff7e2"/>
      <text x="256" y="316" fill="#180a0c" font-family="monospace" font-weight="bold" font-size="24" text-anchor="middle" letter-spacing="4">RAIDER</text>
    `
    : `
      <!-- Industrial bulk freighter cargo hatch lines & registration -->
      <rect x="218" y="182" width="76" height="58" fill="#152436" stroke="#c8d6e4" stroke-width="3"/>
      <line x1="256" y1="182" x2="256" y2="240" stroke="#7dd4ff" stroke-width="2.5"/>
      <rect x="172" y="294" width="168" height="22" fill="#1c1a14" opacity="0.82"/>
      <text x="256" y="311" fill="#ffd233" font-family="monospace" font-weight="bold" font-size="18" text-anchor="middle" letter-spacing="4">PYTHON CARGO</text>
    `;
  return markings;
}

// Cargo Canister (#5) & Missile (#1) & Escape Capsule (#3)
function renderUtilityHeroOverlay(shipId: number): string {
  if (shipId === ShipType.CARGO) {
    return `
      <!-- Industrial yellow/black cargo hazard bands on top & bottom -->
      <rect x="96" y="190" width="320" height="28" fill="#ffd233" stroke="#1a1a1a" stroke-width="3"/>
      <text x="256" y="211" fill="#141414" font-family="monospace" font-weight="bold" font-size="20" text-anchor="middle" letter-spacing="5">CARGO POD</text>
      <rect x="608" y="190" width="320" height="28" fill="#ffd233" stroke="#1a1a1a" stroke-width="3"/>
      <text x="768" y="211" fill="#141414" font-family="monospace" font-weight="bold" font-size="20" text-anchor="middle" letter-spacing="5">CARGO POD</text>
    `;
  }
  if (shipId === ShipType.MISSILE) {
    return `
      <!-- Tactical yellow warhead arming ring -->
      <rect x="120" y="156" width="272" height="26" fill="#ffd233" stroke="#141414" stroke-width="3"/>
      <rect x="632" y="156" width="272" height="26" fill="#ffd233" stroke="#141414" stroke-width="3"/>
    `;
  }
  if (shipId === ShipType.ESCAPE_CAPSULE) {
    // Rotated Escape Capsule: horizontal flat belly (BOTTOM) & symmetric dorsal pyramid peak (TOP)
    // Top ridge sits at x=256 from nose (256,31) to apex (256,369); left/right slopes span x=31..481
    return `
      <!-- Forward rescue viewport glass near nose on TOP -->
      <polygon points="256,120 296,192 256,210 216,192" fill="#0d1c2e" stroke="#f4f8ff" stroke-width="3"/>
      <polygon points="256,130 286,188 256,202 226,188" fill="#2c84d6"/>
      <line x1="256" y1="120" x2="256" y2="210" stroke="#142030" stroke-width="3.5"/>
      <!-- High-visibility white rescue band + RESCUE lettering on dorsal sides -->
      <rect x="86" y="250" width="340" height="36" fill="#ffffff" stroke="#181010" stroke-width="3.5"/>
      <text x="256" y="275" fill="#c81e24" font-family="monospace" font-weight="bold" font-size="24" text-anchor="middle" letter-spacing="5">RESCUE</text>
      <!-- International rescue emblem on dorsal crest -->
      <g transform="translate(256, 336)">
        <circle cx="0" cy="0" r="24" fill="#ffffff" stroke="#181010" stroke-width="3"/>
        <rect x="-13" y="-4.5" width="26" height="9" fill="#d41e24"/>
        <rect x="-4.5" y="-13" width="9" height="26" fill="#d41e24"/>
      </g>
      <!-- Ventral flat emergency hatch & RESCUE stencil (BOTTOM quadrant +512, 0) -->
      <rect x="652" y="286" width="232" height="36" fill="#ffffff" stroke="#181010" stroke-width="3.5"/>
      <text x="768" y="311" fill="#c81e24" font-family="monospace" font-weight="bold" font-size="24" text-anchor="middle" letter-spacing="5">RESCUE</text>
      <rect x="708" y="352" width="120" height="72" fill="#541218" stroke="#ffd233" stroke-width="3" stroke-dasharray="10 6"/>
    `;
  }
  return '';
}

// Generic dorsal cockpit + racing accent for other sleek combat/trader ships without a dedicated overlay
function renderClassHeroOverlay(shipId: number, faces: ProjectedFaceInfo[]): string {
  const hasExplicitGlass = faces.some(f => f.face.material === 'GLASS');
  const topFaces = faces.filter(f => f.view === 'TOP' && f.face.material === 'HULL');
  if (topFaces.length === 0) return '';

  // Ships like Fer-de-Lance, Krait, Cobra MkI, Constrictor, Boa, Anaconda, Gecko, Moray get a sleek dorsal bridge + trim
  if (
    shipId === ShipType.FER_DE_LANCE ||
    shipId === ShipType.COBRA1 ||
    shipId === ShipType.KRAIT ||
    shipId === ShipType.CONSTRICTOR ||
    shipId === ShipType.BOA ||
    shipId === ShipType.ANACONDA ||
    shipId === ShipType.GECKO ||
    shipId === ShipType.MORAY ||
    shipId === ShipType.TRANSPORTER ||
    shipId === ShipType.WORM
  ) {
    const accent =
      shipId === ShipType.FER_DE_LANCE ? '#d92630'
      : shipId === ShipType.ANACONDA ? '#68f078'
      : shipId === ShipType.CONSTRICTOR ? '#ffd233'
      : '#eaf4ff';

    const bridge = hasExplicitGlass
      ? ''
      : `
        <polygon points="256,142 284,218 256,238 228,218" fill="#0b1726" stroke="#223244" stroke-width="3.5"/>
        <polygon points="256,152 276,214 256,228 236,214" fill="#2b7ac4"/>
        <polygon points="256,156 266,210 242,210" fill="#82e2ff" opacity="0.45"/>
        <line x1="256" y1="142" x2="256" y2="238" stroke="#142030" stroke-width="3"/>
      `;

    return `
      ${bridge}
      <line x1="256" y1="90" x2="256" y2="465" stroke="${accent}" stroke-width="4" opacity="0.42" stroke-dasharray="28 12"/>
      <polygon points="186,280 202,280 174,450 158,450" fill="${accent}" opacity="0.58"/>
      <polygon points="326,280 310,280 338,450 354,450" fill="${accent}" opacity="0.58"/>
    `;
  }
  return '';
}

export function buildShipAtlasSvg(shipId: number, model: ShipModel3D): string {
  // Space stations & Thargoid saucer use dedicated unified atlases
  if (shipId === ShipType.CORIOLIS) {
    return buildCoriolisAtlasSvg();
  }
  if (shipId === ShipType.DODEC) {
    return buildDodecAtlasSvg();
  }
  if (shipId === ShipType.THARGOID) {
    return buildThargoidAtlasSvg();
  }

  const bounds = computeShipBounds(model);
  const faces = projectAllFaces(shipId, model, bounds);
  const defs: string[] = [];

  // Sort so smaller floating decals paint AFTER larger hull faces in the SVG too
  const sorted = [...faces].sort((a, b) => {
    const areaA = (a.maxX - a.minX) * (a.maxY - a.minY);
    const areaB = (b.maxX - b.minX) * (b.maxY - b.minY);
    return areaB - areaA;
  });

  const hullVerts = findMainHullVertices(model);
  const baseLayer = sorted.map(pf => renderBaseFaceSvg(shipId, pf, defs, hullVerts)).join('\n');

  let heroLayer = '';
  if (shipId === ShipType.COBRA3) {
    heroLayer = renderCobra3HeroOverlay(false);
  } else if (shipId === ShipType.COBRA3_LONE) {
    heroLayer = renderCobra3HeroOverlay(true);
  } else if (shipId === ShipType.VIPER) {
    heroLayer = renderViperHeroOverlay();
  } else if (shipId === ShipType.THARGLET) {
    heroLayer = renderThargonHeroOverlay();
  } else if (shipId === ShipType.SIDEWINDER) {
    heroLayer = renderSidewinderHeroOverlay();
  } else if (shipId === ShipType.PYTHON) {
    heroLayer = renderPythonHeroOverlay(false);
  } else if (shipId === ShipType.PYTHON_LONE) {
    heroLayer = renderPythonHeroOverlay(true);
  } else if (
    shipId === ShipType.CARGO ||
    shipId === ShipType.MISSILE ||
    shipId === ShipType.ESCAPE_CAPSULE
  ) {
    heroLayer = renderUtilityHeroOverlay(shipId);
  } else {
    heroLayer = renderClassHeroOverlay(shipId, faces);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>${defs.join('\n')}</defs>
  <rect width="1024" height="1024" fill="#1c232d"/>
  ${baseLayer}
  ${heroLayer}
</svg>`;
}

// ============================================================================
// COLOR-STRIPPED DARK-LINE MATERIAL MAP GENERATOR (SPECULAR + HEIGHT + BUMP)
// ============================================================================
// Automatically extracts all dark panel seams, rivets, mullions, and recessed
// grooves from the rasterized SVG atlas WITHOUT color tinting, producing a
// packed RGBA texture for physically-motivated metallic shading in SHIP_FRAG:
//   R = Bump Normal X (128 = flat)
//   G = Bump Normal Y (128 = flat)
//   B = Surface Height / Cavity AO (255 = flat alloy, 0 = deep recessed line)
//   A = Specular Mask (255 = shiny metal/glass, 0 = matte non-specular dark line)
function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Reusable scratch buffers to eliminate per-ship GC churn during pre-warming
let scratchSize = 0;
let scratchLum = new Float32Array(0);
let scratchSat = new Float32Array(0);
let scratchTmp = new Float32Array(0);
let scratchBlur = new Float32Array(0);
let scratchHeight = new Float32Array(0);
let scratchSpec = new Uint8Array(0);

function ensureScratchBuffers(n: number): void {
  if (scratchSize === n) return;
  scratchSize = n;
  scratchLum = new Float32Array(n);
  scratchSat = new Float32Array(n);
  scratchTmp = new Float32Array(n);
  scratchBlur = new Float32Array(n);
  scratchHeight = new Float32Array(n);
  scratchSpec = new Uint8Array(n);
}

export function buildHullMaterialMap(src: ImageData): ImageData {
  const w = src.width;
  const h = src.height;
  const n = w * h;
  const data = src.data;

  ensureScratchBuffers(n);
  const lum = scratchLum;
  const sat = scratchSat;
  const tmp = scratchTmp;
  const blur = scratchBlur;
  const height = scratchHeight;
  const specMask = scratchSpec;

  // 1. Strip RGB color down to perceived luminance (Rec. 709) and saturation
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = data[o] / 255;
    const g = data[o + 1] / 255;
    const b = data[o + 2] / 255;
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    lum[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sat[i] = maxC > 0.001 ? (maxC - minC) / maxC : 0;
  }

  // 2. Separable sliding-window box blur scaled to atlas resolution
  //    to detect local dark grooves/rivets drawn across any colored hull face
  const radius = Math.max(4, Math.round(w * (8 / 1024)));
  const invSpan = 1 / (radius * 2 + 1);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = lum[row] * (radius + 1);
    for (let x = 1; x <= radius; x++) {
      sum += lum[row + (x < w ? x : w - 1)];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum * invSpan;
      const xAdd = x + radius + 1 < w ? x + radius + 1 : w - 1;
      const xSub = x - radius > 0 ? x - radius : 0;
      sum += lum[row + xAdd] - lum[row + xSub];
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = tmp[x] * (radius + 1);
    for (let y = 1; y <= radius; y++) {
      sum += tmp[(y < h ? y : h - 1) * w + x];
    }
    for (let y = 0; y < h; y++) {
      blur[y * w + x] = sum * invSpan;
      const yAdd = y + radius + 1 < h ? y + radius + 1 : h - 1;
      const ySub = y - radius > 0 ? y - radius : 0;
      sum += tmp[yAdd * w + x] - tmp[ySub * w + x];
    }
  }

  // 3. Extract pure dark-line groove mask (0 = reflective metal, 1 = matte recessed line)
  for (let i = 0; i < n; i++) {
    const l = lum[i];
    const s = sat[i];

    // Deep near-black frames/mullions/outlines (catches tinted blacks like #091526, #131c28, #182738)
    const deepBlack = 1 - smoothstep01(0.06, 0.175, l);

    // Neutral dark ink (charcoal seams/vents/rivets; spares saturated crimson/blue/emerald paint)
    const neutralWeight = 1 - smoothstep01(0.32, 0.68, s);
    const darkInk = (1 - smoothstep01(0.14, 0.30, l)) * neutralWeight;

    // Local valley detector (thin dark seams & rivets relative to surrounding alloy plate)
    const localDrop = blur[i] > l ? blur[i] - l : 0;
    const valleyLine = smoothstep01(0.04, 0.19, localDrop) * (1 - smoothstep01(0.62, 0.88, l));

    const groove = Math.min(1, Math.max(deepBlack, darkInk, valleyLine));
    const hVal = 1 - groove;
    height[i] = hVal;
    specMask[i] = Math.round(hVal * 255);
  }

  // 4. 3x3 tent smoothing on height so engraved groove bevels slope smoothly
  const smoothHeight = tmp;
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? (y - 1) * w : 0;
    const y0 = y * w;
    const yp = y + 1 < h ? (y + 1) * w : (h - 1) * w;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x + 1 < w ? x + 1 : w - 1;
      smoothHeight[y0 + x] =
        (height[ym + xm] + height[ym + x] * 2 + height[ym + xp] +
          height[y0 + xm] * 2 + height[y0 + x] * 4 + height[y0 + xp] * 2 +
          height[yp + xm] + height[yp + x] * 2 + height[yp + xp]) * (1 / 16);
    }
  }

  // 5. Sobel normal gradient + pack RGBA (bumpX, bumpY, height/AO, specMask)
  const out = new Uint8ClampedArray(n * 4);
  const slopeStrength = 0.92;
  for (let y = 0; y < h; y++) {
    const ym = y > 0 ? (y - 1) * w : 0;
    const y0 = y * w;
    const yp = y + 1 < h ? (y + 1) * w : (h - 1) * w;
    for (let x = 0; x < w; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x + 1 < w ? x + 1 : w - 1;

      const tl = smoothHeight[ym + xm];
      const t = smoothHeight[ym + x];
      const tr = smoothHeight[ym + xp];
      const ml = smoothHeight[y0 + xm];
      const mr = smoothHeight[y0 + xp];
      const bl = smoothHeight[yp + xm];
      const b = smoothHeight[yp + x];
      const br = smoothHeight[yp + xp];

      // Positive dH/dx means surface rises to the right -> normal tilts left (-x)
      const dHdx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const dHdy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = Math.max(-1, Math.min(1, -dHdx * slopeStrength));
      const ny = Math.max(-1, Math.min(1, -dHdy * slopeStrength));

      const i = y0 + x;
      const o = i * 4;
      out[o] = Math.round((nx * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round(smoothHeight[i] * 255);
      out[o + 3] = specMask[i];
    }
  }

  return new ImageData(out, w, h);
}

// ============================================================================
// SHARED CROSS-CONTEXT CPU ATLAS CACHE & IDLE PRE-WARMING QUEUE
// ============================================================================
interface CpuAtlasAssets {
  albedo: HTMLCanvasElement;
  mask: HTMLCanvasElement;
}

const HERO_ATLAS_IDS = new Set<number>([
  ShipType.COBRA3,
  ShipType.COBRA3_LONE,
  ShipType.CORIOLIS,
  ShipType.DODEC,
  ShipType.VIPER,
  ShipType.SIDEWINDER,
  ShipType.PYTHON,
  ShipType.PYTHON_LONE,
  ShipType.THARGOID,
  ShipType.THARGLET,
  ShipType.ASP2,
  ShipType.FER_DE_LANCE,
  ShipType.CONSTRICTOR,
  ShipType.COUGAR,
]);

const PREWARM_PRIORITY: number[] = [
  ShipType.COBRA3,
  ShipType.CORIOLIS,
  ShipType.DODEC,
  ShipType.VIPER,
  ShipType.THARGOID,
  ShipType.PYTHON,
  ShipType.SIDEWINDER,
  ShipType.COBRA3_LONE,
  ShipType.PYTHON_LONE,
  ShipType.THARGLET,
  ShipType.MISSILE,
  ShipType.CARGO,
  ShipType.ASP2,
  ShipType.FER_DE_LANCE,
  ShipType.CONSTRICTOR,
  ShipType.COUGAR,
];

const MASK_SIZE = 512;
const sharedCpuCache = new Map<number, CpuAtlasAssets>();
const sharedInFlight = new Map<number, Promise<CpuAtlasAssets | null>>();
let prewarmStarted = false;

function rasterizeShipAssets(shipId: number): Promise<CpuAtlasAssets | null> {
  const cached = sharedCpuCache.get(shipId);
  if (cached) return Promise.resolve(cached);

  const existing = sharedInFlight.get(shipId);
  if (existing) return existing;

  const model = SHIP_MODELS_3D[shipId];
  if (!model) return Promise.resolve(null);

  const promise = new Promise<CpuAtlasAssets | null>((resolve) => {
    const svgStr = buildShipAtlasSvg(shipId, model);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);
      const albedoSize = HERO_ATLAS_IDS.has(shipId) ? 1024 : 512;

      const albedo = document.createElement('canvas');
      albedo.width = albedoSize;
      albedo.height = albedoSize;
      const aCtx = albedo.getContext('2d');
      if (!aCtx) {
        sharedInFlight.delete(shipId);
        resolve(null);
        return;
      }
      aCtx.drawImage(img, 0, 0, albedoSize, albedoSize);

      const mask = document.createElement('canvas');
      mask.width = MASK_SIZE;
      mask.height = MASK_SIZE;
      const mCtx = mask.getContext('2d');
      if (!mCtx) {
        sharedInFlight.delete(shipId);
        resolve(null);
        return;
      }
      mCtx.drawImage(albedo, 0, 0, MASK_SIZE, MASK_SIZE);

      try {
        const srcData = mCtx.getImageData(0, 0, MASK_SIZE, MASK_SIZE);
        const matData = buildHullMaterialMap(srcData);
        mCtx.putImageData(matData, 0, 0);
      } catch {
        // Leave neutral fallback mask if readback fails
        mCtx.fillStyle = 'rgba(128,128,255,1)';
        mCtx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
      }

      const assets: CpuAtlasAssets = { albedo, mask };
      sharedCpuCache.set(shipId, assets);
      sharedInFlight.delete(shipId);
      resolve(assets);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      sharedInFlight.delete(shipId);
      resolve(null);
    };

    img.src = url;
  });

  sharedInFlight.set(shipId, promise);
  return promise;
}

export function prewarmShipAtlases(): void {
  if (prewarmStarted || typeof document === 'undefined') return;
  prewarmStarted = true;

  const seen = new Set<number>();
  const queue: number[] = [];
  for (const id of PREWARM_PRIORITY) {
    if (SHIP_MODELS_3D[id] && !seen.has(id)) {
      seen.add(id);
      queue.push(id);
    }
  }
  for (const key of Object.keys(SHIP_MODELS_3D)) {
    const id = Number(key);
    if (!seen.has(id)) {
      seen.add(id);
      queue.push(id);
    }
  }

  let idx = 0;
  const scheduleNext = (cb: () => void) => {
    const win = window as Window & {
      requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(cb, { timeout: 250 });
    } else {
      window.setTimeout(cb, 24);
    }
  };

  const step = () => {
    while (idx < queue.length) {
      const id = queue[idx++];
      if (!sharedCpuCache.has(id) && !sharedInFlight.has(id)) {
        void rasterizeShipAssets(id).then(() => {
          if (idx < queue.length) scheduleNext(step);
        });
        return;
      }
    }
  };

  scheduleNext(step);
}

// ============================================================================
// PER-CONTEXT WEBGL2 TEXTURE CACHE (SYNCHRONOUS UPLOAD FROM SHARED CPU CACHE)
// ============================================================================
interface AtlasEntry {
  texture: WebGLTexture;
  maskTexture: WebGLTexture;
}

export class ShipTextureAtlasCache {
  private entries = new Map<number, AtlasEntry>();
  private loading = new Set<number>();
  private fallbackTex: WebGLTexture;
  private fallbackMaskTex: WebGLTexture;
  private disposed = false;
  private maxAniso = 1;
  private anisoExt: EXT_texture_filter_anisotropic | null = null;

  constructor(private gl: WebGL2RenderingContext) {
    this.anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
    if (this.anisoExt) {
      this.maxAniso = Math.min(8, gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1);
    }

    // 1x1 white fallback albedo texture used only before a ship's atlas is pre-warmed
    this.fallbackTex = this.createFallbackTex(255, 255, 255, 255);
    // 1x1 neutral material mask fallback: flat normal (128,128), full height (255), full specular (255)
    this.fallbackMaskTex = this.createFallbackTex(128, 128, 255, 255);

    // Begin idle background pre-warming of hero ships & stations immediately on startup
    prewarmShipAtlases();
  }

  private createFallbackTex(r: number, g: number, b: number, a: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([r, g, b, a])
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  private uploadCanvasTex(canvas: HTMLCanvasElement): WebGLTexture | null {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.anisoExt && this.maxAniso > 1) {
      gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  private uploadEntry(shipId: number, assets: CpuAtlasAssets): AtlasEntry | null {
    if (this.disposed) return null;
    const existing = this.entries.get(shipId);
    if (existing) return existing;

    const texture = this.uploadCanvasTex(assets.albedo);
    if (!texture) return null;
    const maskTexture = this.uploadCanvasTex(assets.mask);
    if (!maskTexture) {
      this.gl.deleteTexture(texture);
      return null;
    }

    const entry: AtlasEntry = { texture, maskTexture };
    this.entries.set(shipId, entry);
    return entry;
  }

  prefetch(shipId: number): void {
    if (this.disposed || this.entries.has(shipId) || this.loading.has(shipId)) return;
    const cached = sharedCpuCache.get(shipId);
    if (cached) {
      this.uploadEntry(shipId, cached);
      return;
    }
    this.loading.add(shipId);
    void rasterizeShipAssets(shipId).then((assets) => {
      this.loading.delete(shipId);
      if (assets && !this.disposed) {
        this.uploadEntry(shipId, assets);
      }
    });
  }

  // Returns { texture, maskTexture, ready }:
  // If already uploaded OR already in the shared pre-warmed CPU cache, returns ready=true on frame 1!
  get(shipId: number): { texture: WebGLTexture; maskTexture: WebGLTexture; ready: boolean } {
    const existing = this.entries.get(shipId);
    if (existing) {
      return { texture: existing.texture, maskTexture: existing.maskTexture, ready: true };
    }

    const cpuReady = sharedCpuCache.get(shipId);
    if (cpuReady) {
      const uploaded = this.uploadEntry(shipId, cpuReady);
      if (uploaded) {
        return { texture: uploaded.texture, maskTexture: uploaded.maskTexture, ready: true };
      }
    }

    this.prefetch(shipId);
    return { texture: this.fallbackTex, maskTexture: this.fallbackMaskTex, ready: false };
  }

  dispose(): void {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      this.gl.deleteTexture(entry.texture);
      this.gl.deleteTexture(entry.maskTexture);
    }
    this.entries.clear();
    this.loading.clear();
    this.gl.deleteTexture(this.fallbackTex);
    this.gl.deleteTexture(this.fallbackMaskTex);
  }
}
