import React, { useRef, useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import { Screen, View, Vector3 } from '../types';
import { WebGL2Renderer } from '../utils/webgl2/WebGL2Renderer';
import { rotate_vec_3d, shouldRenderFrame } from '../utils/space';
import { FPS_LIMIT_VALUES } from '../utils/storage';
import { TouchControls } from './TouchControls';

const transformPointForView = (p: Vector3, screen: Screen): Vector3 => {
  if (screen === Screen.REAR_VIEW) return { x: -p.x, y: p.y, z: -p.z };
  if (screen === Screen.LEFT_VIEW) return { x: p.z, y: p.y, z: -p.x };
  if (screen === Screen.RIGHT_VIEW) return { x: -p.z, y: p.y, z: p.x };
  return { x: p.x, y: p.y, z: p.z };
};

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
  const popupCanvasRef = useRef<HTMLCanvasElement>(null);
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
    killPopups,
    heldControls,
    targetIndex,
    missileArmed,
    witchspace,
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
  const witchspaceRef = useRef(witchspace);
  const bindingsRef = useRef(activeBindings);

  useEffect(() => { screenRef.current = currentScreen; }, [currentScreen]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { planetSeedRef.current = dockedPlanet; }, [dockedPlanet]);
  useEffect(() => { flightModeRef.current = flightMode; }, [flightMode]);
  useEffect(() => { targetIndexRef.current = targetIndex; }, [targetIndex]);
  useEffect(() => { missileArmedRef.current = missileArmed; }, [missileArmed]);
  useEffect(() => { witchspaceRef.current = witchspace; }, [witchspace]);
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
    let logicalWidth = 375;
    let logicalHeight = 375;
    let effectivePixelRatio = 1;
    let popupCanvasDirty = false;

    // Measure actual post-transform physical screen size so WebGL2 renders at 1:1 native sharpness
    // (compensating for Scaler's CSS transform: scale(...) on desktop & retina screens)
    const syncCanvasSize = () => {
      const logicalW = Math.max(1, container.clientWidth || 375);
      const logicalH = Math.max(1, container.clientHeight || 375);
      logicalWidth = logicalW;
      logicalHeight = logicalH;

      const popupCanvas = popupCanvasRef.current;
      if (popupCanvas && (popupCanvas.width !== logicalW || popupCanvas.height !== logicalH)) {
        popupCanvas.width = logicalW;
        popupCanvas.height = logicalH;
      }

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
    let lastFrameMs = 0;
    let isDisposed = false;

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

    const render = (nowMs: number) => {
      animId = 0;
      if (isDisposed || document.hidden) return;
      animId = requestAnimationFrame(render);
      if (contextLost || !renderer) return;

      const fpsCap = FPS_LIMIT_VALUES[settingsRef.current.fpsLimit] ?? 60;
      if (!shouldRenderFrame(nowMs, lastFrameMs, fpsCap)) return;

      const dtSec = lastFrameMs > 0 ? Math.min(0.1, Math.max(0.001, (nowMs - lastFrameMs) / 1000)) : 0.016;
      lastFrameMs = nowMs;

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
        witchspace: witchspaceRef.current,
        warpPulse: didWarp,
        timeSec: nowMs * 0.001,
        dtSec,
      });

      const popupCanvas = popupCanvasRef.current;
      const pCtx = popupCanvas?.getContext('2d');
      if (pCtx && popupCanvas) {
        const POPUP_LIFETIME_MS = 850;
        const activePopups =
          inFlight && settingsRef.current.showKillScorePopups
            ? killPopups.current.filter(p => nowMs - p.createdAtMs < POPUP_LIFETIME_MS)
            : [];
        if (activePopups.length !== killPopups.current.length && settingsRef.current.showKillScorePopups) {
          killPopups.current = activePopups;
        }

        if (activePopups.length > 0) {
          pCtx.clearRect(0, 0, logicalWidth, logicalHeight);
          const fovLogical = Math.min(logicalWidth, logicalHeight) * 1.05;
          const applyHead =
            Math.abs(headAim.current.yaw) > 0.0005 || Math.abs(headAim.current.pitch) > 0.0005;

          pCtx.font = 'bold 16px monospace';
          pCtx.textAlign = 'center';
          pCtx.textBaseline = 'middle';

          for (const popup of activePopups) {
            const loc = transformPointForView(popup.location, screen);
            if (applyHead) {
              rotate_vec_3d(loc, 0, headAim.current.pitch, headAim.current.yaw);
            }
            if (loc.z <= 12) continue;

            const screenX = logicalWidth * 0.5 + (loc.x * fovLogical) / loc.z;
            const progress = Math.min(1, Math.max(0, (nowMs - popup.createdAtMs) / POPUP_LIFETIME_MS));
            const screenY = logicalHeight * 0.5 - (loc.y * fovLogical) / loc.z - progress * 26;
            if (screenX < -24 || screenX > logicalWidth + 24 || screenY < -24 || screenY > logicalHeight + 24) {
              continue;
            }

            const alpha = Math.min(1, (1 - progress) * 1.4);
            pCtx.globalAlpha = alpha;
            pCtx.fillStyle = '#000000';
            pCtx.fillText(popup.text, screenX + 1, screenY + 1);
            pCtx.fillStyle = '#facc15';
            pCtx.fillText(popup.text, screenX, screenY);
          }
          pCtx.globalAlpha = 1;
          popupCanvasDirty = true;
        } else if (popupCanvasDirty) {
          pCtx.clearRect(0, 0, logicalWidth, logicalHeight);
          popupCanvasDirty = false;
        }
      }
    };

    if (!document.hidden) {
      animId = requestAnimationFrame(render);
    }

    return () => {
      isDisposed = true;
      if (animId) cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      renderer?.dispose();
    };
  }, [antiAliasEnabled, universe, flightStateRef, skyRotMat, warpPulse, headAim, laserFlash, killPopups]);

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

      <canvas
        ref={popupCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-10"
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
