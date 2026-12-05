import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export type IconName = 'home' | 'map' | 'report' | 'alerts' | 'settings' | 'locate' | 'check' | 'chevron';

/** Small hand-drawn icon set, 24 px grid, 1.8 px strokes. */
export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color: string }) {
  const s = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'home' && (
        <>
          <Path d="M12 3.5c4.8 0 8.5 3.6 8.5 8.4 0 4.9-3.8 8.6-8.6 8.6-4.6 0-8.4-3.7-8.4-8.5 0-4.9 3.7-8.5 8.5-8.5Z" {...s} />
          <Circle cx={12} cy={12} r={3} {...s} />
        </>
      )}
      {name === 'map' && (
        <>
          <Path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" {...s} />
          <Circle cx={12} cy={10} r={2.4} {...s} />
        </>
      )}
      {name === 'report' && (
        <>
          <Circle cx={12} cy={12} r={8.5} {...s} />
          <Path d="M12 8v8M8 12h8" {...s} />
        </>
      )}
      {name === 'alerts' && (
        <Path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 20.5h4" {...s} />
      )}
      {name === 'settings' && (
        <>
          <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" {...s} />
          <Circle cx={15} cy={7} r={2} {...s} />
          <Circle cx={9} cy={17} r={2} {...s} />
        </>
      )}
      {name === 'locate' && (
        <>
          <Circle cx={12} cy={12} r={6} {...s} />
          <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" {...s} />
        </>
      )}
      {name === 'check' && <Path d="M5 12.5 10 17l9-10" {...s} />}
      {name === 'chevron' && <Path d="m6 9.5 6 6 6-6" {...s} />}
    </Svg>
  );
}
