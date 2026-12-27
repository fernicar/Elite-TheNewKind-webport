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
  gp('alg_main.c', 'set_commander_name', 'missing', 'Commander & Progression', [], 'Commander name cannot currently be renamed in-game during save flow'),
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
  gp('planet.c', 'find_planet_number', 'partial', 'Planets & Galaxy', [t('web/utils/planet.ts', 'find_planet')], 'find_planet resolves seed; explicit 0-255 index lookup helper omitted', { ruleScope: 'helper' }),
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
  gp('trade.c', 'carrying_contraband', 'missing', 'Aggression & Crime', [], 'Contraband check (Slaves/Narcotics/Firearms -> adds to cmdr.legalStatus on launch_player & increases police spawns) is NOT implemented', {
    newkindIncomplete: 'Original newkind-master.zip only penalizes carrying contraband on launch without customs scan dialog or confiscation',
  }),
  gp('trade.c', 'total_cargo', 'matched', 'Trade, Cargo & Scooping', [t('web/utils/swat.ts', 'scoop_item'), t('web/context/GameContext.tsx', 'buyGood')], '', {
    rule: r('Cargo Hold Limits', 'Standard hold fits 20t (35t with Large Cargo Bay). Gold (kg), Platinum (kg), and Gem-Stones (g) do not occupy tonnage slots.', 'cargoCapacity = 20t | 35t'),
  }),
  gp('trade.c', 'scoop_item', 'partial', 'Trade, Cargo & Scooping', [t('web/utils/swat.ts', 'scoop_item'), t('web/utils/swat.ts', 'evaluate_fuel_scoop')], 'Includes collision scooping (y < 20) + [SCOP] educational button flow; diverges from C ship_count[] decrement', {
    rule: r('Fuel Scoop & Cargo Capture', 'With Fuel Scoops fitted and hold space: captures Cargo (random 0-7), Alloys, Minerals (Rock), or Slaves (Escape Pod) when under belly (y < 20) or on [SCOP] within range 650. [SCOP] warns step-by-step instead of crashing.', 'range <= 650, y < 20'),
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
  gp('docked.c', 'display_commander_status', 'matched', 'Docked Screens', [t('web/components/InfoViews.tsx', 'CommanderStatusView')], '', { ruleScope: 'helper' }),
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
  gp('missions.c', 'mission_planet_desc', 'missing', 'Missions', [], 'Dynamic mission override descriptions for Constrictor/Thargoid targets (e.g. Xeer/Arexe/Usleron rumors) are not wired into PlanetDataView'),
  gp('missions.c', 'constrictor_mission_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'constrictor_mission_debrief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/context/GameContext.tsx', 'acceptMission')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'thargoid_mission_first_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'thargoid_mission_second_brief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'thargoid_mission_debrief', 'matched', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/context/GameContext.tsx', 'acceptMission')], '', { ruleScope: 'helper' }),
  gp('missions.c', 'check_mission_brief', 'partial', 'Missions', [t('web/utils/missions.ts', 'checkMissionBrief'), t('web/context/GameContext.tsx', 'dock')], 'Trigger checks score & galaxy, EXCEPT Constrictor destruction never advances commander.mission=2 in swat.ts/GameContext!', {
    rule: r('Special Naval Missions', 'Mission 1 (Constrictor) offers in Galaxy 1 at score >= 256; Mission 2 (Thargoid Plans) in Galaxy 3 at score >= 1280 (awards Energy Unit).', 'm1 >= 256 (G1), m2 >= 1280 (G3)'),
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
  gp('space.c', 'dock_player', 'partial', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'dock')], 'Resets ship state & plays break pattern; omits instant auto-clearance of legalStatus decay per trip', {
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
  gp('space.c', 'regenerate_shields', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', {
    rule: r('Shield & Energy Recharge', 'Every 8 ticks: if energy > 127, transfers +1 energy each to Front/Aft shields (max 255). Energy recharges +1 (+2 with Extra Energy Unit) per 8 ticks.', '8-tick cycle, E > 127'),
  }),
  gp('space.c', 'decrease_energy', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('space.c', 'damage_ship', 'partial', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], 'Applies shield/energy damage, but omits equipment damage or cargo loss on unshielded hits', {
    rule: r('Shield & Hull Damage', 'Hits from ahead (z >= 0) drain Front Shield; behind (z < 0) drain Aft Shield. When a shield hits 0, damage spills to Energy at 50% rate.'),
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
  gp('space.c', 'start_hyperspace', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'hyperspace')], 'Checks !docked, dist>0, fuel>=dist and disengages autopilot in any condition; executes immediately with break pattern instead of 15-tick flight countdown', {
    rule: r('Hyperspace Jump', 'Press [H] or [HYPR] in any alert Condition when a target planet is selected (dist > 0) and fuel >= dist. Pressing when blocked shows exact reason/fuel needed.'),
  }),
  gp('space.c', 'start_galactic_hyperspace', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'galacticHyperspace')], 'Still gated on Condition.GREEN on dashboard button (Ctrl+H works anytime); skips 2-tick countdown', {
    rule: r('Galactic Hyperdrive', 'With Galactic Drive fitted and no planet target selected, amber [GAL] appears in Condition Green (Ctrl+H anytime). Consumes drive to jump to (0x60, 0x60) next galaxy.'),
  }),
  tech('space.c', 'display_hyper_status', 'Docked Screens', 'Skipped because hyperspace executes immediately on activation'),
  gp('space.c', 'rotate_byte_left', 'matched', 'Planets & Galaxy', [t('web/utils/planet.ts', 'rot_byte')], '', { ruleScope: 'helper' }),
  gp('space.c', 'enter_next_galaxy', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'galacticHyperspace')], 'Advances galaxyNumber & seed and jumps to (0x60,0x60), but does NOT clear cmdr.legalStatus to 0 like original C!'),
  gp('space.c', 'enter_witchspace', 'missing', 'Flight, Jump & Hyperspace', [], 'Random ~0.78% misjump or pitching up during hyperspace countdown dropping player into Witchspace with 1-4 Thargoids is NOT implemented'),
  gp('space.c', 'complete_hyperspace', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'hyperspace'), t('web/utils/space.ts', 'spawn_hyperspace_universe')], 'Halving legalStatus on hyperspace jump (cmdr.legal_status /= 2) and witchspace misjump are NOT implemented'),
  gp('space.c', 'countdown_hyperspace', 'missing', 'Flight, Jump & Hyperspace', [], '15-second in-flight hyperspace countdown while combat continues is omitted (jumps immediately)'),
  gp('space.c', 'jump_warp', 'matched', 'Flight, Jump & Hyperspace', [t('web/utils/space.ts', 'evaluate_jump_warp'), t('web/utils/space.ts', 'jump_warp'), t('web/context/GameContext.tsx', 'jumpWarp')], 'Matches 57344 ship/station bubble, non-debris filter, 75001 planet/sun lock, min(1024, dist-75000) step, mcount &= 63', {
    rule: r('Drive Jump (J / DJMP)', 'Leaps min(1024, nearest - 75000) forward. Mass-locked if Autopilot, Witchspace, Planet/Sun < 75001, or non-debris ship/station <= 57344. Asteroids, cargo, alloys, rocks, pods & wrecks never mass-lock.', 'planet/sun >= 75001, ship/station > 57344'),
  }),
  gp('space.c', 'launch_player', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'launch'), t('web/utils/space.ts', 'spawn_initial_universe')], 'Spawns planet ahead (+65536) and station behind (-320); omits flight_roll=-15 initial spin and cmdr.legal_status |= carrying_contraband()', {
    rule: r('Station Launch', 'Launches out the station bay with Planet at +65536 ahead, spinning station -320 behind, speed 12, Battle mode, and full shields.'),
  }),
  gp('space.c', 'engage_docking_computer', 'matched', 'Docking & Autopilot', [t('web/context/GameContext.tsx', 'toggleAutoPilot')], '', { ruleScope: 'helper' }),

  // --- swat.c (34) ---
  gp('swat.c', 'clear_universe', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'launch'), t('web/context/GameContext.tsx', 'hyperspace')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'add_new_ship', 'partial', 'AI & Station Launches', [t('web/utils/space.ts', 'create_universe_object'), t('web/utils/swat.ts', 'INITIAL_FLAGS'), t('web/utils/swat.ts', 'launch_enemy')], 'Applies INITIAL_FLAGS (FLG_SLOW, FLG_BOLD, FLG_POLICE, FLG_CLOAKED, FLG_INACTIVE, FLG_ANGRY) via create_other_ship & launch_enemy; omits fixed MAX_UNIV_OBJECTS=20 array cap', {
    rule: r('Ship Initial AI Flags', 'Every ship type spawns with classic INITIAL_FLAGS: Shuttles/Transporters (SLOW+PLANET), Vipers (BOLD+POLICE), Fer-de-Lance (POLICE), Pirates (BOLD+ANGRY), Worms (SLOW+ANGRY).'),
  }),
  gp('swat.c', 'check_missiles', 'missing', 'Combat & Weapons', [], 'Missile detonation / disarming cleanup helper when target explodes or leaves universe is not ported as a standalone check'),
  gp('swat.c', 'remove_ship', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'GameProvider')], '', {
    newkindIncomplete: 'Original C remove_ship zeroes ship_count[] and shifts pointers without clearing stale target locks on non-missile ships',
    ruleScope: 'helper',
  }),
  gp('swat.c', 'add_new_station', 'matched', 'AI & Station Launches', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'reset_weapons', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'dock')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'launch_enemy', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'launch_enemy'), t('web/utils/swat.ts', 'INITIAL_FLAGS')], 'Applies INITIAL_FLAGS, spawns along parent rotmat[2] at velocity=32, bravery=113, and applies rotz = Math.trunc(rotz / 2) * 2 so -127 station spin damps to 0 cleanly', {
    rule: r('Station Launch Spin & Exit', 'Ships leaving a Coriolis/Dodec start at velocity 32, bravery 113, along bay axis, and truncate rotz (-127 -> -126) so roll damps cleanly to 0.', 'rotz = trunc(-127/2)*2 = -126'),
  }),
  gp('swat.c', 'launch_loot', 'partial', 'Trade, Cargo & Scooping', [t('web/utils/swat.ts', 'explode_object')], 'Spawns random 0-3 Cargo/Alloy/Rock on explosion, but ignores SHIP_DATA max_loot table and original rand255() >= 128 check'),
  gp('swat.c', 'in_target', 'partial', 'Combat & Weapons', [t('web/utils/swat.ts', 'check_target')], 'Uses x^2+y^2 <= size*1.4 across active view (40% more generous than original x^2+y^2 <= size)'),
  gp('swat.c', 'make_angry', 'matched', 'Aggression & Crime', [t('web/utils/swat.ts', 'make_angry'), t('web/context/GameContext.tsx', 'fireLaser'), t('web/context/GameContext.tsx', 'fireMissile')], 'Sets FLG_ANGRY plus rotx=4 and acceleration=2 evasive jolt on ships (> ROCK), ignoring FLG_INACTIVE', {
    rule: r('Provoking Ships & Stations', 'Attacking any active ship (> ROCK) sets FLG_ANGRY with evasive pitch (rotx=4) & thrust (accel=2). Attacking a station turns it hostile.', 'rotx = 4, accel = 2, FLG_ANGRY'),
  }),
  gp('swat.c', 'explode_object', 'partial', 'Combat & Weapons', [t('web/utils/swat.ts', 'explode_object')], 'Plays explode & spawns loot, but increments score without Right On Commander milestone check every 256 pts and never sets cmdr.mission=2 on CONSTRICTOR kill', {
    rule: r('Combat Bounties & Salvage', 'Bounty credits pay out ONLY on kills with FLG_DEAD (never on landed shuttles or scooped cargo). Exploding ships drop 0-3 Cargo/Alloys; Asteroids drop 0-3 Rocks.'),
  }),
  gp('swat.c', 'check_target', 'partial', 'Combat & Weapons', [t('web/utils/swat.ts', 'check_target'), t('web/context/GameContext.tsx', 'fireLaser')], 'Laser hit triggers on fireLaser press (missing beam duration / weapon heat shutdown threshold at 242 and asteroid rock spawning flags)'),
  gp('swat.c', 'activate_ecm', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'activateECM')], '', {
    rule: r('E.C.M. Missile Jammer', 'Fires for 32 ticks (drains 0.5 energy/tick), destroying all active missiles in space.', '32 ticks, -0.5 energy/tick'),
  }),
  gp('swat.c', 'time_ecm', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'arm_missile', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'targetMissile'), t('web/context/GameContext.tsx', 'lockHostileTarget')], '', {
    rule: r('Missile Targeting', 'Battle [LCK] / [T] locks nearest or sighted hostile and arms a missile; tap again or [M] to fire. Slide up [LCK] or tap [TRK] to cycle non-hostiles safely.'),
  }),
  gp('swat.c', 'unarm_missile', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'unarmMissile')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'fire_missile', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'fireMissile')], '', {
    rule: r('Missile Launch', 'Launches missile forward at max(20, 2x ship speed) homing onto locked target and provoking target via make_angry().', 'vel >= max(20, 2*speed)'),
  }),
  gp('swat.c', 'track_object', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'track_object')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'missile_tactics', 'partial', 'Combat & Weapons', [t('web/utils/swat.ts', 'missile_tactics')], 'Matches homing & ECM destruction; lacks NPC ship ECM firing (FLG_HAS_ECM) against player missiles', {
    rule: r('Missile Homing & Detonation', 'Homing missiles steer toward target each tick and detonate on impact (< 256 axis box), destroying non-station targets. Destroyed immediately by active E.C.M.'),
  }),
  gp('swat.c', 'launch_shuttle', 'matched', 'AI & Station Launches', [t('web/utils/swat.ts', 'launch_shuttle')], 'Runs when ((un^mcount)&7)==0 at friendly station: 0 shuttles/transporters active and rand255()>=253 (~1.17%/8 ticks); launches with FLG_HAS_ECM | FLG_FLY_TO_PLANET, vel=32, bravery=113', {
    rule: r('Station Shuttle Schedule', 'Friendly stations with 0 shuttles/transporters active check every 8 ticks (rand >= 253, ~1.17%) to launch a Shuttle or Transporter bound for the planet.', '1 per system, rand >= 253 / 8 ticks'),
  }),
  gp('swat.c', 'tactics', 'partial', 'AI & Station Launches', [t('web/utils/swat.ts', 'tactics')], 'Matches 8-tick schedule, FLG_SLOW, FLG_POLICE >= 64 aggro, Hermit/Anaconda launches, Tharglet idle, escape capsule, and planet landing despawn (FLG_REMOVE); FLG_FLY_TO_STATION return shuttles unimplemented', {
    newkindIncomplete: 'Original swat.c:658-674 has a brace bug spawning Vipers at friendly stations instead of launch_shuttle(), lacks planet landing despawn (causing NPCs to fly straight through planet), and leaves FLG_FLY_TO_STATION return trips unfinished',
    rule: r('AI Behavior & Police Aggro', 'AI runs every 8 ticks/slot; FLG_SLOW skips ~80% turns (rand > 50). Police turn ANGRY at legalStatus >= 64. Angry stations launch up to 4 Vipers (rand >= 240). Shuttles land cleanly at <= 25500 of planet.', 'police aggro >= 64, maxVipers = 4, land <= 25500'),
  }),
  tech('swat.c', 'draw_laser_lines', 'Rendering & Platform Technicals'),
  gp('swat.c', 'fire_laser', 'partial', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'fireLaser')], 'Damage/energy/heat work, but omits original exact heat+8/overheat & per-frame beam hit timing', {
    rule: r('Laser Damage & Overheat', 'Mount lasers deal Pulse 15, Beam 18, Military 23, Mining 28; adds +8 LT and drains 1 energy. Overheats & locks fire at LT >= 242.', 'LT >= 242 overheat'),
  }),
  gp('swat.c', 'cool_laser', 'matched', 'Combat & Weapons', [t('web/context/GameContext.tsx', 'GameProvider')], '', { ruleScope: 'helper' }),
  gp('swat.c', 'create_other_ship', 'partial', 'AI & Station Launches', [t('web/utils/swat.ts', 'create_other_ship')], 'Applies INITIAL_FLAGS; always spawns ahead at z=12000 instead of conditional front/behind spawn'),
  gp('swat.c', 'create_thargoid', 'missing', 'AI & Station Launches', [], 'Dedicated Thargoid + Tharglet formation spawning (and spawning Tharglets in tactics) is NOT implemented (only debug spawn exists)'),
  gp('swat.c', 'create_cougar', 'missing', 'AI & Station Launches', [], 'Cloaked Cougar rare encounter (FLG_POLICE | FLG_CLOAKED, drops Cloaking Device) is NOT implemented', {
    newkindIncomplete: 'Original swat.c:1079 leaves Cougar cloaking/activation unfinished and partially commented out',
  }),
  gp('swat.c', 'create_trader', 'partial', 'AI & Station Launches', [t('web/utils/swat.ts', 'random_encounter')], 'Simplified trader spawn inside random_encounter without FLG_FLY_TO_STATION return route'),
  gp('swat.c', 'create_lone_hunter', 'missing', 'AI & Station Launches', [], 'Lone hunter pirate/bounty hunter ambush spawn (outside government pack) is NOT implemented'),
  gp('swat.c', 'check_for_asteroids', 'missing', 'AI & Station Launches', [], 'Periodic ambient asteroid/boulder field generation is NOT implemented'),
  gp('swat.c', 'check_for_cops', 'missing', 'Aggression & Crime', [], 'Government/legal_status-based Viper police interception (launching FLG_ANGRY Vipers when Offender/Fugitive!) is NOT implemented'),
  gp('swat.c', 'check_for_others', 'partial', 'AI & Station Launches', [t('web/utils/swat.ts', 'random_encounter')], 'Ignores system government danger level (Anarchy vs Corporate State pirate pack count) and Constrictor mission encounter'),
  gp('swat.c', 'random_encounter', 'partial', 'AI & Station Launches', [t('web/utils/swat.ts', 'random_encounter')], 'Replaces C check_for_cops/others/asteroids with flat trader (1/8) or pirate (28/256) roll only when station absent & mcount==0', {
    rule: r('Deep-Space Encounters', 'Every 256 ticks with no station active and < 6 ships: 1/8 chance trader (Cobra3-Python) or ~11% (28/256) chance hostile pirate (Sidewinder-Cobra3 Lone).'),
  }),
  gp('swat.c', 'abandon_ship', 'partial', 'Flight, Jump & Hyperspace', [t('web/context/GameContext.tsx', 'launchEscapePod')], 'Delegates immediately to launchEscapePod/dock rather than timed abandon sequence', { ruleScope: 'helper' }),
]);

if (Object.keys(PARITY_MANIFEST).length === 0) {
  throw new Error('PARITY_MANIFEST must not be empty');
}
