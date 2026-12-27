import { soundManager } from './sound';

export type WebmCaptureSource = 'VIEWPORT' | 'SCREEN';

export interface WebmRecorderSettings {
  source: WebmCaptureSource;
  fps: 30 | 60;
  scale: 1 | 2;
  bitrateMbps: 2.5 | 5 | 8;
  includeAudio: boolean;
}

export const DEFAULT_WEBM_SETTINGS: WebmRecorderSettings = {
  source: 'VIEWPORT',
  fps: 30,
  scale: 2,
  bitrateMbps: 5,
  includeAudio: true,
};

const REC_SETTINGS_STORAGE_KEY = 'elite_tnk_recorder_settings';

export function loadWebmSettings(): WebmRecorderSettings {
  try {
    const raw = localStorage.getItem(REC_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WEBM_SETTINGS };
    const p = JSON.parse(raw) as Partial<WebmRecorderSettings>;
    return {
      source: p.source === 'SCREEN' ? 'SCREEN' : 'VIEWPORT',
      fps: p.fps === 60 ? 60 : 30,
      scale: p.scale === 1 ? 1 : 2,
      bitrateMbps: p.bitrateMbps === 2.5 || p.bitrateMbps === 8 ? p.bitrateMbps : 5,
      includeAudio: typeof p.includeAudio === 'boolean' ? p.includeAudio : true,
    };
  } catch {
    return { ...DEFAULT_WEBM_SETTINGS };
  }
}

