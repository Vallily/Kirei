import { useState, useEffect, useCallback } from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";

export function useThumbnailQueue() {
  const [thumbQueue, setThumbQueue] = useState<string[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [thumbErrors, setThumbErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (thumbQueue.length === 0) return;
    let isCancelled = false;
    
    const processQueue = async () => {
      const path = thumbQueue[0];
      if (thumbnails[path] || thumbErrors[path]) {
        if (!isCancelled) setThumbQueue(q => q.slice(1));
        return;
      }

      try {
        const thumbPath = await invoke<string>("extract_thumbnail", { videoPath: path });
        if (!isCancelled) setThumbnails(p => ({...p, [path]: convertFileSrc(thumbPath)}));
      } catch (err) {
        if (!isCancelled) setThumbErrors(p => ({...p, [path]: true}));
      } finally {
        if (!isCancelled) setThumbQueue(q => q.slice(1));
      }
    };

    processQueue();
    return () => { isCancelled = true; };
  }, [thumbQueue, thumbnails, thumbErrors]);

  const prioritizeThumbnail = useCallback((path: string) => {
    setThumbQueue(q => {
      if (!q.includes(path) || q[0] === path) return q;
      return [path, ...q.filter(p => p !== path)];
    });
  }, []);

  const resetQueue = useCallback((paths: string[]) => {
    setThumbQueue(paths);
    setThumbnails({});
    setThumbErrors({});
  }, []);

  const migrateThumbnail = useCallback((oldPath: string, newPath: string) => {
    setThumbnails(p => { 
      if (!p[oldPath]) return p;
      const next = {...p}; 
      next[newPath] = next[oldPath]; 
      return next; 
    });
  }, []);

  const mergeQueue = useCallback((paths: string[]) => {
    setThumbQueue(prev => {
      const newPaths = paths.filter(p => !prev.includes(p) && !thumbnails[p] && !thumbErrors[p]);
      return [...prev, ...newPaths];
    });
  }, [thumbnails, thumbErrors]);

  return {
    thumbQueue,
    thumbnails,
    thumbErrors,
    prioritizeThumbnail,
    resetQueue,
    migrateThumbnail,
    mergeQueue
  };
}
