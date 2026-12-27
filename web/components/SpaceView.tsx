import React, { useRef, useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import { Screen, View } from '../types';
import { WebGL2Renderer } from '../utils/webgl2/WebGL2Renderer';
import { TouchControls } from './TouchControls';

const requestPointerLockSafe = (canvas: HTMLCanvasElement) => {
  if (!canvas.requestPointerLock) return;
  try {
    const result = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    result?.catch?.(() => {
      // Ignore pointer lock rejection in restricted browsers/iframes/WebViews
    });
  } catch {
    // Ignore synchronous pointer lock rejection
  }
};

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
    missileArmed,
    activeBindings,
    addHeadLook,
    setPointerLocked,
    fireLaser,
    targetMissile,
    fireMissile,
    activateECM,
    increaseSpeed,
    decreaseSpeed,
  } = useGame();

  const [webglError, setWebglError] = useState<string | null>(null);
  const touchDragRef = useRef<{
    pointerId: number | null;
    lastX: number;
    lastY: number;
    movedPx: number;
    startTimeMs: number;
  }>({ pointerId: null, lastX: 0, lastY: 0, movedPx: 0, startTimeMs: 0 });

  // Sync latest React state into refs for tear-free 60fps WebGL2 rendering
  const screenRef = useRef(currentScreen);
  const viewRef = useRef(view);
  const settingsRef = useRef(settings);
  const planetSeedRef = useRef(dockedPlanet);
  const flightModeRef = useRef(flightMode);
  const targetIndexRef = useRef(targetIndex);
  const missileArmedRef = useRef(missileArmed);
  const bindingsRef = useRef(activeBindings);

  useEffect(() => { screenRef.current = currentScreen; }, [currentScreen]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { planetSeedRef.current = dockedPlanet; }, [dockedPlanet]);
  useEffect(() => { flightModeRef.current = flightMode; }, [flightMode]);
  useEffect(() => { targetIndexRef.current = targetIndex; }, [targetIndex]);
  useEffect(() => { missileArmedRef.current = missileArmed; }, [missileArmed]);
  useEffect(() => { bindingsRef.current = activeBindings; }, [activeBindings]);

  const isFlightScreen =
    view === View.FLIGHT &&
    (currentScreen === Screen.FRONT_VIEW ||
      currentScreen === Screen.REAR_VIEW ||
      currentScreen === Screen.LEFT_VIEW ||
      currentScreen === Screen.RIGHT_VIEW);

  const antiAliasEnabled = settings.antiAlias === 1;

  const focusGameSurface = () => {
    try {
      if (typeof window !== 'undefined') {
        window.focus();
      }
    } catch {
      // Ignore cross-context focus restrictions
    }
    const canvas = canvasRef.current;
    if (canvas && document.activeElement !== canvas) {
      try {
        canvas.focus({ preventScroll: true });
      } catch {
        // Ignore focus errors
      }
    }
  };

  // Pointer Lock lifecycle listeners
  useEffect(() => {
    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === canvasRef.current;
      setPointerLocked(locked);
      if (locked) {
        focusGameSurface();
      } else {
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

  // Clear active touch drag state when leaving flight view
  useEffect(() => {
    if (!isFlightScreen && touchDragRef.current.pointerId !== null) {
      touchDragRef.current.pointerId = null;
      if (document.pointerLockElement !== canvasRef.current) {
        headAim.current.locked = false;
      }
    }
  }, [isFlightScreen, headAim]);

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
        // Authentic chunky 2x retro pixel scale when Anti-Alias is OFF
        targetW = Math.max(1, Math.round(logicalW * 0.5));
        targetH = Math.max(1, Math.round(logicalH * 0.5));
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
        missileArmed: missileArmedRef.current,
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

  // Pointer handlers on the 3D viewport (mouse pointer-lock + touch/pen drag-look)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    focusGameSurface();
    if (!isFlightScreen) return;
    if (e.pointerType !== 'mouse') {
      e.preventDefault();
    }

    const canvas = canvasRef.current;

    if (e.pointerType === 'mouse') {
      const locked = document.pointerLockElement === canvas;

      if (e.button === 0) {
        if (!locked && canvas) {
          requestPointerLockSafe(canvas);
          return;
        }
        if (locked) {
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
      return;
    }

    // Touch or pen: never call requestPointerLock(); capture pointer for drag-look
    if (touchDragRef.current.pointerId !== null) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures
    }
    touchDragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      movedPx: 0,
      startTimeMs: performance.now(),
    };
    headAim.current.locked = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isFlightScreen || e.pointerType === 'mouse') return;
    const drag = touchDragRef.current;
    if (drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.movedPx += Math.hypot(dx, dy);

    addHeadLook(dx, dy);
  };

  const finishTouchDrag = (e: React.PointerEvent<HTMLCanvasElement>, allowTapFire: boolean) => {
    const drag = touchDragRef.current;
    if (drag.pointerId !== e.pointerId) return;

    const isQuickTap = allowTapFire && drag.movedPx < 8 && (performance.now() - drag.startTimeMs) < 250;
    drag.pointerId = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (document.pointerLockElement !== canvasRef.current) {
      headAim.current.locked = false;
      if (flightModeRef.current === 'LANDING') {
        headAim.current.yaw = 0;
        headAim.current.pitch = 0;
      }
    }

    if (isQuickTap && isFlightScreen) {
      fireLaser();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 0) {
        heldControls.current.delete('fireLaser');
      }
      return;
    }
    finishTouchDrag(e, true);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse') {
      heldControls.current.delete('fireLaser');
      return;
    }
    finishTouchDrag(e, false);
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
    <div
      ref={containerRef}
      onPointerDown={() => focusGameSurface()}
      className="w-full h-full relative bg-black overflow-hidden select-none"
    >
      <canvas
        key={antiAliasEnabled ? 'gl-aa' : 'gl-px'}
        ref={canvasRef}
        tabIndex={-1}
        onMouseDown={() => focusGameSurface()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
        onWheel={handleWheel}
        onContextMenu={(e) => { if (isFlightScreen) e.preventDefault(); }}
        style={{ touchAction: 'none' }}
        className={`w-full h-full block touch-none focus:outline-none ${antiAliasEnabled ? '' : 'pixelated'} ${isFlightScreen ? 'cursor-crosshair' : ''}`}
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black text-red-400 font-mono text-[16px] p-4 text-center">
          {webglError}
        </div>
      )}

      {isFlightScreen && viewLabel && (
        <div className="absolute top-1 left-1 z-20 flex items-center gap-1 font-mono text-[14px] leading-none pointer-events-none">
          <span className="px-1 py-0.5 bg-black/70 border border-gray-700 text-white font-bold uppercase">
            {viewLabel}
          </span>
        </div>
      )}

      {isFlightScreen && settings.touchControls && (
        <TouchControls
          heldControls={heldControls}
          targetIndex={targetIndex}
          fireLaser={fireLaser}
          targetMissile={targetMissile}
          fireMissile={fireMissile}
          activateECM={activateECM}
        />
      )}
    </div>
  );
};
