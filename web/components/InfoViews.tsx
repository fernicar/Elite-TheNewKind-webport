
import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { PlanetData, Unit, Equipment, LaserType, ShipType, View } from '../types';
import { describe_planet, describe_inhabitants, capitalise_name, name_planet, generate_planet_data, calc_distance } from '../utils/planet';
import { getLegalStatusLabel } from '../utils/trade';
import { getCommanderRating, mission_planet_desc } from '../utils/missions';
import { NO_OF_STOCK_ITEMS, EQUIPMENT_LIST } from '../constants';
import { assetManager, AssetKeys } from '../utils/assets';
import { MissionShipPreview } from './MissionShipPreview';
import {
  CONTROL_ACTION_LIST,
  ControlAction,
  PROFILE_LABELS,
  PROFILE_ORDER,
  formatBinding,
  normalizeKeyEvent,
} from '../utils/controls';
import { FONT_STYLE_LABELS, FPS_LIMIT_LABELS, HITBOX_MODE_LABELS, HYPER_COUNTDOWN_LABELS, SCANLINE_LABELS } from '../utils/storage';
import {
  getInferredRuleBook,
  getLiveConstantsGroups,
  getLiveKeyBindingDocs,
  SYSTEM_FUNCTION_KEYS,
} from '../utils/ruleBook';

// --- Commander Status Screen ---
export const CommanderStatusView = () => {
  const { commander, dockedPlanet, hyperspacePlanet, witchspace, renameCommander } = useGame();
  const [showRename, setShowRename] = useState(false);
  const [nameInput, setNameInput] = useState(commander.name);

  const openRename = () => {
    setNameInput(commander.name);
    setShowRename(true);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (renameCommander(nameInput)) {
      setShowRename(false);
    }
  };
  
  const getLaserName = (type: LaserType) => {
      switch(type) {
          case LaserType.PULSE: return "Pulse Laser";
          case LaserType.BEAM: return "Beam Laser";
          case LaserType.MILITARY: return "Military Laser";
          case LaserType.MINING: return "Mining Laser";
          default: return "";
      }
  };

  return (
    <div className="relative w-full h-full font-mono text-green-500 uppercase overflow-y-auto text-[24px] leading-none">
      <div className="flex justify-center items-center gap-2.5 border-b border-green-700 px-2 py-[1px]">
        <h2 className="text-center text-yellow-400">COMMANDER {commander.name}</h2>
        <button
          type="button"
          data-testid="rename_commander_button"
          onClick={openRename}
          className="bg-green-900 text-white border border-green-500 hover:bg-green-700 uppercase px-2 text-[19px] leading-none"
        >
          Name
        </button>
      </div>

      {showRename && (
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-black border border-green-500 shadow-2xl z-20 w-64">
          <form onSubmit={handleRenameSubmit} className="flex flex-col gap-[1px]">
            <label className="text-green-500 text-center border-b border-green-700">COMMANDER NAME?</label>
            <input
              type="text"
              maxLength={31}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setShowRename(false);
                }
              }}
              className="bg-green-900 text-white border-b border-green-600 font-mono uppercase outline-none focus:border-green-400 w-full text-center"
              autoFocus
            />
            <div className="text-[14px] text-green-400/80 text-center py-[1px]">A-Z, 0-9 (MAX 31)</div>
            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setShowRename(false)}
                className="text-red-500 hover:text-red-400 uppercase w-1/2 border-r border-green-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="text-green-400 hover:text-green-300 uppercase font-bold w-1/2"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
      
      <div className="grid grid-cols-[3fr_2fr] gap-x-[1px]">
        <div className="text-right">Present System:</div>
        {witchspace ? (
          <div className="text-red-400 font-bold">WITCHSPACE</div>
        ) : (
          <div className="text-white">{capitalise_name(name_planet(dockedPlanet))}</div>
        )}
        <div className="text-right">Hyperspace Sys:</div><div className="text-white">{capitalise_name(name_planet(hyperspacePlanet))}</div>
        <div className="text-right">Condition:</div>
        <div className={witchspace ? 'text-red-400 font-bold' : 'text-green-300'}>
          {witchspace ? 'Witchspace' : 'Docked'}
        </div>
        <div className="text-right">Fuel:</div><div className="text-yellow-400">{(commander.fuel / 10).toFixed(1)} LY</div>
        <div className="text-right">Cash:</div><div className="text-yellow-400">{(commander.credits / 10).toFixed(1)} Cr</div>
        <div className="text-right">Legal Status:</div><div className="text-white">{getLegalStatusLabel(commander.legalStatus)}</div>
        <div className="text-right">Rating:</div><div className="text-white">{getCommanderRating(commander.score)}</div>
      </div>
      
      <div className="mt-[1px]">
        <h3 className="text-green-300 border-b border-green-900 text-center">EQUIPMENT:</h3>
        <ul className="list-none flex flex-col gap-[1px] items-center">
          {commander.missiles > 0 && <li>Missiles ({commander.missiles})</li>}
          {commander.cargoCapacity > 20 && <li>Large Cargo Bay</li>}
          {commander.equipment.includes(Equipment.ECM) && <li>E.C.M. System</li>}
          {commander.equipment.includes(Equipment.FUEL_SCOOPS) && <li>Fuel Scoops</li>}
          {commander.equipment.includes(Equipment.ESCAPE_POD) && <li>Escape Pod</li>}
          {commander.equipment.includes(Equipment.ENERGY_BOMB) && <li>Energy Bomb</li>}
          {commander.equipment.includes(Equipment.ENERGY_UNIT) &&
            !commander.equipment.includes(Equipment.NAVAL_ENERGY_UNIT) && <li>Extra Energy Unit</li>}
          {commander.equipment.includes(Equipment.NAVAL_ENERGY_UNIT) && (
            <li className="text-cyan-300 font-bold">Naval Energy Unit</li>
          )}
          {commander.equipment.includes(Equipment.DOCK_COMP) && <li>Docking Computers</li>}
          {commander.equipment.includes(Equipment.GAL_DRIVE) && <li>Galactic Hyperdrive</li>}
          {commander.equipment.includes(Equipment.CLOAKING_DEVICE) && (
            <li className="text-cyan-300 font-bold">Cloaking Device</li>
          )}
          
          {commander.frontLaser !== LaserType.NONE && <li>Front {getLaserName(commander.frontLaser)}</li>}
          {commander.rearLaser !== LaserType.NONE && <li>Rear {getLaserName(commander.rearLaser)}</li>}
          {commander.leftLaser !== LaserType.NONE && <li>Left {getLaserName(commander.leftLaser)}</li>}
          {commander.rightLaser !== LaserType.NONE && <li>Right {getLaserName(commander.rightLaser)}</li>}
        </ul>
      </div>
    </div>
  );
};

// --- Market Prices Screen ---
export const MarketPricesView = () => {
  const { market, commander, buyGood, sellGood, dockedPlanet } = useGame();
  const [selectedRow, setSelectedRow] = useState(0);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  // Scroll to selected row when selectedRow changes
  React.useEffect(() => {
    if (scrollRef.current) {
      const rowElement = scrollRef.current.children[selectedRow] as HTMLElement;
      if (rowElement) {
        rowElement.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      }
    }
  }, [selectedRow]);

  // Keyboard navigation for the market
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedRow(prev => Math.max(0, prev - 1));
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedRow(prev => Math.min(market.length - 1, prev + 1));
      }
      if (e.key === 'ArrowRight') buyGood(selectedRow);
      if (e.key === 'ArrowLeft') sellGood(selectedRow);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedRow, buyGood, sellGood, market.length]);

  const pName = name_planet(dockedPlanet);

  return (
    <div className="w-full h-full font-mono text-green-500 uppercase flex flex-col text-[24px] leading-none">
      <h2 className="text-center text-yellow-400 border-b border-green-700">
        {capitalise_name(pName)} MARKET
      </h2>
      
      <div className="grid grid-cols-[3fr_1fr_1fr_1fr] gap-[1px] border-b border-green-900">
        <span className="text-right">PRODUCT</span>
        <span className="text-center">PRC</span>
        <span className="text-center">SALE</span>
        <span className="text-center">HOLD</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {market.map((item, idx) => (
          <div 
            key={item.name} 
            className={`grid grid-cols-[3fr_1fr_1fr_1fr] gap-[1px] cursor-pointer
              ${idx === selectedRow ? 'bg-red-900 text-white' : 'hover:bg-green-900 hover:text-white'}`}
            onClick={() => setSelectedRow(idx)}
          >
            <span className="truncate text-right">{item.name}</span>
            <span className="text-right">{(item.currentPrice / 10).toFixed(1)}</span>
            <span 
              className="text-right cursor-pointer hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedRow(idx);
                buyGood(idx);
              }}
              title="Click to Buy (Hold)"
            >
              {item.currentQuantity === 0 ? '-' : `${item.currentQuantity}${item.units}`}
            </span>
            <span 
              className="text-right cursor-pointer hover:underline"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedRow(idx);
                sellGood(idx);
              }}
              title="Click to Sell (Unhold)"
            >
              {commander.currentCargo[idx] === 0 ? '-' : `${commander.currentCargo[idx]}${item.units}`}
            </span>
          </div>
        ))}
      </div>
      
      <div className="border-t border-green-700 text-center text-yellow-400">
        Cash: {(commander.credits / 10).toFixed(1)} Cr
      </div>
    </div>
  );
};

