import * as THREE from 'three';

export const FONT = 'Bahnschrift, "DIN Alternate", "Barlow", "Arial Narrow", sans-serif';

// Kanvasa çizilen doku; levha, pencere ve göstergeler için
export function textTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
