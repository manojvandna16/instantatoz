'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  doc,
  updateDoc,
  addDoc,
  serverTimestamp,
  deleteDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { Tag, Plus, Edit3, Trash2, X, Check, MapPin, Sparkles, Search, Ban, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

interface Category {
  id: string;
  name: string;
  nameHindi?: string | null;
  description?: string | null;
  icon?: string | null;
  isActive: boolean;
  isBlocked?: boolean;
  blockReason?: string | null;
  medicalPolicyApproved?: boolean;
  sortOrder?: number;
  baseRate?: number | null;
  minRate?: number | null;
  maxRate?: number | null;
  rateUnit?: string;
  district?: string | null;
  block?: string | null;
  createdAt?: any;
}

function isMedicalCat(name?: string | null): boolean {
  const lower = String(name || '').trim().toLowerCase();
  return lower === 'healthcare assistance' || lower.includes('medical') || lower.includes('nursing');
}

function isCatTemporarilyBlocked(cat: Partial<Category>): boolean {
  if (cat.isActive === false || cat.isBlocked === true) return true;
  if (isMedicalCat(cat.name) && cat.medicalPolicyApproved !== true) return true;
  return false;
}

interface ServiceAreaOption {
  id: string;
  name: string;
  district: string;
  state: string;
  active: boolean;
}

const DEFAULT_UTTARAKHAND_BLOCKS: Record<string, string[]> = {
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

const CORE_DEFAULT_CATEGORIES = [
  { name: 'Pandit', nameHindi: 'पंडित जी', icon: '🕉️', description: 'घर, मंदिर या शुभ कार्यों में पूजा-पाठ एवं कर्मकांड हेतु पंडित जी।', baseRate: 150, minRate: 150, maxRate: 500, sortOrder: 1 },
  { name: 'Skilled Services', nameHindi: 'कुशल सेवाएं (इलेक्ट्रीशियन, प्लंबर, कारपेंटर)', icon: '⚡', description: 'Electricians, plumbers, carpenters, painters, mechanics, AC & appliance repair.', baseRate: 200, minRate: 150, maxRate: 500, sortOrder: 2 },
  { name: 'Cleaning & Maintenance', nameHindi: 'सफाई एवं रखरखाव', icon: '🧹', description: 'Home cleaning, office cleaning, tank cleaning, bathroom & post-construction cleaning.', baseRate: 150, minRate: 100, maxRate: 350, sortOrder: 3 },
  { name: 'Labour & Construction', nameHindi: 'मजदूरी एवं निर्माण कार्य', icon: '🔨', description: 'Helpers, daily wage workers, mason helpers, loading, shifting, and site workers.', baseRate: 150, minRate: 100, maxRate: 350, sortOrder: 4 },
  { name: 'Domestic Work', nameHindi: 'घरेलू कार्य एवं सहायता', icon: '🏠', description: 'Maid helpers, cooking helpers, babysitting, dishwashing, and home care support.', baseRate: 150, minRate: 100, maxRate: 300, sortOrder: 5 },
  { name: 'Delivery & Transport', nameHindi: 'डिलीवरी एवं परिवहन', icon: '🛵', description: 'Parcel delivery, grocery pickup, local courier, luggage assistance, and shifting helpers.', baseRate: 150, minRate: 100, maxRate: 400, sortOrder: 6 },
  { name: 'Agriculture & Gardening', nameHindi: 'कृषि एवं बागवानी', icon: '🌱', description: 'Gardeners, orchard helpers, plant care, farm helpers, and landscaping services.', baseRate: 150, minRate: 100, maxRate: 300, sortOrder: 7 },
  { name: 'Computer & Office Work', nameHindi: 'कंप्यूटर एवं ऑफिस कार्य', icon: '💻', description: 'Data entry, typing jobs, Excel help, office assistance, billing, and form filling.', baseRate: 200, minRate: 150, maxRate: 500, sortOrder: 8 },
  { name: 'Healthcare Assistance', nameHindi: 'स्वास्थ्य एवं देखभाल सहायता (अस्थायी रूप से बंद)', icon: '🏥', description: 'Temporarily blocked by policy for medical/clinical compliance.', baseRate: 200, minRate: 150, maxRate: 500, sortOrder: 9, isActive: false, isBlocked: true, blockReason: 'Temporarily blocked by policy (medical compliance)' },
  { name: 'Education & Tutoring', nameHindi: 'शिक्षा एवं ट्यूशन', icon: '📚', description: 'Home tutors, coaching support, school assignment help, and exam guidance.', baseRate: 200, minRate: 150, maxRate: 600, sortOrder: 10 },
  { name: 'Hotel, Event & Tourism', nameHindi: 'होटल, इवेंट एवं पर्यटन', icon: '🏨', description: 'Event helpers, hotel staff, kitchen helpers, waiters, and tour assistants.', baseRate: 150, minRate: 120, maxRate: 400, sortOrder: 11 },
  { name: 'Retail & Store Work', nameHindi: 'दुकान एवं स्टोर कार्य', icon: '🛒', description: 'Shop assistants, sales staff, cash counter, stock management, and packaging.', baseRate: 150, minRate: 100, maxRate: 350, sortOrder: 12 },
  { name: 'Other Local Work', nameHindi: 'अन्य स्थानीय कार्य', icon: '🤝', description: 'Survey work, advertisement, social media assistance, marketing & other local services.', baseRate: 150, minRate: 100, maxRate: 400, sortOrder: 13 },
];

export default function CategoriesPage() {
  const { adminUser } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceAreaOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDistrict, setFilterDistrict] = useState('ALL');
  const [filterBlock, setFilterBlock] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'BLOCKED'>('ALL');
  const [blockingCat, setBlockingCat] = useState<Category | null>(null);
  const [blockReasonInput, setBlockReasonInput] = useState('');

  const [form, setForm] = useState({
    name: '',
    nameHindi: '',
    description: '',
    icon: '',
    baseRate: '',
    minRate: '',
    maxRate: '',
    rateUnit: 'per hour',
    district: '',
    block: '',
    isActive: true,
    blockReason: '',
    sortOrder: '',
  });

  const canEdit =
    adminUser?.role === 'SUPER_ADMIN' ||
    adminUser?.role === 'CONTENT_ADMIN' ||
    adminUser?.role === 'OPERATIONS_ADMIN';

  useEffect(() => {
    const db = getFirebaseDb();
    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Category));
        list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name));
        setCategories(list);
        setLoading(false);
      },
      () => setLoading(false)
    );

    const unsubAreas = onSnapshot(query(collection(db, 'service_areas'), limit(200)), (snap) => {
      setServiceAreas(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || '').trim(),
            district: String(data.district || '').trim(),
            state: String(data.state || '').trim(),
            active: data.active !== false,
          };
        })
      );
    });

    return () => {
      unsubCats();
      unsubAreas();
    };
  }, []);

  const allDistricts = useMemo(() => {
    const set = new Set<string>(Object.keys(DEFAULT_UTTARAKHAND_BLOCKS));
    serviceAreas.forEach((a) => {
      if (a.district) set.add(a.district);
    });
    categories.forEach((c) => {
      if (c.district) set.add(c.district.trim());
    });
    return Array.from(set).sort();
  }, [serviceAreas, categories]);

  function getBlocksForDistrict(district: string): string[] {
    if (!district || district === 'ALL') return [];
    const set = new Set<string>(DEFAULT_UTTARAKHAND_BLOCKS[district] || []);
    serviceAreas.forEach((a) => {
      if (a.district.toLowerCase() === district.toLowerCase() && a.name) {
        set.add(a.name);
      }
    });
    categories.forEach((c) => {
      if (c.district?.toLowerCase() === district.toLowerCase() && c.block) {
        set.add(c.block.trim());
      }
    });
    return Array.from(set).sort();
  }

  const filterBlocks = useMemo(() => getBlocksForDistrict(filterDistrict), [filterDistrict, serviceAreas, categories]);
  const formBlocks = useMemo(() => getBlocksForDistrict(form.district), [form.district, serviceAreas, categories]);

  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = `${cat.name} ${cat.nameHindi || ''} ${cat.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterDistrict !== 'ALL') {
        const catDist = cat.district?.trim() || '';
        if (catDist && catDist.toLowerCase() !== filterDistrict.toLowerCase()) return false;
      }
      if (filterBlock !== 'ALL') {
        const catBlock = cat.block?.trim() || '';
        if (catBlock && catBlock.toLowerCase() !== filterBlock.toLowerCase()) return false;
      }
      const blocked = isCatTemporarilyBlocked(cat);
      if (filterStatus === 'ACTIVE' && blocked) return false;
      if (filterStatus === 'BLOCKED' && !blocked) return false;
      return true;
    });
  }, [categories, searchTerm, filterDistrict, filterBlock, filterStatus]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: '',
      nameHindi: '',
      description: '',
      icon: '',
      baseRate: '150',
      minRate: '',
      maxRate: '',
      rateUnit: 'per hour',
      district: filterDistrict !== 'ALL' ? filterDistrict : '',
      block: filterBlock !== 'ALL' ? filterBlock : '',
      isActive: true,
      blockReason: '',
      sortOrder: String(categories.length + 1),
    });
    setShowForm(true);
  }

  function openEdit(cat: Category) {
    const blocked = isCatTemporarilyBlocked(cat);
    setEditing(cat);
    setForm({
      name: cat.name,
      nameHindi: cat.nameHindi || '',
      description: cat.description || '',
      icon: cat.icon || '',
      baseRate: cat.baseRate ? String(cat.baseRate) : '',
      minRate: cat.minRate ? String(cat.minRate) : '',
      maxRate: cat.maxRate ? String(cat.maxRate) : '',
      rateUnit: cat.rateUnit || 'per hour',
      district: cat.district?.trim() || '',
      block: cat.block?.trim() || '',
      isActive: !blocked,
      blockReason: cat.blockReason || '',
      sortOrder: cat.sortOrder ? String(cat.sortOrder) : '',
    });
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.name.trim()) {
      alert('Category name is required');
      return;
    }
    const baseNum = form.baseRate ? parseFloat(form.baseRate) : null;
    const minNum = form.minRate ? parseFloat(form.minRate) : null;
    const maxNum = form.maxRate ? parseFloat(form.maxRate) : null;
    if (minNum !== null && maxNum !== null && minNum > maxNum) {
      alert('Minimum rate cannot exceed maximum rate');
      return;
    }

    setSaving(true);
    try {
      const db = getFirebaseDb();
      const payload: any = {
        name: form.name.trim(),
        nameHindi: form.nameHindi.trim() || null,
        description: form.description.trim() || null,
        icon: form.icon.trim() || null,
        baseRate: baseNum,
        minRate: minNum,
        maxRate: maxNum,
        rateUnit: form.rateUnit,
        district: form.district.trim() || null,
        block: form.district.trim() && form.block.trim() ? form.block.trim() : null,
        isActive: form.isActive,
        isBlocked: !form.isActive,
        blockReason: !form.isActive ? (form.blockReason.trim() || 'Temporarily blocked by Admin') : null,
        ...(isMedicalCat(form.name) ? { medicalPolicyApproved: form.isActive } : {}),
        sortOrder: form.sortOrder ? parseInt(form.sortOrder, 10) : categories.length + 1,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'categories', editing.id), payload);
      } else {
        payload.createdAt = serverTimestamp();
        await addDoc(collection(db, 'categories'), payload);
      }
      setShowForm(false);
    } catch (e: any) {
      alert('Failed to save: ' + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function seedDefaults() {
    setSeeding(true);
    try {
      const db = getFirebaseDb();
      const existingNames = new Set(categories.map((c) => c.name.trim().toLowerCase()));
      let added = 0;
      for (const item of CORE_DEFAULT_CATEGORIES as any[]) {
        if (existingNames.has(item.name.toLowerCase())) continue;
        await addDoc(collection(db, 'categories'), {
          ...item,
          rateUnit: 'per hour',
          district: null,
          block: null,
          isActive: item.isActive !== false,
          isBlocked: Boolean(item.isBlocked),
          blockReason: item.blockReason || null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        added++;
      }
      alert(added > 0 ? `Added ${added} default service categories.` : 'All default categories are already present.');
    } catch (e: any) {
      alert('Failed to load default categories: ' + e.message);
    } finally {
      setSeeding(false);
    }
  }

  async function confirmTemporaryBlock() {
    if (!blockingCat) return;
    setSaving(true);
    try {
      const db = getFirebaseDb();
      await updateDoc(doc(db, 'categories', blockingCat.id), {
        isActive: false,
        isBlocked: true,
        blockReason: blockReasonInput.trim() || 'Temporarily blocked by Admin',
        ...(isMedicalCat(blockingCat.name) ? { medicalPolicyApproved: false } : {}),
        updatedAt: serverTimestamp(),
      });
      setBlockingCat(null);
      setBlockReasonInput('');
    } catch (e: any) {
      alert('Failed to block service: ' + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(cat: Category) {
    const blocked = isCatTemporarilyBlocked(cat);
    if (!blocked) {
      setBlockingCat(cat);
      setBlockReasonInput(cat.blockReason || 'Temporarily blocked by Admin');
      return;
    }
    const db = getFirebaseDb();
    await updateDoc(doc(db, 'categories', cat.id), {
      isActive: true,
      isBlocked: false,
      blockReason: null,
      ...(isMedicalCat(cat.name) ? { medicalPolicyApproved: true } : {}),
      updatedAt: serverTimestamp(),
    });
  }

  async function handleDelete(cat: Category) {
    if (!confirm(`Delete category "${cat.name}"? Existing workers/jobs keep their category text, but it will be removed from future selection.`)) {
      return;
    }
    try {
      await deleteDoc(doc(getFirebaseDb(), 'categories', cat.id));
    } catch (e: any) {
      alert('Failed to delete: ' + e.message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Service Categories & Base Rates</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {categories.length} categories · {categories.filter((c) => !isCatTemporarilyBlocked(c)).length} active ·{' '}
            {categories.filter((c) => isCatTemporarilyBlocked(c)).length} temporarily blocked · Synced live to Web &amp; Mobile
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              onClick={seedDefaults}
              disabled={seeding}
              className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-sm px-3.5 py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              {seeding ? 'Loading...' : 'Load Defaults'}
            </button>
            <button
              onClick={openCreate}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm px-4 py-2 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Category
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="text-xs text-gray-500 block mb-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search category or Hindi name..."
              className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>
        <div className="min-w-[170px]">
          <label className="text-xs text-gray-500 block mb-1">District Scope</label>
          <select
            value={filterDistrict}
            onChange={(e) => {
              setFilterDistrict(e.target.value);
              setFilterBlock('ALL');
            }}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Districts</option>
            {allDistricts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div className="min-w-[170px]">
          <label className="text-xs text-gray-500 block mb-1">Block / Tehsil</label>
          <select
            value={filterBlock}
            disabled={filterDistrict === 'ALL'}
            onChange={(e) => setFilterBlock(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white disabled:opacity-50 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Blocks</option>
            {filterBlocks.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
        <div className="min-w-[170px]">
          <label className="text-xs text-gray-500 block mb-1">Service Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'BLOCKED')}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Services</option>
            <option value="ACTIVE">Active Only</option>
            <option value="BLOCKED">Temporarily Blocked</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="bg-gray-900 border border-gray-800 rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-16 text-center">
          <Tag className="w-12 h-12 text-gray-700 mx-auto mb-4" />
          <p className="text-white font-semibold">No Categories Found</p>
          <p className="text-gray-500 text-sm mt-1">Add service categories or click &quot;Load Defaults&quot; to populate standard categories.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredCategories.map((cat) => {
            const blocked = isCatTemporarilyBlocked(cat);
            return (
            <div
              key={cat.id}
              className={`bg-gray-900 border rounded-xl p-4 transition-all ${
                !blocked ? 'border-gray-800' : 'border-red-500/40 bg-red-950/15'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  {cat.icon && <span className="text-2xl">{cat.icon}</span>}
                  <div>
                    <p className="text-white font-semibold text-sm">{cat.name}</p>
                    {cat.nameHindi && <p className="text-gray-500 text-xs">{cat.nameHindi}</p>}
                  </div>
                </div>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${
                    !blocked ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400 font-medium'
                  }`}
                >
                  {!blocked ? 'Active' : 'Temp Blocked'}
                </span>
              </div>

              {blocked && (
                <div className="mb-3 px-2.5 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px] text-red-300 flex items-start gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
                  <span>
                    {cat.blockReason ||
                      (isMedicalCat(cat.name)
                        ? 'Temporarily blocked by policy (medical/clinical restriction)'
                        : 'Temporarily blocked — hidden from customer booking & worker signup')}
                  </span>
                </div>
              )}

              {cat.description && (
                <p className="text-gray-500 text-xs mb-3 leading-relaxed">{cat.description}</p>
              )}

              <div className="space-y-1.5 mb-3">
                <p className="text-gray-400 text-xs">
                  Base rate:{' '}
                  <span className="text-white font-medium">
                    {cat.baseRate ? `₹${cat.baseRate} ${cat.rateUnit || 'per hour'}` : '₹150 default (unset)'}
                  </span>
                </p>
                {(cat.minRate || cat.maxRate) && (
                  <p className="text-gray-500 text-[11px]">
                    Range: ₹{cat.minRate ?? '—'} – ₹{cat.maxRate ?? '—'}
                  </p>
                )}
                <div className="flex items-center gap-1 text-[11px] text-blue-400">
                  <MapPin className="w-3 h-3" />
                  <span>
                    {cat.district
                      ? cat.block
                        ? `${cat.district} · ${cat.block}`
                        : `${cat.district} (All Blocks)`
                      : 'All Districts & Blocks'}
                  </span>
                </div>
              </div>

              {canEdit && (
                <div className="flex gap-1.5 pt-3 border-t border-gray-800">
                  <button
                    onClick={() => openEdit(cat)}
                    className="flex-1 flex items-center justify-center gap-1 text-xs text-gray-400 hover:text-white py-1.5 rounded-lg hover:bg-gray-800 transition-colors"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={() => toggleActive(cat)}
                    className={`flex-1 flex items-center justify-center gap-1 text-xs py-1.5 rounded-lg transition-colors ${
                      !blocked
                        ? 'text-amber-400 hover:text-amber-300 hover:bg-amber-500/10'
                        : 'text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 font-medium'
                    }`}
                  >
                    {!blocked ? (
                      <>
                        <Ban className="w-3 h-3" /> Temp Block
                      </>
                    ) : (
                      <>
                        <Check className="w-3 h-3" /> Unblock
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => handleDelete(cat)}
                    className="px-2.5 flex items-center justify-center text-xs text-red-400 hover:text-red-300 py-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                    title="Delete category"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-white">{editing ? 'Edit Category' : 'New Category'}</h3>
              <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Name (English) *</label>
                  <input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Plumber"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Name (Hindi)</label>
                  <input
                    value={form.nameHindi}
                    onChange={(e) => setForm((f) => ({ ...f, nameHindi: e.target.value }))}
                    placeholder="e.g. प्लम्बर"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-500 block mb-1">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={2}
                  placeholder="Brief description of the service..."
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Icon (Emoji)</label>
                  <input
                    value={form.icon}
                    onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                    placeholder="🔧"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Base Rate (₹)</label>
                  <input
                    type="number"
                    value={form.baseRate}
                    onChange={(e) => setForm((f) => ({ ...f, baseRate: e.target.value }))}
                    placeholder="150"
                    min="0"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Rate Unit</label>
                  <select
                    value={form.rateUnit}
                    onChange={(e) => setForm((f) => ({ ...f, rateUnit: e.target.value }))}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option>per hour</option>
                    <option>per day</option>
                    <option>per job</option>
                    <option>per visit</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Min Rate Hint (₹)</label>
                  <input
                    type="number"
                    value={form.minRate}
                    onChange={(e) => setForm((f) => ({ ...f, minRate: e.target.value }))}
                    placeholder="Optional min"
                    min="0"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Max Rate Hint (₹)</label>
                  <input
                    type="number"
                    value={form.maxRate}
                    onChange={(e) => setForm((f) => ({ ...f, maxRate: e.target.value }))}
                    placeholder="Optional max"
                    min="0"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* District & Block availability */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">District (Empty = All)</label>
                  <select
                    value={form.district}
                    onChange={(e) => setForm((f) => ({ ...f, district: e.target.value, block: '' }))}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">All Districts</option>
                    {allDistricts.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Block / Tehsil (Empty = All)</label>
                  <select
                    value={form.block}
                    disabled={!form.district}
                    onChange={(e) => setForm((f) => ({ ...f, block: e.target.value }))}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white disabled:opacity-50 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">All Blocks in District</option>
                    {formBlocks.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                    placeholder="1"
                    min="1"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <div
                      onClick={() => setForm((f) => ({ ...f, isActive: !f.isActive }))}
                      className={`w-10 h-5 rounded-full transition-colors cursor-pointer ${
                        form.isActive ? 'bg-green-500' : 'bg-gray-600'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 bg-white rounded-full shadow transition-transform ${
                          form.isActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </div>
                    <span className="text-xs text-gray-300">
                      {form.isActive ? 'Active (Live)' : 'Temporarily Blocked'}
                    </span>
                  </label>
                </div>
              </div>

              {!form.isActive && (
                <div>
                  <label className="text-xs text-gray-500 block mb-1">Temporary Block Reason (shown if service URL opened)</label>
                  <input
                    value={form.blockReason}
                    onChange={(e) => setForm((f) => ({ ...f, blockReason: e.target.value }))}
                    placeholder="e.g. Temporarily paused for verification/policy review"
                    className="w-full bg-gray-800 border border-red-500/40 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500"
                  />
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowForm(false)}
                  className="flex-1 bg-gray-800 hover:bg-gray-700 text-white py-2.5 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-2.5 rounded-lg text-sm flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  {saving ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Temporary Block Reason Modal */}
      {blockingCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-red-500/30 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-400 font-bold text-base">
                <Ban className="w-5 h-5" />
                <span>Temporarily Block Service</span>
              </div>
              <button onClick={() => setBlockingCat(null)} className="text-gray-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              Blocking <span className="font-semibold text-white">{blockingCat.name}</span> immediately hides it from customer booking, nearby worker filters, and new worker registration until you unblock it.
            </p>
            <div>
              <label className="text-xs text-gray-400 block mb-1.5">Reason (Optional / अस्थायी बंद करने का कारण)</label>
              <input
                value={blockReasonInput}
                onChange={(e) => setBlockReasonInput(e.target.value)}
                placeholder="e.g. Temporarily paused by Admin"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setBlockingCat(null)}
                className="flex-1 bg-gray-800 hover:bg-gray-700 text-white py-2 rounded-lg text-sm"
              >
                Cancel
              </button>
              <button
                onClick={confirmTemporaryBlock}
                disabled={saving}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white py-2 rounded-lg text-sm font-medium"
              >
                {saving ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
