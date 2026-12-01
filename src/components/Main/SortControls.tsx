import { Clock, FileType, LayoutList, ArrowDownAZ, ArrowUpAZ } from "lucide-react";

export type SortField = 'name' | 'time' | 'size';
export type SortOrder = 'asc' | 'desc';

interface SortControlsProps {
  sortField: SortField;
  sortOrder: SortOrder;
  onToggleSort: (field: SortField) => void;
}

export const SortControls = ({ sortField, sortOrder, onToggleSort }: SortControlsProps) => {
  return (
    <div className="sort-controls">
      <button className={`sort-btn ${sortField === 'time' ? 'active' : ''}`} onClick={() => onToggleSort('time')}>
        <Clock size={14} /> 时间 {sortField === 'time' && (sortOrder === 'asc' ? <ArrowUpAZ size={14}/> : <ArrowDownAZ size={14}/>)}
      </button>
      <button className={`sort-btn ${sortField === 'size' ? 'active' : ''}`} onClick={() => onToggleSort('size')}>
        <FileType size={14} /> 大小 {sortField === 'size' && (sortOrder === 'asc' ? <ArrowUpAZ size={14}/> : <ArrowDownAZ size={14}/>)}
      </button>
      <button className={`sort-btn ${sortField === 'name' ? 'active' : ''}`} onClick={() => onToggleSort('name')}>
        <LayoutList size={14} /> 名称 {sortField === 'name' && (sortOrder === 'asc' ? <ArrowUpAZ size={14}/> : <ArrowDownAZ size={14}/>)}
      </button>
    </div>
  );
};
