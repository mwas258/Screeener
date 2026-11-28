import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';

/** The exchange's own icon (its site favicon), with a lettered fallback if it can't load. */
export function exchangeLogoUrl(websiteUrl?: string, size = 64): string | null {
  const m = /^https?:\/\/(?:www\.)?([^\/?#]+)/i.exec(websiteUrl || '');
  return m ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(m[1])}&sz=${size}` : null;
}

export function ExchangeLogo({ name, websiteUrl, size = 20 }: { name: string; websiteUrl?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const uri = exchangeLogoUrl(websiteUrl, size > 32 ? 128 : 64);
  if (!uri || failed) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#232325', borderWidth: 1, borderColor: '#3F3F42', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#FFC107', fontSize: Math.max(8, size * 0.45), fontWeight: '700' }}>{(name || '?').slice(0, 1).toUpperCase()}</Text>
      </View>
    );
  }
  return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff' }} onError={() => setFailed(true)} />;
}
