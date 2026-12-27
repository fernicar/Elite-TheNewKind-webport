
import { assetManager, AssetKeys } from './assets';
// @ts-ignore - webaudio-tinysynth is a UMD JS module without bundled type declarations
import WebAudioTinySynth from 'webaudio-tinysynth';

export enum Snd {
  LAUNCH,
  CRASH,
  DOCK,
  GAMEOVER,
  PULSE,
  HIT_ENEMY,
  EXPLODE,
  ECM,
  MISSILE,
  HYPERSPACE,
  INCOMING_FIRE_1,
  INCOMING_FIRE_2,
  BEEP,
  BOOP,
  ELITE_THEME,
  BLUE_DANUBE
}

interface MusicRequest {
  sound: Snd;
  loop: boolean;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private bgmGainNode: GainNode | null = null;
  private sfxGainNode: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private enabled: boolean = false;
  private currentMusic: HTMLAudioElement | null = null;
  private synth: any = null;
  private synthReady: boolean = false;
  private bgmVolume: number = 50;
  private sfxVolume: number = 70;
  private pendingMusic: MusicRequest | null = null;
  private startingRequest: MusicRequest | null = null;
  private activeTrack: Snd | null = null;
  private isPlayingMusic: boolean = false;
  private midiCache: Map<string, ArrayBuffer> = new Map();

  // Perceptual logarithmic (constant-dB) curve:
  // 100 -> 0 dB (1.0), 50 -> -17.5 dB (~0.133), 10 -> -31.5 dB (~0.027), 0 -> mute (0.0)
  private volumeToGain(volume: number): number {
    const clamped = Math.max(0, Math.min(100, volume));
    if (clamped <= 0) return 0;
    const db = (clamped - 100) * 0.35;
    return Math.pow(10, db / 20);
  }

