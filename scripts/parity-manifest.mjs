// Programmatic Gameplay & Event Parity Manifest + Rule Book Inference Registry (`newkind-master.zip`)
// Keys are `<cFile>:<cFunctionName>` covering every C function extracted from `newkind-master.zip`.
// Categories:
//   - 'technical': Rendering, Allegro UI/bitmap primitives, audio driver, raw file I/O (excluded from gameplay parity)
//   - 'gameplay':  Game rules, AI, simulation, economy, navigation, missions, and player actions ('matched' | 'partial' | 'missing')
//
// Each gameplay entry carries:
//   - ruleScope: 'mechanic' (default, player-facing rules) | 'helper' (low-level math/UI cursor/display formatting)
//   - rule?: { title: string; summary: string; formula?: string } (inferred Rule Book rule)
//   - newkindIncomplete?: string (bugs / unfinished mechanics discovered in original C)

const t = (file, symbol) => ({ file, symbol });
const r = (title, summary, formula = '') => ({ title, summary, ...(formula ? { formula } : {}) });

const tech = (cFile, name, area = 'Rendering & Platform Technicals', notes = '') => [
  `${cFile}:${name}`,
  { cFile, name, category: 'technical', status: 'excluded', area, ruleScope: 'helper', tsTargets: [], notes },
];

const gp = (cFile, name, status, area, tsTargets = [], notes = '', extra = '') => {
  const opts = typeof extra === 'string'
    ? { newkindIncomplete: extra }
    : (extra || {});
  return [
    `${cFile}:${name}`,
    {
      cFile,
      name,
      category: 'gameplay',
      status,
      area,
      ruleScope: opts.ruleScope ?? 'mechanic',
      tsTargets,
      notes,
      ...(opts.rule ? { rule: opts.rule } : {}),
      ...(opts.newkindIncomplete ? { newkindIncomplete: opts.newkindIncomplete } : {}),
    },
  ];
};

