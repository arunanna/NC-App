// Local development assets only. index.js excludes this fixture entry in release.
export const SAMPLE_MEDIA = {
  summary: {asset: require('./media/clinical-summary.pdf'), thumbnail: require('./media/clinical-summary-preview.png')},
  meld: {asset: require('./media/meld-report.pdf'), thumbnail: require('./media/meld-report-preview.png')},
  aidhs: {asset: require('./media/aidhs-report.pdf'), thumbnail: require('./media/aidhs-report-preview.png')},
  episolve: {asset: require('./media/episolve-report.pdf'), thumbnail: require('./media/episolve-report-preview.png')},
  lake: {asset: require('./media/sample-lake.jpg')},
  mountains: {asset: require('./media/sample-mountains.jpg')},
  video: {asset: require('./media/sample-landscape.mp4')},
};
export function sampleMedia(file) {
  const key = file.s3Key;
  if (key.includes('sample-lake')) return SAMPLE_MEDIA.lake;
  if (key.includes('sample-mountains')) return SAMPLE_MEDIA.mountains;
  if (/\.mp4$/i.test(key)) return SAMPLE_MEDIA.video;
  if (key.includes('-meld')) return SAMPLE_MEDIA.meld;
  if (key.includes('-aidhs')) return SAMPLE_MEDIA.aidhs;
  if (file.source === 'report-builder') return SAMPLE_MEDIA.episolve;
  return SAMPLE_MEDIA.summary;
}
