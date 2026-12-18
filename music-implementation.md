
# Audio & Music Implementation Architecture

This document details the technical implementation of the audio system in **Elite: The New Kind (Web Port)**. The system is designed to replicate the 8-bit era soundscape while navigating modern browser security constraints and network reliability issues.

## 1. Overview

The audio system is split into two distinct subsystems:
1.  **Procedural SFX:** Uses the native Web Audio API (`OscillatorNode`, `GainNode`, `AudioBuffer`) to generate retro sound effects (lasers, explosions, UI beeps) in real-time. This requires no external assets or libraries.
2.  **MIDI Music:** Uses a software synthesizer to play standard MIDI files (`.mid`) for the iconic "Elite Theme" and "Blue Danube".

## 2. The MIDI Engine: WebAudioTinySynth

To play MIDI files in the browser without relying on the OS's varying MIDI capabilities, we use **WebAudioTinySynth**.

*   **Library:** `webaudio-tinysynth`
*   **Role:** Acts as a lightweight, General MIDI (GM) compatible software synthesizer.
*   **Performance:** Configured to use a lower quality setting (`quality: 0`) and limited polyphony (`voices: 16`) to ensure high performance on the main thread alongside the 3D rendering loop.

### 2.1 Robust Loading Strategy (Multi-CDN Fallback)

To prevent the "White Screen of Death" or missing audio due to CDN outages or Content Security Policies (CSP), a robust loading strategy is implemented in `utils/sound.ts`.

1.  **Eager Loading:** The library loading is initiated immediately upon `SoundManager` instantiation, running in the background while the rest of the app initializes.
2.  **Strategy A (ESM Import):** We first attempt to load the library via a dynamic `import()` from `esm.sh`. This is the preferred method for modern module environments.
    ```typescript
    const module = await import("https://esm.sh/webaudio-tinysynth");
    window.WebAudioTinySynth = module.default;
    ```
3.  **Strategy B (Script Injection Fallback):** If the ESM import fails (e.g., due to strict CORS headers or network issues), the app falls back to injecting a legacy `<script>` tag pointing to `unpkg.com`.
4.  **Graceful Degradation:** If both strategies fail, the `SoundManager` enters **SFX Only Mode**. The game remains fully playable with sound effects, but music functions simply become no-ops.

## 3. Asset Management (IndexedDB Caching)

Browser auto-play policies and network latency can desync audio. To mitigate this, we use a custom **Asset Management** system (`utils/assets.ts` & `utils/assetDB.ts`).

1.  **Fetching:** MIDI files (`theme.mid`, `danube.mid`) are fetched as binary `Blob`s.
2.  **Caching:** These blobs are stored in **IndexedDB** (`EliteNewKindAssets`).
    *   *First Load:* Fetches from network -> Stores in IDB -> Plays.
    *   *Subsequent Loads:* Fetches instantly from IDB. This works offline and is faster than HTTP cache.
3.  **Playback:** The `Blob` is converted to an `ArrayBuffer` and passed directly to the synthesizer:
    ```typescript
    this.synth.loadMIDI(arrayBuffer);
    this.synth.playMIDI();
    ```

## 4. Browser Audio Context

Modern browsers require a user interaction (click, keypress) to unlock the `AudioContext`.

*   The `SoundManager` initializes in a "suspended" state.
*   We attach a one-time event listener to `window` (click/keydown) that calls `soundManager.enable()`.
*   This method creates the `AudioContext`, initializes the Synth instance, and resumes audio time.

## 5. Procedural Sound Effects (Code-Based)

To maintain the exact "BBC Micro" feel, sound effects are not `.wav` files (which adds download overhead) but are generated via code in `utils/sound.ts`.

**Example: The Laser Pulse**
Instead of loading a file, we create a Sawtooth oscillator and ramp the frequency down rapidly:
```typescript
const osc = this.ctx.createOscillator();
osc.type = 'sawtooth';
osc.frequency.setValueAtTime(440, t);
osc.frequency.exponentialRampToValueAtTime(880, t + 0.1); // Pitch bend
// ... gain envelope ...
```

This approach ensures zero latency when firing lasers, which is critical for the combat loop.
