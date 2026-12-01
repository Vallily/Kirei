import { useState, useEffect, useRef } from "react";
import type { FileInfo } from "../../types";
import { ConfirmModal } from "../Modals/ConfirmModal";
import { useTranslation } from '../../i18n/TranslationContext';
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { Trash2, Copy, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize, Scan, ArrowLeft, Minus, Square } from "lucide-react";
import { getCurrentWindow } from '@tauri-apps/api/window';
import { formatSize } from "../../utils/format";

interface ImageViewerLayoutProps {
  playingVideo: FileInfo;
  currentVideos: FileInfo[];
  onClose: () => void;
  onSelectVideo: (video: FileInfo | null) => void;
  onDeleteVideo: (video: FileInfo, keepPlaying: boolean) => Promise<void>;
  onRenameVideo: (video: FileInfo, newName: string) => Promise<void>;
  copyMode?: 'pixel' | 'file';
  skipDeleteConfirm?: boolean;
  onSetSkipDeleteConfirm?: (val: boolean) => void;
}

export const ImageViewerLayout = ({
  playingVideo,
  currentVideos,
  onClose,
  onSelectVideo,
  onDeleteVideo,
  onRenameVideo,
  copyMode = 'pixel',
  skipDeleteConfirm,
  onSetSkipDeleteConfirm
}: ImageViewerLayoutProps) => {
  const { t } = useTranslation();
  const [videoToDelete, setVideoToDelete] = useState<FileInfo | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [copySuccess, setCopySuccess] = useState(false);

  const lastDot = playingVideo.name.lastIndexOf('.');
  const baseName = lastDot > 0 ? playingVideo.name.slice(0, lastDot) : playingVideo.name;
  const ext = lastDot > 0 ? playingVideo.name.slice(lastDot) : '';

  const appWindow = getCurrentWindow();

  // High-performance DOM Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  
  // Transform State (kept in refs for 60fps performance)
  const transform = useRef({ x: 0, y: 0, scale: 1 });
  const [displayScale, setDisplayScale] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const originalSize = useRef({ w: 0, h: 0 });

  const applyTransform = () => {
    if (imgRef.current) {
      imgRef.current.style.transform = `translate(${transform.current.x}px, ${transform.current.y}px) scale(${transform.current.scale})`;
    }
  };

  const clampPosition = (x: number, y: number, scale: number) => {
    if (!containerRef.current || !originalSize.current.w) return { x, y };
    const rect = containerRef.current.getBoundingClientRect();
    const renderW = originalSize.current.w * scale;
    const renderH = originalSize.current.h * scale;

    let newX = x;
    let newY = y;

    if (renderW > rect.width) {
      const bound = (renderW - rect.width) / 2;
      newX = Math.min(bound, Math.max(-bound, x));
    } else {
      newX = 0; // Lock to center
    }

    if (renderH > rect.height) {
      const bound = (renderH - rect.height) / 2;
      newY = Math.min(bound, Math.max(-bound, y));
    } else {
      newY = 0; // Lock to center
    }
    
    return { x: newX, y: newY };
  };

  const setScaleAtPoint = (newScale: number, pointX: number, pointY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;

    // Mouse position relative to center of screen
    const mx = pointX - rect.left - cx;
    const my = pointY - rect.top - cy;

    const oldScale = transform.current.scale;
    const oldX = transform.current.x;
    const oldY = transform.current.y;

    const nextX = mx - (mx - oldX) * (newScale / oldScale);
    const nextY = my - (my - oldY) * (newScale / oldScale);

    const clamped = clampPosition(nextX, nextY, newScale);
    
    transform.current = { x: clamped.x, y: clamped.y, scale: newScale };
    applyTransform();
    setDisplayScale(newScale);
  };

  const resetToFit = (w: number, h: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const fitS = Math.min(rect.width / w, rect.height / h, 1);
    setFitScale(fitS);
    transform.current = { x: 0, y: 0, scale: fitS };
    applyTransform();
    setDisplayScale(fitS);
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    originalSize.current = { w: img.naturalWidth, h: img.naturalHeight };
    resetToFit(img.naturalWidth, img.naturalHeight);
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(() => {
      if (originalSize.current.w > 0 && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const newFitS = Math.min(rect.width / originalSize.current.w, rect.height / originalSize.current.h, 1);
        setFitScale(newFitS);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isRenaming) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, currentVideos, playingVideo, isRenaming]);

  const handleNext = () => {
    if (currentVideos.length === 0) return;
    const currentIndex = currentVideos.findIndex(v => v.path === playingVideo.path);
    if (currentIndex < currentVideos.length - 1) {
      onSelectVideo(currentVideos[currentIndex + 1]);
    }
  };

  const handlePrev = () => {
    if (currentVideos.length === 0) return;
    const currentIndex = currentVideos.findIndex(v => v.path === playingVideo.path);
    if (currentIndex > 0) {
      onSelectVideo(currentVideos[currentIndex - 1]);
    }
  };

  const executeDelete = async (targetVideo?: FileInfo) => {
    const video = targetVideo || videoToDelete;
    if (!video) return;
    const isCurrent = playingVideo.path === video.path;
    if (isCurrent) {
      const currentIndex = currentVideos.findIndex(v => v.path === playingVideo.path);
      let nextVideo = null;
      if (currentIndex < currentVideos.length - 1) {
        nextVideo = currentVideos[currentIndex + 1];
      } else if (currentIndex > 0) {
        nextVideo = currentVideos[currentIndex - 1];
      }
      await onDeleteVideo(video, true);
      if (nextVideo && nextVideo.path !== playingVideo.path) {
        onSelectVideo(nextVideo);
      } else {
        onClose(); 
      }
    } else {
      await onDeleteVideo(video, true);
    }
    if (!targetVideo) setVideoToDelete(null);
  };
  
  const handleCopy = async () => {
    try {
      if (copyMode === 'file') {
        await invoke('copy_file_to_clipboard', { path: playingVideo.path });
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
        return;
      }

      if (!imgRef.current) return;
      
      const canvas = document.createElement('canvas');
      canvas.width = imgRef.current.naturalWidth;
      canvas.height = imgRef.current.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      ctx.drawImage(imgRef.current, 0, 0);
      
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        try {
          await navigator.clipboard.write([
            new ClipboardItem({
              "image/png": blob
            })
          ]);
          setCopySuccess(true);
          setTimeout(() => setCopySuccess(false), 2000);
        } catch (err) {
          console.error('Clipboard API failed', err);
        }
      }, 'image/png');
    } catch (e) {
      console.error('Failed to copy', e);
    }
  };

  const submitRename = async () => {
    if (renameValue && renameValue !== baseName) {
      await onRenameVideo(playingVideo, renameValue + ext);
    }
    setIsRenaming(false);
  };

  // Use useEffect for wheel to bypass React's passive event listener warnings
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 1.1 : (1 / 1.1);
      let newScale = transform.current.scale * delta;
      
      if (e.deltaY > 0) { // Zoom out
        if (transform.current.scale <= fitScale) return;
        if (newScale < fitScale) newScale = fitScale;
      } else { // Zoom in
        if (transform.current.scale < fitScale) newScale = fitScale;
      }

      newScale = Math.min(Math.max(0.01, newScale), 8.0);
      setScaleAtPoint(newScale, e.clientX, e.clientY);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [fitScale, setScaleAtPoint]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    isDragging.current = true;
    dragStart.current = { x: e.clientX - transform.current.x, y: e.clientY - transform.current.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const nextX = e.clientX - dragStart.current.x;
    const nextY = e.clientY - dragStart.current.y;
    const clamped = clampPosition(nextX, nextY, transform.current.scale);
    transform.current = { x: clamped.x, y: clamped.y, scale: transform.current.scale };
    applyTransform();
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    isDragging.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };
  
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-on-surface select-none overflow-hidden transition-colors duration-300">
      
      {copySuccess && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[100] bg-surface-variant text-on-surface-variant px-4 py-2 rounded-full shadow-lg border border-outline-variant font-medium text-sm animate-in fade-in slide-in-from-top-4 pointer-events-none">
          已复制图片到剪贴板
        </div>
      )}

      {/* TopNav (Custom for Image Viewer) */}
      <header className="w-full z-50 flex justify-between items-center h-12 border-b border-outline-variant bg-surface shrink-0" data-tauri-drag-region>
        <div className="flex items-center h-full px-4 space-x-2 pointer-events-auto">
          <button 
            className="p-2 text-on-surface-variant hover:text-error transition-colors rounded-full hover:bg-surface-container-high"
            onClick={() => {
              if (skipDeleteConfirm) {
                executeDelete(playingVideo);
              } else {
                setVideoToDelete(playingVideo);
              }
            }}
            title={t('delete')}
          >
            <Trash2 size={18} />
          </button>
          <button 
            className="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high"
            onClick={handleCopy}
            title="复制"
          >
            <Copy size={18} />
          </button>
        </div>

        {/* Center: Filename */}
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center h-full pointer-events-auto max-w-xl">
          {isRenaming ? (
            <div className="flex items-center text-sm font-medium bg-surface-container-high text-on-surface ring-1 ring-primary/50 rounded transition-all">
              <div className="relative flex items-center">
                <span 
                  className="invisible whitespace-pre pl-4 pr-0 py-1 overflow-hidden" 
                  style={{ maxWidth: '40vw' }}
                >
                  {renameValue || ' '}
                </span>
                <input
                  type="text"
                  autoFocus
                  className="absolute inset-0 w-full h-full bg-transparent outline-none pl-4 pr-0 py-1 text-left"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={submitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitRename();
                    if (e.key === 'Escape') setIsRenaming(false);
                  }}
                />
              </div>
              <span className="pr-4 py-1 pointer-events-none text-on-surface-variant/80 shrink-0">{ext}</span>
            </div>
          ) : (
            <div 
              className="flex items-center text-sm font-medium px-4 py-1 rounded hover:bg-surface-container-high cursor-pointer transition-colors max-w-full"
              title={playingVideo.name}
              onClick={() => {
                setRenameValue(baseName);
                setIsRenaming(true);
              }}
            >
              <span className="truncate text-left">{baseName}</span>
              <span className="shrink-0 text-on-surface-variant/80">{ext}</span>
            </div>
          )}
        </div>

        {/* Right: Window Controls & Return */}
        <div className="flex h-full items-center pointer-events-auto">
          <button 
            className="h-full px-4 hover:bg-surface-container-high text-on-surface transition-colors flex items-center justify-center"
            onClick={() => appWindow.minimize()}
            title="Minimize"
          >
            <Minus size={16} strokeWidth={1.5} />
          </button>
          <button 
            className="h-full px-4 hover:bg-surface-container-high text-on-surface transition-colors flex items-center justify-center"
            onClick={() => appWindow.toggleMaximize()}
            title="Maximize"
          >
            <Square size={14} strokeWidth={1.5} />
          </button>
          <button 
            className="h-full px-4 hover:bg-surface-container-high text-on-surface transition-colors flex items-center justify-center"
            onClick={onClose}
            title="Return"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Main Viewport */}
      <div 
        ref={containerRef}
        className="flex-1 w-full h-full flex flex-col items-center justify-center relative touch-none cursor-move bg-black/5 dark:bg-black/20"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div className="absolute top-1/2 left-1/2 w-0 h-0 flex items-center justify-center">
          <img 
            ref={imgRef}
            src={convertFileSrc(playingVideo.path)} 
            alt={playingVideo.name}
            crossOrigin="anonymous"
            onLoad={handleImageLoad}
            className="max-w-none will-change-transform drop-shadow-2xl"
            style={{ transformOrigin: 'center center' }}
            draggable={false}
          />
        </div>

        {/* Prev / Next Overlays */}
        <div 
          className={`absolute inset-y-0 left-0 w-1/6 min-w-[80px] flex items-center justify-start p-4 cursor-pointer group z-40 ${currentVideos.findIndex(v => v.path === playingVideo.path) <= 0 ? 'pointer-events-none' : ''}`}
          onClick={(e) => { e.stopPropagation(); handlePrev(); }}
        >
          <div className="p-4 text-transparent group-hover:text-on-surface/50 group-hover:bg-on-surface/10 rounded-full transition-all">
            <ChevronLeft size={48} strokeWidth={1} />
          </div>
        </div>
        
        <div 
          className={`absolute inset-y-0 right-0 w-1/6 min-w-[80px] flex items-center justify-end p-4 cursor-pointer group z-40 ${currentVideos.findIndex(v => v.path === playingVideo.path) >= currentVideos.length - 1 ? 'pointer-events-none' : ''}`}
          onClick={(e) => { e.stopPropagation(); handleNext(); }}
        >
          <div className="p-4 text-transparent group-hover:text-on-surface/50 group-hover:bg-on-surface/10 rounded-full transition-all">
            <ChevronRight size={48} strokeWidth={1} />
          </div>
        </div>
      </div>

      {/* Bottom Control Bar */}
      <div className="h-10 border-t border-outline-variant bg-surface flex items-center justify-between px-4 shrink-0 font-mono-data text-[13px] text-on-surface-variant z-50">
        
        {/* Left Stats */}
        <div className="flex items-center space-x-6">
          <div className="flex items-center space-x-2">
            <span className="font-medium text-on-surface">{originalSize.current.w} × {originalSize.current.h}</span>
            <span className="opacity-70">px</span>
          </div>
          <div className="w-px h-4 bg-outline-variant"></div>
          <div>{formatSize(playingVideo.size)}</div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2">
          
          <button 
            className="px-3 py-1 text-on-surface-variant hover:text-primary transition-colors hover:bg-surface-container-high rounded font-medium"
            onClick={() => {
              transform.current = { x: 0, y: 0, scale: 1 };
              applyTransform();
              setDisplayScale(1);
            }}
            title="Actual Size (100%)"
          >
            100%
          </button>

          <button 
            className="p-1.5 text-on-surface-variant hover:text-primary transition-colors rounded hover:bg-surface-container-high mx-1"
            onClick={() => resetToFit(originalSize.current.w, originalSize.current.h)}
            title="Fit to Screen"
          >
            <Scan size={16} />
          </button>

          <div className="w-px h-4 bg-outline-variant mx-2"></div>

          <button className="p-1.5 text-on-surface-variant hover:text-primary transition-colors rounded hover:bg-surface-container-high" onClick={() => {
            const s = Math.max(0.01, displayScale / 1.1);
            setScaleAtPoint(s, containerRef.current!.getBoundingClientRect().width/2, containerRef.current!.getBoundingClientRect().height/2);
          }}>
            <ZoomOut size={16} />
          </button>
          
          <div className="flex items-center space-x-1 w-20 justify-center">
            <input 
              type="text" 
              className="w-12 bg-surface-container-high border border-outline-variant rounded text-center font-mono focus:outline-none focus:ring-1 focus:ring-primary text-on-surface font-medium py-0.5"
              value={Math.round(displayScale * 100)}
              onChange={(e) => {
                const val = parseInt(e.target.value);
                if (!isNaN(val)) {
                  let s = Math.min(Math.max(1, val), 800) / 100;
                  setScaleAtPoint(s, containerRef.current!.getBoundingClientRect().width/2, containerRef.current!.getBoundingClientRect().height/2);
                }
              }}
            />
            <span className="text-on-surface-variant">%</span>
          </div>

          <button className="p-1.5 text-on-surface-variant hover:text-primary transition-colors rounded hover:bg-surface-container-high" onClick={() => {
            const s = Math.min(8.0, displayScale * 1.1);
            setScaleAtPoint(s, containerRef.current!.getBoundingClientRect().width/2, containerRef.current!.getBoundingClientRect().height/2);
          }}>
            <ZoomIn size={16} />
          </button>

          <div className="w-px h-4 bg-outline-variant mx-2"></div>

          <button 
            className="p-1.5 text-on-surface-variant hover:text-primary transition-colors rounded hover:bg-surface-container-high"
            onClick={toggleFullscreen}
            title="Fullscreen"
          >
            <Maximize size={16} />
          </button>
        </div>
      </div>

      {videoToDelete && !skipDeleteConfirm && (
        <ConfirmModal 
          title={t('confirmDeleteTitle') || 'Confirm Delete'}
          message={t('confirmDeleteTrash') || 'Are you sure you want to move this file to trash?'}
          onConfirm={() => executeDelete()}
          onCancel={() => setVideoToDelete(null)}
          showDontAskAgain
          dontAskAgain={skipDeleteConfirm}
          onDontAskAgainChange={onSetSkipDeleteConfirm}
        />
      )}
    </div>
  );
};
