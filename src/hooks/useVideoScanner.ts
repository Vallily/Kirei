import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open, message } from "@tauri-apps/plugin-dialog";
import type { ScanResult, FolderSummary, TreeNode, FileType } from "../types";

export function buildFolderTree(folders: FolderSummary[], rootPathRaw: string, includeSubDirStats: boolean = false): TreeNode {
  const rootPath = rootPathRaw.replace(/\\/g, '/').replace(/\/$/, '');
  const rootNode: TreeNode = {
    path: rootPathRaw,
    name: rootPath.split('/').pop() || rootPath,
    children: {}
  };

  for (const f of folders) {
    const fPath = f.path.replace(/\\/g, '/').replace(/\/$/, '');
    if (fPath === rootPath) {
      rootNode.meta = f;
      rootNode.path = f.path;
      continue;
    }
    
    if (fPath.startsWith(rootPath + '/')) {
      const rel = fPath.substring(rootPath.length + 1);
      const parts = rel.split('/');
      let current = rootNode;
      let currentAcc = rootPath;
      
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        currentAcc += '/' + part;
        if (!current.children[part]) {
          current.children[part] = {
            path: currentAcc,
            name: part,
            children: {}
          };
        }
        current = current.children[part];
      }
      current.meta = f;
      current.path = f.path; 
    }
  }

  function compressTree(node: TreeNode, isRoot: boolean = false): TreeNode {
    const childKeys = Object.keys(node.children);
    
    // 递归压缩子节点
    for (const key of childKeys) {
      node.children[key] = compressTree(node.children[key]);
    }
  
    // 重新获取 keys（因为引用没变，数量没变，但为了逻辑严谨）
    const newChildKeys = Object.keys(node.children);
    
    // 如果当前节点没有文件，且不是根节点，并且只有一个子节点，那么将它与子节点合并
    const hasNoFiles = !node.meta || node.meta.file_count === 0;
    
    if (hasNoFiles && !isRoot && newChildKeys.length === 1) {
      const singleChild = node.children[newChildKeys[0]];
      return {
        ...singleChild,
        name: node.name + '/' + singleChild.name
      };
    }
    
    return node;
  }

  const compressedRoot = compressTree(rootNode, true);
  
  // 递归计算文件个数和大小（后序遍历）
  function calculateStatsRecursive(node: TreeNode): { file_count: number; total_size: number } {
    let current_file_count = node.meta ? node.meta.file_count : 0;
    let current_total_size = node.meta ? node.meta.total_size : 0;
    
    // 如果没有 meta（例如生成的父级空壳节点），也必须初始化它，否则在关闭开关时侧边栏会报错或者不显示
    if (!node.meta) {
      node.meta = {
        path: node.path,
        name: node.name,
        file_count: 0,
        total_size: 0
      };
    }

    // 后序遍历所有子目录
    const childKeys = Object.keys(node.children);
    for (const key of childKeys) {
      const childStats = calculateStatsRecursive(node.children[key]);
      if (includeSubDirStats) {
        current_file_count += childStats.file_count;
        current_total_size += childStats.total_size;
      }
    }

    if (includeSubDirStats) {
      // 覆盖 meta，将子目录叠加进自己
      node.meta.file_count = current_file_count;
      node.meta.total_size = current_total_size;
    }

    // 不管是否覆盖，返回值都是包含了整棵子树的总大小（供上层使用）
    return {
      file_count: current_file_count,
      total_size: current_total_size
    };
  }

  calculateStatsRecursive(compressedRoot);

  return compressedRoot;
}

