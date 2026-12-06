import React, { useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import productImages from './productImages';

const center = { x: 0, y: 0 };

export default function ProductPhoto({ product, dark }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [offset, setOffset] = useState(center);
  const currentOffset = useRef(center);
  const dragStart = useRef(center);
  const imageSize = Math.min(frame.width, frame.height) * zoom;
  const maxX = Math.max(0, (imageSize - frame.width) / 2);
  const maxY = Math.max(0, (imageSize - frame.height) / 2);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => zoom > 1 && (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4),
    onPanResponderGrant: () => { dragStart.current = currentOffset.current; },
    onPanResponderMove: (_, gesture) => {
      const next = {
        x: Math.max(-maxX, Math.min(maxX, dragStart.current.x + gesture.dx)),
        y: Math.max(-maxY, Math.min(maxY, dragStart.current.y + gesture.dy)),
      };
      currentOffset.current = next;
      setOffset(next);
    },
  }), [zoom, maxX, maxY]);
  const changeZoom = next => {
    currentOffset.current = center;
    setOffset(center);
    setZoom(next);
  };
  const close = () => {
    changeZoom(1);
    setOpen(false);
  };
  const textColor = dark ? '#d2f4f8' : '#084c61';
  const bundledImage = productImages[product.id];
  const url = product.image;
  const source = url && url !== failedUrl ? { uri: url } : bundledImage;
  const onError = () => setFailedUrl(url);

  if (!source) return <Text style={[styles.category, { color: textColor }]}>{product.category}</Text>;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Enlarge photo of ${product.name}`}
        onPress={() => setOpen(true)}
      >
        <Image source={source} style={styles.thumbnail} resizeMode="contain" onError={onError} />
      </Pressable>
      <Modal visible={open} onRequestClose={close} animationType="fade">
        <SafeAreaView style={[styles.lightbox, dark && styles.darkLightbox]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: textColor }]}>{product.name}</Text>
            <Pressable accessibilityRole="button" onPress={close} hitSlop={12}>
              <Text style={[styles.controlText, { color: textColor }]}>Close</Text>
            </Pressable>
          </View>
          <View style={styles.viewport} onLayout={event => setFrame(event.nativeEvent.layout)} {...pan.panHandlers}>
            <Image
              source={source}
              accessibilityLabel={product.name}
              style={{ width: imageSize, height: imageSize, transform: [{ translateX: offset.x }, { translateY: offset.y }] }}
              resizeMode="contain"
              onError={onError}
            />
          </View>
          <View style={styles.controls}>
            {[
              { label: 'Zoom out', disabled: zoom <= 1, next: zoom - 0.5 },
              { label: 'Zoom in', disabled: zoom >= 3, next: zoom + 0.5 },
            ].map(control => (
              <Pressable key={control.label} accessibilityRole="button" disabled={control.disabled}
                style={[styles.control, control.disabled && styles.disabled]} onPress={() => changeZoom(control.next)}>
                <Text style={[styles.controlText, { color: textColor }]}>{control.label}</Text>
              </Pressable>
            ))}
            <Text style={{ color: textColor }}>{Math.round(zoom * 100)}%</Text>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  thumbnail: { height: 164, width: '100%', backgroundColor: '#fff' },
  category: { color: '#64748b', marginBottom: 12 },
  lightbox: { flex: 1, padding: 20, backgroundColor: '#fff' },
  darkLightbox: { backgroundColor: '#101c23' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 12 },
  title: { flex: 1, color: '#084c61', fontWeight: '700', fontSize: 21 },
  viewport: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginVertical: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  control: { paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#64748b', borderRadius: 8 },
  disabled: { opacity: 0.45 },
  controlText: { fontWeight: '700', fontSize: 16 },
});
