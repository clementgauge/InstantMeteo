export const APK_DOWNLOADED_STORAGE_KEY = 'instant_meteo_apk_downloaded_v1';
export const APK_DOWNLOADED_EVENT = 'instant_meteo_apk_downloaded';

export function hasDownloadedAndroidApk(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(APK_DOWNLOADED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAndroidApkDownloaded(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(APK_DOWNLOADED_STORAGE_KEY, '1');
  } catch {
    // ignore storage restrictions
  }
  try {
    window.dispatchEvent(new CustomEvent(APK_DOWNLOADED_EVENT));
  } catch {
    // ignore event dispatch errors
  }
}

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
