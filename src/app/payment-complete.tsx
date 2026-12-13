import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Platform, Text, View } from 'react-native';
import { colors, type } from '../lib/theme';

// Return target of the PayAnywhere page (fastride://payment-complete, or this route on web).
// The trip itself updates live from the backend, so this only closes the payment window.
if (Platform.OS === 'web') WebBrowser.maybeCompleteAuthSession();

export default function PaymentComplete() {
  useEffect(() => {
    if (Platform.OS === 'web' && globalThis.opener) { globalThis.close(); return; }
    WebBrowser.dismissBrowser();
    const t = setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/')), 300);
    return () => clearTimeout(t);
  }, []);
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}><Text style={type.heading}>Payment received. You can close this window.</Text></View>;
}
