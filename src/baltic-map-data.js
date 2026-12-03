// Simplified Baltic outlines and city positions for the home page map.
// Coordinates are percentages of a 260x370 viewBox (generated, not exact borders).
export const BALTIC_VIEWBOX = '0 0 260 370';
export const BALTIC_PATHS = {
  "ee": "M244.7 24.0 L219.0 21.0 L173.9 12.0 L141.7 18.0 L109.5 21.0 L90.2 33.0 L93.4 54.0 L96.6 78.0 L119.1 90.0 L120.8 114.0 L136.9 109.2 L151.3 105.0 L162.6 112.8 L175.5 117.0 L190.0 136.8 L202.9 132.0 L217.4 135.0 L228.6 120.0 L222.2 108.0 L225.4 90.0 L222.2 60.0 L235.1 48.0 Z M41.9 90.0 L54.7 72.0 L86.9 78.0 L77.3 99.0 L51.5 111.0 Z M58.0 63.0 L70.8 45.0 L77.3 57.0 L64.4 66.0 Z",
  "lv": "M64.4 123.0 L51.5 130.8 L30.6 144.0 L22.5 162.0 L14.5 174.0 L12.9 198.0 L14.5 223.8 L32.2 210.0 L45.1 204.0 L77.3 207.0 L109.5 210.0 L138.5 219.0 L164.2 219.0 L180.3 231.0 L193.2 247.8 L212.5 238.2 L225.4 241.2 L243.1 222.0 L238.3 198.0 L244.7 174.0 L228.6 153.0 L233.5 135.0 L217.4 135.0 L202.9 132.0 L190.0 136.8 L175.5 117.0 L162.6 112.8 L151.3 105.0 L136.9 109.2 L120.8 115.8 L122.4 144.0 L115.9 162.0 L112.7 166.2 L96.6 169.2 L83.7 165.0 L74.1 147.0 Z",
  "lt": "M14.5 223.8 L45.1 204.0 L77.3 207.0 L109.5 210.0 L138.5 219.0 L164.2 219.0 L180.3 231.0 L193.2 247.8 L180.3 270.0 L173.9 294.0 L161.0 330.0 L141.7 339.0 L122.4 354.0 L93.4 348.0 L70.8 324.0 L64.4 285.0 L32.2 276.0 L20.9 273.0 L16.1 246.0 Z"
};
export const BALTIC_LABELS = {"ee": [65.64, 15.41], "lv": [55.73, 54.81], "lt": [53.25, 72.97]};
export const BALTIC_CITIES = [
  {
    "slug": "tallinn",
    "country": "ee",
    "x": 51.4,
    "y": 5.84
  },
  {
    "slug": "tartu",
    "country": "ee",
    "x": 75.79,
    "y": 23.03
  },
  {
    "slug": "parnu",
    "country": "ee",
    "x": 48.3,
    "y": 22.86
  },
  {
    "slug": "narva",
    "country": "ee",
    "x": 94.0,
    "y": 6.81
  },
  {
    "slug": "kuressaare",
    "country": "ee",
    "x": 23.41,
    "y": 25.14
  },
  {
    "slug": "riga",
    "country": "lv",
    "x": 43.47,
    "y": 46.22
  },
  {
    "slug": "jurmala",
    "country": "lv",
    "x": 39.26,
    "y": 45.89
  },
  {
    "slug": "liepaja",
    "country": "lv",
    "x": 5.08,
    "y": 53.35
  },
  {
    "slug": "daugavpils",
    "country": "lv",
    "x": 73.56,
    "y": 63.73
  },
  {
    "slug": "valmiera",
    "country": "lv",
    "x": 59.82,
    "y": 36.65
  },
  {
    "slug": "ventspils",
    "country": "lv",
    "x": 12.01,
    "y": 39.08
  },
  {
    "slug": "jelgava",
    "country": "lv",
    "x": 38.64,
    "y": 51.08
  },
  {
    "slug": "rezekne",
    "country": "lv",
    "x": 83.35,
    "y": 53.35
  },
  {
    "slug": "vilnius",
    "country": "lt",
    "x": 57.96,
    "y": 82.86
  },
  {
    "slug": "kaunas",
    "country": "lt",
    "x": 40.87,
    "y": 79.46
  },
  {
    "slug": "klaipeda",
    "country": "lt",
    "x": 6.69,
    "y": 66.32
  },
  {
    "slug": "siauliai",
    "country": "lt",
    "x": 33.69,
    "y": 62.76
  },
  {
    "slug": "panevezys",
    "country": "lt",
    "x": 46.57,
    "y": 66.0
  }
];
// Cities whose label sits to the left of the dot (near the right edge or a busier neighbour).
export const LABEL_LEFT = new Set(['jurmala', 'narva', 'rezekne', 'tartu']);
export const COUNTRY_CITIES = {
  ee: BALTIC_CITIES.filter((c) => c.country === 'ee').map((c) => c.slug),
  lv: BALTIC_CITIES.filter((c) => c.country === 'lv').map((c) => c.slug),
  lt: BALTIC_CITIES.filter((c) => c.country === 'lt').map((c) => c.slug)
};
export function countryOfLocation(slug = '') {
  const s = String(slug || '').toLowerCase();
  const hit = BALTIC_CITIES.find((c) => c.slug === s);
  return hit ? hit.country : (s ? 'lv' : '');
}
