'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Camera,
  MapPin,
  Briefcase,
  User,
  Loader2,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Smartphone,
  Award,
  FileText,
  PhoneCall,
  Mail,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { LocationUtils } from '@/lib/locations';
import {
  serviceCategories,
  isCategoryDocBlocked,
  WORKER_COMMON_INPERSON_DOCS,
  getCategoryVerificationDocs,
} from '@/config/site';
import { UTTARAKHAND_BLOCKS } from '@/lib/categories-client';
import { useLang, LangSwitchPill } from '@/components/providers/LanguageProvider';
import { syncWebPushIfGranted } from '@/lib/web-push';

interface CategoryChoice {
  name: string;
  nameHindi?: string;
  icon?: string;
  baseRate: number;
  district?: string | null;
  block?: string | null;
}

interface DynamicArea {
  name: string;
  district: string;
  state: string;
}

interface BlockOption {
  id: string;
  name: string;
  villageTehsilId?: string;
}

const DEFAULT_STATES = ['Uttarakhand', 'Himachal Pradesh', 'Uttar Pradesh', 'Delhi', 'Haryana'];

const UTTARKASHI_CANONICAL: Record<string, { name: string; villageTehsilId: string }> = {
  bhatwari: { name: 'Bhatwari', villageTehsilId: 'uttarkashi-283' },
  dunda: { name: 'Dunda', villageTehsilId: 'uttarkashi-281' },
  mori: { name: 'Mori', villageTehsilId: 'uttarkashi-279' },
  purola: { name: 'Purola', villageTehsilId: 'uttarkashi-278' },
  puraula: { name: 'Purola', villageTehsilId: 'uttarkashi-278' },
  chinyalisaur: { name: 'Chinyalisaur', villageTehsilId: 'uttarkashi-282' },
  chiniyalisaur: { name: 'Chinyalisaur', villageTehsilId: 'uttarkashi-282' },
  chinyalisour: { name: 'Chinyalisaur', villageTehsilId: 'uttarkashi-282' },
  barkot: { name: 'Barkot (Rajgarhi)', villageTehsilId: 'uttarkashi-280' },
  rajgarhi: { name: 'Barkot (Rajgarhi)', villageTehsilId: 'uttarkashi-280' },
};

function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  const trimmed =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  if (!/^[6-9]\d{9}$/.test(trimmed)) return null;
  return `+91${trimmed}`;
}

function compressImageInBrowser(
  file: File,
  maxDim = 640,
  quality = 0.8
): Promise<{ blob: Blob; previewDataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const previewDataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Image compression failed'));
              return;
            }
            resolve({ blob, previewDataUrl });
          },
          'image/jpeg',
          quality
        );
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const LOCATION_SCOPE = LocationUtils.getScope();
const UK_TEHSILS = LocationUtils.getTehsils();

