import React, { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, GeoJSONSource, Layer, Map as MapView, type CameraRef } from '@maplibre/maplibre-react-native';
import { circlePolygon } from '../core/geo';
import { RADIUS_CHOICES_KM } from '../core/protocol';
import { assess } from '../core/risk';
import { useApp } from '../state/AppContext';
import { Icon } from '../ui/Icon';
import { Segmented } from '../ui/Segmented';
import { colors, fonts, radius, severityColor, space, tones, type } from '../theme';

/** Free, keyless vector tiles (OpenStreetMap data). Swap for your own style URL if needed. */
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';

/**
 * Zoom at which a circle of `km` radius spans `px` screen points.
 * MapLibre uses 512 px tiles: metres per point = 40 075 016 * cos(lat) / (512 * 2^zoom).
 */
const zoomFor = (km: number, lat: number, px = 165) =>
  Math.log2((40_075_016 * Math.cos((lat * Math.PI) / 180) * px) / (512 * km * 1000));

export function MapScreen() {
  const { t, position, members, alerts, radiusKm, setRadius, locationOn, demoActive: demo } = useApp();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);

  useEffect(() => {
    if (position) camera.current?.easeTo({ center: [position.lng, position.lat], zoom: zoomFor(radiusKm, position.lat), duration: 700 });
  }, [radiusKm, position]);

  const area = useMemo(
    () =>
      position
        ? {
            type: 'Feature' as const,
            properties: {},
            geometry: { type: 'Polygon' as const, coordinates: [circlePolygon(position, radiusKm)] },
          }
        : null,
    [position, radiusKm],
  );

  const people = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: members.map((m) => ({
        type: 'Feature' as const,
        properties: { color: m.severity ? severityColor[m.severity] : colors.ink, sick: m.severity ? 1 : 0 },
        geometry: { type: 'Point' as const, coordinates: [m.lng, m.lat] },
      })),
    }),
    [members],
  );

  const reports = useMemo(() => {
    const now = Date.now();
    return {
      type: 'FeatureCollection' as const,
      features: alerts
        .filter((x) => x.alert.kind === 'alert')
        .map((x) => ({
          type: 'Feature' as const,
          properties: { color: tones[assess(x.alert, position, now).level].fg },
          geometry: { type: 'Point' as const, coordinates: [x.alert.lng, x.alert.lat] },
        })),
    };
  }, [alerts, position]);

  const sickCount = members.filter((m) => m.severity).length;

  return (
    <View style={styles.root}>
      {position ? (
        <MapView style={StyleSheet.absoluteFill} mapStyle={MAP_STYLE} logo={false} compass={false} attributionPosition={{ bottom: 120, left: 12 }}>
          <Camera ref={camera} initialViewState={{ center: [position.lng, position.lat], zoom: zoomFor(radiusKm, position.lat) }} />

          {area && (
            <GeoJSONSource id="area" data={area}>
              <Layer id="area-fill" type="fill" paint={{ 'fill-color': colors.hema, 'fill-opacity': 0.07 }} />
              <Layer id="area-edge" type="line" paint={{ 'line-color': colors.hema, 'line-width': 2, 'line-opacity': 0.55, 'line-dasharray': [2, 2] }} />
            </GeoJSONSource>
          )}

          <GeoJSONSource id="reports" data={reports}>
            <Layer id="reports-halo" type="circle" paint={{ 'circle-color': ['get', 'color'], 'circle-radius': 26, 'circle-opacity': 0.14, 'circle-blur': 0.4 }} />
          </GeoJSONSource>

          <GeoJSONSource id="people" data={people}>
            <Layer
              id="people-dot"
              type="circle"
              paint={{
                'circle-color': ['get', 'color'],
                'circle-radius': ['case', ['==', ['get', 'sick'], 1], 7, 4],
                'circle-opacity': ['case', ['==', ['get', 'sick'], 1], 1, 0.5],
                'circle-stroke-color': colors.white,
                'circle-stroke-width': ['case', ['==', ['get', 'sick'], 1], 2, 0],
              }}
            />
          </GeoJSONSource>

          <GeoJSONSource id="me" data={{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [position.lng, position.lat] } }}>
            <Layer id="me-halo" type="circle" paint={{ 'circle-color': colors.hema, 'circle-radius': 18, 'circle-opacity': 0.18 }} />
            <Layer id="me-dot" type="circle" paint={{ 'circle-color': colors.hema, 'circle-radius': 8, 'circle-stroke-color': colors.white, 'circle-stroke-width': 3 }} />
          </GeoJSONSource>
        </MapView>
      ) : (
        <View style={styles.noLoc}>
          <Text style={styles.noLocText}>{t('map.noLocation')}</Text>
        </View>
      )}

      <View style={[styles.topBar, { top: insets.top + space(3) }]}>
        <BlurView intensity={60} tint="light" style={styles.glass}>
          <Segmented
            accessibilityLabel={t('settings.radius')}
            options={RADIUS_CHOICES_KM.map((km) => ({ value: km, label: `${km} km` }))}
            value={radiusKm}
            onChange={setRadius}
          />
        </BlurView>
      </View>

      {position && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('map.you')}
          onPress={() => camera.current?.easeTo({ center: [position.lng, position.lat], zoom: zoomFor(radiusKm, position.lat), duration: 600 })}
          style={[styles.locate, { top: insets.top + 84 }]}
        >
          <Icon name="locate" color={colors.hema} />
        </Pressable>
      )}

      <BlurView intensity={60} tint="light" style={styles.legend}>
        <LegendItem color={colors.ink} faded label={t('map.people')} value={members.length} />
        <LegendItem color={colors.eosin} label={t('map.reported')} value={sickCount} />
        {!locationOn && !demo && <Text style={styles.legendNote}>{t('map.noLocation')}</Text>}
      </BlurView>
    </View>
  );
}

function LegendItem({ color, label, value, faded }: { color: string; label: string; value: number; faded?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color, opacity: faded ? 0.5 : 1 }]} />
      <Text style={styles.legendValue}>{value}</Text>
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.sunken },
  noLoc: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(8) },
  noLocText: { ...type.body, color: colors.inkSoft, textAlign: 'center' },
  topBar: { position: 'absolute', left: space(4), right: space(4) },
  glass: { borderRadius: radius.pill, overflow: 'hidden', padding: space(1), backgroundColor: 'rgba(255,255,255,0.7)' },
  locate: {
    position: 'absolute',
    right: space(4),
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ink,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  legend: {
    position: 'absolute',
    left: space(4),
    right: space(4),
    bottom: 112,
    borderRadius: radius.l,
    overflow: 'hidden',
    paddingHorizontal: space(5),
    paddingVertical: space(4),
    gap: space(2),
    backgroundColor: 'rgba(255,255,255,0.78)',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendValue: { fontFamily: fonts.display, fontSize: 20, color: colors.ink, minWidth: 36 },
  legendLabel: { ...type.body, color: colors.inkSoft },
  legendNote: { ...type.small, color: colors.amber },
});
