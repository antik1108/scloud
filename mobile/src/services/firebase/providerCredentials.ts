import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { GoogleAuthProvider, OAuthProvider, type AuthCredential } from "firebase/auth";

export async function appleCredential(): Promise<AuthCredential | null> {
  const apple = await import("expo-apple-authentication");
  if (!(await apple.isAvailableAsync())) throw new Error("Apple sign-in unavailable");
  const rawNonce = randomUUID();
  const nonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const response = await apple.signInAsync({
      nonce,
      requestedScopes: [apple.AppleAuthenticationScope.EMAIL],
    });
    if (!response.identityToken) throw new Error("Apple identity token unavailable");
    return new OAuthProvider("apple.com").credential({ idToken: response.identityToken, rawNonce });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ERR_REQUEST_CANCELED") return null;
    throw error;
  }
}

export async function googleCredential(): Promise<AuthCredential | null> {
  const { GoogleSignin, isSuccessResponse } = await import("@react-native-google-signin/google-signin");
  GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return null;
  if (!response.data.idToken) throw new Error("Google identity token unavailable");
  return GoogleAuthProvider.credential(response.data.idToken);
}
