import React from 'react';
import {StyleSheet, Text} from 'react-native';
import {text} from '../domain/patients';
import {Icon, StatusChip} from './components';
import {PatientTransitionElement} from './PatientNameTransition';
import {colors} from './theme';

export function PatientDemographics({patient, side}) {
  const list = side === 'list'; const mrn = patient.mrn || patient.hospitalId;
  return <PatientTransitionElement side={side} patientId={patient.id} field="demographics" value={JSON.stringify([text(mrn), text(patient.age), text(patient.sex)])} size={list ? 11 : 12} testID={list ? `patient-demographics-${patient.id}` : 'patient-detail-demographics'}>
    <Text style={list ? styles.listDemographics : styles.demographics}>{list ? `${text(mrn, 'No MRN')}  ·  ${text(patient.age)} yr  ·  ${text(patient.sex)}` : `MRN ${text(mrn)}  ·  ${text(patient.age)} years  ·  ${text(patient.sex)}`}</Text>
  </PatientTransitionElement>;
}

export function PatientCentre({patient, side}) {
  const list = side === 'list'; const label = text(patient.referringCentre, 'Centre not recorded');
  return <PatientTransitionElement side={side} patientId={patient.id} field="centre" value={label} size={list ? 10 : 11} style={list ? styles.listCentreWrap : styles.centreRow} testID={list ? `patient-centre-${patient.id}` : 'patient-detail-centre'}>
    {!list && <Icon name="business-outline" size={13} />}
    <Text numberOfLines={list ? 1 : undefined} style={list ? styles.listCentre : styles.centre}>{label}</Text>
  </PatientTransitionElement>;
}

export function PatientStatus({patient, side}) {
  return <PatientTransitionElement side={side} patientId={patient.id} field="status" value={patient.status} style={styles.status} testID={side === 'list' ? `patient-status-${patient.id}` : 'patient-detail-status'}><StatusChip status={patient.status} /></PatientTransitionElement>;
}

const styles = StyleSheet.create({
  listDemographics: {fontSize: 11, color: colors.muted}, demographics: {fontSize: 12, lineHeight: 18, color: colors.muted},
  listCentreWrap: {flex: 1}, listCentre: {fontSize: 10, color: colors.muted},
  centreRow: {flexDirection: 'row', alignItems: 'center', gap: 7}, centre: {color: colors.muted, fontSize: 11, flex: 1}, status: {alignSelf: 'flex-start'},
});