// --- Planet Data Screen ---
export const PlanetDataView = () => {
  const { hyperspacePlanet, dockedPlanet, commander, previewPlanet, clearPreviewPlanet, findPlanetByName, view } = useGame();
  const [showSearch, setShowSearch] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchError, setSearchError] = useState('');

  const isPreviewing = previewPlanet !== null;
  const activePlanet = previewPlanet?.planet ?? hyperspacePlanet;
  const activeGalaxyNumber = previewPlanet?.galaxyNumber ?? commander.galaxyNumber;
  const activeGalaxySeed = previewPlanet?.galaxySeed ?? commander.galaxy;
  const isOtherGalaxy = previewPlanet !== null && previewPlanet.galaxyNumber !== commander.galaxyNumber;

  const pData = generate_planet_data(activePlanet);
  const pName = name_planet(activePlanet);
  const dist = calc_distance(dockedPlanet, activePlanet);

  const economyText = [
    "Rich Indust", "Average Indust", "Poor Indust", "Mainly Indust",
    "Mainly Agricult", "Rich Agricult", "Average Agricult", "Poor Agricult"
  ];

  const govtText = [
    "Anarchy", "Feudal", "Multi-Government", "Dictatorship",
    "Communist", "Confederacy", "Democracy", "Corporate State"
  ];

  const description = describe_planet(activePlanet);
  const navalIntelText = mission_planet_desc(
    activePlanet,
    activeGalaxySeed,
    activeGalaxyNumber,
    view === View.DOCKED,
    dockedPlanet,
    commander.mission,
    commander.unlockedIntel
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetName = searchText.trim();
    if (!targetName) return;

    const found = findPlanetByName(targetName, { navigateToShortRange: false });
    if (found) {
      setSearchError('');
      setSearchText('');
      setShowSearch(false);
    } else {
      setSearchError('UNKNOWN PLANET');
    }
  };

  return (
    <div className="w-full h-full relative font-mono text-green-500 uppercase text-[24px] leading-none flex flex-col">
      <div className="shrink-0 w-full flex justify-center items-center gap-2.5 px-2 py-[2px] border-b border-green-700">
        <h2 className="text-yellow-400">
          DATA ON {capitalise_name(pName)}
        </h2>
        {isPreviewing ? (
          <button
            type="button"
            onClick={clearPreviewPlanet}
            className="bg-black text-amber-300 border border-amber-500 hover:bg-amber-900/50 uppercase px-2"
          >
            Back
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setSearchError('');
              setSearchText('');
              setShowSearch(true);
            }}
            className="bg-green-900 text-white border border-green-500 hover:bg-green-700 uppercase px-2"
          >
            Find
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-[2fr_3fr] gap-x-[1px]">
          <div className="text-right">Distance:</div>
          <div className={isOtherGalaxy ? 'text-amber-300' : ''}>
            {isOtherGalaxy ? `N/A (GALAXY ${previewPlanet.galaxyNumber + 1})` : `${(dist / 10).toFixed(1)} LY`}
          </div>
          <div className="text-right">Economy:</div><div>{economyText[pData.economy]}</div>
          <div className="text-right">Government:</div><div>{govtText[pData.government]}</div>
          <div className="text-right">Tech Level:</div><div>{pData.techlevel + 1}</div>
          <div className="text-right">Population:</div><div>{(pData.population / 10).toFixed(1)} B {describe_inhabitants(activePlanet)}</div>
          <div className="text-right">Gross Prod:</div><div>{pData.productivity} M CR</div>
          <div className="text-right">Avg Radius:</div><div>{pData.radius} km</div>
        </div>

        {navalIntelText && (
          <div className="mt-1 mb-1 px-1.5 py-1 border border-amber-500 bg-amber-950/35 text-amber-300 text-[18px] leading-[20px]">
            <div className="text-yellow-300 font-bold text-[16px] leading-none mb-[2px]">
              NAVAL INTEL
            </div>
            <div className="normal-case text-amber-200">
              {navalIntelText}
            </div>
          </div>
        )}

        <div className="mt-[1px]">
          <span className="normal-case text-justify text-white">
            {description}
          </span>
        </div>
      </div>

      {showSearch && (
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-black border border-green-500 shadow-2xl z-20 w-64">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-[1px]">
            <label className="text-green-500 text-center border-b border-green-700">PLANET NAME?</label>
            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                if (searchError) setSearchError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setShowSearch(false);
                  setSearchError('');
                }
              }}
              className="bg-green-900 text-white border-b border-green-600 font-mono uppercase outline-none focus:border-green-400 w-full text-center"
              autoFocus
            />
            {searchError && (
              <div className="text-red-400 text-center border-b border-green-700">{searchError}</div>
            )}
            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => {
                  setShowSearch(false);
                  setSearchError('');
                }}
                className="text-red-500 hover:text-red-400 uppercase w-1/2 border-r border-green-700"
              >
                Cancel
              </button>
              <button type="submit" className="text-green-400 hover:text-green-300 uppercase font-bold w-1/2">
                Search
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// --- Inventory Screen ---
export const InventoryView = () => {
  const { commander, market } = useGame();
  
  return (
    <div className="w-full h-full font-mono text-green-500 uppercase text-[24px] leading-none">
      <h2 className="text-center text-yellow-400 border-b border-green-700">INVENTORY</h2>
      
      <div className="grid grid-cols-[1fr_1fr] gap-x-[1px]">
        <div className="text-right">Fuel:</div><div>{(commander.fuel / 10).toFixed(1)} LY</div>
        <div className="text-right">Cash:</div><div>{(commander.credits / 10).toFixed(1)} Cr</div>
      </div>
      
      <div className="grid grid-cols-[1fr_1fr] gap-x-[1px] mt-[1px]">
        {commander.currentCargo.map((qty, idx) => {
          if (qty > 0) {
            return (
              <div key={idx} className="contents">
                <div className="text-right">{market[idx].name}:</div>
                <div>{qty} {market[idx].units}</div>
              </div>
            );
          }
          return null;
        })}
      </div>
    </div>
  );
};

