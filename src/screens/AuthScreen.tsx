import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Eye, EyeOff, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react-native';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import { LANGUAGE_LABELS } from '../i18n/translations';
import type { AuthResponse, LanguageCode } from '../types/api';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthScreen() {
  const { applyAuthResponse, showToast, theme, colors, toggleTheme, language, setLanguage, t } =
    useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleDemo = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/demo', {
        method: 'POST',
        skipAuth: true,
      });
      await applyAuthResponse(res);
      showToast(`Signed in to ${res.user.businessName || 'Demo Shop'}`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<AuthResponse>('/api/auth/login', {
          method: 'POST',
          skipAuth: true,
          body: { email: email.trim(), password },
        });
        await applyAuthResponse(res);
        showToast('Welcome back to NestStyle', 'success');
      } else if (mode === 'register') {
        const res = await apiRequest<AuthResponse>('/api/auth/register', {
          method: 'POST',
          skipAuth: true,
          body: {
            name: name.trim(),
            email: email.trim(),
            password,
            businessName: businessName.trim(),
            brandName: brandName.trim(),
            gstNumber: gstNumber.trim().toUpperCase(),
            recoveryPin: recoveryPin.trim(),
          },
        });
        await applyAuthResponse(res);
        showToast('Seller workspace created', 'success');
      } else {
        await apiRequest('/api/auth/forgot-password/reset', {
          method: 'POST',
          skipAuth: true,
          body: {
            email: email.trim(),
            recoveryPin: recoveryPin.trim(),
            newPassword,
          },
        });
        showToast('Password updated. Sign in now.', 'success');
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Language + Theme Bar */}
          <View style={styles.topRow}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              <View style={styles.langRow}>
                {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => {
                  const active = language === code;
                  return (
                    <Pressable
                      key={code}
                      onPress={() => setLanguage(code)}
                      style={[
                        styles.langChip,
                        {
                          backgroundColor: active ? colors.primary : colors.card,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFFFFF' : colors.text,
                          fontSize: 11,
                          fontWeight: '600',
                        }}
                      >
                        {LANGUAGE_LABELS[code]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <Pressable
              onPress={toggleTheme}
              style={[styles.themeBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              {theme === 'dark' ? (
                <Sun size={18} color="#FBBF24" />
              ) : (
                <Moon size={18} color={colors.text} />
              )}
            </Pressable>
          </View>

          {/* Brand Header */}
          <View style={styles.brandBlock}>
            <View style={[styles.logoBox, { backgroundColor: colors.primary }]}>
              <Text style={styles.logoText}>N</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.appTitle, { color: colors.text }]}>{t.appTitle}</Text>
              <Text style={[styles.appSub, { color: colors.muted }]}>
                {t.appTagline} · Meesho · Flipkart · Amazon
              </Text>
            </View>
          </View>

          {/* Auth Card */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {mode !== 'reset' && (
              <View style={[styles.segmented, { backgroundColor: colors.cardAlt }]}>
                <Pressable
                  onPress={() => setMode('login')}
                  style={[
                    styles.segBtn,
                    mode === 'login' && { backgroundColor: colors.card },
                  ]}
                >
                  <Text
                    style={[
                      styles.segText,
                      { color: mode === 'login' ? colors.text : colors.muted },
                    ]}
                  >
                    {t.signIn}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setMode('register')}
                  style={[
                    styles.segBtn,
                    mode === 'register' && { backgroundColor: colors.card },
                  ]}
                >
                  <Text
                    style={[
                      styles.segText,
                      { color: mode === 'register' ? colors.text : colors.muted },
                    ]}
                  >
                    {t.createAccount}
                  </Text>
                </Pressable>
              </View>
            )}

            {mode === 'register' && (
              <>
                <Text style={[styles.label, { color: colors.muted }]}>{t.name}</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Ramesh Kumar"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
                  ]}
                />
                <Text style={[styles.label, { color: colors.muted }]}>{t.businessName}</Text>
                <TextInput
                  value={businessName}
                  onChangeText={setBusinessName}
                  placeholder="Kesar Garments Pvt Ltd"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
                  ]}
                />
                <View style={styles.rowTwo}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: colors.muted }]}>{t.brandName}</Text>
                    <TextInput
                      value={brandName}
                      onChangeText={setBrandName}
                      placeholder="Kesar"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.input,
                        { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: colors.muted }]}>{t.gstNumber}</Text>
                    <TextInput
                      value={gstNumber}
                      onChangeText={setGstNumber}
                      placeholder="24ABCDE1234F1Z5"
                      autoCapitalize="characters"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.input,
                        { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
                      ]}
                    />
                  </View>
                </View>
              </>
            )}

            <Text style={[styles.label, { color: colors.muted }]}>{t.email}</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="seller@yourshop.in"
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
              ]}
            />

            {mode !== 'reset' && (
              <>
                <Text style={[styles.label, { color: colors.muted }]}>{t.password}</Text>
                <View style={styles.passWrap}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPass}
                    placeholder="••••••••"
                    placeholderTextColor={colors.muted}
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        marginBottom: 0,
                        backgroundColor: colors.cardAlt,
                        color: colors.text,
                        borderColor: colors.border,
                      },
                    ]}
                  />
                  <Pressable onPress={() => setShowPass((s) => !s)} style={styles.eyeBtn}>
                    {showPass ? (
                      <EyeOff size={18} color={colors.muted} />
                    ) : (
                      <Eye size={18} color={colors.muted} />
                    )}
                  </Pressable>
                </View>
              </>
            )}

            {(mode === 'register' || mode === 'reset') && (
              <>
                <Text style={[styles.label, { color: colors.muted }]}>{t.recoveryPin}</Text>
                <TextInput
                  value={recoveryPin}
                  onChangeText={setRecoveryPin}
                  keyboardType="numeric"
                  placeholder="e.g. 4829"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
                  ]}
                />
              </>
            )}

            {mode === 'reset' && (
              <>
                <Text style={[styles.label, { color: colors.muted }]}>{t.newPassword}</Text>
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  placeholder="New strong password"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.cardAlt, color: colors.text, borderColor: colors.border },
                  ]}
                />
              </>
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={loading}
              style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: loading ? 0.65 : 1 }]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === 'login' ? t.signIn : mode === 'register' ? t.createAccount : t.resetPassword}
                </Text>
              )}
            </Pressable>

            <View style={styles.footerMeta}>
              {mode === 'login' ? (
                <Pressable onPress={() => setMode('reset')}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                    {t.forgotPassword}
                  </Text>
                </Pressable>
              ) : mode === 'reset' ? (
                <Pressable onPress={() => setMode('login')}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                    {t.backToLogin}
                  </Text>
                </Pressable>
              ) : (
                <Text style={{ color: colors.muted, fontSize: 12 }}>Secure JWT Session</Text>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={14} color={colors.success} />
                <Text style={{ color: colors.muted, fontSize: 12 }}>Live Sync</Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <Pressable
              onPress={handleDemo}
              disabled={loading}
              style={[styles.demoBtn, { borderColor: colors.border, backgroundColor: colors.cardAlt }]}
            >
              <Sparkles size={16} color={colors.primary} />
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>
                {t.demoPreview}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 40, gap: 18 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  langRow: { flexDirection: 'row', gap: 6 },
  langChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  themeBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBlock: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  appTitle: { fontSize: 24, fontWeight: '800' },
  appSub: { fontSize: 12, marginTop: 2 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 8,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: { fontSize: 13, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14,
  },
  rowTwo: { flexDirection: 'row', gap: 10 },
  passWrap: { flexDirection: 'row', alignItems: 'center' },
  eyeBtn: {
    position: 'absolute',
    right: 12,
    padding: 6,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  footerMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  divider: { height: 1, marginVertical: 8 },
  demoBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
