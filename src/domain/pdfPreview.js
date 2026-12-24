// A preview owns one temporary local file. Late downloads are removed rather
// than displayed after closing the reader or crossing an account boundary.
export function createPdfPreviewLoader({downloadFile, removeFile, cacheDirectory, prepareDirectory = async () => {}, makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`}) {
  return async function load(url, assertCurrent = () => {}, extension = 'pdf') {
    assertCurrent();
    if (!cacheDirectory) throw new Error('The PDF reader is unavailable on this device.');
    await prepareDirectory(); assertCurrent();
    if (!/^(pdf|jpe?g|png|gif|webp)$/i.test(extension)) throw new Error('Unsupported file preview.');
    const uri = `${cacheDirectory}nc-preview-${makeId()}.${extension}`;
    let retained = false;
    const cleanup = () => removeFile(uri, {idempotent: true}).catch(() => {});
    try {
      const result = await downloadFile(url, uri);
      assertCurrent();
      if (!result || result.status < 200 || result.status >= 300) throw new Error('The PDF could not be downloaded. Please retry.');
      retained = true;
      return {uri: result.uri || uri, cleanup};
    } finally { if (!retained) await cleanup(); }
  };
}
export const isPdfDocument = file => file?.contentType === 'application/pdf' || /\.pdf$/i.test(file?.fileName || file?.name || file?.s3Key || '');
