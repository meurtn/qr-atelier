/* Ontwerpstudio storage: IndexedDB in the browser, plus an optional linked folder on the pc
   (File System Access API in Edge and Chrome) where the project is saved as plain files. */
const Store = (() => {
  const DB = 'qra-studio', VERSION = 1, STORES = ['kv', 'fonts', 'assets'];
  let dbp = null;
  function db() {
    if (!dbp) {
      dbp = new Promise((resolve, reject) => {
        const r = indexedDB.open(DB, VERSION);
        r.onupgradeneeded = () => STORES.forEach((n) => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); });
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    }
    return dbp;
  }
  async function run(store, mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const get = (store, key) => run(store, 'readonly', (s) => s.get(key));
  const put = (store, key, value) => run(store, 'readwrite', (s) => s.put(value, key));
  const del = (store, key) => run(store, 'readwrite', (s) => s.delete(key));
  const all = (store) => run(store, 'readonly', (s) => s.getAll());
  const keys = (store) => run(store, 'readonly', (s) => s.getAllKeys());

  // ---------- linked folder ----------
  let dir = null;
  const folderSupported = () => 'showDirectoryPicker' in window;
  async function linkFolder() {
    const root = await window.showDirectoryPicker({ id: 'qra-studio', mode: 'readwrite' });
    dir = root.name.toLowerCase() === 'ontwerpen' ? root : await root.getDirectoryHandle('ontwerpen', { create: true });
    await put('kv', 'folder', dir);
    return root.name.toLowerCase() === 'ontwerpen' ? root.name : `${root.name}/ontwerpen`;
  }
  /** returns 'none' | 'granted' | 'prompt' */
  async function folderState() {
    if (!dir) dir = (await get('kv', 'folder').catch(() => null)) || null;
    if (!dir) return 'none';
    try { return await dir.queryPermission({ mode: 'readwrite' }); } catch { return 'prompt'; }
  }
  async function regrant() {
    if (!dir) return false;
    try { return (await dir.requestPermission({ mode: 'readwrite' })) === 'granted'; } catch { return false; }
  }
  const folderName = () => (dir ? dir.name : '');
  async function sub(path, create) {
    let d = dir;
    const parts = path.split('/');
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create });
    return [d, parts[parts.length - 1]];
  }
  async function writeFile(path, data) {
    const [d, name] = await sub(path, true);
    const fh = await d.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(data);
    await w.close();
  }
  async function readFile(path, asBlob = false) {
    try {
      const [d, name] = await sub(path, false);
      const file = await (await d.getFileHandle(name)).getFile();
      return asBlob ? file : await file.text();
    } catch { return null; }
  }
  async function fileExists(path) { return (await readFile(path, true)) != null; }

  return { get, put, del, all, keys, folderSupported, linkFolder, folderState, regrant, folderName, writeFile, readFile, fileExists };
})();
