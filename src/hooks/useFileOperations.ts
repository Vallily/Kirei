import { invoke } from "@tauri-apps/api/core";
import { message } from "@tauri-apps/plugin-dialog";
import type { FileInfo, ScanResult } from "../types";

export function useFileOperations(
  scanResult: ScanResult | null,
  setScanResult: (result: ScanResult) => void,
  playingVideo: FileInfo | null,
  setPlayingVideo: (v: FileInfo | null) => void,
  migrateThumbnail: (oldPath: string, newPath: string) => void
) {

  const handleDelete = async (video: FileInfo, keepPlaying: boolean = false) => {
    try {
      await invoke("move_to_trash", { path: video.path });
      if (scanResult) {
        setScanResult({
          folders: scanResult.folders,
          files: scanResult.files.filter(v => v.path !== video.path)
        });
      }
      if (!keepPlaying && playingVideo?.path === video.path) {
        setPlayingVideo(null);
      }
    } catch (err: any) {
      console.error("Failed to delete file:", err);
      await message("删除失败: " + err, { title: '错误', kind: 'error' });
    }
  };

  const handleRename = async (video: FileInfo, newName: string) => {
    if (!newName || newName === video.name) return;
    try {
      const newPath = await invoke<string>("rename_video", { oldPath: video.path, newName });
      if (scanResult) {
        setScanResult({
          folders: scanResult.folders,
          files: scanResult.files.map(v => v.path === video.path ? { ...v, path: newPath, name: newName } : v)
        });
      }
      if (playingVideo?.path === video.path) {
        setPlayingVideo({ ...playingVideo, path: newPath, name: newName });
      }
      migrateThumbnail(video.path, newPath);
    } catch (err: any) {
      console.error("Failed to rename file:", err);
      await message("重命名失败: " + err, { title: '错误', kind: 'error' });
    }
  };

  return {
    handleDelete,
    handleRename
  };
}
