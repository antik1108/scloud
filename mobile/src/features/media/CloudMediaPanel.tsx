import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { Card, PillButton, colors, spacing, typography } from "@/design-system";
import { useAccount } from "@/features/account/AccountProvider";
import { t } from "@/i18n";
import { useServices } from "@/services/ServicesProvider";
import type { CloudMediaItem, CloudMediaKind, CloudMediaPage } from "@/services/types";

export function CloudMediaPanel({
  kind,
  uri,
  restore,
}: {
  kind: CloudMediaKind;
  uri?: string;
  restore: (uri: string) => void;
}) {
  const [libraryOpen, setLibraryOpen] = useState(false);

  return (
    <>
      {uri ? <BackupButton key={uri} kind={kind} uri={uri} /> : null}
      <PillButton
        title={t(libraryOpen ? "cloud.close" : "cloud.open")}
        variant="secondary"
        onPress={() => setLibraryOpen((open) => !open)}
      />
      {libraryOpen ? <AccountLibrary kind={kind} restore={restore} /> : null}
    </>
  );
}

function BackupButton({ kind, uri }: { kind: CloudMediaKind; uri: string }) {
  const { cloudMedia } = useServices();
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");
  const pending = useRef(false);

  async function backup() {
    if (pending.current) return;
    pending.current = true;
    setStatus("busy");
    try {
      await cloudMedia.backup(kind, uri);
      setStatus("done");
    } catch {
      setStatus("error");
    } finally {
      pending.current = false;
    }
  }

  return (
    <>
      <PillButton
        title={t(kind === "photo" ? "cloud.backupSource" : "cloud.backup")}
        onPress={backup}
        loading={status === "busy"}
        disabled={status === "done"}
        variant="secondary"
      />
      {status === "done" ? (
        <Text accessibilityLiveRegion="polite" style={styles.detail}>
          {t("cloud.backedUp")}
        </Text>
      ) : null}
      {status === "error" ? (
        <Text accessibilityRole="alert" style={styles.detail}>
          {t("cloud.backupError")}
        </Text>
      ) : null}
    </>
  );
}

function AccountLibrary({ kind, restore }: { kind: CloudMediaKind; restore: (uri: string) => void }) {
  const { state } = useAccount();
  if (state.status !== "ready") {
    return (
      <Text style={styles.detail}>
        {t(state.status === "loading" ? "cloud.loading" : "cloud.accountNeeded")}
      </Text>
    );
  }
  return <Library key={state.session.uid} kind={kind} restore={restore} />;
}

function Library({ kind, restore }: { kind: CloudMediaKind; restore: (uri: string) => void }) {
  const { cloudMedia } = useServices();
  const [page, setPage] = useState<CloudMediaPage>({ items: [] });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    cloudMedia
      .list(kind)
      .then(
        (result) => {
          if (active) setPage(result);
        },
        () => {
          if (active) setError(true);
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cloudMedia, kind, refresh]);

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function confirmRemove(item: CloudMediaItem) {
    Alert.alert(t("cloud.remove"), t("cloud.removeConfirmation"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("cloud.remove"),
        style: "destructive",
        onPress: () =>
          void run(async () => {
            await cloudMedia.remove(kind, item);
            setPage((current) => ({
              ...current,
              items: current.items.filter((entry) => entry.id !== item.id),
            }));
          }),
      },
    ]);
  }

  return (
    <Card style={styles.panel}>
      <Text accessibilityRole="header" style={styles.name}>
        {t("cloud.open")}
      </Text>
      {loading ? <Text style={styles.detail}>{t("cloud.loading")}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.detail}>
          {t("cloud.error")}
        </Text>
      ) : null}
      {!loading && !error && page.items.length === 0 ? (
        <Text style={styles.detail}>{t("cloud.empty")}</Text>
      ) : null}
      {page.items.map((item) => (
        <View key={item.id} style={styles.panel}>
          <Text numberOfLines={1} style={styles.name}>
            {item.name}
          </Text>
          <View style={styles.row}>
            <PillButton
              title={t("cloud.restore")}
              disabled={busy || loading}
              variant="secondary"
              compact
              onPress={() => void run(async () => restore(await cloudMedia.download(kind, item)))}
            />
            <PillButton
              title={t("cloud.remove")}
              disabled={busy || loading}
              variant="destructive"
              compact
              onPress={() => confirmRemove(item)}
            />
          </View>
        </View>
      ))}
      {page.nextPageToken ? (
        <PillButton
          title={t("cloud.more")}
          disabled={busy || loading}
          variant="secondary"
          compact
          onPress={() =>
            void run(async () => {
              const next = await cloudMedia.list(kind, page.nextPageToken);
              setPage((current) => ({
                items: [...current.items, ...next.items],
                nextPageToken: next.nextPageToken,
              }));
            })
          }
        />
      ) : null}
      <PillButton
        title={t("cloud.refresh")}
        disabled={busy || loading}
        variant="secondary"
        compact
        onPress={() => {
          setLoading(true);
          setError(false);
          setRefresh((current) => current + 1);
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.s },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.s },
  name: { ...typography.headline, color: colors.textPrimary },
  detail: { ...typography.callout, color: colors.textSecondary },
});
