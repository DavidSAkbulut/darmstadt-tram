// Adım 5-7: ışık, sis ve hava. Bütün renkler doğrusal uzaya three.js tarafından çevrilir.
export const TIMES = Object.freeze({
  day: { top: 0x3f7fc8, horizon: 0xc4d9e8, ground: 0x8d9188, sun: 0xfff0d8, sunI: 3.1, sunDir: [0.45, 0.72, -0.35], hemi: 1.15, env: 0.75, fog: 0xc0d2df, fogD: 0.0011, lamps: 0, windows: 0.03, exposure: 0.82, bloom: 0.12, stars: 0 },
  blue: { top: 0x10244f, horizon: 0x6f86b4, ground: 0x1d2436, sun: 0x8fa9e6, sunI: 0.5, sunDir: [-0.5, 0.45, -0.3], hemi: 2.3, env: 1.15, fog: 0x4d6594, fogD: 0.0032, lamps: 1, windows: 0.42, exposure: 1.12, bloom: 0.5, stars: 0.25 },
  night: { top: 0x04070f, horizon: 0x1a2540, ground: 0x0a0d15, sun: 0x7f9bd8, sunI: 0.22, sunDir: [0.4, 0.6, 0.4], hemi: 2.6, env: 1.3, fog: 0x1b2946, fogD: 0.0036, lamps: 1.15, windows: 0.3, exposure: 1.15, bloom: 0.62, stars: 1 },
});
export const WEATHERS = Object.freeze({
  clear: { fog: 1, sun: 1, wet: 0, rain: 0, snow: 0, cloud: 0.25 },
  fog: { fog: 4.2, sun: 0.35, wet: 0.45, rain: 0, snow: 0, cloud: 0.9 },
  rain: { fog: 2.1, sun: 0.3, wet: 1, rain: 1, snow: 0, cloud: 1 },
  snow: { fog: 2.6, sun: 0.4, wet: 0.35, rain: 0, snow: 1, cloud: 1 },
});
