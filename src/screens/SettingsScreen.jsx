import React, {useEffect, useRef} from 'react';
import {Linking, Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import {useApp} from '../state/AppContext';
import {Card, Icon, Screen, SectionTitle, Title} from '../ui/components';
import {colors} from '../ui/theme';
import BrainLoader from '../ui/BrainLoader';
import {version} from '../../package.json';
import {buildNumber} from '../../config/build.json';

const supportChannels = [
  {title: 'WhatsApp', detail: '+9677688959', icon: 'logo-whatsapp', url: 'https://wa.me/9677688959', color: colors.green, background: colors.greenLight},
  {title: 'Phone', detail: '+9677688959', icon: 'call-outline', url: 'tel:+9677688959'},
  {title: 'Email', detail: 'support@neuroclarity.ai', icon: 'mail-outline', url: 'mailto:support@neuroclarity.ai'},
];

function SettingsRow({title, detail, icon, url, onPress, busy, divider, color = colors.goldDark, background = colors.goldLight}) {
  return <Pressable accessibilityRole={url ? 'link' : 'button'} accessibilityLabel={title}
    accessibilityHint={url ? `Open ${title} to contact NeuroClarity support` : undefined}
    accessibilityState={{disabled: !!busy, busy: !!busy}} disabled={busy}
    {...(Platform.OS === 'web' && url ? {href: url} : {onPress})}
    style={({pressed}) => [styles.row, divider && styles.divider, pressed && styles.pressed]}>
    <View style={[styles.icon, {backgroundColor: background}]}><Icon name={icon} size={21} color={color} /></View>
    <View style={styles.copy}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.detail}>{detail}</Text></View>
    {busy ? <BrainLoader size={20} color={colors.goldDark} announce={false} /> : <Icon name={url ? 'arrow-up-right-box-outline' : 'chevron-forward'} size={17} color={colors.faint} />}
  </Pressable>;
}

export default function SettingsScreen({navigation}) {
  const {logout, showNotice} = useApp();
  const alive = useRef(true);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  const openSupport = async channel => {
    try {await Linking.openURL(channel.url);}
    catch {if (alive.current) showNotice({title: `${channel.title} unavailable`, message: `Your device could not open ${channel.title}. Contact NeuroClarity at ${channel.detail}.`});}
  };
  return <Screen contentStyle={styles.content} footer={<Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={logout} style={({pressed}) => [styles.signOut, pressed && styles.pressed]}><Icon name="log-out-outline" color={colors.red} size={19} /><Text style={styles.signOutText}>Sign out</Text></Pressable>}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to profile" onPress={() => navigation.goBack()} style={({pressed}) => [styles.back, pressed && styles.pressed]}><Icon name="arrow-back" size={22} color={colors.ink} /></Pressable><Title style={styles.title}>Settings</Title></View>
    <View style={styles.section}><SectionTitle title="Account" /><Card style={styles.card}>
      <SettingsRow title="Update password" detail="Confirm your old password and choose a new one" icon="lock-closed-outline" onPress={() => navigation.navigate('UpdatePassword')} />
    </Card></View>
    <View style={styles.section}><SectionTitle title="NeuroClarity support" /><Card style={styles.card}>
      {supportChannels.map((channel, index) => <SettingsRow key={channel.title} {...channel} divider={index > 0} onPress={() => openSupport(channel)} />)}
    </Card></View>
    <Text testID="app-version" style={styles.version}>NeuroClarity · v{version} ({buildNumber})</Text>
  </Screen>;
}

const styles = StyleSheet.create({
  content: {gap: 22, paddingTop: 8}, header: {flexDirection: 'row', alignItems: 'center', gap: 12}, back: {width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center'}, title: {fontSize: 28, lineHeight: 36},
  section: {gap: 10}, card: {padding: 0, borderRadius: 16, overflow: 'hidden'}, row: {flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76, paddingVertical: 14, paddingHorizontal: 16}, icon: {width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center'}, copy: {flex: 1, gap: 4}, rowTitle: {fontSize: 14, fontWeight: '600', color: colors.ink}, detail: {fontSize: 12, lineHeight: 18, color: colors.muted}, divider: {borderTopWidth: 1, borderTopColor: colors.line}, pressed: {opacity: 0.65},
  signOut: {minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface}, signOutText: {fontSize: 14, fontWeight: '600', color: colors.red}, version: {fontSize: 10, color: colors.faint, textAlign: 'center'},
});
