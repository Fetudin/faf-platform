require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const L = (en, am = '') => ({ en, am });

const CATEGORIES = [
  ['toilets', L('Toilets', 'መጸዳጃ ቤቶች'), 1], ['basins', L('Basins', 'ማጠቢያዎች'), 2],
  ['bathtubs', L('Bathtubs', 'መታጠቢያ ገንዳዎች'), 3], ['taps', L('Taps & Mixers', 'ቧንቧዎች'), 4],
  ['pipes', L('Pipes', 'ቱቦዎች'), 5], ['fittings', L('Fittings & Accessories', 'ተጓዳኝ እቃዎች'), 6],
];

// [category, sku, slug, name, description, specs, featured]
const PRODUCTS = [
  ['toilets', 'TLT-001', 'dual-flush-toilet', 'Dual-Flush Close-Coupled Toilet', 'A water-saving toilet with a dual-flush system and soft-close seat.', [['Material', 'Vitreous china'], ['Flush', 'Dual flush 3 / 6 L']], true],
  ['toilets', 'TLT-002', 'wall-hung-toilet', 'Wall-Hung Toilet', 'A compact wall-hung toilet that makes floor cleaning easy.', [['Material', 'Vitreous china'], ['Mounting', 'Wall hung']], false],
  ['basins', 'BSN-001', 'pedestal-basin', 'Pedestal Wash Basin', 'A classic pedestal basin for bathrooms of any size.', [['Material', 'Vitreous china'], ['Tap holes', '1']], true],
  ['basins', 'BSN-002', 'countertop-basin', 'Countertop Basin', 'A modern basin that sits on top of the vanity.', [['Material', 'Vitreous china'], ['Shape', 'Round']], false],
  ['bathtubs', 'BTH-001', 'acrylic-bathtub', 'Acrylic Bathtub', 'A lightweight, durable bathtub with a smooth finish.', [['Material', 'Acrylic'], ['Length', '1700 mm']], true],
  ['taps', 'TAP-001', 'single-lever-basin-mixer', 'Single-Lever Basin Mixer', 'A chrome mixer tap with smooth single-lever control.', [['Finish', 'Chrome'], ['Cartridge', 'Ceramic disc']], true],
  ['pipes', 'PIP-001', 'ppr-pipe', 'PPR Pipe', 'A pressure pipe for hot and cold water supply.', [['Material', 'PPR'], ['Use', 'Hot and cold water']], false],
  ['fittings', 'FIT-001', 'toilet-seat-cover', 'Soft-Close Toilet Seat', 'A replacement soft-close toilet seat.', [['Material', 'Duroplast'], ['Closing', 'Soft close']], false],
];

const ABOUT_EN = 'FAF Sanitary Manufacturing PLC manufactures sanitary ware in Ethiopia: toilets, basins, bathtubs, taps, pipes and fittings.\n\nWe combine local manufacturing with strict quality control, and we serve builders, retailers and homeowners through a growing network of authorized distributors.\n\n(Sample text: edit this page in Admin > Website > Pages.)';
const ABOUT_AM = 'ኤፍ.ኤ.ኤፍ የንጽህና መሣሪያዎች ማምረቻ ኃ.የተ.የግ.ማ በኢትዮጵያ መጸዳጃ ቤቶችን፣ ማጠቢያዎችን፣ መታጠቢያ ገንዳዎችን፣ ቧንቧዎችን፣ ቱቦዎችንና ተጓዳኝ እቃዎችን ያመርታል።\n\nየአገር ውስጥ ምርትን ከጥብቅ የጥራት ቁጥጥር ጋር በማጣመር፣ ግንበኞችን፣ ቸርቻሪዎችንና ቤት ባለቤቶችን በተፈቀዱ አከፋፋዮች መረብ በኩል እናገለግላለን።';
const TEMPLATE = 'This is a template. Replace it with your company\'s real text and have it reviewed by a lawyer before publishing.\n\nWe collect only the information you send us through our forms (for example name, email, phone and messages) and use it to respond to you.';

