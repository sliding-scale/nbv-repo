import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ConvexHttpClient } from 'convex/browser';
import { ConvexReactClient } from 'convex/react';
import type { TokenStorage } from '@convex-dev/auth/react';

/** Convex deployment URL, from EXPO_PUBLIC_CONVEX_URL in .env.local. */
export const CONVEX_URL = process.env.EXPO_PUBLIC_CONVEX_URL ?? '';

/** null when the URL isn't configured; the root layout shows a setup message instead. */
export const convex = CONVEX_URL ? new ConvexReactClient(CONVEX_URL, { unsavedChangesWarning: false }) : null;

// Sign-in is an action. The default client sends it on the live WebSocket, so a dropped
// connection (close 1006) leaves the code screen spinning after the server has already
// accepted the code. A normal request still returns the session.
if (convex) {
  const http = new ConvexHttpClient(CONVEX_URL);
  const throughSocket = convex.action.bind(convex);
  convex.action = ((reference: unknown, ...rest: unknown[]) => {
    if (reference === 'auth:signIn') return http.action(reference, rest[0]);
    return throughSocket(reference as never, ...(rest as []));
  }) as typeof convex.action;
}

/**
 * Where the sign-in tokens (short-lived JWT + refresh token) are kept between launches:
 * the iOS Keychain / Android Keystore via expo-secure-store. Secure store doesn't exist on
 * web, so the web build falls back to localStorage.
 */
export const tokenStorage: TokenStorage =
  Platform.OS === 'web'
    ? {
        getItem: (key) => globalThis.localStorage?.getItem(key) ?? null,
        setItem: (key, value) => globalThis.localStorage?.setItem(key, value),
        removeItem: (key) => globalThis.localStorage?.removeItem(key),
      }
    : {
        getItem: (key) => SecureStore.getItemAsync(key),
        setItem: (key, value) => SecureStore.setItemAsync(key, value),
        removeItem: (key) => SecureStore.deleteItemAsync(key),
      };
