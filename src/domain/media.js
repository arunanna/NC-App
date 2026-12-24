import {isPdfDocument} from './pdfPreview.js';

export function fileKind(file, video = false) {
  const name = file?.fileName || file?.name || file?.s3Key || '';
  if (video || /\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(name)) return 'video';
  if (isPdfDocument(file)) return 'pdf';
  if (/\.(jpg|jpeg|png|gif|webp)$/i.test(name)) return 'image';
  return 'document';
}
export function canPreviewFile(file, kind = fileKind(file)) {
  if (kind === 'document' || /\.avi$/i.test(file?.fileName || file?.name || file?.s3Key || '')) return false;
  // Videos stream. Avoid silently downloading very large documents/images.
  return kind === 'video' || !file?.size || file.size <= 10 * 1024 ** 2;
}
