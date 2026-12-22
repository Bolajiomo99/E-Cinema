import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Network from 'expo-network';
import * as ScreenCapture from 'expo-screen-capture';
import * as WebBrowser from 'expo-web-browser';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { onOpenInApp } from '@/lib/open-url';
import { pushToken, registerScript } from '@/lib/push';
import {
  DIGITAL_PURCHASE,
  PAY_HOSTS,
  PROTECTED,
  SELL_DIGITAL_IN_APP,
  SITE,
  TABS,
  type TabName,
  sitePath,
} from '@/lib/site';
import { colors, font } from '@/lib/theme';

// Runs before each page: the native tab bar replaces the site's own, the page knows it is in
// the app, and the share button works on Android too.
const BEFORE = `(function(){
  document.documentElement.classList.add('in-app');
  var s=document.createElement('style');
  s.textContent='.tabbar{display:none!important}body:has(> .tabbar){padding-bottom:0!important}';
  (document.head||document.documentElement).appendChild(s);
  if(!navigator.share){navigator.share=function(d){window.ReactNativeWebView.postMessage(JSON.stringify({type:'share',title:d&&d.title,text:d&&d.text,url:d&&d.url}));return Promise.resolve();};}
})();true;`;

type Props = { tab: TabName };

export function WebScreen({ tab }: Props) {
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const insets = useSafeAreaInsets();
  const [uri, setUri] = useState(SITE + TABS[tab]);
  const [canBack, setCanBack] = useState(false);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const path = useRef(TABS[tab] as string);
  const focused = useRef(false);
  const loaded = useRef(false);

  // Screenshots and screen recording are blocked while a film is on screen.
  const guard = useCallback((p: string) => {
    const key = `tab-${tab}`;
    if (focused.current && PROTECTED.test(p)) ScreenCapture.preventScreenCaptureAsync(key).catch(() => {});
    else ScreenCapture.allowScreenCaptureAsync(key).catch(() => {});
  }, [tab]);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      guard(path.current);
      return () => {
        focused.current = false;
        guard(path.current);
      };
    }, [guard]),
  );

  // Android back button goes back inside the page history first.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (canBack) {
          web.current?.goBack();
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [canBack]),
  );

  // Alerts and e-cinema.net links open in the Home tab.
  useEffect(() => {
    if (tab !== 'index') return;
    return onOpenInApp((p) => {
      if (loaded.current && web.current) web.current.injectJavaScript(`location.assign(${JSON.stringify(p)});true;`);
      else setUri(SITE + p);
    });
  }, [tab]);

  useEffect(() => {
    const sub = Network.addNetworkStateListener((s) => {
      if (s.isInternetReachable && offline) {
        setOffline(false);
        web.current?.reload();
      }
    });
    return () => sub.remove();
  }, [offline]);

  const onNav = (n: WebViewNavigation) => {
    setCanBack(n.canGoBack);
    const p = sitePath(n.url);
    if (p) {
      path.current = p;
      guard(p);
    }
  };

  const onLoaded = async () => {
    setLoading(false);
    loaded.current = true;
    const t = await pushToken();
    if (t) web.current?.injectJavaScript(registerScript(t));
  };

  const shouldLoad = (req: ShouldStartLoadRequest) => {
    if (req.url.startsWith('about:') || req.url.startsWith('blob:') || req.url.startsWith('data:')) return true;
    const p = sitePath(req.url);
    if (p !== null) {
      if (req.isTopFrame === false) return true;
      if (!SELL_DIGITAL_IN_APP && DIGITAL_PURCHASE.test(p)) {
        router.push({ pathname: '/buy-on-web', params: { from: p } });
        return false;
      }
      // A tab's start page switches to that tab.
      const other = (Object.keys(TABS) as TabName[]).find((k) => k !== tab && TABS[k] === p);
      if (other && other !== 'clips') {
        Haptics.selectionAsync().catch(() => {});
        router.navigate(other === 'index' ? '/' : `/${other}`);
        return false;
      }
      return true;
    }
    let host = '';
    try {
      host = new URL(req.url).hostname;
    } catch {
      return false;
    }
    if (PAY_HOSTS.some((h) => h.test(host)) || req.isTopFrame === false) return true;
    // Anything else (help articles elsewhere, social links) opens in the system browser sheet.
    if (/^https?:/.test(req.url)) WebBrowser.openBrowserAsync(req.url).catch(() => {});
    return false;
  };

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type?: string; title?: string; text?: string; url?: string };
      if (m.type === 'share') Share.share({ title: m.title, message: [m.text, m.url].filter(Boolean).join('\n'), url: m.url }).catch(() => {});
    } catch {}
  };

  if (offline) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.logo}>E-cinema</Text>
        <Text style={styles.title}>You're offline</Text>
        <Text style={styles.body}>Check your connection. Your tickets are safe and the page comes back as soon as you're online.</Text>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
          onPress={() => {
            setOffline(false);
            setLoading(true);
            web.current?.reload();
          }}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.fill, { paddingTop: insets.top }]}>
      <WebView
        ref={web}
        source={{ uri }}
        style={styles.web}
        applicationNameForUserAgent="ECinemaApp/1.0"
        injectedJavaScriptBeforeContentLoaded={BEFORE}
        injectedJavaScriptBeforeContentLoadedForMainFrameOnly
        onShouldStartLoadWithRequest={shouldLoad}
        onNavigationStateChange={onNav}
        onLoadEnd={onLoaded}
        onMessage={onMessage}
        onError={() => setOffline(true)}
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsFullscreenVideo
        allowsBackForwardNavigationGestures
        allowsLinkPreview={false}
        pullToRefreshEnabled
        mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
        decelerationRate="normal"
        setSupportMultipleWindows={false}
        webviewDebuggingEnabled={__DEV__}
        contentInsetAdjustmentBehavior="never"
        bounces
        overScrollMode="never"
        originWhitelist={['https://*', 'about:*', 'blob:*', 'data:*']}
      />
      {loading && (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color={colors.red} size="large" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  web: { flex: 1, backgroundColor: colors.bg },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.bg, gap: 12 },
  logo: { color: colors.red, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 12, fontFamily: font },
  title: { color: colors.text, fontSize: 22, fontWeight: '700', fontFamily: font },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320, fontFamily: font },
  button: { marginTop: 12, backgroundColor: colors.red, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 10 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700', fontFamily: font },
});
