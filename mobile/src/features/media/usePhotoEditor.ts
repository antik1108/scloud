import { File } from "expo-file-system";
import { FlipType, ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";

import { blurBackground, isBackgroundBlurAvailable } from "@/services/vision/portraitEffects";

export type PhotoOperation = "rotate" | "flip" | "square" | "portrait" | "backgroundBlur";

type GeometryOperation = Exclude<PhotoOperation, "backgroundBlur">;

async function renderGeometry(source: string, operations: GeometryOperation[]): Promise<string> {
  const context = ImageManipulator.manipulate(source);
  try {
    for (const operation of operations) {
      if (operation === "rotate") context.rotate(90);
      else if (operation === "flip") context.flip(FlipType.Horizontal);
      else {
        const image = await context.renderAsync();
        try {
          const ratio = operation === "square" ? 1 : 4 / 5;
          const width = Math.min(image.width, Math.max(1, Math.round(image.height * ratio)));
          const height = Math.min(image.height, Math.max(1, Math.round(image.width / ratio)));
          context.crop({
            originX: Math.floor((image.width - width) / 2),
            originY: Math.floor((image.height - height) / 2),
            width,
            height,
          });
        } finally {
          image.release();
        }
      }
    }
    const image = await context.renderAsync();
    try {
      return (await image.saveAsync({ format: SaveFormat.PNG })).uri;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

function removeTemporaryImage(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Android can evict cache files while the editor is open.
  }
}

async function renderPhoto(source: string, operations: PhotoOperation[]): Promise<string> {
  if (operations.length === 0) return source;

  const blurAt = operations.indexOf("backgroundBlur");
  const isGeometry = (operation: PhotoOperation): operation is GeometryOperation =>
    operation !== "backgroundBlur";
  if (blurAt === -1) return renderGeometry(source, operations.filter(isGeometry));

  // Normalize orientation and file format before the native module decodes the image.
  const input = await renderGeometry(source, operations.slice(0, blurAt).filter(isGeometry));
  let blurred: string;
  try {
    blurred = await blurBackground(input);
  } finally {
    removeTemporaryImage(input);
  }

  const afterBlur = operations.slice(blurAt + 1).filter(isGeometry);
  if (afterBlur.length === 0) return blurred;
  try {
    return await renderGeometry(blurred, afterBlur);
  } finally {
    removeTemporaryImage(blurred);
  }
}

export function usePhotoEditor(source: string) {
  const [edit, setEdit] = useState<{ uri: string; operations: PhotoOperation[] }>({
    uri: source,
    operations: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"edit" | "noSubject">();
  const [showOriginal, setShowOriginal] = useState(false);
  const pending = useRef(false);

  async function perform(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (reason) {
      setError(
        typeof reason === "object" && reason !== null && "code" in reason && reason.code === "ERR_NO_SUBJECT"
          ? "noSubject"
          : "edit",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function change(operations: PhotoOperation[]) {
    return perform(async () => {
      const uri = await renderPhoto(source, operations);
      setEdit({ uri, operations });
      setShowOriginal(false);
    });
  }

  return {
    previewUri: showOriginal ? source : edit.uri,
    hasEdits: edit.operations.length > 0,
    showOriginal,
    backgroundBlurAvailable: isBackgroundBlurAvailable(),
    hasBackgroundBlur: edit.operations.includes("backgroundBlur"),
    busy,
    error,
    apply: (operation: PhotoOperation) => change([...edit.operations, operation]),
    undo: () => change(edit.operations.slice(0, -1)),
    toggleOriginal: () => setShowOriginal((current) => !current),
    share: () => perform(() => Sharing.shareAsync(edit.uri)),
  };
}
