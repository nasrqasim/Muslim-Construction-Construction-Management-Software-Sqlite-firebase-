'use client';

import React, { useEffect, useState } from 'react';
import { Truck, UserCheck, Route, Fuel, Layers, Wrench, Plus, Wallet } from 'lucide-react';
import { formatDateDisplay, formatPKR, todayISO } from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';

interface FleetAndOpsProps {
  mode: 'vehicles' | 'drivers' | 'trips' | 'diesel' | 'materials';
  onDataChanged?: () => void;
}

export default function FleetAndOpsModule({ mode, onDataChanged }: FleetAndOpsProps) {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [owners, setOwners] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [trips, setTrips] = useState<any[]>([]);
  const [diesel, setDiesel] = useState<{ records: any[]; summary: any }>({ records: [], summary: {} });
  const [materials, setMaterials] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [maintenance, setMaintenance] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Forms
  const [vForm, setVForm] = useState({
    registrationNo: '',
    vehicleType: 'Dumper',
    ownership: 'Own',
    ownerId: '',
    assignedDriverId: '',
    capacityTons: '60',
    defaultHireRate: '0',
  });
  const [maintForm, setMaintForm] = useState({
    date: todayISO(),
    vehicleId: '',
    category: 'Repair',
    description: '',
    amount: '',
    paymentMode: 'Cash',
    supplierId: '',
  });
  const [dForm, setDForm] = useState({
    name: '',
    cnic: '',
    phone: '',
    address: '',
    monthlySalary: '0',
    perTripRate: '0',
  });
  const [driverPayForm, setDriverPayForm] = useState({
    driverId: '',
    amount: '',
    date: todayISO(),
    paymentMethod: 'Cash',
    remarks: '',
  });
  const [dieselForm, setDieselForm] = useState({
    date: todayISO(),
    recordType: 'Purchase',
    supplierId: '',
    vehicleId: '',
    litres: '',
    rate: '',
    amountPaid: '',
    paymentMethod: 'Cash',
    remarks: '',
  });
  const [matForm, setMatForm] = useState({
    date: todayISO(),
    materialId: '',
    movementType: 'Purchase',
    quantity: '',
    rate: '',
    amountPaid: '',
    paymentMethod: 'Cash',
    supplierId: '',
    projectId: '',
    remarks: '',
  });

  const load = async () => {
    setErr('');
    try {
      const master = await erpFetch<any>('/api/parties?type=all');
      setVehicles(master.data.vehicles || []);
      setOwners(master.data.vehicleOwners || []);
      setSuppliers(master.data.suppliers || []);
      setProjects(master.data.projects || []);

      if (mode === 'vehicles') {
        const mRes = await erpFetch<any>('/api/operations?type=vehicle_maintenance');
        setMaintenance(mRes.data.records || []);
        setDrivers(master.data.drivers || []);
      } else if (mode === 'drivers') {
        const dRes = await erpFetch<any>('/api/parties?type=drivers');
        setDrivers(dRes.data.drivers || []);
      } else if (mode === 'trips') {
        const tRes = await erpFetch<any>('/api/roznamcha');
        setTrips(tRes.data.entries || []);
      } else if (mode === 'diesel') {
        const dRes = await erpFetch<any>('/api/operations?type=diesel');
        setDiesel(dRes.data);
      } else if (mode === 'materials') {
        const [mRes, mvRes] = await Promise.all([
          erpFetch<any>('/api/parties?type=materials'),
          erpFetch<any>('/api/operations?type=material_movements'),
        ]);
        setMaterials(mRes.data.materials || []);
        setMovements(mvRes.data.movements || []);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load data');
    }
  };

  useEffect(() => {
    load();
  }, [mode]);

  const notify = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(''), 4000);
    onDataChanged?.();
  };

  if (mode === 'vehicles') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <Truck className="w-6 h-6 text-gold-500" /> Vehicles & Dumper Fleet
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}
        {err && <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2.5 rounded-xl">{err}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Add Vehicle */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/parties', {
                method: 'POST',
                body: { entityType: 'vehicle', ...vForm },
                entityType: 'vehicle',
              });
              setVForm({ registrationNo: '', vehicleType: 'Dumper', ownership: 'Own', ownerId: '', assignedDriverId: '', capacityTons: '60', defaultHireRate: '0' });
              notify('Vehicle added to fleet!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
          >
            <div className="font-bold text-sm text-navy-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-gold-500" /> Register Dumper / Vehicle
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="Reg No (e.g. 537)" value={vForm.registrationNo} onChange={(e) => setVForm({ ...vForm, registrationNo: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <select value={vForm.ownership} onChange={(e) => setVForm({ ...vForm, ownership: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option value="Own">Own Dumper</option>
                <option value="Rented">Rented Dumper</option>
              </select>
              {vForm.ownership === 'Rented' && (
                <select value={vForm.ownerId} onChange={(e) => setVForm({ ...vForm, ownerId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                  <option value="">Select Vehicle Owner</option>
                  {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              )}
              <select value={vForm.assignedDriverId} onChange={(e) => setVForm({ ...vForm, assignedDriverId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option value="">Assign Driver</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <input type="number" placeholder="Capacity (Tons)" value={vForm.capacityTons} onChange={(e) => setVForm({ ...vForm, capacityTons: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              {vForm.ownership === 'Rented' && (
                <input type="number" placeholder="Default Hire/Trip (Rs.)" value={vForm.defaultHireRate} onChange={(e) => setVForm({ ...vForm, defaultHireRate: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              )}
            </div>
            <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Vehicle</button>
          </form>

          {/* Maintenance & Repair */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/operations', {
                method: 'POST',
                body: { opType: 'vehicle_maintenance', ...maintForm },
                entityType: 'vehicle_maintenance',
              });
              setMaintForm({ date: todayISO(), vehicleId: '', category: 'Repair', description: '', amount: '', paymentMode: 'Cash', supplierId: '' });
              notify('Vehicle maintenance expense recorded!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
          >
            <div className="font-bold text-sm text-navy-900 flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-gold-500" /> Record Maintenance / Repair
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input type="date" value={maintForm.date} onChange={(e) => setMaintForm({ ...maintForm, date: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <select required value={maintForm.vehicleId} onChange={(e) => setMaintForm({ ...maintForm, vehicleId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option value="">Select Vehicle *</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration_no}</option>)}
              </select>
              <select value={maintForm.category} onChange={(e) => setMaintForm({ ...maintForm, category: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option>Repair</option><option>Tyres</option><option>Oil Change</option><option>Spare Parts</option><option>Service</option>
              </select>
              <input type="number" required placeholder="Amount (Rs.) *" value={maintForm.amount} onChange={(e) => setMaintForm({ ...maintForm, amount: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input required placeholder="Work description *" value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} className="col-span-2 px-3 py-2 text-xs border rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-gold-500 text-navy-950 text-xs font-bold rounded-xl">Save Repair Expense</button>
          </form>
        </div>

        {/* Fleet Profit Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Fleet List & Vehicle-Wise Profit ({vehicles.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">Vehicle</th>
                  <th className="px-3 py-2.5">Ownership / Owner</th>
                  <th className="px-3 py-2.5">Driver</th>
                  <th className="px-3 py-2.5 text-right">Trips</th>
                  <th className="px-3 py-2.5 text-right">Base Income</th>
                  <th className="px-3 py-2.5 text-right">Maintenance</th>
                  <th className="px-3 py-2.5 text-right">Vehicle Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2.5 font-extrabold text-navy-900">{v.registration_no} <span className="text-slate-400 font-normal">({v.capacity_tons}T)</span></td>
                    <td className="px-3 py-2.5">{v.ownership} {v.owner_name ? `• ${v.owner_name}` : ''}</td>
                    <td className="px-3 py-2.5">{v.driver_name || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-bold">{v.tripCount}</td>
                    <td className="px-3 py-2.5 text-right">{formatPKR(v.baseIncome)}</td>
                    <td className="px-3 py-2.5 text-right text-red-600">{formatPKR(v.maintenanceCost)}</td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-emerald-700">{formatPKR(v.vehicleProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {maintenance.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Recent Maintenance & Repairs</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                  <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Vehicle</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Description</th><th className="px-3 py-2 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y">
                  {maintenance.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2">{formatDateDisplay(m.date)}</td>
                      <td className="px-3 py-2 font-bold">{m.vehicle_no}</td>
                      <td className="px-3 py-2">{m.category}</td>
                      <td className="px-3 py-2">{m.description}</td>
                      <td className="px-3 py-2 text-right font-bold text-red-600">{formatPKR(m.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'drivers') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <UserCheck className="w-6 h-6 text-gold-500" /> Drivers & Driver Ledgers
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/parties', { method: 'POST', body: { entityType: 'driver', ...dForm }, entityType: 'driver' });
              setDForm({ name: '', cnic: '', phone: '', address: '', monthlySalary: '0', perTripRate: '0' });
              notify('Driver registered!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
          >
            <div className="font-bold text-sm text-navy-900">Add Driver (No Opening Balance)</div>
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="Driver Name (e.g. Iqbal) *" value={dForm.name} onChange={(e) => setDForm({ ...dForm, name: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input placeholder="CNIC" value={dForm.cnic} onChange={(e) => setDForm({ ...dForm, cnic: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input placeholder="Contact Phone" value={dForm.phone} onChange={(e) => setDForm({ ...dForm, phone: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" placeholder="Monthly Salary (Rs.)" value={dForm.monthlySalary} onChange={(e) => setDForm({ ...dForm, monthlySalary: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" placeholder="Per-Trip Wage (Rs.)" value={dForm.perTripRate} onChange={(e) => setDForm({ ...dForm, perTripRate: e.target.value })} className="col-span-2 px-3 py-2 text-xs border rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Driver</button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const drv = drivers.find((d) => d.id === driverPayForm.driverId);
              if (!drv) return;
              await erpFetch('/api/payments', {
                method: 'POST',
                body: {
                  partyType: 'Driver',
                  partyId: drv.id,
                  partyName: drv.name,
                  partyPhone: drv.phone,
                  ...driverPayForm,
                },
                entityType: 'driver_payout',
              });
              setDriverPayForm({ driverId: '', amount: '', date: todayISO(), paymentMethod: 'Cash', remarks: '' });
              notify('Driver payment/advance recorded!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
          >
            <div className="font-bold text-sm text-navy-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-600" /> Pay Driver Salary / Advance
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select required value={driverPayForm.driverId} onChange={(e) => setDriverPayForm({ ...driverPayForm, driverId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option value="">Select Driver *</option>
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <input type="number" required placeholder="Amount (Rs.) *" value={driverPayForm.amount} onChange={(e) => setDriverPayForm({ ...driverPayForm, amount: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="date" value={driverPayForm.date} onChange={(e) => setDriverPayForm({ ...driverPayForm, date: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input placeholder="Remarks" value={driverPayForm.remarks} onChange={(e) => setDriverPayForm({ ...driverPayForm, remarks: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl">Pay Driver</button>
          </form>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">Driver</th><th className="px-3 py-2.5">Vehicle</th><th className="px-3 py-2.5 text-right">Trips</th>
                  <th className="px-3 py-2.5 text-right">Earned</th><th className="px-3 py-2.5 text-right">Paid</th>
                  <th className="px-3 py-2.5 text-right">Due</th><th className="px-3 py-2.5 text-right">Advance</th><th className="px-3 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2.5 font-bold text-navy-900">{d.name}<div className="text-[10px] text-slate-400">{d.phone} {d.cnic && `• ${d.cnic}`}</div></td>
                    <td className="px-3 py-2.5">{d.assignedVehicleNo || '—'}</td>
                    <td className="px-3 py-2.5 text-right">{d.tripCount}</td>
                    <td className="px-3 py-2.5 text-right">{formatPKR(d.totalEarned)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-700">{formatPKR(d.totalPaid)}</td>
                    <td className="px-3 py-2.5 text-right text-red-600 font-bold">{formatPKR(d.dueAmount)}</td>
                    <td className="px-3 py-2.5 text-right text-amber-700 font-bold">{formatPKR(d.advanceAmount)}</td>
                    <td className="px-3 py-2.5 text-center"><span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-[10px]">{d.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'trips') {
    return (
      <div className="space-y-5">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <Route className="w-6 h-6 text-gold-500" /> Trips Register ({trips.length})
        </h1>
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">Trip / Receipt</th><th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Vehicle / Driver</th><th className="px-3 py-2.5">Route / Project</th>
                  <th className="px-3 py-2.5">Material</th><th className="px-3 py-2.5 text-right">Base Income</th>
                  <th className="px-3 py-2.5 text-right">Expenses</th><th className="px-3 py-2.5 text-right">Net Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2.5 font-bold text-navy-900">{t.trip_number}<div className="text-[10px] text-slate-500">{t.receipt_no}</div></td>
                    <td className="px-3 py-2.5">{formatDateDisplay(t.date)}</td>
                    <td className="px-3 py-2.5">{t.vehicle_no} • {t.driver_name}</td>
                    <td className="px-3 py-2.5">{t.loading_location || '—'} → {t.unloading_location || '—'}<div className="text-[10px] text-slate-400">{t.project_name}</div></td>
                    <td className="px-3 py-2.5">{t.material_name} ({t.quantity_tons}T)</td>
                    <td className="px-3 py-2.5 text-right">{formatPKR(t.base_trip_amount)}</td>
                    <td className="px-3 py-2.5 text-right text-amber-700">{formatPKR(t.total_expenses)}</td>
                    <td className="px-3 py-2.5 text-right font-extrabold text-navy-900">{formatPKR(t.receipt_net_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'diesel') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <Fuel className="w-6 h-6 text-gold-500" /> Diesel Stock, Purchases & Issuance
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white p-4 rounded-2xl border"><div className="text-xs text-slate-500">Purchased</div><div className="text-xl font-black text-navy-900">{diesel.summary?.purchasedLitres || 0} L</div></div>
          <div className="bg-white p-4 rounded-2xl border"><div className="text-xs text-slate-500">Issued to Vehicles</div><div className="text-xl font-black text-amber-700">{diesel.summary?.issuedLitres || 0} L</div></div>
          <div className="bg-white p-4 rounded-2xl border border-emerald-200"><div className="text-xs text-emerald-700">Available Stock</div><div className="text-xl font-black text-emerald-700">{diesel.summary?.stockLitres || 0} L</div></div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await erpFetch('/api/operations', { method: 'POST', body: { opType: 'diesel', ...dieselForm }, entityType: 'diesel' });
            setDieselForm({ date: todayISO(), recordType: 'Purchase', supplierId: '', vehicleId: '', litres: '', rate: '', amountPaid: '', paymentMethod: 'Cash', remarks: '' });
            notify('Diesel record saved!');
            load();
          }}
          className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5"
        >
          <select value={dieselForm.recordType} onChange={(e) => setDieselForm({ ...dieselForm, recordType: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold">
            <option value="Purchase">Diesel Purchase</option>
            <option value="Issue">Issue to Vehicle</option>
          </select>
          <input type="date" value={dieselForm.date} onChange={(e) => setDieselForm({ ...dieselForm, date: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          {dieselForm.recordType === 'Purchase' ? (
            <select value={dieselForm.supplierId} onChange={(e) => setDieselForm({ ...dieselForm, supplierId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
              <option value="">Select Supplier</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          ) : (
            <select value={dieselForm.vehicleId} onChange={(e) => setDieselForm({ ...dieselForm, vehicleId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
              <option value="">Select Vehicle</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration_no}</option>)}
            </select>
          )}
          <input type="number" step="any" required placeholder="Litres *" value={dieselForm.litres} onChange={(e) => setDieselForm({ ...dieselForm, litres: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input type="number" step="any" required placeholder="Rate (Rs./L) *" value={dieselForm.rate} onChange={(e) => setDieselForm({ ...dieselForm, rate: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <select value={dieselForm.paymentMethod} onChange={(e) => setDieselForm({ ...dieselForm, paymentMethod: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
            <option value="Cash">Cash</option><option value="Credit">Credit</option><option value="Bank">Bank</option>
          </select>
          <input placeholder="Remarks" value={dieselForm.remarks} onChange={(e) => setDieselForm({ ...dieselForm, remarks: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Diesel Entry</button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2.5">Date</th><th className="px-3 py-2.5">Type</th><th className="px-3 py-2.5">Supplier / Vehicle</th><th className="px-3 py-2.5 text-right">Litres</th><th className="px-3 py-2.5 text-right">Rate</th><th className="px-3 py-2.5 text-right">Total</th><th className="px-3 py-2.5">Remarks</th></tr>
              </thead>
              <tbody className="divide-y">
                {(diesel.records || []).map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2">{formatDateDisplay(r.date)}</td>
                    <td className="px-3 py-2 font-bold">{r.record_type}</td>
                    <td className="px-3 py-2">{r.supplier_name || r.vehicle_no || '—'}</td>
                    <td className="px-3 py-2 text-right font-bold">{r.litres} L</td>
                    <td className="px-3 py-2 text-right">{formatPKR(r.rate)}</td>
                    <td className="px-3 py-2 text-right font-bold">{formatPKR(r.total_amount)}</td>
                    <td className="px-3 py-2 text-slate-500">{r.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Materials Module
  return (
    <div className="space-y-6">
      <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
        <Layers className="w-6 h-6 text-gold-500" /> Materials Inventory & Stock Movements
      </h1>
      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {materials.map((m) => (
          <div key={m.id} className="bg-white p-3.5 rounded-2xl border border-slate-200">
            <div className="text-xs font-bold text-navy-900 truncate">{m.name}</div>
            <div className="text-lg font-black text-emerald-700 mt-1">{m.stockQty} <span className="text-[10px] font-normal text-slate-500">{m.unit}</span></div>
            <div className="text-[10px] text-slate-400">In: {m.purchasedQty} | Out: {m.outQty}</div>
          </div>
        ))}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await erpFetch('/api/operations', { method: 'POST', body: { opType: 'material_movement', ...matForm }, entityType: 'material_movement' });
          setMatForm({ date: todayISO(), materialId: '', movementType: 'Purchase', quantity: '', rate: '', amountPaid: '', paymentMethod: 'Cash', supplierId: '', projectId: '', remarks: '' });
          notify('Material movement recorded!');
          load();
        }}
        className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5"
      >
        <select required value={matForm.materialId} onChange={(e) => setMatForm({ ...matForm, materialId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
          <option value="">Select Material *</option>
          {materials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}
        </select>
        <select value={matForm.movementType} onChange={(e) => setMatForm({ ...matForm, movementType: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold">
          <option value="Purchase">Purchase (Stock In)</option>
          <option value="Sale">Direct Sale (Stock Out)</option>
          <option value="ProjectUse">Issue to Road Project</option>
          <option value="FactoryUse">Issue to Block Factory</option>
        </select>
        <input type="number" step="any" required placeholder="Quantity *" value={matForm.quantity} onChange={(e) => setMatForm({ ...matForm, quantity: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
        <input type="number" step="any" required placeholder="Rate (Rs.) *" value={matForm.rate} onChange={(e) => setMatForm({ ...matForm, rate: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
        <select value={matForm.supplierId} onChange={(e) => setMatForm({ ...matForm, supplierId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
          <option value="">Supplier (if Purchase)</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={matForm.projectId} onChange={(e) => setMatForm({ ...matForm, projectId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
          <option value="">Project (if ProjectUse)</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={matForm.paymentMethod} onChange={(e) => setMatForm({ ...matForm, paymentMethod: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
          <option value="Cash">Cash</option><option value="Credit">Credit</option><option value="Bank">Bank</option>
        </select>
        <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Movement</button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
              <tr><th className="px-3 py-2.5">Date</th><th className="px-3 py-2.5">Material</th><th className="px-3 py-2.5">Type</th><th className="px-3 py-2.5 text-right">Qty</th><th className="px-3 py-2.5 text-right">Total</th><th className="px-3 py-2.5">Party / Project</th></tr>
            </thead>
            <tbody className="divide-y">
              {movements.map((mv) => (
                <tr key={mv.id}>
                  <td className="px-3 py-2">{formatDateDisplay(mv.date)}</td>
                  <td className="px-3 py-2 font-bold">{mv.material_name}</td>
                  <td className="px-3 py-2">{mv.movement_type}</td>
                  <td className="px-3 py-2 text-right font-bold">{mv.quantity} {mv.material_unit}</td>
                  <td className="px-3 py-2 text-right font-bold">{formatPKR(mv.total_amount)}</td>
                  <td className="px-3 py-2 text-slate-500">{mv.supplier_name || mv.project_name || mv.customer_name || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
