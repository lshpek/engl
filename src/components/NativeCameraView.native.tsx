import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system';
import { Camera, Image as ImageIcon } from 'lucide-react-native';
import type { NativeCameraHandle, NativeCameraViewProps } from './NativeCameraView';

const MARBLE_BG = '#050811';
const MARBLE_TEXT = '#F8FAFC';
const BRONZE = '#38BDF8';

export const NativeCameraView = React.forwardRef<NativeCameraHandle, NativeCameraViewProps>(
  ({ facing, enableTorch, zoomLevel, barcodeScanningEnabled, onBarcodeScanned, onOpenGallery }, ref) => {
    const [permission, requestPermission] = useCameraPermissions();
    const camRef = useRef<CameraView | null>(null);
    const autoRequestedRef = useRef(false);

    useEffect(() => {
      if (permission && !permission.granted && permission.canAskAgain && !autoRequestedRef.current) {
        autoRequestedRef.current = true;
        void requestPermission();
      }
    }, [permission, requestPermission]);

    useImperativeHandle(ref, () => ({
      takePicture: async () => {
        if (!camRef.current) return null;
        try {
          const pic = await camRef.current.takePictureAsync({
            base64: true,
            quality: 0.68,
            shutterSound: false,
            skipProcessing: false,
          });
          if (!pic?.uri) return null;
          let b64 = pic.base64 || '';
          if (!b64) {
            try {
              b64 = await FileSystem.readAsStringAsync(pic.uri, {
                encoding: FileSystem.EncodingType.Base64,
              });
            } catch {}
          }
          // Delete temporary capture file immediately so Android Gallery NEVER indexes it
          try {
            await FileSystem.deleteAsync(pic.uri, { idempotent: true });
          } catch {}
          return {
            uri: b64 ? `data:image/jpeg;base64,${b64}` : pic.uri,
            base64: b64,
            mimeType: 'image/jpeg',
          };
        } catch {
          return null;
        }
      },
    }));

    if (!permission) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={BRONZE} />
          <Text style={styles.sub}>Подключаю камеру…</Text>
        </View>
      );
    }

    if (!permission.granted) {
      return (
        <View style={styles.center}>
          <View style={styles.iconRing}>
            <Camera size={28} color={BRONZE} />
          </View>
          <Text style={styles.title}>Нужен доступ к камере</Text>
          <Text style={styles.sub}>
            Разреши доступ к камере, чтобы снимать еду, штрихкоды и отчёты формы прямо внутри приложения.
          </Text>
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                if (permission.canAskAgain) {
                  void requestPermission();
                } else {
                  void Linking.openSettings().catch(() => {});
                }
              }}
              activeOpacity={0.85}
            >
              <Camera size={15} color={MARBLE_BG} />
              <Text style={styles.primaryBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>
                {permission.canAskAgain ? 'Разрешить камеру' : 'Открыть настройки'}
              </Text>
            </TouchableOpacity>
            {onOpenGallery && (
              <TouchableOpacity
                style={styles.outlineBtn}
                onPress={onOpenGallery}
                activeOpacity={0.82}
              >
                <ImageIcon size={15} color={BRONZE} />
                <Text style={styles.outlineBtnText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.84}>Галерея</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      );
    }

    // Map zoomLevel (1x..10x) cleanly into expo-camera normalized zoom (0..1)
    const normalizedZoom = Math.max(0, Math.min(1, (Math.max(1, zoomLevel) - 1) / 9));

    return (
      <CameraView
        ref={camRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        enableTorch={enableTorch}
        zoom={normalizedZoom}
        mirror={false}
        mute={true}
        barcodeScannerSettings={
          barcodeScanningEnabled
            ? { barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'qr'] }
            : undefined
        }
        onBarcodeScanned={
          barcodeScanningEnabled && onBarcodeScanned
            ? (res) => {
                const raw = String(res?.data || '').replace(/\D/g, '');
                if (raw.length >= 8) {
                  onBarcodeScanned({
                    raw,
                    bounds: (res as any)?.bounds,
                    cornerPoints: (res as any)?.cornerPoints,
                  });
                }
              }
            : undefined
        }
      />
    );
  }
);

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: MARBLE_BG,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  iconRing: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: MARBLE_TEXT,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  sub: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BRONZE,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 44,
  },
  primaryBtnText: {
    color: MARBLE_BG,
    fontSize: 13,
    fontWeight: '700',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.42)',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
  },
  outlineBtnText: {
    color: BRONZE,
    fontSize: 13,
    fontWeight: '700',
  },
});
