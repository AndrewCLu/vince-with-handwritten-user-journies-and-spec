import React from 'react';
import { View, type ViewProps } from 'react-native';

interface CardProps extends ViewProps {
  children: React.ReactNode;
  padded?: boolean;
}

export function Card({ children, padded = true, className, ...props }: CardProps) {
  return (
    <View
      className={`bg-card rounded-xl border border-border ${padded ? 'p-4' : ''} ${className ?? ''}`}
      {...props}
    >
      {children}
    </View>
  );
}

interface CardHeaderProps extends ViewProps {
  children: React.ReactNode;
}

export function CardHeader({ children, className, ...props }: CardHeaderProps) {
  return (
    <View className={`pb-3 mb-3 border-b border-border ${className ?? ''}`} {...props}>
      {children}
    </View>
  );
}

interface CardFooterProps extends ViewProps {
  children: React.ReactNode;
}

export function CardFooter({ children, className, ...props }: CardFooterProps) {
  return (
    <View className={`pt-3 mt-3 border-t border-border ${className ?? ''}`} {...props}>
      {children}
    </View>
  );
}
