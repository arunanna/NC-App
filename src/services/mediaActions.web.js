export async function exportMedia(preview, action, assertCurrent = () => {}, {signal} = {}) {
  assertCurrent();
  const name = preview.file.fileName || preview.file.name || 'photo.jpg';
  if (action === 'save') {
    const anchor = document.createElement('a'); anchor.href = preview.url; anchor.download = name; anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    return {message: 'Download started.'};
  }
  if (action !== 'share') throw new Error('Choose Share or Save.');
  if (!navigator.share || !navigator.canShare) throw new Error('File sharing is unavailable in this browser. Use Save to download the file.');
  const response = await fetch(preview.url, {cache: 'no-store', credentials: 'omit', signal});
  assertCurrent();
  if (!response.ok) throw new Error('The file could not be downloaded. Please try again.');
  const blob = await response.blob(); assertCurrent();
  const file = new File([blob], name, {type: preview.file.contentType || blob.type});
  if (!navigator.canShare({files: [file]})) throw new Error('File sharing is unavailable in this browser. Use Save to download the file.');
  await navigator.share({files: [file]});
  return {};
}
