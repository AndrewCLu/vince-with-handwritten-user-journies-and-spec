import React from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from '../../lib/auth-client';
import { colors } from '../../lib/design-tokens';

type MenuItem = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route?: string;
  color?: string;
  onPress?: () => void;
};

export default function MoreScreen() {
  const router = useRouter();

  const menuItems: MenuItem[] = [
    {
      label: 'Approvals',
      icon: 'checkmark-circle-outline',
      route: '/(app)/approvals',
    },
    {
      label: 'Alerts',
      icon: 'notifications-outline',
      route: '/(app)/alerts',
    },
  ];

  const bottomItems: MenuItem[] = [
    {
      label: 'Sign Out',
      icon: 'log-out-outline',
      color: colors.destructive,
      onPress: async () => {
        try {
          await signOut();
        } catch {
          Alert.alert('Error', 'Failed to sign out.');
        }
      },
    },
  ];

  function renderItem(item: MenuItem) {
    return (
      <TouchableOpacity
        key={item.label}
        className="flex-row items-center justify-between py-4 px-4 bg-card border-b border-border"
        onPress={() => {
          if (item.onPress) {
            item.onPress();
          } else if (item.route) {
            router.push(item.route as never);
          }
        }}
      >
        <View className="flex-row items-center gap-3">
          <Ionicons name={item.icon} size={22} color={item.color || colors.text.primary} />
          <Text
            className="text-base font-medium"
            style={{ color: item.color || colors.text.primary }}
          >
            {item.label}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.text.secondary} />
      </TouchableOpacity>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['left', 'right']}>
      <View className="mt-4 rounded-lg overflow-hidden mx-4">{menuItems.map(renderItem)}</View>
      <View className="mt-8 rounded-lg overflow-hidden mx-4">{bottomItems.map(renderItem)}</View>
    </SafeAreaView>
  );
}
