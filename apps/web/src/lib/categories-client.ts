'use client';

import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { serviceCategories, isCategoryDocBlocked } from '@/config/site';

export const UTTARAKHAND_BLOCKS: Record<string, string[]> = {
  Uttarkashi: ['Bhatwari', 'Dunda', 'Chinyalisaur', 'Barkot', 'Purola', 'Mori'],
  Dehradun: ['Dehradun', 'Rishikesh', 'Vikasnagar', 'Chakrata', 'Kalsi', 'Tuni', 'Doiwala'],
  Haridwar: ['Haridwar', 'Roorkee', 'Laksar', 'Bhagwanpur', 'Narsan', 'Bahadrabad'],
  'Tehri Garhwal': ['Tehri', 'Narendranagar', 'Pratapnagar', 'Devprayag', 'Ghansali', 'Dhanaulti'],
  'Pauri Garhwal': ['Pauri', 'Srinagar', 'Kotdwar', 'Lansdowne', 'Thalisain', 'Dhumakot'],
  Rudraprayag: ['Rudraprayag', 'Ukhimath', 'Jakholi', 'Augustmuni'],
  Chamoli: ['Chamoli', 'Joshimath', 'Karnaprayag', 'Gopeshwar', 'Tharali', 'Gairsain'],
  Almora: ['Almora', 'Ranikhet', 'Someshwar', 'Dwarahat', 'Bhikiyasain'],
  Nainital: ['Nainital', 'Haldwani', 'Ramnagar', 'Bhimtal', 'Kaladhungi'],
  'Udham Singh Nagar': ['Rudrapur', 'Kashipur', 'Khatima', 'Sitarganj', 'Bazpur', 'Jaspur'],
  Bageshwar: ['Bageshwar', 'Kapkot', 'Garur', 'Kanda'],
  Champawat: ['Champawat', 'Lohaghat', 'Pati', 'Barakot'],
  Pithoragarh: ['Pithoragarh', 'Dharchula', 'Didihat', 'Munsiyari', 'Gangolihat', 'Berinag'],
};

export type ScheduleType = 'INSTANT' | 'SCHEDULED';

export interface WebCategory {
  id: string;
  slug: string;
  name: string;
  nameHindi?: string | null;
  description?: string | null;
  icon: string;
  bgLight?: string;
  baseRate: number;
  rateUnit: string;
  district?: string | null;
  block?: string | null;
  sortOrder: number;
}

export function slugifyCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface WebServiceArea {
  name: string;
  district: string;
  state: string;
}

export interface CategoryPresetConfig {
  tags: Array<{ en: string; hi: string }>;
  placeholderEn: string;
  placeholderHi: string;
}

const DEFAULT_FALLBACK_DESCRIPTIONS: Record<string, { nameHi: string; desc: string }> = {
  pandit: {
    nameHi: 'पंडित जी',
    desc: 'घर, मंदिर या शुभ कार्यों में पूजा-पाठ, हवन, कथा एवं कर्मकांड हेतु पंडित जी।',
  },
  'skilled services': {
    nameHi: 'कुशल सेवाएं (इलेक्ट्रीशियन, प्लंबर, कारपेंटर)',
    desc: 'Electricians, plumbers, carpenters, painters, mechanics, AC & appliance repair.',
  },
  'cleaning & maintenance': {
    nameHi: 'सफाई एवं रखरखाव',
    desc: 'Home cleaning, office cleaning, water tank cleaning, bathroom & deep cleaning.',
  },
  'labour & construction': {
    nameHi: 'मजदूरी एवं निर्माण कार्य',
    desc: 'Helpers, daily wage workers, mason helpers, loading, shifting, and site work.',
  },
  'domestic work': {
    nameHi: 'घरेलू कार्य एवं सहायता',
    desc: 'Maid helpers, cooking helpers, babysitting, dishwashing, and home care support.',
  },
  'delivery & transport': {
    nameHi: 'डिलीवरी एवं परिवहन',
    desc: 'Parcel delivery, grocery pickup, local courier, luggage assistance, and shifting.',
  },
  'agriculture & gardening': {
    nameHi: 'कृषि एवं बागवानी',
    desc: 'Gardeners, orchard helpers, plant care, farm helpers, and landscaping services.',
  },
  'computer & office work': {
    nameHi: 'कंप्यूटर एवं ऑफिस कार्य',
    desc: 'Data entry, typing, Excel help, office assistance, billing, and form filling.',
  },
  'healthcare assistance': {
    nameHi: 'स्वास्थ्य एवं देखभाल सहायता',
    desc: 'Elderly care helpers, patient caretakers, clinic assistants, and home support.',
  },
  'education & tutoring': {
    nameHi: 'शिक्षा एवं ट्यूशन',
    desc: 'Home tutors, coaching support, school homework help, and exam guidance.',
  },
  'hotel, event & tourism': {
    nameHi: 'होटल, इवेंट एवं पर्यटन',
    desc: 'Event helpers, hotel staff, kitchen helpers, waiters, and tour assistants.',
  },
  'retail & store work': {
    nameHi: 'दुकान एवं स्टोर कार्य',
    desc: 'Shop assistants, sales staff, cash counter, stock management, and packaging.',
  },
  'other local work': {
    nameHi: 'अन्य स्थानीय कार्य',
    desc: 'Local errands, survey work, event assistance & general neighborhood support.',
  },
};

