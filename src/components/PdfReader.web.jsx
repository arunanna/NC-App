import React from 'react';
import {Modal, StyleSheet, View} from 'react-native';
import {Button, Paragraph} from '../ui/components';
export default function PdfReader({preview, onClose}) {
  return <Modal visible onRequestClose={onClose}><View style={styles.page}><Button title="Close" onPress={onClose} /><Paragraph>{preview.file.name || 'Report'}</Paragraph><iframe title="PDF report" src={preview.url} referrerPolicy="no-referrer" style={{flex: 1, width: '100%', border: 0}} /></View></Modal>;
}
const styles = StyleSheet.create({page: {flex: 1, padding: 16, gap: 12}});
