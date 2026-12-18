
import React, { useEffect, useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { Screen, View } from './types';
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
import { soundManager, Snd } from './utils/sound';
import { assetManager, AssetKeys } from './utils/assets';
import { SHIP_DATA } from './data/shipData';
import { matchesBinding, ControlAction } from './utils/controls';

// --- Break Pattern Animation ---
const BreakPattern = () => {
    return (
        <div className="w-full h-full bg-black flex items-center justify-center overflow-hidden relative">
            <svg viewBox="0 0 512 512" className="w-full h-full">
                {Array.from({length: 15}).map((_, i) => (
                    <circle 
                        key={i} 
                        cx="256" 
                        cy="256" 
                        r="5"
                        fill="none" 
                        stroke="white" 
                        strokeWidth="2"
                    >
                        <animate attributeName="r" from="10" to="350" dur="2s" begin={`${i * 0.1}s`} repeatCount="indefinite" />
                        <animate attributeName="opacity" values="1;0" dur="2s" begin={`${i * 0.1}s`} repeatCount="indefinite" />
                    </circle>
                ))}
            </svg>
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
    <div className="w-screen h-screen bg-[#000040] flex items-center justify-center overflow-hidden">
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
  const { currentScreen, message, introShipId, loadGame, setScreen } = useGame();

  let content;
  let showDashboard = true;

  switch (currentScreen) {
    case Screen.INTRO_ONE:
      showDashboard = false;
      content = (
        <div className="w-full h-full relative bg-black font-mono text-[22px] leading-tight">
          <SpaceView />
          <div className="absolute inset-0 flex flex-col items-center justify-between py-2 px-1 text-center pointer-events-none">
              <div className="animate-pulse">
                 {assetManager.getImage(AssetKeys.LOGO) ? (
                     <img src={assetManager.getSrc(AssetKeys.LOGO)} alt="ELITE" className="pixelated w-[56%] mx-auto" />
                 ) : (
                     <div className="text-yellow-400 text-[54px] font-bold" style={{ textShadow: "4px 4px 0px #aa0000" }}>ELITE</div>
                 )}
              </div>
              <div className="flex flex-col items-center gap-0.5 bg-black/55 px-2 py-1 pointer-events-auto">
                  <p className="text-white text-[18px]">Original Game (C) I.Bell & D.Braben.</p>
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
    case Screen.INTRO_TWO:
        showDashboard = false;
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
                <div className="absolute inset-0 flex flex-col items-center justify-between py-2 px-1 text-center pointer-events-none">
                     {assetManager.getImage(AssetKeys.LOGO) ? (
                         <img src={assetManager.getSrc(AssetKeys.LOGO)} alt="ELITE" className="pixelated h-10 mx-auto opacity-90" />
                     ) : (
                         <div className="text-yellow-400 text-[40px] font-bold">ELITE</div>
                     )}
                    <div className="text-center pointer-events-none flex flex-col bg-black/55 px-2 py-1">
                        <p className="text-white font-bold text-[24px]">{shipName}</p>
                        <p className="text-yellow-400 animate-pulse text-[20px]">Press Fire or Space, Commander.</p>
                    </div>
                </div>
            </div>
        );
        break;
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
      <div className={`relative w-full ${showDashboard ? 'h-[72%]' : 'h-full'} overflow-hidden`}>
          {content}
      </div>
      
      {showDashboard && (
        <div className="relative w-full h-[28%] bg-[#220000] border-t border-gray-800 z-10">
            <Dashboard />
        </div>
      )}

      {message && (
        <div className="absolute top-[20%] w-full text-center pointer-events-none z-40">
          <span className="bg-red-900 text-white border border-red-500 uppercase font-bold text-[24px] shadow-[0_0_10px_red]">{message}</span>
        </div>
      )}
    </div>
  );
};

const FunctionButton = ({ label, onClick, active, color = 'green' }: { label: string, onClick: () => void, active?: boolean, color?: 'green' | 'red' | 'gray' }) => {
  const baseColor = color === 'red' ? 'bg-red-900 border-red-700 text-white' : 
                    color === 'gray' ? 'bg-gray-900 border-gray-700 text-white' : 
                    'bg-zinc-900 border-green-900 text-green-600'; // Dark grey instead of black
  
  const activeColor = color === 'green' ? 'bg-green-900 text-white border-green-400' : baseColor;

  return (
    <button 
      className={`flex-1 flex items-center justify-center font-mono border transition-all duration-75 text-[24px] font-bold leading-none whitespace-normal text-center
        ${active ? activeColor : baseColor}
        hover:brightness-125 select-none
      `}
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      onClick={onClick}
    >
      {label}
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
      setScreen, currentScreen, view, launch, hyperspace, galacticHyperspace, jumpWarp, acceptMission,
      loadGame, saveGame, resetGame, toggleAutoPilot, autoPilot, toggleFlightMode, stepIntroShip,
      increaseSpeed, decreaseSpeed, fireLaser, activateEnergyBomb, launchEscapePod,
      fireMissile, targetMissile, unarmMissile, activateECM, activeBindings, heldControls
  } = useGame();

  const isDocked = view === View.DOCKED;

  React.useEffect(() => {
    const isFlightView =
      !isDocked &&
      (currentScreen === Screen.FRONT_VIEW ||
        currentScreen === Screen.REAR_VIEW ||
        currentScreen === Screen.LEFT_VIEW ||
        currentScreen === Screen.RIGHT_VIEW);

    const handleKeyDown = (e: KeyboardEvent) => {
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

            // Immediate triggers (ignore OS key repeat)
            if (!e.repeat) {
                if (matchesBinding(e, activeBindings.fireLaser)) fireLaser();
                if (matchesBinding(e, activeBindings.toggleFlightMode)) {
                    e.preventDefault();
                    toggleFlightMode();
                }
                if (matchesBinding(e, activeBindings.dockingComputer)) toggleAutoPilot();
                if (e.key.toLowerCase() === 'j') jumpWarp();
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
  }, [isDocked, currentScreen, launch, hyperspace, galacticHyperspace, jumpWarp, setScreen, acceptMission, loadGame, resetGame, toggleAutoPilot, autoPilot, toggleFlightMode, stepIntroShip, fireLaser, activateEnergyBomb, launchEscapePod, fireMissile, targetMissile, unarmMissile, activateECM, activeBindings, heldControls]);

  const SpeedControls = ({ isLandscape }: { isLandscape: boolean }) => (
      <div className={`flex ${isLandscape ? 'flex-col' : 'flex-row'} gap-[1px]`} style={{ flex: isLandscape ? 1 : 0.4 }}>
          {!isDocked ? (
              <>
                  <FunctionButton label="SPD+" onClick={increaseSpeed} color="gray" />
                  <FunctionButton label="SPD-" onClick={decreaseSpeed} color="gray" />
                  {isLandscape && (
                      <>
                          <div className="flex-1 bg-zinc-900"></div>
                          <div className="flex-1 bg-zinc-900"></div>
                          <div className="flex-1 bg-zinc-900"></div>
                      </>
                  )}
              </>
          ) : (
              isLandscape && (
                  <>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                  </>
              )
          )}
      </div>
  );

  const ViewControls = ({ isLandscape }: { isLandscape: boolean }) => (
      <div className={`flex ${isLandscape ? 'flex-col' : 'flex-row'} gap-[1px]`} style={{ flex: 1 }}>
          <FunctionButton label={isDocked ? "F1 LNCH" : "F1 FRNT"} onClick={() => isDocked ? launch() : setScreen(Screen.FRONT_VIEW)} active={currentScreen === Screen.FRONT_VIEW} />
          <FunctionButton label="F2 REAR" onClick={() => !isDocked && setScreen(Screen.REAR_VIEW)} active={currentScreen === Screen.REAR_VIEW} />
          <FunctionButton label="F3 LEFT" onClick={() => !isDocked && setScreen(Screen.LEFT_VIEW)} active={currentScreen === Screen.LEFT_VIEW} />
          <FunctionButton label={isDocked ? "F4 EQIP" : "F4 RGHT"} onClick={() => isDocked ? setScreen(Screen.EQUIP_SHIP) : setScreen(Screen.RIGHT_VIEW)} active={currentScreen === Screen.RIGHT_VIEW || currentScreen === Screen.EQUIP_SHIP} />
          <FunctionButton label="F5 GAL" onClick={() => setScreen(Screen.GALACTIC_CHART)} active={currentScreen === Screen.GALACTIC_CHART} />
      </div>
  );

  const InfoControls = ({ isLandscape }: { isLandscape: boolean }) => (
      <div className={`flex ${isLandscape ? 'flex-col' : 'flex-row'} gap-[1px]`} style={{ flex: 1 }}>
          <FunctionButton label="F6 LOCL" onClick={() => setScreen(Screen.SHORT_RANGE_CHART)} active={currentScreen === Screen.SHORT_RANGE_CHART} />
          <FunctionButton label="F7 DATA" onClick={() => setScreen(Screen.PLANET_DATA)} active={currentScreen === Screen.PLANET_DATA} />
          <FunctionButton label="F8 MKT" onClick={() => setScreen(Screen.MARKET_PRICES)} active={currentScreen === Screen.MARKET_PRICES} />
          <FunctionButton label="F9 STAT" onClick={() => setScreen(Screen.CMDR_STATUS)} active={currentScreen === Screen.CMDR_STATUS} />
          <FunctionButton label="F10 INV" onClick={() => setScreen(Screen.INVENTORY)} active={currentScreen === Screen.INVENTORY} />
      </div>
  );

  const CombatControls = ({ isLandscape }: { isLandscape: boolean }) => (
      <div className={`flex ${isLandscape ? 'flex-col' : 'flex-row'} gap-[1px]`} style={{ flex: isLandscape ? 1 : 0.7 }}>
          {!isDocked ? (
              <>
                  <FunctionButton label="FIRE" onClick={fireLaser} color="red" />
                  <FunctionButton label="ECM" onClick={activateECM} color="gray" />
                  <FunctionButton label="LCK" onClick={targetMissile} color="gray" />
                  <FunctionButton label="MIS" onClick={fireMissile} color="gray" />
                  <FunctionButton label="UNM" onClick={unarmMissile} color="gray" />
              </>
          ) : (
              isLandscape && (
                  <>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                      <div className="flex-1 bg-zinc-900"></div>
                  </>
              )
          )}
      </div>
  );

  const [showMenu, setShowMenu] = useState(false);
  const [debugMode, setDebugMode] = useState(true);

  return (
    <Scaler>
      {(isLandscape) => (
        <>
          {/* Panel 1 */}
          <div className={`flex ${isLandscape ? 'flex-row w-[146px] h-[375px]' : 'flex-col w-[375px] h-[146px]'} bg-[#111] border-gray-800 ${isLandscape ? 'border-r' : 'border-b'}`}>
              {isLandscape ? (
                  <>
                      {/* Left Column: Actions (Edge) */}
                      <div className="flex flex-col gap-[1px] w-1/2">
                          <SpeedControls isLandscape={isLandscape} />
                      </div>
                      {/* Right Column: F-Keys (Next to Viewport) */}
                      <div className="flex flex-col gap-[1px] w-1/2">
                          <ViewControls isLandscape={isLandscape} />
                      </div>
                  </>
              ) : (
                  <>
                      <SpeedControls isLandscape={isLandscape} />
                      <ViewControls isLandscape={isLandscape} />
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
              
              {/* Menu Modal */}
              {showMenu && (
                  <div className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center font-mono text-[22px] leading-none">
                      <div className="bg-[#111] border-2 border-green-700 px-1 py-[2px] w-[285px] max-h-[360px] overflow-y-auto flex flex-col gap-0 shadow-[0_0_15px_#00ff0033]">
                          <div className="flex justify-between items-center border-b border-green-700">
                              <span className="text-yellow-400 font-bold">MENU</span>
                              <button onClick={() => setShowMenu(false)} className="text-red-500 hover:text-red-400 px-1">X</button>
                          </div>
                          
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { saveGame(); setShowMenu(false); }}>1. SAVE COMMANDER</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { loadGame(); setShowMenu(false); }}>2. LOAD COMMANDER</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.OPTIONS); setShowMenu(false); }}>3. GAME SETTINGS</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.REMAP_KEYS); setShowMenu(false); }}>4. REMAP KEYS</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.DASHBOARD_DOCS); setShowMenu(false); }}>5. DASHBOARD GUIDE</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { setScreen(Screen.MODEL_VIEWER); setShowMenu(false); }}>6. MODEL VIEWER</button>
                          <button className="text-left text-green-500 hover:bg-green-900 hover:text-white uppercase leading-none" onClick={() => { resetGame(); setShowMenu(false); }}>7. QUIT TO MENU</button>
                          
                          <div className="border-t border-green-700">
                              <button 
                                  className="w-full text-left text-yellow-400 hover:bg-yellow-900/30 flex justify-between uppercase leading-none"
                                  onClick={() => setDebugMode(!debugMode)}
                              >
                                  <span>8. DEBUG</span>
                                  <span>{debugMode ? '(ON)' : '(OFF)'}</span>
                              </button>
                              
                              <div className={`flex flex-col gap-0 pl-3 text-[18px] leading-none uppercase ${debugMode ? 'text-green-500' : 'text-gray-600 pointer-events-none'}`}>
                                  <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase leading-none">ADD 1000 CR</button>
                                  <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase leading-none">MAX FUEL</button>
                                  <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase leading-none">SPAWN THARGOID</button>
                                  <button className="text-left hover:bg-green-900 hover:text-white px-1 uppercase leading-none">INVINCIBILITY</button>
                              </div>
                          </div>
                      </div>
                  </div>
              )}
          </div>

          {/* Panel 2 */}
          <div className={`flex ${isLandscape ? 'flex-row w-[146px] h-[375px]' : 'flex-col w-[375px] h-[146px]'} bg-[#111] border-gray-800 ${isLandscape ? 'border-l' : 'border-t'}`}>
              {isLandscape ? (
                  <>
                      {/* Left Column: F-Keys (Next to Viewport) */}
                      <div className="flex flex-col gap-[1px] w-1/2">
                          <InfoControls isLandscape={isLandscape} />
                      </div>
                      {/* Right Column: Actions (Edge) */}
                      <div className="flex flex-col gap-[1px] w-1/2">
                          <CombatControls isLandscape={isLandscape} />
                      </div>
                  </>
              ) : (
                  <>
                      <InfoControls isLandscape={isLandscape} />
                      <CombatControls isLandscape={isLandscape} />
                  </>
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
