
import React, { useRef, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { GalaxySeed, Screen, View } from '../types';
import {
  name_planet,
  waggle_galaxy,
  calc_distance,
  capitalise_name,
  chartScaleToZoomRatio,
  chartZoomRatioToScale,
} from '../utils/planet';
import { getActiveUnlockedNavalIntel } from '../utils/missions';

// High-DPI multiplier for crisp canvas rendering while preserving 1:1 square pixels
const RENDER_SCALE = 4;
const GALACTIC_PADDING = 4 * RENDER_SCALE;
const SHORT_RANGE_PADDING = 24 * RENDER_SCALE;

// Default dimensions matching the 375px x ~218px map viewport between the two green lines
const DEFAULT_CANVAS_WIDTH = 375 * RENDER_SCALE;
const DEFAULT_CANVAS_HEIGHT = 218 * RENDER_SCALE;

interface ChartProps {
  type: 'GALACTIC' | 'SHORT_RANGE';
}

interface CanvasDims {
  width: number;
  height: number;
}

const getZoomBounds = (width: number, height: number) => {
  const usableWidth = Math.max(1, width - GALACTIC_PADDING * 2);
  const usableHeight = Math.max(1, height - GALACTIC_PADDING * 2);

  // Galaxy coordinates are 0-255 in both d (X) and b (Y).
  // Distance formula: dist = 4 * sqrt(dx^2 + dy^2 / 4), so physical width = 2 * physical height.
  // Keeping xScale = 2 * yScale ensures equal light-year range renders as a true circle.
  const fitContainerYScale = Math.min(usableWidth / (255 * 2), usableHeight / 255);
  const fitHeightYScale = usableHeight / 255;
  const shortRangeYScale = fitContainerYScale * 4;
  const shortRangeThreshold = shortRangeYScale * 0.72;
  const maxYScale = shortRangeYScale * 1.5;

  return {
    minYScale: fitContainerYScale,
    defaultGalacticYScale: fitHeightYScale,
    shortRangeThreshold,
    shortRangeYScale,
    maxYScale,
  };
};

export const StarChartView = ({ type }: ChartProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zoomTrackRef = useRef<HTMLDivElement>(null);
  const zoomDragPointerIdRef = useRef<number | null>(null);
  const [isZoomDragging, setIsZoomDragging] = useState(false);
  const {
    commander,
    view,
    dockedPlanet,
    hyperspacePlanet,
    previewPlanet,
    setHyperspacePlanet,
    setPreviewPlanet,
    clearPreviewPlanet,
    findPlanetByName,
    openNavalIntel,
    chartResetCounter,
    galacticHeatMap,
    heatMapInfo,
    showJumpHistory,
    setScreen,
  } = useGame();

  const activeNavalIntel = getActiveUnlockedNavalIntel(commander, dockedPlanet, view === View.DOCKED);

  const isPreviewing = previewPlanet !== null;
  const displayedGalaxyNumber = previewPlanet?.galaxyNumber ?? commander.galaxyNumber;
  const displayedGalaxySeed = previewPlanet?.galaxySeed ?? commander.galaxy;
  const activePlanet = previewPlanet?.planet ?? hyperspacePlanet;
  const isOtherGalaxy = previewPlanet !== null && previewPlanet.galaxyNumber !== commander.galaxyNumber;
  const previewGalaxyKey = previewPlanet?.galaxyNumber ?? null;
  const previewPlanetRef = useRef(previewPlanet);
  previewPlanetRef.current = previewPlanet;
  
  const [showSearch, setShowSearch] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [canvasDims, setCanvasDims] = useState<CanvasDims>({
    width: DEFAULT_CANVAS_WIDTH,
    height: DEFAULT_CANVAS_HEIGHT,
  });

  // Current vertical scale in canvas pixels per galaxy Y unit (xScale is always 2 * yScale)
  const [yScale, setYScale] = useState<number>(() => {
    const bounds = getZoomBounds(DEFAULT_CANVAS_WIDTH, DEFAULT_CANVAS_HEIGHT);
    return type === 'GALACTIC' ? bounds.defaultGalacticYScale : bounds.shortRangeYScale;
  });
  
  // Panning State (in Canvas Pixels)
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragOffsetStart, setDragOffsetStart] = useState({ x: 0, y: 0 });
  const [hasDragged, setHasDragged] = useState(false);

  // Prevents wheel-triggered F5 <-> F6 transitions from snapping camera back to default
  const skipNextResetRef = useRef(false);
  const hasUserZoomedRef = useRef(false);

  // Latest state ref for native wheel handler
  const viewStateRef = useRef({ yScale, offset, canvasDims, type });
  viewStateRef.current = { yScale, offset, canvasDims, type };

  // Helper to clamp offset continuously for any zoom level
  const clampOffset = useCallback((x: number, y: number, scaleY: number, dims: CanvasDims) => {
      const bounds = getZoomBounds(dims.width, dims.height);
      const scaleX = scaleY * 2;
      const galaxyWidth = 255 * scaleX;
      const galaxyHeight = 255 * scaleY;

      const t = Math.max(
        0,
        Math.min(
          1,
          (scaleY - bounds.defaultGalacticYScale) /
            Math.max(0.0001, bounds.shortRangeYScale - bounds.defaultGalacticYScale)
        )
      );
      const panPad = GALACTIC_PADDING + t * (SHORT_RANGE_PADDING - GALACTIC_PADDING);

      let minX: number;
      let maxX: number;
      if (galaxyWidth <= dims.width - GALACTIC_PADDING * 2 + 0.5) {
          minX = (dims.width - galaxyWidth) / 2;
          maxX = minX;
      } else {
          minX = dims.width - galaxyWidth - panPad;
          maxX = panPad;
      }
      
      let minY: number;
      let maxY: number;
      if (galaxyHeight <= dims.height - GALACTIC_PADDING * 2 + 0.5) {
          minY = (dims.height - galaxyHeight) / 2;
          maxY = minY;
      } else {
          minY = dims.height - galaxyHeight - panPad;
          maxY = panPad;
      }
      
      return {
          x: Math.max(minX, Math.min(maxX, x)),
          y: Math.max(minY, Math.min(maxY, y))
      };
  }, []);

  // Keep canvas internal resolution matched to container aspect ratio so pixels remain 1:1 square
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        const nextW = Math.round(w * RENDER_SCALE);
        const nextH = Math.round(h * RENDER_SCALE);
        setCanvasDims(prev => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }));
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset zoom and center on docked planet when chart type changes via F5/F6, dockedPlanet changes, or F5/F6 pressed again
  useEffect(() => {
      if (skipNextResetRef.current) {
          skipNextResetRef.current = false;
          return;
      }

      const dims = viewStateRef.current.canvasDims;
      const bounds = getZoomBounds(dims.width, dims.height);
      const nextYScale = type === 'GALACTIC' ? bounds.defaultGalacticYScale : bounds.shortRangeYScale;
      const nextXScale = nextYScale * 2;
      const centerX = dims.width / 2;
      const centerY = dims.height / 2;
      const centerPlanet = previewPlanetRef.current?.planet ?? dockedPlanet;

      hasUserZoomedRef.current = false;
      setYScale(nextYScale);
      setOffset(clampOffset(
        centerX - (centerPlanet.d * nextXScale),
        centerY - (centerPlanet.b * nextYScale),
        nextYScale,
        dims
      ));
  }, [type, dockedPlanet, chartResetCounter, previewGalaxyKey, clampOffset]);

  // Adjust scale and offset cleanly if container dimensions update (e.g. initial mount measurement)
  useEffect(() => {
      const bounds = getZoomBounds(canvasDims.width, canvasDims.height);
      if (!hasUserZoomedRef.current) {
          const defaultScale = viewStateRef.current.type === 'GALACTIC'
            ? bounds.defaultGalacticYScale
            : bounds.shortRangeYScale;
          const defaultXScale = defaultScale * 2;
          const centerPlanet = previewPlanetRef.current?.planet ?? dockedPlanet;
          setYScale(defaultScale);
          setOffset(clampOffset(
            canvasDims.width / 2 - (centerPlanet.d * defaultXScale),
            canvasDims.height / 2 - (centerPlanet.b * defaultScale),
            defaultScale,
            canvasDims
          ));
          return;
      }

      const clampedScale = Math.max(bounds.minYScale, Math.min(bounds.maxYScale, viewStateRef.current.yScale));
      setYScale(clampedScale);
      setOffset(clampOffset(
        viewStateRef.current.offset.x,
        viewStateRef.current.offset.y,
        clampedScale,
        canvasDims
      ));
  }, [canvasDims, clampOffset, dockedPlanet]);

  const applyZoom = useCallback((rawNextYScale: number, anchorX: number, anchorY: number) => {
    const { yScale: currentYScale, offset: currentOffset, canvasDims: dims, type: currentType } = viewStateRef.current;
    const bounds = getZoomBounds(dims.width, dims.height);
    const nextYScale = Math.max(bounds.minYScale, Math.min(bounds.maxYScale, rawNextYScale));

    if (Math.abs(nextYScale - currentYScale) < 0.0001) return;

    const ratio = nextYScale / currentYScale;
    const targetOffsetX = anchorX - (anchorX - currentOffset.x) * ratio;
    const targetOffsetY = anchorY - (anchorY - currentOffset.y) * ratio;
    const nextOffset = clampOffset(targetOffsetX, targetOffsetY, nextYScale, dims);

    hasUserZoomedRef.current = true;
    setYScale(nextYScale);
    setOffset(nextOffset);

    if (currentType === 'GALACTIC' && nextYScale >= bounds.shortRangeThreshold) {
      skipNextResetRef.current = true;
      setScreen(Screen.SHORT_RANGE_CHART);
    } else if (currentType === 'SHORT_RANGE' && nextYScale < bounds.shortRangeThreshold) {
      skipNextResetRef.current = true;
      setScreen(Screen.GALACTIC_CHART);
    }
  }, [clampOffset, setScreen]);

  const updateZoomFromClientY = useCallback((clientY: number) => {
    const track = zoomTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.height <= 0) return;

    // Top of track = 1.0 (max zoom in), bottom of track = 0.0 (max zoom out)
    const ratio = Math.max(0, Math.min(1, (rect.bottom - clientY) / rect.height));
    const dims = viewStateRef.current.canvasDims;
    const bounds = getZoomBounds(dims.width, dims.height);
    const nextYScale = chartZoomRatioToScale(ratio, bounds.minYScale, bounds.maxYScale);
    applyZoom(nextYScale, dims.width / 2, dims.height / 2);
  }, [applyZoom]);

  const handleZoomPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    zoomDragPointerIdRef.current = e.pointerId;
    setIsZoomDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture rejection in restricted WebViews
    }
    updateZoomFromClientY(e.clientY);
  };

  const handleZoomPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomDragPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    updateZoomFromClientY(e.clientY);
  };

  const handleZoomPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomDragPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    zoomDragPointerIdRef.current = null;
    setIsZoomDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleZoomKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const dims = viewStateRef.current.canvasDims;
    const bounds = getZoomBounds(dims.width, dims.height);
    const currentRatio = chartScaleToZoomRatio(viewStateRef.current.yScale, bounds.minYScale, bounds.maxYScale);
    let nextRatio: number | null = null;
    if (e.key === 'ArrowUp' || e.key === '+') nextRatio = Math.min(1, currentRatio + 0.08);
    else if (e.key === 'ArrowDown' || e.key === '-') nextRatio = Math.max(0, currentRatio - 0.08);
    else if (e.key === 'Home') nextRatio = 0;
    else if (e.key === 'End') nextRatio = 1;
    if (nextRatio === null) return;
    e.preventDefault();
    e.stopPropagation();
    applyZoom(chartZoomRatioToScale(nextRatio, bounds.minYScale, bounds.maxYScale), dims.width / 2, dims.height / 2);
  };

  // Smooth mouse-wheel zoom anchored to cursor, transitioning seamlessly between F5 and F6
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const { yScale: currentYScale, canvasDims: dims } = viewStateRef.current;
      const clampedDeltaY = Math.max(-150, Math.min(150, e.deltaY));
      const zoomFactor = Math.exp(-clampedDeltaY * 0.0022);
      const nextYScale = currentYScale * zoomFactor;

      const scaleXRatio = dims.width / rect.width;
      const scaleYRatio = dims.height / rect.height;
      const mouseX = (e.clientX - rect.left) * scaleXRatio;
      const mouseY = (e.clientY - rect.top) * scaleYRatio;

      applyZoom(nextYScale, mouseX, mouseY);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [applyZoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvasDims;
    const xScale = yScale * 2;

    // Clear
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);

    if (galacticHeatMap) {
        let glxMap: GalaxySeed = { ...displayedGalaxySeed };
        ctx.globalCompositeOperation = 'screen';
        const radius = Math.round(50 * yScale);
        for (let i = 0; i < 256; i++) {
            const px = (glxMap.d * xScale) + offset.x;
            const py = (glxMap.b * yScale) + offset.y;
            
            if (px > -radius && px < width + radius && py > -radius && py < height + radius) {
                const gov = (glxMap.c >> 3) & 7;
                let economy = glxMap.b & 7;
                if (gov < 2) economy = economy | 2;
                
                let hue = 0;
                if (heatMapInfo === 0) { // Safety (Government)
                    // 0 = Anarchy (Red), 7 = Corporate (Blue)
                    hue = (gov / 7) * 240;
                } else if (heatMapInfo === 1) { // Market (Economy)
                    // 0 = Rich Industrial (Red), 7 = Poor Agricultural (Blue)
                    hue = (economy / 7) * 240;
                } else if (heatMapInfo === 2) { // Tech
                    const techlevel = (economy ^ 7) + (glxMap.d & 3) + Math.floor(gov / 2) + (gov & 1);
                    // Tech level is roughly 0 to 14
                    hue = (techlevel / 14) * 240;
                }
                
                const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
                grad.addColorStop(0.00, `hsla(${hue}, 100%, 30%, 1.0)`);
                grad.addColorStop(0.08, `hsla(${hue}, 100%, 10%, 0.5)`);
                grad.addColorStop(0.20, `hsla(${hue}, 100%, 7%, 0.15)`);
                grad.addColorStop(0.35, `hsla(${hue}, 100%, 5%, 0.03)`);
                grad.addColorStop(1.00, `hsla(${hue}, 100%, 2%, 0.00)`);
                
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(px, py, radius, 0, Math.PI * 2);
                ctx.fill();
            }
            
            waggle_galaxy(glxMap);
            waggle_galaxy(glxMap);
            waggle_galaxy(glxMap);
            waggle_galaxy(glxMap);
        }
        ctx.globalCompositeOperation = 'source-over';
    }

    let glx: GalaxySeed = { ...displayedGalaxySeed }; 
    
    // Draw Stars
    ctx.fillStyle = '#fff';
    
    for (let i = 0; i < 256; i++) {
        const px = (glx.d * xScale) + offset.x;
        const py = (glx.b * yScale) + offset.y;
        
        // Culling
        if (px > -40 && px < width + 40 && py > -40 && py < height + 40) {
            if (type === 'GALACTIC') {
                ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
                if ((glx.e | 0x50) < 0x90) {
                     ctx.fillRect(px + 2.5, py - 1.5, 3, 3); // Small companion star
                }
            } else {
                // Short Range Blob
                const blobSize = ((glx.f & 1) + 2) * 3; 
                ctx.beginPath();
                ctx.arc(px, py, blobSize, 0, 2 * Math.PI);
                ctx.fill();
                
                // Name
                const name = name_planet(glx);
                const capName = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
                ctx.font = '56px monospace';
                ctx.fillText(capName, px + 18, py + 16);
            }
        }

        waggle_galaxy(glx);
        waggle_galaxy(glx);
        waggle_galaxy(glx);
        waggle_galaxy(glx);
    }
    
    // Draw Jump History
    if (showJumpHistory && commander.jumpHistory && commander.jumpHistory.length > 1) {
        ctx.strokeStyle = '#888'; // Gray
        ctx.lineWidth = 4;
        ctx.setLineDash([16, 16]); // Dash line
        ctx.beginPath();
        
        let firstPoint = true;
        for (const jump of commander.jumpHistory) {
            if (jump.galaxy === displayedGalaxyNumber) {
                const px = (jump.d * xScale) + offset.x;
                const py = (jump.b * yScale) + offset.y;
                if (firstPoint) {
                    ctx.moveTo(px, py);
                    firstPoint = false;
                } else {
                    ctx.lineTo(px, py);
                }
            } else {
                // If we cross galaxies, break the line
                firstPoint = true;
            }
        }
        ctx.stroke();
        ctx.setLineDash([]); // Reset dash
    }
    
    // Draw Crosshair (Active / Preview Target)
    const targetX = (activePlanet.d * xScale) + offset.x;
    const targetY = (activePlanet.b * yScale) + offset.y;
    drawCrosshair(ctx, targetX, targetY, width, height, isPreviewing ? '#fbbf24' : '#f00');

    // Draw Fuel Circle (Docked Planet) only when viewing current galaxy
    if (!isOtherGalaxy) {
        const dockedX = (dockedPlanet.d * xScale) + offset.x;
        const dockedY = (dockedPlanet.b * yScale) + offset.y;

        // Fuel Radius:
        // dist = 4 * sqrt(dx^2 + dy^2 / 4).
        // For fuel F (70 = 7.0 LY): max dx = F / 4, max dy = F / 2.
        // With xScale = 2 * yScale and 1:1 square canvas pixels:
        // Screen Radius X = (F / 4) * xScale = (F / 2) * yScale = Screen Radius Y -> exact circle.
        const fuelRadius = (commander.fuel / 4) * xScale;

        drawFuelCircle(ctx, dockedX, dockedY, fuelRadius);
    }

  }, [type, commander, dockedPlanet, activePlanet, displayedGalaxySeed, displayedGalaxyNumber, isPreviewing, isOtherGalaxy, offset, galacticHeatMap, heatMapInfo, showJumpHistory, canvasDims, yScale]);

  const drawCrosshair = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, color: string) => {
      if (x < -40 || x > width + 40 || y < -40 || y > height + 40) return;

      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x - 24, y);
      ctx.lineTo(x + 24, y);
      ctx.moveTo(x, y - 24);
      ctx.lineTo(x, y + 24);
      ctx.stroke();
  };
  
  const drawFuelCircle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
      ctx.strokeStyle = '#0f0'; // Green
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.stroke();
  };

  // --- Mouse / Touch Handling ---

  const handleStart = (clientX: number, clientY: number) => {
      setIsDragging(true);
      setHasDragged(false);
      setDragStart({ x: clientX, y: clientY });
      setDragOffsetStart({ ...offset });
  };

  const handleMove = (clientX: number, clientY: number) => {
      if (!isDragging) return;
      
      const dx = clientX - dragStart.x;
      const dy = clientY - dragStart.y;
      
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) setHasDragged(true);
      
      const rect = canvasRef.current?.getBoundingClientRect();
      const scaleX = rect && rect.width > 0 ? canvasDims.width / rect.width : 1;
      const scaleY = rect && rect.height > 0 ? canvasDims.height / rect.height : 1;

      const canvasDx = dx * scaleX;
      const canvasDy = dy * scaleY;

      const newX = dragOffsetStart.x + canvasDx;
      const newY = dragOffsetStart.y + canvasDy;

      setOffset(clampOffset(newX, newY, yScale, canvasDims));
  };

  const handleEnd = () => {
      setIsDragging(false);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
      handleStart(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
      handleMove(e.clientX, e.clientY);
  };

  const handleMouseUp = () => handleEnd();
  const handleMouseLeave = () => handleEnd();

  const handleTouchStart = (e: React.TouchEvent) => {
      const touch = e.touches[0];
      handleStart(touch.clientX, touch.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
      const touch = e.touches[0];
      handleMove(touch.clientX, touch.clientY);
  };

  const handleClick = (e: React.MouseEvent) => {
      if (hasDragged) return; 

      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      
      const scaleX = canvasDims.width / rect.width;
      const scaleY = canvasDims.height / rect.height;
      
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      
      let bestDist = 10000;
      let bestPlanet = null;
      let glx = { ...displayedGalaxySeed };
      
      const chartXScale = yScale * 2;
      const chartYScale = yScale;
      
      // Hit radius (in canvas pixels)
      const hitRadius = (type === 'GALACTIC' ? 12 : 20) * RENDER_SCALE;

      for (let i = 0; i < 256; i++) {
          const px = (glx.d * chartXScale) + offset.x;
          const py = (glx.b * chartYScale) + offset.y;
          
          const dist = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
          if (dist < hitRadius && dist < bestDist) {
              bestDist = dist;
              bestPlanet = { ...glx };
          }
          waggle_galaxy(glx);
          waggle_galaxy(glx);
          waggle_galaxy(glx);
          waggle_galaxy(glx);
      }
      
      if (bestPlanet) {
          if (previewPlanet) {
              setPreviewPlanet({ ...previewPlanet, planet: bestPlanet });
          } else {
              setHyperspacePlanet(bestPlanet);
          }
      }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const target = findPlanetByName(searchText);
      setShowSearch(false);
      setSearchText("");
      
      if (target) {
          // Center on target (clamped to chart bounds)
          const chartXScale = yScale * 2;
          const chartYScale = yScale;
          
          const centerX = canvasDims.width / 2;
          const centerY = canvasDims.height / 2;
          
          setOffset(clampOffset(
              centerX - (target.d * chartXScale),
              centerY - (target.b * chartYScale),
              yScale,
              canvasDims
          ));
      }
  };

  const canPan =
    255 * yScale * 2 > canvasDims.width - GALACTIC_PADDING * 2 + 0.5 ||
    255 * yScale > canvasDims.height - GALACTIC_PADDING * 2 + 0.5;

  const zoomBounds = getZoomBounds(canvasDims.width, canvasDims.height);
  const zoomRatio = chartScaleToZoomRatio(yScale, zoomBounds.minYScale, zoomBounds.maxYScale);
  const thresholdRatio = chartScaleToZoomRatio(
    zoomBounds.shortRangeThreshold,
    zoomBounds.minYScale,
    zoomBounds.maxYScale
  );

  return (
    <div className="w-full h-full relative bg-black font-mono text-[24px] leading-none flex flex-col">
        {/* Header */}
        <div className="shrink-0 w-full flex justify-center items-center gap-2.5 px-2 py-[2px] bg-black z-10 border-b border-green-700">
            <h2 className="text-yellow-400 uppercase font-bold">
                {type === 'GALACTIC' ? `Galactic Chart ${displayedGalaxyNumber + 1}` : 'Short Range Chart'}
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
                    onClick={() => setShowSearch(true)}
                    className="bg-green-900 text-white border border-green-500 hover:bg-green-700 uppercase px-2"
                >
                    Find
                </button>
            )}
        </div>
        
        {/* Canvas Viewport (strictly below the header line and above the footer) */}
        <div ref={containerRef} className="flex-1 min-h-0 w-full relative overflow-hidden">
            <canvas 
                ref={canvasRef} 
                width={canvasDims.width} 
                height={canvasDims.height} 
                className={`w-full h-full block ${canPan ? 'cursor-move' : 'cursor-crosshair'}`}
                onClick={handleClick}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseLeave}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleEnd}
            />

            {/* Left-edge vertical zoom slider (line + draggable dot matching full wheel range) */}
            <div
                role="slider"
                tabIndex={0}
                aria-label="Chart zoom"
                aria-orientation="vertical"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(zoomRatio * 100)}
                data-testid="chart_zoom_slider"
                onPointerDown={handleZoomPointerDown}
                onPointerMove={handleZoomPointerMove}
                onPointerUp={handleZoomPointerEnd}
                onPointerCancel={handleZoomPointerEnd}
                onLostPointerCapture={handleZoomPointerEnd}
                onKeyDown={handleZoomKeyDown}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                style={{ touchAction: 'none' }}
                className="absolute left-0 top-0 bottom-0 w-9 z-10 flex flex-col items-center justify-between py-2 select-none touch-none cursor-ns-resize focus:outline-none group"
                title="Slide to zoom chart (matches mouse wheel)"
            >
                <span className="text-[12px] leading-none text-green-400/90 font-bold pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">+</span>
                <div ref={zoomTrackRef} className="relative flex-1 w-full my-1.5 pointer-events-none">
                    {/* Vertical track line */}
                    <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[2px] rounded-full bg-green-500/75 shadow-[0_0_4px_rgba(0,0,0,0.95)]" />
                    {/* Subtle Galactic <-> Short Range transition tick */}
                    <div
                        style={{ bottom: `${(thresholdRatio * 100).toFixed(2)}%` }}
                        className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-[10px] h-[2px] bg-green-400/80 shadow-[0_0_3px_rgba(0,0,0,0.95)]"
                    />
                    {/* Draggable zoom dot */}
                    <div
                        style={{ bottom: `${(zoomRatio * 100).toFixed(2)}%` }}
                        className={`absolute left-1/2 -translate-x-1/2 translate-y-1/2 rounded-full border border-black transition-transform ${
                            isZoomDragging
                                ? 'w-4 h-4 bg-yellow-200 scale-110 shadow-[0_0_8px_rgba(254,240,138,0.95)]'
                                : 'w-3 h-3 bg-yellow-400 shadow-[0_0_6px_rgba(250,204,21,0.85)] group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-yellow-300'
                        }`}
                    />
                </div>
                <span className="text-[12px] leading-none text-green-400/90 font-bold pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">−</span>
            </div>
        </div>
        
        {/* Search Overlay */}
        {showSearch && (
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-black border border-green-500 shadow-2xl z-20 w-64">
                <form onSubmit={handleSearchSubmit} className="flex flex-col gap-[1px]">
                    <label className="text-green-500 text-center border-b border-green-700">PLANET NAME?</label>
                    <input 
                        type="text" 
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        className="bg-green-900 text-white border-b border-green-600 font-mono uppercase outline-none focus:border-green-400 w-full text-center"
                        autoFocus
                    />
                    <div className="flex justify-between">
                        <button type="button" onClick={() => setShowSearch(false)} className="text-red-500 hover:text-red-400 uppercase w-1/2 border-r border-green-700">Cancel</button>
                        <button type="submit" className="text-green-400 hover:text-green-300 uppercase font-bold w-1/2">Search</button>
                    </div>
                </form>
            </div>
        )}
        
        {/* Footer */}
        <div className="shrink-0 w-full flex justify-center items-center gap-2 px-2 bg-black text-green-500 z-10 border-t border-green-700">
            {isOtherGalaxy ? (
                <span className="text-amber-300">{capitalise_name(name_planet(activePlanet))} (GALAXY {displayedGalaxyNumber + 1})</span>
            ) : (
                <span>{capitalise_name(name_planet(activePlanet))} {(calc_distance(dockedPlanet, activePlanet)/10).toFixed(1)} LY</span>
            )}
            {activeNavalIntel && (
                <button
                    type="button"
                    data-testid="naval_intel_button"
                    onClick={() => {
                        setShowSearch(false);
                        setSearchText('');
                        openNavalIntel();
                    }}
                    className="bg-black text-amber-300 border border-amber-500 hover:bg-amber-900/50 uppercase px-2 text-[19px] leading-none"
                >
                    NAVAL INTEL
                </button>
            )}
        </div>
    </div>
  );
};
