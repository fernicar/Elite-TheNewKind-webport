import React, { useRef, useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import { ShipType, FLG_ANGRY, FLG_HOSTILE, Condition, Screen } from '../types';
import { projectScannerBlip, shouldRenderFrame } from '../utils/space';
import { FPS_LIMIT_VALUES } from '../utils/storage';
import {
  SVG_DASH_H,
  SVG_DASH_W,
  SVG_DASHBOARD_LAYOUT_EVENT,
  SvgDashboardLayout,
  computeCircleCompensateX,
  getDashboardGridGeometry,
  loadSvgDashboardLayout,
} from './svgDashboardLayout';

const MAX_SCANNER_BLIPS = 32;

const checkTargetLocked = (target: any) => {
  if (!target) return false;
  return Math.abs(target.location.x) < 256 && Math.abs(target.location.y) < 256 && target.location.z > 0;
};

// Maximized layout constants in 512x160 vector space (minimal margin/padding, large high-legibility labels)
const L_BAR_X = 31;
const L_BAR_W = 67;
const L_BAR_H = 11;

const R_BAR_X = 414;
const R_BAR_W = 67;
const R_BAR_H = 11;

export const SvgDashboard = () => {
  const { flightState, commander, universe, targetIndex, missileArmed, ecmActive, condition, currentScreen, witchspace, settings } = useGame();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<SvgDashboardLayout>(() => loadSvgDashboardLayout());
  const [circleScaleX, setCircleScaleX] = useState(1);

  // Refs synced with latest game state for smooth zero-re-render RAF updates
  const flightStateRef = useRef(flightState);
  const commanderRef = useRef(commander);
  const targetIndexRef = useRef(targetIndex);
  const missileArmedRef = useRef(missileArmed);
  const ecmActiveRef = useRef(ecmActive);
  const conditionRef = useRef(condition);
  const currentScreenRef = useRef(currentScreen);
  const witchspaceRef = useRef(witchspace);
  const settingsRef = useRef(settings);
  const layoutRef = useRef(layout);
  const drawOnceRef = useRef<(() => void) | null>(null);

  useEffect(() => { layoutRef.current = layout; }, [layout]);

  // Listen for live layout updates applied from the Dashboard Tracer helper
  useEffect(() => {
    const onLayoutChange = (e: Event) => {
      const detail = (e as CustomEvent<SvgDashboardLayout>).detail;
      if (detail) {
        setLayout(detail);
        layoutRef.current = detail;
        drawOnceRef.current?.();
      } else {
        const next = loadSvgDashboardLayout();
        setLayout(next);
        layoutRef.current = next;
        drawOnceRef.current?.();
      }
    };
    window.addEventListener(SVG_DASHBOARD_LAYOUT_EVENT, onLayoutChange);
    return () => window.removeEventListener(SVG_DASHBOARD_LAYOUT_EVENT, onLayoutChange);
  }, []);

  // Measure actual dashboard aspect ratio so circular instruments (compass/safe) stay true circles
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const syncAspect = () => {
      const next = computeCircleCompensateX(el.clientWidth, el.clientHeight, SVG_DASH_W, SVG_DASH_H);
      setCircleScaleX((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    };
    syncAspect();
    const ro = new ResizeObserver(syncAspect);
    ro.observe(el);
    window.addEventListener('resize', syncAspect);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncAspect);
    };
  }, []);

  useEffect(() => { flightStateRef.current = flightState; }, [flightState]);
  useEffect(() => { commanderRef.current = commander; }, [commander]);
  useEffect(() => { targetIndexRef.current = targetIndex; }, [targetIndex]);
  useEffect(() => { missileArmedRef.current = missileArmed; }, [missileArmed]);
  useEffect(() => { ecmActiveRef.current = ecmActive; }, [ecmActive]);
  useEffect(() => { conditionRef.current = condition; }, [condition]);
  useEffect(() => { currentScreenRef.current = currentScreen; }, [currentScreen]);
  useEffect(() => { witchspaceRef.current = witchspace; }, [witchspace]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  // Direct SVG element refs for smooth 60fps updates
  const fsBarRef = useRef<SVGRectElement>(null);
  const asBarRef = useRef<SVGRectElement>(null);
  const fuBarRef = useRef<SVGRectElement>(null);
  const ctBarRef = useRef<SVGRectElement>(null);
  const ltBarRef = useRef<SVGRectElement>(null);
  const alBarRef = useRef<SVGRectElement>(null);

  const missileRefs = useRef<(SVGRectElement | null)[]>([]);

  const spBarRef = useRef<SVGRectElement>(null);
  const rlBarRef = useRef<SVGRectElement>(null);
  const dcBarRef = useRef<SVGRectElement>(null);
  const energyRefs = useRef<(SVGRectElement | null)[]>([]);

  const compassDotRef = useRef<SVGCircleElement>(null);
  const compassGlowRef = useRef<SVGCircleElement>(null);

  const condLampRef = useRef<SVGCircleElement>(null);
  const condRingRef = useRef<SVGCircleElement>(null);
  const safeTextRef = useRef<SVGTextElement>(null);

  const ecmBoxRef = useRef<SVGRectElement>(null);
  const ecmTextRef = useRef<SVGTextElement>(null);

  const blipStemRefs = useRef<(SVGLineElement | null)[]>([]);
  const blipBaseRefs = useRef<(SVGLineElement | null)[]>([]);
  const blipHeadRefs = useRef<(SVGRectElement | null)[]>([]);

  useEffect(() => {
    const setRightAlignedBar = (el: SVGRectElement | null, val: number, max: number) => {
      if (!el) return;
      const ratio = Math.max(0, Math.min(1, val / max));
      const w = ratio * L_BAR_W;
      el.setAttribute('x', (L_BAR_X + L_BAR_W - w).toFixed(2));
      el.setAttribute('width', w.toFixed(2));
    };

    const setLeftAlignedBar = (el: SVGRectElement | null, val: number, max: number) => {
      if (!el) return;
      const ratio = Math.max(0, Math.min(1, val / max));
      el.setAttribute('width', (ratio * R_BAR_W).toFixed(2));
    };

    const setCenterBar = (el: SVGRectElement | null, val: number, max: number) => {
      if (!el) return;
      const half = R_BAR_W / 2;
      const center = R_BAR_X + half;
      const ratio = Math.max(-1, Math.min(1, val / max));
      const w = Math.abs(ratio) * half;
      el.setAttribute('x', (ratio >= 0 ? center : center - w).toFixed(2));
      el.setAttribute('width', w.toFixed(2));
    };

    const drawFrame = () => {
      const fState = flightStateRef.current;
      const cmdr = commanderRef.current;
      const tIndex = targetIndexRef.current;
      const ecm = ecmActiveRef.current;
      const cond = conditionRef.current;
      const screen = currentScreenRef.current;
      const univ = universe.current;

      // Left gauges (fill right-to-left like classic Elite)
      setRightAlignedBar(fsBarRef.current, fState.frontShield, 255);
      setRightAlignedBar(asBarRef.current, fState.aftShield, 255);
      setRightAlignedBar(fuBarRef.current, cmdr.fuel, 70);
      setRightAlignedBar(ctBarRef.current, fState.cabinTemp, 255);
      setRightAlignedBar(ltBarRef.current, fState.laserTemp, 255);
      setRightAlignedBar(alBarRef.current, fState.altitude, 255);

      // Missile slots (4 cells)
      for (let i = 0; i < 4; i++) {
        const slot = missileRefs.current[i];
        if (!slot) continue;
        if (i >= 4 - cmdr.missiles) {
          const isActive = i === 4 - cmdr.missiles;
          let fill = '#22ee55';
          if (isActive && tIndex !== null && missileArmedRef.current) {
            fill = checkTargetLocked(univ[tIndex]) ? '#ff2a2a' : '#ffd426';
          }
          slot.setAttribute('fill', fill);
          slot.setAttribute('fill-opacity', '1');
        } else {
          slot.setAttribute('fill', '#1c2430');
          slot.setAttribute('fill-opacity', '0.85');
        }
      }

      // Right flight bars
      setLeftAlignedBar(spBarRef.current, fState.speed, 40);
      setCenterBar(rlBarRef.current, fState.roll, 31);
      setCenterBar(dcBarRef.current, fState.climb, 8);

      // 4 Energy banks
      for (let i = 0; i < 4; i++) {
        const bankEl = energyRefs.current[i];
        if (!bankEl) continue;
        const bankValue = Math.max(0, Math.min(64, fState.energy - (3 - i) * 64));
        const ratio = bankValue / 64;
        bankEl.setAttribute('width', (ratio * R_BAR_W).toFixed(2));
        bankEl.setAttribute('fill', fState.energy < 70 ? '#ff4422' : 'url(#svgAmberBar)');
      }

      // Compass dot (tracks Space Station or Planet; disabled in Witchspace)
      const cp = layoutRef.current.compass;
      const station = univ.find(u => u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC);
      const target = witchspaceRef.current ? undefined : (station || univ.find(u => u.type === ShipType.PLANET));
      if (target && compassDotRef.current && compassGlowRef.current) {
        const dist = Math.hypot(target.location.x, target.location.y, target.location.z);
        if (dist > 0) {
          const dx = target.location.x / dist;
          const dy = target.location.y / dist;
          const dz = target.location.z / dist;
          const dotX = cp.cx + dx * (cp.r * 0.78);
          const dotY = cp.cy - dy * (cp.r * 0.78);
          const color = dz >= 0 ? '#2bff66' : '#ff3333';
          compassDotRef.current.setAttribute('cx', dotX.toFixed(2));
          compassDotRef.current.setAttribute('cy', dotY.toFixed(2));
          compassDotRef.current.setAttribute('fill', color);
          compassDotRef.current.setAttribute('opacity', '1');
          compassGlowRef.current.setAttribute('cx', dotX.toFixed(2));
          compassGlowRef.current.setAttribute('cy', dotY.toFixed(2));
          compassGlowRef.current.setAttribute('fill', color);
          compassGlowRef.current.setAttribute('opacity', '0.38');
        }
      } else if (compassDotRef.current && compassGlowRef.current) {
        compassDotRef.current.setAttribute('opacity', '0');
        compassGlowRef.current.setAttribute('opacity', '0');
      }

      // Condition / Safe light (top-left of scanner)
      if (condLampRef.current && condRingRef.current && safeTextRef.current) {
        const blinkOff = (cond === Condition.RED || cond === Condition.YELLOW) && Math.floor(Date.now() / 250) % 2 === 0;
        if (cond === Condition.DOCKED) {
          condLampRef.current.setAttribute('fill', '#112a36');
          condRingRef.current.setAttribute('stroke', '#38bdf8');
          safeTextRef.current.setAttribute('opacity', '1');
        } else {
          safeTextRef.current.setAttribute('opacity', '0');
          let lampColor = '#22ee55';
          let ringColor = '#16a34a';
          if (cond === Condition.YELLOW) {
            lampColor = blinkOff ? '#3d2e05' : '#facc15';
            ringColor = blinkOff ? '#52400e' : '#eab308';
          } else if (cond === Condition.RED) {
            lampColor = blinkOff ? '#3d0808' : '#ff2a2a';
            ringColor = blinkOff ? '#5c1414' : '#ef4444';
          }
          condLampRef.current.setAttribute('fill', lampColor);
          condRingRef.current.setAttribute('stroke', ringColor);
        }
      }

      // ECM Annunciator (lit when active OR while viewing Dashboard Guide)
      const showEcm = ecm > 0 || screen === Screen.DASHBOARD_DOCS;
      if (ecmBoxRef.current && ecmTextRef.current) {
        if (showEcm) {
          const pulse = 0.82 + 0.18 * Math.sin(Date.now() * 0.014);
          ecmBoxRef.current.setAttribute('fill', '#0a3a4a');
          ecmBoxRef.current.setAttribute('stroke', '#38e8ff');
          ecmBoxRef.current.setAttribute('opacity', pulse.toFixed(2));
          ecmTextRef.current.setAttribute('fill', '#e0fbff');
          ecmTextRef.current.setAttribute('opacity', '1');
        } else {
          ecmBoxRef.current.setAttribute('fill', '#0e131a');
          ecmBoxRef.current.setAttribute('stroke', '#2a3444');
          ecmBoxRef.current.setAttribute('opacity', '1');
          ecmTextRef.current.setAttribute('fill', '#283344');
          ecmTextRef.current.setAttribute('opacity', '0.75');
        }
      }

      // 3D Scanner Blips (hidden when docked; shared projection + rim clamp in flight)
      let blipIdx = 0;
      if (cond !== Condition.DOCKED) {
      const policeFlash = Math.floor(Date.now() / 160) % 2 === 0;
      const gLayout = layoutRef.current.grid;
      const scannerBounds = { cx: gLayout.cx, cy: gLayout.cy, rx: gLayout.rx, ry: gLayout.ry };
      for (let i = 0; i < univ.length && blipIdx < MAX_SCANNER_BLIPS; i++) {
        const obj = univ[i];
        const proj = projectScannerBlip(obj, scannerBounds);
        if (!proj) continue;

        const { screenX, screenZ, screenH, outOfRange } = proj;

        let color = '#ffffff';
        if (i === tIndex) color = '#ff4dff';
        else if (obj.type === ShipType.CORIOLIS || obj.type === ShipType.DODEC) color = '#2bff66';
        else if (obj.type === ShipType.MISSILE) color = '#ff3838';
        else if (obj.type === ShipType.VIPER) color = (obj.flags & FLG_ANGRY) && !policeFlash ? '#ff4d6d' : '#38bdf8';
        else if (obj.flags & (FLG_ANGRY | FLG_HOSTILE)) color = '#ffd83b';

        const stem = blipStemRefs.current[blipIdx];
        const base = blipBaseRefs.current[blipIdx];
        const head = blipHeadRefs.current[blipIdx];
        if (stem && base && head) {
          stem.setAttribute('x1', screenX.toFixed(1));
          stem.setAttribute('y1', screenZ.toFixed(1));
          stem.setAttribute('x2', screenX.toFixed(1));
          stem.setAttribute('y2', screenH.toFixed(1));
          stem.setAttribute('stroke', color);
          stem.setAttribute('opacity', outOfRange ? '0.5' : '0.85');

          base.setAttribute('x1', (screenX - (outOfRange ? 2.6 : 1.8)).toFixed(1));
          base.setAttribute('y1', screenZ.toFixed(1));
          base.setAttribute('x2', (screenX + (outOfRange ? 2.6 : 1.8)).toFixed(1));
          base.setAttribute('y2', screenZ.toFixed(1));
          base.setAttribute('stroke', color);
          base.setAttribute('opacity', outOfRange ? '0.85' : '0.5');

          head.setAttribute('x', (screenX - 2.3).toFixed(1));
          head.setAttribute('y', (screenH - 1.7).toFixed(1));
          if (outOfRange) {
            head.setAttribute('fill', 'none');
            head.setAttribute('stroke', color);
            head.setAttribute('stroke-width', '1.1');
            head.setAttribute('opacity', '0.95');
          } else {
            head.setAttribute('fill', color);
            head.setAttribute('stroke', 'none');
            head.setAttribute('opacity', '1');
          }
        }
        blipIdx++;
      }
      }

      // Hide unused pooled blips
      for (let i = blipIdx; i < MAX_SCANNER_BLIPS; i++) {
        const stem = blipStemRefs.current[i];
        const base = blipBaseRefs.current[i];
        const head = blipHeadRefs.current[i];
        if (stem) stem.setAttribute('opacity', '0');
        if (base) base.setAttribute('opacity', '0');
        if (head) head.setAttribute('opacity', '0');
      }
    };

    drawOnceRef.current = drawFrame;
    drawFrame();

    if (condition === Condition.DOCKED) {
      return () => {
        drawOnceRef.current = null;
      };
    }

    let animId = 0;
    let lastFrameMs = 0;
    let isDisposed = false;

    const render = (nowMs: number) => {
      animId = 0;
      if (isDisposed || document.hidden) return;
      animId = requestAnimationFrame(render);

      const fpsCap = FPS_LIMIT_VALUES[settingsRef.current.fpsLimit] ?? 60;
      if (!shouldRenderFrame(nowMs, lastFrameMs, fpsCap)) return;
      lastFrameMs = nowMs;
      drawFrame();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId) {
          cancelAnimationFrame(animId);
          animId = 0;
        }
        lastFrameMs = 0;
      } else if (!isDisposed && !animId) {
        lastFrameMs = 0;
        animId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (!document.hidden) {
      animId = requestAnimationFrame(render);
    }

    return () => {
      isDisposed = true;
      drawOnceRef.current = null;
      if (animId) cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [universe, condition]);

  // Redraw once when docked state props change (e.g. buying fuel/missiles or opening Dashboard Guide)
  useEffect(() => {
    if (condition === Condition.DOCKED) {
      drawOnceRef.current?.();
    }
  }, [condition, currentScreen, commander.fuel, commander.missiles, flightState, ecmActive, targetIndex, missileArmed, witchspace, settings.fpsLimit, layout]);

  // Maximized gauge rows geometry (tight spacing, giant labels)
  const leftShieldRows = [
    { label: 'FS', barY: 5, textY: 19, ref: fsBarRef, fill: 'url(#svgGreenBar)' },
    { label: 'AS', barY: 23, textY: 37, ref: asBarRef, fill: 'url(#svgGreenBar)' },
  ];
  const leftSysRows = [
    { label: 'FU', barY: 46, textY: 60, ref: fuBarRef, fill: 'url(#svgAmberBar)' },
    { label: 'CT', barY: 67, textY: 81, ref: ctBarRef, fill: 'url(#svgRedBar)' },
    { label: 'LT', barY: 88, textY: 102, ref: ltBarRef, fill: 'url(#svgRedBar)' },
    { label: 'AL', barY: 109, textY: 123, ref: alBarRef, fill: 'url(#svgCyanBar)' },
  ];
  const rightFlightRows = [
    { label: 'SP', barY: 6, textY: 20, ref: spBarRef, centered: false },
    { label: 'RL', barY: 26, textY: 40, ref: rlBarRef, centered: true },
    { label: 'DC', barY: 46, textY: 60, ref: dcBarRef, centered: true },
  ];
  const energyBanks = [
    { cellY: 67, barY: 71, textY: 85 },
    { cellY: 90, barY: 94, textY: 108 },
    { cellY: 113, barY: 117, textY: 131 },
    { cellY: 136, barY: 140, textY: 154 },
  ];

  const { grid, coin, compass, ecm, safe, plate } = layout;
  const gridGeom = getDashboardGridGeometry(grid);
  const scaleXStr = circleScaleX.toFixed(4);
  const plateTopLeft = plate.cx - plate.topW / 2;
  const plateTopRight = plate.cx + plate.topW / 2;
  const plateBotLeft = plate.cx - plate.botW / 2;
  const plateBotRight = plate.cx + plate.botW / 2;

  return (
    <div ref={wrapperRef} className="w-full h-full pointer-events-none bg-[#090c12]">
      <svg
        data-capture-svg="dashboard"
        viewBox={`0 0 ${SVG_DASH_W} ${SVG_DASH_H}`}
        preserveAspectRatio="none"
        className="w-full h-full block select-none"
      >
        <defs>
          {/* Metallic Console Gradients */}
          <linearGradient id="svgChassis" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1c2330" />
            <stop offset="12%" stopColor="#11161f" />
            <stop offset="88%" stopColor="#0c1018" />
            <stop offset="100%" stopColor="#171d29" />
          </linearGradient>

          <linearGradient id="svgBayBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#080b10" />
            <stop offset="100%" stopColor="#0e131c" />
          </linearGradient>

          <linearGradient id="svgCoinWall" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1f2630" />
            <stop offset="10%" stopColor="#6c788a" />
            <stop offset="22%" stopColor="#cfd7e3" />
            <stop offset="34%" stopColor="#7a8799" />
            <stop offset="50%" stopColor="#b8c4d4" />
            <stop offset="68%" stopColor="#5e6a7d" />
            <stop offset="84%" stopColor="#9aa7b8" />
            <stop offset="94%" stopColor="#465161" />
            <stop offset="100%" stopColor="#191f28" />
          </linearGradient>

          <linearGradient id="svgPlate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9aa7b8" />
            <stop offset="50%" stopColor="#697689" />
            <stop offset="100%" stopColor="#424c5c" />
          </linearGradient>

          {/* CRT Radar & Compass Glass */}
          <radialGradient id="svgCoinPit" cx="50%" cy="44%" r="58%">
            <stop offset="0%" stopColor="#080102" />
            <stop offset="72%" stopColor="#020001" />
            <stop offset="100%" stopColor="#000000" />
          </radialGradient>

          <radialGradient id="svgCompassWell" cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#0c2648" />
            <stop offset="70%" stopColor="#061228" />
            <stop offset="100%" stopColor="#030812" />
          </radialGradient>

          {/* Illuminated Bar Gradients */}
          <linearGradient id="svgGreenBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6dff9a" />
            <stop offset="55%" stopColor="#1ee055" />
            <stop offset="100%" stopColor="#0d8a32" />
          </linearGradient>

          <linearGradient id="svgAmberBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff08a" />
            <stop offset="55%" stopColor="#f5b800" />
            <stop offset="100%" stopColor="#a86d00" />
          </linearGradient>

          <linearGradient id="svgRedBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff7b6b" />
            <stop offset="55%" stopColor="#ee2218" />
            <stop offset="100%" stopColor="#8c0d08" />
          </linearGradient>

          <linearGradient id="svgCyanBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#99f6ff" />
            <stop offset="55%" stopColor="#14d8ee" />
            <stop offset="100%" stopColor="#0a7f96" />
          </linearGradient>

          {/* Subtle Instrument Phosphor Glow */}
          <filter id="svgGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <clipPath id="svgScannerClip">
            <ellipse cx={grid.cx} cy={grid.cy} rx={grid.rx} ry={grid.ry} />
          </clipPath>
        </defs>

        {/* Main Bulkhead Frame */}
        <rect x="0" y="0" width="512" height="160" fill="url(#svgChassis)" />
        <line x1="0" y1="0.75" x2="512" y2="0.75" stroke="#475569" strokeWidth="1.5" />
        <line x1="0" y1="159.25" x2="512" y2="159.25" stroke="#05070a" strokeWidth="1.5" />

        {/* ================= LEFT INSTRUMENT BAY (Maximized Edge-to-Edge) ================= */}
        <rect x="1" y="1" width="100" height="158" rx="2" fill="#232c3b" stroke="#4b5a70" strokeWidth="1.1" />

        {/* Sub-bay 1: Shields (FS, AS) */}
        <rect x="2.5" y="2.5" width="97" height="38" rx="1.5" fill="url(#svgBayBg)" stroke="#334155" strokeWidth="0.9" />
        {leftShieldRows.map((row) => (
          <g key={row.label}>
            <text
              x={16.75}
              y={row.textY}
              textAnchor="middle"
              fill="#fbbf24"
              fontFamily="var(--app-font, monospace)"
              fontWeight="bold"
              fontSize="18.5"
              letterSpacing="-1.2"
            >
              {row.label}
            </text>
            <rect x={L_BAR_X} y={row.barY} width={L_BAR_W} height={L_BAR_H} rx="1" fill="#131924" stroke="#243042" strokeWidth="0.6" />
            <rect ref={row.ref} x={L_BAR_X} y={row.barY} width={L_BAR_W} height={L_BAR_H} rx="1" fill={row.fill} />
            <line x1={L_BAR_X} y1={row.barY + L_BAR_H + 2} x2={L_BAR_X + L_BAR_W} y2={row.barY + L_BAR_H + 2} stroke="#22c55e" strokeWidth="1.6" shapeRendering="crispEdges" opacity="0.95" />
          </g>
        ))}

        {/* Sub-bay 2: Systems (FU, CT, LT, AL) */}
        <rect x="2.5" y="42.5" width="97" height="86" rx="1.5" fill="url(#svgBayBg)" stroke="#334155" strokeWidth="0.9" />
        {leftSysRows.map((row) => (
          <g key={row.label}>
            <text
              x={16.75}
              y={row.textY}
              textAnchor="middle"
              fill="#fbbf24"
              fontFamily="var(--app-font, monospace)"
              fontWeight="bold"
              fontSize="18.5"
              letterSpacing="-1.2"
            >
              {row.label}
            </text>
            <rect x={L_BAR_X} y={row.barY} width={L_BAR_W} height={L_BAR_H} rx="1" fill="#131924" stroke="#243042" strokeWidth="0.6" />
            <rect ref={row.ref} x={L_BAR_X} y={row.barY} width={L_BAR_W} height={L_BAR_H} rx="1" fill={row.fill} />
            {/* Graduated green scale ticks */}
            <path
              d={`M${L_BAR_X} ${row.barY + L_BAR_H + 2.5} h${L_BAR_W} M${L_BAR_X} ${row.barY + L_BAR_H + 2.5} v-2.8 M${L_BAR_X + 16.75} ${row.barY + L_BAR_H + 2.5} v-2.8 M${L_BAR_X + 33.5} ${row.barY + L_BAR_H + 2.5} v-3.6 M${L_BAR_X + 50.25} ${row.barY + L_BAR_H + 2.5} v-2.8 M${L_BAR_X + L_BAR_W} ${row.barY + L_BAR_H + 2.5} v-2.8`}
              stroke="#22c55e"
              strokeWidth="1.6"
              fill="none"
              shapeRendering="crispEdges"
              opacity="0.95"
            />
          </g>
        ))}

        {/* Sub-bay 3: Missile Rack */}
        <rect x="2.5" y="130.5" width="97" height="27" rx="1.5" fill="url(#svgBayBg)" stroke="#334155" strokeWidth="0.9" />
        {/* Crisp Vector Missile Icon */}
        <g transform="translate(4, 136.5)">
          <polygon points="0,3 4,7.5 0,12 3,12 7,9 7,6 3,3" fill="#d97706" />
          <rect x="5" y="5.5" width="14" height="4" rx="0.6" fill="#f59e0b" />
          <polygon points="19,5.5 25,7.5 19,9.5" fill="#fde047" />
        </g>
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            ref={(el) => { missileRefs.current[i] = el; }}
            x={L_BAR_X + i * 17}
            y={137}
            width={15.2}
            height={14}
            rx="1.5"
            fill="#1c2430"
            stroke="#334155"
            strokeWidth="0.8"
          />
        ))}

        {/* ================= CENTER CONSOLE ================= */}
        {/* 1. Metallic Coin Base & Edge (behind red radar, plate, ECM, Safe, Compass) */}
        <g pointerEvents="none">
          <ellipse
            cx={coin.cx}
            cy={coin.cy + coin.wallH + 1.5}
            rx={coin.rx + 2}
            ry={coin.ry + 1}
            fill="#020305"
            opacity="0.9"
          />
          <path
            d={`M ${coin.cx - coin.rx} ${coin.cy} L ${coin.cx - coin.rx} ${coin.cy + coin.wallH} A ${coin.rx} ${coin.ry} 0 0 0 ${coin.cx + coin.rx} ${coin.cy + coin.wallH} L ${coin.cx + coin.rx} ${coin.cy} A ${coin.rx} ${coin.ry} 0 0 1 ${coin.cx - coin.rx} ${coin.cy} Z`}
            fill="url(#svgCoinWall)"
            stroke="#0b0f16"
            strokeWidth="1.2"
          />
          <path
            d={`M ${coin.cx - coin.rx + 1} ${coin.cy + 2} A ${coin.rx - 1} ${coin.ry - 0.5} 0 0 0 ${coin.cx + coin.rx - 1} ${coin.cy + 2}`}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="1.0"
            opacity="0.6"
          />
          <path
            d={`M ${coin.cx - coin.rx + 1} ${coin.cy + coin.wallH - 1} A ${coin.rx - 1} ${coin.ry - 0.5} 0 0 0 ${coin.cx + coin.rx - 1} ${coin.cy + coin.wallH - 1}`}
            fill="none"
            stroke="#05070b"
            strokeWidth="1.2"
            opacity="0.88"
          />
          <ellipse
            cx={coin.cx}
            cy={coin.cy}
            rx={coin.rx}
            ry={coin.ry}
            fill="#000000"
            stroke="#8f9db2"
            strokeWidth="1.6"
          />
        </g>

        {/* 2. Hovering Classic Elite Red Radar (solid black fill covers coin edge) */}
        <ellipse
          cx={grid.cx}
          cy={grid.cy}
          rx={grid.rx}
          ry={grid.ry}
          fill="#000000"
          stroke="#ee2222"
          strokeWidth="1.75"
        />

        <g clipPath="url(#svgScannerClip)">
          {/* Horizontal perspective dashed lines: 4 above, 1 center, 3 below (chunky pixel style) */}
          {gridGeom.horizLines.map((ln, idx) => (
            <line
              key={`h-${idx}`}
              x1={ln.x1.toFixed(1)}
              y1={ln.y.toFixed(1)}
              x2={ln.x2.toFixed(1)}
              y2={ln.y.toFixed(1)}
              stroke={ln.isCenter ? '#ff2a2a' : '#d61c1c'}
              strokeWidth={ln.isCenter ? '1.8' : '1.5'}
              strokeDasharray="2.8 2.4"
              shapeRendering="crispEdges"
              opacity={ln.isCenter ? '0.96' : '0.88'}
            />
          ))}

          {/* Vertical perspective dashed lines: 3 left, 1 center, 3 right converging to VP outside ellipse */}
          {gridGeom.vertLines.map((ln, idx) => (
            <line
              key={`v-${idx}`}
              x1={ln.x1.toFixed(1)}
              y1={ln.y1.toFixed(1)}
              x2={ln.x2.toFixed(1)}
              y2={ln.y2.toFixed(1)}
              stroke={ln.isCenter ? '#ff2a2a' : '#d61c1c'}
              strokeWidth={ln.isCenter ? '1.8' : '1.5'}
              strokeDasharray="2.8 2.4"
              shapeRendering="crispEdges"
              opacity={ln.isCenter ? '0.96' : '0.88'}
            />
          ))}

          {/* Pixelated ±FOV° forward lines from center */}
          <line
            x1={grid.cx}
            y1={grid.cy}
            x2={(grid.cx - gridGeom.fovDx).toFixed(1)}
            y2={(grid.cy - gridGeom.fovDy).toFixed(1)}
            stroke="#ff3b3b"
            strokeWidth="1.8"
            strokeDasharray="2.2 2.2"
            shapeRendering="crispEdges"
            opacity="0.98"
          />
          <line
            x1={grid.cx}
            y1={grid.cy}
            x2={(grid.cx + gridGeom.fovDx).toFixed(1)}
            y2={(grid.cy - gridGeom.fovDy).toFixed(1)}
            stroke="#ff3b3b"
            strokeWidth="1.8"
            strokeDasharray="2.2 2.2"
            shapeRendering="crispEdges"
            opacity="0.98"
          />

          {/* Player Center Dot */}
          <rect x={grid.cx - 1.5} y={grid.cy - 1.5} width="3" height="3" fill="#ffffff" />

          {/* Pooled Live 3D Scanner Blips */}
          {Array.from({ length: MAX_SCANNER_BLIPS }).map((_, idx) => (
            <g key={idx}>
              <line
                ref={(el) => { blipBaseRefs.current[idx] = el; }}
                x1="0" y1="0" x2="0" y2="0"
                stroke="#ffffff"
                strokeWidth="1"
                opacity="0"
              />
              <line
                ref={(el) => { blipStemRefs.current[idx] = el; }}
                x1="0" y1="0" x2="0" y2="0"
                stroke="#ffffff"
                strokeWidth="1.2"
                opacity="0"
              />
              <rect
                ref={(el) => { blipHeadRefs.current[idx] = el; }}
                x="0" y="0" width="4.6" height="3.2" rx="0.5"
                fill="#ffffff"
                opacity="0"
              />
            </g>
          ))}
        </g>

        {/* 3. "- ELITE -" Metal Nameplate with dark outer border */}
        <g>
          <polygon
            points={`${plateTopLeft},${plate.y} ${plateTopRight},${plate.y} ${plateBotRight},${plate.y + plate.h} ${plateBotLeft},${plate.y + plate.h}`}
            fill="url(#svgPlate)"
            stroke="#05070b"
            strokeWidth="1.8"
          />
          <polygon
            points={`${plateTopLeft + 1.4},${plate.y + 1.2} ${plateTopRight - 1.4},${plate.y + 1.2} ${plateBotRight - 1.4},${plate.y + plate.h - 1.2} ${plateBotLeft + 1.4},${plate.y + plate.h - 1.2}`}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="0.6"
            opacity="0.5"
          />
          <text
            x={plate.cx}
            y={plate.y + plate.h * 0.77}
            textAnchor="middle"
            fill="#0b0f17"
            fontFamily="var(--app-font, monospace)"
            fontWeight="bold"
            fontSize={Math.max(8, plate.h * 0.77)}
            letterSpacing="1"
          >
            - ELITE -
          </text>
        </g>

        {/* 4. Top-layer indicators: ECM, Safe, Compass ALWAYS render on top */}
        {/* E.C.M. Annunciator */}
        <g transform={`translate(${ecm.x}, ${ecm.y})`}>
          <rect
            ref={ecmBoxRef}
            x="0"
            y="0"
            width={ecm.size}
            height={ecm.size}
            rx="3"
            fill="#0e131a"
            stroke="#2a3444"
            strokeWidth="1.4"
          />
          <text
            ref={ecmTextRef}
            x={ecm.size / 2}
            y={ecm.size * 0.785}
            textAnchor="middle"
            fill="#283344"
            fontFamily="var(--app-font, monospace)"
            fontWeight="bold"
            fontSize={ecm.size * 0.82}
          >
            E
          </text>
        </g>

        {/* Condition / Safe Annunciator (true circle compensated for SVG aspect) */}
        <g transform={`translate(${safe.cx}, ${safe.cy}) scale(${scaleXStr}, 1)`}>
          <circle cx="0" cy="0" r={safe.r} fill="#141a24" stroke="#475569" strokeWidth="1.2" />
          <circle ref={condRingRef} cx="0" cy="0" r={safe.r * 0.793} fill="#090d14" stroke="#38bdf8" strokeWidth="1.4" />
          <circle ref={condLampRef} cx="0" cy="0" r={safe.r * 0.655} fill="#112a36" />
          {/* Specular glass glint */}
          <ellipse cx={-safe.r * 0.21} cy={-safe.r * 0.26} rx={safe.r * 0.22} ry={safe.r * 0.12} fill="#ffffff" opacity="0.25" transform={`rotate(-25 ${-safe.r * 0.21} ${-safe.r * 0.26})`} />
          <text
            ref={safeTextRef}
            x="0"
            y={safe.r * 0.41}
            textAnchor="middle"
            fill="#e0f7ff"
            fontFamily="var(--app-font, monospace)"
            fontWeight="bold"
            fontSize={safe.r * 1.24}
            filter="url(#svgGlow)"
          >
            S
          </text>
        </g>

        {/* Compass (true circle compensated for SVG aspect) */}
        <g transform={`translate(${compass.cx}, ${compass.cy}) scale(${scaleXStr}, 1) translate(${-compass.cx}, ${-compass.cy})`}>
          <circle cx={compass.cx} cy={compass.cy} r={compass.r + 3} fill="#18202c" stroke="#4b5a70" strokeWidth="1.1" />
          <circle cx={compass.cx} cy={compass.cy} r={compass.r} fill="url(#svgCompassWell)" stroke="#2563eb" strokeWidth="1.9" />
          {/* Rim sheen */}
          <path
            d={`M ${compass.cx - compass.r * 0.72} ${compass.cy - compass.r * 0.69} A ${compass.r} ${compass.r} 0 0 1 ${compass.cx + compass.r * 0.15} ${compass.cy - compass.r * 0.99}`}
            fill="none"
            stroke="#93c5fd"
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Crosshairs */}
          <line x1={compass.cx - compass.r + 3} y1={compass.cy} x2={compass.cx + compass.r - 3} y2={compass.cy} stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="2.2 2.4" shapeRendering="crispEdges" opacity="0.75" />
          <line x1={compass.cx} y1={compass.cy - compass.r + 3} x2={compass.cx} y2={compass.cy + compass.r - 3} stroke="#38bdf8" strokeWidth="1.3" strokeDasharray="2.2 2.4" shapeRendering="crispEdges" opacity="0.75" />
          <circle cx={compass.cx} cy={compass.cy} r={compass.r * 0.45} fill="none" stroke="#1d4ed8" strokeWidth="0.9" opacity="0.6" />
          {/* Live Compass Target Dot */}
          <circle ref={compassGlowRef} cx={compass.cx} cy={compass.cy} r="6.5" fill="#2bff66" opacity="0" />
          <circle ref={compassDotRef} cx={compass.cx} cy={compass.cy} r="3.2" fill="#2bff66" opacity="0" />
        </g>

        {/* ================= RIGHT INSTRUMENT BAY (Maximized Edge-to-Edge) ================= */}
        <rect x="411" y="1" width="100" height="158" rx="2" fill="#232c3b" stroke="#4b5a70" strokeWidth="1.1" />

        {/* Sub-bay 1: Flight Dynamics (SP, RL, DC) */}
        <rect x="412.5" y="2.5" width="97" height="62.5" rx="1.5" fill="url(#svgBayBg)" stroke="#334155" strokeWidth="0.9" />
        {rightFlightRows.map((row) => (
          <g key={row.label}>
            <rect x={R_BAR_X} y={row.barY} width={R_BAR_W} height={R_BAR_H} rx="1" fill="#131924" stroke="#243042" strokeWidth="0.6" />
            <rect ref={row.ref} x={R_BAR_X} y={row.barY} width="0" height={R_BAR_H} rx="1" fill="url(#svgAmberBar)" />
            {row.centered && (
              <line
                x1={R_BAR_X + R_BAR_W / 2}
                y1={row.barY - 1.2}
                x2={R_BAR_X + R_BAR_W / 2}
                y2={row.barY + R_BAR_H + 1.2}
                stroke="#f8fafc"
                strokeWidth="1.3"
              />
            )}
            <path
              d={`M${R_BAR_X} ${row.barY + R_BAR_H + 2.2} h${R_BAR_W} M${R_BAR_X} ${row.barY + R_BAR_H + 2.2} v-2.8 M${R_BAR_X + R_BAR_W / 2} ${row.barY + R_BAR_H + 2.2} v-3.6 M${R_BAR_X + R_BAR_W} ${row.barY + R_BAR_H + 2.2} v-2.8`}
              stroke="#22c55e"
              strokeWidth="1.6"
              fill="none"
              shapeRendering="crispEdges"
              opacity="0.95"
            />
            <text
              x={495.25}
              y={row.textY}
              textAnchor="middle"
              fill="#fbbf24"
              fontFamily="var(--app-font, monospace)"
              fontWeight="bold"
              fontSize="18.5"
              letterSpacing="-1.2"
            >
              {row.label}
            </text>
          </g>
        ))}

        {/* Sub-bay 2: Energy Banks (1 - 4) */}
        {energyBanks.map((bank, idx) => (
          <g key={idx}>
            <rect x="412.5" y={bank.cellY} width="97" height="21.5" rx="1.5" fill="url(#svgBayBg)" stroke="#334155" strokeWidth="0.9" />
            <rect x={R_BAR_X} y={bank.barY} width={R_BAR_W} height={13} rx="1" fill="#131924" stroke="#243042" strokeWidth="0.6" />
            <rect
              ref={(el) => { energyRefs.current[idx] = el; }}
              x={R_BAR_X}
              y={bank.barY}
              width={R_BAR_W}
              height={13}
              rx="1"
              fill="url(#svgAmberBar)"
            />
            {/* Subtle segment ticks across energy bar */}
            <path
              d={`M${R_BAR_X + 16.75} ${bank.barY} v13 M${R_BAR_X + 33.5} ${bank.barY} v13 M${R_BAR_X + 50.25} ${bank.barY} v13`}
              stroke="#0a0e16"
              strokeWidth="0.9"
              opacity="0.45"
            />
            <text
              x={495.25}
              y={bank.textY}
              textAnchor="middle"
              fill="#fbbf24"
              fontFamily="var(--app-font, monospace)"
              fontWeight="bold"
              fontSize="20.5"
            >
              {idx + 1}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};
