// =============================================================
// Instantatoz — Site Configuration
// Central place to update brand info, navigation, categories
// =============================================================

export const siteConfig = {
  name: 'Instantatoz',
  tagline: 'Find Help. Get Work. Instantly.',
  description:
    'Instantatoz is an on-demand hourly workforce marketplace connecting customers who need short-term workers with verified service providers nearby.',
  url: 'https://www.instantatoz.online',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'manojbhatt900@gmail.com',
  alternateEmail: process.env.NEXT_PUBLIC_ALTERNATE_EMAIL || 'support@instantatoz.online',
  domain: 'www.instantatoz.online',

  // Social media — update when accounts are created
  social: {
    twitter: process.env.NEXT_PUBLIC_SOCIAL_TWITTER || '', // UPDATE_BEFORE_LAUNCH
    facebook: process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK || '', // UPDATE_BEFORE_LAUNCH
    instagram: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM || '', // UPDATE_BEFORE_LAUNCH
    linkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN || '', // UPDATE_BEFORE_LAUNCH
    youtube: process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE || '', // UPDATE_BEFORE_LAUNCH
    whatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '919286599208',
  },

  // Live PWA WebApp entrypoints (replaces "coming-soon" placeholders)
  apps: {
    userApp: {
      playStore: '/download-app',
      appStore: '/download-app',
      pwaUrl: '/download-app',
      status: 'live' as const,
    },
    workerApp: {
      playStore: '/download-app',
      appStore: '/download-app',
      pwaUrl: '/download-app',
      status: 'live' as const,
    },
  },

  // Contact info — MSME Udyam registered Uttarkashi enterprise details
  contact: {
    email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'manojbhatt900@gmail.com',
    alternateEmail: process.env.NEXT_PUBLIC_ALTERNATE_EMAIL || 'support@instantatoz.online',
    phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '+91-9286599208',
    whatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '919286599208',
    address:
      process.env.NEXT_PUBLIC_BUSINESS_ADDRESS ||
      '37kh, Bagiyal, Bagiyal Gaon, Po-Pata, Barahat Range, Block Bhatwari',
    city: process.env.NEXT_PUBLIC_BUSINESS_CITY || 'Uttarkashi',
    state: process.env.NEXT_PUBLIC_BUSINESS_STATE || 'Uttarakhand',
    pincode: process.env.NEXT_PUBLIC_BUSINESS_PINCODE || '249193',
    country: 'India',
    workingHours: 'Monday – Saturday, 9:00 AM – 6:00 PM IST',
  },

  // Business registration details (Udyam Registration Certificate: Instant A to Z)
  business: {
    legalEntityName: 'Instant A to Z',
    udyamNumber:
      process.env.NEXT_PUBLIC_UDYAM_NUMBER || 'UDYAM-UK-13-0000855',
    gstin:
      process.env.NEXT_PUBLIC_GSTIN || 'Not Applicable (Below GST Threshold)', // UPDATE_BEFORE_LAUNCH
    cin:
      process.env.NEXT_PUBLIC_CIN || 'Micro Services Enterprise (Udyam Registered)',
    registrationNumber:
      process.env.NEXT_PUBLIC_UDYAM_NUMBER || 'UDYAM-UK-13-0000855',
  },

  // Grievance officer under IT (Intermediary Guidelines) Rules, 2021
  grievanceOfficer: {
    name:
      process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER_NAME ||
      'Manoj Bhatt (Founder & CEO)',
    email:
      process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER_EMAIL ||
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL ||
      'manojbhatt900@gmail.com',
    alternateEmail:
      process.env.NEXT_PUBLIC_ALTERNATE_EMAIL || 'support@instantatoz.online',
    phone:
      process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER_PHONE ||
      process.env.NEXT_PUBLIC_SUPPORT_PHONE ||
      '+91-9286599208',
    address:
      process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER_ADDRESS ||
      process.env.NEXT_PUBLIC_BUSINESS_ADDRESS ||
      '37kh, Bagiyal, Bagiyal Gaon, Po-Pata, Barahat Range, Block Bhatwari, Uttarkashi, Uttarakhand - 249193, India',
    responseTimeDays: 30,
  },
};

