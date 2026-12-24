import {isPatientAvailable} from './patients.js';

const summaryFields = ['id', 'name', 'episodeId', 'mrn', 'hospitalId', 'age', 'sex', 'status', 'referringCentre'];
export function patientSummary(patient) {
  if (!isPatientAvailable(patient) || typeof patient.id !== 'string' || !patient.id) return null;
  return Object.fromEntries(summaryFields.filter(key => typeof patient[key] === 'string' || typeof patient[key] === 'number').map(key => [key, patient[key]]));
}

// Presentation snapshots only. Every detail/file request still reads the server.
// No storage, signed URLs or binary files belong in this cache.
export function createPatientCache({summaryLimit = 200, detailLimit = 20} = {}) {
  let scope = null;
  const summaries = new Map(); const details = new Map();
  const clear = () => {scope = null; summaries.clear(); details.clear();};
  const put = (map, key, value, limit) => {map.delete(key); map.set(key, value); while (map.size > limit) map.delete(map.keys().next().value);};
  const remove = id => {summaries.delete(id); details.delete(id);};
  const current = key => !!scope && scope.key === key;
  return {
    clear,
    setSession(session) {
      const next = session?.mode === 'live' && session.access === 'approved' && session.key && session.user?.uid ? {key: session.key, uid: session.user.uid} : null;
      if (!next || next.key !== scope?.key || next.uid !== scope?.uid) clear();
      scope = next;
    },
    recordSummaries(key, patients) {
      if (!current(key)) return;
      for (const patient of patients) {
        const summary = patientSummary(patient);
        if (!summary) {if (patient?.id) remove(patient.id); continue;}
        put(summaries, summary.id, summary, summaryLimit);
      }
    },
    recordDetail(key, id, patient) {
      if (!current(key)) return;
      if (!isPatientAvailable(patient) || patient.id !== id) {remove(id); return;}
      put(details, id, patient, detailLimit);
      put(summaries, id, patientSummary(patient), summaryLimit);
    },
    read(key, id) {
      if (!current(key)) return null;
      const patient = details.get(id); const summary = summaries.get(id);
      if (!patient && !summary) return null;
      if (patient) put(details, id, patient, detailLimit);
      if (summary) put(summaries, id, summary, summaryLimit);
      // A newer registry status/name wins over the older detail snapshot.
      return {patient: patient ? {...patient, ...summary} : null, summary: summary || patientSummary(patient)};
    },
  };
}
