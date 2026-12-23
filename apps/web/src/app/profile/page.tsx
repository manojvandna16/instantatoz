'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/components/providers/AuthProvider';
import { useLang } from '@/components/providers/LanguageProvider';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { signOut } from '@/lib/auth';
import { updateUserContactProfile } from '@/app/actions/user';
import {
  UTTARAKHAND_BLOCKS,
  fetchServiceAreasClient,
  type WebServiceArea,
} from '@/lib/categories-client';
import {
  User as UserIcon,
  Phone,
  Mail,
  Briefcase,
  LogOut,
  ChevronRight,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MapPin,
  ClipboardList,
  PlusCircle,
  Bell,
  Save,
} from 'lucide-react';

function extractTenDigits(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { t } = useLang();

  const [customerData, setCustomerData] = useState<any>(null);
  const [workerData, setWorkerData] = useState<any>(null);
  const [serviceAreas, setServiceAreas] = useState<WebServiceArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  // Editable Contact & Address fields
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [districtInput, setDistrictInput] = useState('Uttarkashi');
  const [blockInput, setBlockInput] = useState('Bhatwari');
  const [localityInput, setLocalityInput] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login?redirect=/profile');
      return;
    }

    async function fetchProfiles() {
      try {
        const [userDoc, workerDoc, areas] = await Promise.all([
          getDoc(doc(db, 'users', user!.uid)),
          getDoc(doc(db, 'workers', user!.uid)),
          fetchServiceAreasClient(),
        ]);
        setServiceAreas(areas);

        if (userDoc.exists()) {
          const data = userDoc.data();
          setCustomerData(data);
          setNameInput(data.name || user?.displayName || '');
          setPhoneInput(extractTenDigits(data.phone || user?.phoneNumber));
          if (data.address?.district) setDistrictInput(data.address.district);
          if (data.address?.tehsil) setBlockInput(data.address.tehsil);
          setLocalityInput(data.address?.villageOrWard || data.address?.locality || '');
        } else {
          setNameInput(user?.displayName || '');
          setPhoneInput(extractTenDigits(user?.phoneNumber));
        }

        if (workerDoc.exists()) {
          setWorkerData(workerDoc.data());
        }
      } catch (err: any) {
        console.error(err);
        setError('Failed to load profile data.');
      } finally {
        setLoading(false);
      }
    }

    fetchProfiles();
  }, [user, authLoading, router]);

  const districtList = useMemo(() => {
    const base = Object.keys(UTTARAKHAND_BLOCKS);
    const dynamic = serviceAreas.map((a) => a.district).filter(Boolean);
    return Array.from(new Set([...base, ...dynamic]));
  }, [serviceAreas]);

  const blockList = useMemo(() => {
    const fallback = UTTARAKHAND_BLOCKS[districtInput] || [];
    const dynamic = serviceAreas
      .filter((a) => a.district.toLowerCase() === districtInput.toLowerCase())
      .map((a) => a.name);
    return Array.from(new Set([...fallback, ...dynamic]));
  }, [districtInput, serviceAreas]);

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrictInput(nextDistrict);
    const nextBlocks = [
      ...(UTTARAKHAND_BLOCKS[nextDistrict] || []),
      ...serviceAreas
        .filter((a) => a.district.toLowerCase() === nextDistrict.toLowerCase())
        .map((a) => a.name),
    ];
    if (nextBlocks.length > 0) {
      setBlockInput(nextBlocks[0]);
    } else {
      setBlockInput('');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    setSaveMessage('');

    const cleanPhone = extractTenDigits(phoneInput);
    if (cleanPhone && cleanPhone.length !== 10) {
      setError('कृपया सही 10-digit Mobile Number दर्ज करें।');
      return;
    }

    setSaving(true);
    try {
      const idToken = await user.getIdToken();
      const formattedPhone = cleanPhone ? `+91${cleanPhone}` : '';
      const composedAddress = [localityInput.trim(), blockInput, districtInput, 'Uttarakhand']
        .filter(Boolean)
        .join(', ');

      const res = await updateUserContactProfile(idToken, {
        name: nameInput.trim(),
        phone: formattedPhone,
        address: {
          country: 'India',
          state: 'Uttarakhand',
          district: districtInput,
          tehsil: blockInput,
          villageOrWard: localityInput.trim(),
          locality: localityInput.trim(),
        },
        addressString: composedAddress,
      });

      if (!res.success) {
        throw new Error(res.error || 'Could not update profile.');
      }

      setCustomerData((prev: any) => ({
        ...(prev || {}),
        name: nameInput.trim(),
        phone: formattedPhone,
        address: {
          country: 'India',
          state: 'Uttarakhand',
          district: districtInput,
          tehsil: blockInput,
          villageOrWard: localityInput.trim(),
        },
        addressString: composedAddress,
      }));
      setSaveMessage(
        t('Profile & contact details saved!', 'प्रोफ़ाइल और संपर्क विवरण सेव हो गए हैं!')
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
      router.push('/login');
    } catch (err) {
      console.error(err);
    }
  };

  const handleWorkerNavigation = () => {
    if (!workerData) {
      router.push('/become-a-worker/register');
      return;
    }

    const status = workerData.verificationStatus;
    if (['PENDING', 'REJECTED', 'MORE_INFO_REQUIRED', 'NEEDS_MORE_INFO', 'SUSPENDED'].includes(status)) {
      router.push('/become-a-worker/status');
    } else if (['ACTIVE', 'APPROVED', 'VERIFIED'].includes(status)) {
      router.push('/become-a-worker/dashboard');
    } else {
      router.push('/become-a-worker/status');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const avatarUrl = customerData?.photoUrl || user?.photoURL;
  const savedPhoneDigits = extractTenDigits(customerData?.phone || user?.phoneNumber);

  return (
    <div className="min-h-screen bg-gray-50 pt-20 pb-24 lg:pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Quick App Shortcuts */}
        <div className="grid grid-cols-3 gap-3">
          <Link
            href="/post-job"
            className="bg-blue-600 hover:bg-blue-700 text-white rounded-2xl p-3.5 text-center shadow-sm transition-colors"
          >
            <PlusCircle className="w-5 h-5 mx-auto mb-1" />
            <span className="text-xs font-semibold block">{t('Post Job', 'जॉब पोस्ट करें')}</span>
          </Link>
          <Link
            href="/my-jobs"
            className="bg-white hover:bg-gray-50 text-gray-900 border border-gray-100 rounded-2xl p-3.5 text-center shadow-sm transition-colors"
          >
            <ClipboardList className="w-5 h-5 mx-auto mb-1 text-blue-600" />
            <span className="text-xs font-semibold block">{t('My Bookings', 'मेरी बुकिंग')}</span>
          </Link>
          <Link
            href="/notifications"
            className="bg-white hover:bg-gray-50 text-gray-900 border border-gray-100 rounded-2xl p-3.5 text-center shadow-sm transition-colors"
          >
            <Bell className="w-5 h-5 mx-auto mb-1 text-amber-600" />
            <span className="text-xs font-semibold block">{t('Alerts', 'नोटिफिकेशन')}</span>
          </Link>
        </div>

        {/* Profile & Contact Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8">
          <div className="flex items-center gap-4 mb-6">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={customerData?.name || user?.displayName || 'Profile'}
                className="w-16 h-16 rounded-full object-cover border border-gray-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                <UserIcon className="w-8 h-8" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-gray-900 font-plus-jakarta truncate">
                {customerData?.name || user?.displayName || 'My Profile'}
              </h1>
              <p className="text-sm font-mono text-blue-600 mt-0.5">
                {customerData?.userNumber || 'Loading...'}
              </p>
              {(user?.email || customerData?.email) && (
                <p className="text-xs text-gray-500 flex items-center gap-1 mt-1 truncate">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  {user?.email || customerData?.email}
                </p>
              )}
            </div>
          </div>

          {!savedPhoneDigits && (
            <div className="mb-5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <strong>Contact Number Required:</strong> Job booking या worker call updates के लिए अपना 10-digit Mobile Number नीचे सेव करें।
            </div>
          )}

          {error && (
            <div className="mb-5 p-4 bg-red-50 text-red-700 rounded-xl text-sm flex items-start gap-2 border border-red-100">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          {saveMessage && (
            <div className="mb-5 p-4 bg-emerald-50 text-emerald-800 rounded-xl text-sm flex items-start gap-2 border border-emerald-200">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
              <p>{saveMessage}</p>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="आपका पूरा नाम"
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
                  <Phone className="w-3.5 h-3.5 text-gray-500" />
                  Mobile Number (10-Digit)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-sm font-medium text-gray-500">+91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phoneInput}
                    onChange={(e) =>
                      setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="98XXXXXXXX"
                    className="w-full pl-12 pr-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
                  District (ज़िला)
                </label>
                <select
                  value={districtInput}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {districtList.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
                  Block / Tehsil (ब्लॉक)
                </label>
                <select
                  value={blockInput}
                  onChange={(e) => setBlockInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {blockList.length === 0 ? (
                    <option value="">All Blocks</option>
                  ) : (
                    blockList.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1">
                Village / Ward / Street Address
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={localityInput}
                  onChange={(e) => setLocalityInput(e.target.value)}
                  placeholder="गाँव / मोहल्ला / नजदीकी पहचान"
                  className="w-full pl-10 pr-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Profile Details
            </button>
          </form>
        </div>

        {/* Worker Section */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 md:p-8">
            <div className="flex items-center gap-3 mb-2">
              <Briefcase className="w-6 h-6 text-blue-600" />
              <h2 className="text-xl font-bold text-gray-900 font-plus-jakarta">
                Professional / Work with Instantatoz
              </h2>
            </div>
            <p className="text-gray-600 mb-6 text-sm">अपनी सेवाएँ देकर Instantatoz पर Worker बनें</p>

            <button
              onClick={handleWorkerNavigation}
              className="w-full flex items-center justify-between p-4 bg-blue-50 hover:bg-blue-100 border border-blue-100 rounded-xl transition-colors group"
            >
              <div className="text-left">
                <p className="font-semibold text-blue-700">
                  {workerData
                    ? ['ACTIVE', 'APPROVED', 'VERIFIED'].includes(workerData.verificationStatus)
                      ? 'Open Worker Dashboard (Jobs & Duty)'
                      : 'View Worker Application Status'
                    : 'Learn More / Become a Worker'}
                </p>
                {workerData && (
                  <p className="text-xs text-blue-600 mt-1 font-mono">
                    ID: {workerData.workerNumber} • Status: {workerData.verificationStatus}
                  </p>
                )}
              </div>
              <ChevronRight className="w-5 h-5 text-blue-500 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </div>

        {/* Settings & Website Info Links (separated cleanly from App UI) */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="p-6 md:p-8">
            <h2 className="text-xl font-bold text-gray-900 font-plus-jakarta mb-4">
              {t('Info, Help & Legal', 'जानकारी, सहायता और नियम')}
            </h2>

            <div className="space-y-2">
              <button
                onClick={() => window.dispatchEvent(new Event('instantatoz:open-permissions'))}
                className="w-full flex items-center justify-between p-3.5 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors group"
              >
                <span className="font-semibold text-sm text-emerald-800">
                  {t('App Permissions (Location, Camera, Alerts)', 'ऐप अनुमतियाँ जाँचें (Location, Camera, Notification)')}
                </span>
                <ChevronRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => router.push('/download-app')}
                className="w-full flex items-center justify-between p-3.5 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors group"
              >
                <span className="font-semibold text-sm text-blue-700">
                  {t('Install Instantatoz App (PWA Guide)', 'फोन में Instantatoz ऐप जोड़ें (PWA)')}
                </span>
                <ChevronRight className="w-4 h-4 text-blue-500 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => router.push('/how-it-works')}
                className="w-full flex items-center justify-between p-3.5 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors group"
              >
                <span className="font-medium text-sm text-gray-700">
                  {t('How Instantatoz Works & FAQ', 'Instantatoz कैसे काम करता है और सवाल-जवाब')}
                </span>
                <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => router.push('/terms-and-conditions')}
                className="w-full flex items-center justify-between p-3.5 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors group"
              >
                <span className="font-medium text-sm text-gray-700">Terms &amp; Conditions</span>
                <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => router.push('/privacy-policy')}
                className="w-full flex items-center justify-between p-3.5 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors group"
              >
                <span className="font-medium text-sm text-gray-700">Privacy Policy</span>
                <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => router.push('/settings/account/delete')}
                className="w-full flex items-center justify-between p-3.5 bg-red-50 hover:bg-red-100 rounded-xl transition-colors group mt-4"
              >
                <span className="font-medium text-sm text-red-700">Account Settings / Delete Account</span>
                <ChevronRight className="w-4 h-4 text-red-500 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>
        </div>

        {/* Logout */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-red-600 hover:text-red-700 font-medium transition-colors p-2 -ml-2 rounded-lg hover:bg-red-50"
          >
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
