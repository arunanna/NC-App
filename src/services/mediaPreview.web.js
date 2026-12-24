export async function prepareMediaPreview(preview, _kind, assertCurrent) {
  assertCurrent();
  return {uri: preview.url, cleanup: async () => {}};
}
