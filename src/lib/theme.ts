// Fast-Ride brand: drawn from the fast-ride.com logo (white artwork on a warm near-black).
export const colors = {
  ink: '#1B191A', // brand black (logo background)
  inkSoft: '#2A2729',
  white: '#FFFFFF',
  bg: '#FFFFFF',
  surface: '#F4F3F2',
  surfaceAlt: '#EAE8E6',
  border: '#E2E0DE',
  text: '#1B191A',
  textMuted: '#6B6668',
  textFaint: '#9C9799',
  platinum: '#C8C3BD', // subtle luxury accent
  success: '#1E8E4E',
  danger: '#C62828',
  warning: '#B26A00',
  link: '#1B191A',
  mapLand: '#EEECE9',
  mapWater: '#CFD8DC',
  mapPark: '#DDE6D5',
  mapRoad: '#FFFFFF',
  mapHighway: '#D7D2CC',
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };
export const space = (n: number) => n * 4;

export const type = {
  display: { fontSize: 30, fontWeight: '800' as const, letterSpacing: -0.6, color: colors.text },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3, color: colors.text },
  heading: { fontSize: 17, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: colors.text },
  bodyStrong: { fontSize: 15, fontWeight: '600' as const, color: colors.text },
  caption: { fontSize: 13, fontWeight: '400' as const, color: colors.textMuted },
  micro: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.6, color: colors.textMuted },
};

export const brand = {
  name: 'Fast-Ride',
  legalName: 'Dallas Fort Worth Transportation LLC',
  tagline: 'Professional transportation. Reliable service every time.',
  phone: '469-996-0411',
  phoneE164: '+14699960411',
  email: 'reservation@fast-ride.com',
  whatsapp: 'https://wa.me/14699960411',
  website: 'https://fast-ride.com',
};
