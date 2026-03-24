import React, { useState } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authClient } from '../../lib/auth-client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  function validate(): boolean {
    if (!email.trim()) {
      setError('Email is required');
      return false;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError('Enter a valid email address');
      return false;
    }
    setError('');
    return true;
  }

  async function handleResetRequest() {
    if (!validate()) return;

    setLoading(true);
    try {
      await (authClient as any).forgetPassword({
        email: email.trim().toLowerCase(),
        redirectTo: 'spectra://reset-password',
      });
      setSent(true);
    } catch {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-1 justify-center px-6">
          <View className="w-full max-w-md self-center items-center">
            <View className="w-16 h-16 rounded-full bg-primary-100 items-center justify-center mb-6">
              <Text className="text-3xl">&#x2709;</Text>
            </View>
            <Text className="text-2xl font-bold text-text-primary text-center">
              Check your email
            </Text>
            <Text className="text-base text-text-secondary text-center mt-3 leading-6">
              We sent a password reset link to{'\n'}
              <Text className="font-medium text-text-primary">{email}</Text>
            </Text>
            <Button variant="outline" onPress={() => setSent(false)} className="mt-8 w-full">
              Send again
            </Button>
            <Link href="/(auth)/login" className="mt-4">
              <Text className="text-primary text-sm font-medium">Back to login</Text>
            </Link>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-center px-6 py-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-md self-center">
            <View className="mb-10">
              <Text className="text-3xl font-bold text-text-primary text-center">
                Reset Password
              </Text>
              <Text className="text-base text-text-secondary text-center mt-2 leading-6">
                Enter your email address and we'll send you a link to reset your password
              </Text>
            </View>

            <View className="gap-4">
              <Input
                label="Email"
                placeholder="you@company.com"
                value={email}
                onChangeText={setEmail}
                error={error}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
              />

              <Button onPress={handleResetRequest} loading={loading} className="mt-2">
                Send Reset Link
              </Button>
            </View>

            <View className="mt-6 items-center">
              <Link href="/(auth)/login">
                <Text className="text-primary text-sm font-medium">Back to login</Text>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
