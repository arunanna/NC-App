import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, RefreshControl, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {useApp} from '../state/AppContext';
import {Button, Card, EmptyState, Loading, Message, Paragraph, Screen, Title} from '../ui/components';
import {dateLabel, statusLabel, text} from '../domain/patients';
import {colors} from '../ui/theme';
export default function InboxScreen({navigation}) {
  const {listInbox, markInboxRead} = useApp(); const [items, setItems] = useState([]); const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState('initial'); const [error, setError] = useState(''); const [opening, setOpening] = useState(''); const request = useRef(0); const active = useRef(true); const focused = useRef(false); const openRequest = useRef(0);
  useEffect(() => {active.current = true; return () => {active.current = false;};}, []);
  const load = useCallback(async (next, mode = 'initial') => {
    const id = ++request.current; setLoading(next ? 'more' : mode); setError('');
    try {const result = await listInbox(next); if (active.current && id === request.current) {setItems(previous => next ? [...new Map([...previous, ...result.notifications].map(item => [item.id, item])).values()] : result.notifications); setCursor(result.nextCursor);}}
    catch {if (active.current && id === request.current) setError('Inbox could not be loaded. Check your connection and try again.');}
    finally {if (active.current && id === request.current) setLoading('');}
  }, [listInbox]);
  useFocusEffect(useCallback(() => {
    focused.current = true; setOpening(''); setError(''); load();
    return () => { focused.current = false; openRequest.current += 1; request.current += 1; };
  }, [load]));
  const open = async item => {
    const id = ++openRequest.current;
    const current = () => active.current && focused.current && id === openRequest.current;
    setOpening(item.id); setError('');
    try {await markInboxRead(item.id); if (!current()) return; setItems(previous => previous.map(value => value.id === item.id ? {...value, readAt: new Date().toISOString()} : value)); navigation.popTo('Patients', {screen: 'PatientDetail', params: {patientId: item.patientId}});}
    catch {if (current()) setError('This update could not be opened. Refresh the inbox and try again.');}
    finally {if (current()) setOpening('');}
  };
  return <Screen refreshControl={<RefreshControl refreshing={loading === 'refresh'} onRefresh={() => {if (!loading) load(undefined, 'refresh');}} tintColor={colors.gold} colors={[colors.gold]} />} footer={error ? <Button title="Retry inbox" variant="secondary" disabled={!!loading} onPress={() => load()} /> : cursor ? <Button title="Load more updates" variant="secondary" busy={loading === 'more'} disabled={!!loading} onPress={() => load(cursor)} /> : null}>
    <Button title="Back to patients" icon="arrow-back" variant="quiet" onPress={() => navigation.popTo('Patients')} style={{alignSelf: 'flex-start'}} />
    <Title>Inbox</Title><Paragraph>Case updates and released reports.</Paragraph>
    {!!error && <Message>{error}</Message>}
    {loading === 'initial' && !items.length ? <Loading label="Loading inbox…" /> : !loading && !items.length && !error ? <EmptyState title="No updates yet" message="New case updates will appear here and remain available across sessions." /> : items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Open update for ${text(item.patientName, 'patient')}`} disabled={!!opening} onPress={() => open(item)}>
      <Card style={{gap: 9, borderColor: item.readAt ? colors.line : colors.gold}}><View style={{flexDirection: 'row', gap: 8, alignItems: 'center'}}><Text style={{flex: 1, fontWeight: '600', color: colors.ink}}>{item.kind === 'report-ready' ? 'Analysis report released' : 'Case status updated'}</Text>{!item.readAt && <Text style={{color: colors.goldDark, fontSize: 11}}>Unread</Text>}</View><Text>{text(item.patientName, 'Patient')}</Text><Paragraph>{item.kind === 'report-ready' ? 'Open this patient to view the approved report.' : statusLabel(item.toStatus)}</Paragraph><Paragraph>{dateLabel(item.createdAt)}</Paragraph></Card>
    </Pressable>)}
  </Screen>;
}
