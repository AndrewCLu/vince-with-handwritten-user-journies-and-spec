import React from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from '../../lib/auth-client';
import { colors } from '../../lib/design-tokens';

export default function SettingsScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['left', 'right']}>
      <View className="mt-4 rounded-lg overflow-hidden mx-4">
        <TouchableOpacity
          className="flex-row items-center justify-between py-4 px-4 bg-card border-b border-border"
          onPress={async () => {
            try {
              await signOut();
            } catch {
              Alert.alert('Error', 'Failed to sign out.');
            }
          }}
        >
          <View className="flex-row items-center gap-3">
            <Ionicons name="log-out-outline" size={22} color={colors.destructive} />
            <Text className="text-base font-medium" style={{ color: colors.destructive }}>
              Sign Out
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.text.secondary} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
