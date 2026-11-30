import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { PillButton, colors, radii, spacing, typography } from "@/design-system";
import { t } from "@/i18n";
import { runtimeEnv } from "@/lib/env";
import { toUserMessage } from "@/lib/errors";

import { useAccount } from "./AccountProvider";

export function EmailSignIn() {
  const { requestEmailCode, signInWithEmailCode } = useAccount();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [linkGuest, setLinkGuest] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (sent) await signInWithEmailCode(email.trim(), code, linkGuest);
      else {
        await requestEmailCode(email.trim());
        setSent(true);
      }
    } catch (reason) {
      const invalid =
        typeof reason === "object" &&
        reason !== null &&
        "code" in reason &&
        reason.code === "functions/invalid-argument";
      setError(sent && invalid ? t("account.codeError") : toUserMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <TextInput
        accessibilityLabel={t("account.email")}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        onChangeText={setEmail}
        editable={!busy && !sent}
        placeholder={t("account.email")}
        placeholderTextColor={colors.textSecondary}
        style={styles.input}
        value={email}
      />
      {sent ? (
        <>
          <Text style={styles.detail}>
            {t(runtimeEnv.useEmulator ? "account.emulatorCodeSent" : "account.codeSent")}
          </Text>
          <TextInput
            accessibilityLabel={t("account.code")}
            autoComplete="one-time-code"
            editable={!busy}
            keyboardType="number-pad"
            maxLength={6}
            onChangeText={(value) => setCode(value.replace(/\D/g, ""))}
            placeholder={t("account.code")}
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            value={code}
          />
        </>
      ) : null}
      <PillButton
        title={t(linkGuest ? "account.linkGuest" : "account.useExisting")}
        disabled={busy}
        onPress={() => setLinkGuest((value) => !value)}
        variant="secondary"
        compact
      />
      {!linkGuest ? <Text style={styles.detail}>{t("account.existingNotice")}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.detail}>
          {error}
        </Text>
      ) : null}
      <PillButton
        title={t(sent ? "account.checkCode" : "account.sendCode")}
        disabled={sent ? code.length !== 6 : !email.trim().includes("@")}
        loading={busy}
        onPress={submit}
        variant="secondary"
      />
      {sent ? (
        <PillButton
          title={t("account.changeEmail")}
          disabled={busy}
          variant="secondary"
          compact
          onPress={() => {
            setSent(false);
            setCode("");
            setError("");
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.s },
  input: {
    ...typography.callout,
    borderRadius: radii.m,
    padding: spacing.s,
    color: colors.textPrimary,
    backgroundColor: colors.background,
  },
  detail: { ...typography.callout, color: colors.textSecondary },
});
