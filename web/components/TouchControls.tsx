import React, { useEffect, useRef, useState } from 'react';
import { ControlAction } from '../utils/controls';

interface TouchControlsProps {
  heldControls: React.MutableRefObject<Set<ControlAction>>;
  targetIndex: number | null;
  fireLaser: () => void;
  targetMissile: () => void;
  fireMissile: () => void;
  activateECM: () => void;
}

interface HoldButtonProps {
  label: string;
  action: ControlAction;
  className: string;
  activeClassName: string;
  onHoldStart: (action: ControlAction) => void;
  onHoldEnd: (action: ControlAction) => void;
  ariaLabel: string;
}

const HoldButton = ({
  label,
  action,
  className,
  activeClassName,
  onHoldStart,
  onHoldEnd,
  ariaLabel,
}: HoldButtonProps) => {
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = useRef<number | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures
    }
    setPressed(true);
    onHoldStart(action);
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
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
    onHoldEnd(action);
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`select-none flex items-center justify-center font-mono font-bold uppercase border-2 leading-none transition-colors ${className} ${pressed ? activeClassName : ''}`}
    >
      {label}
    </button>
  );
};

interface TapButtonProps {
  label: string;
  onPress: () => void;
  className: string;
  activeClassName: string;
  ariaLabel: string;
}

const TapButton = ({
  label,
  onPress,
  className,
  activeClassName,
  ariaLabel,
}: TapButtonProps) => {
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = useRef<number | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setPressed(true);
    onPress();
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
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
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      style={{ touchAction: 'none' }}
      className={`select-none flex items-center justify-center font-mono font-bold uppercase border-2 leading-none transition-colors ${className} ${pressed ? activeClassName : ''}`}
    >
      {label}
    </button>
  );
};

export const TouchControls = ({
  heldControls,
  targetIndex,
  fireLaser,
  targetMissile,
  fireMissile,
  activateECM,
}: TouchControlsProps) => {
  const activeTouchActionsRef = useRef<Set<ControlAction>>(new Set());

  const handleHoldStart = (action: ControlAction) => {
    activeTouchActionsRef.current.add(action);
    heldControls.current.add(action);
    if (action === 'fireLaser') {
      fireLaser();
    }
  };

  const handleHoldEnd = (action: ControlAction) => {
    activeTouchActionsRef.current.delete(action);
    heldControls.current.delete(action);
  };

  useEffect(() => {
    return () => {
      for (const action of activeTouchActionsRef.current) {
        heldControls.current.delete(action);
      }
      activeTouchActionsRef.current.clear();
    };
  }, [heldControls]);

  const dpadBase = 'w-9 h-9 bg-black/55 border-green-500/80 text-green-300 text-[18px]';
  const dpadActive = '!bg-green-500/60 !text-black !border-green-200';
  const throttleBase = 'w-10 h-9 bg-black/55 border-cyan-500/80 text-cyan-200 text-[15px]';
  const throttleActive = '!bg-cyan-500/60 !text-black !border-cyan-200';
  const hasLock = targetIndex !== null;

  return (
    <div className="absolute inset-0 z-20 pointer-events-none select-none">
      {/* Left Cluster: Maneuver Cross + Throttle */}
      <div className="absolute bottom-1.5 left-1.5 flex items-end gap-1.5 pointer-events-auto">
        <div className="grid grid-cols-3 grid-rows-3 gap-0.5">
          <div />
          <HoldButton
            label="▲"
            action="pitchUp"
            ariaLabel="Pitch up"
            className={dpadBase}
            activeClassName={dpadActive}
            onHoldStart={handleHoldStart}
            onHoldEnd={handleHoldEnd}
          />
          <div />
          <HoldButton
            label="◄"
            action="rollLeft"
            ariaLabel="Roll left"
            className={dpadBase}
            activeClassName={dpadActive}
            onHoldStart={handleHoldStart}
            onHoldEnd={handleHoldEnd}
          />
          <div />
          <HoldButton
            label="►"
            action="rollRight"
            ariaLabel="Roll right"
            className={dpadBase}
            activeClassName={dpadActive}
            onHoldStart={handleHoldStart}
            onHoldEnd={handleHoldEnd}
          />
          <div />
          <HoldButton
            label="▼"
            action="pitchDown"
            ariaLabel="Pitch down"
            className={dpadBase}
            activeClassName={dpadActive}
            onHoldStart={handleHoldStart}
            onHoldEnd={handleHoldEnd}
          />
          <div />
        </div>

        <div className="flex flex-col gap-1">
          <HoldButton
            label="T+"
            action="throttleUp"
            ariaLabel="Throttle up"
            className={throttleBase}
            activeClassName={throttleActive}
            onHoldStart={handleHoldStart}
            onHoldEnd={handleHoldEnd}
          />
          <HoldButton
            label="T-"
            action="throttleDown"
            ariaLabel="Throttle down"
            className={throttleBase}
            activeClassName={throttleActive}
            onHoldStart={handleHoldStart}
            onHoldEnd={handleHoldEnd}
          />
        </div>
      </div>

      {/* Right Cluster: ECM / Missile + Large FIRE button */}
      <div className="absolute bottom-1.5 right-1.5 flex flex-col items-end gap-1 pointer-events-auto">
        <div className="flex items-center gap-1">
          <TapButton
            label="ECM"
            ariaLabel="Activate ECM"
            onPress={activateECM}
            className="w-11 h-8 bg-black/55 border-blue-400/80 text-blue-200 text-[15px]"
            activeClassName="!bg-blue-500/60 !text-black !border-blue-200"
          />
          <TapButton
            label={hasLock ? 'MSL' : 'LOCK'}
            ariaLabel={hasLock ? 'Fire missile' : 'Lock missile'}
            onPress={hasLock ? fireMissile : targetMissile}
            className={
              hasLock
                ? 'w-11 h-8 bg-amber-900/75 border-amber-300 text-amber-100 text-[15px]'
                : 'w-11 h-8 bg-black/55 border-yellow-500/80 text-yellow-300 text-[15px]'
            }
            activeClassName="!bg-amber-400 !text-black !border-white"
          />
        </div>
        <HoldButton
          label="FIRE"
          action="fireLaser"
          ariaLabel="Fire laser"
          className="w-[92px] h-[54px] bg-red-900/75 border-red-400 text-white text-[22px] tracking-wider shadow-[0_0_8px_rgba(239,68,68,0.45)]"
          activeClassName="!bg-red-500 !text-black !border-yellow-200"
          onHoldStart={handleHoldStart}
          onHoldEnd={handleHoldEnd}
        />
      </div>
    </div>
  );
};
