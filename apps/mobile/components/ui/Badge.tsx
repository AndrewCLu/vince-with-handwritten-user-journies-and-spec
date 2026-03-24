import React from 'react';
import { View, Text } from 'react-native';

type BadgeVariant = 'default' | 'success' | 'warning' | 'destructive' | 'outline';

interface BadgeProps {
  variant?: BadgeVariant;
  children: string;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-primary-100',
  success: 'bg-green-100',
  warning: 'bg-amber-100',
  destructive: 'bg-red-100',
  outline: 'bg-transparent border border-border',
};

const variantTextClasses: Record<BadgeVariant, string> = {
  default: 'text-primary-700',
  success: 'text-green-700',
  warning: 'text-amber-700',
  destructive: 'text-red-700',
  outline: 'text-text-secondary',
};

export function Badge({ variant = 'default', children, className }: BadgeProps) {
  return (
    <View
      className={`px-2.5 py-1 rounded-full self-start ${variantClasses[variant]} ${className ?? ''}`}
    >
      <Text className={`text-xs font-medium ${variantTextClasses[variant]}`}>{children}</Text>
    </View>
  );
}
