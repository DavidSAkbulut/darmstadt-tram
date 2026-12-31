// Araç verileri. Uzunluk, güç, kütle, hız, koltuk: HEAG mobilo, Stadler ve Wikipedia.
// `assumed` içindekiler kaynaklarda bulunamadı; oynanış için makul seçildi.
export const VEHICLES = Object.freeze({
  ST12: { id: 'ST12', year: 1991, maker: 'Waggon Union / AEG', length: 27.085, height: 3.29, massT: 36.7, powerKw: 394, vmax: 70, accel: 1.0, brake: 1.2, emergency: 2.6, seats: 62, standing: 88, boarding: 1.55, dash: 'analog', floor: 'Yüksek taban', assumed: ['accel', 'brake', 'emergency', 'boarding'] },
  ST13: { id: 'ST13', year: 1998, maker: 'LHB / Adtranz', length: 27.831, height: 3.464, massT: 34, powerKw: 380, vmax: 70, accel: 1.15, brake: 1.25, emergency: 2.7, seats: 73, standing: 89, boarding: 1.1, dash: 'mixed', floor: 'Alçak taban', assumed: ['accel', 'brake', 'emergency', 'boarding'] },
  ST14: { id: 'ST14', year: 2007, maker: 'Alstom / Bombardier', length: 27.831, height: 3.485, massT: 34, powerKw: 380, vmax: 70, accel: 1.2, brake: 1.3, emergency: 2.7, seats: 74, standing: 95, boarding: 1.0, dash: 'mixed', floor: 'Alçak taban', assumed: ['accel', 'brake', 'emergency', 'boarding'] },
  ST15: { id: 'ST15', year: 2022, maker: 'Stadler TINA', length: 43.95, height: 3.6, massT: 61, powerKw: 720, vmax: 70, accel: 1.3, brake: 1.35, emergency: 2.8, seats: 97, standing: 171, boarding: 0.75, dash: 'screens', floor: 'Tam alçak taban', assumed: ['powerKw', 'brake', 'emergency', 'boarding'] },
  // Gastell, 1925; tek römorkla. Ölçüler fotoğraflardan tahmin edildi.
  W57: { id: 'W57', name: 'Triebwagen 57', year: 1925, maker: 'Gastell', length: 20.55, height: 3.28, massT: 19, powerKw: 95, vmax: 50, accel: 0.75, brake: 1.0, emergency: 2.1, seats: 40, standing: 40, boarding: 1.8, dash: 'analog', floor: 'Yüksek taban', isHistoric: true, isCranked: true, assumed: ['length', 'height', 'massT', 'powerKw', 'vmax', 'accel', 'brake', 'emergency', 'seats', 'standing', 'boarding'] },
  // DWM, 1961; iki gövdeli, körüklü. Ölçüler: de.wikipedia.org, HEAG-Baureihe ST7.
  ST7: { id: 'ST7', name: 'Triebwagen 31', year: 1961, maker: 'DWM / Siemens / AEG', length: 19.935, height: 3.09, massT: 22.2, powerKw: 220, vmax: 60, accel: 0.95, brake: 1.15, emergency: 2.4, seats: 44, standing: 68, boarding: 1.6, dash: 'analog', floor: 'Yüksek taban', isHistoric: true, isCranked: true, assumed: ['height', 'accel', 'brake', 'emergency', 'boarding'] },
});
const idsOf = (isHistoric) => Object.freeze(Object.keys(VEHICLES).filter((id) => Boolean(VEHICLES[id].isHistoric) === isHistoric));
export const VEHICLE_IDS = idsOf(false); // hatlarda gidenler
export const HISTORIC_IDS = idsOf(true); // yalnız Sonderfahrt'ta gidenler
