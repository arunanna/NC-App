import {dateLabel, matchesPatient, releasedReports, text} from './patients.js';

export const REGISTRY_PAGE_SIZE = 20;

export function normalizePatientCounts(source = {}) {
  const labels = {all: 'all', completed: 'Completed', 'in-progress': 'In Progress', pending: 'Pending', 'on-hold': 'On Hold', saved: 'Yet to Submit'};
  return Object.fromEntries(Object.entries(labels).map(([key, label]) => [key, Number.isSafeInteger(source?.[label]) && source[label] >= 0 ? source[label] : null]));
}

export function deriveRegistryView(all, status, key) {
  if (!all) return null;
  const patients = all.patients.filter(patient => matchesPatient(patient, '', status));
  return {key, patients, pageCount: Math.max(1, Math.ceil(patients.length / REGISTRY_PAGE_SIZE)), nextCursor: null, hasNext: false, partial: !!all.hasNext};
}

// Compare only what a registry card displays; hidden metadata must not flash it.
export function patientCardSnapshot(patient) {
  return JSON.stringify([text(patient.name, 'Unnamed patient'), text(patient.mrn || patient.hospitalId, 'No MRN'),
    text(patient.age), text(patient.sex), patient.status, releasedReports(patient).length,
    text(patient.referringCentre, 'Centre not recorded'), dateLabel(patient.createdAt, {year: undefined})]);
}

export async function refreshPatientRegistry(listPatients, filters, signal, previous) {
  const minimumPages = previous?.pageCount || 1;
  const maximumPages = previous ? minimumPages * 2 : 1;
  const previousIds = new Set(previous?.patients.map(patient => patient.id));
  const patients = new Map(); const cursors = new Set();
  let cursor = null; let pageCount = 0; let targetCount = 0; let result;
  do {
    if (signal?.aborted) {const error = new Error('Registry refresh cancelled.'); error.name = 'AbortError'; throw error;}
    if (cursors.has(cursor)) throw new Error('Patient pagination could not be refreshed. Please try again.');
    cursors.add(cursor);
    result = await listPatients({...filters, cursor}, signal);
    for (const patient of result.patients) patients.set(patient.id, patient);
    pageCount++;
    if (previous && pageCount === minimumPages) {
      // Cover the loaded range and allow room for newly inserted rows. Bound the
      // extra reads so returning Home never downloads the entire registry.
      targetCount = previous.patients.length + [...patients.keys()].filter(id => !previousIds.has(id)).length;
    }
    cursor = result.nextCursor;
  } while (result.hasNext && cursor && pageCount < maximumPages
    && (pageCount < minimumPages || patients.size < targetCount));
  return {patients: [...patients.values()], pageCount, nextCursor: result.nextCursor, hasNext: result.hasNext};
}
