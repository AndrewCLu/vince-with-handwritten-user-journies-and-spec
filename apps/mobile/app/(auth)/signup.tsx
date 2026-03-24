import React, { useState } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, ScrollView, Alert } from 'react-native';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authClient } from '../../lib/auth-client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export default function SignupScreen() {
  const router = useRouter();
  const { inviteCode: inviteCodeParam } = useLocalSearchParams<{
    inviteCode?: string;
  }>();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(inviteCodeParam ?? '');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    inviteCode?: string;
  }>({});

  function validate(): boolean {
    const newErrors: typeof errors = {};
    if (!name.trim()) {
      newErrors.name = 'Name is required';
    }
    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Enter a valid email address';
    }
    if (!password) {
      newErrors.password = 'Password is required';
    } else if (password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters';
    }
    if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }
    if (!inviteCode.trim()) {
      newErrors.inviteCode = 'Invite code is required';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSignup() {
    if (!validate()) return;

    setLoading(true);
    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        inviteCode: inviteCode.trim(),
      } as Parameters<typeof authClient.signUp.email>[0]);

      if (result.error) {
        Alert.alert(
          'Signup Failed',
          result.error.message ?? 'Unable to create account. Check your invite code.',
        );
      } else {
        router.replace('/(app)');
      }
    } catch {
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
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
                Create Account
              </Text>
              <Text className="text-base text-text-secondary text-center mt-2">
                Enter your invite code and details
              </Text>
            </View>

            <View className="gap-4">
              <Input
                label="Invite Code"
                placeholder="Enter your invite code"
                value={inviteCode}
                onChangeText={setInviteCode}
                error={errors.inviteCode}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Input
                label="Full Name"
                placeholder="John Smith"
                value={name}
                onChangeText={setName}
                error={errors.name}
                autoComplete="name"
                textContentType="name"
              />

              <Input
                label="Email"
                placeholder="you@company.com"
                value={email}
                onChangeText={setEmail}
                error={errors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
              />

              <Input
                label="Password"
                placeholder="At least 8 characters"
                value={password}
                onChangeText={setPassword}
                error={errors.password}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
              />

              <Input
                label="Confirm Password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                error={errors.confirmPassword}
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
              />

              <Button onPress={handleSignup} loading={loading} className="mt-2">
                Create Account
              </Button>
            </View>

            <View className="mt-6 items-center">
              <View className="flex-row items-center gap-1">
                <Text className="text-text-secondary text-sm">Already have an account?</Text>
                <Link href="/(auth)/login">
                  <Text className="text-primary text-sm font-medium">Sign in</Text>
                </Link>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