  private ensureAudioContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      try {
        const AudioCtor = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtor) return false;
        this.ctx = new AudioCtor();
        this.sfxGainNode = this.ctx.createGain();
        this.sfxGainNode.gain.setValueAtTime(this.volumeToGain(this.sfxVolume), this.ctx.currentTime);
        this.sfxGainNode.connect(this.ctx.destination);
        if (this.recordDest) {
          this.sfxGainNode.connect(this.recordDest);
        }
        this.enabled = true;
        this.ctx.onstatechange = () => {
          if (this.ctx?.state === 'running' && this.pendingMusic && !this.isPlayingMusic) {
            void this.startPendingMusic();
          }
        };
      } catch (e) {
        console.warn("Web Audio API failed", e);
        return false;
      }
    }
    if (!this.synthReady) {
      this.createSynth();
    }
    return true;
  }

  enable() {
    if (!this.ensureAudioContext() || !this.ctx) return;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (this.pendingMusic && !this.isPlayingMusic) {
          void this.startPendingMusic();
        }
      }).catch(() => {});
    } else if (this.ctx.state === 'running' && this.pendingMusic && !this.isPlayingMusic) {
      void this.startPendingMusic();
    }
  }

  private createSynth() {
      if (this.synthReady || !this.ctx || !WebAudioTinySynth) return;

      try {
          // Place volume GainNode AFTER WebAudioTinySynth's internal DynamicsCompressor
          // so compressor limiting does not flatten high volume steps (50-100).
          if (!this.bgmGainNode) {
            this.bgmGainNode = this.ctx.createGain();
            this.bgmGainNode.gain.setValueAtTime(this.volumeToGain(this.bgmVolume), this.ctx.currentTime);
            this.bgmGainNode.connect(this.ctx.destination);
            if (this.recordDest) {
              this.bgmGainNode.connect(this.recordDest);
            }
          }

          this.synth = new WebAudioTinySynth({
            useReverb: 0,
            quality: 0,
            voices: 16
          });
          
          this.synth.setAudioContext(this.ctx, this.bgmGainNode);
          this.synth.setMasterVol(0.5);
          this.synthReady = true;
      } catch (err) {
          console.warn("Synth init failed", err);
          this.synthReady = false;
      }
  }

  getRecordingAudioStream(): MediaStream | null {
      if (!this.ensureAudioContext() || !this.ctx) return null;
      if (!this.recordDest) {
          try {
              this.recordDest = this.ctx.createMediaStreamDestination();
              this.sfxGainNode?.connect(this.recordDest);
              this.bgmGainNode?.connect(this.recordDest);
          } catch (err) {
              console.warn('Audio recording stream unavailable', err);
              return null;
          }
      }
      return this.recordDest.stream;
  }

  private applyBgmGain() {
      const gain = this.volumeToGain(this.bgmVolume);
      if (this.currentMusic) {
          this.currentMusic.volume = Math.max(0, Math.min(1, gain));
      }
      if (this.bgmGainNode && this.ctx) {
          try {
              const now = this.ctx.currentTime;
              this.bgmGainNode.gain.cancelScheduledValues(now);
              this.bgmGainNode.gain.setTargetAtTime(gain, now, 0.015);
          } catch (e) {
              this.bgmGainNode.gain.value = gain;
          }
      }
  }

  setBgmVolume(volume: number) {
      this.bgmVolume = Math.max(0, Math.min(100, Math.round(volume)));
      this.applyBgmGain();
  }

  setSfxVolume(volume: number) {
      this.sfxVolume = Math.max(0, Math.min(100, Math.round(volume)));
      const gain = this.volumeToGain(this.sfxVolume);
      if (this.sfxGainNode && this.ctx) {
          try {
              const now = this.ctx.currentTime;
              this.sfxGainNode.gain.cancelScheduledValues(now);
              this.sfxGainNode.gain.setTargetAtTime(gain, now, 0.015);
          } catch (e) {
              this.sfxGainNode.gain.value = gain;
          }
      }
  }

  play(sound: Snd) {
    if (!this.enabled || !this.ctx || this.sfxVolume <= 0) return;
    
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    try {
        switch (sound) {
          case Snd.PULSE:
            this.playOscillator(440, 'sawtooth', 0.1, 880, 0.05); 
            break;
          case Snd.HIT_ENEMY:
            this.playNoise(0.1); 
            break;
          case Snd.EXPLODE:
            this.playNoise(0.8); 
            break;
          case Snd.CRASH:
            this.playNoise(0.5); 
            break;
          case Snd.MISSILE:
            this.playOscillator(200, 'square', 0.5, 100, 0.5); 
            break;
          case Snd.ECM:
            this.playOscillator(1000, 'sine', 1.0, 500, 1.0, true); 
            break;
          case Snd.BEEP:
            this.playOscillator(880, 'sine', 0.1); 
            break;
          case Snd.BOOP:
            this.playOscillator(220, 'sine', 0.2); 
            break;
          case Snd.HYPERSPACE:
            this.playOscillator(100, 'sawtooth', 3.0, 2000, 3.0); 
            break;
          case Snd.INCOMING_FIRE_1:
            this.playOscillator(600, 'square', 0.1, 300, 0.1);
            break;
          case Snd.LAUNCH:
            this.playOscillator(100, 'triangle', 2.0, 400, 2.0);
            break;
          case Snd.DOCK:
            this.playOscillator(400, 'sine', 1.0, 100, 1.0);
            break;
          case Snd.GAMEOVER:
            this.playOscillator(100, 'sawtooth', 2.0, 50, 2.0);
            break;
        }
    } catch (e) {
        // Ignore playback errors
    }
  }

  private async getMidiBuffer(key: string): Promise<ArrayBuffer | null> {
    const cached = this.midiCache.get(key) || assetManager.getBuffer(key);
    if (cached) {
      this.midiCache.set(key, cached);
      return cached;
    }

    const src = assetManager.getSrc(key);
    if (!src) return null;

    const response = await fetch(src);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    this.midiCache.set(key, arrayBuffer);
    return arrayBuffer;
  }

  private async startPendingMusic(): Promise<void> {
    const request = this.pendingMusic;
    if (!request || this.startingRequest === request) return;
    if (!this.ctx || this.ctx.state !== 'running' || !this.synthReady || !this.synth) return;

    let key = '';
    if (request.sound === Snd.ELITE_THEME) key = AssetKeys.THEME;
    if (request.sound === Snd.BLUE_DANUBE) key = AssetKeys.DANUBE;
    if (!key) return;

    this.startingRequest = request;
    try {
      let arrayBuffer: ArrayBuffer | null | undefined = this.midiCache.get(key) || assetManager.getBuffer(key);
      if (arrayBuffer) {
        this.midiCache.set(key, arrayBuffer);
      } else {
        arrayBuffer = await this.getMidiBuffer(key);
      }

      // Verify request wasn't cancelled or replaced while awaiting
      if (!arrayBuffer || this.pendingMusic !== request) return;
      if (!this.ctx || this.ctx.state !== 'running' || !this.synthReady || !this.synth) return;

      this.synth.stopMIDI();
      this.applyBgmGain();
      this.synth.loadMIDI(arrayBuffer);
      this.synth.setLoop(request.loop);
      this.synth.playMIDI();
      this.activeTrack = request.sound;
      this.isPlayingMusic = true;
    } catch (e) {
      console.warn("MIDI Playback failed", e);
    } finally {
      if (this.startingRequest === request) {
        this.startingRequest = null;
      }
    }
  }

  async playMusic(sound: Snd, loop: boolean = true) {
    // Avoid restarting the exact same track if it is already playing
    if (this.isPlayingMusic && this.activeTrack === sound) {
      return;
    }

    this.stopCurrentPlayback();
    this.pendingMusic = { sound, loop };

    if (!this.ensureAudioContext() || !this.ctx) return;

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (e) {
        // Still waiting for a user gesture; pendingMusic will start on enable()
        return;
      }
    }

    if (this.ctx.state === 'running') {
      await this.startPendingMusic();
    }
  }

  private stopCurrentPlayback() {
    this.startingRequest = null;
    this.isPlayingMusic = false;
    this.activeTrack = null;
    if (this.currentMusic) {
        this.currentMusic.pause();
        this.currentMusic = null;
    }
    if (this.synthReady && this.synth) {
        try {
            this.synth.stopMIDI();
        } catch(e) {}
    }
  }

  stopMusic() {
    this.pendingMusic = null;
    this.stopCurrentPlayback();
  }

  private playOscillator(freq: number, type: OscillatorType, duration: number, endFreq?: number, freqDuration?: number, warble?: boolean) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, this.ctx.currentTime + (freqDuration || duration));
    }

    if (warble) {
        const lfo = this.ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 15;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 500;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start();
        lfo.stop(this.ctx.currentTime + duration);
    }

    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.sfxGainNode || this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  private playNoise(duration: number) {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

    noise.connect(gain);
    gain.connect(this.sfxGainNode || this.ctx.destination);
    noise.start();
  }
}

export const soundManager = new SoundManager();
