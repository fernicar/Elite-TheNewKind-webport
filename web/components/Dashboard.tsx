
import React, { useRef, useEffect } from 'react';
import { useGame } from '../context/GameContext';
import { assetManager, AssetKeys } from '../utils/assets';
import { ShipType, FLG_DEAD, FLG_ANGRY, FLG_HOSTILE, Condition, Screen, View } from '../types';
import { projectScannerBlip, shouldRenderFrame } from '../utils/space';
import { FPS_LIMIT_VALUES } from '../utils/storage';
import { SvgDashboard } from './SvgDashboard';

const ClassicDashboard = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { flightState, commander, universe, targetIndex, missileArmed, ecmActive, condition, currentScreen, witchspace, settings } = useGame();
  
  // Refs for animation loop
  const flightStateRef = useRef(flightState);
  const commanderRef = useRef(commander);
  const targetIndexRef = useRef(targetIndex);
  const missileArmedRef = useRef(missileArmed);
  const ecmActiveRef = useRef(ecmActive);
  const conditionRef = useRef(condition);
  const currentScreenRef = useRef(currentScreen);
  const witchspaceRef = useRef(witchspace);
  const settingsRef = useRef(settings);
  const drawOnceRef = useRef<(() => void) | null>(null);
  
  useEffect(() => { flightStateRef.current = flightState; }, [flightState]);
  useEffect(() => { commanderRef.current = commander; }, [commander]);
  useEffect(() => { targetIndexRef.current = targetIndex; }, [targetIndex]);
  useEffect(() => { missileArmedRef.current = missileArmed; }, [missileArmed]);
  useEffect(() => { ecmActiveRef.current = ecmActive; }, [ecmActive]);
  useEffect(() => { conditionRef.current = condition; }, [condition]);
  useEffect(() => { currentScreenRef.current = currentScreen; }, [currentScreen]);
  useEffect(() => { witchspaceRef.current = witchspace; }, [witchspace]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  const checkTargetLocked = (target: any) => {
      if (!target) return false;
      return Math.abs(target.location.x) < 256 && Math.abs(target.location.y) < 256 && target.location.z > 0;
  };

  const drawBarHorizontal = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, value: number, max: number, color: string, fromRight: boolean) => {
      const barW = (value / max) * width;
      ctx.fillStyle = '#333';
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = color;
      if (fromRight) {
          ctx.fillRect(x + width - barW, y, barW, height);
      } else {
          ctx.fillRect(x, y, barW, height);
      }
  };

  const drawCenterBarHorizontal = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, value: number, max: number, color: string) => {
      const halfW = width / 2;
      const cx = x + halfW;
      ctx.fillStyle = '#333';
      ctx.fillRect(x, y, width, height);
      const barW = (Math.abs(value) / max) * halfW;
      ctx.fillStyle = color;
      if (value > 0) ctx.fillRect(cx, y, barW, height);
      else ctx.fillRect(cx - barW, y, barW, height);
      ctx.fillStyle = '#fff';
      ctx.fillRect(cx - 1, y - 1, 2, height + 2);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const drawFrame = () => {
        const fState = flightStateRef.current;
        const cmdr = commanderRef.current;
        const tIndex = targetIndexRef.current;
        const ecm = ecmActiveRef.current;
        const cond = conditionRef.current;
        const univ = universe.current;

        // Clear (Canvas is 512x160)
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const cw = 512;
        const ch = 160;

        const lx = (6.3 / 100) * cw;
        const ly = (4.5 / 100) * ch;
        const ls = (12.5 / 100) * ch;
        const lw = (12.1 / 100) * cw;
        const lh = (6.3 / 100) * ch;

        const rx = (81.6 / 100) * cw;
        const ry = (4.5 / 100) * ch;
        const rs = (12.5 / 100) * ch;
        const rw = (12.1 / 100) * cw;
        const rh = (6.3 / 100) * ch;

        const sx = (49.6 / 100) * cw;
        const sy = (50.9 / 100) * ch;
        const srx = (26.8 / 100) * cw;
        const sry = (27.7 / 100) * ch;

        const cx = (75.6 / 100) * cw;
        const cy = (21.4 / 100) * ch;
        const cr = (4.9 / 100) * cw;
        
        // --- Draw Scanner Background ---
        const scannerImg = assetManager.getImage(AssetKeys.SCANNER);
        let drawnImage = false;

        if (scannerImg) {
            ctx.drawImage(scannerImg, 0, 0, scannerImg.width, scannerImg.height, 0, 0, 512, 160);
            drawnImage = true;
        }

        if (!drawnImage) {
            ctx.fillStyle = '#220000';
            ctx.fillRect(0, 0, 512, 160);
            
            // Draw temporary oval if no image
            ctx.beginPath();
            ctx.ellipse(sx, sy, srx, sry, 0, 0, 2 * Math.PI);
            ctx.strokeStyle = '#555';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = 'rgba(0, 20, 0, 0.8)';
            ctx.fill();
            
            // Draw temporary compass if no image
            ctx.beginPath();
            ctx.arc(cx, cy, cr, 0, 2 * Math.PI);
            ctx.strokeStyle = '#555';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = 'rgba(0, 20, 0, 0.8)';
            ctx.fill();
        }

        // Scanner Center Dot
        ctx.fillStyle = '#fff';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);

        // --- Draw Scanner Blips (hidden when docked; shared projection + rim clamp in flight) ---
        if (cond !== Condition.DOCKED) {
        const policeFlash = Math.floor(Date.now() / 160) % 2 === 0;
        const scannerBounds = { cx: sx, cy: sy, rx: srx, ry: sry };
        univ.forEach((obj, idx) => {
            const proj = projectScannerBlip(obj, scannerBounds);
            if (!proj) return;

            const { screenX, screenZ, screenH, outOfRange } = proj;

            let color = '#fff';
            if (idx === tIndex) color = '#f0f';
            else if (obj.type === ShipType.CORIOLIS || obj.type === ShipType.DODEC) color = '#0f0';
            else if (obj.type === ShipType.MISSILE) color = '#f00';
            else if (obj.type === ShipType.VIPER) color = (obj.flags & FLG_ANGRY) && !policeFlash ? '#ff4d6d' : '#38bdf8';
            else if (obj.flags & (FLG_ANGRY | FLG_HOSTILE)) color = '#ff0';

            ctx.save();
            if (outOfRange) {
                ctx.globalAlpha = 0.8;
            }
            ctx.beginPath();
            ctx.moveTo(screenX, screenZ);
            ctx.lineTo(screenX, screenH);
            ctx.strokeStyle = color;
            ctx.lineWidth = 1;
            ctx.stroke();

            if (outOfRange) {
                ctx.strokeStyle = color;
                ctx.strokeRect(screenX - 2, screenH - 1.5, 4, 3);
            } else {
                ctx.fillStyle = color;
                ctx.fillRect(screenX - 1.5, screenH - 1, 3, 2);
            }
            ctx.restore();
        });
        }

        // --- Draw Compass (hidden in Witchspace) ---
        const station = univ.find(u => u.type === ShipType.CORIOLIS || u.type === ShipType.DODEC);
        const target = witchspaceRef.current ? undefined : (station || univ.find(u => u.type === ShipType.PLANET));
        
        if (target) {
            const dist = Math.sqrt(target.location.x**2 + target.location.y**2 + target.location.z**2);
            if (dist > 0) {
                const dx = target.location.x / dist;
                const dy = target.location.y / dist;
                const dz = target.location.z / dist; 
                
                const dotX = cx + (dx * (cr * 0.8));
                const dotY = cy - (dy * (cr * 0.8)); 
                
                const dotImg = dz >= 0 ? assetManager.getImage(AssetKeys.GREEN_DOT) : assetManager.getImage(AssetKeys.RED_DOT);
                
                if (dotImg) {
                    ctx.drawImage(dotImg, dotX - 2, dotY - 2);
                } else {
                    ctx.fillStyle = dz >= 0 ? '#0f0' : '#f00';
                    ctx.beginPath();
                    ctx.arc(dotX, dotY, 2, 0, 2 * Math.PI);
                    ctx.fill();
                }
            }
        }
        
        // --- Draw Gauges ---
        
        // Left side
        drawBarHorizontal(ctx, lx, ly + ls * 0, lw, lh, fState.frontShield, 255, '#0f0', true);
        drawBarHorizontal(ctx, lx, ly + ls * 1, lw, lh, fState.aftShield, 255, '#0f0', true);
        drawBarHorizontal(ctx, lx, (ly + ls * 2)+7, lw, lh, cmdr.fuel, 70, '#ff0', true);
        drawBarHorizontal(ctx, lx, (ly + ls * 3)+7, lw, lh, fState.cabinTemp, 255, '#f00', true);
        drawBarHorizontal(ctx, lx, (ly + ls * 4)+7, lw, lh, fState.laserTemp, 255, '#f00', true);
        drawBarHorizontal(ctx, lx, (ly + ls * 5)+7, lw, lh, fState.altitude, 255, '#0ff', true);
        
        // Missiles
        const missileY = (ly + ls * 6)+14;
        const missileW = lw / 4;
        for (let i = 0; i < 4; i++) {
            if (i >= 4 - cmdr.missiles) {
                const isActive = (i === 4 - cmdr.missiles);
                let color = '#0f0';
                if (isActive && tIndex !== null && missileArmedRef.current) {
                    color = checkTargetLocked(univ[tIndex]) ? '#f00' : '#ff0';
                }
                ctx.fillStyle = color;
                ctx.fillRect(lx + (i * missileW), missileY, missileW - 1, lh);
            } else {
                ctx.fillStyle = '#333';
                ctx.fillRect(lx + (i * missileW), missileY, missileW - 1, lh);
            }
        }

        // Right side
        drawBarHorizontal(ctx, rx, ry + rs * 0, rw, rh, fState.speed, 40, '#ff0', false);
        drawCenterBarHorizontal(ctx, rx, ry + rs * 1, rw, rh, fState.roll, 31, '#ff0');
        drawCenterBarHorizontal(ctx, rx, ry + rs * 2, rw, rh, fState.climb, 8, '#ff0');
        
        // Energy banks
        for (let i = 0; i < 4; i++) {
            const bankValue = Math.max(0, Math.min(64, fState.energy - ((3 - i) * 64)));
            drawBarHorizontal(ctx, rx, (ry + (rs+2) * (3 + i))+2, rw, rh, bankValue, 64, '#ff0', false);
        }

        // ECM Indicator (also illuminated while viewing Dashboard Guide so players can locate it)
        const appFont =
            (typeof document !== 'undefined'
                ? getComputedStyle(document.documentElement).getPropertyValue('--app-font').trim()
                : '') || 'monospace';

        if (ecm > 0 || currentScreenRef.current === Screen.DASHBOARD_DOCS) {
            const ecmImg = assetManager.getImage(AssetKeys.ECM);
            if (ecmImg) {
                ctx.drawImage(ecmImg, 115, 140);
            } else {
                ctx.fillStyle = '#fff';
                ctx.font = `bold 36px ${appFont}`;
                ctx.fillText("E", 115, 155);
            }
        }

        // Safe Zone / Condition Light (bottom-right, directly below the blue compass)
        const lightCenterX = 388;
        const lightCenterY = 142;

        let lightColor = '#000';

        switch(cond) {
            case Condition.DOCKED: lightColor = '#fff'; break;
            case Condition.GREEN: lightColor = '#0f0'; break;
            case Condition.YELLOW: lightColor = '#ff0'; break;
            case Condition.RED: lightColor = '#f00'; break;
        }

        if (cond === Condition.RED || cond === Condition.YELLOW) {
             if (Math.floor(Date.now() / 250) % 2 === 0) lightColor = '#300';
        }

        if (cond === Condition.DOCKED) {
             const safeImg = assetManager.getImage(AssetKeys.SAFE);
             if (safeImg) {
                 ctx.drawImage(safeImg, lightCenterX - safeImg.width / 2, lightCenterY - safeImg.height / 2);
             } else {
                 ctx.fillStyle = '#fff';
                 ctx.font = `bold 24px ${appFont}`;
                 ctx.textAlign = 'center';
                 ctx.textBaseline = 'middle';
                 ctx.fillText('S', lightCenterX, lightCenterY);
                 ctx.textAlign = 'start';
                 ctx.textBaseline = 'alphabetic';
             }
        } else {
             ctx.beginPath();
             ctx.arc(lightCenterX, lightCenterY, 8, 0, 2 * Math.PI);
             ctx.fillStyle = lightColor;
             ctx.fill();
             ctx.strokeStyle = '#555';
             ctx.lineWidth = 2;
             ctx.stroke();

             ctx.fillStyle = '#fff';
             ctx.fillRect(lightCenterX - 4, lightCenterY - 4, 2, 2);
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
  }, [condition, currentScreen, commander.fuel, commander.missiles, flightState, ecmActive, targetIndex, missileArmed, witchspace, settings.fpsLimit]);

  return (
    <div className="w-full h-full pointer-events-none">
      <canvas 
        ref={canvasRef} 
        width={512} 
        height={160} 
        className="w-full h-full block pixelated"
      />
    </div>
  );
};

