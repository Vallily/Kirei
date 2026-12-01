import { useState, useEffect, useRef } from "react";
import type { FileInfo } from "../../types";
import { VideoThumbnail } from "./VideoThumbnail";
import { WorkspaceListItem } from "./WorkspaceListItem";

export interface WorkspaceViewProps {
  viewMode: 'grid' | 'list';
  videos: FileInfo[];
  thumbnails: Record<string, string>;
  thumbErrors: Record<string, boolean>;
  onPrioritizeThumbnail: (path: string) => void;
  onPlayVideo: (video: FileInfo) => void;
  onRenameVideo: (video: FileInfo, newName: string) => Promise<void>;
  onDeleteVideo: (e: React.MouseEvent, video: FileInfo) => void;
  expandedAudioPath: string | null;
  onToggleAudio: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, type: 'file' | 'folder', path: string) => void;
  lockedFiles: Set<string>;
  renderRowContent?: (file: FileInfo) => React.ComponentProps<typeof WorkspaceListItem>['rowContent'];
  emptyState?: { title: string; hint: string };
}

export const WorkspaceView = ({
  viewMode,
  videos,
  thumbnails,
  thumbErrors,
  onPrioritizeThumbnail,
  onPlayVideo,
  onRenameVideo,
  onDeleteVideo,
  onContextMenu,
  expandedAudioPath,
  onToggleAudio,
  lockedFiles,
  renderRowContent,
  emptyState,
}: WorkspaceViewProps) => {
  const handleItemClick = (video: FileInfo) => {
    if (video.file_type === 'Audio') {
      onToggleAudio(video.path);
    } else {
      onPlayVideo(video);
    }
  };

  const [visibleCount, setVisibleCount] = useState(100);
  const observerTarget = useRef<HTMLDivElement>(null);

  const hasMore = visibleCount < videos.length;
  useEffect(() => {
    if (!hasMore || !observerTarget.current) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) {
          setVisibleCount(prev => Math.min(prev + 100, videos.length));
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(observerTarget.current);
    return () => observer.disconnect();
  }, [hasMore, viewMode, videos.length]);

  const visibleVideos = videos.slice(0, visibleCount);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-background relative" onClick={() => onToggleAudio('')}>
      
      {videos.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-on-surface-variant opacity-60">
          <div className="w-16 h-16 rounded-full bg-surface-container flex items-center justify-center mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </div>
          <p className="font-body-lg text-lg">
            {emptyState?.title ?? '当前文件夹为空'}
          </p>
          <p className="text-sm mt-1">
            {emptyState?.hint ?? '请在左侧侧边栏选择包含文件的目录'}
          </p>
        </div>
      )}

      {/* Grid View Content */}
      {viewMode === 'grid' && videos.length > 0 && (
        <div className="flex-1 overflow-y-auto p-lg" id="content-grid">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 gap-lg">
            {visibleVideos.map((video) => (
              <div 
                className="group cursor-pointer" 
                key={video.path} 
                onClick={() => handleItemClick(video)}
                onContextMenu={(e) => onContextMenu(e, 'file', video.path)}
              >
                <div className="aspect-video relative overflow-hidden bg-surface-variant mb-xs border border-outline-variant group-hover:border-primary transition-colors">
                  <VideoThumbnail 
                    video={video} 
                    src={thumbnails[video.path]} 
                    hasError={thumbErrors[video.path]} 
                    onVisible={onPrioritizeThumbnail} 
                  />
                </div>
                <p className="font-mono-data text-sm text-on-surface truncate" title={video.name}>{video.name}</p>
              </div>
            ))}
          </div>
          {visibleCount < videos.length && (
            <div ref={observerTarget} className="h-20 w-full flex items-center justify-center text-on-surface-variant text-sm">
              Loading more...
            </div>
          )}
        </div>
      )}

      {/* List View Content */}
      {viewMode === 'list' && videos.length > 0 && (
        <div className="flex-1 overflow-y-auto bg-surface" id="content-list">
          <div className="w-full flex flex-col">
            {/* List Items */}
            {visibleVideos.map((video) => (
              <div key={video.path} onContextMenu={(e) => onContextMenu(e, 'file', video.path)}>
                <WorkspaceListItem
                  video={video}
                  thumbnail={thumbnails[video.path]}
                  thumbError={thumbErrors[video.path]}
                  onPrioritizeThumbnail={onPrioritizeThumbnail}
                  onClick={() => handleItemClick(video)}
                  onRename={onRenameVideo}
                  onDelete={onDeleteVideo}
                  isAudioExpanded={expandedAudioPath === video.path}
                  onToggleAudio={() => onToggleAudio(video.path)}
                  isLocked={lockedFiles.has(video.path)}
                  rowContent={renderRowContent?.(video)}
                />
              </div>
            ))}
          </div>
          {visibleCount < videos.length && (
            <div ref={observerTarget} className="h-20 w-full flex items-center justify-center text-on-surface-variant text-sm">
              Loading more...
            </div>
          )}
        </div>
      )}
    </div>
  );
};
