import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { PillButton, colors, radii, spacing, typography } from "@/design-system";
import { t } from "@/i18n";

import { usePhotoEditor } from "./usePhotoEditor";

export function PhotoEditor({ uri }: { uri: string }) {
  const editor = usePhotoEditor(uri);
  const [failedUri, setFailedUri] = useState<string>();
  const imageFailed = failedUri === editor.previewUri;

  return (
    <>
      {imageFailed ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {t("media.previewError")}
        </Text>
      ) : (
        <Image
          source={{ uri: editor.previewUri }}
          style={styles.preview}
          contentFit="contain"
          accessibilityLabel={t("media.photoPreview")}
          accessible
          onError={() => setFailedUri(editor.previewUri)}
        />
      )}
      <View style={styles.actions}>
        <PillButton
          title={t("media.rotate")}
          onPress={() => void editor.apply("rotate")}
          disabled={editor.busy}
          variant="secondary"
          compact
        />
        <PillButton
          title={t("media.flip")}
          onPress={() => void editor.apply("flip")}
          disabled={editor.busy}
          variant="secondary"
          compact
        />
        <PillButton
          title={t("media.cropSquare")}
          onPress={() => void editor.apply("square")}
          disabled={editor.busy}
          variant="secondary"
          compact
        />
        <PillButton
          title={t("media.cropPortrait")}
          onPress={() => void editor.apply("portrait")}
          disabled={editor.busy}
          variant="secondary"
          compact
        />
        {editor.backgroundBlurAvailable ? (
          <PillButton
            title={t("media.backgroundBlur")}
            onPress={() => void editor.apply("backgroundBlur")}
            disabled={imageFailed || editor.busy || editor.hasBackgroundBlur}
            variant="secondary"
            compact
          />
        ) : null}
        {editor.hasEdits ? (
          <>
            <PillButton
              title={t("media.undo")}
              onPress={editor.undo}
              disabled={editor.busy}
              variant="secondary"
              compact
            />
            <PillButton
              title={t(editor.showOriginal ? "media.showEdits" : "media.showOriginal")}
              onPress={editor.toggleOriginal}
              disabled={editor.busy}
              variant="secondary"
              compact
            />
          </>
        ) : null}
      </View>
      {editor.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {t(editor.error === "noSubject" ? "media.blurNoSubject" : "media.editError")}
        </Text>
      ) : null}
      <PillButton
        title={t("media.sharePhoto")}
        onPress={editor.share}
        disabled={imageFailed}
        loading={editor.busy}
        variant="secondary"
        compact
      />
    </>
  );
}

const styles = StyleSheet.create({
  preview: { height: 280, borderRadius: radii.m, backgroundColor: colors.background },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  error: { ...typography.callout, color: colors.textSecondary, textAlign: "center" },
});
