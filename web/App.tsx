
import React, { useEffect, useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { Screen, View, Equipment, Condition, ShipType, FLG_DEAD } from './types';
import { 
  CommanderStatusView, 
  MarketPricesView, 
  PlanetDataView, 
  InventoryView,
  EquipShipView,
  OptionsView,
  RemapKeysView,
  DashboardDocsView,
  MissionView
} from './components/InfoViews';
import { StarChartView } from './components/StarCharts';
import { Dashboard } from './components/Dashboard';
import { SpaceView } from './components/SpaceView';
import { ModelViewer } from './components/ModelViewer';
import { DashboardTracer } from './components/DashboardTracer';
import { soundManager, Snd } from './utils/sound';
import { assetManager, AssetKeys } from './utils/assets';
import { SHIP_DATA } from './data/shipData';
import { matchesBinding, ControlAction } from './utils/controls';
import { FONT_STYLE_STACKS } from './utils/storage';
import { calc_distance } from './utils/planet';
import {
  WebmRecorderSession,
  WebmRecorderSettings,
  loadWebmSettings,
  saveWebmSettings,
} from './utils/webmRecorder';

const GITHUB_REPO_URL = 'https://github.com/fernicar/Elite-TheNewKind-webport';

const IconRollLeft = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

const IconRollRight = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);

const IconStrafeLeft = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 12H5" />
    <path d="m11 6-6 6 6 6" />
  </svg>
);

const IconStrafeRight = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </svg>
);

const IconStrafeUp = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 19V5" />
    <path d="m6 11 6-6 6 6" />
  </svg>
);

const IconStrafeDown = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 5v14" />
    <path d="m6 13 6 6 6-6" />
  </svg>
);

const IconPitchUp = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 17 6-6 6 6" />
    <path d="m6 11 6-6 6 6" />
  </svg>
);

const IconPitchDown = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 7 6 6 6-6" />
    <path d="m6 13 6 6 6-6" />
  </svg>
);

const IconGitHub = () => (
  <svg viewBox="0 0 24 24" className="w-7 h-7 block" fill="currentColor" aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
  </svg>
);

