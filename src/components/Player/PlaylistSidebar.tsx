import { ArrowUp, ArrowDown, Type, HardDrive, Repeat, Repeat1, ArrowRight, PanelRightClose, Pause } from "lucide-react";
import type { FileInfo } from "../../types";
import { PlaylistItem } from "./PlaylistItem";
import { useTranslation } from '../../i18n/TranslationContext';

type SortField = 'name' | 'size';
type SortOrder = 'asc' | 'desc';

interface PlaylistSidebarProps {
  videos: FileInfo[];
  playingVideo: FileInfo;
  sortField: SortField;
  sortOrder: SortOrder;
  playbackMode: 'sequential' | 'loop_single' | 'loop_list' | 'play_once';
  onSetSortField: (field: SortField) => void;
  onSetSortOrder: (order: SortOrder) => void;
  onCyclePlaybackMode: () => void;
  onClosePlaylist: () => void;
  onSelectVideo: (video: FileInfo) => void;
  onDeleteVideo: (e: React.MouseEvent, video: FileInfo) => void;
  onRenameVideo: (video: FileInfo, newName: string) => Promise<void>;
}

export const PlaylistSidebar = ({
  videos,
  playingVideo,
  sortField,
  sortOrder,
  playbackMode,
  onSetSortField,
  onSetSortOrder,
  onCyclePlaybackMode,
  onClosePlaylist,
  onSelectVideo,
  onDeleteVideo,
  onRenameVideo
}: PlaylistSidebarProps) => {
  const { t } = useTranslation();

  return (
    <aside className="w-[300px] border-l border-outline-variant bg-surface flex flex-col shrink-0 h-full">
      <div className="p-md border-b border-outline-variant flex justify-between items-center bg-surface-container-lowest">
        <p className="font-label-caps text-label-caps tracking-widest text-on-surface-variant">{t('playlist') || 'PLAYLIST'}</p>
        <div className="flex items-center space-x-1">
          <button 
            className="flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors border border-outline-variant/50 w-6 h-6 rounded-sm hover:bg-surface-container-high mr-1"
            onClick={onClosePlaylist}
            title="Hide Playlist"
          >
            <PanelRightClose size={12} strokeWidth={2} />
          </button>
          <button 
            className="flex items-center space-x-1 text-on-surface-variant hover:text-primary transition-colors border border-outline-variant/50 px-2 py-1 rounded-sm hover:bg-surface-container-high"
            onClick={onCyclePlaybackMode}
            title={`Playback Mode: ${playbackMode}`}
          >
            {playbackMode === 'sequential' && <ArrowRight size={12} strokeWidth={2} />}
            {playbackMode === 'loop_list' && <Repeat size={12} strokeWidth={2} />}
            {playbackMode === 'loop_single' && <Repeat1 size={12} strokeWidth={2} />}
            {playbackMode === 'play_once' && <Pause size={12} strokeWidth={2} />}
          </button>
          <div className="w-px h-4 bg-outline-variant/50 mx-1"></div>
          <button 
            className="flex items-center space-x-1 text-on-surface-variant hover:text-primary transition-colors border border-outline-variant/50 px-2 py-1 rounded-sm hover:bg-surface-container-high"
            onClick={() => onSetSortField(sortField === 'name' ? 'size' : 'name')}
            title="Sort By Field"
          >
            {sortField === 'name' ? <Type size={12} strokeWidth={2} /> : <HardDrive size={12} strokeWidth={2} />}
            <span className="font-label-caps text-[10px] uppercase tracking-wider">
              {sortField}
            </span>
          </button>
          <button 
            className="flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors border border-outline-variant/50 w-6 h-6 rounded-sm hover:bg-surface-container-high"
            onClick={() => onSetSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            title="Toggle Sort Order"
          >
            {sortOrder === 'asc' ? <ArrowUp size={12} strokeWidth={2} /> : <ArrowDown size={12} strokeWidth={2} />}
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto scroll-smooth">
        {videos.map((video) => (
          <PlaylistItem 
            key={video.path}
            video={video}
            isPlaying={video.path === playingVideo.path}
            onSelect={onSelectVideo}
            onDelete={onDeleteVideo}
            onRename={onRenameVideo}
          />
        ))}
      </div>
    </aside>
  );
};