// --- Equipment Ship Screen ---
export const EquipShipView = () => {
  const { commander, currentPlanetData, buyFuel, buyMissile, buyEquipmentItem, buyLaser } = useGame();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [expandedLaser, setExpandedLaser] = useState<number | null>(null);

  // Tech level check
  const planetTech = currentPlanetData.techlevel + 1;
  const availableItems = EQUIPMENT_LIST.filter(i => i.techLevel <= planetTech);

  // Dynamic Fuel Price
  const fuelCost = Math.floor((70 - commander.fuel) * 2); // 2 Cr per 0.1 LY? Approximate.
  
  const handleBuy = (targetIdx: number = selectedIdx) => {
      const item = availableItems[targetIdx];
      if (!item) return;

      if (typeof item.id === 'string' && item.id.includes('LASER')) {
          setExpandedLaser(targetIdx === expandedLaser ? null : targetIdx);
          return;
      }

      if (item.id === Equipment.FUEL) {
          buyFuel(fuelCost);
      } else if (item.id === Equipment.MISSILE) {
          buyMissile();
      } else {
          buyEquipmentItem(item.id as Equipment, item.price);
      }
  };

  const handleBuyLaserMount = (mount: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT') => {
      const item = availableItems[selectedIdx];
      if (item.laserType) {
          buyLaser(item.laserType, mount, item.price);
          setExpandedLaser(null);
      }
  };

  // Keyboard
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
          if (expandedLaser === null) setSelectedIdx(prev => Math.max(0, prev - 1));
      }
      if (e.key === 'ArrowDown') {
          if (expandedLaser === null) setSelectedIdx(prev => Math.min(availableItems.length - 1, prev + 1));
      }
      if (e.key === 'Enter') handleBuy();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIdx, expandedLaser, availableItems]);

  return (
    <div className="w-full h-full font-mono text-green-500 uppercase flex flex-col text-[24px] leading-none">
      <h2 className="text-center text-yellow-400 border-b border-green-700">
        EQUIP SHIP
      </h2>
      
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-[2fr_1fr] gap-x-[1px]">
        {availableItems.map((item, idx) => {
            const isFuel = item.id === Equipment.FUEL;
            const price = isFuel ? fuelCost : item.price;
            const canAfford = commander.credits >= price;
            const isSelected = idx === selectedIdx;
            
            // Check if already owned (FUEL maxed at 7.0 LY = 70; Naval Energy Unit supersedes Extra Energy Unit)
            const hasNavalEnergyUnit = commander.equipment.includes(Equipment.NAVAL_ENERGY_UNIT);
            let owned = false;
            if (item.id === Equipment.MISSILE) owned = commander.missiles >= 4;
            else if (item.id === Equipment.FUEL) owned = commander.fuel >= 70;
            else if (item.id === Equipment.ENERGY_UNIT) {
              owned = commander.equipment.includes(Equipment.ENERGY_UNIT) || hasNavalEnergyUnit;
            }
            else if (typeof item.id === 'number') owned = commander.equipment.includes(item.id);

            const canBuy = !owned && canAfford;
            const rowColorClass = isSelected
              ? 'bg-red-900 text-white'
              : owned
                ? 'text-gray-500 hover:bg-green-900'
                : !canAfford
                  ? 'text-red-400 hover:bg-green-900'
                  : 'hover:bg-green-900';
            const nameColorClass = isFuel && owned && !isSelected
              ? 'hover:bg-green-900'
              : rowColorClass;
            
            return (
              <div key={idx} className="contents">
                  <div 
                    className={`text-right cursor-pointer truncate ${nameColorClass}`}
                    onClick={() => setSelectedIdx(idx)}
                  >
                    {item.name}:
                  </div>
                  <div 
                    className={`group flex items-center justify-between pr-1.5 cursor-pointer ${rowColorClass}`}
                    onClick={() => { setSelectedIdx(idx); if (canBuy) handleBuy(idx); }}
                  >
                    <span>{(price / 10).toFixed(1)}</span>
                    <span
                      className={`text-[18px] leading-none font-bold transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      } ${
                        canBuy
                          ? 'text-yellow-300'
                          : 'line-through decoration-2 text-red-200/80'
                      }`}
                    >
                      BUY
                    </span>
                  </div>
                  
                  {/* Laser Mount Sub-menu */}
                  {expandedLaser === idx && (
                      <div className="col-span-2 flex flex-col items-center bg-black border-y border-green-700 my-[1px]">
                          {['FRONT', 'REAR', 'LEFT', 'RIGHT'].map(mount => (
                              <div 
                                key={mount}
                                className="cursor-pointer hover:bg-green-900 text-white w-full text-center"
                                onClick={() => handleBuyLaserMount(mount as any)}
                              >
                                  {mount}
                              </div>
                          ))}
                      </div>
                  )}
              </div>
            );
        })}
        </div>
      </div>
      
      <div className="border-t border-green-700 text-center text-yellow-400">
        Cash: {(commander.credits / 10).toFixed(1)} Cr
      </div>
    </div>
  );
};

