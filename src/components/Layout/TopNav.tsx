import { useState } from 'react';

import { Grid, List, Settings, Clock, Type, HardDrive, ArrowUp, ArrowDown, RefreshCw } from 'lucide-react';
import type { SortField, SortOrder } from '../Main/SortControls';
import { useTranslation } from '../../i18n/TranslationContext';
import { TitleBar } from './TitleBar';
import type { FileType } from '../../types';
import { Film, Image as ImageIcon, Music } from 'lucide-react';

interface TopNavProps {
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  onNavigateStartup: () => void;
  onToggleSettings: () => void;
  isSettingsOpen: boolean;
  sortField: SortField;
  sortOrder: SortOrder;
  onSetSortField: (field: SortField) => void;
  onSetSortOrder: (order: SortOrder) => void;
  onRescan: () => void;
  activeTab?: FileType;
  targetTypes?: FileType[];
  onSetActiveTab?: (tab: FileType) => void;
}

export const TopNav = ({
  viewMode,
  onViewModeChange,
  onNavigateStartup,
  onToggleSettings,
  isSettingsOpen,
  sortField,
  sortOrder,
  onSetSortField,
  onSetSortOrder,
  onRescan,
  activeTab,
  targetTypes,
  onSetActiveTab,
}: TopNavProps) => {
  const { t } = useTranslation();
  const [isLogoPressed, setIsLogoPressed] = useState(false);

  const toggleSortField = () => {
    if (sortField === 'time') onSetSortField('name');
    else if (sortField === 'name') onSetSortField('size');
    else onSetSortField('time');
  };

  const toggleSortOrder = () => {
    onSetSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
  };

  const toggleViewMode = () => {
    onViewModeChange(viewMode === 'grid' ? 'list' : 'grid');
  };

  const handleLogoPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setIsLogoPressed(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLogoPointerUp = (e: React.PointerEvent) => {
    if (isLogoPressed) {
      setIsLogoPressed(false);
      e.currentTarget.releasePointerCapture(e.pointerId);
      onNavigateStartup();
    }
  };

  return (
    <header className="w-full z-50 flex justify-between items-center h-12 border-b border-outline-variant bg-background shrink-0 select-none" data-tauri-drag-region>
      <div className="flex items-center h-full">
        <div className="w-72 flex items-center justify-center shrink-0 border-r border-outline-variant h-full" data-tauri-drag-region>
          <button 
            className="font-headline-md text-headline-md tracking-tighter text-primary px-4 py-1 rounded-lg hover:bg-primary/10 transition-colors pointer-events-auto"
            onPointerDown={handleLogoPointerDown}
            onPointerUp={handleLogoPointerUp}
            title={t('returnHome')}
          >
            Kirei
          </button>
        </div>
        
        {!isSettingsOpen && (
          <div className="flex items-center space-x-2 pl-4 pointer-events-auto">
            {/* 重新扫描按钮 */}
            <button
              className="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high"
              onClick={onRescan}
              title={t('rescan')}
            >
              <RefreshCw size={16} />
            </button>

            {/* 排序字段 */}
              <button 
                className="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high"
                onClick={toggleSortField}
                title={`${t('sortBy')}${t(sortField)}`}
              >
                {sortField === 'time' ? <Clock size={16} /> : sortField === 'name' ? <Type size={16} /> : <HardDrive size={16} />}
              </button>
            
            {/* 排序方向 */}
              <button 
                className="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high"
                onClick={toggleSortOrder}
                title={t('toggleSortOrder')}
              >
                {sortOrder === 'asc' ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
              </button>
            
            {/* 视图模式 */}
            {activeTab !== 'Audio' && (
              <button
                className="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high"
                onClick={toggleViewMode}
                title={viewMode === 'grid' ? t('switchToListView') : t('switchToGridView')}
              >
                {viewMode === 'grid' ? <Grid size={16} /> : <List size={16} />}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Center Segmented Control for Tabs */}
      {!isSettingsOpen && targetTypes && targetTypes.length > 0 && onSetActiveTab && (
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center bg-surface-container border border-outline-variant rounded-full p-1 shadow-sm pointer-events-auto">
          {targetTypes.includes('Video') && (
            <button 
              className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium tracking-wider transition-all duration-300 ${activeTab === 'Video' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}
              onClick={() => onSetActiveTab('Video')}
            >
              <Film size={14} /> 视频
            </button>
          )}
          {targetTypes.includes('Image') && (
            <button 
              className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium tracking-wider transition-all duration-300 ${activeTab === 'Image' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}
              onClick={() => onSetActiveTab('Image')}
            >
              <ImageIcon size={14} /> 图片
            </button>
          )}
          {targetTypes.includes('Audio') && (
            <button 
              className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium tracking-wider transition-all duration-300 ${activeTab === 'Audio' ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}
              onClick={() => onSetActiveTab('Audio')}
            >
              <Music size={14} /> 音频
            </button>
          )}
        </div>
      )}

      <div className="flex items-center h-full">
        <button
          className={`text-primary hover:opacity-80 transition-opacity ${isSettingsOpen ? 'opacity-80' : ''} pointer-events-auto h-full px-4 flex items-center`}
          onClick={onToggleSettings}
          title="Settings"
        >
          <Settings size={20} />
        </button>
        <TitleBar />
      </div>
    </header>
  );
};
