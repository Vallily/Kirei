import { useState, useEffect, useMemo, useRef } from "react";
import "./index.css";

import type { FileInfo, FileType, FolderSummary } from "./types";
import { useVideoScanner, buildFolderTree } from "./hooks/useVideoScanner";
import { useThumbnailQueue } from "./hooks/useThumbnailQueue";
import { useFileOperations } from "./hooks/useFileOperations";
import { ChevronRight, Settings } from "lucide-react";
import { formatSize } from "./utils/format";

import { TopNav } from "./components/Layout/TopNav";
import { TitleBar } from "./components/Layout/TitleBar";
import { UnifiedSidebar } from "./components/Sidebar/UnifiedSidebar";
import { WorkspaceView } from "./components/Main/WorkspaceView";
import { SettingsView } from "./components/Main/SettingsView";
import type { SortField, SortOrder } from "./components/Main/SortControls";
import { PlayerModal } from "./components/Player/PlayerModal";
import { ImageViewerLayout } from "./components/Player/ImageViewerLayout";
import { ScanConfigModal } from "./components/Modals/ScanConfigModal";
import { ContextMenu, type ContextMenuData } from "./components/UI/ContextMenu";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { useTranslation } from './i18n/TranslationContext';


function App() {
  const { t } = useTranslation();
  const [theme, setTheme] = useState(() => localStorage.getItem("kirei-theme") || "washi");
  const [playingVideo, setPlayingVideo] = useState<FileInfo | null>(null);
  
  // Wizard & Tab State
  const [targetTypes, setTargetTypes] = useState<FileType[]>(['Video']);
  const [activeTab, setActiveTab] = useState<FileType>('Video');
  const [lockedFiles, setLockedFiles] = useState<Set<string>>(new Set());
  const [expandedAudioPath, setExpandedAudioPath] = useState<string | null>(null);
  const [skipDeleteConfirm, setSkipDeleteConfirm] = useState(false);
  
  // App Navigation State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isScanConfigOpen, setIsScanConfigOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'theme' | 'tasks' | 'cache' | 'extensions'>('theme');
  const [viewModes, setViewModes] = useState<Record<string, 'grid' | 'list'>>(() => {
    try {
      const saved = localStorage.getItem("kirei-view-modes");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      Video: 'grid',
      Image: 'grid',
      Audio: 'list'
    };
  });
  const currentViewMode = activeTab === 'Audio' ? 'list' : (viewModes[activeTab as string] || 'grid');

  const [contextMenu, setContextMenu] = useState<ContextMenuData | null>(null);

  const handleSetViewMode = (mode: 'grid' | 'list') => {
    setViewModes(prev => {
      const next = { ...prev, [activeTab as string]: mode };
      localStorage.setItem("kirei-view-modes", JSON.stringify(next));
      return next;
    });
  };

  // Sorting
  const [sortField, setSortField] = useState<SortField>(() => (localStorage.getItem("kirei-sort-field") as SortField) || 'time');
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => (localStorage.getItem("kirei-sort-order") as SortOrder) || 'desc');

  const handleSetSortField = (field: SortField) => {
    setSortField(field);
    localStorage.setItem("kirei-sort-field", field);
  };

  const handleSetSortOrder = (order: SortOrder) => {
    setSortOrder(order);
    localStorage.setItem("kirei-sort-order", order);
  };

  // Scan Limits
  const [maxDepth, setMaxDepth] = useState(() => Number(localStorage.getItem("kirei-max-depth")) || 5);
  const [maxItems, setMaxItems] = useState(() => Number(localStorage.getItem("kirei-max-items")) || 500);
  const [includeSubDirStats, setIncludeSubDirStats] = useState(() => localStorage.getItem("kirei-include-subdir-stats") !== 'false');
  const [copyMode, setCopyMode] = useState<'pixel'|'file'>(() => (localStorage.getItem("kirei-copy-mode") as 'pixel'|'file') || 'pixel');

  const handleIncludeSubDirStatsChange = (val: boolean) => {
    setIncludeSubDirStats(val);
    localStorage.setItem("kirei-include-subdir-stats", val.toString());
  };

  const handleMaxDepthChange = (val: number) => {
    setMaxDepth(val);
    localStorage.setItem("kirei-max-depth", val.toString());
  };

  const handleMaxItemsChange = (val: number) => {
    setMaxItems(val);
    localStorage.setItem("kirei-max-items", val.toString());
  };

  // Hooks
  const { 
    thumbQueue, thumbnails, thumbErrors, 
    prioritizeThumbnail, resetQueue, migrateThumbnail, mergeQueue
  } = useThumbnailQueue();

  const {
    isScanning, currentScanPath, scanResult, setScanResult, 
    selectedFolder, setSelectedFolder, 
    rootPath, handleSelectFolder, handleRescan, cancelScan, silentRescanRoot
  } = useVideoScanner(
    () => { setSkipDeleteConfirm(false); },
    (result) => resetQueue(result.files.filter(v => v.file_type === 'Video').map(v => v.path)),
    maxDepth,
    maxItems,
    targetTypes
  );


  const handleDirectoryChangeRef = useRef<(() => void) | null>(null);
  
  handleDirectoryChangeRef.current = async () => {
    const result = await silentRescanRoot();
    if (result) {
      const now = Date.now() / 1000;
      const newlyModified = new Set<string>();
      const readyVideos: string[] = [];

      result.files.forEach(f => {
        // Delay processing for files modified in the last 3 seconds
        if (now - f.modified_time < 3) {
          newlyModified.add(f.path);
        } else {
          if (f.file_type === 'Video') readyVideos.push(f.path);
        }
      });

      if (newlyModified.size > 0) {
        setLockedFiles(prev => new Set([...prev, ...newlyModified]));
        
        setTimeout(() => {
          setLockedFiles(prev => {
            const next = new Set(prev);
            newlyModified.forEach(p => next.delete(p));
            return next;
          });
          
          const videosToMerge = result.files.filter(f => newlyModified.has(f.path) && f.file_type === 'Video').map(f => f.path);
          
          if (videosToMerge.length > 0) mergeQueue(videosToMerge);
        }, 1000);
      }

      if (readyVideos.length > 0) mergeQueue(readyVideos);
    }
  };

  useEffect(() => {
    if (!rootPath) {
      invoke("unwatch_directory").catch(console.error);
      return;
    }
    invoke("watch_directory", { path: rootPath, targetTypes }).catch(console.error);
    
    let debounceTimer: any = null;
    const unlisten = listen("directory-changed", () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
         if (handleDirectoryChangeRef.current) handleDirectoryChangeRef.current();
      }, 500);
    });
    
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unlisten.then(f => f());
      invoke("unwatch_directory").catch(console.error);
    };
  }, [rootPath, targetTypes]);

  // Sync active tab when scan completes
  const { handleDelete, handleRename } = useFileOperations(
    scanResult, setScanResult, playingVideo, setPlayingVideo, migrateThumbnail
  );

  const availableTypes = useMemo(() => {
    if (!scanResult) return targetTypes;
    return targetTypes.filter(type => scanResult.files.some(f => f.file_type === type));
  }, [scanResult, targetTypes]);

  useEffect(() => {
    if (scanResult && !availableTypes.includes(activeTab as any) && availableTypes.length > 0) {
      setActiveTab(availableTypes[0]);
    }
  }, [scanResult, availableTypes, activeTab]);

  // Keep folder selection on tab switch
  useEffect(() => {
    if (scanResult) {
      const activeFiles = scanResult.files.filter(v => v.file_type === activeTab);
      const activeFolders = new Set(activeFiles.map(f => f.parent_dir));
      
      setSelectedFolder(prev => {
        if (prev && activeFolders.has(prev)) return prev;
        return activeFolders.size > 0 ? Array.from(activeFolders).sort()[0] : null;
      });
    }
  }, [activeTab, scanResult, setSelectedFolder]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const changeTheme = (newTheme: string) => {
    setTheme(newTheme);
    localStorage.setItem("kirei-theme", newTheme);
  };

  if (!scanResult && !isSettingsOpen) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center min-h-screen fade-in w-full bg-background relative select-none" data-tauri-drag-region>
        <div className="absolute top-0 right-0 w-full h-12 flex items-center justify-end z-[9999] pointer-events-none border-b border-transparent" data-tauri-drag-region>
          <button
            className="text-on-surface-variant hover:text-primary transition-colors h-full px-4 flex items-center pointer-events-auto"
            onClick={() => setIsSettingsOpen(true)}
            title="Settings"
          >
            <Settings size={20} />
          </button>
          <div className="pointer-events-auto">
            <TitleBar />
          </div>
        </div>
        <div className="text-center max-w-2xl w-full px-8" data-tauri-drag-region>
          <h2 className="font-display-lg text-[64px] font-bold tracking-tighter text-on-surface mb-2 pointer-events-none" data-tauri-drag-region>Kirei</h2>
          <p className="font-body-lg text-body-lg text-on-surface-variant tracking-widest mb-16 pointer-events-none" data-tauri-drag-region>{t('subtitle')}</p>
          
          {isScanning ? (
            <div className="flex flex-col items-center pt-8">
              <p className="font-mono-data text-xs text-on-surface-variant opacity-70 mb-4 max-w-md truncate" title={currentScanPath}>
                {t('scanningPath')}{currentScanPath}
              </p>
              <button 
                className="bg-surface-container-high text-on-surface-variant px-xl py-md font-label-caps text-label-caps hover:bg-danger hover:text-white transition-colors duration-300 tracking-[0.2em] flex items-center justify-center border border-outline-variant"
                onClick={cancelScan}
              >
                {t('cancelScan')}
              </button>
            </div>
          ) : (
            <div className="pt-8">
              <button 
                className="bg-primary text-on-primary px-12 py-4 font-label-caps text-label-caps hover:bg-on-surface-variant transition-colors duration-300 tracking-[0.2em] rounded inline-flex items-center gap-2 shadow-md hover:shadow-lg"
                onClick={() => setIsScanConfigOpen(true)}
              >
                开始扫描 <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>

        {isScanConfigOpen && (
          <ScanConfigModal 
            initialTypes={targetTypes}
            onConfirm={(types) => {
              setTargetTypes(types);
              setIsScanConfigOpen(false);
              handleSelectFolder(types);
            }}
            onCancel={() => setIsScanConfigOpen(false)}
            maxDepth={maxDepth}
            maxItems={maxItems}
            onChangeMaxDepth={handleMaxDepthChange}
            onChangeMaxItems={handleMaxItemsChange}
          />
        )}
        {contextMenu && (
          <ContextMenu
            data={contextMenu}
            onClose={() => setContextMenu(null)}
            onAction={(action, path) => handleContextMenuAction(action, path)}
          />
        )}
      </main>
    );
  }

  // Re-calculate folders based on activeTab files to fix the sidebar tree
  const activeFiles = scanResult ? scanResult.files.filter(v => v.file_type === activeTab) : [];
  
  // Create a minimal folder summary for tree building just from activeFiles
  const activeFolderMap = new Map<string, FolderSummary>();
  for (const f of activeFiles) {
    if (!activeFolderMap.has(f.parent_dir)) {
      activeFolderMap.set(f.parent_dir, {
        path: f.parent_dir,
        name: f.parent_dir.split('/').pop() || f.parent_dir,
        file_count: 0,
        total_size: 0
      });
    }
    const entry = activeFolderMap.get(f.parent_dir)!;
    entry.file_count += 1;
    entry.total_size += f.size;
  }
  const activeFolders = Array.from(activeFolderMap.values());
  
  const treeRoot = scanResult ? buildFolderTree(activeFolders.length > 0 ? activeFolders : scanResult.folders, rootPath, includeSubDirStats) : { path: '', name: 'root', children: {} };
  const currentVideos = activeFiles.filter(v => v.parent_dir === selectedFolder);

  const sortedVideos = [...currentVideos].sort((a, b) => {
    let diff = 0;
    if (sortField === 'name') diff = a.name.localeCompare(b.name);
    else if (sortField === 'time') diff = a.modified_time - b.modified_time;
    else if (sortField === 'size') diff = a.size - b.size;
    
    return sortOrder === 'asc' ? diff : -diff;
  });

  const totalSize = currentVideos.reduce((acc, curr) => acc + curr.size, 0);

  const currentRoot = rootPath.replace(/\\/g, '/').replace(/\/$/, '');
  const currentSelected = selectedFolder ? selectedFolder.replace(/\\/g, '/').replace(/\/$/, '') : '';
  const relativePath = currentSelected.startsWith(currentRoot) 
    ? currentSelected.slice(currentRoot.length) 
    : currentSelected;

  const handleContextMenuAction = async (action: string, path: string) => {
    if (action === 'reveal') {
      await invoke('show_in_explorer', { path });
    } else if (action === 'scan') {
      handleSelectFolder(targetTypes, path); // Use selected path as root
    } else {
      // Find the file to perform action on
      const file = scanResult?.files.find(f => f.path === path);
      if (file) {
        if (action === 'play') {
          if (file.file_type === 'Audio') {
            setExpandedAudioPath(prev => prev === file.path ? null : file.path);
          } else {
            setPlayingVideo(file);
          }
        } else if (action === 'rename') {
          handleRename(file, file.name); // Using handleRename starts the rename process
        } else if (action === 'delete') {
          handleDelete(file);
        } else if (action === 'copy') {
          if (copyMode === 'file' || file.file_type !== 'Image') {
            invoke('copy_file_to_clipboard', { path: file.path }).catch(console.error);
          } else {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.naturalWidth;
              canvas.height = img.naturalHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0);
                canvas.toBlob((blob) => {
                  if (blob) {
                    navigator.clipboard.write([new ClipboardItem({"image/png": blob})]).catch(console.error);
                  }
                }, 'image/png');
              }
            };
            img.src = convertFileSrc(file.path);
          }
        }
      }
    }
  };

  return (
    <div className="flex-col h-screen w-full flex text-on-surface bg-background font-body-md antialiased transition-colors duration-300 relative select-none">
      <TopNav 
        viewMode={currentViewMode}
        onViewModeChange={handleSetViewMode}
        onNavigateStartup={() => { 
          setScanResult(null); 
          setIsSettingsOpen(false); 
          resetQueue([]);
        }}
        onToggleSettings={() => setIsSettingsOpen(!isSettingsOpen)}
        isSettingsOpen={isSettingsOpen}
        sortField={sortField}
        sortOrder={sortOrder}
        onSetSortField={handleSetSortField}
        onSetSortOrder={handleSetSortOrder}
        onRescan={handleRescan}
        activeTab={activeTab}
        targetTypes={targetTypes}
        onSetActiveTab={setActiveTab}
      />

      <div className="flex-1 flex flex-col overflow-hidden relative">
        <div className="flex-1 flex overflow-hidden relative">
          <UnifiedSidebar 
          isSettingsOpen={isSettingsOpen}
          settingsTab={settingsTab}
          onSettingsTabChange={setSettingsTab}
          treeRoot={treeRoot}
          selectedFolder={selectedFolder}
          onSelectFolder={setSelectedFolder}
          onContextMenu={(e, type, path) => setContextMenu({ x: e.clientX, y: e.clientY, type, path })}
        />

        <div className="flex-1 bg-background h-full overflow-hidden flex flex-col relative">
          {!isSettingsOpen ? (
            <WorkspaceView
              key={JSON.stringify([selectedFolder, activeTab])}
              viewMode={currentViewMode}
              videos={sortedVideos}
              thumbnails={thumbnails}
              thumbErrors={thumbErrors}
              onPrioritizeThumbnail={prioritizeThumbnail}
              onPlayVideo={setPlayingVideo}
              onRenameVideo={handleRename}
              onDeleteVideo={(_, video) => handleDelete(video)}
              onContextMenu={(e, type, path) => setContextMenu({ x: e.clientX, y: e.clientY, type, path })}
              expandedAudioPath={expandedAudioPath}
              onToggleAudio={(path) => setExpandedAudioPath(prev => prev === path ? null : path)}
              lockedFiles={lockedFiles}
            />
          ) : (
            <SettingsView
              project={{ root: scanResult ? rootPath : "", files: scanResult?.files ?? [] }}
              settingsTab={settingsTab}
              theme={theme}
              onChangeTheme={changeTheme}
              maxDepth={maxDepth}
              maxItems={maxItems}
              includeSubDirStats={includeSubDirStats}
              onChangeMaxDepth={handleMaxDepthChange}
              onChangeMaxItems={handleMaxItemsChange}
              onChangeIncludeSubDirStats={handleIncludeSubDirStatsChange}
              stats={{
                total: scanResult?.files.length || 0,
                completed: Object.keys(thumbnails).length,
                failed: Object.keys(thumbErrors).length,
                queued: thumbQueue.length
              }}
              copyMode={copyMode}
              onChangeCopyMode={(val) => {
                setCopyMode(val);
                localStorage.setItem("kirei-copy-mode", val);
              }}
            />
          )}
          
          {/* Main Area StatusBar */}
          {!isSettingsOpen && rootPath && (
            <div className="h-7 border-t border-outline-variant bg-surface flex items-center justify-between px-margin shrink-0 font-mono-data text-[11px] text-on-surface-variant z-50 overflow-hidden">
              <div className="flex items-center space-x-1 truncate mr-4">
                <span className="bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium truncate shrink-0 max-w-[200px]" title={currentRoot}>{currentRoot}</span>
                {relativePath && <span className="truncate opacity-80" title={relativePath}>{relativePath}</span>}
              </div>
              <div className="flex items-center space-x-4 shrink-0">
                <span>{currentVideos.length} {t('items')}</span>
                <span className="text-primary font-medium">{formatSize(totalSize)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
      </div>

      {playingVideo && (
        <>
          {playingVideo.file_type === 'Video' && (
            <PlayerModal 
              playingVideo={playingVideo}
              currentVideos={currentVideos}
              onClose={() => setPlayingVideo(null)}
              onSelectVideo={setPlayingVideo}
              onDeleteVideo={handleDelete}
              onRenameVideo={handleRename}
              skipDeleteConfirm={skipDeleteConfirm}
              onSetSkipDeleteConfirm={setSkipDeleteConfirm}
            />
          )}
          {playingVideo.file_type === 'Image' && (
            <ImageViewerLayout 
              playingVideo={playingVideo}
              currentVideos={sortedVideos}
              onClose={() => setPlayingVideo(null)}
              onSelectVideo={setPlayingVideo}
              onDeleteVideo={handleDelete}
              onRenameVideo={handleRename}
              copyMode={copyMode}
              skipDeleteConfirm={skipDeleteConfirm}
              onSetSkipDeleteConfirm={setSkipDeleteConfirm}
            />
          )}
        </>
      )}

      {contextMenu && (
        <ContextMenu
          data={contextMenu}
          onClose={() => setContextMenu(null)}
          onAction={(action, path) => handleContextMenuAction(action, path)}
        />
      )}

    </div>
  );
}

export default App;