// --- Options Screen (Game Settings) ---
export const OptionsView = () => {
  const { settings, updateSettings } = useGame();
  const {
    graphics,
    antiAlias,
    planetStyle,
    planetDesc,
    instantDock,
    galacticHeatMap,
    heatMapInfo,
    showJumpHistory,
    svgDashboard,
    bgmVolume,
    sfxVolume,
    touchControls,
    fontStyle,
    scanlines,
    hideWitchspaceWarning,
    combatKillScore,
    debrisKillScore,
    showKillScorePopups,
    hyperCountdown,
    classicHitbox,
    fpsLimit,
  } = settings;
  const [selectedRow, setSelectedRow] = useState(0);
  const rowRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  const graphicsOpts = ["Solid", "Wireframe"];
  const antiAliasOpts = ["Off", "On"];
  const planetStyleOpts = ["Wireframe", "Green", "SNES", "Fractal"];
  const planetDescOpts = ["BBC", "MSX"];
  const instantDockOpts = ["Off", "On"];
  const galacticHeatMapOpts = ["Off", "On"];
  const heatMapInfoOpts = ["Safety", "Market", "Tech"];
  const showJumpHistoryOpts = ["Off", "On"];
  const svgDashboardOpts = ["Off", "On"];
  const touchControlsOpts = ["Off", "On"];
  const fontStyleOpts = FONT_STYLE_LABELS;
  const scanlinesOpts = SCANLINE_LABELS;
  const witchspaceAlertOpts = ["On", "Hidden"];
  const killPopupOpts = ["Off", "On"];
  const hyperCountdownOpts = HYPER_COUNTDOWN_LABELS;
  const hitboxModeOpts = HITBOX_MODE_LABELS;
  const fpsLimitOpts = FPS_LIMIT_LABELS;

  const numSettings = 21;

  const increaseBgmVol = () => updateSettings({ bgmVolume: Math.min(100, bgmVolume + 10) });
  const decreaseBgmVol = () => updateSettings({ bgmVolume: Math.max(0, bgmVolume - 10) });
  const increaseSfxVol = () => updateSettings({ sfxVolume: Math.min(100, sfxVolume + 10) });
  const decreaseSfxVol = () => updateSettings({ sfxVolume: Math.max(0, sfxVolume - 10) });
  const increaseCombatPts = () => updateSettings({ combatKillScore: Math.min(10, combatKillScore + 1) });
  const decreaseCombatPts = () => updateSettings({ combatKillScore: Math.max(0, combatKillScore - 1) });
  const increaseDebrisPts = () => updateSettings({ debrisKillScore: Math.min(10, debrisKillScore + 1) });
  const decreaseDebrisPts = () => updateSettings({ debrisKillScore: Math.max(0, debrisKillScore - 1) });

  React.useEffect(() => {
    const el = rowRefs.current[selectedRow];
    if (el) {
      el.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    }
  }, [selectedRow]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedRow(prev => Math.max(0, prev - 1));
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedRow(prev => Math.min(numSettings - 1, prev + 1));
      }

      if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === '+' || e.key === '=') {
        const isCycle = e.key === 'ArrowRight' || e.key === 'Enter';
        // GRAPHICS & DISPLAY (0-5)
        if (selectedRow === 0 && isCycle) updateSettings({ graphics: (graphics + 1) % graphicsOpts.length });
        if (selectedRow === 1 && isCycle) updateSettings({ antiAlias: (antiAlias + 1) % antiAliasOpts.length });
        if (selectedRow === 2 && isCycle) updateSettings({ planetStyle: (planetStyle + 1) % planetStyleOpts.length });
        if (selectedRow === 3 && isCycle) updateSettings({ fontStyle: (fontStyle + 1) % fontStyleOpts.length });
        if (selectedRow === 4 && isCycle) updateSettings({ scanlines: (scanlines + 1) % scanlinesOpts.length });
        if (selectedRow === 5 && isCycle) updateSettings({ fpsLimit: (fpsLimit + 1) % fpsLimitOpts.length });
        // GAMEPLAY & COMBAT (6-11)
        if (selectedRow === 6 && isCycle) updateSettings({ classicHitbox: !classicHitbox });
        if (selectedRow === 7 && isCycle) updateSettings({ hyperCountdown: (hyperCountdown + 1) % hyperCountdownOpts.length });
        if (selectedRow === 8 && isCycle) updateSettings({ instantDock: (instantDock + 1) % instantDockOpts.length });
        if (selectedRow === 9) updateSettings({ combatKillScore: Math.min(10, combatKillScore + 1) });
        if (selectedRow === 10) updateSettings({ debrisKillScore: Math.min(10, debrisKillScore + 1) });
        if (selectedRow === 11 && isCycle) updateSettings({ showKillScorePopups: !showKillScorePopups });
        // CHARTS & HUD (12-18)
        if (selectedRow === 12 && isCycle) updateSettings({ planetDesc: (planetDesc + 1) % planetDescOpts.length });
        if (selectedRow === 13 && isCycle) updateSettings({ galacticHeatMap: !galacticHeatMap });
        if (selectedRow === 14 && isCycle) updateSettings({ heatMapInfo: (heatMapInfo + 1) % heatMapInfoOpts.length });
        if (selectedRow === 15 && isCycle) updateSettings({ showJumpHistory: !showJumpHistory });
        if (selectedRow === 16 && isCycle) updateSettings({ hideWitchspaceWarning: !hideWitchspaceWarning });
        if (selectedRow === 17 && isCycle) updateSettings({ svgDashboard: !svgDashboard });
        if (selectedRow === 18 && isCycle) updateSettings({ touchControls: !touchControls });
        // AUDIO (19-20)
        if (selectedRow === 19) updateSettings({ bgmVolume: Math.min(100, bgmVolume + 10) });
        if (selectedRow === 20) updateSettings({ sfxVolume: Math.min(100, sfxVolume + 10) });
      }
      if (e.key === 'ArrowLeft' || e.key === '-') {
        const isLeft = e.key === 'ArrowLeft';
        // GRAPHICS & DISPLAY (0-5)
        if (selectedRow === 0 && isLeft) updateSettings({ graphics: (graphics - 1 + graphicsOpts.length) % graphicsOpts.length });
        if (selectedRow === 1 && isLeft) updateSettings({ antiAlias: (antiAlias - 1 + antiAliasOpts.length) % antiAliasOpts.length });
        if (selectedRow === 2 && isLeft) updateSettings({ planetStyle: (planetStyle - 1 + planetStyleOpts.length) % planetStyleOpts.length });
        if (selectedRow === 3 && isLeft) updateSettings({ fontStyle: (fontStyle - 1 + fontStyleOpts.length) % fontStyleOpts.length });
        if (selectedRow === 4 && isLeft) updateSettings({ scanlines: (scanlines - 1 + scanlinesOpts.length) % scanlinesOpts.length });
        if (selectedRow === 5 && isLeft) updateSettings({ fpsLimit: (fpsLimit - 1 + fpsLimitOpts.length) % fpsLimitOpts.length });
        // GAMEPLAY & COMBAT (6-11)
        if (selectedRow === 6 && isLeft) updateSettings({ classicHitbox: !classicHitbox });
        if (selectedRow === 7 && isLeft) updateSettings({ hyperCountdown: (hyperCountdown - 1 + hyperCountdownOpts.length) % hyperCountdownOpts.length });
        if (selectedRow === 8 && isLeft) updateSettings({ instantDock: (instantDock - 1 + instantDockOpts.length) % instantDockOpts.length });
        if (selectedRow === 9) updateSettings({ combatKillScore: Math.max(0, combatKillScore - 1) });
        if (selectedRow === 10) updateSettings({ debrisKillScore: Math.max(0, debrisKillScore - 1) });
        if (selectedRow === 11 && isLeft) updateSettings({ showKillScorePopups: !showKillScorePopups });
        // CHARTS & HUD (12-18)
        if (selectedRow === 12 && isLeft) updateSettings({ planetDesc: (planetDesc - 1 + planetDescOpts.length) % planetDescOpts.length });
        if (selectedRow === 13 && isLeft) updateSettings({ galacticHeatMap: !galacticHeatMap });
        if (selectedRow === 14 && isLeft) updateSettings({ heatMapInfo: (heatMapInfo - 1 + heatMapInfoOpts.length) % heatMapInfoOpts.length });
        if (selectedRow === 15 && isLeft) updateSettings({ showJumpHistory: !showJumpHistory });
        if (selectedRow === 16 && isLeft) updateSettings({ hideWitchspaceWarning: !hideWitchspaceWarning });
        if (selectedRow === 17 && isLeft) updateSettings({ svgDashboard: !svgDashboard });
        if (selectedRow === 18 && isLeft) updateSettings({ touchControls: !touchControls });
        // AUDIO (19-20)
        if (selectedRow === 19) updateSettings({ bgmVolume: Math.max(0, bgmVolume - 10) });
        if (selectedRow === 20) updateSettings({ sfxVolume: Math.max(0, sfxVolume - 10) });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedRow,
    graphics,
    antiAlias,
    planetStyle,
    planetDesc,
    instantDock,
    galacticHeatMap,
    heatMapInfo,
    showJumpHistory,
    svgDashboard,
    bgmVolume,
    sfxVolume,
    touchControls,
    fontStyle,
    scanlines,
    hideWitchspaceWarning,
    combatKillScore,
    debrisKillScore,
    showKillScorePopups,
    hyperCountdown,
    classicHitbox,
    fpsLimit,
    updateSettings,
    graphicsOpts.length,
    antiAliasOpts.length,
    planetStyleOpts.length,
    planetDescOpts.length,
    instantDockOpts.length,
    heatMapInfoOpts.length,
    fontStyleOpts.length,
    scanlinesOpts.length,
    hyperCountdownOpts.length,
    fpsLimitOpts.length,
  ]);

  const rowClass = (idx: number) =>
    `flex justify-center items-center gap-2 cursor-pointer px-1 text-center ${selectedRow === idx ? 'bg-red-900 text-white' : 'hover:text-white'}`;

  const renderSectionHeader = (title: string, isFirst = false) => (
    <div
      className={`text-yellow-300 font-bold text-[22px] leading-[24px] tracking-wide text-center bg-zinc-950 border-b border-green-900 px-1 py-[3px] ${
        isFirst ? '' : 'mt-1 border-t border-green-800'
      }`}
    >
      {title}
    </div>
  );

  return (
    <div className="w-full h-full font-mono text-green-500 uppercase flex flex-col items-center text-[24px] leading-none">
      <h2 className="text-center text-yellow-400 border-b border-green-700 w-full shrink-0">
        GAME SETTINGS
      </h2>

      <div className="flex flex-col w-full px-1 pb-1 flex-1 min-h-0 overflow-y-auto text-[21px] leading-[25px]">
        {renderSectionHeader('GRAPHICS & DISPLAY', true)}

        <div ref={(el) => { rowRefs.current[0] = el; }} className={rowClass(0)} onClick={() => { setSelectedRow(0); updateSettings({ graphics: (graphics + 1) % graphicsOpts.length }); }}>
          <span>Graphics:</span>
          <span>{graphicsOpts[graphics]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[1] = el; }} className={rowClass(1)} onClick={() => { setSelectedRow(1); updateSettings({ antiAlias: (antiAlias + 1) % antiAliasOpts.length }); }}>
          <span>Anti Alias:</span>
          <span>{antiAliasOpts[antiAlias]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[2] = el; }} className={rowClass(2)} onClick={() => { setSelectedRow(2); updateSettings({ planetStyle: (planetStyle + 1) % planetStyleOpts.length }); }}>
          <span>Planet Style:</span>
          <span>{planetStyleOpts[planetStyle]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[3] = el; }} className={rowClass(3)} onClick={() => { setSelectedRow(3); updateSettings({ fontStyle: (fontStyle + 1) % fontStyleOpts.length }); }}>
          <span>Font:</span>
          <span>{fontStyleOpts[fontStyle] ?? fontStyleOpts[0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[4] = el; }} className={rowClass(4)} onClick={() => { setSelectedRow(4); updateSettings({ scanlines: (scanlines + 1) % scanlinesOpts.length }); }}>
          <span>Scanlines:</span>
          <span>{scanlinesOpts[scanlines] ?? scanlinesOpts[0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[5] = el; }} className={rowClass(5)} onClick={() => { setSelectedRow(5); updateSettings({ fpsLimit: (fpsLimit + 1) % fpsLimitOpts.length }); }}>
          <span>FPS Limit:</span>
          <span>{fpsLimitOpts[fpsLimit] ?? fpsLimitOpts[0]}</span>
        </div>

        {renderSectionHeader('GAMEPLAY & COMBAT')}

        <div ref={(el) => { rowRefs.current[6] = el; }} className={rowClass(6)} onClick={() => { setSelectedRow(6); updateSettings({ classicHitbox: !classicHitbox }); }}>
          <span>Laser Hitbox:</span>
          <span>{hitboxModeOpts[classicHitbox ? 1 : 0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[7] = el; }} className={rowClass(7)} onClick={() => { setSelectedRow(7); updateSettings({ hyperCountdown: (hyperCountdown + 1) % hyperCountdownOpts.length }); }}>
          <span>Hyper Countdown:</span>
          <span>{hyperCountdownOpts[hyperCountdown] ?? hyperCountdownOpts[1]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[8] = el; }} className={rowClass(8)} onClick={() => { setSelectedRow(8); updateSettings({ instantDock: (instantDock + 1) % instantDockOpts.length }); }}>
          <span>Instant Dock:</span>
          <span>{instantDockOpts[instantDock]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[9] = el; }} className={rowClass(9)} onClick={() => setSelectedRow(9)}>
          <span>Combat Kill Pts:</span>
          <span className="flex items-center gap-2 select-none">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(9); increaseCombatPts(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Increase combat kill points"
            >
              +
            </button>
            <span className="inline-block w-[3ch] text-center">+{combatKillScore}</span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(9); decreaseCombatPts(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Decrease combat kill points"
            >
              -
            </button>
          </span>
        </div>

        <div ref={(el) => { rowRefs.current[10] = el; }} className={rowClass(10)} onClick={() => setSelectedRow(10)}>
          <span>Debris Kill Pts:</span>
          <span className="flex items-center gap-2 select-none">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(10); increaseDebrisPts(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Increase debris kill points"
            >
              +
            </button>
            <span className="inline-block w-[3ch] text-center">+{debrisKillScore}</span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(10); decreaseDebrisPts(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Decrease debris kill points"
            >
              -
            </button>
          </span>
        </div>

        <div ref={(el) => { rowRefs.current[11] = el; }} className={rowClass(11)} onClick={() => { setSelectedRow(11); updateSettings({ showKillScorePopups: !showKillScorePopups }); }}>
          <span>Kill +Score Popup:</span>
          <span>{killPopupOpts[showKillScorePopups ? 1 : 0]}</span>
        </div>

        {renderSectionHeader('CHARTS & HUD')}

        <div ref={(el) => { rowRefs.current[12] = el; }} className={rowClass(12)} onClick={() => { setSelectedRow(12); updateSettings({ planetDesc: (planetDesc + 1) % planetDescOpts.length }); }}>
          <span>Planet Desc.:</span>
          <span>{planetDescOpts[planetDesc]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[13] = el; }} className={rowClass(13)} onClick={() => { setSelectedRow(13); updateSettings({ galacticHeatMap: !galacticHeatMap }); }}>
          <span>Galactic Heat Map:</span>
          <span>{galacticHeatMapOpts[galacticHeatMap ? 1 : 0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[14] = el; }} className={rowClass(14)} onClick={() => { setSelectedRow(14); updateSettings({ heatMapInfo: (heatMapInfo + 1) % heatMapInfoOpts.length }); }}>
          <span>Heat Map Info:</span>
          <span>{heatMapInfoOpts[heatMapInfo]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[15] = el; }} className={rowClass(15)} onClick={() => { setSelectedRow(15); updateSettings({ showJumpHistory: !showJumpHistory }); }}>
          <span>Jump History:</span>
          <span>{showJumpHistoryOpts[showJumpHistory ? 1 : 0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[16] = el; }} className={rowClass(16)} onClick={() => { setSelectedRow(16); updateSettings({ hideWitchspaceWarning: !hideWitchspaceWarning }); }}>
          <span>Witchspace Alert:</span>
          <span>{witchspaceAlertOpts[hideWitchspaceWarning ? 1 : 0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[17] = el; }} className={rowClass(17)} onClick={() => { setSelectedRow(17); updateSettings({ svgDashboard: !svgDashboard }); }}>
          <span>SVG Dashboard:</span>
          <span>{svgDashboardOpts[svgDashboard ? 1 : 0]}</span>
        </div>

        <div ref={(el) => { rowRefs.current[18] = el; }} className={rowClass(18)} onClick={() => { setSelectedRow(18); updateSettings({ touchControls: !touchControls }); }}>
          <span>Touch Controls:</span>
          <span>{touchControlsOpts[touchControls ? 1 : 0]}</span>
        </div>

        {renderSectionHeader('AUDIO')}

        <div ref={(el) => { rowRefs.current[19] = el; }} className={rowClass(19)} onClick={() => setSelectedRow(19)}>
          <span>BGM VOL:</span>
          <span className="flex items-center gap-2 select-none">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(19); increaseBgmVol(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Increase BGM volume"
            >
              +
            </button>
            <span className="inline-block w-[3ch] text-center">{bgmVolume}</span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(19); decreaseBgmVol(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Decrease BGM volume"
            >
              -
            </button>
          </span>
        </div>

        <div ref={(el) => { rowRefs.current[20] = el; }} className={rowClass(20)} onClick={() => setSelectedRow(20)}>
          <span>SFX VOL:</span>
          <span className="flex items-center gap-2 select-none">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(20); increaseSfxVol(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Increase SFX volume"
            >
              +
            </button>
            <span className="inline-block w-[3ch] text-center">{sfxVolume}</span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedRow(20); decreaseSfxVol(); }}
              className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
              aria-label="Decrease SFX volume"
            >
              -
            </button>
          </span>
        </div>
      </div>
    </div>
  );
};

// --- Remap Keys Screen ---
export const RemapKeysView = () => {
  const { controls, activeBindings, setControlProfile, setControlBinding, resetControlProfile } = useGame();
  const [selectedRow, setSelectedRow] = useState(0);
  const [listeningAction, setListeningAction] = useState<ControlAction | null>(null);
  const rowRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  const activeIndex = PROFILE_ORDER.indexOf(controls.activeProfile);

  const cycleProfile = (dir: number) => {
    const nextIdx = (activeIndex + dir + PROFILE_ORDER.length) % PROFILE_ORDER.length;
    setListeningAction(null);
    setControlProfile(PROFILE_ORDER[nextIdx]);
  };

  React.useEffect(() => {
    const el = rowRefs.current[selectedRow];
    if (el) {
      el.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    }
  }, [selectedRow]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (listeningAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          setListeningAction(null);
          return;
        }
        if (e.key === 'Backspace' || e.key === 'Delete') {
          setControlBinding(listeningAction, '');
          setListeningAction(null);
          return;
        }
        setControlBinding(listeningAction, normalizeKeyEvent(e));
        setListeningAction(null);
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedRow(prev => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedRow(prev => Math.min(CONTROL_ACTION_LIST.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        cycleProfile(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        cycleProfile(1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        setListeningAction(CONTROL_ACTION_LIST[selectedRow].action);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listeningAction, selectedRow, activeIndex, setControlBinding, setControlProfile]);

  const assignQuickBinding = (binding: string) => {
    if (!listeningAction) return;
    setControlBinding(listeningAction, binding);
    setListeningAction(null);
  };

  return (
    <div className="w-full h-full font-mono text-green-500 uppercase flex flex-col text-[24px] leading-none">
      <h2 className="text-center text-yellow-400 border-b border-green-700 w-full shrink-0">
        REMAP KEYS ({selectedRow + 1}/{CONTROL_ACTION_LIST.length})
      </h2>

      {/* Profile Selector Bar */}
      <div className="shrink-0 w-full flex items-center justify-between px-2 py-[2px] border-b border-green-900 bg-black text-[20px]">
        <div className="flex items-center gap-1">
          <span className="text-green-400">PROFILE:</span>
          <button
            type="button"
            onClick={() => cycleProfile(-1)}
            className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
          >
            &lt;
          </button>
          <span className="text-white font-bold min-w-[9ch] text-center">
            {PROFILE_LABELS[controls.activeProfile]}
          </span>
          <button
            type="button"
            onClick={() => cycleProfile(1)}
            className="px-1 text-yellow-400 hover:bg-green-900 hover:text-white font-bold"
          >
            &gt;
          </button>
        </div>
        <button
          type="button"
          onClick={() => { setListeningAction(null); resetControlProfile(); }}
          className="px-1 bg-zinc-900 border border-green-700 text-yellow-400 hover:bg-green-900 hover:text-white text-[18px]"
        >
          RESET
        </button>
      </div>

      {/* Bindings List */}
      <div className="flex-1 min-h-0 w-full overflow-y-auto px-3 py-[2px] text-[18px] leading-[20px]">
        {CONTROL_ACTION_LIST.map(({ action, label }, idx) => {
          const isListening = listeningAction === action;
          const isSelected = selectedRow === idx;
          return (
            <div
              key={action}
              ref={(el) => { rowRefs.current[idx] = el; }}
              className={`flex justify-between items-center cursor-pointer px-1 ${
                isListening
                  ? 'bg-yellow-900 text-yellow-200'
                  : isSelected
                  ? 'bg-red-900 text-white'
                  : 'hover:text-white'
              }`}
              onClick={() => {
                setSelectedRow(idx);
                setListeningAction(isListening ? null : action);
              }}
            >
              <span>{label}:</span>
              <span className={isListening ? 'animate-pulse font-bold text-yellow-300' : 'text-white font-bold'}>
                {isListening ? 'PRESS KEY...' : formatBinding(activeBindings[action])}
              </span>
            </div>
          );
        })}
      </div>

      {/* Footer / Quick Mouse-Wheel Assign Bar */}
      <div className="shrink-0 w-full border-t border-green-700 bg-black px-1 py-[2px] text-center text-[18px] leading-none">
        {listeningAction ? (
          <div className="flex items-center justify-center gap-1 flex-wrap">
            <button type="button" onClick={() => assignQuickBinding('Mouse0')} className="px-1 border border-green-600 text-white hover:bg-green-800">LMB</button>
            <button type="button" onClick={() => assignQuickBinding('Mouse2')} className="px-1 border border-green-600 text-white hover:bg-green-800">RMB</button>
            <button type="button" onClick={() => assignQuickBinding('WheelUp')} className="px-1 border border-green-600 text-white hover:bg-green-800">WHL+</button>
            <button type="button" onClick={() => assignQuickBinding('WheelDown')} className="px-1 border border-green-600 text-white hover:bg-green-800">WHL-</button>
            <button type="button" onClick={() => assignQuickBinding('')} className="px-1 border border-yellow-600 text-yellow-400 hover:bg-yellow-900">CLR</button>
            <button type="button" onClick={() => setListeningAction(null)} className="px-1 border border-red-600 text-red-400 hover:bg-red-900">ESC</button>
          </div>
        ) : (
          <span className="text-green-500">UP/DOWN SCROLL • CLICK ROW TO REMAP</span>
        )}
      </div>
    </div>
  );
};

// --- Dashboard Documentation Screen ---
interface DashboardDocItem {
  code: string;
  name: string;
  badgeColor: string;
  desc: string;
  icon?: React.ReactNode;
}

const DASHBOARD_DOC_SECTIONS: { title: string; items: DashboardDocItem[] }[] = [
  {
    title: 'LEFT GAUGES',
    items: [
      { code: 'FS', name: 'FRONT SHIELD', badgeColor: 'text-green-400', desc: 'Absorbs forward laser hits and collisions before energy banks drain.' },
      { code: 'AS', name: 'AFT SHIELD', badgeColor: 'text-green-400', desc: 'Absorbs rear weapon fire when enemies attack from behind.' },
      { code: 'FU', name: 'FUEL', badgeColor: 'text-yellow-400', desc: 'Hyperspace range (max 7.0 LY). Refuel at stations via Equip Ship.' },
      { code: 'CT', name: 'CABIN TEMP', badgeColor: 'text-red-400', desc: 'Rises when approaching a Sun. Hitting max destroys your ship.' },
      { code: 'LT', name: 'LASER TEMP', badgeColor: 'text-red-400', desc: 'Builds up while firing lasers and cools when idle. Overheat blocks fire.' },
      { code: 'AL', name: 'ALTITUDE', badgeColor: 'text-cyan-400', desc: 'Height above a planet surface. Dropping to zero crashes your ship.' },
      { code: 'MS', name: 'MISSILES (4)', badgeColor: 'text-green-400', desc: 'Bottom-left rack: green=armed, yellow=locking, red=locked, dark=empty.' },
    ],
  },
  {
    title: 'CENTER INSTRUMENTS',
    items: [
      { code: 'RADAR', name: '3D SCANNER', badgeColor: 'text-red-400', desc: 'Shows nearby objects around your center dot (hollow rim blips mark ships beyond normal range still inside the 57,344 mass-lock bubble). Vertical stems show height. Colors: green=station, white=ship/cargo, yellow=hostile, cyan/red=viper, red=missile, magenta=locked target.' },
      { code: 'COMP', name: 'COMPASS', badgeColor: 'text-cyan-400', desc: 'Blue circle top-right of scanner pointing to the Station (or Planet). Green dot=ahead, red dot=behind.' },
      { code: 'S/COND', name: 'STATUS LIGHT', badgeColor: 'text-yellow-400', desc: 'Directly below the blue compass. S=docked/safe, green=clear, flashing yellow=caution, flashing red=danger.' },
      { code: 'E', name: 'E.C.M. ACTIVE', badgeColor: 'text-white', desc: 'Bottom-left of scanner. Flashes while jamming incoming missiles (drains energy).' },
    ],
  },
  {
    title: 'RIGHT GAUGES',
    items: [
      { code: 'SP', name: 'SPEED', badgeColor: 'text-yellow-400', desc: 'Current forward throttle from full stop to maximum cruise speed.' },
      { code: 'RL', name: 'ROLL', badgeColor: 'text-yellow-400', desc: 'Center-zero bar showing current left or right roll rate.' },
      { code: 'DC', name: 'DIVE / CLIMB', badgeColor: 'text-yellow-400', desc: 'Center-zero bar showing current pitch down or climb up rate.' },
      { code: '1-4', name: 'ENERGY BANKS', badgeColor: 'text-yellow-400', desc: 'Four stacked power and hull reserves. Recharges shields; if all 4 empty, ship is destroyed.' },
    ],
  },
  {
    title: 'CUSTOM CONTROLS & FEATURES',
    items: [
      { code: 'RADAR TAP', name: 'DISARM / MODE', badgeColor: 'text-red-400', desc: 'Tap the red scanner to disarm an armed missile. If no missile is armed, it toggles Battle / Landing mode.' },
      { code: 'MODE / MOUSE', name: 'TOP-LEFT BADGES', badgeColor: 'text-cyan-400', desc: 'Battle/Landing button and Mouse lock indicator sit above the scanner. Landing softens steering for fine docking alignment.' },
      {
        code: 'RLT/RRT',
        name: 'ROLL & PITCH GESTURE',
        badgeColor: 'text-blue-400',
        desc: 'Hold to roll left or right; drag up or down to pitch up/down (diagonal combines roll + pitch). In Landing mode, roll matches the spinning Coriolis/Dodec station.',
        icon: (
          <span className="inline-flex items-center gap-0.5 align-middle">
            <svg viewBox="0 0 24 24" className="w-4 h-4 inline-block" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span>/</span>
            <svg viewBox="0 0 24 24" className="w-4 h-4 inline-block" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </span>
        ),
      },
      {
        code: 'SLT/SRT',
        name: 'STRAFE WASD GESTURE',
        badgeColor: 'text-blue-400',
        desc: 'Hold to strafe left or right; drag up or down for vertical strafe (WASD). Slide diagonally to combine both.',
        icon: (
          <span className="inline-flex items-center gap-0.5 align-middle">
            <svg viewBox="0 0 24 24" className="w-4 h-4 inline-block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="m11 6-6 6 6 6" />
            </svg>
            <span>/</span>
            <svg viewBox="0 0 24 24" className="w-4 h-4 inline-block" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </span>
        ),
      },
      { code: 'SPD+/SPD-', name: 'THROTTLE GESTURE', badgeColor: 'text-blue-400', desc: 'Tap for +2 or -2 speed. Hold and drag up or down to scrub smoothly to any speed (0-40).' },
      { code: 'LOCK/TRCK', name: 'TARGET & MISSILE', badgeColor: 'text-amber-400', desc: 'In Battle mode tap LOCK to lock a hostile & arm a missile (slide up to track object). In Landing mode tap TRCK to cycle canisters, alloys, rocks, pods, and stations.' },
      { code: 'UNM/HYPR/ABRT', name: 'CLEAR / JUMP', badgeColor: 'text-amber-400', desc: 'Available in both Battle and Landing modes. Clears targets, starts Hyperspace Countdown (15 Sec default, Classic ~4.5s, or Instant in F11 Options), shows ABRT to cancel mid-countdown, GLXY for galactic jump, or DJMP (Drive Jump, J).' },
      { code: 'CLOAK (K)', name: 'CLOAKING DEVICE', badgeColor: 'text-cyan-400', desc: 'Salvaged by destroying the rare Cloaked Cougar (Military Laser only; immune to Energy Bombs). Press K in flight to hide from Police and enemy fire while energy drains.' },
      { code: 'SCOP', name: 'FUEL SCOOP', badgeColor: 'text-cyan-400', desc: 'In Landing mode, scoop locked canisters/alloys or skim solar fuel near a star. Pressing SCOP checks Fuel Scoops device, target/star proximity, cargo hold space, and alignment in order.' },
      { code: 'FIRE/PERM/ESCP', name: 'ACTION SLOT', badgeColor: 'text-red-400', desc: 'In Battle mode hold FIRE for lasers or drag up to drop an Energy Bomb. In Landing mode shows PERM/OK (or DOCK/STOP) when a station is selected or nearby, else Escape Pod (ESCP).' },
      { code: 'RETICLE', name: 'TARGET BRACKETS', badgeColor: 'text-cyan-400', desc: 'Scales with distance so station brackets stay outside the slot. Off-screen targets show an edge directional arrow.' },
      { code: 'KEYS', name: 'CLASSIC / SVG', badgeColor: 'text-green-400', desc: 'SVG Dashboard renders sculpted vector keyboard caps. Classic mode uses chunky pixelated beveled keys.' },
      { code: 'AA/WIRE', name: 'RETRO VISUALS', badgeColor: 'text-white', desc: 'Anti-Alias OFF drops to 0.5x chunky pixels. Wireframe renders a white Sun circle and monochrome launch/dock/jump tunnels.' },
      { code: 'FONT', name: 'RETRO FONTS', badgeColor: 'text-green-400', desc: 'Switch between bundled offline Tech Mono (Share Tech Mono) and System monospace across UI and dashboard labels.' },
      { code: 'SCANLINES', name: 'CRT OVERLAY', badgeColor: 'text-cyan-400', desc: 'OFF, SOFT, CRT, or double-height CRT 2X scanlines using balanced overlay light/dark bands to preserve brightness.' },
      { code: 'FPS', name: 'FPS LIMITER', badgeColor: 'text-cyan-400', desc: 'Cap 3D viewport and dashboard rendering to 60, 45, 30, 20, or 15 FPS in F11 Options to reduce phone heat and battery drain. Dashboard loops also pause completely while docked.' },
      { code: 'HITBOX', name: 'LASER HITBOX MODE', badgeColor: 'text-amber-400', desc: 'Toggle between Generous (1.4x default) and Classic (exact 1.0x swat.c:in_target) in F11 Options under Gameplay & Combat.' },
      { code: 'SFX VOL', name: 'SOUND EFFECTS', badgeColor: 'text-yellow-400', desc: 'Independent 0-100 volume slider for lasers, explosions, ECM, and UI beeps alongside BGM VOL.' },
      { code: 'DOCKED', name: 'QUICK ACTIONS', badgeColor: 'text-blue-400', desc: 'While docked, the 10 blue slots are ordered: SAVE, LOAD, REC/STOP, empty, GitHub, SETT, KEYS, DOCS, 3D viewer, and QUIT.' },
      { code: 'SAVE/LOAD', name: 'JSON GESTURES', badgeColor: 'text-cyan-400', desc: 'Tap SAVE or LOAD for browser save slots (LOAD restores your most recently saved commander). Drag SAVE up (SHRE) to export/share a .json bundle; drag LOAD down (IMPT) to import a .json file.' },
      { code: 'NAME', name: 'RENAME COMMANDER', badgeColor: 'text-green-400', desc: 'On Commander Status (F9), tap NAME to rename your commander (up to 31 leading A-Z/0-9 characters, auto-uppercased, matching alg_main.c).' },
      { code: 'REC/STOP', name: 'WEBM RECORDER', badgeColor: 'text-red-400', desc: 'Tap REC to capture gameplay + audio to .webm (drag up for FPS/resolution/source settings). Tap STOP (or use the menu) to finish; video downloads once the ready warning appears.' },
    ],
  },
];

type DocsTabId = 'HUD' | 'KEYS' | 'RULES' | 'PARITY';
const DOCS_TABS: DocsTabId[] = ['HUD', 'KEYS', 'RULES', 'PARITY'];

export const DashboardDocsView = () => {
  const { controls, activeBindings } = useGame();
  const [activeTab, setActiveTab] = useState<DocsTabId>('RULES');
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const ruleBook = React.useMemo(() => getInferredRuleBook(), []);
  const liveConstants = React.useMemo(() => getLiveConstantsGroups(), []);
  const liveBindings = React.useMemo(() => getLiveKeyBindingDocs(activeBindings), [activeBindings]);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const el = scrollRef.current;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveTab(prev => {
          const i = DOCS_TABS.indexOf(prev);
          return DOCS_TABS[(i - 1 + DOCS_TABS.length) % DOCS_TABS.length];
        });
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveTab(prev => {
          const i = DOCS_TABS.indexOf(prev);
          return DOCS_TABS[(i + 1) % DOCS_TABS.length];
        });
        return;
      }
      if (!el) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        el.scrollBy({ top: 36, behavior: 'auto' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        el.scrollBy({ top: -36, behavior: 'auto' });
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        el.scrollBy({ top: 140, behavior: 'auto' });
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        el.scrollBy({ top: -140, behavior: 'auto' });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="w-full h-full font-mono text-green-500 uppercase flex flex-col text-[24px] leading-none">
      <div className="shrink-0 border-b border-green-700 bg-black flex flex-col">
        <h2 className="text-center text-yellow-400 text-[22px] leading-none py-[2px]">
          RULE BOOK &amp; MANUAL
        </h2>
        <div className="grid grid-cols-4 gap-[1px] bg-green-900/40 text-[18px] leading-none">
          {DOCS_TABS.map(tab => {
            const isSel = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`py-[3px] font-bold text-center cursor-pointer ${
                  isSel
                    ? 'bg-green-800 text-white'
                    : 'bg-black text-green-400 hover:bg-green-950 hover:text-white'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === 'HUD' &&
          DASHBOARD_DOC_SECTIONS.map((section, sIdx) => (
            <div key={section.title} className={sIdx > 0 ? 'border-t border-green-800' : ''}>
              <div className="text-yellow-400 text-[22px] leading-none border-b border-green-900 bg-zinc-950 px-1">
                {section.title}
              </div>
              {section.items.map((item) => (
                <div key={item.code} className="border-b border-green-950 px-1 py-[2px]">
                  <div className="flex items-center gap-1 text-[20px] leading-none">
                    <span className={`${item.badgeColor} font-bold shrink-0 inline-flex items-center gap-0.5`}>
                      [{item.icon ?? item.code}]
                    </span>
                    <span className="text-green-400 font-bold">{item.name}</span>
                  </div>
                  <div className="normal-case text-white text-[18px] leading-[20px]">
                    {item.desc}
                  </div>
                </div>
              ))}
            </div>
          ))}

        {activeTab === 'KEYS' && (
          <div>
            <div className="text-yellow-400 text-[20px] leading-none border-b border-green-900 bg-zinc-950 px-1 py-[2px]">
              ACTIVE PROFILE: {PROFILE_LABELS[controls.activeProfile]} (LIVE)
            </div>
            <div className="px-2 py-[2px] border-b border-green-900">
              {liveBindings.map((b) => (
                <div key={b.action} className="flex justify-between items-center text-[18px] leading-[20px] border-b border-green-950/60">
                  <span className="text-green-400">{b.label}</span>
                  <span className="text-cyan-300 font-bold">{b.keyText}</span>
                </div>
              ))}
            </div>
            <div className="text-yellow-400 text-[20px] leading-none border-b border-green-900 bg-zinc-950 px-1 py-[2px]">
              SYSTEM KEYS (F1-F11)
            </div>
            <div className="px-2 py-[2px]">
              {SYSTEM_FUNCTION_KEYS.map((sk) => (
                <div key={sk.keyLabel} className="flex justify-between items-center text-[18px] leading-[20px] border-b border-green-950/60 gap-1">
                  <span className="text-yellow-300 font-bold shrink-0">{sk.keyLabel}</span>
                  <span className="text-white normal-case text-right truncate">
                    {sk.docked === sk.flight
                      ? sk.flight
                      : `Dock: ${sk.docked} | Space: ${sk.flight}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'RULES' && (
          <div>
            {liveConstants.map((grp) => (
              <div key={grp.title} className="border-b border-green-800">
                <div className="text-yellow-400 text-[20px] leading-none border-b border-green-900 bg-zinc-950 px-1 py-[2px]">
                  {grp.title}
                </div>
                <div className="px-2 py-[2px]">
                  {grp.rows.map((row) => (
                    <div key={row.label} className="flex justify-between items-baseline text-[18px] leading-[20px] border-b border-green-950/60 gap-2">
                      <span className="text-green-400 normal-case">{row.label}</span>
                      <span className="text-cyan-300 font-bold shrink-0">{row.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {ruleBook.areas
              .filter(a => a.rules.length > 0)
              .map((areaBucket) => (
                <div key={areaBucket.area} className="border-b border-green-800">
                  <div className="text-yellow-400 text-[20px] leading-none border-b border-green-900 bg-zinc-950 px-1 py-[2px] flex justify-between">
                    <span>{areaBucket.area}</span>
                    <span className="text-cyan-300 text-[16px]">
                      {areaBucket.matched}/{areaBucket.total}
                    </span>
                  </div>
                  {areaBucket.rules.map((rule) => (
                    <div key={rule.key} className="border-b border-green-950 px-1 py-[3px]">
                      <div className="flex items-center justify-between gap-1 text-[19px] leading-none">
                        <span className="text-green-300 font-bold">{rule.title}</span>
                        <span
                          className={`text-[15px] px-1 shrink-0 ${
                            rule.status === 'matched'
                              ? 'text-cyan-300 border border-cyan-700'
                              : 'text-amber-300 border border-amber-700'
                          }`}
                        >
                          {rule.status === 'matched' ? 'MATCHED' : 'PARTIAL'}
                        </span>
                      </div>
                      <div className="normal-case text-white text-[18px] leading-[20px]">
                        {rule.summary}
                      </div>
                      {rule.formula && (
                        <div className="text-cyan-400 text-[16px] leading-none mt-[1px]">
                          RULE: {rule.formula}
                        </div>
                      )}
                      {rule.divergence && (
                        <div className="normal-case text-amber-300 text-[16px] leading-[18px]">
                          Note: {rule.divergence}
                        </div>
                      )}
                      <div className="text-green-700 text-[15px] leading-none">
                        REF: {rule.key}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
          </div>
        )}

        {activeTab === 'PARITY' && (
          <div>
            <div className="text-yellow-400 text-[20px] leading-none border-b border-green-900 bg-zinc-950 px-1 py-[2px]">
              PARITY COVERAGE: {ruleBook.weightedPct}% ({ruleBook.inferredCount} RULES INFERRED)
            </div>
            <div className="px-2 py-[2px] border-b border-green-800 text-[18px] leading-[20px]">
              <div className="text-white">
                Matched: <span className="text-cyan-300 font-bold">{ruleBook.matched}</span> | Partial:{' '}
                <span className="text-amber-300 font-bold">{ruleBook.partial}</span> | Missing:{' '}
                <span className="text-red-400 font-bold">{ruleBook.missing}</span>
              </div>
              {ruleBook.areas.map(a => (
                <div key={a.area} className="flex justify-between border-b border-green-950/60">
                  <span className="text-green-400 truncate">{a.area}</span>
                  <span className="text-white shrink-0">
                    <span className="text-cyan-300">{a.matched}M</span>{' '}
                    <span className="text-amber-300">{a.partial}P</span>{' '}
                    <span className="text-red-400">{a.missing}X</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="text-amber-300 text-[20px] leading-none border-b border-green-900 bg-zinc-950 px-1 py-[2px]">
              TODO: RULES TO MATCH / INFER
            </div>
            {ruleBook.areas.flatMap(a => a.pendingTodo).map(item => (
              <div key={item.key} className="border-b border-green-950 px-1 py-[2px]">
                <div className="flex items-center justify-between gap-1 text-[18px] leading-none">
                  <span className="text-white font-bold">{item.key}</span>
                  <span className={item.status === 'missing' ? 'text-red-400' : 'text-amber-300'}>
                    {item.status.toUpperCase()}
                  </span>
                </div>
                {item.notes && (
                  <div className="normal-case text-gray-200 text-[17px] leading-[19px]">
                    {item.notes}
                  </div>
                )}
                {item.newkindIncomplete && (
                  <div className="normal-case text-cyan-300 text-[16px] leading-[18px]">
                    Original C TODO: {item.newkindIncomplete}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-green-700 text-center text-yellow-400 text-[18px] leading-none shrink-0 py-[1px]">
        LEFT/RIGHT TAB • UP/DOWN SCROLL
      </div>
    </div>
  );
};

// --- Mission Screen ---
export const MissionView = () => {
    const { missionText, pendingMissionId, acceptMission } = useGame();
    const showBlake = missionText.includes("Agent Blake");
    const showConstrictor = pendingMissionId === 1 || missionText.includes("Constrictor");

    return (
        <div className="w-full h-full font-mono text-green-500 uppercase flex flex-col items-center text-[24px] leading-none">
            <h2 className="text-center text-yellow-400 border-b border-green-700 w-full shrink-0">
                INCOMING MESSAGE
            </h2>
            
            {showBlake && assetManager.getImage(AssetKeys.BLAKE) && (
                <div className="border border-green-500 mt-[2px] shrink-0">
                    <img src={assetManager.getSrc(AssetKeys.BLAKE)} alt="Agent Blake" className="pixelated h-24" />
                </div>
            )}

            {showConstrictor && (
                <div className="mt-[2px] shrink-0">
                    <MissionShipPreview shipType={ShipType.CONSTRICTOR} />
                </div>
            )}
            
            <div className="flex-1 min-h-0 overflow-y-auto px-2 text-justify text-white whitespace-pre-line mt-[2px] text-[20px] leading-[22px]">
                {missionText}
            </div>
            
            <button
                type="button"
                onClick={acceptMission}
                className="shrink-0 mt-[2px] mb-[2px] px-3 py-[2px] border border-yellow-500 bg-black text-yellow-400 hover:bg-yellow-900/40 animate-pulse cursor-pointer uppercase text-[20px]"
            >
                Press Space to Continue
            </button>
        </div>
    );
};
