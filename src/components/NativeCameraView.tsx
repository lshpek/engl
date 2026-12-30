import React from 'react';
import { NativeBarcodePayload } from './scanner/barcodeAutoCapture';

export interface NativeCameraHandle {
  takePicture: () => Promise<{ uri: string; base64: string; mimeType: string } | null>;
}

export interface NativeCameraViewProps {
  facing: 'front' | 'back';
  enableTorch: boolean;
  zoomLevel: number;
  barcodeScanningEnabled: boolean;
  onBarcodeScanned?: (payload: NativeBarcodePayload) => void;
  onOpenGallery?: () => void;
}

/**
 * Web stub — web uses HTML5 <video> getUserMedia directly inside FullScreenScannerModal.
 */
export const NativeCameraView = React.forwardRef<NativeCameraHandle, NativeCameraViewProps>(
  (_props, _ref) => null
);
