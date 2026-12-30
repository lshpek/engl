import React from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Line as SvgLine, Mask, Path as SvgPath, Rect as SvgRect } from 'react-native-svg';
import { BarcodeScanState } from './scanner/barcodeAutoCapture';

interface BarcodeViewfinderOverlayProps {
  frameW: number;
  frameH: number;
  topHudH: number;
  freeH: number;
  barcodeW: number;
  barcodeH: number;
  scanLineAnim: Animated.Value;
  scanState?: BarcodeScanState;
}

const HALIDE_YELLOW = '#EFECE6';
const LOCKED_GREEN = '#30D158';

/**
 * Halide-matched pure-black SVG-masked barcode viewfinder with precision
 * #EFECE6 optical corner brackets, center reticle ticks, laser sweep,
 * and locking/locked auto-capture feedback.
 */
export const BarcodeViewfinderOverlay: React.FC<BarcodeViewfinderOverlayProps> = React.memo(({
  frameW,
  frameH,
  topHudH,
  freeH,
  barcodeW,
  barcodeH,
  scanLineAnim,
  scanState = 'searching',
}) => {
  if (frameW <= 0 || frameH <= 0) return null;

  const cutX = Math.round((frameW - barcodeW) / 2);
  const cutY = Math.max(topHudH + 14, Math.round(topHudH + (freeH - barcodeH) / 2));
  const r = 16;
  const arm = 22;
  const x1 = cutX;
  const y1 = cutY;
  const x2 = cutX + barcodeW;
  const y2 = cutY + barcodeH;
  const midY = Math.round((y1 + y2) / 2);

  const isLocked = scanState === 'locked';
  const isLocking = scanState === 'locking';
  const bracketColor = isLocked ? LOCKED_GREEN : HALIDE_YELLOW;
  const bracketWidth = isLocked ? 3.4 : isLocking ? 3.1 : 2.5;
  const frameStroke = isLocked
    ? 'rgba(48, 209, 88, 0.45)'
    : isLocking
    ? 'rgba(239, 236, 230, 0.42)'
    : 'rgba(255, 255, 255, 0.16)';
  const statusLabel = isLocked ? 'Штрихкод захвачен' : isLocking ? 'Держи ровно…' : null;

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <Svg width={frameW} height={frameH} style={StyleSheet.absoluteFill}>
        <Defs>
          <Mask id="omegaBarcodeMask">
            <SvgRect x={0} y={0} width={frameW} height={frameH} fill="#FFFFFF" />
            <SvgRect x={x1} y={y1} width={barcodeW} height={barcodeH} rx={r} ry={r} fill="#000000" />
          </Mask>
        </Defs>
        <SvgRect
          x={0}
          y={0}
          width={frameW}
          height={frameH}
          fill="rgba(0, 0, 0, 0.80)"
          mask="url(#omegaBarcodeMask)"
        />
        <SvgRect
          x={x1}
          y={y1}
          width={barcodeW}
          height={barcodeH}
          rx={r}
          ry={r}
          fill={isLocked ? 'rgba(48, 209, 88, 0.08)' : 'none'}
          stroke={frameStroke}
          strokeWidth={isLocked || isLocking ? 1.4 : 1}
        />
        {/* Halide optical corner brackets */}
        <SvgPath
          d={`M ${x1} ${y1 + r + arm} L ${x1} ${y1 + r} A ${r} ${r} 0 0 1 ${x1 + r} ${y1} L ${x1 + r + arm} ${y1}`}
          fill="none"
          stroke={bracketColor}
          strokeWidth={bracketWidth}
          strokeLinecap="round"
        />
        <SvgPath
          d={`M ${x2 - r - arm} ${y1} L ${x2 - r} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y1 + r} L ${x2} ${y1 + r + arm}`}
          fill="none"
          stroke={bracketColor}
          strokeWidth={bracketWidth}
          strokeLinecap="round"
        />
        <SvgPath
          d={`M ${x1} ${y2 - r - arm} L ${x1} ${y2 - r} A ${r} ${r} 0 0 0 ${x1 + r} ${y2} L ${x1 + r + arm} ${y2}`}
          fill="none"
          stroke={bracketColor}
          strokeWidth={bracketWidth}
          strokeLinecap="round"
        />
        <SvgPath
          d={`M ${x2 - r - arm} ${y2} L ${x2 - r} ${y2} A ${r} ${r} 0 0 0 ${x2} ${y2 - r} L ${x2} ${y2 - r - arm}`}
          fill="none"
          stroke={bracketColor}
          strokeWidth={bracketWidth}
          strokeLinecap="round"
        />
        {/* Subtle Halide horizontal reticle ticks */}
        <SvgLine x1={x1 - 6} y1={midY} x2={x1 + 6} y2={midY} stroke="rgba(255, 255, 255, 0.45)" strokeWidth={1.2} />
        <SvgLine x1={x2 - 6} y1={midY} x2={x2 + 6} y2={midY} stroke="rgba(255, 255, 255, 0.45)" strokeWidth={1.2} />
      </Svg>

      {statusLabel && (
        <View style={[styles.statusPillWrap, { top: Math.max(topHudH + 4, y1 - 36) }]}>
          <View style={[styles.statusPill, isLocked && styles.statusPillLocked]}>
            <View style={[styles.statusDot, { backgroundColor: bracketColor }]} />
            <Text style={styles.statusText}>{statusLabel}</Text>
          </View>
        </View>
      )}

      <View
        style={{
          position: 'absolute',
          left: x1,
          top: y1,
          width: barcodeW,
          height: barcodeH,
          overflow: 'hidden',
          borderRadius: r,
        }}
      >
        <Animated.View
          style={[
            styles.laser,
            {
              backgroundColor: bracketColor,
              shadowColor: bracketColor,
              transform: [
                {
                  translateY: scanLineAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [14, Math.max(26, barcodeH - 16)],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
  },
  statusPillWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 10, 14, 0.78)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(239, 236, 230, 0.45)',
  },
  statusPillLocked: {
    borderColor: 'rgba(48, 209, 88, 0.55)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  laser: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 1.8,
    borderRadius: 999,
    backgroundColor: HALIDE_YELLOW,
    shadowColor: HALIDE_YELLOW,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 7,
    elevation: 0,
  },
});