export const Dashboard = () => {
  const { settings, view, flightMode, missileArmed, pointerLocked, toggleFlightMode, unarmMissile } = useGame();
  const inFlight = view === View.FLIGHT;

  const handleRadarTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (missileArmed) {
      unarmMissile();
    } else {
      toggleFlightMode();
    }
  };

  return (
    <div className="w-full h-full relative">
      {settings.svgDashboard ? <SvgDashboard /> : <ClassicDashboard />}

      {inFlight && (
        <>
          {/* Tapping the red 3D scanner radar disarms [MIS] if armed, otherwise toggles Battle / Landing mode */}
          <button
            type="button"
            aria-label={missileArmed ? 'Disarm missile' : 'Toggle Battle or Landing mode'}
            title={missileArmed ? 'Tap radar to disarm missile' : 'Tap radar to toggle Battle / Landing mode (Tab)'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleRadarTap}
            style={{
              left: '23%',
              top: '24%',
              width: '54%',
              height: '55%',
              borderRadius: '50%',
              touchAction: 'manipulation',
            }}
            className="absolute z-10 bg-transparent border-0 cursor-pointer focus:outline-none"
          />

          <div
            className="absolute z-20 flex flex-col items-start gap-[1px] font-mono leading-none pointer-events-auto"
            style={{ left: '20.5%', top: '3%' }}
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => { e.stopPropagation(); toggleFlightMode(); }}
              className={`px-1 py-[1px] border text-[11px] font-bold uppercase tracking-tight select-none ${
                flightMode === 'LANDING'
                  ? 'bg-cyan-950/90 border-cyan-400 text-cyan-300'
                  : 'bg-amber-950/90 border-amber-500 text-amber-300'
              }`}
              title="Toggle Battle / Landing mode (Tab)"
            >
              {flightMode}
            </button>
            {pointerLocked && (
              <span className="px-1 py-[1px] bg-green-950/90 border border-green-500 text-green-300 text-[10px] font-bold uppercase tracking-tight select-none">
                MOUSE
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
};

