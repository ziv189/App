// The ground plan of Hollis. Four streets run down to the river, the main road crosses them on the level. The hill falls
// only 5 degrees here, so every street saves its height on the flat and spends it where there is something to do.
//
//   Soap Street      Spool, Clotheslines, The Dentist, Return to Sender, and round the corner to the roofs
//   Station Street   the square, The Banister, Boarding House Roofs, the yard, Laundry Chute, the river
//   Tunnel Lane      Station Wall, Yard Sale, Mrs. Vance's Hedge
//   Plow Street      Plow Gap

import { axis, hill, road, street } from './hollis-kit.js';

export const GARDEN = axis(955, 1884, 245); // beside the handle tow
export const SOAP = axis(862, 1927, 264);
export const STATION = axis(950, 2040, 266);
export const ROOFS = axis(533, 2062, 228);
export const LAUNDRY = axis(483.3, 2114.7, 252);
export const LANE = axis(938, 2154, 272);
export const SALE = axis(790, 2205, 266);
export const HEDGE = axis(628, 2219, 239);
export const CORNER = axis(525, 1996, 177);
export const PLOW = axis(985, 2372, 270);

export function shape(k) {
  // Soap Street and Station Street were filled up over the years, and what lies between them with them.
  street(k, axis(800, 1992, 266), 'the upper town', [[60, 1930], [120, 1925.5], [185, 1921.5], [255, 1918.2]], { half: 42, blend: 46 });
  street(k, GARDEN, 'the tow garden', [[106, 1941]], { half: 15, blend: 18, groomed: true });
  street(k, SOAP, 'Soap Street', [
    [157, 1932.5], [164, 1931.1], [168, 1930.1], [171, 1929.9], [177, 1928.1], [188, 1926.9], // The Dentist
    [276, 1924.5], [282, 1923.3], [291, 1920.5], [302, 1919.5], // Return to Sender
    [325, 1919.1],
  ], { half: 11 });

  // The square is a shelf built out of the hill, with the station on it.
  k.level({ name: 'the station square', x: 731, z: 2092, faces: 266, long: 74, wide: 96, blend: 30, lift: 1932.6 - hill(731, 2092) });
  street(k, STATION, 'Station Street', [
    [188, 1933.4], [248, 1931.8], // the square
    [255, 1928.3], [265, 1927], [272.5, 1924], [282, 1922.7], [290, 1920.3], [300, 1919.5], // The Banister
    [352, 1918.5], [378, 1918],
  ], { half: 12 });

  road(k, 'round the corner', [[556, 1961, 1919.3], [535, 1972, 1919], [524, 2000, 1918.4], [527, 2030, 1917.8], [536, 2054, 1917]], { half: 9, blend: 16 });
  street(k, ROOFS, 'the hill of the boarding house', [[0, 1917.4], [4, 1917.2], [16, 1914.2], [24, 1910.8], [28, 1909], [36, 1907.2], [41, 1905.9], [52.5, 1901.4], [72, 1901.2]], { half: 17, blend: 24 });
  street(k, LAUNDRY, 'the laundry yard', [[10, 1901.2], [60, 1900.9], [100, 1900.6], [130, 1900.5], [230, 1900]], { half: 17, blend: 26 });

  k.run({ name: 'the level crossing', path: [[985, 2030], [972, 2070], [956, 2115], [932, 2154]], half: 8, blend: 14, calm: 30 });
  street(k, LANE, 'Tunnel Lane', [[80, 1931.4], [92, 1930.6]], { half: 12 });
  road(k, 'under the station wall', [[858, 2151, 1931.4], [838, 2152, 1930.3], [821, 2159, 1929.6], [808, 2172, 1929.1], [794, 2189, 1928.6], [774, 2202, 1927.6]], { half: 11, blend: 16 });
  street(k, SALE, 'Yard Sale', [[0, 1928.2], [8, 1927.7], [137, 1915], [165, 1914.4]], { half: 11 });
  k.run({ name: 'Back Lane', path: [[815, 2268], [770, 2264], [722, 2256], [680, 2240], [642, 2222]], half: 7, blend: 12, calm: 30, groomed: false });
  street(k, HEDGE, 'the way to the hedge', [[0, 1914.7], [14, 1913.9], [118, 1906.4], [140, 1906.2]], { half: 13 });
  k.run({ name: 'the back road', path: [[1090, 2362], [1040, 2368], [975, 2372]], half: 9, blend: 14, calm: 30 });
  street(k, PLOW, 'Plow Street', [[215, 1923.2], [286, 1915], [300, 1913.1], [316, 1913], [346, 1906.6], [360, 1906.3], [460, 1905.2], [555, 1904]], { half: 18, groomed: true });

  k.clear({ path: [[1090, 2362], [1040, 2368], [975, 2372], [700, 2372]], half: 24 });
  road(k, 'the main road', [[592, 1780, 1917], [603, 1870, 1922], [612, 1953, 1925.2], [618, 2062, 1919.3], [628, 2145, 1917.2], [640, 2217, 1914.7], [662, 2300, 1913.6], [676, 2372, 1913], [668, 2450, 1912.8], [655, 2530, 1913]], { half: 6, bank: 0.4 });
  road(k, 'River Street', [[530, 2268, 1906.6], [505, 2248, 1905.5], [482, 2205, 1903.8], [470, 2160, 1901.9], [468, 2120, 1901.2], [452, 2065, 1902.2], [425, 2000, 1903.6], [415, 1940, 1904]], { half: 7, bank: 0.2 });
}
