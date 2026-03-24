import React from 'react';
import { View, ActivityIndicator, Text } from 'react-native';

interface LoadingSpinnerProps {
  message?: string;
  size?: 'small' | 'large';
  fullScreen?: boolean;
}

export function LoadingSpinner({
  message,
  size = 'large',
  fullScreen = true,
}: LoadingSpinnerProps) {
  const content = (
    <>
      <ActivityIndicator size={size} color="#2563EB" />
      {message && <Text className="text-text-secondary text-sm mt-3">{message}</Text>}
    </>
  );

  if (fullScreen) {
    return <View className="flex-1 items-center justify-center bg-background">{content}</View>;
  }

  return <View className="items-center justify-center py-8">{content}</View>;
}
