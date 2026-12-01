import type { ScanContext } from './ExtensionFrame';
import { ExtensionsView } from './ExtensionsView';
import { useTranslation } from '../../i18n/TranslationContext';
import { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useToast } from '../UI/Toast';
import { ConfirmModal } from '../Modals/ConfirmModal';

interface SettingsViewProps {
  project: ScanContext;
  settingsTab: 'theme' | 'tasks' | 'cache' | 'extensions';
  theme: string;
  onChangeTheme: (theme: string) => void;
  maxDepth: number;
  maxItems: number;
  includeSubDirStats: boolean;
  onChangeMaxDepth: (depth: number) => void;
  onChangeMaxItems: (items: number) => void;
  onChangeIncludeSubDirStats: (val: boolean) => void;
  stats: {
    total: number;
    completed: number;
    failed: number;
    queued: number;
  };
  copyMode: 'pixel' | 'file';
  onChangeCopyMode: (val: 'pixel' | 'file') => void;
}

export const SettingsView = ({
  project,
  settingsTab,
  theme,
  onChangeTheme,
  maxDepth,
  maxItems,
  includeSubDirStats,
  onChangeMaxDepth,
  onChangeMaxItems,
  onChangeIncludeSubDirStats,
  stats,
  copyMode,
  onChangeCopyMode,
}: SettingsViewProps) => {
  const { lang, setLang, t } = useTranslation();
  const { showToast } = useToast();
  
  const [cacheSizes, setCacheSizes] = useState<Record<string, number>>({});
  const [isClearing, setIsClearing] = useState<string | null>(null);
  
  const [confirmState, setConfirmState] = useState<{ isOpen: boolean; type: string | null }>({ isOpen: false, type: null });

  const loadCacheSizes = async () => {
    try {
      const sizes = await invoke<Record<string, number>>('get_cache_sizes');
      setCacheSizes(sizes);
    } catch (e) {
      console.error('Failed to load cache sizes', e);
    }
  };

  useEffect(() => {
    if (settingsTab === 'cache') {
      loadCacheSizes();
    }
  }, [settingsTab]);

  const handleClearCacheConfirm = (type: string) => {
    setConfirmState({ isOpen: true, type });
  };

  const handleClearCache = async (type: string) => {
    setIsClearing(type);
    try {
      await invoke('clear_cache', { cacheType: type });
      await loadCacheSizes();
      showToast('缓存已清理完毕', 'success');
    } catch (e) {
      console.error('Failed to clear cache', e);
      showToast('清理失败，请重试', 'error');
    } finally {
      setIsClearing(null);
      setConfirmState({ isOpen: false, type: null });
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const progressPercent = stats.total > 0 ? ((stats.completed + stats.failed) / stats.total) * 100 : 0;

  if (settingsTab === 'extensions') return <ExtensionsView project={project} />;

  return (
    <div className="absolute inset-0 bg-background flex flex-col overflow-y-auto p-xl fade-in" id="view-settings">
      
      {/* General Settings Tab */}
      {settingsTab === 'theme' && (
        <div className="max-w-2xl w-full" id="settings-general">
          <h2 className="font-display-lg text-3xl tracking-tight mb-xl">{t('general')}</h2>
          <div className="space-y-xl">
            {/* Theme */}
            <div>
              <h3 className="font-label-caps text-label-caps text-outline mb-md">{t('themePreference')}</h3>
              <div className="flex space-x-md">
                <button
                  className={`w-32 py-md border flex flex-col items-center justify-center transition-colors bg-surface group ${theme === 'yuki' ? 'border-primary' : 'border-outline-variant hover:border-primary'}`}
                  onClick={() => onChangeTheme('yuki')}
                >
                  <span className={`w-6 h-6 rounded-full border border-outline bg-[#FCFCFC] mb-sm ${theme === 'yuki' ? 'border-primary' : 'group-hover:border-primary'}`}></span>
                  <span className="font-body-md text-sm text-on-surface font-medium">Yuki</span>
                </button>
                <button
                  className={`w-32 py-md border flex flex-col items-center justify-center transition-colors bg-surface group ${theme === 'sumi' ? 'border-primary' : 'border-outline-variant hover:border-primary'}`}
                  onClick={() => onChangeTheme('sumi')}
                >
                  <span className={`w-6 h-6 rounded-full border border-outline bg-[#121212] mb-sm ${theme === 'sumi' ? 'border-primary' : 'group-hover:border-primary'}`}></span>
                  <span className="font-body-md text-sm text-on-surface font-medium">Sumi</span>
                </button>
                <button
                  className={`w-32 py-md border flex flex-col items-center justify-center transition-colors bg-surface group ${theme === 'washi' ? 'border-primary' : 'border-outline-variant hover:border-primary'}`}
                  onClick={() => onChangeTheme('washi')}
                >
                  <span className={`w-6 h-6 rounded-full border border-outline bg-[#F4F1EB] mb-sm ${theme === 'washi' ? 'border-primary' : 'group-hover:border-primary'}`}></span>
                  <span className="font-body-md text-sm text-on-surface font-medium">Washi</span>
                </button>
              </div>
            </div>
            
            {/* Language */}
            <div>
              <h3 className="font-label-caps text-label-caps text-outline mb-md">{t('language')}</h3>
              <div className="w-64 border border-outline-variant bg-surface divide-y divide-outline-variant">
                <button 
                  className={`w-full text-left px-md py-sm hover:bg-surface-container-high transition-colors font-body-md text-sm ${lang === 'en' ? 'text-primary font-medium' : 'text-on-surface-variant'}`}
                  onClick={() => setLang('en')}
                >
                  English
                </button>
                <button 
                  className={`w-full text-left px-md py-sm hover:bg-surface-container-high transition-colors font-body-md text-sm ${lang === 'ja' ? 'text-primary font-medium' : 'text-on-surface-variant'}`}
                  onClick={() => setLang('ja')}
                >
                  日本語 (Japanese)
                </button>
                <button 
                  className={`w-full text-left px-md py-sm hover:bg-surface-container-high transition-colors font-body-md text-sm ${lang === 'zh' ? 'text-primary font-medium' : 'text-on-surface-variant'}`}
                  onClick={() => setLang('zh')}
                >
                  简体中文 (Chinese)
                </button>
              </div>
            </div>

            {/* Copy Mode */}
            <div>
              <h3 className="font-label-caps text-label-caps text-outline mb-md">{t('imageCopyMode') || '图片复制模式'}</h3>
              <div className="w-80 border border-outline-variant bg-surface divide-y divide-outline-variant">
                <button 
                  className={`w-full text-left px-md py-sm hover:bg-surface-container-high transition-colors font-body-md text-sm ${copyMode === 'pixel' ? 'text-primary font-medium' : 'text-on-surface-variant'}`}
                  onClick={() => onChangeCopyMode('pixel')}
                >
                  图像像素 (兼容性强)
                </button>
                <button 
                  className={`w-full text-left px-md py-sm hover:bg-surface-container-high transition-colors font-body-md text-sm ${copyMode === 'file' ? 'text-primary font-medium' : 'text-on-surface-variant'}`}
                  onClick={() => onChangeCopyMode('file')}
                >
                  文件路径 (无损/支持资源管理器)
                </button>
              </div>
            </div>

          </div>

          {/* Scan Limits */}
          <div className="mt-xl">
            <h3 className="font-label-caps text-label-caps text-outline mb-md">{t('scanLimits')}</h3>
            <div className="space-y-xl max-w-sm">
              <div>
                <div className="flex justify-between mb-sm">
                  <label className="font-body-md text-sm text-on-surface">{t('maxDepth')}</label>
                  <span className="font-mono-data text-sm text-primary">{maxDepth > 10 ? t('infinity') : maxDepth}</span>
                </div>
                <input 
                  type="range" min="1" max="11" step="1" 
                  value={maxDepth} 
                  onChange={(e) => onChangeMaxDepth(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <p className="text-xs text-on-surface-variant mt-1">{t('maxDepthDesc')}</p>
              </div>

              <div>
                <div className="flex justify-between mb-sm">
                  <label className="font-body-md text-sm text-on-surface">{t('maxItems')}</label>
                  <span className="font-mono-data text-sm text-primary">{maxItems > 2000 ? t('infinity') : maxItems}</span>
                </div>
                <input 
                  type="range" min="100" max="2100" step="100" 
                  value={maxItems} 
                  onChange={(e) => onChangeMaxItems(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <p className="text-xs text-on-surface-variant mt-1">{t('maxItemsDesc')}</p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="font-body-md text-sm text-on-surface flex-1">{t('includeSubfolders')}</label>
                  <button 
                    onClick={() => onChangeIncludeSubDirStats(!includeSubDirStats)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${includeSubDirStats ? 'bg-primary' : 'bg-surface-variant'}`}
                  >
                    <span 
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${includeSubDirStats ? 'translate-x-6' : 'translate-x-1'}`}
                    />
                  </button>
                </div>
                <p className="text-xs text-on-surface-variant mt-2">{t('includeSubfoldersDesc')}</p>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Tasks Settings Tab */}
      {settingsTab === 'tasks' && (
        <div className="max-w-2xl w-full" id="settings-tasks">
          <h2 className="font-display-lg text-3xl tracking-tight mb-xl">{t('taskList')}</h2>
          <div className="space-y-lg">
            <div className="border border-outline-variant bg-surface p-md">
              <div className="flex justify-between items-center mb-sm">
                <span className="font-body-md text-sm font-medium">{t('thumbnailGen')}</span>
                <span className="font-mono-data text-xs text-outline">{Math.round(progressPercent)}%</span>
              </div>
              <div className="w-full bg-surface-variant h-1 overflow-hidden">
                <div className="bg-primary h-full transition-all duration-300" style={{ width: `${progressPercent}%` }}></div>
              </div>
              <div className="flex justify-between mt-sm">
                <p className="font-mono-data text-xs text-on-surface-variant">{t('total')}: {stats.total}</p>
                <p className="font-mono-data text-xs text-on-surface-variant">{t('completed')}: <span className="text-primary">{stats.completed}</span></p>
                {stats.failed > 0 && <p className="font-mono-data text-xs text-danger">{t('failed')}: {stats.failed}</p>}
                <p className="font-mono-data text-xs text-on-surface-variant">{t('queued')}: {stats.queued}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cache Settings Tab */}
      {settingsTab === 'cache' && (
        <div className="space-y-6 fade-in max-w-2xl">
          <div className="bg-surface-container rounded-xl overflow-hidden border border-outline-variant shadow-sm">
            <div className="p-4 border-b border-outline-variant bg-surface-container-high/50">
              <h3 className="font-label-lg font-medium text-on-surface">本地缓存管理</h3>
              <p className="text-sm text-on-surface-variant mt-1">查看和清理应用程序生成的本地缓存文件，释放磁盘空间。</p>
            </div>
            <div className="p-4 space-y-4">
              
              <div className="flex items-center justify-between p-3 bg-surface rounded-lg border border-outline-variant">
                <div>
                  <h4 className="font-body-md text-on-surface">视频缩略图缓存</h4>
                  <p className="text-xs text-on-surface-variant mt-1">用于加速视频文件的封面显示 (.kirei_thumbnails)</p>
                  <div className="text-sm font-medium text-primary mt-1">{formatSize(cacheSizes['thumbnails'] || 0)}</div>
                </div>
                <button 
                  disabled={isClearing === 'thumbnails' || !cacheSizes['thumbnails']}
                  onClick={() => handleClearCacheConfirm('thumbnails')}
                  className="px-4 py-1.5 bg-danger/10 text-danger rounded-md hover:bg-danger/20 transition-colors text-sm font-medium disabled:opacity-50"
                >
                  {isClearing === 'thumbnails' ? '清理中...' : '清除'}
                </button>
              </div>

            </div>
          </div>
        </div>
      )}
      
      {confirmState.isOpen && confirmState.type && (
        <ConfirmModal
          title="清理缓存"
          message={`确定要清空该类型的缓存数据吗？`}
          onConfirm={() => handleClearCache(confirmState.type!)}
          onCancel={() => setConfirmState({ isOpen: false, type: null })}
        />
      )}
    </div>
  );
};