export function useVideoScanner(
  onScanStart: () => void, 
  onScanComplete: (result: ScanResult) => void,
  maxDepth: number,
  maxItems: number,
  targetTypes: FileType[]
) {
  const [isScanning, setIsScanning] = useState(false);
  const [currentScanPath, setCurrentScanPath] = useState<string>("");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [rootPath, setRootPath] = useState<string>("");

  const handleScanPath = async (path: string, overrideTypes?: FileType[]) => {
    setIsScanning(true);
    setCurrentScanPath(path);
    onScanStart();
    
    const unlisten = await listen<string>("scan-progress", (event) => {
      setCurrentScanPath(event.payload);
    });

    try {
      const effectiveMaxDepth = maxDepth > 10 ? 9999999 : maxDepth;
      const effectiveMaxItems = maxItems > 2000 ? 9999999 : maxItems;
      const result: ScanResult = await invoke("scan_directory", { 
        path: path, 
        maxDepth: effectiveMaxDepth, 
        maxItems: effectiveMaxItems,
        targetTypes: overrideTypes || targetTypes
      });
      setRootPath(path);
      setScanResult(result);
      onScanComplete(result);
      
      if (result.folders.length > 0) {
        setSelectedFolder(result.folders[0].path);
      }
    } catch (err: any) {
      if (err === "SCAN_CANCELLED") {
          console.log("Scan cancelled by user.");
      } else {
          await message("扫描出错：" + err, { title: '错误', kind: 'error' });
      }
    } finally {
      unlisten();
      setIsScanning(false);
      setCurrentScanPath("");
    }
  };

  const handleSelectFolder = async (overrideTypes?: FileType[], directPath?: string) => {
    try {
      if (directPath) {
        await handleScanPath(directPath, overrideTypes);
        return;
      }
      const selected = await open({ directory: true, multiple: false });
      if (selected && typeof selected === 'string') {
        await handleScanPath(selected, overrideTypes);
      }
    } catch (err) {
      await message("操作失败：" + err, { title: '错误', kind: 'error' });
    }
  };

  const handleRescan = async () => {
    const targetPath = selectedFolder || rootPath;
    if (!targetPath) return;

    setIsScanning(true);
    setCurrentScanPath(targetPath);
    onScanStart();
    
    const unlisten = await listen<string>("scan-progress", (event) => {
      setCurrentScanPath(event.payload);
    });

    try {
      const effectiveMaxDepth = maxDepth > 10 ? 9999999 : maxDepth;
      const effectiveMaxItems = maxItems > 2000 ? 9999999 : maxItems;
      const result: ScanResult = await invoke("scan_directory", { 
        path: targetPath, 
        maxDepth: effectiveMaxDepth, 
        maxItems: effectiveMaxItems,
        targetTypes
      });
      
      if (targetPath === rootPath) {
        setScanResult(result);
        onScanComplete(result);
      } else {
        setScanResult(prev => {
          if (!prev) return result;
          
          const isInsideTarget = (p: string) => {
            const normalizedP = p.replace(/\\/g, '/');
            const normalizedT = targetPath.replace(/\\/g, '/');
            return normalizedP === normalizedT || normalizedP.startsWith(normalizedT + '/');
          };

          const newFolders = prev.folders.filter(f => !isInsideTarget(f.path)).concat(result.folders);
          newFolders.sort((a, b) => a.path.localeCompare(b.path));
          
          const newFiles = prev.files.filter(v => !isInsideTarget(v.path)).concat(result.files);
          
          const merged = { folders: newFolders, files: newFiles };
          // For thumbnails resetting, we pass the merged result, though it might reset everything.
          onScanComplete(merged);
          return merged;
        });
      }
    } catch (err: any) {
      if (err === "SCAN_CANCELLED") {
          console.log("Scan cancelled by user.");
      } else {
          await message("扫描出错：" + err, { title: '错误', kind: 'error' });
      }
    } finally {
      unlisten();
      setIsScanning(false);
      setCurrentScanPath("");
    }
  };

  const cancelScan = async () => {
    try {
      await invoke("cancel_scan");
    } catch (e) {
      console.error(e);
    }
  };

  const silentRescanRoot = async () => {
    if (!rootPath) return null;
    try {
      const effectiveMaxDepth = maxDepth > 10 ? 9999999 : maxDepth;
      const effectiveMaxItems = maxItems > 2000 ? 9999999 : maxItems;
      const result: ScanResult = await invoke("scan_directory", { 
        path: rootPath, 
        maxDepth: effectiveMaxDepth, 
        maxItems: effectiveMaxItems,
        targetTypes
      });
      
      setScanResult(result);
      return result;
    } catch (err) {
      console.error("Silent rescan failed:", err);
      return null;
    }
  };

  return {
    isScanning,
    currentScanPath,
    scanResult,
    setScanResult,
    selectedFolder,
    setSelectedFolder,
    rootPath,
    handleSelectFolder,
    handleRescan,
    cancelScan,
    silentRescanRoot
  };
}
