// MEDIA SLOTS. Put files in frontend/public/media/ and set the paths here.
// Empty values are safe: the page falls back to CMS banner images, then to a designed still.
export const HERO_SCENES = [
  { key: 'bathroom', video: '/media/bg.mp4', poster: '' },      // e.g. '/media/bathroom.mp4', '/media/bathroom.jpg'
  { key: 'factory', video: '', poster: '' },       // manufacturing footage
  { key: 'closeup', video: '', poster: '' },       // product close-ups
];
export const MUGO_MEDIA = {
  video: '', poster: '',
  packaging: [],                                   // e.g. ['/media/mugo-box.jpg']
};
export const DIVISION_BANNERS = { sanitary: '', care: '', other: '' };
