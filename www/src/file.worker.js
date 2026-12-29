// Writes one file into the browser's private file system. Only a worker may do this in every browser.
onmessage = async ({ data: { folder, name, bytes } }) => {
  try {
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getDirectoryHandle(folder, { create: true })).getFileHandle(name, { create: true });
    const to = await file.createSyncAccessHandle();
    try {
      to.truncate(0);
      if (to.write(bytes, { at: 0 }) !== bytes.length) throw new Error('there is no room left for it');
      to.flush();
    } finally {
      to.close();
    }
    postMessage(null);
  } catch (e) {
    postMessage(String(e.message ?? e));
  }
};
