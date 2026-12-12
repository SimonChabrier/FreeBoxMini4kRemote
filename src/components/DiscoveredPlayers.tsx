import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons/static';
import { useZeroconf, type Service } from 'react-native-zeroconf';
import { ANDROID_TV_REMOTE_SERVICE } from '../constants/config';
import { colors } from '../constants/theme';

type Props = {
  // Hôtes déjà enregistrés : inutile de les reproposer.
  savedHosts: string[];
  onSelect: (name: string, host: string) => void;
};

// Les Android TV (dont le Player Mini 4K) annoncent le service de
// télécommande en mDNS / DNS-SD : on les trouve sans demander d'adresse IP.
export function playerHost(service: Service): string | undefined {
  const ipv4 = service.ipv4?.length ? service.ipv4 : service.addresses.filter(a => /^\d+\.\d+\.\d+\.\d+$/.test(a));
  return ipv4.find(a => !a.startsWith('169.254.')) ?? ipv4[0];
}

export function DiscoveredPlayers({ savedHosts, onSelect }: Props) {
  const { services, isScanning, error, restart } = useZeroconf({ type: ANDROID_TV_REMOTE_SERVICE, protocol: 'tcp' });

  const detected = services
    .map(service => ({ name: service.name, host: playerHost(service) }))
    .filter((p): p is { name: string; host: string } => !!p.host);
  const found = detected.filter(p => !savedHosts.includes(p.host));

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.label}>Players détectés sur le réseau</Text>
        <TouchableOpacity onPress={restart} accessibilityLabel="Relancer la recherche" style={styles.refresh}>
          <MaterialDesignIcons name="refresh" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {found.map(player => (
        <TouchableOpacity key={player.host} style={styles.playerRow} onPress={() => onSelect(player.name, player.host)}>
          <MaterialDesignIcons name="television" size={18} color={colors.accent} style={styles.icon} />
          <View style={styles.info}>
            <Text style={styles.name}>{player.name}</Text>
            <Text style={styles.host}>{player.host}</Text>
          </View>
          <MaterialDesignIcons name="plus" size={20} color={colors.textMuted} />
        </TouchableOpacity>
      ))}

      {found.length === 0 && (
        <View style={styles.emptyRow}>
          {isScanning && !error && detected.length === 0 && <ActivityIndicator size="small" color={colors.textMuted} style={styles.icon} />}
          <Text style={styles.emptyText}>
            {detected.length > 0
              ? 'Les Players détectés sont déjà enregistrés.'
              : error
              ? 'Recherche impossible sur ce réseau. Saisissez l’adresse IP ci-dessous.'
              : isScanning
              ? 'Recherche en cours… (Player allumé et sur le même Wi-Fi)'
              : 'Aucun Player trouvé. Saisissez son adresse IP ci-dessous.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 6,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
  },
  refresh: {
    padding: 4,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  icon: {
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  name: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  host: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 13,
    flexShrink: 1,
  },
});
