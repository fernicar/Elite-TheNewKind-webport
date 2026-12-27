# Elite: The New Kind - TINS Specification
<img width="1093" height="614" alt="EliteTNKweb" src="https://github.com/user-attachments/assets/193dd526-e2df-4c57-9177-02ceae60a458" />

## 1. Project Overview

### 1.1 Philosophy
This project adheres to the **There Is No Source (TINS)** paradigm. This document serves as the absolute source of truth for the application "Elite: The New Kind (Web Port)". It is not merely documentation; it is the blueprint from which the software is generated.

The goal is to preserve the exact logic, procedural generation algorithms, and gameplay loop of the original *Elite* (specifically C.J. Pinder's "The New Kind" reverse-engineering of the BBC Micro version), while porting the display and input layers to modern Web technologies (React, TypeScript, Three.js).
Source code forked from fesh0r [newkind](https://github.com/fesh0r/newkind) as guidance for the port.

### 1.2 Demo Video
https://youtu.be/LrxMP_2PgP0

### 1.3 Playable link
https://elite-the-new-kind-web-port.ai.studio/

### 1.4 Architectural Constraints
*   **Platform:** Web Browser (HTML5).
*   **Framework:** React 19+ (Functional Components, Hooks).
*   **Language:** TypeScript (Strict Mode).
*   **Rendering:** 
    *   **Space View:** Three.js (WebGL) for 3D objects (ships, planets, suns).
    *   **Dashboard/UI:** HTML5 Canvas (2D Context) or DOM overlays for retro-pixel accuracy.
*   **State Management:** React Context API (`GameContext`).
*   **Asset Management:** Custom `AssetManager` using IndexedDB for caching binary blobs to ensure offline capability and circumvent browser restrictions on local file access.

---

## 2. Mathematical Primitives

The simulation relies on specific mathematical structures to replicate the 8-bit era physics and procedural generation.

### 2.1 Coordinate System
The universe uses a Right-Handed coordinate system for internal logic, adapted to a Left-Handed system for WebGL rendering where necessary.
*   **X:** Horizontal (Positive = Right).
*   **Y:** Vertical (Positive = Up).
*   **Z:** Depth (Positive = Forward in local space, but distinct in world space).

### 2.2 Vectors & Matrices
All objects in space are positioned and oriented using:
1.  **Location Vector (`Vector3`)**: `{x: number, y: number, z: number}`.
2.  **Rotation Matrix (`Matrix3`)**: An array of 3 Vectors representing the object's local axes:
    *   `rotmat[0]`: Right Vector (Side).
    *   `rotmat[1]`: Up Vector (Roof).
    *   `rotmat[2]`: Forward Vector (Nose).

**Normalization:**
Vectors must be unit vectors for rotation calculations. The `unit_vector` function calculates magnitude `sqrt(x² + y² + z²)` and divides components.

**Dot Product:**
`a · b = ax*bx + ay*by + az*bz`. Used for calculating angles between vectors (e.g., is the ship facing the target?).

### 2.3 Random Number Generation (RNG)
The core of the procedural generation is a specific Pseudo-Random Number Generator (PRNG). It must match the original 6502 implementation to generate the same galaxy.

**Algorithm (`randint`):**
Uses the recursion `IX = 16807 * IX MOD (2^31 - 1)`.
*   Storage: A global mutable integer `rand_seed`.
*   Logic:
    ```typescript
    k1 = floor(seed / 127773);
    seed = 16807 * (seed - k1 * 127773) - k1 * 2836;
    if (seed < 0) seed += 2147483647;
    return seed;
    ```
*   `rand255()`: Returns `randint() & 255`.

---

## 3. The Universe Generator

The galaxy, planets, and trade market are generated procedurally from a seed.

### 3.1 Galaxy Seeds
A `GalaxySeed` is a structure of 6 integers (bytes):
```typescript
interface GalaxySeed {
  a: number; b: number; c: number;
  d: number; e: number; f: number;
}
```
**Initial Seed (Galaxy 1):** `{a: 0x4a, b: 0x5a, c: 0x48, d: 0x02, e: 0x53, f: 0xb7}`.

### 3.2 The "Waggle" Algorithm
To iterate through planets or modify the seed, a specific mutation operation is performed:
1.  `x = seed.a + seed.c`
2.  `y = seed.b + seed.d`
3.  `if (x > 0xFF) y++`
4.  `x &= 0xFF`, `y &= 0xFF`
5.  `seed.a = seed.c`, `seed.b = seed.d`
6.  `seed.c = seed.e`, `seed.d = seed.f`
7.  `x += seed.c`, `y += seed.d`
8.  `if (x > 0xFF) y++`
9.  `if (y > 0xFF) carry_flag = 1; else carry_flag = 0`
10. `x &= 0xFF`, `y &= 0xFF`
11. `seed.e = x`, `seed.f = y`

### 3.3 Galaxy Rotation (Next Galaxy)
To move to the next galaxy (out of 8), each byte of the seed is rotated left 1 bit (8-bit rotate):
`new_byte = ((old_byte << 1) | (old_byte >> 7)) & 0xFF`.

### 3.4 Planet Data Derivation
From a `GalaxySeed`, the following properties of a system are derived:

1.  **Government**: `(seed.c / 8) & 7`
    *   0: Anarchy
    *   1: Feudal
    *   2: Multi-Government
    *   3: Dictatorship
    *   4: Communist
    *   5: Confederacy
    *   6: Democracy
    *   7: Corporate State
2.  **Economy**: `seed.b & 7`
    *   0: Rich Industrial
    *   1: Average Industrial
    *   2: Poor Industrial
    *   3: Mainly Industrial
    *   4: Mainly Agricultural
    *   5: Rich Agricultural
    *   6: Average Agricultural
    *   7: Poor Agricultural
    *   *Correction:* If `government < 2`, then `economy = economy | 2` (Anarchies/Feudal states are never Rich).
3.  **Tech Level**: `(economy ^ 7) + (seed.d & 3) + (government / 2) + (government & 1)`. (Displayed as +1 in UI).
4.  **Population**: `techlevel * 4 + government + economy + 1`. (Displayed in Billions).
5.  **Productivity**: `((economy ^ 7) + 3) * (government + 4) * population * 8`. (Displayed in Million Credits).
6.  **Radius**: `(((seed.f & 15) + 11) * 256) + seed.d`. (Displayed in km).

### 3.5 Planet Name Generation
Names are generated using a lookup string of digraphs:
`"ABOUSEITILETSTONLONUTHNOALLEXEGEZACEBISOUSESARMAINDIREA?ERATENBERALAVETIEDORQUANTEISRION"`

**Algorithm:**
1.  Check `seed.a & 0x40`. If 0, long name (3 pairs). If 1, short name (4 pairs).
2.  Loop `i` from 0 to `size`:
    a. `x = seed.f & 0x1F`.
    b. If `x != 0`:
        i. `x += 12`.
        ii. `x *= 2`.
        iii. Append `DIGRAMS[x]`.
        iv. If `DIGRAMS[x+1] != '?'`, Append `DIGRAMS[x+1]`.
    c. Apply `waggle_galaxy(seed)`.

---

## 4. The Text Engine ("Goat Soup")

Planet descriptions are generated using a recursive grammar system. A master string contains tokens (e.g., `<14>`) which expand into random selections from predefined lists.

### 4.1 The Vocabulary Lists
The index refers to the token number (e.g., `<0>` uses row 0).

| Index | Option 0 | Option 1 | Option 2 | Option 3 | Option 4 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **0** | fabled | notable | well known | famous | noted |
| **1** | very | mildly | most | reasonably | (empty) |
| **2** | ancient | `<20>` | great | vast | pink |
| **3** | `<29> <28>` plantations | mountains | `<27>` | `<19>` forests | oceans |
| **4** | shyness | silliness | mating traditions | loathing of `<5>` | love for `<5>` |
| **5** | food blenders | tourists | poetry | discos | `<13>` |
| **6** | talking tree | crab | bat | lobst | `%R` |
| **7** | beset | plagued | ravaged | cursed | scourged |
| **8** | `<21>` civil war | `<26> <23> <24>`s | a `<26>` disease | `<21>` earthquakes | `<21>` solar activity |
| **9** | its `<2> <3>` | the `%I <23> <24>` | its inhabitants' `<25> <4>` | `<32>` | its `<12> <13>` |
| **10** | juice | brandy | water | brew | gargle blasters |
| **11** | `%R` | `%I <24>` | `%I %R` | `%I <26>` | `<26> %R` |
| **12** | fabulous | exotic | hoopy | unusual | exciting |
| **13** | cuisine | night life | casinos | sit coms | `<32>` |
| **14** | `%H` | The planet `%H` | The world `%H` | This planet | This world |
| **15** | n unremarkable | boring | dull | tedious | revolting |
| **16** | planet | world | place | little planet | dump |
| **17** | wasp | moth | grub | ant | `%R` |
| **18** | poet | arts graduate | yak | snail | slug |
| **19** | tropical | dense | rain | impenetrable | exuberant |
| **20** | funny | wierd | unusual | strange | peculiar |
| **21** | frequent | occasional | unpredictable | dreadful | deadly |
| **22** | `<1> <0>` for `<9>` | `<1> <0>` for `<9>` and `<9>` | `<7>` by `<8>` | `<1> <0>` for `<9>` but `<7>` by `<8>` | a`<15> <16>` |
| **23** | `<26>` | mountain | edible | tree | spotted |
| **24** | `<30>` | `<31>` | `<6>`oid | `<18>` | `<17>` |
| **25** | ancient | exceptional | eccentric | ingrained | `<20>` |
| **26** | killer | deadly | evil | lethal | vicious |
| **27** | parking meters | dust clouds | ice bergs | rock formations | volcanoes |
| **28** | plant | tulip | banana | corn | `%R`weed |
| **29** | `%R` | `%I %R` | `%I <26>` | inhabitant | `%I %R` |
| **30** | shrew | beast | bison | snake | wolf |
| **31** | leopard | cat | monkey | goat | fish |
| **32** | `<11> <10>` | `%I <30> <33>` | its `<12> <31> <33>` | `<34> <35>` | `<11> <10>` |
| **33** | meat | cutlet | steak | burgers | soup |
| **34** | ice | mud | Zero-G | vacuum | `%I` ultra |
| **35** | hockey | cricket | karate | polo | tennis |

### 4.2 Special Tokens
*   `<N>`: Recurse into list N. Select option based on `gen_rnd_number()`.
    *   Selection Logic: `if (rnd >= 0x33) opt++; if (rnd >= 0x66) opt++; ...`
*   `%H`: Insert Planet Name (Capitalized).
*   `%I`: Insert Planet Name + "ian" (e.g., "Laveian").
*   `%R`: Generate a random digraph string (Random alien name).

### 4.3 Inhabitants Description
Separate from the main description string.
*   Format: `(Human Colonial)` OR `([Size] [Color] [Type]s)`
*   Attributes derived from seed bytes `f` and `d`:
    *   **Size:** Large, Fierce, Small.
    *   **Color:** Green, Red, Yellow, Blue, Black, Harmless.
    *   **Type:** Slimy, Bug-Eyed, Horned, Bony, Fat, Furry + Rodent, Frog, Lizard, Lobster, Bird, Humanoid, Feline, Insect.

---

## 5. Economy and Trade

The market consists of 17 fixed commodities. Prices fluctuate based on the planet's economy and a random factor generated upon hyperspace.

### 5.1 Commodities Table

| ID | Name | Base Price (0.1 Cr) | Eco Adjust | Base Qty | Mask | Units |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 0 | Food | 19 | -2 | 6 | 0x01 | t |
| 1 | Textiles | 20 | -1 | 10 | 0x03 | t |
| 2 | Radioactives | 65 | -3 | 2 | 0x07 | t |
| 3 | Slaves | 40 | -5 | 226 | 0x1F | t |
| 4 | Liquor/Wines | 83 | -5 | 251 | 0x0F | t |
| 5 | Luxuries | 196 | 8 | 54 | 0x03 | t |
| 6 | Narcotics | 235 | 29 | 8 | 0x78 | t |
| 7 | Computers | 154 | 14 | 56 | 0x03 | t |
| 8 | Machinery | 117 | 6 | 40 | 0x07 | t |
| 9 | Alloys | 78 | 1 | 17 | 0x1F | t |
| 10 | Firearms | 124 | 13 | 29 | 0x07 | t |
| 11 | Furs | 176 | -9 | 220 | 0x3F | t |
| 12 | Minerals | 32 | -1 | 53 | 0x03 | t |
| 13 | Gold | 97 | -1 | 66 | 0x07 | kg |
| 14 | Platinum | 171 | -2 | 55 | 0x1F | kg |
| 15 | Gem-Stones | 45 | -1 | 250 | 0x0F | g |
| 16 | Alien Items | 53 | 15 | 192 | 0x07 | t |

*Note: Alien Items are never available for purchase by the player, only sale.*

### 5.2 Pricing Algorithm
For each item `i`:
1.  `price = BasePrice + (MarketRnd & Mask) + (Economy * EcoAdjust)`
2.  `price = price & 0xFF`
3.  `DisplayPrice = price * 4` (in tenths of credits).

### 5.3 Quantity Algorithm
1.  `quant = BaseQty + (MarketRnd & Mask) - (Economy * EcoAdjust)`
2.  `quant = quant & 0xFF`
3.  If `quant > 127` -> `quant = 0` (Clamping negative values wrapped in 8-bit).
4.  `quant = quant & 63`.

---

## 6. Ship Specifications

The universe is populated by specific ship types, each with defined combat stats, bounties, and behavior flags.

### 6.1 Flags
*   `FLG_DEAD` (1): Object is destroyed.
*   `FLG_REMOVE` (2): Object should be deleted from memory.
*   `FLG_EXPLOSION` (4): Object is currently exploding.
*   `FLG_ANGRY` (8): Object is hostile to the player.
*   `FLG_FIRING` (16): Object is firing lasers.
*   `FLG_HAS_ECM` (32): Object has Electronic Counter Measures.
*   `FLG_HOSTILE` (64): Radar blip color (Yellow).
*   `FLG_CLOAKED` (128): Invisible to radar.
*   `FLG_FLY_TO_PLANET` (256): AI behavior.
*   `FLG_FLY_TO_STATION` (512): AI behavior.
*   `FLG_INACTIVE` (1024): Dormant.
*   `FLG_SLOW` (2048): Moves slowly.
*   `FLG_BOLD` (4096): Aggressive tactics.
*   `FLG_POLICE` (8192): Police Vipers.

### 6.2 Ship Stats Table

| Type | Name | Size | Bounty | Energy | Velocity | Missiles | Laser | Bravery |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Missile | 20 | 0 | 2 | 32 | 0 | 0 | 0 |
| 2 | Coriolis | 200 | 0 | 100 | 0 | 0 | 0 | 0 |
| 3 | Escape Cap | 30 | 0 | 1 | 1 | 0 | 0 | 0 |
| 4 | Alloy | 20 | 0 | 1 | 0 | 0 | 0 | 0 |
| 5 | Cargo | 20 | 0 | 1 | 0 | 0 | 0 | 0 |
| 6 | Boulder | 30 | 0 | 10 | 0 | 0 | 0 | 0 |
| 7 | Asteroid | 80 | 0 | 10 | 0 | 0 | 0 | 0 |
| 8 | Rock | 20 | 0 | 1 | 0 | 0 | 0 | 0 |
| 9 | Shuttle | 40 | 0 | 15 | 6 | 0 | 0 | 0 |
| 10 | Transporter | 100 | 0 | 35 | 3 | 0 | 0 | 0 |
| 11 | Cobra Mk3 | 60 | 100 | 50 | 16 | 4 | 15 | 50 |
| 12 | Python | 70 | 250 | 75 | 10 | 2 | 20 | 60 |
| 13 | Boa | 80 | 300 | 85 | 8 | 2 | 25 | 70 |
| 14 | Anaconda | 110 | 500 | 120 | 6 | 4 | 40 | 90 |
| 15 | Hermit | 90 | 50 | 100 | 0 | 0 | 0 | 0 |
| 16 | Viper | 40 | 50 | 40 | 24 | 1 | 15 | 80 |
| 17 | Sidewinder | 35 | 60 | 35 | 15 | 0 | 15 | 40 |
| 18 | Mamba | 40 | 70 | 45 | 20 | 1 | 15 | 65 |
| 19 | Krait | 40 | 80 | 35 | 18 | 1 | 15 | 50 |
| 20 | Adder | 35 | 40 | 25 | 14 | 1 | 10 | 40 |
| 21 | Gecko | 40 | 50 | 35 | 16 | 0 | 15 | 45 |
| 22 | Cobra Mk1 | 50 | 75 | 45 | 14 | 1 | 15 | 55 |
| 23 | Worm | 40 | 10 | 20 | 10 | 0 | 10 | 20 |
| 24 | Cobra3 (L) | 60 | 150 | 60 | 16 | 4 | 20 | 85 |
| 25 | Asp Mk2 | 50 | 200 | 60 | 18 | 2 | 15 | 80 |
| 26 | Python (L) | 70 | 350 | 85 | 10 | 2 | 25 | 85 |
| 27 | Fer-de-Lance| 55 | 250 | 70 | 20 | 4 | 35 | 95 |
| 28 | Moray | 45 | 70 | 45 | 12 | 0 | 10 | 40 |
| 29 | Thargoid | 70 | 500 | 100 | 12 | 0 | 30 | 100 |
| 30 | Thargon | 20 | 100 | 20 | 20 | 0 | 10 | 100 |
| 31 | Constrictor | 50 | 1000 | 150 | 22 | 4 | 50 | 120 |
| 32 | Cougar | 60 | 800 | 120 | 20 | 3 | 45 | 110 |
| 33 | Dodo Station| 250 | 0 | 100 | 0 | 0 | 0 | 0 |

---

## 7. Flight Dynamics & Physics

### 7.1 Movement Update Loop
The game loop runs via `requestAnimationFrame`. For each active object:
1.  **Velocity Update**: If `acceleration != 0`, modify `velocity`. Clamp to ship's max speed.
2.  **Position Update**:
    *   Calculate `speed` scalar (usually `velocity * 1.5`).
    *   Move object along its Forward vector (`rotmat[2]`):
        *   `x += rotmat[2].x * speed`
        *   `y += rotmat[2].y * speed`
        *   `z += rotmat[2].z * speed`
3.  **Relative Player Movement**:
    *   The player is conceptually at (0,0,0) and stationary.
    *   All universe objects are moved relative to the player based on the player's inputs (`roll`, `climb`, `speed`).
    *   **Translation**: `z -= player_speed`.
    *   **Rotation**: Rotate the object's position vector around the Z-axis (Roll) and X-axis (Climb/Pitch).
    *   **Orientation**: Rotate the object's `rotmat` vectors by the same alpha/beta angles.

### 7.2 AI Tactics
Ships run `tactics()` logic periodically (staggered by index bits to distribute load).
*   **Station**: Launches Vipers if `FLG_ANGRY`. Randomly launches Shuttles/Transporters.
*   **Hostiles**:
    *   Face the player.
    *   If `distance < 8192` and `angle < threshold`, fire lasers.
    *   If damaged, may launch Escape Capsule or release cargo.
*   **Missiles**: Track target. If `distance < 256`, explode and deal damage. ECM destroys them.

### 7.3 Equipment
*   **Fuel**: Max 7.0 LY (70 units).
*   **Missiles**: Max 4.
*   **Cargo**: Max 20t (35t with Large Bay).
*   **Lasers**: Pulse (Damage 15), Beam (Damage ~20), Military (Damage ~35), Mining (Damage ~10).
*   **Shields**: Front/Aft (0-255). Recharge rate depends on Energy Unit.
*   **Energy**: Hull integrity + battery (0-255). Depletes if shields are 0. Game Over if Energy <= 0.

---

## 8. User Interface & Screens

The UI is divided into the **Viewport** (Top) and the **Dashboard** (Bottom).

### 8.1 Dashboard Layout
The dashboard must mimic the original sprite-based HUD using Canvas primitives.
*   **Scanner (Center)**: 3D Radar.
    *   Oval background.
    *   Objects rendered as "lollipops" (stick to ground plane).
    *   Colors: Green (Station), Red (Missile), Yellow (Hostile), White (Neutral).
*   **Compass (Top-Left of Scanner)**: Dot indicating Station/Planet direction relative to nose.
    *   Green: Object is in front.
    *   Red: Object is behind.
*   **Speed Bar (Left Vertical)**.
*   **Roll/Climb Bars (Center Horizontal)**.
*   **Shields (Left Lower)**: Front and Aft bars.
*   **Energy (Right Vertical Blocks)**: 4 banks of energy.
*   **Fuel/Temp/Alt**: Horizontal bars.
*   **Indicators**: Light bulbs for `S` (Safe Zone), `E` (ECM), Missile Status (Red/Yellow/Green indicators).

### 8.2 Views (F-Keys)
*   **F1 (Front)**: Main flight view. Laser sights enabled.
*   **F2 (Rear) / F3 (Left) / F4 (Right)**: Camera rotations. Stars rotate accordingly.
*   **F5 (Galactic Chart)**:
    *   Displays current galaxy seed cloud (256 stars).
    *   Crosshair cursor.
    *   Fuel circle (Green range ring).
*   **F6 (Short Range Chart)**:
    *   Zoomed in view of local stars.
    *   Stars show names.
*   **F7 (Data)**: Planet description (Government, Economy, Tech, Bio).
*   **F8 (Market)**: Trading interface.
*   **F9 (Status)**: Commander details (Rating, Kills, Equipment).
*   **F10 (Inventory)**: Cargo hold contents.
*   **F11 (Options)**: Save/Load/Settings.

---

## 9. Technical Implementation Details

### 9.1 React Context (`GameContext`)
Acts as the central state store.
*   `universe`: A `useRef` holding the array of `UniverseObject`. Mutable for performance (60fps loop).
*   `flightState`: React state for UI updates (Speed, Shields, Energy).
*   `commander`: React state for persistent player data.
*   `screen`: Enum determining current active component.

### 9.2 Asset Management
To handle legacy assets (`.bmp`, `.wav`) converted to `.png`/`.mp3`:
1.  **Storage**: IndexedDB (`EliteNewKindAssets`).
2.  **Loading**: On app init, try to load from IDB. If fail, `fetch` from `/assets/`, store in IDB, then load.
3.  **Access**: `assetManager.getSrc(KEY)` returns a Blob URL.

### 9.3 Three.js Integration
*   **Scene**: Global scene for the 3D viewport.
*   **Renderer**: WebGLRenderer with transparent background (stars are handled separately or as a background layer).
*   **Meshes**: Procedural geometry approximating the original wireframes.
    *   *Cobra/Viper/etc*: `ConeGeometry` or custom `BufferGeometry` based on `shipdata.ts` vertices.
    *   *Station*: `DodecahedronGeometry` / `IcosahedronGeometry`.
    *   *Planet*: `SphereGeometry` with wireframe material.

### 9.4 Missions
Hardcoded triggers in `checkMissionBrief`:
1.  **Constrictor**: Score >= 256, Galaxy 0/1.
2.  **Thargoid Plans**: Score >= 1280, Galaxy 2.
3.  **Reward**: Equipment or Credits.

### 9.5 Saving
*   Target: IndexedDB (`EliteNewKindDB`).
*   Format: JSON serialization of `Commander` object and `GalaxySeed`.

---

## 10. Development Roadmap

1.  **Visual Fidelity**: Replace placeholder Three.js primitives with exact vertex-mapped meshes from the C source (`shipface.c`).
2.  **Combat**: Implement precise laser raycasting and collision detection (bounding boxes).
3.  **Audio**: Complete the sound mapping for all events (ECMs, Hyperspace w/ samples).
4.  **Galactic Drive**: Implement the galaxy seed rotation logic to allow travel between 8 galaxies.

---

*This document is the definitive specification for Elite: The New Kind (Web Port). All code changes must align with the logic described herein.*
