import { useState, useMemo, useEffect } from "react";
import type { FileInfo } from "../../types";
import { CustomVideo } from "./CustomVideo";
import { PlaylistSidebar } from "./PlaylistSidebar";
import { ConfirmModal } from "../Modals/ConfirmModal";
import { useTranslation } from '../../i18n/TranslationContext';

type PlaybackMode = 'sequential' | 'loop_single' | 'loop_list' | 'play_once';
type SortField = 'name' | 'size';
type SortOrder = 'asc' | 'desc';

interface PlayerModalProps {
  playingVideo: FileInfo;
  currentVideos: FileInfo[];
  onClose: () => void;
  onSelectVideo: (video: FileInfo | null) => void;
  onDeleteVideo: (video: FileInfo, keepPlaying: boolean) => Promise<void>;
  onRenameVideo: (video: FileInfo, newName: string) => Promise<void>;
  skipDeleteConfirm?: boolean;
  onSetSkipDeleteConfirm?: (val: boolean) => void;
}

export const PlayerModal = ({
  playingVideo,
  currentVideos,
  onClose,
  onSelectVideo,
  onDeleteVideo,
  onRenameVideo,
  skipDeleteConfirm,
  onSetSkipDeleteConfirm
}: PlayerModalProps) => {
  const { t } = useTranslation();
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>(
    () => (localStorage.getItem('kirei-playback-mode-Video') as PlaybackMode) || 'sequential'
  );
  const [showPlaylist, setShowPlaylist] = useState(true);
  const [videoToDelete, setVideoToDelete] = useState<FileInfo | null>(null);
  
  // Local sorting state for playlist
  const [sortField, setSortField] = useState<SortField>(() => (localStorage.getItem('kirei-player-sort-field') as SortField) || 'name');
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => (localStorage.getItem('kirei-player-sort-order') as SortOrder) || 'asc');

  const handleSetSortField = (field: SortField) => {
    setSortField(field);
    localStorage.setItem('kirei-player-sort-field', field);
  };

  const handleSetSortOrder = (order: SortOrder) => {
    setSortOrder(order);
    localStorage.setItem('kirei-player-sort-order', order);
  };

  // Sorted videos
  const sortedVideos = useMemo(() => {
    return [...currentVideos].sort((a, b) => {
      let diff = 0;
      if (sortField === 'name') diff = a.name.localeCompare(b.name);
      else if (sortField === 'size') diff = a.size - b.size;
      return sortOrder === 'asc' ? diff : -diff;
    });
  }, [currentVideos, sortField, sortOrder]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Logic to determine the next video
  const getNextVideo = (currentPath: string, mode: PlaybackMode): FileInfo | null => {
    if (sortedVideos.length === 0) return null;
    const currentIndex = sortedVideos.findIndex(v => v.path === currentPath);
    if (currentIndex === -1) return null;

    if (mode === 'loop_single') {
      return sortedVideos[currentIndex];
    }

    const isLast = currentIndex === sortedVideos.length - 1;
    if (isLast) {
      if (mode === 'loop_list') return sortedVideos[0];
      return null; // Sequential or play_once stops at end
    }
    
    return sortedVideos[currentIndex + 1];
  };

  const handleVideoEnded = () => {
    if (playbackMode === 'play_once' || playbackMode === 'loop_single') return; // Do nothing, let it stay at the end or loop natively
    const nextVideo = getNextVideo(playingVideo.path, playbackMode);
    if (nextVideo) {
      onSelectVideo(nextVideo);
    } else {
      onClose();
    }
  };

  const handleDeleteFromList = (e: React.MouseEvent, video: FileInfo) => {
    e.stopPropagation();
    if (skipDeleteConfirm) {
      executeDelete(video);
    } else {
      setVideoToDelete(video);
    }
  };

  const getFallbackVideo = (currentPath: string): FileInfo | null => {
    if (sortedVideos.length <= 1) return null;
    const currentIndex = sortedVideos.findIndex(v => v.path === currentPath);
    if (currentIndex === -1) return null;

    if (currentIndex < sortedVideos.length - 1) {
      return sortedVideos[currentIndex + 1];
    }
    
    if (currentIndex > 0) {
      return sortedVideos[currentIndex - 1];
    }
    
    return null;
  };

  const executeDelete = async (targetVideo?: FileInfo) => {
    const video = targetVideo || videoToDelete;
    if (!video) return;
    
    const isCurrent = playingVideo.path === video.path;
    
    if (isCurrent) {
      const fallbackVideo = getFallbackVideo(playingVideo.path);
      await onDeleteVideo(video, true);
      
      if (fallbackVideo) {
        onSelectVideo(fallbackVideo);
      } else {
        onClose(); 
      }
    } else {
      await onDeleteVideo(video, true);
    }
    
    if (!targetVideo) setVideoToDelete(null);
  };

  const cyclePlaybackMode = () => {
    const nextMode = 
      playbackMode === 'sequential' ? 'loop_list' :
      playbackMode === 'loop_list' ? 'loop_single' :
      playbackMode === 'loop_single' ? 'play_once' : 'sequential';
    
    setPlaybackMode(nextMode);
    localStorage.setItem('kirei-playback-mode-Video', nextMode);
  };

  return (
    <div 
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 md:p-8"
    >
      <div 
        className="absolute inset-0 bg-black/90" 
        onClick={onClose}
      />
      
      <div 
        className="relative w-[95vw] h-[95vh] shadow-2xl flex overflow-hidden rounded-lg"
      >
        {/* Video Area */}
        <div className="flex-1 bg-black flex flex-col items-center justify-center relative">
          <CustomVideo 
            key={playingVideo.path} 
            video={playingVideo} 
            onEnded={handleVideoEnded} 
            showPlaylist={showPlaylist}
            onTogglePlaylist={() => setShowPlaylist(!showPlaylist)}
            loop={playbackMode === 'loop_single'}
          />
        </div>

        {/* Playlist Sidebar */}
        {showPlaylist && (
          <PlaylistSidebar 
            videos={sortedVideos}
            playingVideo={playingVideo}
            sortField={sortField}
            sortOrder={sortOrder}
            playbackMode={playbackMode}
            onSetSortField={handleSetSortField}
            onSetSortOrder={handleSetSortOrder}
            onSelectVideo={onSelectVideo}
            onDeleteVideo={handleDeleteFromList}
            onRenameVideo={onRenameVideo}
            onCyclePlaybackMode={cyclePlaybackMode}
            onClosePlaylist={() => setShowPlaylist(false)}
          />
        )}
      </div>

      {videoToDelete && !skipDeleteConfirm && (
        <ConfirmModal 
          title={t('confirmDeleteTitle') || 'Confirm Delete'}
          message={t('confirmDeleteTrash') || 'Are you sure you want to move this video to trash?'}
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
