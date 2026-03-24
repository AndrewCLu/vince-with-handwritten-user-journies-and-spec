import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { colors } from '../../lib/design-tokens';
import { AlertBadgeProvider, useAlertBadge } from '../../lib/alert-badge';
import { PermissionsProvider, usePermissions } from '../../lib/permissions';

const TABLET_BREAKPOINT = 768;

const VISIBLE_TABS = new Set([
  'index',
  'expenses',
  'daily-logs',
  'tm',
  'approvals',
  'calendar',
  'alerts',
  'settings',
]);

// Tabs that require a specific permission to be visible
const TAB_PERMISSIONS: Record<string, string> = {
  calendar: 'calendar:view',
};

function AlertsTabIcon({ color, size }: { color: string; size: number }) {
  const { unreadCount } = useAlertBadge();

  return (
    <View>
      <Ionicons name="notifications-outline" size={size} color={color} />
      {unreadCount > 0 && (
        <View
          style={{
            position: 'absolute',
            top: -4,
            right: -8,
            backgroundColor: colors.destructive,
            borderRadius: 9,
            minWidth: 18,
            height: 18,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 4,
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      )}
    </View>
  );
}

function ApprovalsTabIcon({ color, size }: { color: string; size: number }) {
  const { approvalCount } = useAlertBadge();

  return (
    <View>
      <Ionicons name="checkmark-circle-outline" size={size} color={color} />
      {approvalCount > 0 && (
        <View
          style={{
            position: 'absolute',
            top: -4,
            right: -8,
            backgroundColor: colors.warning,
            borderRadius: 9,
            minWidth: 18,
            height: 18,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 4,
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>
            {approvalCount > 99 ? '99+' : approvalCount}
          </Text>
        </View>
      )}
    </View>
  );
}

function ScrollableTabBar({ state, descriptors, navigation }: any) {
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const { hasPermission } = usePermissions();

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderTopColor: colors.border,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 4,
          paddingBottom: isTablet ? 8 : 4,
          paddingTop: 6,
        }}
      >
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          if (!VISIBLE_TABS.has(route.name)) return null;

          // Check permission-gated tabs
          const requiredPerm = TAB_PERMISSIONS[route.name];
          if (requiredPerm && !hasPermission(requiredPerm)) return null;

          const isFocused = state.index === index;
          const label = options.title ?? route.name;
          const color = isFocused ? colors.primary.DEFAULT : colors.text.secondary;
          const iconSize = isTablet ? 26 : 22;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <View
              key={route.key}
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: isTablet ? 16 : 12,
                paddingVertical: 4,
                minWidth: isTablet ? 80 : 64,
              }}
              onTouchEnd={onPress}
            >
              {options.tabBarIcon?.({ color, size: iconSize, focused: isFocused })}
              <View style={{ marginTop: 2 }}>
                <Text
                  style={{
                    color,
                    fontSize: isTablet ? 12 : 10,
                    fontWeight: isFocused ? '600' : '500',
                    textAlign: 'center',
                  }}
                >
                  {label}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function AppLayout() {
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;

  return (
    <PermissionsProvider>
      <AlertBadgeProvider>
        <Tabs
          tabBar={(props) => <ScrollableTabBar {...props} />}
          screenOptions={{
            headerStyle: {
              backgroundColor: colors.card,
              shadowColor: colors.border,
              shadowOpacity: 1,
              shadowRadius: 0,
              shadowOffset: { width: 0, height: 1 },
              elevation: 1,
            },
            headerTintColor: colors.text.primary,
            headerTitleStyle: {
              fontWeight: '600',
              fontSize: isTablet ? 20 : 17,
            },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: 'Time',
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="time-outline" size={size} color={color} />
              ),
            }}
          />
          <Tabs.Screen
            name="expenses"
            options={{
              title: 'Credit Card Expenses',
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="receipt-outline" size={size} color={color} />
              ),
            }}
          />
          <Tabs.Screen
            name="daily-logs"
            options={{
              title: 'Daily Logs',
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="clipboard-outline" size={size} color={color} />
              ),
            }}
          />
          <Tabs.Screen
            name="tm"
            options={{
              title: 'T&M',
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="document-text-outline" size={size} color={color} />
              ),
            }}
          />
          <Tabs.Screen
            name="approvals"
            options={{
              title: 'Approvals',
              tabBarIcon: ({ color, size }) => <ApprovalsTabIcon color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="calendar"
            options={{
              title: 'Calendar',
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="calendar-outline" size={size} color={color} />
              ),
            }}
          />
          <Tabs.Screen
            name="alerts"
            options={{
              title: 'Alerts',
              tabBarIcon: ({ color, size }) => <AlertsTabIcon color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="settings"
            options={{
              title: 'Settings',
              tabBarIcon: ({ color, size }) => (
                <Ionicons name="settings-outline" size={size} color={color} />
              ),
            }}
          />
          {/* Hidden screens accessible via navigation but not shown in tabs */}
          <Tabs.Screen name="expense-entry" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="tm-entry" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="daily-log-entry" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="time-sheet" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="calendar-event" options={{ href: null, headerShown: false }} />
          <Tabs.Screen name="more" options={{ href: null, headerShown: false }} />
        </Tabs>
      </AlertBadgeProvider>
    </PermissionsProvider>
  );
}
