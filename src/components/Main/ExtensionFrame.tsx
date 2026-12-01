import { useEffect, useMemo, useRef } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { FileInfo } from '../../types';

export interface ScanContext { root: string; files: FileInfo[] }
export interface ExtensionPage { id: string; name: string; document: string }

export function ExtensionFrame({ page, project }: { page: ExtensionPage; project: ScanContext }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const channel = useRef<MessagePort | null>(null);
  const unsaved = useRef(false);
  const latest = useRef(project);
  latest.current = project;
  useEffect(() => () => channel.current?.close(), []);
  useEffect(() => {
    function mayLeave() {
      if (!unsaved.current) return true;
      if (!window.confirm('扩展中还有尚未保存的修改。放弃这些修改并离开？')) return false;
      unsaved.current=false;
      return true;
    }
    function beforeClick(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest('button,a') && !mayLeave()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    function beforeUnload(event: BeforeUnloadEvent) {
      if (unsaved.current) { event.preventDefault(); event.returnValue=''; }
    }
    window.addEventListener('click',beforeClick,true);
    window.addEventListener('beforeunload',beforeUnload);
    const unlisten=getCurrentWindow().onCloseRequested(event=>{if(!mayLeave())event.preventDefault();});
    return () => {
      window.removeEventListener('click',beforeClick,true);
      window.removeEventListener('beforeunload',beforeUnload);
      void unlisten.then(f=>f()).catch(console.error);
    };
  },[]);
  const document = useMemo(() => {
    const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; img-src data:; form-action 'none'; base-uri 'none'";
    return '<meta http-equiv="Content-Security-Policy" content="' + policy + '">' + page.document;
  }, [page.document]);

  function connect() {
    channel.current?.close();
    const {port1, port2} = new MessageChannel();
    channel.current = port1;
    const root = project.root;
    port1.onmessage = async ({data}) => {
      if (data?.type==='editing') {unsaved.current=data.unsaved===true;return;}
      if (!data || !Number.isSafeInteger(data.requestId)) return;
      const {requestId, method, params = {}} = data;
      const context = {id:page.id,root};
      try {
        if (!root || root !== latest.current.root) throw Error('请先扫描素材目录，再打开扩展。');
        let result: unknown;
        if (method === 'records.read') result = await invoke('read_project_records',context);
        else if (method === 'records.save') result = await invoke('save_project_records',{...context,expected:params.expected,records:params.records});
        else if (method === 'reference.read') result = await invoke('read_reference_json',{...context,directory:params.directory});
        else if (method === 'text.export') result = await invoke('export_extension_text',{...context,format:params.format,text:params.text});
        else {
          const prefix = root.replaceAll('\\','/').replace(/\/$/,'')+'/';
          const files = latest.current.files.filter(f=>f.file_type==='Audio' && f.path.replaceAll('\\','/').startsWith(prefix));
          const relative = (f:FileInfo) => f.path.replaceAll('\\','/').slice(prefix.length);
          if (method==='audio.list') {
            await invoke('check_audio_access',{...context,relative:null});
            result={name:prefix.split('/').filter(Boolean).at(-1),files:files.map(f=>({path:relative(f),size:f.size}))};
          } else {
            const file=files.find(f=>relative(f)===params.path);
            if (!file) throw Error('样本已离开本次扫描结果。');
            if (method==='audio.caption') result=await invoke('read_audio_caption',{...context,relative:params.path});
            else if (method==='audio.properties') result=await invoke('audio_properties',{...context,relative:params.path});
            else if (method==='audio.blob') {
              await invoke('check_audio_access',{...context,relative:params.path});
              const response=await fetch(convertFileSrc(file.path));
              if(!response.ok)throw Error('读取音频失败：'+response.status);
              result=await response.blob();
            } else throw Error('当前版本不支持这个扩展操作。');
          }
        }
        port1.postMessage({requestId,result});
      } catch(e) { port1.postMessage({requestId,error:String(e)}); }
    };
    // The sandboxed document has an opaque origin. Give the port only to this instance.
    frame.current?.contentWindow?.postMessage({type:'kirei-connect',apiVersion:1},'*',[port2]);
  }
  return <iframe ref={frame} onLoad={connect} className="flex-1 border-0" title={page.name}
    sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={document} />;
}