async function main() {
  const cat = {};
  for (const [slug, name, sortOrder] of CATEGORIES) {
    cat[slug] = await prisma.category.upsert({ where: { slug }, update: {}, create: { slug, name, sortOrder } });
  }
  for (const [c, sku, slug, name, desc, specs, featured] of PRODUCTS) {
    await prisma.product.upsert({
      where: { slug }, update: {},
      create: {
        sku, slug, kind: 'FINISHED_GOOD', categoryId: cat[c].id, name: L(name), description: L(desc),
        specs: specs.map(([label, value]) => ({ label, value })), isPublished: true, isFeatured: featured,
      },
    });
  }
  const pages = [
    ['about', L('About Us', 'ስለ እኛ'), L(ABOUT_EN, ABOUT_AM)],
    ['privacy', L('Privacy Policy', 'የግላዊነት ፖሊሲ'), L(TEMPLATE)],
    ['terms', L('Terms of Use', 'የአጠቃቀም ደንቦች'), L(TEMPLATE)],
  ];
  for (const [slug, title, content] of pages) {
    await prisma.cmsPage.upsert({ where: { slug }, update: {}, create: { slug, title, content } });
  }
  if ((await prisma.faq.count()) === 0) {
    await prisma.faq.createMany({ data: [
      { question: L('Where can I buy your products?', 'ምርቶቻችሁን የት መግዛት እችላለሁ?'), answer: L('Through our authorized distributors. See the Distributors page for locations.', 'በተፈቀዱ አከፋፋዮቻችን በኩል። አድራሻቸውን በአከፋፋዮች ገጽ ይመልከቱ።'), sortOrder: 1 },
      { question: L('How can I become a distributor?', 'አከፋፋይ ለመሆን ምን ማድረግ አለብኝ?'), answer: L('Fill in the form on the Become a Distributor page. Our sales team will contact you.', 'በ"አከፋፋይ ይሁኑ" ገጽ ያለውን ቅጽ ይሙሉ። የሽያጭ ቡድናችን ያነጋግርዎታል።'), sortOrder: 2 },
      { question: L('Do you offer a warranty?', 'ዋስትና አላችሁ?'), answer: L('Warranty terms depend on the product. Please contact us for details.', 'የዋስትና ውል እንደ ምርቱ ይለያያል። ለዝርዝር ያግኙን።'), sortOrder: 3 },
    ] });
  }
  const news = [
    ['welcome-to-our-new-website', L('Welcome to our new website', 'ወደ አዲሱ ድረ-ገጻችን እንኳን ደህና መጡ'), L('We launched a new website where you can browse our products and apply to become a distributor.\n\n(Sample article: edit or delete it in Admin > Website > News.)')],
  ];
  for (const [slug, title, body] of news) {
    await prisma.news.upsert({ where: { slug }, update: {}, create: { slug, title, excerpt: L('Browse our products and apply to become a distributor.'), body, isPublished: true, publishedAt: new Date() } });
  }
  const settings = {
    'site.tagline_en': 'Quality sanitary ware, made in Ethiopia', 'site.tagline_am': 'በኢትዮጵያ የተመረተ ጥራት ያለው የንጽህና መሣሪያ',
    'site.whatsapp': '251911000000', 'site.telegram': '', 'site.facebook': '', 'site.linkedin': '', 'site.instagram': '',
    'site.catalog_url': '', 'site.map_lat': '9.0300', 'site.map_lng': '38.7400',
    'site.hours_en': 'Mon-Fri 8:30 - 17:30, Sat 8:30 - 12:30', 'site.hours_am': 'ሰኞ-አርብ 2:30 - 11:30፣ ቅዳሜ 2:30 - 6:30',
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.siteSetting.upsert({ where: { key }, update: {}, create: { key, value } });
  }
  console.log('CMS sample content ready.');
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());