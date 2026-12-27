import React, { useEffect, useRef } from 'react';
import { SHIP_MODELS_3D } from '../data/shipModels3D';
import { ShipType } from '../types';

interface MissionShipPreviewProps {
  shipType: ShipType;
}

export const MissionShipPreview = ({ shipType }: MissionShipPreviewProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const model = SHIP_MODELS_3D[shipType];
    if (!model) return;

    let maxRadius = 1;
    for (const [x, y, z] of model.points) {
      const r = Math.hypot(x, y, z);
      if (r > maxRadius) maxRadius = r;
    }

    let animId = 0;
    const startMs = performance.now();

    const render = (nowMs: number) => {
      animId = requestAnimationFrame(render);
      const t = (nowMs - startMs) * 0.001;
      const yaw = t * 1.1;
      const pitch = Math.sin(t * 0.7) * 0.35 + 0.3;

      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#030804';
      ctx.fillRect(0, 0, w, h);

      // Subtle wireframe grid ring
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.2)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

      const scale = Math.min(w, h) * 0.38;
      const projected = model.points.map(([px, py, pz]) => {
        const nx = px / maxRadius;
        const ny = py / maxRadius;
        const nz = pz / maxRadius;

        // Rotate around Y then X
        const rx = nx * cy + nz * sy;
        const rz1 = -nx * sy + nz * cy;
        const ry = ny * cp - rz1 * sp;
        const rz = ny * sp + rz1 * cp;

        const persp = 2.6 / (2.6 - rz * 0.65);
        return {
          x: w * 0.5 + rx * scale * persp,
          y: h * 0.5 - ry * scale * persp,
          z: rz,
        };
      });

      // Backface-culled shaded faces
      const sortedFaces = model.faces
        .map((face) => {
          const rx = face.nx * cy + face.nz * sy;
          const rz1 = -face.nx * sy + face.nz * cy;
          const ry = face.ny * cp - rz1 * sp;
          const rz = face.ny * sp + rz1 * cp;
          if (rz <= 0) return null;
          const len = Math.hypot(rx, ry, rz) || 1;
          const light = Math.max(0.25, Math.min(1, (rx * 0.35 + ry * 0.55 + rz * 0.75) / len));
          const avgZ =
            face.pts.reduce((acc, idx) => acc + (projected[idx]?.z ?? 0), 0) /
            Math.max(1, face.pts.length);
          return { face, light, avgZ };
        })
        .filter((f): f is NonNullable<typeof f> => f !== null)
        .sort((a, b) => a.avgZ - b.avgZ);

      for (const { face, light } of sortedFaces) {
        if (face.pts.length < 2) continue;
        ctx.beginPath();
        const first = projected[face.pts[0]];
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < face.pts.length; i++) {
          const pt = projected[face.pts[i]];
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.globalAlpha = 0.25 + light * 0.55;
        ctx.fillStyle = face.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Crisp wireframe outline
      ctx.strokeStyle = '#ffd233';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const [, , , s, e] of model.lines) {
        const a = projected[s];
        const b = projected[e];
        if (!a || !b) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [shipType]);

  return (
    <canvas
      ref={canvasRef}
      width={128}
      height={84}
      aria-label="Constrictor 3D Wireframe Preview"
      className="border border-green-600 bg-black shrink-0"
    />
  );
};
