import {getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject} from 'firebase/storage';
import {doc, runTransaction} from 'firebase/firestore';
import {profilePhotoPatch, replaceProfilePhoto} from '../domain/profile';

export async function saveProfilePhoto({services, bucket, user, previousUrl, photo, ensureCurrent, signal, onProgress}) {
  if (!bucket) throw new Error('Profile photo uploads are not configured for this build.');
  const storage = getStorage(services.app, `gs://${bucket}`);
  const ensure = () => {ensureCurrent(); if (signal?.aborted) throw new Error('Photo upload cancelled.');};
  const url = await replaceProfilePhoto({uid: user.uid, photo, ensureCurrent: ensure,
    upload: async (key, bytes, contentType) => {
      ensure();
      const image = ref(storage, key);
      const task = uploadBytesResumable(image, bytes, {contentType});
      const cancel = () => task.cancel();
      signal?.addEventListener('abort', cancel, {once: true});
      try {
        await new Promise((resolve, reject) => task.on('state_changed', snapshot => {
          try {ensure(); onProgress?.(Math.round(snapshot.bytesTransferred / snapshot.totalBytes * 100));}
          catch {task.cancel();}
        }, reject, resolve));
        ensure();
        const downloadUrl = await getDownloadURL(image);
        ensure();
        return {url: downloadUrl, cleanup: () => deleteObject(image)};
      } catch (error) {
        await deleteObject(image).catch(() => {});
        throw error;
      } finally {signal?.removeEventListener('abort', cancel);}
    },
    commit: async photoURL => {
      ensure();
      // Transactions fail offline and recheck approval and exact email binding.
      await runTransaction(services.db, async transaction => {
        ensure();
        const userRef = doc(services.db, 'users', user.uid);
        const snapshot = await transaction.get(userRef);
        ensure();
        const patch = profilePhotoPatch(snapshot.exists() ? snapshot.data() : null, user, photoURL);
        transaction.update(userRef, patch);
      });
    },
  });
  ensure();
  // Replaced photos are removed only from this account's exact bucket/path.
  if (previousUrl && previousUrl !== url) {
    try {
      const previous = ref(storage, previousUrl);
      if (previous.bucket === bucket && previous.fullPath.startsWith(`profile-images/${user.uid}/`) && previous.fullPath.split('/').length === 3) {
        ensure(); deleteObject(previous).catch(() => {});
      }
    } catch { /* External account photos are left alone. */ }
  }
  return url;
}
