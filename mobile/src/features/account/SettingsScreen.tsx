import { router } from "expo-router";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

import { Card, PillButton, Screen, SectionHeader, colors, spacing, typography } from "@/design-system";
import { t } from "@/i18n";
import { runtimeEnv } from "@/lib/env";

import type { SignInProvider } from "@/services/types";

import { EmailSignIn } from "./EmailSignIn";
import { useAccount } from "./AccountProvider";

export function SettingsScreen() {
  const { state, retry, signIn, signOut, providers, emailEnabled } = useAccount();

  function chooseProvider(provider: SignInProvider) {
    Alert.alert(t("account.chooseMode"), t("account.existingNotice"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("account.linkGuest"), onPress: () => signIn(provider, true) },
      { text: t("account.useExisting"), onPress: () => signIn(provider, false) },
    ]);
  }

  function confirmSignOut() {
    Alert.alert(t("account.signOut"), t("account.signOutConfirmation"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("account.signOut"), style: "destructive", onPress: signOut },
    ]);
  }

  return (
    <Screen title={t("tabs.settings")} tabBarSpacing>
      <SectionHeader title={t("account.profile")} />
      <Card style={styles.card}>
        {state.status === "loading" ? <ActivityIndicator accessibilityLabel={t("account.loading")} /> : null}
        {state.status === "error" ? (
          <>
            <Text accessibilityRole="alert" style={styles.detail}>
              {state.message}
            </Text>
            <PillButton title={t("account.retry")} onPress={retry} variant="secondary" compact />
          </>
        ) : null}
        {state.status === "ready" ? (
          <>
            <Text style={styles.name}>
              {state.session.isAnonymous ? t("account.guest") : state.session.email}
            </Text>
            {state.session.isAnonymous &&
              providers.map((provider) => (
                <PillButton
                  key={provider}
                  title={t(provider === "apple" ? "account.apple" : "account.google")}
                  onPress={() => chooseProvider(provider)}
                  variant="secondary"
                />
              ))}
            {state.session.isAnonymous && emailEnabled ? <EmailSignIn /> : null}
            <PillButton title={t("account.signOut")} onPress={confirmSignOut} variant="secondary" compact />
          </>
        ) : null}
      </Card>
      {runtimeEnv.appEnv === "dev" ? (
        <View style={styles.card}>
          <SectionHeader title={t("account.developer")} />
          <PillButton
            title={t("account.devTools")}
            variant="secondary"
            onPress={() => router.push("/dev-tools")}
          />
          <PillButton
            title={t("account.designSystem")}
            variant="secondary"
            onPress={() => router.push("/design-system")}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.m },
  name: { ...typography.headline, color: colors.textPrimary },
  detail: { ...typography.callout, color: colors.textSecondary },
});