export function saveWebmSettings(settings: WebmRecorderSettings): void {
  try {
    localStorage.setItem(REC_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function pickSupportedWebmMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export function formatWebmFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `elite-tnk-${stamp}.webm`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
}

export interface RecorderCallbacks {
  getHudMessage: () => string;
  onStateChange: (state: 'IDLE' | 'RECORDING' | 'FINALIZING') => void;
  onWarning: (msg: string, isError?: boolean) => void;
}

export class WebmRecorderSession {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private compositeCanvas: HTMLCanvasElement | null = null;
  private timerId: number | null = null;
  private chunks: BlobPart[] = [];
  private active = false;
  private cachedSvgImg: HTMLImageElement | null = null;
  private svgRasterBusy = false;
  private lastSvgTickMs = 0;

  isRecording(): boolean {
    return this.active;
  }

  async start(settings: WebmRecorderSettings, callbacks: RecorderCallbacks): Promise<boolean> {
    if (this.active) return false;
    if (typeof MediaRecorder === 'undefined') {
      callbacks.onWarning('WEBM RECORDING NOT SUPPORTED', true);
      return false;
    }

    const mimeType = pickSupportedWebmMimeType();
    if (!mimeType) {
      callbacks.onWarning('WEBM CODEC NOT SUPPORTED', true);
      return false;
    }

    try {
      let mediaStream: MediaStream;

      if (settings.source === 'SCREEN') {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
          callbacks.onWarning('SCREEN CAPTURE UNAVAILABLE — USE VIEWPORT', true);
          return false;
        }
        mediaStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: settings.fps },
          audio: settings.includeAudio,
        });
      } else {
        const size = 375 * settings.scale;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          callbacks.onWarning('CANVAS 2D CONTEXT UNAVAILABLE', true);
          return false;
        }
        this.compositeCanvas = canvas;
        this.drawCompositeFrame(ctx, size, callbacks.getHudMessage);
        const intervalMs = Math.max(16, Math.round(1000 / settings.fps));
        this.timerId = window.setInterval(() => {
          this.drawCompositeFrame(ctx, size, callbacks.getHudMessage);
        }, intervalMs);

        const videoStream = canvas.captureStream(settings.fps);
        const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

        if (settings.includeAudio) {
          const audioStream = soundManager.getRecordingAudioStream();
          if (audioStream) {
            for (const track of audioStream.getAudioTracks()) {
              tracks.push(track);
            }
          }
        }
        mediaStream = new MediaStream(tracks);
      }

      this.stream = mediaStream;
      this.chunks = [];

      const videoBitsPerSecond = Math.round(settings.bitrateMbps * 1_000_000);
      const recorder = new MediaRecorder(mediaStream, {
        mimeType,
        videoBitsPerSecond,
      });

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        this.cleanup();
        callbacks.onStateChange('IDLE');
        callbacks.onWarning('RECORDING ERROR', true);
      };

      recorder.onstop = () => {
        const chunks = this.chunks;
        const outType = recorder.mimeType || mimeType || 'video/webm';
        this.cleanup();
        callbacks.onStateChange('IDLE');

        if (chunks.length === 0) {
          callbacks.onWarning('NO VIDEO DATA CAPTURED', true);
          return;
        }

        const blob = new Blob(chunks, { type: outType });
        const filename = formatWebmFilename();
        callbacks.onWarning('VIDEO READY — DOWNLOADING WEBM');
        window.setTimeout(() => {
          triggerBlobDownload(blob, filename);
        }, 120);
      };

      // Handle external "Stop sharing" button in browser UI for SCREEN capture mode
      for (const vt of mediaStream.getVideoTracks()) {
        vt.addEventListener('ended', () => {
          if (this.active) {
            this.stop(callbacks);
          }
        });
      }

      this.recorder = recorder;
      this.active = true;
      recorder.start(250);
      callbacks.onStateChange('RECORDING');
      callbacks.onWarning(`REC STARTED (${settings.fps} FPS WEBM)`);
      return true;
    } catch (err) {
      this.cleanup();
      callbacks.onStateChange('IDLE');
      const msg = err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'CAPTURE PERMISSION DENIED'
        : 'FAILED TO START RECORDER';
      callbacks.onWarning(msg, true);
      return false;
    }
  }

  stop(callbacks: RecorderCallbacks): void {
    if (!this.active || !this.recorder) return;
    this.active = false;
    callbacks.onStateChange('FINALIZING');
    callbacks.onWarning('FINALIZING WEBM...');
    try {
      if (this.recorder.state !== 'inactive') {
        this.recorder.stop();
      } else {
        this.cleanup();
        callbacks.onStateChange('IDLE');
      }
    } catch {
      this.cleanup();
      callbacks.onStateChange('IDLE');
      callbacks.onWarning('FAILED TO STOP RECORDER', true);
    }
  }

  private drawCompositeFrame(
    ctx: CanvasRenderingContext2D,
    size: number,
    getHudMessage: () => string
  ): void {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);

    const screenWrap = document.querySelector('[data-capture-screen="true"]') as HTMLElement | null;
    const dashWrap = document.querySelector('[data-capture-dashboard="true"]') as HTMLElement | null;
    const hasDash = Boolean(dashWrap);
    const topH = hasDash ? Math.round(size * 0.72) : size;
    const dashH = size - topH;

    // 1. Top viewport capture (canvas screens like SpaceView, StarCharts, BreakPattern, ModelViewer)
    if (screenWrap) {
      const topCanvas = screenWrap.querySelector('canvas') as HTMLCanvasElement | null;
      if (topCanvas && topCanvas.width > 0 && topCanvas.height > 0) {
        try {
          ctx.drawImage(topCanvas, 0, 0, size, topH);
        } catch {
          // Ignore transient tainted/unready canvas
        }
      } else {
        // Fallback retro terminal text snapshot for HTML menu screens
        this.drawHtmlTextSnapshot(ctx, screenWrap, size, topH);
      }
    }

    // 2. Bottom cockpit dashboard capture (Classic <canvas> or SvgDashboard <svg>)
    if (dashWrap && dashH > 0) {
      const dashCanvas = dashWrap.querySelector('canvas') as HTMLCanvasElement | null;
      if (dashCanvas && dashCanvas.width > 0 && dashCanvas.height > 0) {
        try {
          ctx.drawImage(dashCanvas, 0, topH, size, dashH);
        } catch {
          // ignore
        }
      } else {
        const dashSvg = dashWrap.querySelector('svg[data-capture-svg="dashboard"]') as SVGSVGElement | null;
        if (dashSvg) {
          this.refreshSvgSnapshot(dashSvg);
          if (this.cachedSvgImg) {
            ctx.drawImage(this.cachedSvgImg, 0, topH, size, dashH);
          } else {
            ctx.fillStyle = '#120808';
            ctx.fillRect(0, topH, size, dashH);
          }
        }
      }
    }

    // 3. Active HUD alert banner
    const hudMsg = getHudMessage();
    if (hudMsg) {
      ctx.save();
      const fontPx = Math.round((24 * size) / 375);
      ctx.font = `bold ${fontPx}px "Share Tech Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = Math.min(size - 16, ctx.measureText(hudMsg.toUpperCase()).width + 20);
      const bh = Math.round(fontPx * 1.35);
      const bx = (size - tw) / 2;
      const by = Math.round(size * 0.2);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(bx, by, tw, bh);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(1, Math.round(size / 375));
      ctx.strokeRect(bx, by, tw, bh);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(hudMsg.toUpperCase(), size / 2, by + bh / 2, size - 24);
      ctx.restore();
    }
  }

  private drawHtmlTextSnapshot(
    ctx: CanvasRenderingContext2D,
    screenWrap: HTMLElement,
    width: number,
    height: number
  ): void {
    const raw = (screenWrap.innerText || '').trim();
    if (!raw) return;
    ctx.save();
    ctx.fillStyle = '#040a04';
    ctx.fillRect(0, 0, width, height);
    const lines = raw.split(/\n+/).map(l => l.trim()).filter(Boolean).slice(0, 14);
    const lineH = Math.max(12, Math.floor((height - 16) / 14));
    ctx.font = `bold ${Math.max(10, lineH - 2)}px "Share Tech Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillStyle = i === 0 ? '#facc15' : '#22c55e';
      ctx.fillText(lines[i].toUpperCase(), 10, 8 + i * lineH, width - 20);
    }
    ctx.restore();
  }

  private refreshSvgSnapshot(svg: SVGSVGElement): void {
    const now = performance.now();
    if (this.svgRasterBusy || now - this.lastSvgTickMs < 66) return;
    this.svgRasterBusy = true;
    this.lastSvgTickMs = now;
    try {
      const xml = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        this.cachedSvgImg = img;
        this.svgRasterBusy = false;
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        this.svgRasterBusy = false;
        URL.revokeObjectURL(url);
      };
      img.src = url;
    } catch {
      this.svgRasterBusy = false;
    }
  }

  private cleanup(): void {
    this.active = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.stream = null;
    }
    this.recorder = null;
    this.compositeCanvas = null;
    this.chunks = [];
  }

  dispose(): void {
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.ondataavailable = null;
        this.recorder.onstop = null;
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanup();
  }
}
