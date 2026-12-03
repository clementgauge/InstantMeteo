export function isLaunchedFromAndroidApk(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  try {
    const ua = navigator.userAgent || '';
    if (/InstantMeteoFranceNativeAndroid/i.test(ua)) {
      return true;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('apk') === '1' || params.get('source') === 'apk') {
      return true;
    }

    if (
      typeof document !== 'undefined' &&
      document.referrer &&
      /android-app:\/\/com\.climafrance\.precision/i.test(document.referrer)
    ) {
      return true;
    }
  } catch {
    // ignore environment restrictions
  }

  return false;
}
