import React, { useRef, useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import { Screen, View } from '../types';
import { WebGL2Renderer } from '../utils/webgl2/WebGL2Renderer';

export const SpaceView = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const {
    universe,
    flightStateRef,
    skyRotMat,
    warpPulse,
    currentScreen,
    view,
    settings,
    dockedPlanet,
    flightMode,
    headAim,
    laserFlash,
    heldControls,
    targetIndex,
    activeBindings,
    toggleFlightMode,
    addHeadLook,
    setPointerLocked,
    fireLaser,
    targetMissile,
    fireMissile,
    increaseSpeed,
    decreaseSpeed,
  } = useGame();

  const [isLocked, setIsLocked] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Sync latest React state into refs for tear-free 60fps WebGL2 rendering
  const screenRef = useRef(currentScreen);
  const viewRef = useRef(view);
  const settingsRef = useRef(settings);
  const planetSeedRef = useRef(dockedPlanet);
  const flightModeRef = useRef(flightMode);
  const targetIndexRef = useRef(targetIndex);
  const bindingsRef = useRef(activeBindings);

  useEffect(() => { screenRef.current = currentScreen; }, [currentScreen]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { planetSeedRef.current = dockedPlanet; }, [dockedPlanet]);
  useEffect(() => { flightModeRef.current = flightMode; }, [flightMode]);
  useEffect(() => { targetIndexRef.current = targetIndex; }, [targetIndex]);
  useEffect(() => { bindingsRef.current = activeBindings; }, [activeBindings]);

  const isFlightScreen =
    view === View.FLIGHT &&
    (currentScreen === Screen.FRONT_VIEW ||
      currentScreen === Screen.REAR_VIEW ||
      currentScreen === Screen.LEFT_VIEW ||
      currentScreen === Screen.RIGHT_VIEW);

  const antiAliasEnabled = settings.antiAlias === 1;

  // Pointer Lock lifecycle listeners
  useEffect(() => {
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === canvasRef.current;
      setIsLocked(locked);
      setPointerLocked(locked);
      if (!locked) {
        heldControls.current.delete('fireLaser');
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvasRef.current) return;
      addHeadLook(e.movementX, e.movementY);
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        heldControls.current.delete('fireLaser');
      }
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [addHeadLook, setPointerLocked, heldControls]);

  // Main 60fps Native-Resolution WebGL2 Render Loop
  // Re-initializes cleanly whenever settings.antiAlias toggles (since MSAA is set at WebGL2 context creation)
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: WebGL2Renderer | null = null;
    try {
      renderer = new WebGL2Renderer(canvas, antiAliasEnabled);
      setWebglError(null);
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL2 unavailable');
      return;
    }

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    let backingW = 375;
    let backingH = 375;
    let effectivePixelRatio = 1;

    // Measure actual post-transform physical screen size so WebGL2 renders at 1:1 native sharpness
    // (compensating for Scaler's CSS transform: scale(...) on desktop & retina screens)
    const syncCanvasSize = () => {
      const logicalW = Math.max(1, container.clientWidth || 375);
      const logicalH = Math.max(1, container.clientHeight || 375);

      let targetW: number;
      let targetH: number;
      if (antiAliasEnabled) {
        const rect = container.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const physW = rect.width > 0 ? rect.width : logicalW;
        const physH = rect.height > 0 ? rect.height : logicalH;
        targetW = Math.max(1, Math.min(4096, Math.round(physW * dpr)));
        targetH = Math.max(1, Math.min(4096, Math.round(physH * dpr)));
        effectivePixelRatio = targetW / logicalW;
      } else {
        targetW = Math.max(1, Math.round(logicalW));
        targetH = Math.max(1, Math.round(logicalH));
        effectivePixelRatio = 1;
      }

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      backingW = targetW;
      backingH = targetH;
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(container);
    window.addEventListener('resize', syncCanvasSize);

    let animId = 0;
    let lastTimeMs = performance.now();

    const render = (nowMs: number) => {
      animId = requestAnimationFrame(render);
      if (contextLost || !renderer) return;

      const dtSec = Math.min(0.1, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;

      // Keep backing buffer locked to post-scale screen pixels even if ancestor transform updates
      syncCanvasSize();

      const screen = screenRef.current;
      const inFlight =
        viewRef.current === View.FLIGHT &&
        (screen === Screen.FRONT_VIEW ||
          screen === Screen.REAR_VIEW ||
          screen === Screen.LEFT_VIEW ||
          screen === Screen.RIGHT_VIEW);

      const pSeed = planetSeedRef.current;
      const planetSeedVal = ((pSeed.a * 251 + pSeed.b * 13 + pSeed.c * 7) & 0xffff) * 0.01;

      const didWarp = warpPulse.current;
      if (didWarp) warpPulse.current = false;

      renderer.render({
        width: backingW,
        height: backingH,
        pixelRatio: effectivePixelRatio,
        screen,
        inFlight,
        isWireframe: settingsRef.current.graphics === 1,
        planetStyle: settingsRef.current.planetStyle,
        planetSeed: planetSeedVal,
        universe: universe.current,
        flightState: flightStateRef.current,
        flightMode: flightModeRef.current,
        skyRotMat: skyRotMat.current,
        headAim: headAim.current,
        laserFlash: laserFlash.current,
        targetIndex: targetIndexRef.current,
        warpPulse: didWarp,
        timeSec: nowMs * 0.001,
        dtSec,
      });
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      renderer?.dispose();
    };
  }, [antiAliasEnabled, universe, flightStateRef, skyRotMat, warpPulse, headAim, laserFlash]);

  // Mouse handlers on the 3D viewport (in flight)
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isFlightScreen) return;
    e.preventDefault();

    const canvas = canvasRef.current;
    const locked = document.pointerLockElement === canvas;

    if (e.button === 0) {
      if (!locked && canvas && canvas.requestPointerLock) {
        try {
          canvas.requestPointerLock();
        } catch {
          // Ignore pointer lock rejection in restricted contexts
        }
      }
      if (locked || bindingsRef.current.fireLaser === 'Mouse0') {
        heldControls.current.add('fireLaser');
        fireLaser();
      }
    } else if (e.button === 2) {
      if (targetIndexRef.current === null) {
        targetMissile();
      } else {
        fireMissile();
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!isFlightScreen) return;
    e.preventDefault();
    if (e.deltaY < 0) increaseSpeed();
    else if (e.deltaY > 0) decreaseSpeed();
  };

  const viewLabel =
    currentScreen === Screen.REAR_VIEW ? 'REAR' :
    currentScreen === Screen.LEFT_VIEW ? 'LEFT' :
    currentScreen === Screen.RIGHT_VIEW ? 'RIGHT' :
    '';

  return (
    <div ref={containerRef} className="w-full h-full relative bg-black overflow-hidden select-none">
      <canvas
        key={antiAliasEnabled ? 'gl-aa' : 'gl-px'}
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onWheel={handleWheel}
        onContextMenu={(e) => { if (isFlightScreen) e.preventDefault(); }}
        className={`w-full h-full block ${antiAliasEnabled ? '' : 'pixelated'} ${isFlightScreen ? 'cursor-crosshair' : ''}`}
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black text-red-400 font-mono text-[16px] p-4 text-center">
          {webglError}
        </div>
      )}

      {isFlightScreen && (
        <div className="absolute top-1 left-1 z-20 flex items-center gap-1 font-mono text-[14px] leading-none pointer-events-auto">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); toggleFlightMode(); }}
            className={`px-1.5 py-0.5 border font-bold uppercase ${
              flightMode === 'LANDING'
                ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300'
                : 'bg-amber-950/75 border-amber-500 text-amber-300'
            }`}
            title="Toggle Battle / Landing mode (Tab)"
          >
            {flightMode}
          </button>
          {viewLabel && (
            <span className="px-1 py-0.5 bg-black/70 border border-gray-700 text-white font-bold uppercase">
              {viewLabel}
            </span>
          )}
          {isLocked && (
            <span className="px-1 py-0.5 bg-green-950/80 border border-green-500 text-green-300 font-bold uppercase">
              MOUSE
            </span>
          )}
        </div>
      )}
    </div>
  );
};
