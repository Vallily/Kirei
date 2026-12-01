import { ExtensionFrame, type ExtensionPage, type ScanContext } from './ExtensionFrame';
import { previewLegacyImport, confirmLegacyImport, type ImportPreview } from '../../extensions/importLegacy';
import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

interface Manifest {
  id: string;
  name: string;
  version: string;
  permissions: string[];
}
interface Listing {
  id: string;
  enabled: boolean;
  manifest: Manifest | null;
  error: string | null;
}
const button = 'rounded border border-outline-variant px-3 py-1.5 text-sm disabled:opacity-50 hover:bg-surface-variant';

export function ExtensionsView({ project }: { project: ScanContext }) {
  const [list, setList] = useState<Listing[]>([]);
  const [link, setLink] = useState('');
  const [preview, setPreview] = useState<{ manifest: Manifest; contents: string } | null>(null);
  const [page, setPage] = useState<ExtensionPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [migration, setMigration] = useState<ImportPreview | null>(null);
  const [notice,setNotice] = useState('');
  const refresh = useCallback(async () => setList(await invoke<Listing[]>('list_extensions')), []);
  useEffect(() => { refresh().catch(e => setError(String(e))); }, [refresh]);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); } catch (e) { setError(String(e)); }
    finally { setBusy(false); }
  }
  async function inspect() {
    setPreview(null);
    const contents = await invoke<string>('download_extension_release', { link });
    const manifest = await invoke<Manifest>('inspect_extension_package', { contents });
    setPreview({ manifest, contents });
  }
  async function install() {
    if (!preview) return;
    await invoke('install_extension', { contents: preview.contents });
    setPreview(null);
    setLink('');
    await refresh();
  }

  if (page) return (
    <section className="flex h-full flex-col p-lg">
      <div className="flex items-center gap-4 pb-4">
        <button className={button} onClick={() => setPage(null)}>返回扩展</button>
        <h2>{page.name}</h2>
      </div>
      <ExtensionFrame key={JSON.stringify([page.id, project.root])} page={page} project={project} />
    </section>
  );

  return (
    <section className="h-full overflow-auto p-xl">
      <div className="max-w-2xl space-y-6">
        <h2 className="text-3xl tracking-tight">扩展</h2>
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); void act(inspect); }}>
          <label htmlFor="extension-source">GitHub Release 链接</label>
          <div className="flex gap-2">
            <input id="extension-source" type="url" required disabled={busy}
              className="min-w-0 flex-1 rounded border border-outline-variant bg-surface px-3"
              value={link} onChange={e => {setLink(e.target.value); setPreview(null);}} />
            <button className={button} disabled={busy || !link.trim()}>检查扩展</button>
          </div>
        </form>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {migration && migration.root===project.root && <div className="space-y-2 rounded border border-outline-variant p-4">
          <p>向 {migration.root} 导入 {migration.count} 条记录，跳过 {migration.conflicts} 条已有记录。原库将保留。</p>
          <button className={button} disabled={busy || !migration.count} onClick={()=>void act(async()=>{
            await confirmLegacyImport(migration);
            setNotice(`已导入并读回 ${migration.count} 条记录。`); setMigration(null);
          })}>确认写入</button>
          <button className={button} disabled={busy} onClick={()=>setMigration(null)}>关闭预览</button>
        </div>}
        {preview && <div className="space-y-2 rounded border border-outline-variant p-4">
          <p>{preview.manifest.name} · {preview.manifest.version}</p>
          <p className="text-sm">官方签名已验证。请求权限：{preview.manifest.permissions.join('、') || '无'}</p>
          <button className={button} disabled={busy} onClick={() => void act(install)}>
            {list.some(x => x.id === preview.manifest.id) ? '替换已安装版本' : '安装'}
          </button>
        </div>}
        <h3>已安装</h3>
        {!list.length && <p className="text-on-surface-variant">当前没有已安装的扩展。</p>}
        {list.map(entry => <div key={entry.id} className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3">
          <div className="mr-auto">
            <p>{entry.manifest?.name ?? entry.id} {entry.manifest?.version}</p>
            <p className="text-sm text-on-surface-variant">{entry.error || (entry.enabled ? '已启用' : '已停用')}</p>
          </div>
          {entry.enabled && entry.manifest?.permissions.includes('legacy-import') && <button className={button} disabled={busy} onClick={()=>void act(async()=>{
            setNotice(''); setMigration(null);
            setMigration(await previewLegacyImport(entry.id,project));
          })}>预览旧标注导入</button>}
          {entry.enabled && <button className={button} disabled={busy} onClick={() => void act(async () => {
            const document = await invoke<string>('open_extension', {id:entry.id});
            setPage({id:entry.id,name:entry.manifest?.name ?? entry.id, document});
          })}>打开</button>}
          {entry.manifest && <button className={button} disabled={busy} onClick={() => void act(async () => {
            await invoke('set_extension_enabled', {id:entry.id,enabled:!entry.enabled}); await refresh();
          })}>{entry.enabled ? '停用' : '启用'}</button>}
          <button className={button} disabled={busy} onClick={() => void act(async () => {
            await invoke('uninstall_extension',{id:entry.id}); await refresh();
          })}>卸载</button>
        </div>)}
      </div>
    </section>
  );
}