// --- Break Pattern Animation ---
const BreakPattern = () => {
    const { breakPatternKind, settings } = useGame();
    const isWireframe = settings.graphics === 1;
    const antiAliasEnabled = settings.antiAlias === 1;
    const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let rafId = 0;
        const startTime = performance.now();
        const duration = breakPatternKind === 'GALACTIC' ? 2400 : 1800;

        // Deterministic streaks/sparks for consistent retro-modern crispness
        const streaks = Array.from({ length: 42 }, (_, i) => {
            const angle = (i / 42) * Math.PI * 2 + ((i * 1.618) % 0.4);
            const radiusOffset = 0.25 + ((i * 37) % 100) / 100;
            const speed = 0.7 + ((i * 53) % 100) / 110;
            return { angle, radiusOffset, speed };
        });

        const drawFrame = (now: number) => {
            const elapsed = now - startTime;
            const rawT = Math.min(1, Math.max(0, elapsed / duration));

            const rect = canvas.getBoundingClientRect();
            const cssW = Math.max(1, Math.round(rect.width));
            const cssH = Math.max(1, Math.round(rect.height));
            const renderScale = antiAliasEnabled ? Math.min(2, window.devicePixelRatio || 1) : 0.5;
            const targetW = Math.max(1, Math.round(cssW * renderScale));
            const targetH = Math.max(1, Math.round(cssH * renderScale));
            if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
            }

            ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
            ctx.imageSmoothingEnabled = antiAliasEnabled;
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, cssW, cssH);

            const cx = cssW * 0.5;
            const cy = cssH * 0.5;
            const baseScale = Math.max(cssW, cssH);

            if (breakPatternKind === 'GALACTIC') {
                // Intergalactic spiral-galaxy wormhole vortex (solid nebula vs crisp vector wireframe)
                const ease = rawT < 0.5
                    ? 2 * rawT * rawT
                    : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
                const spin = rawT * Math.PI * 3.8 + ease * 1.4;
                const pulse = Math.sin(rawT * Math.PI);

                if (!isWireframe) {
                    const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseScale * (0.45 + ease * 0.4));
                    bgGrad.addColorStop(0, `rgba(255, 240, 190, ${(0.25 + pulse * 0.6).toFixed(2)})`);
                    bgGrad.addColorStop(0.22, `rgba(255, 110, 220, ${(0.18 + pulse * 0.36).toFixed(2)})`);
                    bgGrad.addColorStop(0.5, `rgba(45, 95, 255, ${(0.14 + pulse * 0.28).toFixed(2)})`);
                    bgGrad.addColorStop(0.8, `rgba(28, 8, 65, ${(0.25 + pulse * 0.3).toFixed(2)})`);
                    bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = bgGrad;
                    ctx.fillRect(0, 0, cssW, cssH);
                }

                // Swirling logarithmic spiral galaxy arms pulling past the camera
                const armCount = 4;
                const dotsPerArm = 36;
                for (let arm = 0; arm < armCount; arm++) {
                    const armOffset = (arm / armCount) * Math.PI * 2;
                    if (isWireframe) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.35 + pulse * 0.5).toFixed(2)})`;
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                    }
                    for (let j = 0; j < dotsPerArm; j++) {
                        const f = j / dotsPerArm;
                        const flow = ((f + rawT * 1.55) % 1);
                        const radius = Math.pow(flow, 1.75) * baseScale * 0.78;
                        const twist = armOffset + spin + (1 - flow) * 4.4;
                        const jitter = isWireframe ? 0 : Math.sin(arm * 17 + j * 9.3) * 0.14;
                        const px = cx + Math.cos(twist + jitter) * radius;
                        const py = cy + Math.sin(twist + jitter) * radius;

                        if (isWireframe) {
                            if (j === 0 || flow < 0.04) ctx.moveTo(px, py);
                            else ctx.lineTo(px, py);
                        } else {
                            const sz = 1.2 + flow * 3.4 + (j % 5 === 0 ? 1.4 : 0);
                            const alpha = Math.min(1, flow * 2.2) * (0.45 + 0.55 * (1 - Math.abs(flow - 0.7)));
                            const color = arm % 4 === 0
                                ? `rgba(255, 225, 120, ${alpha.toFixed(2)})`
                                : arm % 4 === 1
                                ? `rgba(95, 240, 255, ${alpha.toFixed(2)})`
                                : arm % 4 === 2
                                ? `rgba(255, 120, 245, ${alpha.toFixed(2)})`
                                : `rgba(145, 165, 255, ${alpha.toFixed(2)})`;
                            ctx.fillStyle = color;
                            ctx.beginPath();
                            ctx.arc(px, py, sz, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                    if (isWireframe) ctx.stroke();
                }

                // High-energy warp streaks
                ctx.lineCap = isWireframe ? 'butt' : 'round';
                for (let i = 0; i < streaks.length; i++) {
                    const s = streaks[i];
                    const a = s.angle + spin * 0.48;
                    const travel = ((rawT * 3.4 * s.speed + s.radiusOffset) % 1);
                    const r0 = Math.pow(travel, 2.0) * baseScale * 0.76;
                    const r1 = r0 + 18 + travel * 92;
                    const x0 = cx + Math.cos(a) * r0;
                    const y0 = cy + Math.sin(a) * r0;
                    const x1 = cx + Math.cos(a) * r1;
                    const y1 = cy + Math.sin(a) * r1;

                    if (isWireframe) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.3 + travel * 0.7).toFixed(2)})`;
                        ctx.lineWidth = 1;
                    } else {
                        const palette = ['255,255,255', '255,215,105', '90,245,255', '255,115,245'];
                        ctx.strokeStyle = `rgba(${palette[i % 4]}, ${(0.3 + travel * 0.7).toFixed(2)})`;
                        ctx.lineWidth = 1.2 + travel * 2.6;
                    }
                    ctx.beginPath();
                    ctx.moveTo(x0, y0);
                    ctx.lineTo(x1, y1);
                    ctx.stroke();
                }

                // Counter-rotating hexagonal / circular wormhole aperture rings
                const ringCount = 14;
                for (let i = 0; i < ringCount; i++) {
                    const z = ((1 - rawT * 3.2 + i / ringCount) % 1 + 1) % 1;
                    const invZ = 1 / (0.11 + z * 1.4);
                    const r = invZ * baseScale * 0.105;
                    const alpha = Math.min(1, (1 - z) * 1.45) * Math.min(1, z * 7 + 0.12);
                    const dir = i % 2 === 0 ? 1 : -1;
                    const rot = dir * spin * 0.75 + i * 0.35;

                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.rotate(rot);
                    if (isWireframe) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
                        ctx.lineWidth = 1;
                    } else {
                        ctx.strokeStyle = i % 3 === 0
                            ? `rgba(255, 220, 110, ${alpha.toFixed(2)})`
                            : i % 3 === 1
                            ? `rgba(80, 240, 255, ${alpha.toFixed(2)})`
                            : `rgba(255, 115, 255, ${alpha.toFixed(2)})`;
                        ctx.lineWidth = Math.max(1.1, invZ * 0.65);
                    }

                    ctx.beginPath();
                    const sides = i % 2 === 0 ? 6 : 16;
                    for (let k = 0; k <= sides; k++) {
                        const ka = (k / sides) * Math.PI * 2;
                        const rr = sides === 6 ? r : r * (k % 2 === 0 ? 1 : 0.92);
                        const px = Math.cos(ka) * rr;
                        const py = Math.sin(ka) * rr;
                        if (k === 0) ctx.moveTo(px, py);
                        else ctx.lineTo(px, py);
                    }
                    ctx.stroke();
                    ctx.restore();
                }

                // Bright expanding core ring near emergence
                if (rawT > 0.55) {
                    const emerge = (rawT - 0.55) / 0.45;
                    const ringR = emerge * baseScale * 0.92;
                    ctx.strokeStyle = isWireframe
                        ? `rgba(255, 255, 255, ${(Math.sin(emerge * Math.PI) * 0.95).toFixed(2)})`
                        : `rgba(255, 248, 220, ${(Math.sin(emerge * Math.PI) * 0.9).toFixed(2)})`;
                    ctx.lineWidth = isWireframe ? 2 : 3 + emerge * 10;
                    ctx.beginPath();
                    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
                    ctx.stroke();
                }

                // Star-birth flash entering the next galaxy
                const flash = Math.pow(Math.max(0, 1 - Math.abs(rawT - 0.88) / 0.17), 1.8);
                if (flash > 0.01) {
                    ctx.fillStyle = isWireframe
                        ? `rgba(255, 255, 255, ${(flash * 0.72).toFixed(2)})`
                        : `rgba(255, 248, 230, ${(flash * 0.82).toFixed(2)})`;
                    ctx.fillRect(0, 0, cssW, cssH);
                }
            } else if (breakPatternKind === 'HYPERSPACE') {
                // Concentric spinning warp rings + starlight streaks (classic white circles in wireframe!)
                const spin = rawT * Math.PI * 2.4;
                if (!isWireframe) {
                    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseScale * 0.65);
                    grad.addColorStop(0, `rgba(180, 240, 255, ${0.45 * Math.sin(rawT * Math.PI)})`);
                    grad.addColorStop(0.35, `rgba(90, 40, 180, ${0.28 * Math.sin(rawT * Math.PI)})`);
                    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, cssW, cssH);
                }

                // Radial warp streaks
                ctx.lineCap = isWireframe ? 'butt' : 'round';
                for (let i = 0; i < streaks.length; i++) {
                    const s = streaks[i];
                    const a = s.angle + (isWireframe ? 0 : spin * 0.35);
                    const travel = ((rawT * 2.6 * s.speed + s.radiusOffset) % 1);
                    const r0 = Math.pow(travel, 2.2) * baseScale * 0.72;
                    const r1 = r0 + 14 + travel * 68;
                    const x0 = cx + Math.cos(a) * r0;
                    const y0 = cy + Math.sin(a) * r0;
                    const x1 = cx + Math.cos(a) * r1;
                    const y1 = cy + Math.sin(a) * r1;

                    if (isWireframe) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.25 + travel * 0.75).toFixed(2)})`;
                        ctx.lineWidth = 1;
                    } else {
                        const hue = i % 3 === 0 ? '255,255,255' : i % 3 === 1 ? '80,235,255' : '235,110,255';
                        ctx.strokeStyle = `rgba(${hue}, ${(0.25 + travel * 0.75).toFixed(2)})`;
                        ctx.lineWidth = 1 + travel * 2.2;
                    }
                    ctx.beginPath();
                    ctx.moveTo(x0, y0);
                    ctx.lineTo(x1, y1);
                    ctx.stroke();
                }

                // Expanding rings (pure circles in wireframe to honor 1984 Elite break pattern!)
                const ringCount = isWireframe ? 16 : 12;
                for (let i = 0; i < ringCount; i++) {
                    const z = ((1 - rawT * 2.8 + i / ringCount) % 1 + 1) % 1;
                    const invZ = 1 / (0.14 + z * 1.45);
                    const r = invZ * baseScale * 0.11;
                    const alpha = Math.min(1, (1 - z) * 1.35) * Math.min(1, z * 6 + 0.1);

                    if (isWireframe) {
                        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
                        ctx.lineWidth = 1.25;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r, 0, Math.PI * 2);
                        ctx.stroke();
                    } else {
                        const rot = spin + i * 0.25;
                        const hue = i % 2 === 0 ? '100,240,255' : '255,140,255';
                        ctx.save();
                        ctx.translate(cx, cy);
                        ctx.rotate(rot);
                        ctx.strokeStyle = `rgba(${hue}, ${alpha.toFixed(2)})`;
                        ctx.lineWidth = Math.max(1, invZ * 0.55);
                        ctx.beginPath();
                        const sides = 12;
                        for (let k = 0; k <= sides; k++) {
                            const ka = (k / sides) * Math.PI * 2;
                            const rr = r * (k % 2 === 0 ? 1 : 0.94);
                            const px = Math.cos(ka) * rr;
                            const py = Math.sin(ka) * rr;
                            if (k === 0) ctx.moveTo(px, py);
                            else ctx.lineTo(px, py);
                        }
                        ctx.stroke();
                        ctx.restore();
                    }
                }

                // Flash peak
                const flash = Math.pow(Math.max(0, 1 - Math.abs(rawT - 0.88) / 0.16), 2);
                if (flash > 0.01) {
                    ctx.fillStyle = isWireframe
                        ? `rgba(255, 255, 255, ${(flash * 0.6).toFixed(2)})`
                        : `rgba(220, 245, 255, ${(flash * 0.65).toFixed(2)})`;
                    ctx.fillRect(0, 0, cssW, cssH);
                }
            } else if (breakPatternKind === 'LAUNCH') {
                // Accelerating out of station airlock: octagonal bay frames rushing past + guide rails
                const accel = rawT * rawT;
                const bayCount = 10;
                const travelDist = rawT * 4.5 + accel * 2.5;
                const roll = rawT * 0.18;

                if (!isWireframe) {
                    const slotGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseScale * (0.18 + accel * 0.45));
                    slotGlow.addColorStop(0, `rgba(170, 235, 255, ${(0.35 + accel * 0.5).toFixed(2)})`);
                    slotGlow.addColorStop(0.5, `rgba(255, 180, 70, ${(0.12 * (1 - rawT)).toFixed(2)})`);
                    slotGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = slotGlow;
                    ctx.fillRect(0, 0, cssW, cssH);
                }

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(roll);

                // Perspective guide rails
                const railAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
                for (let rIdx = 0; rIdx < railAngles.length; rIdx++) {
                    const ra = railAngles[rIdx];
                    ctx.strokeStyle = isWireframe
                        ? 'rgba(255, 255, 255, 0.55)'
                        : rIdx % 2 === 0 ? 'rgba(255, 185, 50, 0.55)' : 'rgba(60, 220, 255, 0.45)';
                    ctx.lineWidth = isWireframe ? 1 : 1.5;
                    ctx.beginPath();
                    ctx.moveTo(Math.cos(ra) * 14, Math.sin(ra) * 10);
                    ctx.lineTo(Math.cos(ra) * baseScale * 0.85, Math.sin(ra) * baseScale * 0.85);
                    ctx.stroke();
                }

                // Rushing rectangular-octagonal bay frames
                for (let i = 0; i < bayCount; i++) {
                    const z = ((1 - travelDist * 0.42 + i / bayCount) % 1 + 1) % 1;
                    const invZ = 1 / (0.12 + z * 1.3);
                    const hw = invZ * cssW * 0.14;
                    const hh = invZ * cssH * 0.095;
                    const ch = Math.min(hw, hh) * 0.22;
                    const alpha = Math.min(1, (1 - z) * 1.5) * (0.25 + (1 - z) * 0.75);

                    ctx.strokeStyle = isWireframe
                        ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
                        : i % 3 === 0
                        ? `rgba(255, 195, 70, ${alpha.toFixed(2)})`
                        : `rgba(110, 225, 255, ${(alpha * 0.85).toFixed(2)})`;
                    ctx.lineWidth = isWireframe ? 1.1 : Math.max(1, invZ * 0.6);

                    ctx.beginPath();
                    ctx.moveTo(-hw + ch, -hh);
                    ctx.lineTo(hw - ch, -hh);
                    ctx.lineTo(hw, -hh + ch);
                    ctx.lineTo(hw, hh - ch);
                    ctx.lineTo(hw - ch, hh);
                    ctx.lineTo(-hw + ch, hh);
                    ctx.lineTo(-hw, hh - ch);
                    ctx.lineTo(-hw, -hh + ch);
                    ctx.closePath();
                    ctx.stroke();

                    // Airlock marker ticks on sides
                    ctx.strokeStyle = isWireframe
                        ? `rgba(255, 255, 255, ${(alpha * 0.75).toFixed(2)})`
                        : `rgba(255, 140, 40, ${(alpha * 0.7).toFixed(2)})`;
                    ctx.beginPath();
                    ctx.moveTo(-hw, 0);
                    ctx.lineTo(-hw + hw * 0.12, 0);
                    ctx.moveTo(hw, 0);
                    ctx.lineTo(hw - hw * 0.12, 0);
                    ctx.stroke();
                }

                // Exit slot aperture expanding toward camera at end
                const slotSize = (0.08 + accel * 0.9) * baseScale * 0.45;
                ctx.strokeStyle = `rgba(255, 255, 255, ${(0.9 - rawT * 0.3).toFixed(2)})`;
                ctx.lineWidth = isWireframe ? 1.5 : 2 + rawT * 2;
                ctx.strokeRect(-slotSize, -slotSize * 0.38, slotSize * 2, slotSize * 0.76);

                ctx.restore();

                // Speed sparks
                ctx.lineCap = isWireframe ? 'butt' : 'round';
                for (let i = 0; i < 24; i++) {
                    const s = streaks[i];
                    const travel = ((rawT * 3.1 * s.speed + s.radiusOffset) % 1);
                    const r0 = Math.pow(travel, 2.0) * baseScale * 0.7;
                    const r1 = r0 + 10 + travel * 44;
                    ctx.strokeStyle = isWireframe
                        ? `rgba(255, 255, 255, ${(0.3 + travel * 0.65).toFixed(2)})`
                        : i % 2 === 0
                        ? `rgba(255, 225, 150, ${(0.3 + travel * 0.65).toFixed(2)})`
                        : `rgba(180, 240, 255, ${(0.25 + travel * 0.65).toFixed(2)})`;
                    ctx.lineWidth = isWireframe ? 1 : 1 + travel * 1.4;
                    ctx.beginPath();
                    ctx.moveTo(cx + Math.cos(s.angle) * r0, cy + Math.sin(s.angle) * r0);
                    ctx.lineTo(cx + Math.cos(s.angle) * r1, cy + Math.sin(s.angle) * r1);
                    ctx.stroke();
                }

                // Burst flash into open space
                const exitFlash = Math.pow(Math.max(0, (rawT - 0.78) / 0.22), 1.8);
                if (exitFlash > 0.01) {
                    ctx.fillStyle = isWireframe
                        ? `rgba(255, 255, 255, ${(exitFlash * 0.5).toFixed(2)})`
                        : `rgba(210, 240, 255, ${(exitFlash * 0.55).toFixed(2)})`;
                    ctx.fillRect(0, 0, cssW, cssH);
                }
            } else {
                // 'DOCK': Smoothly decelerating inward into docking bay (solid colored vs pure vector wireframe)
                const decel = 1 - Math.pow(1 - rawT, 2.4);
                const bayCount = 11;
                const travelDist = decel * 3.6;
                const roll = (1 - decel) * 0.25;

                if (!isWireframe) {
                    const bayGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseScale * (0.22 + decel * 0.35));
                    bayGlow.addColorStop(0, `rgba(110, 255, 175, ${(0.28 + decel * 0.25).toFixed(2)})`);
                    bayGlow.addColorStop(0.55, `rgba(255, 175, 55, ${(0.12 + decel * 0.12).toFixed(2)})`);
                    bayGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
                    ctx.fillStyle = bayGlow;
                    ctx.fillRect(0, 0, cssW, cssH);
                }

                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(roll);

                // Corridor alignment rails
                for (const sign of [-1, 1]) {
                    ctx.strokeStyle = isWireframe
                        ? 'rgba(255, 255, 255, 0.6)'
                        : 'rgba(60, 255, 150, 0.5)';
                    ctx.lineWidth = isWireframe ? 1 : 1.5;
                    ctx.beginPath();
                    ctx.moveTo(sign * 22, -10);
                    ctx.lineTo(sign * baseScale * 0.72, -baseScale * 0.32);
                    ctx.moveTo(sign * 22, 10);
                    ctx.lineTo(sign * baseScale * 0.72, baseScale * 0.32);
                    ctx.stroke();
                }

                // Approaching docking corridor rings
                for (let i = 0; i < bayCount; i++) {
                    const z = ((1 - travelDist * 0.42 + i / bayCount) % 1 + 1) % 1;
                    const invZ = 1 / (0.14 + z * 1.4);
                    const hw = invZ * cssW * 0.15;
                    const hh = invZ * cssH * 0.1;
                    const ch = Math.min(hw, hh) * 0.28;
                    const alpha = Math.min(1, (1 - z) * 1.35) * (0.3 + (1 - z) * 0.7);

                    ctx.strokeStyle = isWireframe
                        ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
                        : i % 3 === 0
                        ? `rgba(75, 255, 155, ${alpha.toFixed(2)})`
                        : i % 3 === 1
                        ? `rgba(75, 225, 255, ${(alpha * 0.85).toFixed(2)})`
                        : `rgba(255, 195, 70, ${(alpha * 0.75).toFixed(2)})`;
                    ctx.lineWidth = isWireframe ? 1.1 : Math.max(1, invZ * 0.62);

                    ctx.beginPath();
                    ctx.moveTo(-hw + ch, -hh);
                    ctx.lineTo(hw - ch, -hh);
                    ctx.lineTo(hw, -hh + ch);
                    ctx.lineTo(hw, hh - ch);
                    ctx.lineTo(hw - ch, hh);
                    ctx.lineTo(-hw + ch, hh);
                    ctx.lineTo(-hw, hh - ch);
                    ctx.lineTo(-hw, -hh + ch);
                    ctx.closePath();
                    ctx.stroke();

                    // Corner docking beacon markers
                    const dotR = Math.max(1.2, invZ * 0.9);
                    for (const sx of [-1, 1]) {
                        for (const sy of [-1, 1]) {
                            const bx = sx * (hw - ch * 0.5);
                            const by = sy * (hh - ch * 0.5);
                            if (isWireframe) {
                                ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
                                ctx.strokeRect(bx - dotR, by - dotR, dotR * 2, dotR * 2);
                            } else {
                                ctx.fillStyle = `rgba(160, 255, 200, ${alpha.toFixed(2)})`;
                                ctx.beginPath();
                                ctx.arc(bx, by, dotR, 0, Math.PI * 2);
                                ctx.fill();
                            }
                        }
                    }
                }

                // Far landing pad gate
                const gateScale = 0.25 + decel * 0.4;
                const gw = cssW * 0.16 * gateScale;
                const gh = cssH * 0.11 * gateScale;
                ctx.strokeStyle = isWireframe
                    ? 'rgba(255, 255, 255, 0.9)'
                    : 'rgba(130, 255, 185, 0.85)';
                ctx.lineWidth = isWireframe ? 1.4 : 2;
                ctx.strokeRect(-gw, -gh, gw * 2, gh * 2);

                ctx.restore();

                // Soft bay-lock fade as clamps engage
                const clampFade = Math.pow(Math.max(0, (rawT - 0.82) / 0.18), 1.6);
                if (clampFade > 0.01) {
                    ctx.fillStyle = isWireframe
                        ? `rgba(0, 0, 0, ${(clampFade * 0.65).toFixed(2)})`
                        : `rgba(20, 45, 32, ${(clampFade * 0.7).toFixed(2)})`;
                    ctx.fillRect(0, 0, cssW, cssH);
                }
            }

            if (rawT < 1) {
                rafId = window.requestAnimationFrame(drawFrame);
            }
        };

        rafId = window.requestAnimationFrame(drawFrame);
        return () => window.cancelAnimationFrame(rafId);
    }, [breakPatternKind, isWireframe, antiAliasEnabled]);

    return (
        <div className="w-full h-full bg-black flex items-center justify-center overflow-hidden relative">
            <canvas ref={canvasRef} className={`w-full h-full block ${antiAliasEnabled ? '' : 'pixelated'}`} />
        </div>
    );
};

// --- Scaler Component ---
const Scaler = ({ children }: { children: (isLandscape: boolean) => React.ReactNode }) => {
  const [scale, setScale] = useState(1);
  const [isLandscape, setIsLandscape] = useState(true);

  useEffect(() => {
    const handleResize = () => {
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const landscape = winW >= winH;
      setIsLandscape(landscape);

      const logicalW = landscape ? 667 : 375;
      const logicalH = landscape ? 375 : 667;

      const scaleFactor = Math.min(winW / logicalW, winH / logicalH);
      setScale(scaleFactor);
    };

    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const logicalW = isLandscape ? 667 : 375;
  const logicalH = isLandscape ? 375 : 667;

  return (
    <div
      className="w-screen h-screen bg-black flex items-center justify-center overflow-hidden"
      onPointerDownCapture={() => {
        if (!document.hasFocus()) {
          try {
            window.focus();
          } catch {
            // ignore cross-context focus restrictions
          }
        }
      }}
    >
      <div 
        style={{ 
          width: `${logicalW}px`, 
          height: `${logicalH}px`, 
          transform: `scale(${scale})`,
          transformOrigin: 'center center'
        }} 
        className={`bg-black flex ${isLandscape ? 'flex-row' : 'flex-col'} relative`}
      >
        {children(isLandscape)}
      </div>
    </div>
  );
};

// --- Viewport Component ---
const MainViewport = () => {
  const {
    currentScreen, message, introShipId, loadGame, setScreen,
    view, cloaked, hyperReady, hyperCountdown, hyperGalactic, hyperTargetName
  } = useGame();

  let content;
  let showDashboard = true;

  switch (currentScreen) {
    case Screen.INTRO_ONE:
      content = (
        <div className="w-full h-full relative bg-black font-mono text-[22px] leading-tight">
          <SpaceView />
          <div className="absolute inset-0 flex flex-col items-center justify-between py-1.5 px-1 text-center pointer-events-none">
              <div className="animate-pulse w-full flex justify-center mix-blend-screen">
                 {assetManager.getImage(AssetKeys.LOGO) ? (
                     <img
                       src={assetManager.getSrc(AssetKeys.LOGO)}
                       alt="ELITE"
                       className="pixelated w-[50%] max-w-[188px] h-auto mx-auto"
                       style={{ imageRendering: 'pixelated' }}
                     />
                 ) : (
                     <div className="text-yellow-400 text-[40px] font-bold" style={{ textShadow: "3px 3px 0px #aa0000" }}>ELITE</div>
                 )}
              </div>
              <div
                className="flex flex-col items-center gap-0.5 px-2 py-0.5 pointer-events-auto"
                style={{ textShadow: '0 1px 2px #000, 0 0 4px #000' }}
              >
                  <p className="text-white text-[18px]">Elite BBC (C) I.Bell & D.Braben.</p>
                  <p className="text-white text-[18px]">Re-engineered by C.J.Pinder.</p>
                  <p className="text-yellow-400 text-[22px] font-bold mt-0.5">
                    Load New Commander (
                    <button type="button" onClick={loadGame} className="underline hover:text-white px-0.5">Y</button>
                    /
                    <button type="button" onClick={() => setScreen(Screen.INTRO_TWO)} className="underline hover:text-white px-0.5">N</button>
                    )?
                  </p>
              </div>
          </div>
        </div>
      );
      break;
    case Screen.INTRO_TWO: {
        const shipName = SHIP_DATA[introShipId]?.name || "Ship";
        content = (
            <div
                className="w-full h-full relative bg-black font-mono text-[22px] leading-tight cursor-pointer"
                onClick={() => {
                    soundManager.playMusic(Snd.ELITE_THEME, true);
                    setScreen(Screen.CMDR_STATUS);
                }}
            >
                <SpaceView />
                <div className="absolute inset-0 flex flex-col items-center justify-between py-1.5 px-1 text-center pointer-events-none">
                     <div className="w-full flex justify-center mix-blend-screen opacity-90">
                         {assetManager.getImage(AssetKeys.LOGO) ? (
                             <img
                               src={assetManager.getSrc(AssetKeys.LOGO)}
                               alt="ELITE"
                               className="pixelated w-[50%] max-w-[188px] h-auto mx-auto"
                               style={{ imageRendering: 'pixelated' }}
                             />
                         ) : (
                             <div className="text-yellow-400 text-[40px] font-bold" style={{ textShadow: "3px 3px 0px #aa0000" }}>ELITE</div>
                         )}
                     </div>
                    <div
                      className="text-center pointer-events-none flex flex-col px-2 py-0.5"
                      style={{ textShadow: '0 1px 2px #000, 0 0 4px #000' }}
                    >
                        <p className="text-white font-bold text-[24px]">{shipName}</p>
                        <p className="text-yellow-400 animate-pulse text-[20px]">Press Fire or Space, Commander.</p>
                    </div>
                </div>
            </div>
        );
        break;
    }
    case Screen.CMDR_STATUS:
      content = <CommanderStatusView />;
      break;
    case Screen.MARKET_PRICES:
      content = <MarketPricesView />;
      break;
    case Screen.PLANET_DATA:
      content = <PlanetDataView />;
      break;
    case Screen.INVENTORY:
      content = <InventoryView />;
      break;
    case Screen.EQUIP_SHIP:
      content = <EquipShipView />;
      break;
    case Screen.OPTIONS:
      content = <OptionsView />;
      break;
    case Screen.REMAP_KEYS:
      content = <RemapKeysView />;
      break;
    case Screen.MODEL_VIEWER:
      showDashboard = false;
      content = <ModelViewer />;
      break;
    case Screen.DASHBOARD_DOCS:
      content = <DashboardDocsView />;
      break;
    case Screen.MISSION:
      content = <MissionView />;
      break;
    case Screen.GALACTIC_CHART:
      content = <StarChartView type="GALACTIC" />;
      break;
    case Screen.SHORT_RANGE_CHART:
      content = <StarChartView type="SHORT_RANGE" />;
      break;
    case Screen.FRONT_VIEW:
    case Screen.REAR_VIEW:
    case Screen.LEFT_VIEW:
    case Screen.RIGHT_VIEW:
      content = (
        <div className="w-full h-full flex items-center justify-center bg-black relative">
          <SpaceView />
          {cloaked && (
            <div className="absolute inset-0 pointer-events-none z-20 border-2 border-cyan-400/50 shadow-[inset_0_0_24px_rgba(34,211,238,0.28)] animate-pulse" />
          )}
          {cloaked && (
            <div className="absolute top-1.5 right-2 pointer-events-none z-30 font-mono text-[14px] leading-none tracking-wider px-1.5 py-0.5 bg-cyan-950/70 border border-cyan-400/70 text-cyan-200 uppercase">
              Cloaked
            </div>
          )}
        </div>
      );
      break;
    case Screen.BREAK_PATTERN:
      content = <BreakPattern />;
      break;
    case Screen.GAME_OVER:
      showDashboard = false;
      content = (
          <div className="w-full h-full relative bg-black font-mono text-[24px] leading-none">
              <SpaceView />
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none bg-black/30">
                  <div className="text-yellow-400 text-[48px] font-bold uppercase" style={{ textShadow: "0 0 10px red" }}>GAME OVER</div>
                  <p className="text-white animate-pulse mt-[1px]">Press Space to Restart</p>
              </div>
          </div>
      );
      break;
    default:
      content = <div className="text-red-500">Screen Not Implemented: {currentScreen}</div>;
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden flex flex-col">
      <div
        data-capture-screen="true"
        className={`relative w-full ${showDashboard ? 'h-[72%]' : 'h-full'} overflow-hidden`}
      >
          {content}
          {hyperReady && view === View.FLIGHT && (
            <>
              <div
                className={`absolute top-1.5 left-2 pointer-events-none z-30 font-mono text-[26px] leading-none font-bold px-2 py-0.5 bg-black/60 border ${hyperCountdown <= 3 ? 'border-red-400 text-red-300 animate-pulse' : 'border-cyan-400/70 text-cyan-200'}`}
                style={{ textShadow: '0 0 8px rgba(34,211,238,0.65)' }}
              >
                {hyperCountdown}
              </div>
              <div
                className="absolute bottom-2 inset-x-0 text-center pointer-events-none z-30 font-mono text-[18px] leading-tight tracking-wide text-cyan-200 uppercase"
                style={{ textShadow: '0 1px 3px #000, 0 0 8px rgba(34,211,238,0.55)' }}
              >
                <span className="inline-block px-2 py-0.5 bg-black/65 border border-cyan-500/50">
                  {hyperGalactic ? 'Galactic Hyperspace' : `Hyperspace - ${hyperTargetName}`}
                </span>
              </div>
            </>
          )}
      </div>
      
      {showDashboard && (
        <div
          data-capture-dashboard="true"
          className="relative w-full h-[28%] bg-[#220000] border-t border-gray-800 z-10"
        >
            <Dashboard />
        </div>
      )}

      {message && (
        <div className="absolute top-[20%] w-full px-2 flex justify-center pointer-events-none z-40">
          <span className="inline-block max-w-[355px] text-center whitespace-pre-line bg-red-900 text-white border border-red-500 uppercase font-bold text-[24px] leading-tight px-3 py-1 shadow-[0_0_10px_red]">{message}</span>
        </div>
      )}
    </div>
  );
};

type FunctionButtonColor = 'green' | 'blue' | 'blueDim' | 'red' | 'gray' | 'amber' | 'cyan';

interface KeycapPalette {
  face: string;
  faceActive: string;
  top: string;
  left: string;
  right: string;
  bottom: string;
  rim: string;
  rimActive: string;
  highlight: string;
  text: string;
  textActive: string;
}

const KEYCAP_PALETTES: Record<FunctionButtonColor, KeycapPalette> = {
  green: {
    face: '#16241a',
    faceActive: '#14532d',
    top: '#2a4733',
    left: '#1e3324',
    right: '#0c160f',
    bottom: '#09100b',
    rim: '#2d7a46',
    rimActive: '#4ade80',
    highlight: 'rgba(134, 239, 172, 0.22)',
    text: 'text-green-400',
    textActive: 'text-white',
  },
  blue: {
    face: '#111d30',
    faceActive: '#1e3a8a',
    top: '#223b61',
    left: '#182b47',
    right: '#0a1220',
    bottom: '#070d17',
    rim: '#2c64b5',
    rimActive: '#93c5fd',
    highlight: 'rgba(147, 197, 253, 0.22)',
    text: 'text-blue-200',
    textActive: 'text-white',
  },
  blueDim: {
    face: '#0b121e',
    faceActive: '#0b121e',
    top: '#142033',
    left: '#0f1827',
    right: '#060a12',
    bottom: '#04070c',
    rim: '#192a44',
    rimActive: '#192a44',
    highlight: 'rgba(100, 140, 200, 0.10)',
    text: 'text-blue-900',
    textActive: 'text-blue-900',
  },
  red: {
    face: '#541414',
    faceActive: '#b91c1c',
    top: '#872424',
    left: '#6a1a1a',
    right: '#340b0b',
    bottom: '#240707',
    rim: '#d14343',
    rimActive: '#fca5a5',
    highlight: 'rgba(252, 165, 165, 0.26)',
    text: 'text-red-100',
    textActive: 'text-white',
  },
  amber: {
    face: '#3f2607',
    faceActive: '#b45309',
    top: '#6e430c',
    left: '#523109',
    right: '#261604',
    bottom: '#1c1002',
    rim: '#d97706',
    rimActive: '#fde68a',
    highlight: 'rgba(253, 230, 138, 0.26)',
    text: 'text-amber-300',
    textActive: 'text-white',
  },
  cyan: {
    face: '#0b2b36',
    faceActive: '#0e7490',
    top: '#155064',
    left: '#103b4a',
    right: '#061a21',
    bottom: '#041217',
    rim: '#22b8cf',
    rimActive: '#a5f3fc',
    highlight: 'rgba(165, 243, 252, 0.26)',
    text: 'text-cyan-200',
    textActive: 'text-white',
  },
  gray: {
    face: '#242428',
    faceActive: '#52525b',
    top: '#3f3f46',
    left: '#2f2f35',
    right: '#151518',
    bottom: '#0e0e10',
    rim: '#6b7280',
    rimActive: '#e4e4e7',
    highlight: 'rgba(228, 228, 231, 0.20)',
    text: 'text-white',
    textActive: 'text-white',
  },
};

const getClassicKeyStyle = (color: FunctionButtonColor, active: boolean): React.CSSProperties => {
  const p = KEYCAP_PALETTES[color];
  return {
    backgroundColor: active ? p.faceActive : p.face,
    borderStyle: 'solid',
    borderWidth: '3px',
    borderTopColor: active ? p.bottom : p.top,
    borderLeftColor: active ? p.bottom : p.left,
    borderRightColor: active ? p.top : p.right,
    borderBottomColor: active ? p.rimActive : p.bottom,
    boxShadow: active
      ? `inset 0 2px 0 ${p.bottom}, inset 0 -1px 0 ${p.rimActive}`
      : `inset 0 1px 0 ${p.highlight}, inset 0 0 0 1px ${p.rim}`,
  };
};

const KeycapSvg = ({ color, active }: { color: FunctionButtonColor; active: boolean }) => {
  const p = KEYCAP_PALETTES[color];
  const fy = active ? 18 : 11;
  const fh = 68;
  const faceBottom = fy + fh;

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    >
      {/* Recessed key well housing */}
      <rect x="0" y="0" width="100" height="100" fill="#060608" />
      <rect x="2" y="2" width="96" height="96" rx="4" ry="4" fill="#0b0c10" stroke="#181a20" strokeWidth="1.5" />

      {/* 3D sculpted beveled keycap skirt */}
      <polygon points={`4,6 96,6 90,${fy} 10,${fy}`} fill={active ? p.bottom : p.top} />
      <polygon points={`4,6 10,${fy} 10,${faceBottom} 4,94`} fill={p.left} />
      <polygon points={`96,6 90,${fy} 90,${faceBottom} 96,94`} fill={p.right} />
      <polygon points={`4,94 96,94 90,${faceBottom} 10,${faceBottom}`} fill={p.bottom} />

      {/* Top keycap face */}
      <rect
        x="10"
        y={fy}
        width="80"
        height={fh}
        rx="4"
        ry="4"
        fill={active ? p.faceActive : p.face}
        stroke={active ? p.rimActive : p.rim}
        strokeWidth="2"
      />

      {/* Subtle top-edge concave dish highlight */}
      <line
        x1="15"
        y1={fy + 4}
        x2="85"
        y2={fy + 4}
        stroke={p.highlight}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Subtle lower edge shadow crease */}
      <line
        x1="15"
        y1={faceBottom - 3.5}
        x2="85"
        y2={faceBottom - 3.5}
        stroke="rgba(0,0,0,0.45)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

const FunctionButton = ({
  label,
  icon,
  ariaLabel,
  onClick,
  active,
  color = 'green',
  className = '',
  disabled = false,
  holdAction,
  onHoldStart,
  onHoldEnd,
}: {
  label: string;
  icon?: React.ReactNode;
  ariaLabel?: string;
  onClick?: () => void;
  active?: boolean;
  color?: FunctionButtonColor;
  className?: string;
  disabled?: boolean;
  holdAction?: ControlAction;
  onHoldStart?: (action: ControlAction) => void;
  onHoldEnd?: (action: ControlAction) => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = React.useRef<number | null>(null);
  const isActive = Boolean(active || pressed);

  const baseColor =
    color === 'red' ? 'bg-red-950 border-red-600 text-red-100' :
    color === 'amber' ? 'bg-amber-950 border-amber-500 text-amber-300' :
    color === 'cyan' ? 'bg-cyan-950 border-cyan-400 text-cyan-300' :
    color === 'blue' ? 'bg-slate-950 border-blue-700 text-blue-300' :
    color === 'blueDim' ? 'bg-slate-950 border-blue-950 text-blue-900' :
    color === 'gray' ? 'bg-gray-900 border-gray-700 text-white' :
    'bg-zinc-900 border-green-900 text-green-600';

  const activeColor =
    color === 'green' ? 'bg-green-900 text-white border-green-400' :
    color === 'red' ? 'bg-red-700 text-white border-red-300' :
    color === 'amber' ? 'bg-amber-700 text-white border-amber-200' :
    color === 'cyan' ? 'bg-cyan-800 text-white border-cyan-200' :
    color === 'blue' ? 'bg-blue-800 text-white border-blue-300' :
    baseColor;

  const palette = KEYCAP_PALETTES[color];
  const isHold = Boolean(holdAction && onHoldStart && onHoldEnd && !disabled);

  useEffect(() => {
    if (disabled && pressed) {
      pointerIdRef.current = null;
      setPressed(false);
      if (holdAction && onHoldEnd) {
        onHoldEnd(holdAction);
      }
    }
  }, [disabled, pressed, holdAction, onHoldEnd]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!isHold || !holdAction || !onHoldStart) return;
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setPressed(true);
    onHoldStart(holdAction);
  };

  const handlePointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setPressed(false);
    if (holdAction && onHoldEnd) {
      onHoldEnd(holdAction);
    }
  };

  const classicStyle = !useSvgKeys ? getClassicKeyStyle(color, isActive) : undefined;

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      style={isHold ? { touchAction: 'none', ...classicStyle } : classicStyle}
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden
        ${useSvgKeys
          ? `bg-transparent border-0 ${isActive ? palette.textActive : palette.text}`
          : `${isActive ? palette.textActive : palette.text}`}
        ${disabled ? 'cursor-default' : 'cursor-pointer'}
        select-none ${className}
      `}
      onMouseDown={(e) => { e.preventDefault(); }}
      onPointerDown={isHold ? handlePointerDown : undefined}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onLostPointerCapture={handlePointerRelease}
      onClick={!isHold && !disabled ? onClick : undefined}
    >
      {useSvgKeys && <KeycapSvg color={color} active={isActive} />}
      <span
        className={`relative z-10 px-0.5 flex items-center justify-center ${
          useSvgKeys
            ? (isActive ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (isActive ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {icon ?? label.split('\n').map((line, i, arr) => (
          <React.Fragment key={i}>
            {line}
            {i < arr.length - 1 && <br />}
          </React.Fragment>
        ))}
      </span>
    </button>
  );
};

const LockGestureButton = ({
  hasTarget,
  missileArmed,
  onTapLockHostile,
  onTapFireMissile,
  onCycleNonHostile,
}: {
  hasTarget: boolean;
  missileArmed: boolean;
  onTapLockHostile: () => void;
  onTapFireMissile: () => void;
  onCycleNonHostile: () => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const [cycling, setCycling] = useState(false);
  const pointerIdRef = React.useRef<number | null>(null);
  const startYRef = React.useRef(0);
  const slideActiveRef = React.useRef(false);
  const cycleTimerRef = React.useRef<number | null>(null);
  const cycleCbRef = React.useRef(onCycleNonHostile);
  cycleCbRef.current = onCycleNonHostile;

  const stopCycle = () => {
    if (cycleTimerRef.current !== null) {
      window.clearInterval(cycleTimerRef.current);
      cycleTimerRef.current = null;
    }
    slideActiveRef.current = false;
    setCycling(false);
  };

  useEffect(() => () => stopCycle(), []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    slideActiveRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setPressed(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId || slideActiveRef.current) return;
    if (startYRef.current - e.clientY >= 16) {
      slideActiveRef.current = true;
      setCycling(true);
      cycleCbRef.current();
      cycleTimerRef.current = window.setInterval(() => {
        cycleCbRef.current();
      }, 1000);
    }
  };

  const finish = (e: React.PointerEvent<HTMLButtonElement>, allowTap: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const wasSliding = slideActiveRef.current;
    pointerIdRef.current = null;
    stopCycle();
    setPressed(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (allowTap && !wasSliding) {
      if (missileArmed) onTapFireMissile();
      else onTapLockHostile();
    }
  };

  const label = cycling ? 'NEXT' : missileArmed ? 'MIS' : hasTarget ? 'TGT' : 'LOCK';
  const svgColor: FunctionButtonColor = cycling
    ? 'cyan'
    : missileArmed
    ? 'amber'
    : hasTarget
    ? 'cyan'
    : 'blue';
  const isActive = cycling || pressed;
  const palette = KEYCAP_PALETTES[svgColor];
  const classicStyle = !useSvgKeys ? getClassicKeyStyle(svgColor, isActive) : undefined;

  return (
    <button
      type="button"
      style={{ touchAction: 'none', ...classicStyle }}
      title="Tap: lock hostile & arm missile (or fire). Slide up & hold: track object"
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden cursor-pointer select-none ${
        useSvgKeys
          ? `bg-transparent border-0 ${isActive ? palette.textActive : palette.text}`
          : `${isActive ? palette.textActive : palette.text}`
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onLostPointerCapture={(e) => finish(e, false)}
    >
      {useSvgKeys && <KeycapSvg color={svgColor} active={isActive} />}
      <span
        className={`relative z-10 px-0.5 ${
          useSvgKeys
            ? (isActive ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (isActive ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {label}
      </span>
    </button>
  );
};

const AxisGestureButton = ({
  primaryAction,
  upAction,
  downAction,
  leftAction,
  rightAction,
  primaryIcon,
  upIcon,
  downIcon,
  leftIcon,
  rightIcon,
  ariaLabel,
  title,
  onSyncActions,
}: {
  primaryAction: ControlAction;
  upAction: ControlAction;
  downAction: ControlAction;
  leftAction?: ControlAction;
  rightAction?: ControlAction;
  primaryIcon: React.ReactNode;
  upIcon: React.ReactNode;
  downIcon: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  ariaLabel: string;
  title: string;
  onSyncActions: (prevActions: ControlAction[], nextActions: ControlAction[]) => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const [gestureDir, setGestureDir] = useState<'PRIMARY' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'>('PRIMARY');
  const pointerIdRef = React.useRef<number | null>(null);
  const startXRef = React.useRef(0);
  const startYRef = React.useRef(0);
  const activeActionsRef = React.useRef<ControlAction[]>([]);
  const syncCbRef = React.useRef(onSyncActions);
  syncCbRef.current = onSyncActions;

  const updateHeld = (nextActions: ControlAction[], nextDir: 'PRIMARY' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
    const prev = activeActionsRef.current;
    const same =
      prev.length === nextActions.length &&
      prev.every((a, idx) => a === nextActions[idx]);
    if (!same) {
      activeActionsRef.current = nextActions;
      syncCbRef.current(prev, nextActions);
    }
    setGestureDir(curr => (curr === nextDir ? curr : nextDir));
  };

  useEffect(() => {
    return () => {
      if (activeActionsRef.current.length > 0) {
        syncCbRef.current(activeActionsRef.current, []);
        activeActionsRef.current = [];
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setPressed(true);
    updateHeld([primaryAction], 'PRIMARY');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - startXRef.current;
    const dy = startYRef.current - e.clientY; // positive = drag up
    const VERT_THRESHOLD = 10;
    const HORIZ_THRESHOLD = 14;

    if (Math.abs(dy) >= VERT_THRESHOLD) {
      const vertAction = dy >= VERT_THRESHOLD ? upAction : downAction;
      const dir: 'UP' | 'DOWN' = dy >= VERT_THRESHOLD ? 'UP' : 'DOWN';
      const next: ControlAction[] = [vertAction];
      if (leftAction && dx <= -HORIZ_THRESHOLD) next.push(leftAction);
      else if (rightAction && dx >= HORIZ_THRESHOLD) next.push(rightAction);
      updateHeld(next, dir);
      return;
    }

    if (leftAction && dx <= -HORIZ_THRESHOLD) {
      updateHeld([leftAction], leftAction === primaryAction ? 'PRIMARY' : 'LEFT');
    } else if (rightAction && dx >= HORIZ_THRESHOLD) {
      updateHeld([rightAction], rightAction === primaryAction ? 'PRIMARY' : 'RIGHT');
    } else {
      updateHeld([primaryAction], 'PRIMARY');
    }
  };

  const finish = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    updateHeld([], 'PRIMARY');
    setPressed(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
  };

  const svgColor: FunctionButtonColor = gestureDir !== 'PRIMARY' ? 'cyan' : 'blue';
  const palette = KEYCAP_PALETTES[svgColor];
  const classicStyle = !useSvgKeys ? getClassicKeyStyle(svgColor, pressed) : undefined;
  const shownIcon =
    gestureDir === 'UP'
      ? upIcon
      : gestureDir === 'DOWN'
      ? downIcon
      : gestureDir === 'LEFT' && leftIcon
      ? leftIcon
      : gestureDir === 'RIGHT' && rightIcon
      ? rightIcon
      : primaryIcon;

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={title}
      style={{ touchAction: 'none', ...classicStyle }}
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden cursor-pointer select-none ${
        useSvgKeys
          ? `bg-transparent border-0 ${pressed ? palette.textActive : palette.text}`
          : `${pressed ? palette.textActive : palette.text}`
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    >
      {useSvgKeys && <KeycapSvg color={svgColor} active={pressed} />}
      <span
        className={`relative z-10 px-0.5 flex items-center justify-center ${
          useSvgKeys
            ? (pressed ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (pressed ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {shownIcon}
      </span>
    </button>
  );
};

const FireGestureButton = ({
  onHoldStart,
  onHoldEnd,
  onTriggerEnergyBomb,
}: {
  onHoldStart: (action: ControlAction) => void;
  onHoldEnd: (action: ControlAction) => void;
  onTriggerEnergyBomb: () => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const [bombMode, setBombMode] = useState(false);
  const pointerIdRef = React.useRef<number | null>(null);
  const startYRef = React.useRef(0);
  const bombTriggeredRef = React.useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    bombTriggeredRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setPressed(true);
    setBombMode(false);
    onHoldStart('fireLaser');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId || bombTriggeredRef.current) return;
    if (startYRef.current - e.clientY >= 16) {
      bombTriggeredRef.current = true;
      onHoldEnd('fireLaser');
      setBombMode(true);
      onTriggerEnergyBomb();
    }
  };

  const finish = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const didTriggerBomb = bombTriggeredRef.current;
    pointerIdRef.current = null;
    bombTriggeredRef.current = false;
    setPressed(false);
    setBombMode(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (!didTriggerBomb) {
      onHoldEnd('fireLaser');
    }
  };

  const svgColor: FunctionButtonColor = bombMode ? 'amber' : 'red';
  const palette = KEYCAP_PALETTES[svgColor];
  const classicStyle = !useSvgKeys ? getClassicKeyStyle(svgColor, pressed) : undefined;

  return (
    <button
      type="button"
      aria-label="Fire laser (drag up for Energy Bomb)"
      title="Hold: fire laser. Drag up: detonate Energy Bomb"
      style={{ touchAction: 'none', ...classicStyle }}
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden cursor-pointer select-none ${
        useSvgKeys
          ? `bg-transparent border-0 ${pressed ? palette.textActive : palette.text}`
          : `${pressed ? palette.textActive : palette.text}`
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    >
      {useSvgKeys && <KeycapSvg color={svgColor} active={pressed} />}
      <span
        className={`relative z-10 px-0.5 ${
          useSvgKeys
            ? (pressed ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (pressed ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {bombMode ? 'BOMB' : 'FIRE'}
      </span>
    </button>
  );
};

const SpeedGestureButton = ({
  label,
  stepDelta,
  getCurrentSpeed,
  onStep,
  onSetSpeed,
}: {
  label: string;
  stepDelta: number;
  getCurrentSpeed: () => number;
  onStep: () => void;
  onSetSpeed: (speed: number) => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const pointerIdRef = React.useRef<number | null>(null);
  const startYRef = React.useRef(0);
  const startSpeedRef = React.useRef(0);
  const holdReadyRef = React.useRef(false);
  const scrubbingRef = React.useRef(false);
  const holdTimerRef = React.useRef<number | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => () => clearHoldTimer(), []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    startSpeedRef.current = getCurrentSpeed();
    holdReadyRef.current = false;
    scrubbingRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setPressed(true);
    holdTimerRef.current = window.setTimeout(() => {
      holdReadyRef.current = true;
      setScrubValue(startSpeedRef.current);
    }, 220);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dy = startYRef.current - e.clientY;
    if (!scrubbingRef.current && (holdReadyRef.current || Math.abs(dy) >= 12)) {
      clearHoldTimer();
      scrubbingRef.current = true;
    }
    if (scrubbingRef.current) {
      const next = Math.max(0, Math.min(40, Math.round(startSpeedRef.current + dy * 0.4)));
      setScrubValue(next);
      onSetSpeed(next);
    }
  };

  const finish = (e: React.PointerEvent<HTMLButtonElement>, allowTap: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const wasScrubbing = scrubbingRef.current;
    const wasHoldReady = holdReadyRef.current;
    pointerIdRef.current = null;
    clearHoldTimer();
    scrubbingRef.current = false;
    holdReadyRef.current = false;
    setPressed(false);
    setScrubValue(null);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (allowTap && !wasScrubbing && !wasHoldReady) {
      onStep();
    }
  };

  const svgColor: FunctionButtonColor = scrubValue !== null ? 'cyan' : 'blue';
  const isActive = scrubValue !== null || pressed;
  const palette = KEYCAP_PALETTES[svgColor];
  const classicStyle = !useSvgKeys ? getClassicKeyStyle(svgColor, isActive) : undefined;

  return (
    <button
      type="button"
      style={{ touchAction: 'none', ...classicStyle }}
      title={`Tap: ${stepDelta > 0 ? '+2' : '-2'} speed. Hold & drag up/down to set any speed`}
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden cursor-pointer select-none ${
        useSvgKeys
          ? `bg-transparent border-0 ${isActive ? palette.textActive : palette.text}`
          : `${isActive ? palette.textActive : palette.text}`
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onLostPointerCapture={(e) => finish(e, false)}
    >
      {useSvgKeys && <KeycapSvg color={svgColor} active={isActive} />}
      <span
        className={`relative z-10 px-0.5 ${
          useSvgKeys
            ? (isActive ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (isActive ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {scrubValue !== null ? `S:${scrubValue}` : label}
      </span>
    </button>
  );
};

const SaveLoadGestureButton = ({
  baseLabel,
  altLabel,
  gestureDir,
  ariaLabel,
  title,
  onTap,
  onGesture,
}: {
  baseLabel: string;
  altLabel: string;
  gestureDir: 'UP' | 'DOWN';
  ariaLabel: string;
  title: string;
  onTap: () => void;
  onGesture: () => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const [gestureActive, setGestureActive] = useState(false);
  const pointerIdRef = React.useRef<number | null>(null);
  const startYRef = React.useRef(0);
  const gestureTriggeredRef = React.useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    gestureTriggeredRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setPressed(true);
    setGestureActive(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const dy = gestureDir === 'UP'
      ? startYRef.current - e.clientY
      : e.clientY - startYRef.current;
    const engaged = dy >= 14;
    if (engaged !== gestureTriggeredRef.current) {
      gestureTriggeredRef.current = engaged;
      setGestureActive(engaged);
    }
  };

  const finish = (e: React.PointerEvent<HTMLButtonElement>, allowExecute: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const didGesture = gestureTriggeredRef.current;
    pointerIdRef.current = null;
    gestureTriggeredRef.current = false;
    setPressed(false);
    setGestureActive(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (!allowExecute) return;
    // Call synchronously inside pointerUp so <input type="file">.click() retains trusted activation
    if (didGesture) {
      onGesture();
    } else {
      onTap();
    }
  };

  const svgColor: FunctionButtonColor = gestureActive ? 'cyan' : 'blue';
  const isActive = pressed || gestureActive;
  const palette = KEYCAP_PALETTES[svgColor];
  const classicStyle = !useSvgKeys ? getClassicKeyStyle(svgColor, isActive) : undefined;

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={title}
      style={{ touchAction: 'none', ...classicStyle }}
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden cursor-pointer select-none ${
        useSvgKeys
          ? `bg-transparent border-0 ${isActive ? palette.textActive : palette.text}`
          : `${isActive ? palette.textActive : palette.text}`
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onLostPointerCapture={(e) => finish(e, false)}
    >
      {useSvgKeys && <KeycapSvg color={svgColor} active={isActive} />}
      <span
        className={`relative z-10 px-0.5 ${
          useSvgKeys
            ? (isActive ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (isActive ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {gestureActive ? altLabel : baseLabel}
      </span>
    </button>
  );
};

const RecGestureButton = ({
  status,
  onStart,
  onStop,
  onOpenSettings,
}: {
  status: 'IDLE' | 'RECORDING' | 'FINALIZING';
  onStart: () => void;
  onStop: () => void;
  onOpenSettings: () => void;
}) => {
  const { settings } = useGame();
  const useSvgKeys = settings.svgDashboard;
  const [pressed, setPressed] = useState(false);
  const [settingsMode, setSettingsMode] = useState(false);
  const pointerIdRef = React.useRef<number | null>(null);
  const startYRef = React.useRef(0);
  const settingsTriggeredRef = React.useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (status === 'FINALIZING' || pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    startYRef.current = e.clientY;
    settingsTriggeredRef.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setPressed(true);
    setSettingsMode(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== e.pointerId || status !== 'IDLE') return;
    const engaged = startYRef.current - e.clientY >= 14;
    if (engaged !== settingsTriggeredRef.current) {
      settingsTriggeredRef.current = engaged;
      setSettingsMode(engaged);
    }
  };

  const finish = (e: React.PointerEvent<HTMLButtonElement>, allowExecute: boolean) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const openSettings = settingsTriggeredRef.current;
    pointerIdRef.current = null;
    settingsTriggeredRef.current = false;
    setPressed(false);
    setSettingsMode(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (!allowExecute || status === 'FINALIZING') return;
    if (status === 'RECORDING') {
      onStop();
    } else if (openSettings) {
      onOpenSettings();
    } else {
      onStart();
    }
  };

  const label =
    status === 'FINALIZING'
      ? 'WAIT'
      : status === 'RECORDING'
      ? 'STOP'
      : settingsMode
      ? 'RSET'
      : 'REC';

  const svgColor: FunctionButtonColor =
    status === 'FINALIZING'
      ? 'amber'
      : status === 'RECORDING'
      ? 'red'
      : settingsMode
      ? 'cyan'
      : 'blue';

  const isActive = pressed || settingsMode || status === 'RECORDING';
  const palette = KEYCAP_PALETTES[svgColor];
  const classicStyle = !useSvgKeys ? getClassicKeyStyle(svgColor, isActive) : undefined;

  return (
    <button
      type="button"
      disabled={status === 'FINALIZING'}
      aria-label={
        status === 'RECORDING'
          ? 'Stop WebM recording and download video'
          : 'Record WebM video (drag up for recorder settings)'
      }
      title={
        status === 'RECORDING'
          ? 'Tap: stop recording and download WebM video'
          : 'Tap: start WebM recording. Drag up: recorder settings'
      }
      style={{ touchAction: 'none', ...classicStyle }}
      className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center font-mono text-[22px] font-bold leading-none whitespace-normal text-center overflow-hidden ${
        status === 'FINALIZING' ? 'cursor-default' : 'cursor-pointer'
      } select-none ${
        useSvgKeys
          ? `bg-transparent border-0 ${isActive ? palette.textActive : palette.text}`
          : `${isActive ? palette.textActive : palette.text}`
      }`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finish(e, true)}
      onPointerCancel={(e) => finish(e, false)}
      onLostPointerCapture={(e) => finish(e, false)}
    >
      {useSvgKeys && <KeycapSvg color={svgColor} active={isActive} />}
      <span
        className={`relative z-10 px-0.5 ${
          useSvgKeys
            ? (isActive ? 'translate-y-[2px]' : '-translate-y-[2px]')
            : (isActive ? 'translate-y-[1px]' : '-translate-y-[1px]')
        }`}
      >
        {label}
      </span>
    </button>
  );
};

const CONTINUOUS_ACTIONS: ControlAction[] = [
  'pitchUp',
  'pitchDown',
  'rollLeft',
  'rollRight',
  'strafeUp',
  'strafeDown',
  'strafeLeft',
  'strafeRight',
  'throttleUp',
  'throttleDown',
  'fireLaser',
];

const GameInterface = () => {
  const { 
      setScreen, currentScreen, view, commander, dockedPlanet, hyperspacePlanet, condition, canDriveJump, stationNearby,
      witchspaceWarningOpen, dismissWitchspaceWarning,
      hyperReady, hyperGalactic,
      flightMode, flightStateRef, universe, targetIndex, missileArmed, dockingPermission, invincible,
      message, showTimedMessage,
      launch, hyperspace, galacticHyperspace, jumpWarp, acceptMission,
      loadGame, saveGame, exportSaveJson, importSaveJson, resetGame,
      cheatAddCredits, cheatMaxFuel, cheatSpawnThargoid, cheatSpawnCougar, cheatToggleInvincible,
      cheatRefillShields, cheatMaxMissiles, cheatAllEquipment, cheatCleanRecord,
      cheatInstantDock, cheatClearHostiles, cheatGalacticJump, cheatSetEliteRank,
      toggleAutoPilot, autoPilot, toggleFlightMode, requestDockingPermission, stepIntroShip,
      setSpeed, increaseSpeed, decreaseSpeed, fireLaser, activateEnergyBomb, launchEscapePod,
      fireMissile, targetMissile, lockHostileTarget, cycleNonHostileTarget, unarmMissile, activateECM, activateFuelScoop, toggleCloak,
      activeBindings, heldControls, settings
  } = useGame();

  const isDocked = view === View.DOCKED;
  const [dontShowWitchspaceAgain, setDontShowWitchspaceAgain] = useState(false);

  useEffect(() => {
    if (witchspaceWarningOpen) {
      setDontShowWitchspaceAgain(false);
    }
  }, [witchspaceWarningOpen]);

  useEffect(() => {
    const fontStack = FONT_STYLE_STACKS[settings.fontStyle] ?? FONT_STYLE_STACKS[0];
    document.documentElement.style.setProperty('--app-font', fontStack);
  }, [settings.fontStyle]);

  React.useEffect(() => {
    const isFlightView =
      !isDocked &&
      (currentScreen === Screen.FRONT_VIEW ||
        currentScreen === Screen.REAR_VIEW ||
        currentScreen === Screen.LEFT_VIEW ||
        currentScreen === Screen.RIGHT_VIEW);

    const handleKeyDown = (e: KeyboardEvent) => {
        if (witchspaceWarningOpen) {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                e.preventDefault();
                dismissWitchspaceWarning(dontShowWitchspaceAgain);
            }
            return;
        }
        // Ignore global game hotkeys while typing in modal inputs ([FIND], [NAME])
        const targetEl = e.target as HTMLElement | null;
        if (targetEl && (targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA' || targetEl.isContentEditable)) {
            return;
        }
        // Let the Remap Keys and Model Viewer screens handle their own key input directly
        if (currentScreen === Screen.REMAP_KEYS || currentScreen === Screen.MODEL_VIEWER) return;

        if (e.key === 'h' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (!isDocked) galacticHyperspace();
            return;
        }

        if (e.key.startsWith('F') && e.key.length <= 3) e.preventDefault();

        // Intro 2 ship parade browsing
        if (currentScreen === Screen.INTRO_TWO) {
            if (e.key === 'ArrowLeft') { e.preventDefault(); stepIntroShip(-1); return; }
            if (e.key === 'ArrowRight') { e.preventDefault(); stepIntroShip(1); return; }
        }

        if (isFlightView) {
            // Track continuous flight controls in heldControls ref for smooth 20Hz physics
            for (const action of CONTINUOUS_ACTIONS) {
                if (matchesBinding(e, activeBindings[action])) {
                    if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
                    heldControls.current.add(action);
                }
            }

            // Continuous Drive Jump (supports holding bound Drive Jump key when unlocked)
            if (matchesBinding(e, activeBindings.jumpWarp) && !e.repeat) {
                if (jumpWarp()) {
                    heldControls.current.add('jumpWarp');
                }
            }

            // Immediate triggers (ignore OS key repeat)
            if (!e.repeat) {
                if (matchesBinding(e, activeBindings.fireLaser)) fireLaser();
                if (matchesBinding(e, activeBindings.toggleFlightMode)) {
                    e.preventDefault();
                    toggleFlightMode();
                }
                if (matchesBinding(e, activeBindings.dockingComputer)) toggleAutoPilot();
                if (matchesBinding(e, activeBindings.missileLock)) {
                    if (activeBindings.missileLaunch === activeBindings.missileLock) {
                        fireMissile();
                    } else {
                        targetMissile();
                    }
                } else if (matchesBinding(e, activeBindings.missileLaunch)) {
                    fireMissile();
                }
                if (matchesBinding(e, activeBindings.missileUnarm)) unarmMissile();
                if (matchesBinding(e, activeBindings.ecm)) activateECM();
                if (matchesBinding(e, activeBindings.fuelScoop)) activateFuelScoop();
                if (matchesBinding(e, activeBindings.cloak)) toggleCloak();
                if (matchesBinding(e, activeBindings.trackTarget)) cycleNonHostileTarget();
                if (matchesBinding(e, activeBindings.energyBomb)) {
                    e.preventDefault();
                    activateEnergyBomb();
                }
                if (matchesBinding(e, activeBindings.escapePod)) {
                    e.preventDefault();
                    launchEscapePod();
                }
                if (e.key.toLowerCase() === 'd' && activeBindings.rollRight !== 'd' && activeBindings.strafeRight !== 'd' && autoPilot) {
                    toggleAutoPilot();
                }
            }
        }

        if (!isDocked && !e.repeat && matchesBinding(e, activeBindings.hyperspace)) {
            hyperspace();
        }

        switch(e.key) {
            case 'F1': isDocked ? launch() : setScreen(Screen.FRONT_VIEW); break;
            case 'F2': if(!isDocked) setScreen(Screen.REAR_VIEW); break;
            case 'F3': if(!isDocked) setScreen(Screen.LEFT_VIEW); break;
            case 'F4': if(!isDocked) setScreen(Screen.RIGHT_VIEW); else setScreen(Screen.EQUIP_SHIP); break;
            case 'F5': setScreen(Screen.GALACTIC_CHART); break;
            case 'F6': setScreen(Screen.SHORT_RANGE_CHART); break;
            case 'F7': setScreen(Screen.PLANET_DATA); break;
            case 'F8': setScreen(Screen.MARKET_PRICES); break;
            case 'F9': setScreen(Screen.CMDR_STATUS); break;
            case 'F10': setScreen(Screen.INVENTORY); break;
            case 'F11': setScreen(Screen.OPTIONS); break;
            case ' ':
                if (currentScreen === Screen.INTRO_ONE) {
                    e.preventDefault();
                    setScreen(Screen.INTRO_TWO); 
                } else if (currentScreen === Screen.INTRO_TWO) {
                    e.preventDefault();
                    soundManager.playMusic(Snd.ELITE_THEME, true);
                    setScreen(Screen.CMDR_STATUS); 
                } else if (currentScreen === Screen.MISSION) {
                    e.preventDefault();
                    acceptMission();
                } else if (currentScreen === Screen.GAME_OVER) {
                    e.preventDefault();
                    resetGame();
                }
                break;
            case 'y': 
            case 'Y':
                if (currentScreen === Screen.INTRO_ONE) loadGame();
                break;
            case 'n':
            case 'N':
                if (currentScreen === Screen.INTRO_ONE) setScreen(Screen.INTRO_TWO);
                break;
        }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
        for (const action of CONTINUOUS_ACTIONS) {
            if (matchesBinding(e, activeBindings[action])) {
                heldControls.current.delete(action);
            }
        }
        if (matchesBinding(e, activeBindings.jumpWarp)) {
            heldControls.current.delete('jumpWarp');
        }
    };

    const handleBlur = () => {
        heldControls.current.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('blur', handleBlur);
    };
  }, [isDocked, currentScreen, witchspaceWarningOpen, dontShowWitchspaceAgain, dismissWitchspaceWarning, launch, hyperspace, galacticHyperspace, jumpWarp, setScreen, acceptMission, loadGame, resetGame, toggleAutoPilot, autoPilot, toggleFlightMode, stepIntroShip, fireLaser, activateEnergyBomb, launchEscapePod, fireMissile, targetMissile, cycleNonHostileTarget, unarmMissile, activateECM, activateFuelScoop, toggleCloak, activeBindings, heldControls]);

  const heldPanelActionsRef = React.useRef<Set<ControlAction>>(new Set());

  const handlePanelHoldStart = React.useCallback((action: ControlAction) => {
    if (action === 'jumpWarp') {
      if (jumpWarp()) {
        heldPanelActionsRef.current.add(action);
        heldControls.current.add(action);
      }
      return;
    }
    heldPanelActionsRef.current.add(action);
    heldControls.current.add(action);
    if (action === 'fireLaser') {
      fireLaser();
    } else if (action === 'throttleUp') {
      increaseSpeed();
    } else if (action === 'throttleDown') {
      decreaseSpeed();
    }
  }, [heldControls, fireLaser, increaseSpeed, decreaseSpeed, jumpWarp]);

  const handlePanelHoldEnd = React.useCallback((action: ControlAction) => {
    heldPanelActionsRef.current.delete(action);
    heldControls.current.delete(action);
  }, [heldControls]);

  const handleAxisGestureSync = React.useCallback((prevActions: ControlAction[], nextActions: ControlAction[]) => {
    for (const a of prevActions) {
      if (!nextActions.includes(a)) {
        heldPanelActionsRef.current.delete(a);
        heldControls.current.delete(a);
      }
    }
    for (const a of nextActions) {
      heldPanelActionsRef.current.add(a);
      heldControls.current.add(a);
    }
  }, [heldControls]);

  // Clear any panel-held continuous actions when docking or switching Battle/Landing mode
  useEffect(() => {
    for (const action of heldPanelActionsRef.current) {
      heldControls.current.delete(action);
    }
    heldPanelActionsRef.current.clear();
  }, [isDocked, flightMode, heldControls]);

  useEffect(() => {
    return () => {
      for (const action of heldPanelActionsRef.current) {
        heldControls.current.delete(action);
      }
      heldPanelActionsRef.current.clear();
    };
  }, [heldControls]);

  const hasTarget = targetIndex !== null;
  const getCurrentSpeed = React.useCallback(() => flightStateRef.current.speed, [flightStateRef]);

  // Build the 10 persistent blue slots (5 left/top + 5 right/bottom)
  const renderBlueHold = (
    key: string,
    label: string,
    action: ControlAction,
    color: FunctionButtonColor = 'blue',
    icon?: React.ReactNode,
    ariaLabel?: string
  ) => (
    <FunctionButton
      key={key}
      label={label}
      icon={icon}
      ariaLabel={ariaLabel}
      color={color}
      holdAction={action}
      onHoldStart={handlePanelHoldStart}
      onHoldEnd={handlePanelHoldEnd}
    />
  );

  const renderBlueTap = (
    key: string,
    label: string,
    onClick: () => void,
    color: FunctionButtonColor = 'blue',
    icon?: React.ReactNode,
    ariaLabel?: string
  ) => (
    <FunctionButton key={key} label={label} icon={icon} ariaLabel={ariaLabel} color={color} onClick={onClick} />
  );

  const hyperspaceDist = calc_distance(dockedPlanet, hyperspacePlanet);
  const canHyperspace = hyperspaceDist > 0 && commander.fuel >= hyperspaceDist;
  const hasGalDrive = commander.equipment.includes(Equipment.GAL_DRIVE);
  const canGalacticJump = !autoPilot && hyperspaceDist === 0 && hasGalDrive && condition === Condition.GREEN;
  const openGitHub = () => {
    window.open(GITHUB_REPO_URL, '_blank', 'noopener,noreferrer');
  };

  const renderUnmOrHyprButton = (key: string) => {
    if (hyperReady) {
      return (
        <FunctionButton
          key={key}
          label="ABRT"
          color="red"
          onClick={hyperGalactic ? galacticHyperspace : hyperspace}
          ariaLabel="Abort Hyperspace Countdown"
        />
      );
    }
    if (hasTarget || missileArmed) {
      return (
        <FunctionButton
          key={key}
          label="UNM"
          color={missileArmed ? 'amber' : 'cyan'}
          onClick={unarmMissile}
        />
      );
    }
    if (hyperspaceDist > 0) {
      return (
        <FunctionButton
          key={key}
          label="HYPR"
          color={canHyperspace ? 'cyan' : 'blue'}
          onClick={hyperspace}
          ariaLabel={canHyperspace ? 'Hyperspace Jump' : 'Hyperspace (Check Fuel / Press for Status)'}
        />
      );
    }
    if (canGalacticJump) {
      return (
        <FunctionButton
          key={key}
          label="GLXY"
          color="amber"
          onClick={galacticHyperspace}
        />
      );
    }
    if (canDriveJump) {
      return renderBlueHold(key, 'DJMP', 'jumpWarp', 'cyan', undefined, 'Drive Jump (J)');
    }
    return (
      <FunctionButton
        key={key}
        label="DJMP"
        color="blue"
        onClick={() => { jumpWarp(); }}
        ariaLabel="Drive Jump (Locked — Press for Reason)"
      />
    );
  };

  const renderLockButton = (key: string) => (
    <LockGestureButton
      key={key}
      hasTarget={hasTarget}
      missileArmed={missileArmed}
      onTapLockHostile={lockHostileTarget}
      onTapFireMissile={fireMissile}
      onCycleNonHostile={cycleNonHostileTarget}
    />
  );

  const renderRollGestureButton = (key: string, primaryAction: 'rollLeft' | 'rollRight') => (
    <AxisGestureButton
      key={key}
      primaryAction={primaryAction}
      upAction="pitchUp"
      downAction="pitchDown"
      leftAction="rollLeft"
      rightAction="rollRight"
      primaryIcon={primaryAction === 'rollLeft' ? <IconRollLeft /> : <IconRollRight />}
      upIcon={<IconPitchUp />}
      downIcon={<IconPitchDown />}
      leftIcon={<IconRollLeft />}
      rightIcon={<IconRollRight />}
      ariaLabel={primaryAction === 'rollLeft' ? 'Roll Left (drag up/down to pitch)' : 'Roll Right (drag up/down to pitch)'}
      title="Hold: roll. Drag up/down: pitch up/down (diagonal: roll + pitch)"
      onSyncActions={handleAxisGestureSync}
    />
  );

  const renderStrafeGestureButton = (key: string, primaryAction: 'strafeLeft' | 'strafeRight') => (
    <AxisGestureButton
      key={key}
      primaryAction={primaryAction}
      upAction="strafeUp"
      downAction="strafeDown"
      leftAction="strafeLeft"
      rightAction="strafeRight"
      primaryIcon={primaryAction === 'strafeLeft' ? <IconStrafeLeft /> : <IconStrafeRight />}
      upIcon={<IconStrafeUp />}
      downIcon={<IconStrafeDown />}
      leftIcon={<IconStrafeLeft />}
      rightIcon={<IconStrafeRight />}
      ariaLabel={primaryAction === 'strafeLeft' ? 'Strafe Left (drag up/down for W/S strafe)' : 'Strafe Right (drag up/down for W/S strafe)'}
      title="Hold: strafe left/right. Drag up/down: strafe up/down (WASD)"
      onSyncActions={handleAxisGestureSync}
    />
  );

  const renderSpdButton = (key: string, label: string, stepDelta: number, onStep: () => void) => (
    <SpeedGestureButton
      key={key}
      label={label}
      stepDelta={stepDelta}
      getCurrentSpeed={getCurrentSpeed}
      onStep={onStep}
      onSetSpeed={setSpeed}
    />
  );

  const hasDockingComputer = commander.equipment.includes(Equipment.DOCK_COMP);
  const hasEscapePod = commander.equipment.includes(Equipment.ESCAPE_POD);
  const targetObj = targetIndex !== null ? universe.current[targetIndex] : undefined;
  const isStationSelected = Boolean(
    targetObj &&
    !(targetObj.flags & FLG_DEAD) &&
    (targetObj.type === ShipType.CORIOLIS || targetObj.type === ShipType.DODEC)
  );
  const showStationDockAction = autoPilot || isStationSelected || stationNearby;

  const renderFireOrDockButton = (key: string) => {
    if (flightMode === 'BATTLE') {
      return (
        <FireGestureButton
          key={key}
          onHoldStart={handlePanelHoldStart}
          onHoldEnd={handlePanelHoldEnd}
          onTriggerEnergyBomb={activateEnergyBomb}
        />
      );
    }
    if (!showStationDockAction) {
      return (
        <FunctionButton
          key={key}
          label="ESCP"
          color={hasEscapePod ? 'amber' : 'blue'}
          onClick={launchEscapePod}
          ariaLabel="Launch Escape Pod"
        />
      );
    }
    if (hasDockingComputer) {
      return (
        <FunctionButton
          key={key}
          label={autoPilot ? 'STOP' : 'DOCK'}
          color={autoPilot ? 'amber' : 'cyan'}
          active={autoPilot}
          onClick={toggleAutoPilot}
        />
      );
    }
    return (
      <FunctionButton
        key={key}
        label={dockingPermission ? 'OK' : 'PERM'}
        color={dockingPermission ? 'green' : 'blue'}
        active={dockingPermission}
        onClick={requestDockingPermission}
      />
    );
  };

  const [showMenu, setShowMenu] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [showRecorderSettings, setShowRecorderSettings] = useState(false);
  const [showDashboardTracer, setShowDashboardTracer] = useState(false);
  const [recorderSettings, setRecorderSettings] = useState<WebmRecorderSettings>(() => loadWebmSettings());
  const [recordingStatus, setRecordingStatus] = useState<'IDLE' | 'RECORDING' | 'FINALIZING'>('IDLE');
  const importFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const triggerImportPicker = () => importFileInputRef.current?.click();

  const hudMessageRef = React.useRef(message);
  hudMessageRef.current = message;
  const recorderSessionRef = React.useRef<WebmRecorderSession | null>(null);
  if (!recorderSessionRef.current) {
    recorderSessionRef.current = new WebmRecorderSession();
  }

  useEffect(() => {
    return () => {
      recorderSessionRef.current?.dispose();
    };
  }, []);

  const updateRecorderSettings = React.useCallback((patch: Partial<WebmRecorderSettings>) => {
    setRecorderSettings((prev) => {
      const next = { ...prev, ...patch };
      saveWebmSettings(next);
      return next;
    });
  }, []);

  const getRecorderCallbacks = React.useCallback(() => ({
    getHudMessage: () => hudMessageRef.current,
    onStateChange: (nextState: 'IDLE' | 'RECORDING' | 'FINALIZING') => {
      setRecordingStatus(nextState);
    },
    onWarning: (msg: string, isError?: boolean) => {
      showTimedMessage(msg, isError ? 2600 : 2200);
      soundManager.play(isError ? Snd.BEEP : Snd.BOOP);
    },
  }), [showTimedMessage]);

  const handleStartRecording = React.useCallback(() => {
    void recorderSessionRef.current?.start(recorderSettings, getRecorderCallbacks());
  }, [recorderSettings, getRecorderCallbacks]);

  const handleStopRecording = React.useCallback(() => {
    recorderSessionRef.current?.stop(getRecorderCallbacks());
  }, [getRecorderCallbacks]);

  const renderSaveButton = (key: string) => (
    <SaveLoadGestureButton
      key={key}
      baseLabel="SAVE"
      altLabel="SHRE"
      gestureDir="UP"
      ariaLabel="Save Game (drag up to Share JSON)"
      title="Tap: save game. Drag up: share / export .json"
      onTap={saveGame}
      onGesture={() => { void exportSaveJson(); }}
    />
  );

  const renderLoadButton = (key: string) => (
    <SaveLoadGestureButton
      key={key}
      baseLabel="LOAD"
      altLabel="IMPT"
      gestureDir="DOWN"
      ariaLabel="Load Game (drag down to Import JSON)"
      title="Tap: load game. Drag down: import .json file"
      onTap={loadGame}
      onGesture={triggerImportPicker}
    />
  );

  const renderRecButton = (key: string) => (
    <RecGestureButton
      key={key}
      status={recordingStatus}
      onStart={handleStartRecording}
      onStop={handleStopRecording}
      onOpenSettings={() => setShowRecorderSettings(true)}
    />
  );

  const isLandingMode = !isDocked && flightMode === 'LANDING';

  const hasFuelScoops = commander.equipment.includes(Equipment.FUEL_SCOOPS);
  const hasECM = commander.equipment.includes(Equipment.ECM);

  // Landscape Left outer column (5 persistent blue slots)
  // Docked 1-5: Save, Load, [REC]/[STOP], empty, GitHub
  const leftBlueButtons = isDocked
    ? [
        renderSaveButton('lb-d-save'),
        renderLoadButton('lb-d-load'),
        renderRecButton('lb-d-rec'),
        <FunctionButton key="lb-d-empty" label="" color="blueDim" disabled />,
        renderBlueTap('lb-d-gh', 'GIT', openGitHub, 'blue', <IconGitHub />, 'GitHub Source'),
      ]
    : [
        renderRollGestureButton('lb-rlt', 'rollLeft'),
        renderStrafeGestureButton('lb-slt', 'strafeLeft'),
        renderUnmOrHyprButton('lb-unm'),
        renderSpdButton('lb-spdp', 'SPD+', 2, increaseSpeed),
        renderSpdButton('lb-spdm', 'SPD-', -2, decreaseSpeed),
      ];

  // Landscape Right outer column (5 persistent blue slots)
  // Docked 6-10: [SETT], [KEYS], [DOCS], [3D], [QUIT]
  const rightBlueButtons = isDocked
    ? [
        renderBlueTap('rb-d-sett', 'SETT', () => setScreen(Screen.OPTIONS), 'blue'),
        renderBlueTap('rb-d-keys', 'KEYS', () => setScreen(Screen.REMAP_KEYS), 'blue'),
        renderBlueTap('rb-d-docs', 'DOCS', () => setScreen(Screen.DASHBOARD_DOCS), 'blue'),
        renderBlueTap('rb-d-3d', '3D', () => setScreen(Screen.MODEL_VIEWER), 'blue'),
        renderBlueTap('rb-d-quit', 'QUIT', resetGame, 'red'),
      ]
    : [
        renderRollGestureButton('rb-rrt', 'rollRight'),
        renderStrafeGestureButton('rb-srt', 'strafeRight'),
        isLandingMode
          ? renderBlueTap('rb-scop', 'SCOP', activateFuelScoop, hasFuelScoops ? 'cyan' : 'blue', undefined, 'Fuel Scoop')
          : renderBlueTap('rb-ecm', 'ECM', activateECM, hasECM ? 'cyan' : 'blue', undefined, 'E.C.M.'),
        isLandingMode
          ? renderBlueTap('rb-trk', 'TRCK', cycleNonHostileTarget, hasTarget ? 'cyan' : 'blue', undefined, 'Track Object / Station')
          : renderLockButton('rb-lck'),
        renderFireOrDockButton('rb-fire'),
      ];

  const speedControls = (
      <div className="grid grid-rows-5 gap-[1px] w-full h-full min-h-0">
          {leftBlueButtons}
      </div>
  );

  const renderViewControls = (isLandscape: boolean) => (
      <div className={`grid ${isLandscape ? 'grid-rows-5' : 'grid-cols-5'} gap-[1px] w-full h-full min-h-0 min-w-0`}>
          <FunctionButton label={isDocked ? "F1\nLNCH" : "F1\nFRNT"} onClick={() => isDocked ? launch() : setScreen(Screen.FRONT_VIEW)} active={currentScreen === Screen.FRONT_VIEW} />
          <FunctionButton label={"F2\nREAR"} onClick={() => !isDocked && setScreen(Screen.REAR_VIEW)} active={currentScreen === Screen.REAR_VIEW} />
          <FunctionButton label={"F3\nLEFT"} onClick={() => !isDocked && setScreen(Screen.LEFT_VIEW)} active={currentScreen === Screen.LEFT_VIEW} />
          <FunctionButton label={isDocked ? "F4\nEQIP" : "F4\nRGHT"} onClick={() => isDocked ? setScreen(Screen.EQUIP_SHIP) : setScreen(Screen.RIGHT_VIEW)} active={currentScreen === Screen.RIGHT_VIEW || currentScreen === Screen.EQUIP_SHIP} />
          <FunctionButton label={"F5\nGLXY"} onClick={() => setScreen(Screen.GALACTIC_CHART)} active={currentScreen === Screen.GALACTIC_CHART} />
      </div>
  );

  const renderInfoControls = (isLandscape: boolean) => (
      <div className={`grid ${isLandscape ? 'grid-rows-5' : 'grid-cols-5'} gap-[1px] w-full h-full min-h-0 min-w-0`}>
          <FunctionButton label={"F6\nLOCL"} onClick={() => setScreen(Screen.SHORT_RANGE_CHART)} active={currentScreen === Screen.SHORT_RANGE_CHART} />
          <FunctionButton label={"F7\nDATA"} onClick={() => setScreen(Screen.PLANET_DATA)} active={currentScreen === Screen.PLANET_DATA} />
          <FunctionButton label={"F8\nMRKT"} onClick={() => setScreen(Screen.MARKET_PRICES)} active={currentScreen === Screen.MARKET_PRICES} />
          <FunctionButton label={"F9\nSTAT"} onClick={() => setScreen(Screen.CMDR_STATUS)} active={currentScreen === Screen.CMDR_STATUS} />
          <FunctionButton label={"F10\nINVT"} onClick={() => setScreen(Screen.INVENTORY)} active={currentScreen === Screen.INVENTORY} />
      </div>
  );

  const combatControls = (
      <div className="grid grid-rows-5 gap-[1px] w-full h-full min-h-0">
          {rightBlueButtons}
      </div>
  );

  // Portrait Bottom Panel (2x5 = 10 persistent blue slots):
  // Flight Row 1: Roll Left | Roll Right | SPD+ | UNM/HYPR | ECM (or SCOP)
  // Flight Row 2: Strafe Left | Strafe Right | SPD- | LOCK (or TRCK) | FIRE (or PERM/DOCK/ESCP in LANDING)
  // Docked Row 1: SAVE (up=SHRE) | LOAD (down=IMPT) | REC/STOP (up=RSET) | empty | GIT
  // Docked Row 2: SETT | KEYS | DOCS | 3D | QUIT
  const portraitSpacecraftControls = (
      <div className="grid grid-cols-5 grid-rows-2 gap-[1px] w-full h-full min-h-0 min-w-0">
          {isDocked ? (
              <>
                  {renderSaveButton('pb-d-save')}
                  {renderLoadButton('pb-d-load')}
                  {renderRecButton('pb-d-rec')}
                  <FunctionButton key="pb-d-empty" label="" color="blueDim" disabled />
                  {renderBlueTap('pb-d-gh', 'GIT', openGitHub, 'blue', <IconGitHub />, 'GitHub Source')}

                  {renderBlueTap('pb-d-sett', 'SETT', () => setScreen(Screen.OPTIONS), 'blue')}
                  {renderBlueTap('pb-d-keys', 'KEYS', () => setScreen(Screen.REMAP_KEYS), 'blue')}
                  {renderBlueTap('pb-d-docs', 'DOCS', () => setScreen(Screen.DASHBOARD_DOCS), 'blue')}
                  {renderBlueTap('pb-d-3d', '3D', () => setScreen(Screen.MODEL_VIEWER), 'blue')}
                  {renderBlueTap('pb-d-quit', 'QUIT', resetGame, 'red')}
              </>
          ) : (
              <>
                  {renderRollGestureButton('pb-rlt', 'rollLeft')}
                  {renderRollGestureButton('pb-rrt', 'rollRight')}
                  {renderSpdButton('pb-spdp', 'SPD+', 2, increaseSpeed)}
                  {renderUnmOrHyprButton('pb-unm')}
                  {isLandingMode
                    ? renderBlueTap('pb-scop', 'SCOP', activateFuelScoop, hasFuelScoops ? 'cyan' : 'blue', undefined, 'Fuel Scoop')
                    : renderBlueTap('pb-ecm', 'ECM', activateECM, hasECM ? 'cyan' : 'blue', undefined, 'E.C.M.')}

                  {renderStrafeGestureButton('pb-slt', 'strafeLeft')}
                  {renderStrafeGestureButton('pb-srt', 'strafeRight')}
                  {renderSpdButton('pb-spdm', 'SPD-', -2, decreaseSpeed)}
                  {isLandingMode
                    ? renderBlueTap('pb-trk', 'TRCK', cycleNonHostileTarget, hasTarget ? 'cyan' : 'blue', undefined, 'Track Object / Station')
                    : renderLockButton('pb-lck')}
                  {renderFireOrDockButton('pb-fire')}
              </>
          )}
      </div>
  );

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    file.text().then((text) => {
      void importSaveJson(text);
    }).catch(() => {
      // ignore read failure
    });
    setShowMenu(false);
  };

  return (
    <Scaler>
      {(isLandscape) => (
        <>
          {/* Panel 1: Left (Landscape) = Speed + F1-F5 | Top (Portrait) = All F1-F10 rows (50%/50% height) */}
          <div className={`flex ${isLandscape ? 'flex-row w-[146px] h-[375px] gap-[1px]' : 'flex-col w-[375px] h-[146px] gap-[1px]'} bg-[#111] border-gray-800 ${isLandscape ? 'border-r' : 'border-b'}`}>
              {isLandscape ? (
                  <>
                      <div className="flex-1 h-full min-w-0">
                          {speedControls}
                      </div>
                      <div className="flex-1 h-full min-w-0">
                          {renderViewControls(isLandscape)}
                      </div>
                  </>
              ) : (
                  <>
                      <div className="flex-1 w-full min-h-0">
                          {renderViewControls(isLandscape)}
                      </div>
                      <div className="flex-1 w-full min-h-0">
                          {renderInfoControls(isLandscape)}
                      </div>
                  </>
              )}
          </div>

          {/* Game Square (Viewport) - Exactly 375x375 */}
          <div className="w-[375px] h-[375px] relative bg-black shrink-0">
              <MainViewport />
              
              {/* Triple Dot Menu Button */}
              <button 
                  className="absolute top-2 right-2 z-50 text-white hover:text-green-400 font-bold text-2xl leading-none bg-black/50 rounded"
                  onClick={() => setShowMenu(true)}
              >
                  ⋮
              </button>
              
              {/* Hidden JSON file picker for Import Save / Config */}
              <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportFileChange}
              />

              {/* Menu Modal */}
              {showMenu && (
                  <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center font-mono text-[22px] leading-none">
                      <div className="bg-[#111] border-2 border-green-700 px-1 py-[2px] w-[295px] max-h-[360px] overflow-y-auto flex flex-col gap-0 shadow-[0_0_15px_#00ff0033]">
                          <div className="flex justify-between items-center border-b border-green-700">
                              <span className="text-yellow-400 font-bold">MENU</span>
                              <button onClick={() => setShowMenu(false)} className="text-red-500 hover:text-red-400 px-1">X</button>
                          </div>
                          
                          <div className="flex items-center justify-between gap-2">
                              <button className="flex-1 text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { saveGame(); setShowMenu(false); }}>1. SAVE GAME</button>
                              <button className="text-right text-cyan-400 hover:bg-cyan-900 hover:text-white uppercase leading-none px-1 shrink-0" onClick={() => { void exportSaveJson(); setShowMenu(false); }}>SHARE</button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                              <button className="flex-1 text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { loadGame(); setShowMenu(false); }}>2. LOAD GAME</button>
                              <button className="text-right text-cyan-400 hover:bg-cyan-900 hover:text-white uppercase leading-none px-1 shrink-0" onClick={() => { importFileInputRef.current?.click(); }}>IMPORT</button>
                          </div>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.OPTIONS); setShowMenu(false); }}>3. GAME SETTINGS</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.REMAP_KEYS); setShowMenu(false); }}>4. REMAP KEYS</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.DASHBOARD_DOCS); setShowMenu(false); }}>5. DASHBOARD GUIDE</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.MODEL_VIEWER); setShowMenu(false); }}>6. MODEL VIEWER</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { resetGame(); setShowMenu(false); }}>7. QUIT TO MENU</button>
                          <div className="flex items-center justify-between gap-2 border-t border-green-900/70 mt-[2px] pt-[2px]">
                              <button
                                  className={`flex-1 text-left uppercase leading-none ${
                                    recordingStatus === 'RECORDING'
                                      ? 'text-red-400 hover:bg-red-900 hover:text-white font-bold'
                                      : 'text-cyan-400 hover:bg-cyan-900 hover:text-white'
                                  }`}
                                  disabled={recordingStatus === 'FINALIZING'}
                                  onClick={() => {
                                    if (recordingStatus === 'RECORDING') {
                                      handleStopRecording();
                                    } else {
                                      handleStartRecording();
                                    }
                                    setShowMenu(false);
                                  }}
                              >
                                  {recordingStatus === 'FINALIZING'
                                    ? '8. FINALIZING...'
                                    : recordingStatus === 'RECORDING'
                                    ? '8. STOP REC (WEBM)'
                                    : '8. REC WEBM VIDEO'}
                              </button>
                              <button
                                  className="text-right text-yellow-400 hover:bg-yellow-900/40 uppercase leading-none px-1 shrink-0"
                                  onClick={() => { setShowMenu(false); setShowRecorderSettings(true); }}
                              >
                                  CFG
                              </button>
                          </div>
                          <button
                              className="text-left text-cyan-300 hover:bg-cyan-900 hover:text-white uppercase leading-none"
                              onClick={() => { setShowMenu(false); setShowDashboardTracer(true); }}
                          >
                              9. DASHBOARD TRACER
                          </button>
                          
                          <div className="border-t border-green-700 mt-[2px] pt-[2px]">
                              <button 
                                  className="w-full text-left text-yellow-300 font-bold hover:bg-yellow-900/30 flex items-center gap-2 uppercase leading-none text-[22px]"
                                  onClick={() => setDebugMode(!debugMode)}
                              >
                                  <span>0. DEBUG / CHEATS:</span>
                                  <span>{debugMode ? '(ON)' : '(OFF)'}</span>
                              </button>
                              
                              {debugMode && (
                                  <div className="flex flex-col gap-0 pl-3 text-[20px] leading-tight uppercase text-green-500">
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatAddCredits(); setShowMenu(false); }}>ADD 1000 CR</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatMaxFuel(); setShowMenu(false); }}>MAX FUEL</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatRefillShields(); setShowMenu(false); }}>REFILL SHIELDS</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatMaxMissiles(); setShowMenu(false); }}>MAX MISSILES</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatAllEquipment(); setShowMenu(false); }}>ALL EQUIPMENT</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatCleanRecord(); setShowMenu(false); }}>CLEAN RECORD</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatInstantDock(); setShowMenu(false); }}>INSTANT DOCK</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatClearHostiles(); setShowMenu(false); }}>CLEAR HOSTILES</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatSpawnThargoid(); setShowMenu(false); }}>SPAWN THARGOID</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatSpawnCougar(); setShowMenu(false); }}>SPAWN COUGAR</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatGalacticJump(); setShowMenu(false); }}>GALACTIC JUMP</button>
                                      <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase" onClick={() => { cheatSetEliteRank(); setShowMenu(false); }}>SET ELITE RANK</button>
                                      <button
                                          className={`text-left hover:bg-green-900 hover:text-white px-1 uppercase flex items-center gap-2 ${invincible ? 'text-yellow-300 font-bold' : ''}`}
                                          onClick={() => { cheatToggleInvincible(); setShowMenu(false); }}
                                      >
                                          <span>INVINCIBILITY:</span>
                                          <span>{invincible ? '(ON)' : '(OFF)'}</span>
                                      </button>
                                  </div>
                              )}
                          </div>
                      </div>
                  </div>
              )}

              {/* Interactive SVG Dashboard Layout Tracer */}
              {showDashboardTracer && (
                  <DashboardTracer onClose={() => setShowDashboardTracer(false)} />
              )}

              {/* WebM Recorder Settings Modal (Drag UP from [REC] or CFG in Menu) */}
              {showRecorderSettings && (
                  <div className="absolute inset-0 bg-black/85 z-50 flex items-center justify-center font-mono text-[20px] leading-none">
                      <div className="bg-[#111] border-2 border-cyan-500 px-2 py-2 w-[310px] max-h-[360px] overflow-y-auto flex flex-col gap-2 shadow-[0_0_15px_#06b6d444]">
                          <div className="flex justify-between items-center border-b border-cyan-700 pb-1">
                              <span className="text-cyan-300 font-bold uppercase">WEBM RECORDER</span>
                              <button
                                  onClick={() => setShowRecorderSettings(false)}
                                  className="text-red-500 hover:text-red-400 px-1"
                              >
                                  X
                              </button>
                          </div>

                          <div className="flex items-center justify-center gap-2 text-green-400">
                              <span>SOURCE:</span>
                              <button
                                  className="border border-cyan-700 bg-cyan-950/60 text-cyan-200 px-2 py-0.5 uppercase hover:bg-cyan-900"
                                  onClick={() =>
                                    updateRecorderSettings({
                                      source: recorderSettings.source === 'VIEWPORT' ? 'SCREEN' : 'VIEWPORT',
                                    })
                                  }
                              >
                                  {recorderSettings.source === 'VIEWPORT' ? 'VIEWPORT' : 'SCREEN SHARE'}
                              </button>
                          </div>

                          <div className="flex items-center justify-center gap-2 text-green-400">
                              <span>FRAME RATE:</span>
                              <button
                                  className="border border-cyan-700 bg-cyan-950/60 text-cyan-200 px-2 py-0.5 uppercase hover:bg-cyan-900"
                                  onClick={() =>
                                    updateRecorderSettings({
                                      fps: recorderSettings.fps === 30 ? 60 : 30,
                                    })
                                  }
                              >
                                  {recorderSettings.fps} FPS
                              </button>
                          </div>

                          <div className="flex items-center justify-center gap-2 text-green-400">
                              <span>RESOLUTION:</span>
                              <button
                                  className="border border-cyan-700 bg-cyan-950/60 text-cyan-200 px-2 py-0.5 uppercase hover:bg-cyan-900"
                                  disabled={recorderSettings.source === 'SCREEN'}
                                  onClick={() =>
                                    updateRecorderSettings({
                                      scale: recorderSettings.scale === 2 ? 1 : 2,
                                    })
                                  }
                              >
                                  {recorderSettings.source === 'SCREEN'
                                    ? 'NATIVE'
                                    : recorderSettings.scale === 2
                                    ? '750P (2X)'
                                    : '375P (1X)'}
                              </button>
                          </div>

                          <div className="flex items-center justify-center gap-2 text-green-400">
                              <span>BITRATE:</span>
                              <button
                                  className="border border-cyan-700 bg-cyan-950/60 text-cyan-200 px-2 py-0.5 uppercase hover:bg-cyan-900"
                                  onClick={() =>
                                    updateRecorderSettings({
                                      bitrateMbps:
                                        recorderSettings.bitrateMbps === 2.5
                                          ? 5
                                          : recorderSettings.bitrateMbps === 5
                                          ? 8
                                          : 2.5,
                                    })
                                  }
                              >
                                  {recorderSettings.bitrateMbps} MBPS
                              </button>
                          </div>

                          <div className="flex items-center justify-center gap-2 text-green-400">
                              <span>AUDIO:</span>
                              <button
                                  className="border border-cyan-700 bg-cyan-950/60 text-cyan-200 px-2 py-0.5 uppercase hover:bg-cyan-900"
                                  onClick={() =>
                                    updateRecorderSettings({
                                      includeAudio: !recorderSettings.includeAudio,
                                    })
                                  }
                              >
                                  {recorderSettings.includeAudio ? 'ON' : 'OFF'}
                              </button>
                          </div>

                          <p className="text-[14px] text-gray-400 leading-tight normal-case border-t border-cyan-900/60 pt-1">
                              {recorderSettings.source === 'VIEWPORT'
                                ? 'Captures 3D space, cockpit dashboard, alerts, and synth audio directly to .webm.'
                                : 'Uses browser screen capture dialog for full side panels + viewport.'}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                  className={`flex-1 py-1 font-bold uppercase border ${
                                    recordingStatus === 'RECORDING'
                                      ? 'bg-red-900 border-red-400 text-white'
                                      : 'bg-cyan-900 border-cyan-400 text-white'
                                  }`}
                                  disabled={recordingStatus === 'FINALIZING'}
                                  onClick={() => {
                                    setShowRecorderSettings(false);
                                    if (recordingStatus === 'RECORDING') {
                                      handleStopRecording();
                                    } else {
                                      handleStartRecording();
                                    }
                                  }}
                              >
                                  {recordingStatus === 'FINALIZING'
                                    ? 'WAIT...'
                                    : recordingStatus === 'RECORDING'
                                    ? 'STOP REC'
                                    : 'START REC'}
                              </button>
                              <button
                                  className="px-3 py-1 border border-gray-600 text-gray-300 uppercase hover:text-white"
                                  onClick={() => setShowRecorderSettings(false)}
                              >
                                  CLOSE
                              </button>
                          </div>
                      </div>
                  </div>
              )}

              {/* Witchspace Interdiction Pause Warning Modal */}
              {witchspaceWarningOpen && (
                  <div className="absolute inset-0 bg-black/85 z-50 flex items-center justify-center font-mono text-[16px] leading-tight">
                      <div className="bg-[#111] border-2 border-red-600 px-2.5 py-2 w-[315px] max-h-[360px] overflow-y-auto flex flex-col gap-2 shadow-[0_0_18px_#dc262655]">
                          <div className="flex justify-between items-center border-b border-red-700 pb-1">
                              <span className="text-red-400 font-bold uppercase text-[18px]">WITCHSPACE INTERDICTION</span>
                              <span className="text-yellow-300 text-[13px] font-bold px-1 border border-yellow-600 bg-yellow-950/60">PAUSED</span>
                          </div>

                          <p className="text-amber-300 text-[14px]">
                              Thargoid interdiction field collapsed your hyperspace tunnel between stars.
                          </p>

                          <ul className="list-disc pl-4 flex flex-col gap-1 text-[13px] text-green-400">
                              <li><span className="text-white font-bold">NO LOCAL SPACE:</span> No Sun, Planet, Station, or F8 Market. Compass is dead.</li>
                              <li><span className="text-white font-bold">SYSTEMS JAMMED:</span> Drive Jump (J) and Escape Pod are disabled.</li>
                              <li><span className="text-white font-bold">THARGOID SWARM:</span> Motherships carry heavy shields, ECM, and release Thargons.</li>
                              <li><span className="text-white font-bold">ALIEN SALVAGE:</span> Destroy carriers to disarm Thargons, then Fuel Scoop them as Alien Items.</li>
                              <li><span className="text-white font-bold">ESCAPE ROUTE:</span> Select a nearby star (F6) and Hyperspace (H) out. Emergency fuel reserve ensured.</li>
                          </ul>

                          <label className="flex items-center gap-2 text-[14px] text-gray-300 cursor-pointer select-none border-t border-red-900/70 pt-1.5">
                              <input
                                  type="checkbox"
                                  checked={dontShowWitchspaceAgain}
                                  onChange={(e) => setDontShowWitchspaceAgain(e.target.checked)}
                                  className="accent-red-500 w-4 h-4 cursor-pointer"
                              />
                              <span className="uppercase">Don&apos;t show this warning again</span>
                          </label>

                          <button
                              type="button"
                              onClick={() => dismissWitchspaceWarning(dontShowWitchspaceAgain)}
                              className="w-full py-1.5 bg-red-900 hover:bg-red-800 border border-red-400 text-white font-bold uppercase text-[17px] tracking-wide"
                          >
                              RESUME COMBAT
                          </button>
                      </div>
                  </div>
              )}

              {/* Optional CRT Scanlines Overlay */}
              {settings.scanlines > 0 && (() => {
                  const isStrong = settings.scanlines >= 2;
                  const isDouble = settings.scanlines === 3;
                  return (
                      <>
                          <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-[59]"
                              style={{
                                  backdropFilter: isStrong
                                      ? 'brightness(1.12) contrast(1.04)'
                                      : 'brightness(1.06)',
                                  WebkitBackdropFilter: isStrong
                                      ? 'brightness(1.12) contrast(1.04)'
                                      : 'brightness(1.06)',
                              }}
                          />
                          <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-[60] mix-blend-overlay"
                              style={{
                                  backgroundImage: isDouble
                                      ? 'repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.36) 0px, rgba(255, 255, 255, 0.36) 2px, rgba(0, 0, 0, 0.36) 2px, rgba(0, 0, 0, 0.36) 4px)'
                                      : isStrong
                                          ? 'repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.36) 0px, rgba(255, 255, 255, 0.36) 1px, rgba(0, 0, 0, 0.36) 1px, rgba(0, 0, 0, 0.36) 2px)'
                                          : 'repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.20) 0px, rgba(255, 255, 255, 0.20) 1px, rgba(0, 0, 0, 0.20) 1px, rgba(0, 0, 0, 0.20) 2px)',
                              }}
                          />
                          <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-[61]"
                              style={{
                                  backgroundImage: isStrong
                                      ? 'radial-gradient(ellipse at center, transparent 58%, rgba(0, 0, 0, 0.34) 100%)'
                                      : 'radial-gradient(ellipse at center, transparent 66%, rgba(0, 0, 0, 0.20) 100%)',
                              }}
                          />
                      </>
                  );
              })()}
          </div>

          {/* Panel 2: Right (Landscape) = F6-F10 + Combat | Bottom (Portrait) = All spacecraft controls */}
          <div className={`flex ${isLandscape ? 'flex-row w-[146px] h-[375px] gap-[1px]' : 'flex-col w-[375px] h-[146px]'} bg-[#111] border-gray-800 ${isLandscape ? 'border-l' : 'border-t'}`}>
              {isLandscape ? (
                  <>
                      <div className="flex-1 h-full min-w-0">
                          {renderInfoControls(isLandscape)}
                      </div>
                      <div className="flex-1 h-full min-w-0">
                          {combatControls}
                      </div>
                  </>
              ) : (
                  portraitSpacecraftControls
              )}
          </div>
        </>
      )}
    </Scaler>
  );
};

export default function App() {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    assetManager.loadAll().finally(() => {
        setLoaded(true);
    });
  }, []);

  if (!loaded) return (
      <div className="w-full h-screen bg-black text-green-500 font-mono flex flex-col items-center justify-center gap-[1px]">
          <div className="text-2xl animate-pulse">INITIALIZING SYSTEMS...</div>
          <div className="w-64 h-2 bg-gray-800 rounded overflow-hidden">
              <div className="h-full bg-green-500 animate-[width_1s_ease-out_forwards]" style={{width: '100%'}}></div>
          </div>
      </div>
  );

  return (
    <GameProvider>
      <GameInterface />
    </GameProvider>
  );
}