export const PARITY_MANIFEST = Object.fromEntries([
  // --- alg_gfx.c (32) --- platform graphics / Allegro wrappers (technical)
  tech('alg_gfx.c', 'frame_timer', 'Rendering & Platform Technicals', 'Allegro 20Hz timer callback; replaced by requestAnimationFrame 50ms tick in GameContext'),
  tech('alg_gfx.c', 'gfx_graphics_startup'),
  tech('alg_gfx.c', 'gfx_graphics_shutdown'),
  tech('alg_gfx.c', 'gfx_update_screen'),
  tech('alg_gfx.c', 'gfx_acquire_screen'),
  tech('alg_gfx.c', 'gfx_release_screen'),
  tech('alg_gfx.c', 'gfx_fast_plot_pixel'),
  tech('alg_gfx.c', 'gfx_plot_pixel'),
  tech('alg_gfx.c', 'gfx_draw_filled_circle'),
  tech('alg_gfx.c', 'gfx_draw_aa_circle'),
  tech('alg_gfx.c', 'gfx_draw_aa_line'),
  tech('alg_gfx.c', 'gfx_draw_circle'),
  tech('alg_gfx.c', 'gfx_draw_line'),
  tech('alg_gfx.c', 'gfx_draw_colour_line'),
  tech('alg_gfx.c', 'gfx_draw_triangle'),
  tech('alg_gfx.c', 'gfx_display_text'),
  tech('alg_gfx.c', 'gfx_display_colour_text'),
  tech('alg_gfx.c', 'gfx_display_centre_text'),
  tech('alg_gfx.c', 'gfx_clear_display'),
  tech('alg_gfx.c', 'gfx_clear_text_area'),
  tech('alg_gfx.c', 'gfx_clear_area'),
  tech('alg_gfx.c', 'gfx_draw_rectangle'),
  tech('alg_gfx.c', 'gfx_display_pretty_text'),
  tech('alg_gfx.c', 'gfx_draw_scanner'),
  tech('alg_gfx.c', 'gfx_set_clip_region'),
  tech('alg_gfx.c', 'gfx_start_render'),
  tech('alg_gfx.c', 'gfx_render_polygon'),
  tech('alg_gfx.c', 'gfx_render_line'),
  tech('alg_gfx.c', 'gfx_finish_render'),
  tech('alg_gfx.c', 'gfx_polygon'),
  tech('alg_gfx.c', 'gfx_draw_sprite'),
  tech('alg_gfx.c', 'gfx_request_file'),

  // --- threed.c (17) --- 3D software rasterizer / bitmap rendering (technical)
  tech('threed.c', 'draw_wireframe_ship'),
  tech('threed.c', 'draw_solid_ship'),
  tech('threed.c', 'generate_snes_landscape'),
  tech('threed.c', 'grand'),
  tech('threed.c', 'calc_midpoint'),
  tech('threed.c', 'midpoint_square'),
  tech('threed.c', 'generate_fractal_landscape'),
  tech('threed.c', 'generate_landscape'),
  tech('threed.c', 'render_planet_line'),
  tech('threed.c', 'render_planet'),
  tech('threed.c', 'draw_wireframe_planet'),
  tech('threed.c', 'draw_planet'),
  tech('threed.c', 'render_sun_line'),
  tech('threed.c', 'render_sun'),
  tech('threed.c', 'draw_sun'),
  tech('threed.c', 'draw_explosion'),
  tech('threed.c', 'draw_ship'),

  // --- keyboard.c (5) & sound.c (6) --- Allegro drivers (technical)
  tech('keyboard.c', 'kbd_keyboard_startup'),
  tech('keyboard.c', 'kbd_keyboard_shutdown'),
  tech('keyboard.c', 'kbd_poll_keyboard'),
  tech('keyboard.c', 'kbd_read_key'),
  tech('keyboard.c', 'kbd_clear_key_buffer'),
  tech('sound.c', 'snd_sound_startup'),
  tech('sound.c', 'snd_sound_shutdown'),
  tech('sound.c', 'snd_play_sample'),
  tech('sound.c', 'snd_update_sound'),
  tech('sound.c', 'snd_play_midi'),
  tech('sound.c', 'snd_stop_midi'),

  // --- file.c (7) --- Config & commander file persistence
  tech('file.c', 'write_config_file', 'Settings & Persistence', 'Replaced by localStorage JSON settings in web/utils/storage.ts'),
  tech('file.c', 'read_cfg_line', 'Settings & Persistence'),
  tech('file.c', 'read_scanner_config_file', 'Settings & Persistence'),
  tech('file.c', 'read_config_file', 'Settings & Persistence'),
  tech('file.c', 'checksum', 'Settings & Persistence', 'Original BBC/NewKind binary save checksum not needed for JSON/IDB'),
  gp('file.c', 'save_commander_file', 'matched', 'Settings & Persistence', [t('web/utils/storage.ts', 'saveCommanderToDB'), t('web/context/GameContext.tsx', 'saveGame')], 'IndexedDB + JSON export persistence', {
    rule: r('Save Commander', 'Saves commander stats, cargo, equipment, galaxy seed, and settings to browser IndexedDB or .json file via [SAVE] / [SHARE].'),
  }),
  gp('file.c', 'load_commander_file', 'matched', 'Settings & Persistence', [t('web/utils/storage.ts', 'loadCommanderFromDB'), t('web/context/GameContext.tsx', 'loadGame')], 'IndexedDB + JSON import persistence', {
    rule: r('Load Commander', 'Restores saved commander state from IndexedDB ([LOAD]) or imports a portable .json backup bundle ([IMP]).'),
  }),

  // --- elite.c (1) ---
  gp('elite.c', 'restore_saved_commander', 'matched', 'Commander & Progression', [t('web/context/GameContext.tsx', 'loadGame'), t('web/context/GameContext.tsx', 'resetGame')], 'Restores commander state on load', {
    ruleScope: 'helper',
  }),

  // --- alg_main.c (30) ---
  gp('alg_main.c', 'initialise_game', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'GameProvider'), t('web/context/GameContext.tsx', 'resetGame')], '', {
    rule: r('Starting Loadout', 'Starts at Lave (Galaxy 1) docked with 100.0 Cr, 7.0 LY fuel, 20t hold, Front Pulse Laser, and 3 missiles.'),
  }),
  gp('alg_main.c', 'finish_game', 'partial', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'resetGame')], 'Resets to Intro instead of OS process exit (appropriate for browser)', { ruleScope: 'helper' }),
  gp('alg_main.c', 'move_cross', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], 'Star chart cursor movement/selection', { ruleScope: 'helper' }),
  tech('alg_main.c', 'draw_cross', 'Docked Screens', '2D chart crosshair rendering'),
  tech('alg_main.c', 'draw_laser_sights', 'Rendering & Platform Technicals'),
  gp('alg_main.c', 'arrow_right', 'matched', 'Docked Screens', [t('web/App.tsx', 'GameInterface'), t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'arrow_left', 'matched', 'Docked Screens', [t('web/App.tsx', 'GameInterface'), t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'arrow_up', 'matched', 'Docked Screens', [t('web/App.tsx', 'GameInterface'), t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'arrow_down', 'matched', 'Docked Screens', [t('web/App.tsx', 'GameInterface'), t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'return_pressed', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'MarketPricesView'), t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'y_pressed', 'matched', 'Game Loop & Intros', [t('web/App.tsx', 'GameInterface')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'n_pressed', 'matched', 'Game Loop & Intros', [t('web/App.tsx', 'GameInterface')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'd_pressed', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'f_pressed', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView'), t('web/context/GameContext.tsx', 'findPlanetByName')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'add_find_char', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'delete_find_char', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'o_pressed', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'auto_dock', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'toggleAutoPilot'), t('web/utils/pilot.ts', 'auto_pilot_ship')], '', {
    rule: r('Docking Computer', 'Press [C] or [DOCK] when Docking Computer is fitted to steer & dock automatically (instant when Instant Dock is On).'),
  }),
  gp('alg_main.c', 'run_escape_sequence', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'launchEscapePod')], 'Launches pod & docks safely, but lacks original animated escape-pod chase view and Cobra insurance screen', {
    rule: r('Escape Pod', 'Activating Escape Pod consumes the pod, jettisons cargo, resets legal status to Clean (0), refills fuel to 7.0 LY, and docks at station.'),
  }),
  gp('alg_main.c', 'handle_flight_keys', 'partial', 'Flight, Jump & Hyperspace', [t('web/App.tsx', 'GameInterface'), t('web/context/GameContext.tsx', 'GameProvider')], 'Maps flight/combat keys + custom strafe/mouse; note original C runs 5 ticks/250ms roll/climb timing vs 20Hz damping', {
    rule: r('Flight Profiles & Input', '20Hz physics loop; supports STRAFE (default), NO STRAFE, and CLASSIC profiles, mouse head-aim reticle, and Battle/Landing mode ([Tab]).'),
  }),
  gp('alg_main.c', 'set_commander_name', 'matched', 'Commander & Progression', [t('web/utils/storage.ts', 'set_commander_name'), t('web/utils/storage.ts', 'loadLatestCommanderFromDB'), t('web/context/GameContext.tsx', 'renameCommander'), t('web/components/InfoViews.tsx', 'CommanderStatusView')], 'Renames commander via [NAME] modal on Commander Status screen (uppercases up to 31 leading A-Z/0-9 chars, strips path prefix); LOAD retrieves the latest saved commander instead of hardcoded JAMESON', {
    rule: r('Commander Rename & Save Reload', 'Tap [NAME] on Commander Status (F9) to rename your commander (up to 31 leading A-Z/0-9 characters, auto-uppercased, matching alg_main.c). LOAD automatically restores the most recently saved commander.', 'maxLen = 31, ^[A-Z0-9]+'),
  }),
  gp('alg_main.c', 'save_commander_screen', 'matched', 'Docked Screens', [t('web/context/GameContext.tsx', 'saveGame'), t('web/App.tsx', 'GameInterface')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'load_commander_screen', 'matched', 'Docked Screens', [t('web/context/GameContext.tsx', 'loadGame'), t('web/App.tsx', 'GameInterface')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'run_first_intro_screen', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'GameProvider'), t('web/App.tsx', 'MainViewport')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'run_second_intro_screen', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'GameProvider'), t('web/App.tsx', 'MainViewport')], '', { ruleScope: 'helper' }),
  gp('alg_main.c', 'run_game_over_screen', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'triggerGameOver'), t('web/App.tsx', 'MainViewport')], '', { ruleScope: 'helper' }),
  tech('alg_main.c', 'display_break_pattern', 'Rendering & Platform Technicals', 'Implemented as Web BreakPattern canvas overlay in App.tsx'),
  gp('alg_main.c', 'info_message', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'showTimedMessage')], '', { ruleScope: 'helper' }),
  tech('alg_main.c', 'initialise_allegro', 'Rendering & Platform Technicals'),
  tech('alg_main.c', 'main', 'Game Loop & Intros', 'Browser SPA mounts App -> GameProvider'),

  // --- intro.c (4) ---
  gp('intro.c', 'initialise_intro1', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'setScreen')], '', { ruleScope: 'helper' }),
  gp('intro.c', 'initialise_intro2', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'setScreen')], '', { ruleScope: 'helper' }),
  gp('intro.c', 'update_intro1', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('intro.c', 'update_intro2', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'GameProvider'), t('web/context/GameContext.tsx', 'stepIntroShip')], '', { ruleScope: 'helper' }),

  // --- random.c (4) ---
  gp('random.c', 'randint', 'matched', 'Math & RNG', [t('web/utils/random.ts', 'randint')], '', { ruleScope: 'helper' }),
  gp('random.c', 'set_rand_seed', 'matched', 'Math & RNG', [t('web/utils/random.ts', 'set_rand_seed')], '', { ruleScope: 'helper' }),
  gp('random.c', 'get_rand_seed', 'matched', 'Math & RNG', [t('web/utils/random.ts', 'get_rand_seed')], '', { ruleScope: 'helper' }),
  gp('random.c', 'rand255', 'matched', 'Math & RNG', [t('web/utils/random.ts', 'rand255')], '', { ruleScope: 'helper' }),

  // --- vector.c (6) ---
  gp('vector.c', 'mult_matrix', 'matched', 'Math & RNG', [t('web/utils/vector.ts', 'mult_matrix')], '', { ruleScope: 'helper' }),
  gp('vector.c', 'mult_vector', 'matched', 'Math & RNG', [t('web/utils/vector.ts', 'mult_vector')], '', { ruleScope: 'helper' }),
  gp('vector.c', 'vector_dot_product', 'matched', 'Math & RNG', [t('web/utils/vector.ts', 'vector_dot_product')], '', { ruleScope: 'helper' }),
  gp('vector.c', 'unit_vector', 'matched', 'Math & RNG', [t('web/utils/vector.ts', 'unit_vector')], '', { ruleScope: 'helper' }),
  gp('vector.c', 'set_init_matrix', 'matched', 'Math & RNG', [t('web/utils/vector.ts', 'set_init_matrix')], '', { ruleScope: 'helper' }),
  gp('vector.c', 'tidy_matrix', 'matched', 'Math & RNG', [t('web/utils/vector.ts', 'tidy_matrix')], '', { ruleScope: 'helper' }),

  // --- stars.c (6) ---
  gp('stars.c', 'create_new_stars', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/stars.ts', 'create_new_stars')], '', { ruleScope: 'helper' }),
  gp('stars.c', 'front_starfield', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/stars.ts', 'update_starfield')], '', { ruleScope: 'helper' }),
  gp('stars.c', 'rear_starfield', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/stars.ts', 'update_starfield')], '', { ruleScope: 'helper' }),
  gp('stars.c', 'side_starfield', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/stars.ts', 'update_starfield')], '', { ruleScope: 'helper' }),
  gp('stars.c', 'flip_stars', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/stars.ts', 'flip_stars')], '', { ruleScope: 'helper' }),
  gp('stars.c', 'update_starfield', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/stars.ts', 'update_starfield')], '', { ruleScope: 'helper' }),

  // --- planet.c (11) ---
  gp('planet.c', 'gen_rnd_number', 'matched', 'Planets & Galaxy', [t('web/utils/random.ts', 'gen_rnd_number')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'gen_msx_rnd_number', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'generate_planet_data')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'waggle_galaxy', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'waggle_galaxy')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'find_planet', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'find_planet')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'find_planet_number', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'find_planet_number')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'name_planet', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'name_planet')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'capitalise_name', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'capitalise_name')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'describe_inhabitants', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'describe_inhabitants')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'expand_description', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'describe_planet')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'describe_planet', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'describe_planet')], '', { ruleScope: 'helper' }),
  gp('planet.c', 'generate_planet_data', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'generate_planet_data')], '', {
    rule: r('Procedural Galaxies', '8 galaxies x 256 systems generated from classic 16-bit seeds: determines Economy (0-7), Government danger (0-7), and Tech Level (1-15).'),
  }),

  // --- trade.c (5) ---
  gp('trade.c', 'generate_stock_market', 'matched', 'Trade, Cargo & Scooping', [t('web/utils/trade.ts', 'generate_stock_market')], '', {
    rule: r('Dynamic Market Economy', 'System prices and stock scale with Economy (Industrial sells machinery cheap, Agricultural sells food/furs cheap) + marketRnd per jump.'),
  }),
  gp('trade.c', 'set_stock_quantities', 'matched', 'Trade, Cargo & Scooping', [t('web/utils/trade.ts', 'generate_stock_market')], '', { ruleScope: 'helper' }),
  gp('trade.c', 'carrying_contraband', 'matched', 'Aggression & Crime', [t('web/utils/trade.ts', 'carrying_contraband'), t('web/utils/trade.ts', 'apply_contraband_penalty'), t('web/utils/trade.ts', 'getLegalStatusLabel'), t('web/context/GameContext.tsx', 'launch')], 'Uses saturated addition (0..255) on launch instead of 6502 bitwise OR (|=), eliminating bit-overlap dead zones', {
    newkindIncomplete: 'Original newkind-master.zip used 8-bit bitwise OR (legal_status |= contraband), causing bit-overlap dead zones where extra illegal cargo could fail to increase legal_status',
    rule: r('Contraband & Legal Record', 'Launching with Slaves, Narcotics, or Firearms adds (Slaves + Narcotics)*2 + Firearms to legalStatus (0 Clean, 1-50 Offender, >= 51 Fugitive) and triggers a launch HUD warning.', 'contraband = (Slaves + Narcotics)*2 + Firearms'),
  }),
  gp('trade.c', 'total_cargo', 'matched', 'Trade, Cargo & Scooping', [t('web/utils/swat.ts', 'scoop_item'), t('web/context/GameContext.tsx', 'buyGood')], '', {
    rule: r('Cargo Hold Limits', 'Standard hold fits 20t (35t with Large Cargo Bay). Gold (kg), Platinum (kg), and Gem-Stones (g) do not occupy tonnage slots.', 'cargoCapacity = 20t | 35t'),
  }),
  gp('trade.c', 'scoop_item', 'partial', 'Trade, Cargo & Scooping', [t('web/utils/swat.ts', 'scoop_item'), t('web/utils/swat.ts', 'evaluate_fuel_scoop')], 'Includes collision scooping (y < 20) + [SCOP] educational button flow and Alien Items (16) from disarmed Thargons; diverges from C ship_count[] decrement', {
    rule: r('Fuel Scoop & Cargo Capture', 'With Fuel Scoops fitted and hold space: captures Cargo (random 0-7), Alloys, Minerals (Rock), Slaves (Escape Pod), or disarmed Thargons (1t Alien Items) when under belly (y < 20) or on [SCOP] within range 650.', 'range <= 650, y < 20, Tharglet -> Alien Items'),
  }),

  // --- docked.c (29) ---
  tech('docked.c', 'draw_fuel_limit_circle', 'Docked Screens'),
  gp('docked.c', 'calc_distance_to_planet', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'calc_distance')], '', {
    rule: r('Hyperspace Distance', 'Distance = 4 * sqrt(dx^2 + (dy/2)^2) in 0.1 LY steps (fuel 70 = 7.0 LY max jump range).', 'dist = 4 * sqrt(dx^2 + (dy/2)^2)'),
  }),
  tech('docked.c', 'show_distance', 'Docked Screens'),
  gp('docked.c', 'show_distance_to_planet', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'move_cursor_to_origin', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'find_planet_by_name', 'matched', 'Docked Screens', [t('web/context/GameContext.tsx', 'findPlanetByName')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'display_short_range_chart', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'display_galactic_chart', 'matched', 'Docked Screens', [t('web/components/StarCharts.tsx', 'StarChartView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'display_data_on_planet', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'PlanetDataView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'laser_type', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'CommanderStatusView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'display_commander_status', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'CommanderStatusView'), t('web/utils/missions.ts', 'getCommanderRating')], '', {
    rule: r('Combat Rank & Status', '9 combat ranks from score thresholds: Harmless (0), Mostly Harmless (8), Poor (16), Average (32), Above Average (64), Competent (128), Dangerous (512), Deadly (2560), Elite (6400). Displays Naval Energy Unit once awarded.', '0, 8, 16, 32, 64, 128, 512, 2560, 6400'),
  }),
  tech('docked.c', 'display_stock_price', 'Docked Screens'),
  tech('docked.c', 'highlight_stock', 'Docked Screens'),
  gp('docked.c', 'select_previous_stock', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'MarketPricesView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'select_next_stock', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'MarketPricesView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'buy_stock', 'matched', 'Trade, Cargo & Scooping', [t('web/context/GameContext.tsx', 'buyGood')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'sell_stock', 'matched', 'Trade, Cargo & Scooping', [t('web/context/GameContext.tsx', 'sellGood')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'display_market_prices', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'MarketPricesView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'display_inventory', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'InventoryView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'equip_present', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),
  tech('docked.c', 'display_equip_price', 'Docked Screens'),
  tech('docked.c', 'highlight_equip', 'Docked Screens'),
  gp('docked.c', 'select_next_equip', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'select_previous_equip', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'list_equip_prices', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'collapse_equip_list', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),
  gp('docked.c', 'laser_refund', 'matched', 'Trade, Cargo & Scooping', [t('web/context/GameContext.tsx', 'buyLaser')], '', {
    rule: r('Laser Trade-In', 'Replacing a laser on any mount refunds the full original value of the existing laser toward the new mount.'),
  }),
  gp('docked.c', 'buy_equip', 'matched', 'Trade, Cargo & Scooping', [t('web/context/GameContext.tsx', 'buyEquipmentItem'), t('web/context/GameContext.tsx', 'buyFuel'), t('web/context/GameContext.tsx', 'buyMissile')], '', {
    rule: r('Equipment Tech Gating', 'Equip Ship items unlock by destination Tech Level (1-15); max 4 missiles; Dodec stations spawn at Tech Level >= 10.', 'maxMissiles = 4, dodec >= TL 10'),
  }),
  gp('docked.c', 'equip_ship', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'EquipShipView')], '', { ruleScope: 'helper' }),

  // --- options.c (15) --- UI option menus
  gp('options.c', 'quit_screen', 'matched', 'Docked Screens', [t('web/App.tsx', 'GameInterface')], '', { ruleScope: 'helper' }),
  tech('options.c', 'display_setting_item', 'Docked Screens'),
  tech('options.c', 'highlight_setting', 'Docked Screens'),
  gp('options.c', 'select_left_setting', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'select_right_setting', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'select_up_setting', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'select_down_setting', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'toggle_setting', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'game_settings_screen', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  tech('options.c', 'display_option_item', 'Docked Screens'),
  tech('options.c', 'highlight_option', 'Docked Screens'),
  gp('options.c', 'select_previous_option', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'select_next_option', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'do_option', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),
  gp('options.c', 'display_options', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'OptionsView')], '', { ruleScope: 'helper' }),

  // --- missions.c (7) ---
  gp('missions.c', 'mission_planet_desc', 'matched', 'Missions', [t('web/utils/missions.ts', 'mission_planet_desc'), t('web/utils/missions.ts', 'getActiveUnlockedNavalIntel'), t('web/components/StarCharts.tsx', 'StarChartView'), t('web/components/InfoViews.tsx', 'PlanetDataView')], 'Unlocks Constrictor clue rumors as you dock at rumor worlds (without spoiling unvisited planets) and surfaces [NAVAL INTEL] in charts', {
    rule: r('Naval Intel Rumors', 'During Mission 1 (Constrictor), docking at clue systems unlocks their Naval Intel rumor (Xeer -> Reesdice -> Arexe -> G2 -> Errius -> Inbibe -> Ausar -> Usleri -> Orarra) on F7 and via [NAVAL INTEL] in F5/F6 without disturbing your hyperspace target.', 'mission == 1 & (docked || visited)'),
  }),
  gp('missions.c', 'constrictor_mission_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/components/MissionShipPreview.tsx', 'MissionShipPreview')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'constrictor_mission_debrief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/context/GameContext.tsx', 'acceptMission')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'thargoid_mission_first_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'thargoid_mission_second_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'thargoid_mission_debrief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/context/GameContext.tsx', 'acceptMission')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'check_mission_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/context/GameContext.tsx', 'dock'), t('web/context/GameContext.tsx', 'acceptMission')], 'Offers Mission 1 in G1-2 at score >= 256, sets mission=2 on Constrictor kill for +5000.0 Cr / +256 score debrief, then offers Mission 2 in G3 at score >= 1280 (Ceerdi -> Birera for +256 score & Naval Energy Unit)', {
    rule: r('Special Naval Missions', 'Mission 1 (Constrictor): G1-2 at score >= 256 (+5000.0 Cr & +256 score on kill debrief). Mission 2 (Thargoid Plans): G3 at score >= 1280 -> Ceerdi -> Birera (+256 score & Naval Energy Unit).', 'M1 >= 256 (G1-2), M2 >= 1280 (G3)'),
  }),

  // --- pilot.c (8) ---
  gp('pilot.c', 'fly_to_vector', 'matched', 'Docking & Autopilot', [t('web/utils/pilot.ts', 'fly_to_vector')], '', { ruleScope: 'helper' }),
  gp('pilot.c', 'fly_to_planet', 'matched', 'Docking & Autopilot', [t('web/utils/pilot.ts', 'fly_to_planet')], '', { ruleScope: 'helper' }),
  gp('pilot.c', 'fly_to_station_front', 'matched', 'Docking & Autopilot', [t('web/utils/pilot.ts', 'fly_to_station_front')], '', { ruleScope: 'helper' }),
  gp('pilot.c', 'fly_to_station', 'matched', 'Docking & Autopilot', [t('web/utils/pilot.ts', 'fly_to_station')], '', { ruleScope: 'helper' }),
  gp('pilot.c', 'fly_to_docking_bay', 'matched', 'Docking & Autopilot', [t('web/utils/pilot.ts', 'fly_to_docking_bay')], '', { ruleScope: 'helper' }),
  gp('pilot.c', 'auto_pilot_ship', 'partial', 'Docking & Autopilot', [t('web/utils/pilot.ts', 'auto_pilot_ship')], 'NPC ships use same station/planet steering (`FLG_FLY_TO_PLANET`), but ship.velocity <= 1 clamp & enemy/shuttle rotation cadence differ slightly from C', {
    rule: r('Autopilot Approach', 'Navigates to station front axis -> matches slot rotation -> flies into docking bay at capped speed 28. Also guides NPC shuttles toward planet.'),
  }),
  gp('pilot.c', 'engage_auto_pilot', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'toggleAutoPilot')], '', { ruleScope: 'helper' }),
  gp('pilot.c', 'disengage_auto_pilot', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'toggleAutoPilot')], '', { ruleScope: 'helper' }),

  // --- space.c (44) ---
  gp('space.c', 'rotate_x_first', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'rotate_x_first')], '', { ruleScope: 'helper' }),
  gp('space.c', 'rotate_vec', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'rotate_vec_3d')], '', { ruleScope: 'helper' }),
  gp('space.c', 'move_univ_object', 'partial', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'move_univ_object')], 'Supports extra strafeX/strafeY/yaw and 1.5x AI velocity scale; original C uses ship-frame speed scaling without strafe', {
    rule: r('3D Spin & Flight Physics', 'Throttle 0-40. Ship rotz = +-127 keeps perpetual spin (stations); all other roll/pitch damps by 1/tick to 0. Landing mode damps player roll/climb fast.'),
  }),
  gp('space.c', 'dock_player', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'dock')], 'Matches space.c:208-221 dock_player (resets flight, shields, energy, altitude, cabin temp, and weapons; original C does not decay legal_status on dock)', {
    rule: r('Station Docking Reset', 'Docking restores full shields (255), energy (255), temperatures, clears active ECM & target lock, and resets flight mode to Battle.'),
  }),
  gp('space.c', 'is_docking', 'partial', 'Docking & Autopilot', [t('web/utils/space.ts', 'is_docking_aligned'), t('web/context/GameContext.tsx', 'GameProvider')], 'Matches core alignment dot products, plus optional forgivingLanding in LANDING mode', {
    rule: r('Docking Slot Alignment', 'Standard docking: station non-angry, slot facing player (rotmat[2].z <= -0.82), centered ahead (z >= 0.88), wings horizontal (|ux| >= 0.72). LANDING mode relaxes alignment at speed <= 16.', 'rotmat[2].z <= -0.82, vec.z >= 0.88'),
  }),
  gp('space.c', 'do_game_over', 'matched', 'Game Loop & Intros', [t('web/context/GameContext.tsx', 'triggerGameOver')], '', { ruleScope: 'helper' }),
  gp('space.c', 'update_altitude', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'GameProvider')], 'Triggers planet crash properly, but skips planet ground skirmish/surface interactions', {
    newkindIncomplete: 'Original C treats planetary approach solely as fatal altitude == 0 crash without landing/surface exploration',
    rule: r('Planetary Altitude', 'Altitude drops 255 -> 0 near planet surface (< 128 Yellow alert, < 64 Red alert). Reaching 0 destroys the ship.', 'AL < 64 RED, AL = 0 fatal'),
  }),
  gp('space.c', 'update_cabin_temp', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'GameProvider'), t('web/utils/swat.ts', 'evaluate_fuel_scoop')], 'Ramps cabinTemp smoothly near Sun and refills solar fuel via Fuel Scoops both passively (>= 224) and via [SCOP] button', {
    newkindIncomplete: 'Original C passively refills 1 unit/tick at cabin_temp >= 224 with minimal player guidance',
    rule: r('Solar Heat & Sun-Skimming', 'Approaching a Sun heats cabinTemp 30 -> 255 (128 Yellow, >192 Red, 255 fatal). With Fuel Scoops: skims +0.1 LY every 8 ticks at temp >= 224, or +1.0 LY via [SCOP] at dist <= 65000 / temp >= 140.', 'CT >= 224 passive skim, CT >= 140 [SCOP]'),
  }),
  gp('space.c', 'regenerate_shields', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider'), t('web/components/InfoViews.tsx', 'EquipShipView')], '8-tick shield recharge (+1 base, +2 Extra Energy Unit, +3 Naval Energy Unit); Equip Ship prevents downgrading Naval Unit back to Extra Energy Unit', {
    rule: r('Shield & Energy Recharge', 'Every 8 ticks: if energy > 127, transfers +1 energy each to Front/Aft shields (max 255). Energy recharges +1 (+2 Extra Energy Unit, +3 Naval Energy Unit) per 8 ticks.', '8-tick cycle, +1/+2/+3 energy'),
  }),
  gp('space.c', 'decrease_energy', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('space.c', 'damage_ship', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], 'Matches space.c:408-428 damage_ship (depletes front/aft shields and overflows into energy -> game over; original C has no equipment or cargo loss)', {
    rule: r('Shield & Hull Damage', 'Hits from ahead (z >= 0) drain Front Shield; behind (z < 0) drain Aft Shield. When a shield hits 0, damage spills to Energy and triggers game over at 0.'),
  }),
  gp('space.c', 'make_station_appear', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'GameProvider')], '', {
    rule: r('Station Appearance', 'Approaching within 65792 of a planet spawns its Coriolis (TL <= 9) or Dodec (TL >= 10) station 63000 units planet-side, spinning at rotz = -127.', 'planet.dist < 65792'),
  }),
  gp('space.c', 'check_docking', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'GameProvider')], '', {
    rule: r('Docking Collision', 'Entering station bounds (< 200) while aligned docks immediately; misaligned impact bounces player off, clamps speed <= 2, and deals -15 front shield.'),
  }),
  gp('space.c', 'switch_to_view', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'transform_for_view')], '', { ruleScope: 'helper' }),
  gp('space.c', 'update_universe', 'partial', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'update_universe'), t('web/context/GameContext.tsx', 'GameProvider')], 'Loop ordering differs slightly (AI before/after move_univ_object); station despawn > 57344 now matches', {
    rule: r('Local Space Bubble', 'All active ships, missiles, and stations despawn once they exceed distance 57344 from the player.', 'despawn dist > 57344'),
  }),
  tech('space.c', 'update_scanner', 'Docked Screens', 'Implemented in Dashboard.tsx / SvgDashboard.tsx'),
  tech('space.c', 'update_compass', 'Docked Screens', 'Implemented in Dashboard.tsx / SvgDashboard.tsx'),
  tech('space.c', 'display_speed', 'Docked Screens'),
  tech('space.c', 'display_dial_bar', 'Docked Screens'),
  tech('space.c', 'display_shields', 'Docked Screens'),
  tech('space.c', 'display_altitude', 'Docked Screens'),
  tech('space.c', 'display_cabin_temp', 'Docked Screens'),
  tech('space.c', 'display_laser_temp', 'Docked Screens'),
  tech('space.c', 'display_energy', 'Docked Screens'),
  tech('space.c', 'display_flight_roll', 'Docked Screens'),
  tech('space.c', 'display_flight_climb', 'Docked Screens'),
  tech('space.c', 'display_fuel', 'Docked Screens'),
  tech('space.c', 'display_missiles', 'Docked Screens'),
  tech('space.c', 'update_console', 'Docked Screens'),
  gp('space.c', 'increase_flight_roll', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'increaseRoll')], '', { ruleScope: 'helper' }),
  gp('space.c', 'decrease_flight_roll', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'decreaseRoll')], '', { ruleScope: 'helper' }),
  gp('space.c', 'increase_flight_climb', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'increaseClimb')], '', { ruleScope: 'helper' }),
  gp('space.c', 'decrease_flight_climb', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'decreaseClimb')], '', { ruleScope: 'helper' }),
  gp('space.c', 'start_hyperspace', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'hyperspace'), t('web/utils/space.ts', 'get_hyperspace_start_countdown')], 'Checks !docked, dist>0, fuel>=dist, disengages autopilot, and starts configurable 15-sec / Classic / Instant countdown; pressing [H]/[HYPR]/[ABRT] again cancels cleanly', {
    rule: r('Hyperspace Jump & Abort', 'Press [H] or [HYPR] in any alert Condition when dist > 0 and fuel >= dist to start the Hyperspace Countdown (15 Sec default, Classic ~4.5s, or Instant in F11 Options). Press again or tap [ABRT] to cancel before completion.', 'countdown = 15 (15s) | 4-tick classic | 0 instant'),
  }),
  gp('space.c', 'start_galactic_hyperspace', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'galacticHyperspace'), t('web/utils/space.ts', 'get_hyperspace_start_countdown')], 'Still gated on Condition.GREEN on dashboard button (Ctrl+H works anytime); starts configurable 2-tick countdown (or Instant) and supports abort via second press', {
    rule: r('Galactic Hyperdrive', 'With Galactic Drive fitted and no planet target selected, amber [GLXY] appears in Condition Green (Ctrl+H anytime). Starts a 2-tick countdown (unless Instant) and consumes drive to jump to (0x60, 0x60) next galaxy.', 'countdown = 2'),
  }),
  tech('space.c', 'display_hyper_status', 'Docked Screens', 'Implemented in web/App.tsx MainViewport overlay during active hyperReady countdown'),
  gp('space.c', 'rotate_byte_left', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'rot_byte')], '', { ruleScope: 'helper' }),
  gp('space.c', 'enter_next_galaxy', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'galacticHyperspace')], 'Advances galaxyNumber & seed, jumps to (0x60,0x60), and clears cmdr.legalStatus = 0', {
    rule: r('Galactic Jump Record Wipe', 'Jumping to the next galaxy via Galactic Hyperdrive clears legalStatus back to Clean (0).', 'legalStatus = 0'),
  }),
  gp('space.c', 'enter_witchspace', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'corrupt_witchspace_planet'), t('web/utils/space.ts', 'should_trigger_witchspace'), t('web/utils/space.ts', 'compute_witchspace_safe_fuel'), t('web/context/GameContext.tsx', 'hyperspace'), t('web/components/InfoViews.tsx', 'CommanderStatusView')], 'Triggers on full pitch-up (climb >= MAX_CLIMB) or ~0.78% random roll (> 253); XORs sector b^31, spawns 1-4 Thargoids in dark starless Witchspace, enforces F8/DJMP/ESCP locks & compass suppression, pauses with an optional Interdiction warning modal, and guarantees emergency fuel >= nearest reachable star', {
    newkindIncomplete: 'Original newkind-master.zip deducted fuel before a random misjump without a reachability floor, which could strand the player at 0.0 LY in Witchspace with no Sun to scoop',
    rule: r('Witchspace Misjump & Locks', 'Pitching full up (climb >= 8) on Hyperspace or rolling > 253 (~0.78%) drops you into Witchspace with 1-4 Thargoids. Compass is dead; Sun, Planet, Station, F8 Market, Drive Jump (J), and Escape Pod are unavailable. Emergency fuel always suffices to reach the nearest star.', 'climb >= 8 || rand > 253, fuel >= nearestStar'),
  }),
  gp('space.c', 'complete_hyperspace', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'hyperspace'), t('web/utils/space.ts', 'spawn_hyperspace_universe'), t('web/utils/space.ts', 'compute_witchspace_safe_fuel')], 'Deducts fuel, halves legalStatus (floor(legalStatus/2)), rerolls marketRnd, branches to Witchspace misjump on climb >= MAX_CLIMB or roll > 253, otherwise spawns destination planet & sun', {
    rule: r('Hyperspace Record Decay & Arrival', 'Every hyperspace jump halves your legalStatus (floor(legalStatus / 2)), consumes distance fuel, rerolls local market prices, and checks for Witchspace misjump.', 'legalStatus = floor(legalStatus / 2)'),
  }),
  gp('space.c', 'countdown_hyperspace', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'step_hyperspace_countdown'), t('web/utils/space.ts', 'should_tick_hyperspace_countdown'), t('web/context/GameContext.tsx', 'GameProvider')], 'Runs live 15-sec (20t/count default), Classic (4t/count mask 3), or Instant hyperspace countdown while combat/flight continue; blocks autopilot engagement and evaluates Witchspace pitch-up at completion time', {
    rule: r('Hyperspace Countdown', 'During countdown combat and steering stay live while autopilot is blocked. Standard jump counts 15->0 (Galactic 2->0); mode configurable in F11 Options (15 Sec / Classic / Instant). Witchspace misjump checks flight climb at completion.', 'tick: mode==1 ? sub>=20 : (mcount&3)==0'),
  }),
  gp('space.c', 'jump_warp', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'evaluate_jump_warp'), t('web/utils/space.ts', 'jump_warp'), t('web/context/GameContext.tsx', 'jumpWarp')], 'Matches 57344 ship/station bubble, non-debris filter, 75001 planet/sun lock, min(1024, dist-75000) step, mcount &= 63', {
    rule: r('Drive Jump (J / DJMP)', 'Leaps min(1024, nearest - 75000) forward. Mass-locked if Autopilot, Witchspace, Planet/Sun < 75001, or non-debris ship/station <= 57344. Asteroids, cargo, alloys, rocks, pods & wrecks never mass-lock.', 'planet/sun >= 75001, ship/station > 57344'),
  }),
  gp('space.c', 'launch_player', 'matched', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'launch'), t('web/utils/space.ts', 'spawn_initial_universe')], 'Matches classic flight_roll = -15 initial spin, planet ahead (+65536), station behind, speed 12, Battle mode, and contraband legalStatus penalty', {
    rule: r('Station Launch', 'Launches out the station bay with initial spin roll = -15, Planet at +65536 ahead, spinning station behind, speed 12, Battle mode, full shields, and contraband legal check.', 'speed = 12, roll = -15'),
  }),
  gp('space.c', 'engage_docking_computer', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'toggleAutoPilot')], '', { ruleScope: 'helper' }),

  // --- swat.c (34) ---
  gp('swat.c', 'clear_universe', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'launch'), t('web/context/GameContext.tsx', 'hyperspace')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'add_new_ship', 'partial', 'AI & Station Launches', [t('web/utils/space.ts', 'create_universe_object'), t('web/utils/swat.ts', 'INITIAL_FLAGS'), t('web/utils/swat.ts', 'launch_enemy')], 'Applies INITIAL_FLAGS (FLG_SLOW, FLG_BOLD, FLG_POLICE, FLG_CLOAKED, FLG_INACTIVE, FLG_ANGRY) via create_other_ship & launch_enemy; omits fixed MAX_UNIV_OBJECTS=20 array cap', {
    rule: r('Ship Initial AI Flags', 'Every ship type spawns with classic INITIAL_FLAGS: Shuttles/Transporters (SLOW+PLANET), Vipers (BOLD+POLICE), Fer-de-Lance (POLICE), Pirates (BOLD+ANGRY), Worms (SLOW+ANGRY).'),
  }),
  gp('swat.c', 'check_missiles', 'matched', 'Combat & Weapons', [t('web/utils/swat.ts', 'check_missiles'), t('web/utils/swat.ts', 'explode_object'), t('web/context/GameContext.tsx', 'GameProvider')], 'Standalone check_missiles() clears player lock on target loss and marks tracking missiles FLG_DEAD; GameContext also remaps active missile target indices during universe compaction to prevent target drift', {
    rule: r('Missile Target Loss & Cleanup', 'When a ship explodes or exits the local bubble, check_missiles() disarms your lock (TARGET LOST) and marks any in-flight missiles tracking it as FLG_DEAD. Remaining missiles remap their target index after compaction.'),
  }),
  gp('swat.c', 'remove_ship', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'GameProvider')], '', {
    newkindIncomplete: 'Original C remove_ship zeroes ship_count[] and shifts pointers without clearing stale target locks on non-missile ships',
    ruleScope: 'helper',
  }),
  gp('swat.c', 'add_new_station', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'reset_weapons', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'dock')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'launch_enemy', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'launch_enemy'), t('web/utils/swat.ts', 'INITIAL_FLAGS')], 'Applies INITIAL_FLAGS, spawns along parent rotmat[2] at velocity=32, bravery=113, and applies rotz = Math.trunc(rotz / 2) * 2 so -127 station spin damps to 0 cleanly', {
    rule: r('Station Launch Spin & Exit', 'Ships leaving a Coriolis/Dodec start at velocity 32, bravery 113, along bay axis, and truncate rotz (-127 -> -126) so roll damps cleanly to 0.', 'rotz = trunc(-127/2)*2 = -126'),
  }),
  gp('swat.c', 'launch_loot', 'matched', 'Trade, Cargo & Scooping', [t('web/utils/swat.ts', 'launch_loot'), t('web/utils/swat.ts', 'explode_object'), t('web/data/shipData.ts', 'SHIP_DATA')], 'Uses exact shipdata.c maxLoot table and swat.c:265-287 rand255() < 128 drop gate; asteroids always roll 0-3 rocks', {
    rule: r('Loot & Debris Drops', 'Asteroids burst into 0-3 boulders (roll & 3). Ships drop Alloy/Cargo only when roll < 128, masked by SHIP_DATA[type].maxLoot & 15 (e.g., Cobra3 3, Python 5, Anaconda 7, Viper 0).', 'rock: r&3 | ship: r<128 ? cnt&maxLoot&15 : 0'),
  }),
  gp('swat.c', 'in_target', 'matched', 'Combat & Weapons', [t('web/utils/swat.ts', 'check_target'), t('web/components/InfoViews.tsx', 'OptionsView')], 'Supports exact classic x^2+y^2 <= size (1.0x) via F11 Laser Hitbox toggle alongside Generous (1.4x) default', {
    rule: r('Laser Hitbox Test', 'Tests target cross-section x^2 + y^2 <= size * scale. Toggle in F11 Options (Gameplay & Combat) between Generous (1.4x default) and Classic (exact 1.0x swat.c:in_target).', 'x^2 + y^2 <= size * (1.0 | 1.4)'),
  }),
  gp('swat.c', 'make_angry', 'matched', 'Aggression & Crime', [t('web/utils/swat.ts', 'make_angry'), t('web/context/GameContext.tsx', 'fireLaser'), t('web/context/GameContext.tsx', 'fireMissile')], 'Sets FLG_ANGRY plus rotx=4 and acceleration=2 evasive jolt on ships (> ROCK), ignoring FLG_INACTIVE', {
    rule: r('Provoking Ships & Stations', 'Attacking any active ship (> ROCK) sets FLG_ANGRY with evasive pitch (rotx=4) & thrust (accel=2). Attacking a station turns it hostile.', 'rotx = 4, accel = 2, FLG_ANGRY'),
  }),
  gp('swat.c', 'explode_object', 'matched', 'Combat & Weapons', [t('web/utils/swat.ts', 'explode_object'), t('web/utils/swat.ts', 'calculateKillScoreAward'), t('web/utils/swat.ts', 'didCrossRankMilestone'), t('web/context/GameContext.tsx', 'GameProvider')], 'Awards configurable Combat Kill Pts (+1 default, ships/drones/missiles/asteroids) & Debris Kill Pts (0 default, Cargo/Alloy/Rock/Boulder) with optional +N 3D popup, checks 256-pt RIGHT ON COMMANDER! rank milestones, and sets mission=2 on Constrictor kill', {
    rule: r('Kill Score, Rank Milestones & Bounties', 'Combat kills award Combat Kill Pts (default +1, F11 configurable 0-10); debris defaults to 0. Crossing any 256-pt step alerts RIGHT ON COMMANDER! + rank promotions. Destroying Constrictor advances mission = 2; bounty pays only on FLG_DEAD kills.', 'step = 256, mission = 2 on Constrictor'),
  }),
  gp('swat.c', 'check_target', 'partial', 'Combat & Weapons', [t('web/utils/swat.ts', 'check_target'), t('web/utils/swat.ts', 'evaluateLaserDamage'), t('web/context/GameContext.tsx', 'fireLaser')], 'Enforces Military-Laser-only damage on Constrictor/Cougar shields (non-Military deals 0 + warning; Military deals 1/4); laser triggers on fireLaser press without beam duration countdown', {
    rule: r('Laser Hits & Constrictor Armor', 'Lasers hit centered crosshair targets and split asteroids into boulders. Constrictor/Cougar shields block non-Military lasers (0 dmg + warning) and cut Military Laser hits to 1/4.', 'Non-Mil = 0 dmg, Military = floor(dmg/4)'),
  }),
  gp('swat.c', 'activate_ecm', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'activateECM')], '', {
    rule: r('E.C.M. Missile Jammer', 'Fires for 32 ticks (drains 0.5 energy/tick), destroying all active missiles in space.', '32 ticks, -0.5 energy/tick'),
  }),
  gp('swat.c', 'time_ecm', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'arm_missile', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'targetMissile'), t('web/context/GameContext.tsx', 'lockHostileTarget')], '', {
    rule: r('Missile Targeting', 'Battle [LOCK] / [T] locks nearest or sighted hostile and arms a missile; tap again or [M] to fire. Slide up [LOCK] or tap [TRCK] to track objects safely.'),
  }),
  gp('swat.c', 'unarm_missile', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'unarmMissile')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'fire_missile', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'fireMissile')], '', {
    rule: r('Missile Launch', 'Launches missile forward at max(20, 2x ship speed) homing onto locked target and provoking target via make_angry().', 'vel >= max(20, 2*speed)'),
  }),
  gp('swat.c', 'track_object', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'track_object')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'missile_tactics', 'matched', 'Combat & Weapons', [t('web/utils/swat.ts', 'missile_tactics')], 'Matches homing steering, detonation (< 256 axis box), player ECM destruction, and NPC FLG_HAS_ECM jamming (roll < 16/256)', {
    rule: r('Missile Homing & NPC E.C.M.', 'Homing missiles steer toward targets and detonate inside 256 units, destroying non-station ships. Any ship with FLG_HAS_ECM can trigger ECM (< 16/256 per tick) to destroy homing missiles in flight.', 'detonate < 256, NPC ECM < 16/256'),
  }),
  gp('swat.c', 'launch_shuttle', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'launch_shuttle')], 'Runs when ((un^mcount)&7)==0 at friendly station: 0 shuttles/transporters active and rand255()>=253 (~1.17%/8 ticks); launches with FLG_HAS_ECM | FLG_FLY_TO_PLANET, vel=32, bravery=113', {
    rule: r('Station Shuttle Schedule', 'Friendly stations with 0 shuttles/transporters active check every 8 ticks (rand >= 253, ~1.17%) to launch a Shuttle or Transporter bound for the planet.', '1 per system, rand >= 253 / 8 ticks'),
  }),
  gp('swat.c', 'tactics', 'partial', 'AI & Station Launches', [t('web/utils/swat.ts', 'tactics')], 'Matches 8-tick schedule, FLG_SLOW, FLG_POLICE >= 64 aggro, Hermit/Anaconda/Thargoid/NPC drone & missile bays (< half energy), immediate orphan Tharglet disarm + halving velocity, escape capsule, and planet landing despawn; FLG_FLY_TO_STATION return shuttles unimplemented', {
    newkindIncomplete: 'Original swat.c:658-674 has a brace bug spawning Vipers at friendly stations instead of launch_shuttle(), lacks planet landing despawn (causing NPCs to fly straight through planet), and leaves FLG_FLY_TO_STATION return trips unfinished',
    rule: r('AI Behavior, Drone Bays & Aggro', 'AI runs every 8 ticks; FLG_SLOW skips ~80% turns. Below 50% energy, Thargoids launch Thargons and armed ships fire missiles (unless ECM is active). Killing all Thargoids immediately disarms surviving Thargons into scoopable Alien Items.', 'police >= 64, drones/missiles < 50% HP'),
  }),
  tech('swat.c', 'draw_laser_lines', 'Rendering & Platform Technicals'),
  gp('swat.c', 'fire_laser', 'partial', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'fireLaser')], 'Damage/energy/heat work, but omits original exact heat+8/overheat & per-frame beam hit timing', {
    rule: r('Laser Damage & Overheat', 'Mount lasers deal Pulse 15, Beam 18, Military 23, Mining 28; adds +8 LT and drains 1 energy. Overheats & locks fire at LT >= 242.', 'LT >= 242 overheat'),
  }),
  gp('swat.c', 'cool_laser', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'create_other_ship', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'create_other_ship')], 'Matches swat.c:959-979 (applies INITIAL_FLAGS and always spawns ahead at z=12000)', { ruleScope: 'helper' }),
  gp('swat.c', 'create_thargoid', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'create_thargoid'), t('web/data/shipData.ts', 'SHIP_DATA')], 'Preserves INITIAL_FLAGS (FLG_BOLD) via |= FLG_ANGRY | FLG_HAS_ECM, sets bravery=113, uses authentic Thargoid stats (240 energy, 6 Thargons, 18 laser, 50.0 Cr), and launches a ~75% initial Thargon escort (roll > 64)', {
    newkindIncomplete: 'Original swat.c:1032 used flags = FLG_ANGRY | FLG_HAS_ECM, overwriting INITIAL_FLAGS[SHIP_THARGOID] (FLG_BOLD)',
    rule: r('Thargoid Warships & Escorts', 'Thargoids spawn with 240 energy, ECM, 18 laser damage, 50.0 Cr bounty, up to 6 internal Thargon drones, and a ~75% chance (roll > 64) of launching an immediate escort Thargon.', '240 HP, 50.0 Cr, escort > 64/255'),
  }),
  gp('swat.c', 'create_cougar', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'create_cougar'), t('web/utils/swat.ts', 'INITIAL_FLAGS'), t('web/utils/webgl2/WebGL2Renderer.ts', 'WebGL2Renderer'), t('web/context/GameContext.tsx', 'toggleCloak')], 'Preserves FLG_POLICE | FLG_CLOAKED | FLG_HAS_ECM (fixing C = overwrite & commented-out cloak), sets bravery=121 & velocity=18 with authentic shipdata.c stats (252 HP, 40 vel, 4 missiles, 26 laser), flickers in WebGL2 Solid/Wireframe, hides on scanner & target lock unless firing, ignores Energy Bombs, and awards lootable Cloaking Device ([K] toggle, 0.25 E/tick drain, min E 10)', {
    newkindIncomplete: 'Original swat.c:1009 commented out FLG_CLOAKED and used flags = FLG_HAS_ECM, clobbering INITIAL_FLAGS[SHIP_COUGAR] (FLG_POLICE | FLG_CLOAKED)',
    rule: r('Cloaked Cougar & Cloaking Device', 'Rare deep-space intercept (roll == 136 with (planetZ & 0x3e) == 0). Immune to Energy Bombs and non-Military lasers; hides from scanner/lock unless firing. Destroying it salvages the Cloaking Device ([K] to toggle): hides you from Police & hostile fire at 0.25 E/tick (min E 10).', '252 HP, 26 laser, drain 0.25/tick, min E 10'),
  }),
  gp('swat.c', 'create_trader', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'create_trader'), t('web/utils/swat.ts', 'random_encounter')], 'Extracted standalone create_trader() matching swat.c:1017-1042 (COBRA3..ANACONDA, rotmat[2].z=-1, velocity=(rnd&31)|16, bravery=rnd/2, ECM on odd rnd)', {
    rule: r('Deep-Space Traders', 'Spawns a Cobra Mk III, Python, Boa, or Anaconda heading back along -Z with rotz = r&7, velocity = (r&31)|16, bravery = r/2, and ECM on odd rolls.', 'type = COBRA3 + (r & 3)'),
  }),
  gp('swat.c', 'create_lone_hunter', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'create_lone_hunter')], 'Preserves INITIAL_FLAGS via |= FLG_ANGRY (fixing C = overwrite) and spawns Constrictor at Orarra in Galaxy 2 during Mission 1', {
    newkindIncomplete: 'Original swat.c:1067 did flags = FLG_ANGRY, overwriting INITIAL_FLAGS (such as FLG_POLICE on Fer-de-Lance)',
    rule: r('Lone Hunters & Constrictor Ambush', 'Spawns a hostile Cobra Mk III Lone through Moray Starboat (or the Constrictor at Orarra in Galaxy 2 during Mission 1) with ECM chance (> 200/255).'),
  }),
  gp('swat.c', 'check_for_asteroids', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'check_for_asteroids')], 'Spawns tumbling Asteroids (max 3 active) or rare Rock Hermits (> 253/255) on deep-space roll < 35/256', {
    rule: r('Deep-Space Asteroid Fields', 'When fewer than 3 asteroids exist, a roll < 35/256 spawns a tumbling Asteroid (velocity 8, rotx 16, rotz +-127) or a rare Rock Hermit (> 253/255).', 'roll < 35, maxAsteroids = 3'),
  }),
  gp('swat.c', 'check_for_cops', 'matched', 'Aggression & Crime', [t('web/utils/swat.ts', 'check_for_cops'), t('web/context/GameContext.tsx', 'GameProvider'), t('web/utils/webgl2/shipGeometry.ts', 'POLICE_BEACONS')], 'Preserves FLG_BOLD | FLG_POLICE | FLG_ANGRY (fixing C = overwrite), uses saturated offense sum, flashes red/blue strobes, and penalizes Viper kills (+64 legalStatus, 0 Cr bounty)', {
    newkindIncomplete: 'Original swat.c:1124 did flags = FLG_ANGRY (clobbering INITIAL_FLAGS FLG_BOLD | FLG_POLICE) and bitwise-ORed offense |= legal_status',
    rule: r('GalCop Deep-Space Patrols', 'In deep space, offense = min(255, contraband*2 + legalStatus when no Viper active) rolls against 0-255 to dispatch a flashing red/blue Police Viper. Destroying any Viper adds +64 legalStatus (Fugitive) and pays 0 Cr bounty.', 'roll < min(255, contraband*2 + legalStatus)'),
  }),
  gp('swat.c', 'check_for_others', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'check_for_others'), t('web/utils/swat.ts', 'has_active_hostiles')], 'Weights spawns by planet government (0 Anarchy = 100% down to 7 Corporate State ~4.4%), staggers 1-4 pack ships by 320 units (fixing C overlap), preserves INITIAL_FLAGS via |=, and checks live hostiles instead of sticky in_battle', {
    newkindIncomplete: 'Original swat.c:1173 spawned all 1-4 pack pirates on identical (x, y, z) coordinates causing mid-air collisions, clobbered INITIAL_FLAGS via flags = FLG_ANGRY, and never reset in_battle when enemies died',
    rule: r('Government-Weighted Pirate Packs', 'Anarchy (gov 0) always triggers; safer governments gate by (rnd < 90 && (rnd & 7) >= gov). Triggers Lone Hunter (< 100/255) or a staggered 1-4 ship Sidewinder-Cobra3 Lone pack while no hostiles remain active.', 'gov == 0 || (rnd < 90 && (rnd & 7) >= gov)'),
  }),
  gp('swat.c', 'random_encounter', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'random_encounter')], 'Suppresses encounters in Witchspace, runs deep-space Thargoid/Cougar intercept (roll==136: (planetZ&0x3e)!=0 -> Thargoid, ==0 -> Cougar) + Mission 5 Thargoid ambush (roll>=200), trader (1/8), asteroids, police, and government-weighted pirates', {
    rule: r('Deep-Space Encounters', 'Outside Witchspace, every 256 ticks with no station & < 6 ships: rare deep-space Thargoid or Cloaked Cougar (roll=136), Mission 5 Thargoid ambush (>= 200), 1/8 trader, asteroids/Hermits, GalCop check_for_cops, and pirate packs when unengaged.'),
  }),
  gp('swat.c', 'abandon_ship', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'launchEscapePod')], 'Delegates immediately to launchEscapePod/dock rather than timed abandon sequence', { ruleScope: 'helper' }),
]);

if (Object.keys(PARITY_MANIFEST).length === 0) {
  throw new Error('PARITY_MANIFEST must not be empty');
}