const CATEGORY_PRESETS: Record<string, CategoryPresetConfig> = {
  pandit: {
    tags: [
      { en: 'Puja & Havan at Home / Temple', hi: 'घर / मंदिर में पूजा-पाठ एवं हवन' },
      { en: 'Griha Pravesh / Vastu Shanti Puja', hi: 'गृह प्रवेश / वास्तु शांति पूजा' },
      { en: 'Satyanarayan Katha / Rudrabhishek', hi: 'सत्यनारायण कथा / रुद्राभिषेक' },
      { en: 'Namkaran / Marriage / Auspicious Ceremony', hi: 'नामकरण / विवाह / अन्य शुभ संस्कार' },
    ],
    placeholderEn: 'Tap a tag above or write puja details (e.g. Satyanarayan Puja + Havan at home with 5 family members)...',
    placeholderHi: 'ऊपर से चुनें या पूजा की जानकारी लिखें (जैसे: घर पर सत्यनारायण कथा व हवन करवाना है)...',
  },
  'skilled services': {
    tags: [
      { en: 'Electrician — Wiring / Fan / Switch', hi: 'इलेक्ट्रीशियन — वायरिंग / पंखा / बोर्ड' },
      { en: 'Plumber — Tap / Pipe / Motor Repair', hi: 'प्लंबर — नल / पाइप लीकेज / मोटर' },
      { en: 'Carpenter — Door / Lock / Furniture', hi: 'कारपेंटर — दरवाज़ा / ताला / फर्नीचर' },
      { en: 'Painting / Appliance / AC Servicing', hi: 'पेंटिंग / फ्रिज / AC / उपकरण मरम्मत' },
    ],
    placeholderEn: 'Tap a tag above or describe repair (e.g. Bathroom tap leaking + ceiling fan installation)...',
    placeholderHi: 'ऊपर से चुनें या काम लिखें (जैसे: बाथरूम का नल लीक हो रहा है / नया पंखा लगवाना है)...',
  },
  'cleaning & maintenance': {
    tags: [
      { en: 'Full Home Cleaning / Dusting', hi: 'पूरे घर की साफ-सफाई व धुलाई' },
      { en: 'Water Tank Cleaning', hi: 'पानी की टंकी की सफाई' },
      { en: 'Bathroom & Kitchen Deep Clean', hi: 'बाथरूम और किचन डीप क्लीनिंग' },
      { en: 'Shop / Office / Garden Cleanup', hi: 'दुकान / ऑफिस / आँगन की सफाई' },
    ],
    placeholderEn: 'Tap a tag above or specify rooms/tank size (e.g. 2 BHK home + rooftop 1000L water tank)...',
    placeholderHi: 'ऊपर से चुनें या विस्तार लिखें (जैसे: 2 कमरों व छत की पानी टंकी की सफाई)...',
  },
  'labour & construction': {
    tags: [
      { en: 'Mason Helper / Construction Site', hi: 'मिस्त्री हेल्पर / मकान निर्माण काम' },
      { en: 'Loading / Unloading / Material Shifting', hi: 'ईंट, सीमेंट, सामान लोडिंग / शिफ्टिंग' },
      { en: 'Digging / Plaster / Roof Work Help', hi: 'खुदाई / प्लस्तर / छत कार्य सहायता' },
      { en: 'General Daily Wage Helper', hi: 'सामान्य दैनिक मजदूरी / सहायता कार्य' },
    ],
    placeholderEn: 'Tap a tag above or type site details (e.g. Shift 20 cement bags and clear debris)...',
    placeholderHi: 'ऊपर से चुनें या साइट का विवरण लिखें (जैसे: 20 बोरी सीमेंट ऊपर रखवानी है)...',
  },
  'domestic work': {
    tags: [
      { en: 'Home Cooking Help', hi: 'घर का खाना बनाने में मदद' },
      { en: 'Sweeping, Mopping & Utensils', hi: 'झाड़ू-पोछा व बर्तन सफाई' },
      { en: 'Child / Babysitting Support', hi: 'बच्चों की देखभाल सहायता' },
      { en: 'Full Household Assistance', hi: 'घर के रोज़मर्रा काम में सहायता' },
    ],
    placeholderEn: 'Tap a tag above or write household details (e.g. Morning cooking & utensil washing)...',
    placeholderHi: 'ऊपर से चुनें या घरेलू काम लिखें (जैसे: सुबह का खाना व बर्तन का काम)...',
  },
  'delivery & transport': {
    tags: [
      { en: 'Local Grocery / Market Pickup & Drop', hi: 'बाज़ार / राशन सामान लाना-पहुँचाना' },
      { en: 'Home Luggage / Box Shifting', hi: 'घर का छोटा सामान / बॉक्स शिफ्टिंग' },
      { en: 'Medicine / Document Urgent Delivery', hi: 'दवाई / ज़रूरी कागज़ात डिलीवरी' },
      { en: 'Shop Parcel Local Delivery', hi: 'दुकान के पार्सल की लोकल डिलीवरी' },
    ],
    placeholderEn: 'Tap a tag above or mention pickup & drop points (e.g. Pick parcel from bus stand to Bhatwari road)...',
    placeholderHi: 'ऊपर से चुनें या कहाँ से कहाँ पहुँचाना है लिखें...',
  },
  'agriculture & gardening': {
    tags: [
      { en: 'Grass Cutting & Garden Cleanup', hi: 'घास कटाई और बगीचे की सफाई' },
      { en: 'Orchard / Fruit Tree Care & Pruning', hi: 'सेब / फल बागवानी व कटाई-छँटाई' },
      { en: 'Field Digging / Sowing / Harvest Help', hi: 'खेत गुड़ाई, बुआई व फसल कटाई' },
      { en: 'Planting & Kitchen Garden Setup', hi: 'पौधारोपण व किचन गार्डन तैयार करना' },
    ],
    placeholderEn: 'Tap a tag above or type field/garden details...',
    placeholderHi: 'ऊपर से चुनें या खेत / बगीचे के काम की जानकारी लिखें...',
  },
  'computer & office work': {
    tags: [
      { en: 'Data Entry & Excel Sheet Work', hi: 'डेटा एंट्री और एक्सेल शीट कार्य' },
      { en: 'Online Form Filling / Document Typing', hi: 'ऑनलाइन फॉर्म भरना / हिंदी-अंग्रेज़ी टाइपिंग' },
      { en: 'Shop Billing / Ledger Entry', hi: 'दुकान बिलिंग / खाता-बही एंट्री' },
      { en: 'Office Documentation & Print Support', hi: 'ऑफिस फ़ाइल व डॉक्यूमेंट सहायता' },
    ],
    placeholderEn: 'Tap a tag above or specify work details (e.g. 100 invoice entries in Excel)...',
    placeholderHi: 'ऊपर से चुनें या कंप्यूटर कार्य का विवरण लिखें...',
  },
  'healthcare assistance': {
    tags: [
      { en: 'Elderly Person Care & Support at Home', hi: 'घर पर बुजुर्ग की देखभाल व सहारा' },
      { en: 'Patient Attendant (Day / Shift)', hi: 'मरीज़ की देखभाल (अटेंडेंट)' },
      { en: 'Hospital / Clinic Visit Escort', hi: 'अस्पताल / डॉक्टर के पास साथ जाना' },
      { en: 'Medicine & Daily Routine Assistance', hi: 'समय पर दवा व दैनिक देखभाल मदद' },
    ],
    placeholderEn: 'Tap a tag above or mention care needs clearly...',
    placeholderHi: 'ऊपर से चुनें या मरीज़ / बुजुर्ग की ज़रूरत लिखें...',
  },
  'education & tutoring': {
    tags: [
      { en: 'School Homework & All-Subject Help', hi: 'स्कूल होमवर्क व सभी विषयों की पढ़ाई' },
      { en: 'Maths / Science / English Tuition', hi: 'गणित / विज्ञान / अंग्रेजी होम ट्यूशन' },
      { en: 'Board Exam Revision Support', hi: 'बोर्ड परीक्षा रिवीजन व प्रैक्टिस' },
      { en: 'Basic Computer Learning at Home', hi: 'घर पर बेसिक कंप्यूटर सीखना' },
    ],
    placeholderEn: 'Tap a tag above or write class & subject (e.g. Class 8 Maths & Science help)...',
    placeholderHi: 'ऊपर से चुनें या कक्षा व विषय लिखें (जैसे: कक्षा 8 गणित व विज्ञान)...',
  },
  'hotel, event & tourism': {
    tags: [
      { en: 'Wedding / Function Helper & Serving', hi: 'शादी / समारोह हेल्पर व परोसना' },
      { en: 'Kitchen & Catering Assistance', hi: 'किचन व केटरिंग काम में मदद' },
      { en: 'Hotel Room / Guest Support Staff', hi: 'होटल रूम सर्विस व गेस्ट सहायता' },
      { en: 'Tent, Chairs & Event Setup Helper', hi: 'टेंट, कुर्सियाँ व सजावट सहायता' },
    ],
    placeholderEn: 'Tap a tag above or enter guest count / venue details...',
    placeholderHi: 'ऊपर से चुनें या कार्यक्रम व स्थान की जानकारी लिखें...',
  },
  'retail & store work': {
    tags: [
      { en: 'Shop Counter & Customer Handling', hi: 'दुकान काउंटर व ग्राहक संभालना' },
      { en: 'Stock Arrangement & Shelf Cleaning', hi: 'सामान सजाना व स्टॉक व्यवस्थित करना' },
      { en: 'Goods Packing & Dispatch Help', hi: 'सामान पैकिंग व डिलीवरी तैयारी' },
      { en: 'Temporary Store Sales Assistant', hi: 'दुकान / शोरूम बिक्री सहायता' },
    ],
    placeholderEn: 'Tap a tag above or describe shop type & shift work...',
    placeholderHi: 'ऊपर से चुनें या अपनी दुकान के काम की जानकारी लिखें...',
  },
};

