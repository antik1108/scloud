import { useEvent } from "expo";
import { useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Card, EmptyState, PillButton, Screen, colors, radii, spacing, typography } from "@/design-system";
import { t } from "@/i18n";

import { CloudMediaPanel } from "./CloudMediaPanel";
import { PhotoEditor } from "./PhotoEditor";
import { useMediaScreen, type MediaKind } from "./useMediaScreen";

export function MediaScreen({ kind }: { kind: MediaKind }) {
  const { uri, busy, error, choose, takePhoto, openSettings, clear, restore } = useMediaScreen(kind);
  const photo = kind === "photo";

  return (
    <Screen title={t(photo ? "tabs.photos" : "tabs.videos")} tabBarSpacing>
      <Card style={styles.card}>
        {uri ? (
          photo ? (
            <PhotoEditor key={uri} uri={uri} />
          ) : (
            <VideoPreview key={uri} uri={uri} />
          )
        ) : (
          <EmptyState
            title={t(photo ? "media.photoTitle" : "media.videoTitle")}
            message={t("media.localPreview")}
          />
        )}
        {error ? (
          <MediaError message={t(error === "picker" ? "media.pickerError" : "media.cameraPermissionError")} />
        ) : null}
        <PillButton
          title={t(photo ? "media.choosePhoto" : "media.chooseVideo")}
          onPress={choose}
          loading={busy}
        />
        {photo ? (
          <PillButton title={t("media.takePhoto")} onPress={takePhoto} disabled={busy} variant="secondary" />
        ) : null}
        {error === "cameraBlocked" ? (
          <PillButton title={t("common.openSettings")} onPress={openSettings} variant="secondary" compact />
        ) : null}
        {uri ? (
          <PillButton title={t("media.clearPreview")} onPress={clear} disabled={busy} variant="secondary" />
        ) : null}
        <CloudMediaPanel kind={kind} uri={uri} restore={restore} />
      </Card>
    </Screen>
  );
}

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri);
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useFocusEffect(useCallback(() => () => player.pause(), [player]));

  if (status === "error") return <MediaError message={t("media.previewError")} />;
  return (
    <View style={styles.preview}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls
        accessibilityLabel={t("media.videoPreview")}
      />
    </View>
  );
}

function MediaError({ message }: { message: string }) {
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.m },
  preview: { height: 320, borderRadius: radii.m, backgroundColor: colors.background, overflow: "hidden" },
  error: { ...typography.callout, color: colors.textSecondary, textAlign: "center" },
});