export function getSupportPhoneHref(phone = siteConfig.contact.phone): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return `mailto:${siteConfig.supportEmail}`;
  const formatted = digits.startsWith('91') ? `+${digits}` : digits.length === 10 ? `+91${digits}` : `+${digits}`;
  return `tel:${formatted}`;
}

export function getWhatsAppHelpHref(message?: string): string {
  const raw = siteConfig.contact.whatsapp || siteConfig.contact.phone || '';
  const digits = String(raw).replace(/\D/g, '');
  const normalized =
    digits.length === 10 ? `91${digits}` : digits || '919286599208';
  const base = `https://wa.me/${normalized}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function getFormattedBusinessAddress(): string {
  const { address, city, state, pincode, country } = siteConfig.contact;
  return [address, city, state, pincode, country].filter(Boolean).join(', ');
}

export const navLinks = [
  { label: 'Home', href: '/' },
  { label: 'Services', href: '/services' },
  { label: 'How It Works', href: '/how-it-works' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'About Us', href: '/about-us' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Contact', href: '/contact-us' },
] as const;

export const footerLinks = {
  platform: [
    { label: 'How It Works', href: '/how-it-works' },
    { label: 'Find a Worker', href: '/find-a-worker' },
    { label: 'Services', href: '/services' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'Download App', href: '/download-app' },
    { label: 'Safety', href: '/safety' },
  ],
  forWorkers: [
    { label: 'Become a Worker', href: '/become-a-worker' },
    { label: 'Worker Requirements', href: '/worker-requirements' },
    { label: 'Worker Terms', href: '/worker-terms' },
    { label: 'Worker Verification Policy', href: '/worker-verification-policy' },
    { label: 'Community Guidelines', href: '/community-guidelines' },
  ],
  company: [
    { label: 'About Us', href: '/about-us' },
    { label: 'Support', href: '/support' },
    { label: 'Contact Us', href: '/contact-us' },
    { label: 'Grievance Redressal', href: '/grievance-redressal' },
  ],
  legal: [
    { label: 'Terms & Conditions', href: '/terms-and-conditions' },
    { label: 'Privacy Policy', href: '/privacy-policy' },
    { label: 'User Terms', href: '/user-terms' },
    { label: 'Worker Terms', href: '/worker-terms' },
    { label: 'Payment Policy', href: '/payment-policy' },
    { label: 'Refund Policy', href: '/refund-policy' },
    { label: 'Cancellation Policy', href: '/cancellation-policy' },
    { label: 'Cookie Policy', href: '/cookie-policy' },
    { label: 'Disclaimer', href: '/disclaimer' },
    { label: 'Acceptable Use Policy', href: '/acceptable-use-policy' },
  ],
} as const;

export const serviceCategories = [
  {
    id: 'pandit',
    name: 'Pandit',
    nameHindi: 'पंडित जी',
    slug: 'pandit',
    baseRate: 150,
    description: 'घर, मंदिर या शुभ कार्यों में पूजा-पाठ, हवन, कथा एवं कर्मकांड हेतु पंडित जी।',
    icon: '🕉️',
    color: 'from-purple-500 to-indigo-600',
    bgLight: 'bg-purple-50',
    subcategories: [
      'Puja & Havan',
      'Griha Pravesh',
      'Satyanarayan Katha',
      'Rudrabhishek',
      'Vastu Shanti',
      'Marriage / Namkaran Sanskar',
    ],
  },
  {
    id: 'skilled-services',
    name: 'Skilled Services',
    nameHindi: 'कुशल सेवाएं',
    slug: 'skilled-services',
    baseRate: 200,
    description: 'Electricians, plumbers, carpenters, painters, mechanics, AC & appliance repair.',
    icon: '⚡',
    color: 'from-amber-500 to-yellow-600',
    bgLight: 'bg-amber-50',
    subcategories: [
      'Electrician',
      'Plumber',
      'Carpenter',
      'Painter',
      'Mechanic',
      'AC Technician',
      'Appliance Repair',
    ],
  },
  {
    id: 'cleaning-maintenance',
    name: 'Cleaning & Maintenance',
    nameHindi: 'सफाई एवं रखरखाव',
    slug: 'cleaning-maintenance',
    baseRate: 150,
    description: 'Home cleaning, office cleaning, water tank cleaning, bathroom & deep cleaning.',
    icon: '🧹',
    color: 'from-cyan-500 to-teal-600',
    bgLight: 'bg-cyan-50',
    subcategories: [
      'Home Cleaning',
      'Office Cleaning',
      'Water Tank Cleaning',
      'Washroom Cleaning',
      'Society/Building Cleaning',
      'Deep Cleaning',
    ],
  },
  {
    id: 'labour-construction',
    name: 'Labour & Construction',
    nameHindi: 'मजदूरी एवं निर्माण कार्य',
    slug: 'labour-construction',
    baseRate: 150,
    description: 'Helpers, daily wage workers, mason helpers, loading, shifting, and site work.',
    icon: '🔨',
    color: 'from-orange-600 to-amber-600',
    bgLight: 'bg-orange-50',
    subcategories: [
      'General Labour',
      'Construction Worker',
      'Loading Worker',
      'Unloading Worker',
      'Packing Worker',
      'Brick Work',
      'Cement Work',
      'Site Helper',
    ],
  },
  {
    id: 'domestic-work',
    name: 'Domestic Work',
    nameHindi: 'घरेलू कार्य एवं सहायता',
    slug: 'domestic-work',
    baseRate: 150,
    description: 'Maid helpers, cooking helpers, babysitting, dishwashing, and home care support.',
    icon: '🏠',
    color: 'from-green-500 to-emerald-600',
    bgLight: 'bg-green-50',
    subcategories: [
      'Cook',
      'Home Helper',
      'Baby Care',
      'Elder Care',
      'Housekeeping',
      'Meal Preparation',
      'Dish Washing',
    ],
  },
  {
    id: 'delivery-transport',
    name: 'Delivery & Transport',
    nameHindi: 'डिलीवरी एवं परिवहन',
    slug: 'delivery-transport',
    baseRate: 150,
    description: 'Parcel delivery, grocery pickup, local courier, luggage assistance, and shifting.',
    icon: '🛵',
    color: 'from-indigo-500 to-purple-600',
    bgLight: 'bg-indigo-50',
    subcategories: [
      'Delivery Worker',
      'Bike Delivery',
      'Goods Delivery',
      'Driver',
      'Pickup & Drop',
      'Last-Mile Delivery',
    ],
  },
  {
    id: 'agriculture-gardening',
    name: 'Agriculture & Gardening',
    nameHindi: 'कृषि एवं बागवानी',
    slug: 'agriculture-gardening',
    baseRate: 150,
    description: 'Gardeners, orchard helpers, plant care, farm helpers, and landscaping services.',
    icon: '🌱',
    color: 'from-lime-500 to-green-600',
    bgLight: 'bg-lime-50',
    subcategories: [
      'Gardening',
      'Plant Care',
      'Nursery Worker',
      'Farm Helper',
      'Fruit Collection',
      'Vegetable Harvesting',
      'Landscaping',
    ],
  },
  {
    id: 'computer-office',
    name: 'Computer & Office Work',
    nameHindi: 'कंप्यूटर एवं ऑफिस कार्य',
    slug: 'computer-office-work',
    baseRate: 200,
    description: 'Data entry, typing, Excel help, office assistance, billing, and form filling.',
    icon: '💻',
    color: 'from-blue-500 to-blue-600',
    bgLight: 'bg-blue-50',
    subcategories: [
      'Computer Operator',
      'Data Entry',
      'Typing Work',
      'Online Form Filling',
      'Document Editing',
      'Spreadsheet Work',
      'Digital Filing',
    ],
  },
  {
    id: 'education',
    name: 'Education & Tutoring',
    nameHindi: 'शिक्षा एवं ट्यूशन',
    slug: 'education-tutoring',
    baseRate: 200,
    description: 'Home tutors, coaching support, school homework help, and exam guidance.',
    icon: '📚',
    color: 'from-yellow-500 to-orange-500',
    bgLight: 'bg-yellow-50',
    subcategories: [
      'Home Tutor',
      'Online Class Assistant',
      'Content Writer',
      'Coaching Helper',
      'Library Assistant',
      'Exam Preparation Guide',
    ],
  },
  {
    id: 'hotel-event',
    name: 'Hotel, Event & Tourism',
    nameHindi: 'होटल, इवेंट एवं पर्यटन',
    slug: 'hotel-event-tourism',
    baseRate: 150,
    description: 'Event helpers, hotel staff, kitchen helpers, waiters, and tour assistants.',
    icon: '🏨',
    color: 'from-violet-500 to-purple-600',
    bgLight: 'bg-violet-50',
    subcategories: [
      'Event Helper',
      'Hotel Staff',
      'Kitchen Helper',
      'Waiter / Steward',
      'Housekeeping Staff',
      'Banquet Helper',
      'Tour Guide Assistant',
    ],
  },
  {
    id: 'retail-store',
    name: 'Retail & Store Work',
    nameHindi: 'दुकान एवं स्टोर कार्य',
    slug: 'retail-store-work',
    baseRate: 150,
    description: 'Shop assistants, sales staff, cash counter, stock management, and packaging.',
    icon: '🛒',
    color: 'from-rose-500 to-pink-600',
    bgLight: 'bg-rose-50',
    subcategories: [
      'Shop Assistant',
      'Sales Boy / Girl',
      'Cash Counter',
      'Stock Management',
      'Packaging',
      'Inventory Helper',
      'Display Arrangement',
    ],
  },
  {
    id: 'other-work',
    name: 'Other Local Work',
    nameHindi: 'अन्य स्थानीय कार्य',
    slug: 'other-local-work',
    baseRate: 150,
    description: 'Local errands, survey work, event assistance & general neighborhood support.',
    icon: '🤝',
    color: 'from-slate-500 to-gray-600',
    bgLight: 'bg-slate-50',
    subcategories: [
      'Survey Work',
      'Advertisement Work',
      'Social Media Assistant',
      'Part-Time Marketing',
      'Promotional Work',
      'Other Local Work',
    ],
  },
] as const;

export type ServiceCategory = (typeof serviceCategories)[number];

/** Medical / healthcare services are temporarily disabled until regulatory licensing flows are implemented. */
export function isMedicalCategoryName(name?: string | null): boolean {
  const lower = String(name || '').trim().toLowerCase();
  return (
    lower === 'healthcare assistance' ||
    lower === 'healthcare-assistance' ||
    lower === 'healthcare' ||
    lower.includes('medical') ||
    lower.includes('nursing')
  );
}

/** Canonical check whether a Firestore category doc is paused, temporarily blocked, or medical-restricted. */
export function isCategoryDocBlocked(data: Record<string, any> | undefined | null): boolean {
  if (!data) return false;
  if (data.isActive === false || data.isBlocked === true) return true;
  if (isMedicalCategoryName(data.name) && data.medicalPolicyApproved !== true) return true;
  return false;
}

export const WORKER_COMMON_INPERSON_DOCS = [
  {
    en: 'Valid Government Photo ID (Masked Aadhaar Card, PAN Card, Voter ID, or Driving Licence — Original + 1 Photocopy)',
    hi: 'वैध सरकारी पहचान पत्र (Masked आधार कार्ड, पैन कार्ड, वोटर ID या ड्राइविंग लाइसेंस — मूल प्रति + 1 फोटोकॉपी)',
  },
  {
    en: 'Local Residence Proof (for Local Resident First Priority)',
    hi: 'स्थानीय निवास प्रमाण (स्थानीय निवासियों को प्रथम वरीयता हेतु)',
  },
  {
    en: 'Bank Passbook / Cancelled Cheque or Active UPI ID (for wallet withdrawals)',
    hi: 'बैंक पासबुक / कैंसल्ड चेक या सक्रिय UPI ID (पेमेंट निकालने हेतु)',
  },
  {
    en: '1 Recent Passport-Size Photograph (Live Selfie is captured online at registration)',
    hi: '1 पासपोर्ट साइज फोटो (ऑनलाइन पंजीकरण में केवल लाइव सेल्फ़ी ली जाती है)',
  },
] as const;

export const CATEGORY_VERIFICATION_DOCS: Record<string, { en: string; hi: string }> = {
  pandit: {
    en: 'Govt Photo ID + Karmakand / Vedic Puja experience proof or local temple/institution reference (if available)',
    hi: 'सरकारी पहचान पत्र + कर्मकांड/पूजा-पाठ अनुभव प्रमाण या स्थानीय मंदिर/संस्था संदर्भ (यदि उपलब्ध हो)',
  },
  'skilled services': {
    en: 'Govt Photo ID + ITI / Trade Skill Certificate (Electrician, Plumber, AC, etc.) or prior work experience proof',
    hi: 'सरकारी पहचान पत्र + ITI / ट्रेड प्रमाणपत्र (इलेक्ट्रीशियन, प्लंबर आदि) या कार्य अनुभव प्रमाण',
  },
  'cleaning & maintenance': {
    en: 'Govt Photo ID + Local residence proof (Police Verification recommended for society/commercial premises)',
    hi: 'सरकारी पहचान पत्र + स्थानीय पता प्रमाण (कॉमर्शियल/सोसायटी कार्य हेतु पुलिस सत्यापन अनुशंसित)',
  },
  'labour & construction': {
    en: 'Govt Photo ID (Masked Aadhaar / Voter ID) + e-Shram / Labour Card (if available)',
    hi: 'सरकारी पहचान पत्र (Masked आधार / वोटर ID) + ई-श्रम / लेबर कार्ड (यदि उपलब्ध हो)',
  },
  'domestic work': {
    en: 'Govt Photo ID + Local Residence Proof + Police Verification Certificate (strongly required for home safety)',
    hi: 'सरकारी पहचान पत्र + स्थानीय निवास प्रमाण + पुलिस सत्यापन प्रमाणपत्र (घरेलू सुरक्षा हेतु आवश्यक)',
  },
  'delivery & transport': {
    en: 'Govt Photo ID + Valid Indian Driving Licence (Mandatory for riders/drivers) + Vehicle RC & Insurance (if using own vehicle)',
    hi: 'सरकारी पहचान पत्र + वैध भारतीय ड्राइविंग लाइसेंस (अनिवार्य) + वाहन RC व बीमा (स्वयं के वाहन हेतु)',
  },
  'agriculture & gardening': {
    en: 'Govt Photo ID + Local Residence Proof & farming/gardening experience',
    hi: 'सरकारी पहचान पत्र + स्थानीय निवास प्रमाण व खेती/बागवानी का अनुभव',
  },
  'computer & office work': {
    en: 'Govt Photo ID + 10th/12th Educational Marksheet & Computer Certificate (CCC / DCA / ADCA / Tally, if applicable)',
    hi: 'सरकारी पहचान पत्र + 10वीं/12वीं मार्कशीट व कंप्यूटर डिप्लोमा (CCC / DCA / ADCA / Tally आदि)',
  },
  'education & tutoring': {
    en: 'Govt Photo ID + Educational Qualification Certificates / Marksheets (12th / Graduation / B.Ed etc.)',
    hi: 'सरकारी पहचान पत्र + शैक्षणिक योग्यता प्रमाणपत्र / मार्कशीट (12वीं / स्नातक / B.Ed आदि)',
  },
  'hotel, event & tourism': {
    en: 'Govt Photo ID + Hospitality / Catering experience or training proof (if available)',
    hi: 'सरकारी पहचान पत्र + होटल/इवेंट/केटरिंग अनुभव या ट्रेनिंग प्रमाण (यदि उपलब्ध हो)',
  },
  'retail & store work': {
    en: 'Govt Photo ID + Educational qualification proof / shop billing or store handling experience',
    hi: 'सरकारी पहचान पत्र + शैक्षणिक प्रमाण / दुकान बिलिंग व स्टोर अनुभव',
  },
  'other local work': {
    en: 'Govt Photo ID + Relevant field/survey/marketing experience details',
    hi: 'सरकारी पहचान पत्र + संबंधित फील्ड, सर्वे या स्थानीय कार्य का अनुभव विवरण',
  },
};

export function getCategoryVerificationDocs(categoryName: string): { en: string; hi: string } {
  const lower = String(categoryName || '').trim().toLowerCase();
  return (
    CATEGORY_VERIFICATION_DOCS[lower] || {
      en: 'Valid Govt Photo ID (Masked Aadhaar / PAN / Voter ID / DL) + relevant skill/experience proof',
      hi: 'वैध सरकारी पहचान पत्र (Masked आधार / पैन / वोटर ID) + कार्य अनुभव प्रमाण',
    }
  );
}
