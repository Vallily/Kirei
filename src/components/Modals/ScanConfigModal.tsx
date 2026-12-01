import { useState } from "react";
import type { FileType } from "../../types";
import { Film, Image as ImageIcon, Music, Archive, Package, FileText, ChevronRight, Infinity } from "lucide-react";
import { useToast } from "../UI/Toast";

interface ScanConfigModalProps {
  initialTypes: FileType[];
  onConfirm: (types: FileType[]) => void;
  onCancel: () => void;
  maxDepth: number;
  maxItems: number;
  onChangeMaxDepth: (val: number) => void;
  onChangeMaxItems: (val: number) => void;
}

export const ScanConfigModal = ({
  initialTypes,
  onConfirm,
  onCancel,
  maxDepth,
  maxItems,
  onChangeMaxDepth,
  onChangeMaxItems
}: ScanConfigModalProps) => {
  const { showToast } = useToast();
  const [selectedTypes, setSelectedTypes] = useState<FileType[]>(initialTypes);
  
  // Local state for infinite checkboxes
  const [isDepthInfinite, setIsDepthInfinite] = useState(maxDepth > 1000);
  const [isItemsInfinite, setIsItemsInfinite] = useState(maxItems > 10000);

  const toggleTargetType = (type: FileType, isSupported: boolean) => {
    if (!isSupported) {
      showToast('该类型暂不支持 (Not supported yet)', 'info');
      return;
    }
    setSelectedTypes(prev => 
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  const handleConfirm = () => {
    if (selectedTypes.length === 0) {
      showToast('请至少选择一种文件类型', 'error');
      return;
    }
    
    // Apply infinite values before confirming
    if (isDepthInfinite) onChangeMaxDepth(9999999);
    if (isItemsInfinite) onChangeMaxItems(9999999);
    
    onConfirm(selectedTypes);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      
      <div className="relative w-full max-w-2xl bg-surface border border-outline-variant rounded-2xl shadow-2xl p-10 overflow-hidden flex flex-col gap-10">
        
        {/* Title */}
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-medium tracking-widest text-on-surface">您想要扫描哪些文件？</h2>
          <p className="text-sm tracking-widest text-on-surface-variant opacity-80">请选择目标类型，程序将为您过滤并展示结果</p>
        </div>

        {/* Types Grid */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { type: 'Video' as FileType, icon: Film, label: '视频', supported: true },
            { type: 'Image' as FileType, icon: ImageIcon, label: '图片', supported: true },
            { type: 'Audio' as FileType, icon: Music, label: '音频', supported: true },
            { type: 'Archive' as FileType, icon: Archive, label: '压缩包', supported: false },
            { type: 'Installer' as FileType, icon: Package, label: '安装包', supported: false },
            { type: 'Document' as FileType, icon: FileText, label: '文档', supported: false },
          ].map(({ type, icon: Icon, label, supported }) => {
            const isSelected = selectedTypes.includes(type);
            return (
              <button 
                key={type}
                onClick={() => toggleTargetType(type, supported)}
                className={`flex flex-col items-center justify-center p-6 rounded-xl border transition-all duration-300 ${
                  supported 
                    ? isSelected 
                      ? 'bg-primary/10 border-primary text-primary shadow-sm scale-105' 
                      : 'bg-surface border-outline-variant text-on-surface hover:bg-surface-container hover:border-outline'
                    : 'bg-surface/50 border-outline-variant/30 text-on-surface-variant/30 cursor-not-allowed opacity-60'
                }`}
              >
                <Icon size={32} className="mb-3 opacity-90" strokeWidth={1.5} />
                <span className="font-medium tracking-widest text-sm">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Advanced Config */}
        <div className="flex gap-8 border-t border-outline-variant/50 pt-8">
          <div className="flex-1 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-label-caps tracking-widest text-on-surface-variant">穿透深度 (Max Depth)</label>
              <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={isDepthInfinite}
                  onChange={e => setIsDepthInfinite(e.target.checked)}
                  className="rounded border-outline-variant text-primary focus:ring-primary accent-primary"
                />
                无限
              </label>
            </div>
            <div className="relative">
              <input 
                type="number" 
                value={isDepthInfinite ? '' : maxDepth} 
                onChange={e => onChangeMaxDepth(Number(e.target.value))}
                disabled={isDepthInfinite}
                className="w-full bg-surface-container border border-outline-variant rounded-lg px-4 py-2 text-on-surface focus:outline-none focus:border-primary transition-colors disabled:opacity-50"
                placeholder={isDepthInfinite ? '∞' : ''}
              />
              {isDepthInfinite && <Infinity className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant" size={18} />}
            </div>
          </div>

          <div className="flex-1 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-label-caps tracking-widest text-on-surface-variant">最大读取数 (Max Items)</label>
              <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={isItemsInfinite}
                  onChange={e => setIsItemsInfinite(e.target.checked)}
                  className="rounded border-outline-variant text-primary focus:ring-primary accent-primary"
                />
                无限
              </label>
            </div>
            <div className="relative">
              <input 
                type="number" 
                value={isItemsInfinite ? '' : maxItems} 
                onChange={e => onChangeMaxItems(Number(e.target.value))}
                disabled={isItemsInfinite}
                className="w-full bg-surface-container border border-outline-variant rounded-lg px-4 py-2 text-on-surface focus:outline-none focus:border-primary transition-colors disabled:opacity-50"
                placeholder={isItemsInfinite ? '∞' : ''}
              />
              {isItemsInfinite && <Infinity className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant" size={18} />}
            </div>
          </div>
        </div>

        {/* Action */}
        <div className="flex justify-center pt-4">
          <button 
            disabled={selectedTypes.length === 0}
            onClick={handleConfirm}
            className="group relative overflow-hidden bg-on-surface text-surface px-16 py-4 rounded-full font-medium tracking-widest hover:bg-on-surface-variant transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl flex items-center gap-3"
          >
            <span>选择文件夹并扫描</span>
            <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

      </div>
    </div>
  );
};
