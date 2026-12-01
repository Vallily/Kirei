export type FileType = 'Video' | 'Image' | 'Audio' | 'Installer' | 'Archive' | 'Text' | 'Unknown';

export type FileInfo = {
  name: string;
  path: string;
  size: number;
  parent_dir: string;
  modified_time: number;
  file_type: FileType;
};

export type FolderSummary = {
  path: string;
  name: string;
  file_count: number;
  total_size: number;
};

export type ScanResult = {
  folders: FolderSummary[];
  files: FileInfo[];
};

export type TreeNode = {
  path: string;
  name: string;
  meta?: FolderSummary;
  children: Record<string, TreeNode>;
};
