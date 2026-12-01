import { invoke } from '@tauri-apps/api/core';
import type { ScanContext } from '../components/Main/ExtensionFrame';

interface Source { database: string; store: string; localStorageKey: string }
type Fields = Record<string, unknown>;
interface Snapshot { revision: string | null; records: Record<string, Fields> }
export interface ImportPreview {
  id: string;
  root: string;
  count: number;
  conflicts: number;
  revision: string | null;
  records: Record<string, Fields>;
}

// Invoked by the user's import button in the host, never by a page on load.
export async function previewLegacyImport(id: string, project: ScanContext): Promise<ImportPreview> {
  if (!project.root) throw Error('请先扫描要导入的素材目录。');
  const args = {id,root:project.root};
  const source = await invoke<Source>('legacy_import_source',{id});
  const current = await invoke<Snapshot>('read_project_records',args);
  const paths = new Map<string,string>();
  const prefix = project.root.replaceAll('\\','/').replace(/\/$/,'')+'/';
  for(const file of project.files) {
    const path=file.path.replaceAll('\\','/');
    if(file.file_type==='Audio' && path.startsWith(prefix)) paths.set(path,path.slice(prefix.length));
  }
  const candidates = new Map<string,Fields>();
  function take(path:unknown, fields:unknown) {
    const relative=typeof path==='string' && paths.get(path.replaceAll('\\','/'));
    if(!relative)return;
    if(!fields || typeof fields!=='object' || Array.isArray(fields))throw Error('旧标注记录格式无效，导入已停止。');
    candidates.set(relative,{...fields, audio_path:relative});
  }
  const oldText=localStorage.getItem(source.localStorageKey);
  if(oldText!==null){
    const parsed=JSON.parse(oldText);
    if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))throw Error('旧标注字典格式无效。');
    for(const [path,fields] of Object.entries(parsed))take(path,fields);
  }
  if((await indexedDB.databases()).some(db=>db.name===source.database)){
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open(source.database);
      open.onupgradeneeded=()=>open.transaction?.abort();
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>resolve(open.result);
    });
    try {
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction(source.store,'readonly');
        const cursor=tx.objectStore(source.store).openCursor();
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error ?? Error('旧库读取中止。'));
        cursor.onsuccess=()=>{
          const row=cursor.result;
          if(!row)return;
          try{take(row.value.path,row.value.annotation);row.continue();}
          catch(e){tx.abort();reject(e);}
        };
      });
    } finally {db.close();}
  }
  let count=0,conflicts=0;
  const records=Object.assign(Object.create(null),current.records);
  for(const [path,fields] of candidates) {
    if(Object.hasOwn(records,path)){conflicts++;continue;}
    records[path]=fields;
    count++;
  }
  return {...args,records,count,conflicts,revision:current.revision};
}

export async function confirmLegacyImport(preview:ImportPreview) {
  if(!preview.count)return;
  const {id,root,revision,records}=preview;
  const saved=await invoke<string>('save_project_records',{id,root,expected:revision,records});
  const readback=await invoke<Snapshot>('read_project_records',{id,root});
  if(readback.revision!==saved)throw Error('写入后项目又有变化，请重新核对结果。');
}