const DEFAULT_PRESET: CategoryPresetConfig = {
  tags: [
    { en: 'Urgent Local Task Help', hi: 'आज तुरंत स्थानीय काम में मदद' },
    { en: 'Shifting / Organization Work', hi: 'सामान व्यवस्थित / शिफ्ट करना' },
    { en: 'Event / Guest Support', hi: 'कार्यक्रम / मेहमान सहायता' },
    { en: 'General Hourly Assistance', hi: 'सामान्य घंटे के हिसाब से मदद' },
  ],
  placeholderEn: 'Tap a tag above or clearly write what work needs to be done...',
  placeholderHi: 'ऊपर से विकल्प चुनें या जो काम करवाना है साफ लिखें...',
};

export function getCategoryWorkPresets(categoryName?: string | null): CategoryPresetConfig {
  const key = String(categoryName || '').trim().toLowerCase();
  return CATEGORY_PRESETS[key] || DEFAULT_PRESET;
}

export function formatScheduledTime12h(time24?: string | null): string {
  if (!time24 || !time24.includes(':')) return '';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatScheduleLabel(job: any, lang: 'en' | 'hi' = 'hi'): string {
  if (!job || job.scheduleType !== 'SCHEDULED') {
    return lang === 'hi' ? '⚡ तुरंत (Instant — अभी)' : '⚡ Instant (Right Now)';
  }
  const dateStr = String(job.scheduledDate || '').trim();
  const timePretty = formatScheduledTime12h(job.scheduledTime);
  const today = getLocalIsoDate(0);
  const tomorrow = getLocalIsoDate(1);
  const dayAfter = getLocalIsoDate(2);

  let dayPart = dateStr;
  if (dateStr === today) dayPart = lang === 'hi' ? 'आज' : 'Today';
  else if (dateStr === tomorrow) dayPart = lang === 'hi' ? 'कल' : 'Tomorrow';
  else if (dateStr === dayAfter) dayPart = lang === 'hi' ? 'परसों' : 'Day After';
  else if (dateStr) {
    const dt = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      dayPart = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
  }
  return `📅 ${[dayPart, timePretty].filter(Boolean).join(' · ') || 'Scheduled'}`;
}

export async function fetchServiceAreasClient(): Promise<WebServiceArea[]> {
  try {
    const snap = await getDocs(collection(db, 'service_areas'));
    return snap.docs
      .map((d) => d.data())
      .filter((d) => d.active !== false)
      .map((d) => ({
        name: String(d.name || '').trim(),
        district: String(d.district || '').trim(),
        state: String(d.state || '').trim(),
      }))
      .filter((d) => d.name && d.district);
  } catch {
    return [];
  }
}

export async function fetchActiveCategoriesClient(
  district?: string | null,
  block?: string | null
): Promise<WebCategory[]> {
  try {
    const snap = await getDocs(collection(db, 'categories'));
    const seenNames = new Set<string>();
    const inactiveNames = new Set<string>();
    const list: WebCategory[] = [];

    const scopeDist = district?.trim().toLowerCase() || '';
    const scopeBlock = block?.trim().toLowerCase() || '';

    snap.docs.forEach((d, idx) => {
      const data = d.data();
      const name = String(data.name || '').trim();
      if (!name) return;
      const lower = name.toLowerCase();

      if (isCategoryDocBlocked(data)) {
        inactiveNames.add(lower);
        return;
      }

      const fallback = serviceCategories.find(
        (s) => s.name.toLowerCase() === lower || s.id.toLowerCase() === lower
      );
      const richFallback = DEFAULT_FALLBACK_DESCRIPTIONS[lower];
      seenNames.add(lower);

      const catDist = data.district ? String(data.district).trim() : null;
      const catBlock = data.block ? String(data.block).trim() : null;

      if (catDist && scopeDist && catDist.toLowerCase() !== scopeDist) return;
      if (catBlock && scopeBlock && catBlock.toLowerCase() !== scopeBlock) return;

      list.push({
        id: d.id,
        slug: fallback?.slug || slugifyCategoryName(name),
        name,
        nameHindi: data.nameHindi || richFallback?.nameHi || fallback?.nameHindi || null,
        description: data.description ? String(data.description).trim() : richFallback?.desc || fallback?.description || null,
        icon: String(data.icon || fallback?.icon || '🛠️'),
        bgLight: fallback?.bgLight || 'bg-blue-50',
        baseRate: typeof data.baseRate === 'number' && data.baseRate > 0 ? data.baseRate : fallback?.baseRate || 150,
        rateUnit: String(data.rateUnit || 'per hour'),
        district: catDist,
        block: catBlock,
        sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : idx + 1,
      });
    });

    serviceCategories.forEach((s, idx) => {
      const lower = s.name.toLowerCase();
      if (!seenNames.has(lower) && !inactiveNames.has(lower)) {
        const richFallback = DEFAULT_FALLBACK_DESCRIPTIONS[lower];
        list.push({
          id: s.id,
          slug: s.slug,
          name: s.name,
          nameHindi: richFallback?.nameHi || s.nameHindi || null,
          description: richFallback?.desc || s.description || null,
          icon: s.icon,
          bgLight: s.bgLight,
          baseRate: s.baseRate || 150,
          rateUnit: 'per hour',
          district: null,
          block: null,
          sortOrder: 100 + idx,
        });
      }
    });

    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    return list;
  } catch {
    return serviceCategories.map((s, idx) => {
      const richFallback = DEFAULT_FALLBACK_DESCRIPTIONS[s.name.toLowerCase()];
      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        nameHindi: richFallback?.nameHi || s.nameHindi || null,
        description: richFallback?.desc || s.description || null,
        icon: s.icon,
        bgLight: s.bgLight,
        baseRate: s.baseRate || 150,
        rateUnit: 'per hour',
        sortOrder: idx + 1,
      };
    });
  }
}
