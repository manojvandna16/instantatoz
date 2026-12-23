'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { getFirebaseDb } from '@/lib/firebase';
import { MapPin, ChevronRight, Users, HardHat, Briefcase, TrendingUp, Tag } from 'lucide-react';

interface RawDoc {
  id: string;
  [key: string]: any;
}

const APPROVED_STATUSES = ['ACTIVE', 'APPROVED', 'VERIFIED'];

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function extractLocationFields(data: any): { state: string; district: string; block: string } {
  const state =
    cleanStr(data.registeredLocation?.state) ||
    cleanStr(data.address?.state) ||
    cleanStr(data.location?.state) ||
    'Uttarakhand';

  const district =
    cleanStr(data.registeredLocation?.district) ||
    cleanStr(data.address?.district) ||
    cleanStr(data.location?.district) ||
    'Unknown';

  const block =
    cleanStr(data.registeredLocation?.tehsil) ||
    cleanStr(data.registeredLocation?.block) ||
    cleanStr(data.address?.tehsil) ||
    cleanStr(data.address?.block) ||
    cleanStr(data.location?.tehsil) ||
    cleanStr(data.location?.block) ||
    'Unspecified';

  return { state, district, block };
}

export default function LocationAnalyticsPage() {
  const [users, setUsers] = useState<RawDoc[]>([]);
  const [workers, setWorkers] = useState<RawDoc[]>([]);
  const [jobs, setJobs] = useState<RawDoc[]>([]);
  const [serviceAreas, setServiceAreas] = useState<RawDoc[]>([]);

  const [selectedState, setSelectedState] = useState('ALL');
  const [selectedDistrict, setSelectedDistrict] = useState('ALL');
  const [selectedBlock, setSelectedBlock] = useState('ALL');

  useEffect(() => {
    const db = getFirebaseDb();
    Promise.all([
      getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(300))),
      getDocs(query(collection(db, 'workers'), orderBy('createdAt', 'desc'), limit(300))),
      getDocs(query(collection(db, 'jobs'), orderBy('createdAt', 'desc'), limit(300))),
      getDocs(query(collection(db, 'service_areas'), limit(200))),
    ])
      .then(([uSnap, wSnap, jSnap, aSnap]) => {
        setUsers(uSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setWorkers(wSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setJobs(jSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setServiceAreas(aSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      })
      .catch(() => {});
  }, []);

  const { allStates, allDistricts, allBlocks } = useMemo(() => {
    const states = new Set<string>(['Uttarakhand']);
    const districts = new Set<string>();
    const blocks = new Set<string>();

    const collect = (loc: { state: string; district: string; block: string }) => {
      if (loc.state) states.add(loc.state);
      if (selectedState !== 'ALL' && loc.state.toLowerCase() !== selectedState.toLowerCase()) return;
      if (loc.district && loc.district !== 'Unknown') districts.add(loc.district);
      if (selectedDistrict !== 'ALL' && loc.district.toLowerCase() !== selectedDistrict.toLowerCase()) return;
      if (loc.block && loc.block !== 'Unspecified') blocks.add(loc.block);
    };

    serviceAreas.forEach((a) => {
      const s = cleanStr(a.state) || 'Uttarakhand';
      const d = cleanStr(a.district);
      const b = cleanStr(a.name);
      if (s) states.add(s);
      if (selectedState === 'ALL' || s.toLowerCase() === selectedState.toLowerCase()) {
        if (d) districts.add(d);
        if (selectedDistrict === 'ALL' || d.toLowerCase() === selectedDistrict.toLowerCase()) {
          if (b) blocks.add(b);
        }
      }
    });

    users.forEach((u) => collect(extractLocationFields(u)));
    workers.forEach((w) => collect(extractLocationFields(w)));
    jobs.forEach((j) => collect(extractLocationFields(j)));

    return {
      allStates: Array.from(states).sort(),
      allDistricts: Array.from(districts).sort(),
      allBlocks: Array.from(blocks).sort(),
    };
  }, [users, workers, jobs, serviceAreas, selectedState, selectedDistrict]);

  const matchesScope = (data: any) => {
    const loc = extractLocationFields(data);
    if (selectedState !== 'ALL' && loc.state.toLowerCase() !== selectedState.toLowerCase()) return false;
    if (selectedDistrict !== 'ALL' && loc.district.toLowerCase() !== selectedDistrict.toLowerCase()) return false;
    if (selectedBlock !== 'ALL' && loc.block.toLowerCase() !== selectedBlock.toLowerCase()) return false;
    return true;
  };

  const scopedUsers = useMemo(() => users.filter(matchesScope), [users, selectedState, selectedDistrict, selectedBlock]);
  const scopedWorkers = useMemo(() => workers.filter(matchesScope), [workers, selectedState, selectedDistrict, selectedBlock]);
  const scopedJobs = useMemo(() => jobs.filter(matchesScope), [jobs, selectedState, selectedDistrict, selectedBlock]);

  const activeJobsCount = scopedJobs.filter((j) => !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(j.status)).length;
  const completedJobsCount = scopedJobs.filter((j) => j.status === 'COMPLETED').length;

  // District Breakdown
  const districtRows = useMemo(() => {
    const map: Record<
      string,
      { users: number; workers: number; verified: number; online: number; active: number; completed: number }
    > = {};
    const ensure = (d: string) => {
      if (!map[d]) map[d] = { users: 0, workers: 0, verified: 0, online: 0, active: 0, completed: 0 };
      return map[d];
    };

    allDistricts.forEach((d) => ensure(d));

    users.forEach((u) => {
      const loc = extractLocationFields(u);
      if (selectedState !== 'ALL' && loc.state.toLowerCase() !== selectedState.toLowerCase()) return;
      ensure(loc.district).users++;
    });
    workers.forEach((w) => {
      const loc = extractLocationFields(w);
      if (selectedState !== 'ALL' && loc.state.toLowerCase() !== selectedState.toLowerCase()) return;
      const row = ensure(loc.district);
      row.workers++;
      if (APPROVED_STATUSES.includes(w.verificationStatus)) row.verified++;
      if (w.isOnline === true || ['ONLINE', 'AVAILABLE'].includes(w.status)) row.online++;
    });
    jobs.forEach((j) => {
      const loc = extractLocationFields(j);
      if (selectedState !== 'ALL' && loc.state.toLowerCase() !== selectedState.toLowerCase()) return;
      const row = ensure(loc.district);
      if (!['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(j.status)) row.active++;
      if (j.status === 'COMPLETED') row.completed++;
    });

    return Object.entries(map)
      .filter(([d]) => selectedDistrict === 'ALL' || d.toLowerCase() === selectedDistrict.toLowerCase())
      .sort(([a], [b]) => a.localeCompare(b));
  }, [allDistricts, users, workers, jobs, selectedState, selectedDistrict]);

  // Block / Tehsil Breakdown
  const blockRows = useMemo(() => {
    const map: Record<
      string,
      { district: string; block: string; users: number; workers: number; verified: number; online: number; active: number; completed: number }
    > = {};
    const ensure = (district: string, block: string) => {
      const key = `${district}::${block}`;
      if (!map[key]) map[key] = { district, block, users: 0, workers: 0, verified: 0, online: 0, active: 0, completed: 0 };
      return map[key];
    };

    serviceAreas.forEach((a) => {
      const s = cleanStr(a.state) || 'Uttarakhand';
      const d = cleanStr(a.district) || 'Unknown';
      const b = cleanStr(a.name);
      if (!b) return;
      if (selectedState !== 'ALL' && s.toLowerCase() !== selectedState.toLowerCase()) return;
      if (selectedDistrict !== 'ALL' && d.toLowerCase() !== selectedDistrict.toLowerCase()) return;
      if (selectedBlock !== 'ALL' && b.toLowerCase() !== selectedBlock.toLowerCase()) return;
      ensure(d, b);
    });

    scopedUsers.forEach((u) => {
      const loc = extractLocationFields(u);
      ensure(loc.district, loc.block).users++;
    });
    scopedWorkers.forEach((w) => {
      const loc = extractLocationFields(w);
      const row = ensure(loc.district, loc.block);
      row.workers++;
      if (APPROVED_STATUSES.includes(w.verificationStatus)) row.verified++;
      if (w.isOnline === true || ['ONLINE', 'AVAILABLE'].includes(w.status)) row.online++;
    });
    scopedJobs.forEach((j) => {
      const loc = extractLocationFields(j);
      const row = ensure(loc.district, loc.block);
      if (!['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(j.status)) row.active++;
      if (j.status === 'COMPLETED') row.completed++;
    });

    return Object.values(map).sort((a, b) => a.district.localeCompare(b.district) || a.block.localeCompare(b.block));
  }, [serviceAreas, scopedUsers, scopedWorkers, scopedJobs, selectedState, selectedDistrict, selectedBlock]);

  // Category Breakdown within selected District / Block
  const categoryRows = useMemo(() => {
    const map: Record<string, { workers: number; verified: number; online: number; activeJobs: number; completedJobs: number }> = {};
    const ensure = (cat: string) => {
      if (!map[cat]) map[cat] = { workers: 0, verified: 0, online: 0, activeJobs: 0, completedJobs: 0 };
      return map[cat];
    };

    scopedWorkers.forEach((w) => {
      const cat = cleanStr(w.category) || 'Uncategorized';
      const row = ensure(cat);
      row.workers++;
      if (APPROVED_STATUSES.includes(w.verificationStatus)) row.verified++;
      if (w.isOnline === true || ['ONLINE', 'AVAILABLE'].includes(w.status)) row.online++;
    });
    scopedJobs.forEach((j) => {
      const cat = cleanStr(j.category) || 'Uncategorized';
      const row = ensure(cat);
      if (!['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(j.status)) row.activeJobs++;
      if (j.status === 'COMPLETED') row.completedJobs++;
    });

    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [scopedWorkers, scopedJobs]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-white">District, Block & Category Analytics</h1>
        <div className="flex items-center gap-2 text-sm text-gray-400 mt-1 flex-wrap">
          <MapPin className="w-4 h-4 text-blue-400" />
          <span>India</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-blue-400">{selectedState === 'ALL' ? 'All States' : selectedState}</span>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-white">{selectedDistrict === 'ALL' ? 'All Districts' : selectedDistrict}</span>
          {selectedBlock !== 'ALL' && (
            <>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-emerald-400">{selectedBlock}</span>
            </>
          )}
        </div>
      </div>

      {/* Region selector */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 flex flex-wrap gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">State</label>
          <select
            value={selectedState}
            onChange={(e) => {
              setSelectedState(e.target.value);
              setSelectedDistrict('ALL');
              setSelectedBlock('ALL');
            }}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="ALL">All States</option>
            {allStates.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">District</label>
          <select
            value={selectedDistrict}
            onChange={(e) => {
              setSelectedDistrict(e.target.value);
              setSelectedBlock('ALL');
            }}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="ALL">All Districts</option>
            {allDistricts.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">Block / Tehsil</label>
          <select
            value={selectedBlock}
            onChange={(e) => setSelectedBlock(e.target.value)}
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="ALL">All Blocks</option>
            {allBlocks.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Users className="w-4 h-4 text-blue-400" />
            <p className="text-xs text-gray-400">Users</p>
          </div>
          <p className="text-2xl font-bold text-blue-400">{scopedUsers.length}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <HardHat className="w-4 h-4 text-purple-400" />
            <p className="text-xs text-gray-400">Workers</p>
          </div>
          <p className="text-2xl font-bold text-purple-400">{scopedWorkers.length}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Briefcase className="w-4 h-4 text-green-400" />
            <p className="text-xs text-gray-400">Active Jobs</p>
          </div>
          <p className="text-2xl font-bold text-green-400">{activeJobsCount}</p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-amber-400" />
            <p className="text-xs text-gray-400">Completed Jobs</p>
          </div>
          <p className="text-2xl font-bold text-amber-400">{completedJobsCount}</p>
        </div>
      </div>

      {/* District breakdown table */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-800">
          <h2 className="text-sm font-semibold text-white">District Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['District', 'Users', 'Workers', 'Verified', 'Online', 'Active Jobs', 'Completed', 'Status'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {districtRows.map(([district, stats]) => {
                const supplyDemand = stats.online === 0 && stats.active > 0 ? 'shortage' : stats.online > stats.active * 2 ? 'surplus' : 'balanced';
                return (
                  <tr
                    key={district}
                    onClick={() => {
                      setSelectedDistrict(district === selectedDistrict ? 'ALL' : district);
                      setSelectedBlock('ALL');
                    }}
                    className="hover:bg-gray-800/30 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 font-medium text-white">{district}</td>
                    <td className="px-4 py-3 text-blue-400">{stats.users}</td>
                    <td className="px-4 py-3 text-purple-400">{stats.workers}</td>
                    <td className="px-4 py-3 text-green-400">{stats.verified}</td>
                    <td className="px-4 py-3 text-emerald-400">{stats.online}</td>
                    <td className="px-4 py-3 text-amber-400">{stats.active}</td>
                    <td className="px-4 py-3 text-gray-300">{stats.completed}</td>
                    <td className="px-4 py-3">
                      <span
                        className={{
                          shortage: 'bg-red-500/20 text-red-400 text-xs px-2 py-0.5 rounded-full',
                          surplus: 'bg-green-500/20 text-green-400 text-xs px-2 py-0.5 rounded-full',
                          balanced: 'bg-blue-500/20 text-blue-400 text-xs px-2 py-0.5 rounded-full',
                        }[supplyDemand]}
                      >
                        {supplyDemand === 'shortage' ? '⚠ Shortage' : supplyDemand === 'surplus' ? '✓ Surplus' : '~ Balanced'}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {districtRows.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-500">No district data yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Block / Tehsil breakdown table */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-800">
          <h2 className="text-sm font-semibold text-white">
            Block / Tehsil Breakdown {selectedDistrict !== 'ALL' ? `— ${selectedDistrict}` : ''}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['Block / Tehsil', 'District', 'Users', 'Workers', 'Verified', 'Online', 'Active Jobs', 'Completed'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {blockRows.map((row) => (
                <tr key={`${row.district}-${row.block}`} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium text-white">{row.block}</td>
                  <td className="px-4 py-3 text-gray-400">{row.district}</td>
                  <td className="px-4 py-3 text-blue-400">{row.users}</td>
                  <td className="px-4 py-3 text-purple-400">{row.workers}</td>
                  <td className="px-4 py-3 text-green-400">{row.verified}</td>
                  <td className="px-4 py-3 text-emerald-400">{row.online}</td>
                  <td className="px-4 py-3 text-amber-400">{row.active}</td>
                  <td className="px-4 py-3 text-gray-300">{row.completed}</td>
                </tr>
              ))}
              {blockRows.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-gray-500">No block/tehsil data in selected filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category breakdown in scope */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-800 flex items-center gap-2">
          <Tag className="w-4 h-4 text-blue-400" />
          <h2 className="text-sm font-semibold text-white">
            Category Supply & Demand {selectedBlock !== 'ALL' ? `— ${selectedBlock}` : selectedDistrict !== 'ALL' ? `— ${selectedDistrict}` : ''}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {['Category', 'Workers', 'Verified', 'Online', 'Active Jobs', 'Completed Jobs'].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {categoryRows.map(([category, stats]) => (
                <tr key={category} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-4 py-3 font-medium text-white">{category}</td>
                  <td className="px-4 py-3 text-purple-400">{stats.workers}</td>
                  <td className="px-4 py-3 text-green-400">{stats.verified}</td>
                  <td className="px-4 py-3 text-emerald-400">{stats.online}</td>
                  <td className="px-4 py-3 text-amber-400">{stats.activeJobs}</td>
                  <td className="px-4 py-3 text-gray-300">{stats.completedJobs}</td>
                </tr>
              ))}
              {categoryRows.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-gray-500">No category activity in this location yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