export default function WorkerRegisterPage() {
  const router = useRouter();
  const { lang, t } = useLang();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState('');
  const [error, setError] = useState('');

  // Form fields (controlled so async prefill works reliably)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [phoneLocked, setPhoneLocked] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [experience, setExperience] = useState('1-3');
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [mobileKnowledgeAccepted, setMobileKnowledgeAccepted] = useState(false);

  // Live Selfie Camera state (selfie-only, zero document file uploads)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    workerNumber?: string;
    categories: string[];
  } | null>(null);

  // Dynamic categories & areas
  const [dynamicCategories, setDynamicCategories] = useState<CategoryChoice[]>([]);
  const [blockedCategoryNames, setBlockedCategoryNames] = useState<Set<string>>(new Set());
  const [serviceAreas, setServiceAreas] = useState<DynamicArea[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [hourlyRate, setHourlyRate] = useState('200');
  const [rateTouched, setRateTouched] = useState(false);

  // Location States
  const [selectedState, setSelectedState] = useState(LOCATION_SCOPE.stateName || 'Uttarakhand');
  const [selectedDistrict, setSelectedDistrict] = useState(LOCATION_SCOPE.districtName || 'Uttarkashi');
  const [selectedTehsil, setSelectedTehsil] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');
  const [customVillage, setCustomVillage] = useState('');

  useEffect(() => {
    Promise.all([
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'service_areas')),
    ])
      .then(([catsSnap, areasSnap]) => {
        const list: CategoryChoice[] = [];
        const blocked = new Set<string>();
        catsSnap.docs.forEach((d) => {
          const data = d.data();
          const name = String(data.name || '').trim();
          if (!name) return;
          if (isCategoryDocBlocked(data)) {
            blocked.add(name.toLowerCase());
            return;
          }
          list.push({
            name,
            nameHindi: data.nameHindi ? String(data.nameHindi).trim() : undefined,
            icon: data.icon ? String(data.icon).trim() : undefined,
            baseRate: typeof data.baseRate === 'number' && data.baseRate > 0 ? data.baseRate : 150,
            district: data.district ? String(data.district).trim() : null,
            block: data.block ? String(data.block).trim() : null,
          });
        });
        setBlockedCategoryNames(blocked);
        setDynamicCategories(list);

        const areaList = areasSnap.docs
          .map((d) => d.data())
          .filter((d) => d.active !== false)
          .map((d) => ({
            name: String(d.name || '').trim(),
            district: String(d.district || '').trim(),
            state: String(d.state || '').trim(),
          }))
          .filter((d) => d.name && d.district);
        setServiceAreas(areaList);
      })
      .catch(() => {});
  }, []);

  const availableStates = useMemo(() => {
    const set = new Set<string>(DEFAULT_STATES);
    serviceAreas.forEach((a) => {
      if (a.state) set.add(a.state);
    });
    return Array.from(set).sort();
  }, [serviceAreas]);

  const availableDistricts = useMemo(() => {
    const set = new Set<string>(
      selectedState.toLowerCase() === 'uttarakhand' ? Object.keys(UTTARAKHAND_BLOCKS) : []
    );
    serviceAreas.forEach((a) => {
      if (!a.state || a.state.toLowerCase() === selectedState.toLowerCase()) {
        set.add(a.district);
      }
    });
    return Array.from(set).sort();
  }, [selectedState, serviceAreas]);

  const blockOptions = useMemo<BlockOption[]>(() => {
    const isUttarkashi = selectedDistrict.trim().toLowerCase() === 'uttarkashi';
    const byKey = new Map<string, BlockOption>();

    const addOption = (rawName: string, rawId?: string) => {
      const clean = rawName.trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (isUttarkashi && UTTARKASHI_CANONICAL[lower]) {
        const canonical = UTTARKASHI_CANONICAL[lower];
        if (!byKey.has(canonical.name.toLowerCase())) {
          byKey.set(canonical.name.toLowerCase(), {
            id: canonical.villageTehsilId,
            name: canonical.name,
            villageTehsilId: canonical.villageTehsilId,
          });
        }
        return;
      }
      if (!byKey.has(lower)) {
        byKey.set(lower, { id: rawId || clean, name: clean });
      }
    };

    if (isUttarkashi) {
      UK_TEHSILS.forEach((tItem) => addOption(tItem.name, tItem.id));
    }
    (UTTARAKHAND_BLOCKS[selectedDistrict] || []).forEach((b) => addOption(b));
    serviceAreas.forEach((a) => {
      if (a.district.toLowerCase() === selectedDistrict.trim().toLowerCase()) {
        addOption(a.name);
      }
    });

    return Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedDistrict, serviceAreas]);

  const selectedBlockObj = useMemo(() => {
    return blockOptions.find((b) => b.id === selectedTehsil || b.name === selectedTehsil) || null;
  }, [blockOptions, selectedTehsil]);

  const selectedTehsilName = selectedBlockObj?.name || selectedTehsil;

  const villages = useMemo(() => {
    if (!selectedTehsil || selectedDistrict.trim().toLowerCase() !== 'uttarkashi') return [];
    const tehsilId = selectedBlockObj?.villageTehsilId || selectedTehsil;
    return LocationUtils.getVillagesForTehsil(tehsilId);
  }, [selectedTehsil, selectedDistrict, selectedBlockObj]);

  const availableCategories = useMemo(() => {
    const map = new Map<string, CategoryChoice>();
    serviceCategories.forEach((c) => {
      if (blockedCategoryNames.has(c.name.toLowerCase())) return;
      map.set(c.name.toLowerCase(), {
        name: c.name,
        nameHindi: c.nameHindi,
        icon: c.icon,
        baseRate: c.baseRate || 200,
      });
    });
    dynamicCategories.forEach((c) => {
      if (blockedCategoryNames.has(c.name.toLowerCase())) return;
      if (c.district && selectedDistrict && c.district.toLowerCase() !== selectedDistrict.toLowerCase()) return;
      if (c.block && selectedTehsilName && !selectedTehsilName.toLowerCase().includes(c.block.toLowerCase())) return;
      const prev = map.get(c.name.toLowerCase());
      map.set(c.name.toLowerCase(), {
        name: c.name,
        nameHindi: c.nameHindi || prev?.nameHindi,
        icon: c.icon || prev?.icon || '🛠️',
        baseRate: c.baseRate || prev?.baseRate || 150,
        district: c.district ?? null,
        block: c.block ?? null,
      });
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [dynamicCategories, blockedCategoryNames, selectedDistrict, selectedTehsilName]);

  const effectiveSelectedCategories = useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    const add = (val: string) => {
      const clean = String(val || '').trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      merged.push(clean);
    };
    if (selectedCategory) add(selectedCategory);
    selectedCategories.forEach(add);
    return merged;
  }, [selectedCategory, selectedCategories]);

  const toggleWorkCategory = (cat: CategoryChoice) => {
    const name = cat.name;
    const isCurrentlySelected = effectiveSelectedCategories.some(
      (c) => c.toLowerCase() === name.toLowerCase()
    );

    if (!selectedCategory) {
      setSelectedCategory(name);
      setSelectedCategories([name]);
      if (!rateTouched || !hourlyRate) {
        setHourlyRate(String(cat.baseRate));
      }
      return;
    }

    if (selectedCategory.toLowerCase() === name.toLowerCase()) {
      // Keep primary category active if user clicks it, unless they have another selected to promote
      const others = selectedCategories.filter((c) => c.toLowerCase() !== name.toLowerCase());
      if (others.length > 0) {
        setSelectedCategory(others[0]);
        setSelectedCategories(others);
      }
      return;
    }

    if (isCurrentlySelected) {
      setSelectedCategories((prev) =>
        prev.filter((c) => c.toLowerCase() !== name.toLowerCase())
      );
    } else {
      setSelectedCategories((prev) => [...prev, name]);
    }
  };

  // Villages derive cleanly from `villages` useMemo above without resetting on re-render.

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.push('/login?redirect=/become-a-worker/register');
        return;
      }
      setUser(currentUser);

      try {
        const [workerDoc, userDoc] = await Promise.all([
          getDoc(doc(db, 'workers', currentUser.uid)),
          getDoc(doc(db, 'users', currentUser.uid)),
        ]);

        if (workerDoc.exists() && workerDoc.data()?.verificationStatus !== 'DELETED') {
          router.push('/become-a-worker/status');
          return;
        }

        const ud = userDoc.exists() ? userDoc.data() : {};
        setFullName(String(ud.name || currentUser.displayName || '').trim());
        const savedPhone = String(ud.phone || currentUser.phoneNumber || '').trim();
        setPhone(savedPhone);
        setPhoneLocked(Boolean(currentUser.phoneNumber));
        setEmail(String(ud.email || currentUser.email || '').trim());

        const savedAddr = typeof ud.address === 'object' ? ud.address : null;
        if (savedAddr?.state) setSelectedState(String(savedAddr.state));
        if (savedAddr?.district) setSelectedDistrict(String(savedAddr.district));
      } catch (err) {
        console.error('Error checking worker status:', err);
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [router]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  const openSelfieCamera = async () => {
    setError('');
    setCameraError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        t(
          'Live webcam preview is not supported in this browser. Please use the "Take Selfie (Front Camera)" button below.',
          'इस ब्राउज़र में लाइव कैमरा प्रिव्यू उपलब्ध नहीं है। कृपया नीचे दिए "फ़ोन कैमरा से सेल्फ़ी लें" बटन का उपयोग करें।'
        )
      );
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setCameraError(
        t(
          'Camera permission denied or camera not found. Use the "Phone Selfie Camera" button below.',
          'कैमरा अनुमति नहीं मिली। नीचे "फ़ोन कैमरा से सेल्फ़ी लें" बटन दबाएँ।'
        )
      );
    }
  };

  const captureLiveSelfie = () => {
    const video = videoRef.current;
    if (!video) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const scale = Math.min(1, 640 / Math.max(vw, vh));
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);
    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.85);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          setCompressedBlob(blob);
          setPhotoPreviewUrl(previewDataUrl);
          stopCamera();
        }
      },
      'image/jpeg',
      0.85
    );
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setProcessingPhoto(true);
    try {
      const { blob, previewDataUrl } = await compressImageInBrowser(file, 640, 0.8);
      setCompressedBlob(blob);
      setPhotoPreviewUrl(previewDataUrl);
    } catch {
      if (file.size <= 3.5 * 1024 * 1024) {
        setCompressedBlob(file);
        setPhotoPreviewUrl(URL.createObjectURL(file));
      } else {
        setError(
          t(
            'Could not process this image. Please choose a JPG or PNG photo under 4 MB.',
            'यह फोटो प्रोसेस नहीं हो पाई। कृपया 4 MB से छोटी JPG/PNG फोटो चुनें।'
          )
        );
      }
    } finally {
      setProcessingPhoto(false);
    }
  };

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;

    setError('');
    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setError(t('Please enter your full name.', 'कृपया अपना पूरा नाम लिखें।'));
      return;
    }

    const normalizedPhone = normalizeIndianPhone(phone);
    if (!normalizedPhone) {
      setError(
        t(
          'Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).',
          'कृपया सही 10-अंकीय मोबाइल नंबर दर्ज करें (उदा. 9876543210)।'
        )
      );
      return;
    }

    const finalVillageName =
      villages.length > 0 && selectedVillage && selectedVillage !== '__OTHER__'
        ? LocationUtils.getNames(selectedBlockObj?.villageTehsilId || selectedTehsil, selectedVillage)
            .villageName || selectedVillage
        : customVillage.trim();

    if (!selectedState.trim() || !selectedDistrict.trim() || !selectedTehsilName.trim() || !finalVillageName) {
      setError(
        t(
          'Please select State, District, Block / Tehsil and Village / Locality.',
          'कृपया राज्य, ज़िला, ब्लॉक / तहसील और गाँव / मोहल्ला भरें।'
        )
      );
      return;
    }

    const resolvedPrimaryCategory = selectedCategory || effectiveSelectedCategories[0] || '';
    if (!resolvedPrimaryCategory) {
      setError(t('Please select at least one work category.', 'कृपया कम से कम एक काम की श्रेणी चुनें।'));
      return;
    }

    if (!compressedBlob && !photoPreviewUrl) {
      setError(
        t(
          'Please capture your clear live Selfie photo (no document files needed here).',
          'कृपया अपनी साफ लाइव सेल्फ़ी लें (यहाँ कोई अन्य दस्तावेज़ अपलोड नहीं करना है)।'
        )
      );
      return;
    }

    if (!mobileKnowledgeAccepted) {
      setError(
        t(
          'Please confirm basic smartphone & app operation knowledge (Google Maps, OTP, Online toggle).',
          'कृपया पुष्टि करें कि आपको स्मार्टफ़ोन और ऐप (Google Maps, OTP, Online बटन) चलाने का बुनियादी ज्ञान है।'
        )
      );
      return;
    }

    if (!termsAccepted) {
      setError(
        t(
          'Please accept the Worker Terms & Conditions.',
          'कृपया Worker नियम व शर्तें स्वीकार करें।'
        )
      );
      return;
    }

    setSubmitting(true);

    try {
      const token = await user.getIdToken();
      let finalPhotoUrl = photoPreviewUrl;

      // Upload compressed photo if worker selected a new image file
      if (compressedBlob) {
        setSubmitStep(t('Uploading photo...', 'फोटो अपलोड हो रही है...'));
        try {
          const uploadFormData = new FormData();
          const uploadFile =
            compressedBlob instanceof File
              ? compressedBlob
              : new File([compressedBlob], `profile-${Date.now()}.jpg`, { type: 'image/jpeg' });
          uploadFormData.append('file', uploadFile);

          const uploadRes = await fetch('/api/upload', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: uploadFormData,
          });
          const rawText = await uploadRes.text();
          let uploadJson: any = {};
          try {
            uploadJson = JSON.parse(rawText);
          } catch {
            uploadJson = {};
          }
          if (uploadRes.ok && uploadJson?.url) {
            finalPhotoUrl = uploadJson.url;
          } else {
            console.warn('Cloud upload skipped, keeping lightweight Google/HTTP photo:', uploadJson?.error || uploadRes.status);
            if (finalPhotoUrl.startsWith('blob:') || finalPhotoUrl.startsWith('data:')) {
              finalPhotoUrl = user.photoURL || '';
            }
          }
        } catch (uploadErr) {
          console.warn('Upload error fallback used:', uploadErr);
          if (finalPhotoUrl.startsWith('blob:') || finalPhotoUrl.startsWith('data:')) {
            finalPhotoUrl = user.photoURL || '';
          }
        }
      }
      if (finalPhotoUrl && (finalPhotoUrl.startsWith('blob:') || finalPhotoUrl.startsWith('data:'))) {
        finalPhotoUrl = user.photoURL || '';
      }

      setSubmitStep(t('Saving Worker Profile...', 'Worker प्रोफ़ाइल सेव हो रहा है...'));

      const tehsilId = selectedBlockObj?.villageTehsilId || selectedTehsil || selectedTehsilName.trim();
      const locationData = {
        country: 'India',
        state: selectedState.trim(),
        stateId: selectedState.trim().toLowerCase().replace(/\s+/g, '-'),
        district: selectedDistrict.trim(),
        districtId: selectedDistrict.trim().toLowerCase().replace(/\s+/g, '-'),
        tehsil: selectedTehsilName.trim(),
        tehsilId,
        village: finalVillageName,
        villageId:
          selectedVillage && selectedVillage !== '__OTHER__' ? selectedVillage : finalVillageName,
      };

      const chosenWorkCategories = effectiveSelectedCategories.length > 0
        ? effectiveSelectedCategories
        : [resolvedPrimaryCategory];

      const res = await fetch('/api/mobile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'registerWorker',
          data: {
            fullName: cleanName,
            phone: normalizedPhone,
            email: email.trim(),
            profilePhotoUrl: finalPhotoUrl,
            category: resolvedPrimaryCategory,
            categories: chosenWorkCategories,
            skills: chosenWorkCategories,
            hourlyRate: Math.max(50, Math.min(5000, Number(hourlyRate) || 200)),
            experience: experience || '1-3',
            location: locationData,
          },
        }),
      });

      const resText = await res.text();
      let payload: any = {};
      try {
        payload = JSON.parse(resText);
      } catch {
        throw new Error('Server error while saving registration. Please try again.');
      }

      if (!res.ok || !payload.success) {
        throw new Error(payload.error || 'Could not complete registration.');
      }

      await syncWebPushIfGranted(user.uid);
      setSubmitting(false);
      setSubmitStep('');
      setSubmittedResult({
        workerNumber: payload?.result?.workerNumber || payload?.workerNumber || '',
        categories: chosenWorkCategories,
      });
    } catch (err: any) {
      console.error('Worker Register Error:', err);
      setError(
        err?.message ||
          t('An error occurred during registration. Please try again.', 'पंजीकरण में दिक्कत आई, कृपया दोबारा प्रयास करें।')
      );
      setSubmitting(false);
      setSubmitStep('');
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pt-20 pb-28 px-3 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/app?mode=worker"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('Back to App', 'ऐप पर वापस')}
          </Link>
          <LangSwitchPill compact />
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-emerald-50/70 p-5 sm:p-6 border-b border-emerald-100 space-y-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                {t('Worker Registration', 'कामगार पंजीकरण (Worker Form)')}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-gray-600">
                {t(
                  'Fill this simple form & take 1 live selfie — no document upload required online.',
                  'यह आसान फ़ॉर्म भरें और केवल 1 लाइव सेल्फ़ी लें — ऑनलाइन कोई दस्तावेज़ अपलोड नहीं करना है।'
                )}
              </p>
            </div>

            {/* Priority & App Knowledge Banner */}
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div className="bg-white/90 border border-emerald-200 rounded-xl p-3 flex items-start gap-2.5">
                <Award className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-xs text-gray-800 leading-snug">
                  <span className="font-bold text-emerald-800 block">
                    {t('Local Residents First Priority', 'स्थानीय लोगों को प्रथम वरीयता')}
                  </span>
                  {t(
                    'Priority verification and onboarding are given to local residents.',
                    'स्थानीय निवासियों को सत्यापन व काम में सबसे पहले वरीयता दी जाएगी।'
                  )}
                </p>
              </div>
              <div className="bg-white/90 border border-blue-200 rounded-xl p-3 flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p className="text-xs text-gray-800 leading-snug">
                  <span className="font-bold text-blue-800 block">
                    {t('Smartphone & App Knowledge Required', 'मोबाइल व ऐप ज्ञान आवश्यक')}
                  </span>
                  {t(
                    'Basic knowledge of using a smartphone, Google Maps & OTPs is required.',
                    'स्मार्टफ़ोन, Google Maps और OTP चलाने का बुनियादी ज्ञान होना आवश्यक है।'
                  )}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
            {error && (
              <div className="bg-red-50 text-red-700 border border-red-200 p-3.5 rounded-xl text-xs sm:text-sm flex items-start gap-2">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-500" />
                <p>{error}</p>
              </div>
            )}

            {/* Personal Details */}
            <div className="space-y-4">
              <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2 text-gray-900">
                <User className="w-5 h-5 text-emerald-600" />
                {t('Personal Details', 'व्यक्तिगत जानकारी')}
              </h2>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('Full Name *', 'पूरा नाम *')}
                </label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('e.g. Ramesh Kumar', 'जैसे: रमेश कुमार')}
                  className="block w-full rounded-xl border border-gray-300 shadow-xs focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 text-sm p-2.5"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('Mobile Number (10-digit) *', 'मोबाइल नंबर (10 अंक) *')}
                </label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  readOnly={phoneLocked}
                  className={`block w-full rounded-xl border border-gray-300 shadow-xs focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 text-sm p-2.5 ${
                    phoneLocked ? 'bg-gray-50' : 'bg-white'
                  }`}
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  {t('Customers & Admin will call you on this number.', 'ग्राहक और Admin इसी नंबर पर कॉल करेंगे।')}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('Email / Gmail (Optional)', 'ईमेल / Gmail (वैकल्पिक)')}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="block w-full rounded-xl border border-gray-300 shadow-xs focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 text-sm p-2.5"
                />
              </div>
            </div>

            <hr className="border-gray-100" />

            {/* Location Details */}
            <div className="space-y-4">
              <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2 text-gray-900">
                <MapPin className="w-5 h-5 text-emerald-600" />
                {t('Work Area (District & Block)', 'कार्य क्षेत्र (ज़िला व ब्लॉक / तहसील)')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('State *', 'राज्य *')}
                  </label>
                  <select
                    required
                    value={selectedState}
                    onChange={(e) => {
                      setSelectedState(e.target.value);
                      setSelectedDistrict('');
                      setSelectedTehsil('');
                      setSelectedVillage('');
                      setCustomVillage('');
                    }}
                    className="block w-full rounded-xl border border-gray-300 shadow-xs focus:border-emerald-600 text-sm p-2.5 bg-white"
                  >
                    {availableStates.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('District *', 'ज़िला *')}
                  </label>
                  {availableDistricts.length > 0 ? (
                    <select
                      required
                      value={selectedDistrict}
                      onChange={(e) => {
                        setSelectedDistrict(e.target.value);
                        setSelectedTehsil('');
                        setSelectedVillage('');
                        setCustomVillage('');
                      }}
                      className="block w-full rounded-xl border border-gray-300 shadow-xs focus:border-emerald-600 text-sm p-2.5 bg-white"
                    >
                      <option value="">{t('Select District', 'ज़िला चुनें')}</option>
                      {availableDistricts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      type="text"
                      value={selectedDistrict}
                      onChange={(e) => setSelectedDistrict(e.target.value)}
                      placeholder={t('Enter District', 'ज़िले का नाम लिखें')}
                      className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('Block / Tehsil *', 'ब्लॉक / तहसील *')}
                  </label>
                  {blockOptions.length > 0 ? (
                    <select
                      required
                      disabled={!selectedDistrict}
                      value={selectedTehsil}
                      onChange={(e) => {
                        setSelectedTehsil(e.target.value);
                        setSelectedVillage('');
                        setCustomVillage('');
                      }}
                      className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5 bg-white disabled:bg-gray-50"
                    >
                      <option value="">{t('Select Block / Tehsil', 'ब्लॉक / तहसील चुनें')}</option>
                      {blockOptions.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      disabled={!selectedDistrict}
                      type="text"
                      value={selectedTehsil}
                      onChange={(e) => {
                        setSelectedTehsil(e.target.value);
                        setSelectedVillage('');
                        setCustomVillage('');
                      }}
                      placeholder={t('Enter Block / Tehsil', 'ब्लॉक / तहसील लिखें')}
                      className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5 disabled:bg-gray-50"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('Village / Ward / Locality *', 'गाँव / मोहल्ला / वार्ड *')}
                  </label>
                  {villages.length > 0 ? (
                    <div className="space-y-2">
                      <select
                        required
                        disabled={!selectedTehsil}
                        value={selectedVillage}
                        onChange={(e) => setSelectedVillage(e.target.value)}
                        className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5 bg-white disabled:bg-gray-50"
                      >
                        <option value="">{t('Select Village / Locality', 'गाँव / मोहल्ला चुनें')}</option>
                        {villages.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                        <option value="__OTHER__">{t('Other (Type manually)', 'अन्य (खुद नाम लिखें)')}</option>
                      </select>
                      {selectedVillage === '__OTHER__' && (
                        <input
                          required
                          type="text"
                          value={customVillage}
                          onChange={(e) => setCustomVillage(e.target.value)}
                          placeholder={t('Type Village / Locality name', 'गाँव / जगह का नाम लिखें')}
                          className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5"
                        />
                      )}
                    </div>
                  ) : (
                    <input
                      required
                      disabled={!selectedTehsil}
                      type="text"
                      value={customVillage}
                      onChange={(e) => setCustomVillage(e.target.value)}
                      placeholder={
                        selectedTehsil
                          ? t('e.g. Joshiyara / Ward 5', 'जैसे: जोशियाड़ा / वार्ड 5')
                          : t('Select Block first', 'पहले ब्लॉक चुनें')
                      }
                      className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5 disabled:bg-gray-50"
                    />
                  )}
                </div>
              </div>
            </div>

            <hr className="border-gray-100" />

            {/* Work Details */}
            <div className="space-y-4">
              <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2 text-gray-900">
                <Briefcase className="w-5 h-5 text-emerald-600" />
                {t('Work Category & Rate', 'काम की श्रेणी व रेट')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('Primary Work Category *', 'मुख्य काम की श्रेणी *')}
                  </label>
                  <select
                    required
                    value={selectedCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCategory(val);
                      setSelectedCategories((prev) =>
                        prev.some((c) => c.toLowerCase() === val.toLowerCase()) ? prev : [val, ...prev]
                      );
                      const matched = availableCategories.find((c) => c.name === val);
                      if (matched && (!rateTouched || !hourlyRate)) {
                        setHourlyRate(String(matched.baseRate));
                      }
                    }}
                    className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5 bg-white"
                  >
                    <option value="" disabled>
                      {t('Select Category', 'मुख्य श्रेणी चुनें')}
                    </option>
                    {availableCategories.map((cat) => (
                      <option key={cat.name} value={cat.name}>
                        {cat.icon || '🛠️'} {lang === 'hi' && cat.nameHindi ? `${cat.nameHindi} (${cat.name})` : cat.name} (₹{cat.baseRate}/hr)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('Hourly Rate (₹/hr) *', 'प्रति घंटा रेट (₹/hr) *')}
                  </label>
                  <input
                    required
                    type="number"
                    min={50}
                    max={5000}
                    value={hourlyRate}
                    onChange={(e) => {
                      setRateTouched(true);
                      setHourlyRate(e.target.value);
                    }}
                    placeholder="200"
                    className="block w-full rounded-xl border border-gray-300 shadow-xs text-sm p-2.5"
                  />
                </div>
              </div>

              {/* Multi-Select Work Categories (replaces manual free-text skills) */}
              <div className="bg-emerald-50/50 border border-emerald-200/80 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-sm font-bold text-gray-900">
                      {t(
                        'All Work Categories You Can Do (Multi-Select)',
                        'आप जो भी काम कर सकते हैं वे सभी चुनें (1 से ज़्यादा चुन सकते हैं)'
                      )}
                    </label>
                    <p className="text-xs text-gray-600 mt-0.5">
                      {t(
                        'No need to type skills manually — tap the work categories below. Whenever a customer posts a job in any selected category, it will appear in your dashboard & alerts.',
                        'अब Skill हाथ से लिखने की ज़रूरत नहीं — नीचे दिए काम चुनें। इनमें से किसी भी श्रेणी का काम पोस्ट होने पर आपको तुरंत नोटिफिकेशन व डैशबोर्ड में काम दिखेगा।'
                      )}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-xs font-bold text-emerald-700 shrink-0">
                    {effectiveSelectedCategories.length}{' '}
                    {t('Selected', 'चयनित')}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {availableCategories.map((cat) => {
                    const isPrimary = selectedCategory.toLowerCase() === cat.name.toLowerCase();
                    const isChecked = effectiveSelectedCategories.some(
                      (c) => c.toLowerCase() === cat.name.toLowerCase()
                    );
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => toggleWorkCategory(cat)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all ${
                          isChecked
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                        }`}
                      >
                        <span>{cat.icon || '🛠️'}</span>
                        <span>{lang === 'hi' && cat.nameHindi ? cat.nameHindi : cat.name}</span>
                        {isPrimary && (
                          <span className="ml-0.5 px-1.5 py-0.2 rounded bg-white/25 text-[10px] font-bold">
                            {t('Main', 'मुख्य')}
                          </span>
                        )}
                        {isChecked && !isPrimary && (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('Experience *', 'अनुभव *')}
                </label>
                <select
                  required
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  className="block w-full sm:w-1/2 rounded-xl border border-gray-300 shadow-xs text-sm p-2.5 bg-white"
                >
                  <option value="0-1">0–1 {t('Years', 'साल')}</option>
                  <option value="1-3">1–3 {t('Years', 'साल')}</option>
                  <option value="3-5">3–5 {t('Years', 'साल')}</option>
                  <option value="5+">5+ {t('Years', 'साल')}</option>
                </select>
              </div>

              {effectiveSelectedCategories.length > 0 && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-blue-900 font-bold text-xs sm:text-sm">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      {t(
                        'Documents to Bring In-Person (No Online Upload Needed Now)',
                        'वेरिफ़िकेशन पर बुलाए जाने पर साथ लाने वाले दस्तावेज़ (अभी अपलोड नहीं करने हैं)'
                      )}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-gray-700">
                    {effectiveSelectedCategories.map((catName) => {
                      const docInfo = getCategoryVerificationDocs(catName);
                      return (
                        <li key={catName} className="bg-white/80 border border-blue-100 rounded-lg px-3 py-2">
                          <span className="font-bold text-gray-900">{catName}:</span>{' '}
                          <span>{lang === 'hi' ? docInfo.hi : docInfo.en}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            <hr className="border-gray-100" />

            {/* Live Selfie Only (Zero Document Upload) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2 text-gray-900">
                  <Camera className="w-5 h-5 text-emerald-600" />
                  {t('Live Selfie Photo * (Only Photo Needed)', 'लाइव सेल्फ़ी फोटो * (केवल 1 सेल्फ़ी)')}
                </h2>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {t('No ID Upload Online', 'डॉक्यूमेंट अपलोड नहीं')}
                </span>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                {t(
                  'Only 1 clear face Selfie is needed here — do not upload Aadhaar or certificates online. Original documents will be checked in person when called.',
                  'ऑनलाइन केवल आपकी 1 साफ लाइव सेल्फ़ी लगेगी — आधार या अन्य कागज़ यहाँ अपलोड नहीं करने हैं। बुलावे पर दस्तावेज़ साथ लेकर आएँ।'
                )}
              </p>

              {cameraError && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {cameraError}
                </p>
              )}

              {cameraOpen ? (
                <div className="bg-slate-900 rounded-2xl p-4 space-y-3 text-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-56 h-56 mx-auto rounded-2xl object-cover bg-black border-2 border-emerald-400 scale-x-[-1]"
                  />
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={captureLiveSelfie}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      {t('Capture Selfie Now', 'सेल्फ़ी खींचें')}
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-4 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t('Cancel', 'बंद करें')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  {photoPreviewUrl ? (
                    <img
                      src={photoPreviewUrl}
                      alt="Selfie preview"
                      className="w-24 h-24 rounded-2xl object-cover border-2 border-emerald-400 shadow-xs"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-2xl bg-emerald-50/70 border-2 border-dashed border-emerald-300 flex flex-col items-center justify-center text-emerald-700 text-[11px] font-medium p-2 text-center">
                      <Camera className="w-7 h-7 mb-1" />
                      {t('Selfie', 'सेल्फ़ी')}
                    </div>
                  )}

                  <div className="flex-1 min-w-[210px] flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={openSelfieCamera}
                      disabled={processingPhoto}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      {photoPreviewUrl
                        ? t('Retake Live Selfie', 'दुबारा लाइव सेल्फ़ी लें')
                        : t('Open Selfie Camera', 'लाइव सेल्फ़ी कैमरा खोलें')}
                    </button>

                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold cursor-pointer transition-colors">
                      {processingPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      <span>
                        {t('Phone Front Camera', 'फ़ोन कैमरा से सेल्फ़ी')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-amber-50 p-4 rounded-xl border border-amber-200/70 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-900 space-y-1">
                <p className="font-semibold">
                  {t('In-Person Document Verification Next Step', 'आगे सत्यापन की प्रक्रिया')}
                </p>
                <p className="leading-relaxed">
                  {t(
                    'After you submit, our team will contact you via Call, Email, or WhatsApp with the date, time & location. Bring your original Govt ID & category documents then.',
                    'आवेदन के बाद आपको Call, Email या WhatsApp द्वारा समय और स्थान बताया जाएगा — उस समय संबंधित मूल दस्तावेज़ साथ लेकर आएँ।'
                  )}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mobileKnowledgeAccepted}
                  onChange={(e) => setMobileKnowledgeAccepted(e.target.checked)}
                  className="mt-1 shrink-0 w-4 h-4 text-emerald-600 border-gray-300 rounded focus:ring-emerald-500"
                />
                <span className="text-xs sm:text-sm text-gray-700 leading-relaxed font-medium">
                  {t(
                    'I know how to operate a smartphone & mobile app (Google Maps, OTP, Online/Offline button & notifications), and I understand local residents receive priority verification.',
                    'मुझे स्मार्टफ़ोन और ऐप (Google Maps, OTP, Online/Offline बटन व नोटिफ़िकेशन) चलाने का बुनियादी ज्ञान है, और मुझे ज्ञात है कि स्थानीय निवासियों को वरीयता दी जाएगी।'
                  )}
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-1 shrink-0 w-4 h-4 text-emerald-600 border-gray-300 rounded focus:ring-emerald-500"
                />
                <span className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                  {t('I agree to the', 'मैं सहमत हूँ:')}{' '}
                  <a href="/worker-terms" target="_blank" className="text-blue-600 hover:underline font-medium">
                    Instantatoz Worker Terms &amp; Conditions
                  </a>
                  {' '}&amp;{' '}
                  <a href="/worker-verification-policy" target="_blank" className="text-blue-600 hover:underline font-medium">
                    Verification Policy
                  </a>
                  .{' '}
                  {t(
                    'My location will be used to match nearby jobs when I switch Online.',
                    'Online रहने पर नज़दीकी काम दिखाने के लिए मेरी लोकेशन उपयोग होगी।'
                  )}
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting || processingPhoto}
              className="w-full flex justify-center items-center py-3.5 px-4 rounded-xl shadow-sm text-sm sm:text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  {submitStep || t('Submitting Application...', 'आवेदन जमा हो रहा है...')}
                </>
              ) : (
                t('Submit Worker Application', 'Worker आवेदन जमा करें')
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Post-Submit Call / Email / WhatsApp + In-Person Document Popup Modal */}
      {submittedResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-emerald-200 p-6 sm:p-7 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h2 className="font-jakarta text-xl sm:text-2xl font-bold text-gray-900">
                {t('Application Submitted Successfully!', 'आपका आवेदन सफलतापूर्वक जमा हो गया!')}
              </h2>
              {submittedResult.workerNumber && (
                <p className="inline-block px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono font-bold text-emerald-800">
                  Worker ID: {submittedResult.workerNumber}
                </p>
              )}
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 space-y-2">
              <p className="text-sm font-bold text-blue-950 flex flex-wrap items-center gap-2">
                <PhoneCall className="w-4 h-4 text-blue-600" />
                <Mail className="w-4 h-4 text-blue-600" />
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <span>
                  {t('You Will Be Invited via Call, Email or WhatsApp', 'Call, Email या WhatsApp से बुलावा आएगा')}
                </span>
              </p>
              <p className="text-xs sm:text-sm text-blue-900 leading-relaxed">
                {t(
                  'Our verification team will contact you via Call, Email, or WhatsApp and inform you of the exact Date, Time & Verification Location. Local residents receive first priority.',
                  'हमारी टीम द्वारा आपको Call, Email या WhatsApp के माध्यम से संपर्क करके सत्यापन के लिए समय (Date/Time) और स्थान (Location) बताया जाएगा। स्थानीय लोगों को पहले वरीयता दी जाएगी।'
                )}
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
              <p className="text-xs sm:text-sm font-bold text-amber-950 flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {t(
                    'Important: Please Bring Related Documents in Person!',
                    'ज़रूरी निर्देश: बुलाए जाने पर संबंधित दस्तावेज़ साथ लेकर आएँ!'
                  )}
                </span>
              </p>
              <p className="text-xs text-amber-900 leading-relaxed">
                {t(
                  'Since we do not collect document uploads online (only your selfie was captured), please bring Original + 1 Photocopy of these documents when invited:',
                  'चूँकि हमने ऑनलाइन कोई दस्तावेज़ अपलोड नहीं लिया है (केवल सेल्फ़ी ली गई है), इसलिए सत्यापन के दिन नीचे दिए गए मूल दस्तावेज़ व 1 फोटोकॉपी साथ अवश्य लाएँ:'
                )}
              </p>

              <div className="space-y-1.5 text-xs text-gray-800">
                <p className="font-semibold text-gray-900">
                  {t('Mandatory Basic Documents:', 'सभी के लिए अनिवार्य दस्तावेज़:')}
                </p>
                <ul className="list-disc pl-4 space-y-1 text-gray-700">
                  {WORKER_COMMON_INPERSON_DOCS.map((item) => (
                    <li key={item.en}>{lang === 'hi' ? item.hi : item.en}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5 text-xs text-gray-800 pt-1 border-t border-amber-200/70">
                <p className="font-semibold text-gray-900">
                  {t('Documents for Your Selected Category:', 'आपकी चुनी गई श्रेणी के अनुसार दस्तावेज़:')}
                </p>
                <ul className="space-y-1.5">
                  {submittedResult.categories.map((catName) => {
                    const docInfo = getCategoryVerificationDocs(catName);
                    return (
                      <li key={catName} className="bg-white rounded-lg p-2 border border-amber-100">
                        <span className="font-bold text-gray-900">{catName}:</span>{' '}
                        <span>{lang === 'hi' ? docInfo.hi : docInfo.en}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            <button
              type="button"
              onClick={() => router.push('/become-a-worker/status')}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base shadow-sm cursor-pointer transition-colors"
            >
              {t('Understood · View My Application Status →', 'ठीक है · मेरा आवेदन स्टेटस देखें →')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
