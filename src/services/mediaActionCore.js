// Save and Share are distinct exports. Both own one temporary copy and recheck
// the active account after permission/download waits before exposing the file.
export function createMediaActions({requestSavePermission, isSharingAvailable, downloadFile, saveFile, shareFile, removeFile, prepareDirectory = async () => {}, cacheDirectory, makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`}) {
  return async function mediaAction(preview, action, assertCurrent = () => {}) {
    assertCurrent();
    if (!['share', 'save'].includes(action)) throw new Error('Choose Share or Save.');
    const extension = /\.(jpe?g|png|gif|webp|mp4|mov|m4v|webm|mkv|avi)$/i.exec(preview.file.fileName || preview.file.name || '')?.[1]?.toLowerCase();
    if (!extension) throw new Error('This file cannot be exported from the media gallery.');
    if (action === 'save') await requestSavePermission();
    else if (!await isSharingAvailable()) throw new Error('Sharing is unavailable on this device. Use Save instead.');
    assertCurrent();
    if (!cacheDirectory) throw new Error('File storage is unavailable on this device.');
    await prepareDirectory(); assertCurrent();
    const path = `${cacheDirectory}nc-export-${makeId()}.${extension}`;
    try {
      const result = await downloadFile(preview, path);
      assertCurrent();
      if (!result || result.status < 200 || result.status >= 300) throw new Error('The file could not be downloaded. Please try again.');
      if (action === 'save') await saveFile(path);
      else await shareFile(path, {dialogTitle: 'Share file', mimeType: preview.file.contentType});
    } finally {await removeFile(path, {idempotent: true}).catch(() => {});}
  };
}
