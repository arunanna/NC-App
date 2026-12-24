import {doc, runTransaction} from 'firebase/firestore';
import {profileDetailsPatch} from '../domain/profile';

export async function saveProfileDetails({services, user, values, ensureCurrent}) {
  ensureCurrent();
  return runTransaction(services.db, async transaction => {
    ensureCurrent();
    const userRef = doc(services.db, 'users', user.uid);
    const snapshot = await transaction.get(userRef);
    ensureCurrent();
    const patch = profileDetailsPatch(snapshot.exists() ? snapshot.data() : null, user, values);
    transaction.update(userRef, patch);
    return patch;
  });
}
