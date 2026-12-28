'use client';

import React, { useEffect, useState } from 'react';
import { HardHat, Boxes, Building2, KeyRound, Plus, Wallet } from 'lucide-react';
import { formatDateDisplay, formatPKR, todayISO } from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';

interface Props {
  mode: 'projects' | 'blocks' | 'suppliers' | 'vehicle-owners';
  onDataChanged?: () => void;
}

export default function ProjectsBlocksPartiesModule({ mode, onDataChanged }: Props) {
  const [projects, setProjects] = useState<any[]>([]);
  const [blocks, setBlocks] = useState<{ productions: any[]; sales: any[]; inventory: any[] }>({
    productions: [],
    sales: [],
    inventory: [],
  });
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [owners, setOwners] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const [pForm, setPForm] = useState({ name: '', clientName: '', location: 'Winder', roadLengthKm: '', contractAmount: '', startDate: todayISO() });
  const [bpForm, setBpForm] = useState({ date: todayISO(), blockType: '6-inch Solid', quantityProduced: '', rawMaterialCost: '', labourCost: '', electricityCost: '', otherCost: '0', paymentMethod: 'Cash' });
  const [bsForm, setBsForm] = useState({ date: todayISO(), blockType: '6-inch Solid', quantity: '', ratePerBlock: '', deliveryCharges: '0', customerType: 'Walk-in', customerId: '', customerName: '', customerPhone: '', paymentMethod: 'Cash', amountReceived: '' });
  const [supForm, setSupForm] = useState({ name: '', phone: '', category: 'Diesel', address: '' });
  const [ownForm, setOwnForm] = useState({ name: '', phone: '', cnic: '', address: '' });
  const [payoutForm, setPayoutForm] = useState({ partyId: '', amount: '', date: todayISO(), paymentMethod: 'Cash', remarks: '' });

  const load = async () => {
    if (mode === 'projects') {
      const res = await erpFetch<any>('/api/parties?type=projects');
      setProjects(res.data.projects || []);
    } else if (mode === 'blocks') {
      const [bRes, cRes] = await Promise.all([
        erpFetch<any>('/api/operations?type=blocks'),
        erpFetch<any>('/api/customers'),
      ]);
      setBlocks(bRes.data);
      setCustomers(cRes.data.customers || []);
    } else if (mode === 'suppliers') {
      const res = await erpFetch<any>('/api/parties?type=suppliers');
      setSuppliers(res.data.suppliers || []);
    } else if (mode === 'vehicle-owners') {
      const res = await erpFetch<any>('/api/parties?type=vehicle_owners');
      setOwners(res.data.vehicleOwners || []);
    }
  };

  useEffect(() => {
    load();
  }, [mode]);

  const notify = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(''), 4000);
    onDataChanged?.();
  };

  if (mode === 'projects') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <HardHat className="w-6 h-6 text-gold-500" /> Road Construction Projects & P&L
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await erpFetch('/api/parties', { method: 'POST', body: { entityType: 'project', ...pForm }, entityType: 'project' });
            setPForm({ name: '', clientName: '', location: 'Winder', roadLengthKm: '', contractAmount: '', startDate: todayISO() });
            notify('Road project created!');
            load();
          }}
          className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-2.5"
        >
          <input required placeholder="Project Name *" value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input required placeholder="Client / Dept *" value={pForm.clientName} onChange={(e) => setPForm({ ...pForm, clientName: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input placeholder="Location" value={pForm.location} onChange={(e) => setPForm({ ...pForm, location: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input type="number" step="any" placeholder="Road Length (KM)" value={pForm.roadLengthKm} onChange={(e) => setPForm({ ...pForm, roadLengthKm: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input type="number" step="any" placeholder="Contract Amount (Rs.)" value={pForm.contractAmount} onChange={(e) => setPForm({ ...pForm, contractAmount: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1"><Plus className="w-4 h-4 text-gold-400" /> Add Road Project</button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">Project</th><th className="px-3 py-2.5">Client</th><th className="px-3 py-2.5 text-right">Length</th>
                  <th className="px-3 py-2.5 text-right">Contract</th><th className="px-3 py-2.5 text-right">Revenue</th>
                  <th className="px-3 py-2.5 text-right">Costs</th><th className="px-3 py-2.5 text-right">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2.5 font-bold text-navy-900">{p.name}<div className="text-[10px] text-slate-400">{p.location} • {p.tripCount} trips</div></td>
                    <td className="px-3 py-2.5">{p.client_name}</td>
                    <td className="px-3 py-2.5 text-right">{p.road_length_km} KM</td>
                    <td className="px-3 py-2.5 text-right">{formatPKR(p.contract_amount)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 font-bold">{formatPKR(p.totalRevenue)}</td>
                    <td className="px-3 py-2.5 text-right text-red-600">{formatPKR(p.totalCost)}</td>
                    <td className="px-3 py-2.5 text-right font-black text-navy-900">{formatPKR(p.netProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'blocks') {
    const saleNet =
      Number(bsForm.quantity || 0) * Number(bsForm.ratePerBlock || 0) +
      Number(bsForm.deliveryCharges || 0);
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <Boxes className="w-6 h-6 text-gold-500" /> Block Factory — Production, Inventory & Sales
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

        {/* Live Block Stock Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {blocks.inventory.map((inv) => (
            <div key={inv.blockType} className="bg-white p-3.5 rounded-2xl border border-slate-200">
              <div className="text-xs font-bold text-navy-900">{inv.blockType}</div>
              <div className="text-xl font-black text-emerald-700 mt-1">{inv.stock.toLocaleString()} <span className="text-[10px] text-slate-400">in stock</span></div>
              <div className="text-[10px] text-slate-500">Prod: {inv.produced} | Sold: {inv.sold}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Production Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/operations', { method: 'POST', body: { opType: 'block_production', ...bpForm }, entityType: 'block_production' });
              setBpForm({ date: todayISO(), blockType: '6-inch Solid', quantityProduced: '', rawMaterialCost: '', labourCost: '', electricityCost: '', otherCost: '0', paymentMethod: 'Cash' });
              notify('Block production batch recorded!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
          >
            <div className="font-bold text-sm text-navy-900">Record Block Production</div>
            <div className="grid grid-cols-2 gap-2.5">
              <input type="date" value={bpForm.date} onChange={(e) => setBpForm({ ...bpForm, date: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <select value={bpForm.blockType} onChange={(e) => setBpForm({ ...bpForm, blockType: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option>6-inch Solid</option><option>8-inch Solid</option><option>Hollow Block</option><option>Paver / Tuff Tile</option>
              </select>
              <input type="number" required placeholder="Quantity Produced *" value={bpForm.quantityProduced} onChange={(e) => setBpForm({ ...bpForm, quantityProduced: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" placeholder="Raw Material Cost (Rs.)" value={bpForm.rawMaterialCost} onChange={(e) => setBpForm({ ...bpForm, rawMaterialCost: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" placeholder="Labour Cost (Rs.)" value={bpForm.labourCost} onChange={(e) => setBpForm({ ...bpForm, labourCost: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" placeholder="Electricity Cost (Rs.)" value={bpForm.electricityCost} onChange={(e) => setBpForm({ ...bpForm, electricityCost: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Production</button>
          </form>

          {/* Block Sales Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/operations', { method: 'POST', body: { opType: 'block_sale', ...bsForm }, entityType: 'block_sale' });
              setBsForm({ date: todayISO(), blockType: '6-inch Solid', quantity: '', ratePerBlock: '', deliveryCharges: '0', customerType: 'Walk-in', customerId: '', customerName: '', customerPhone: '', paymentMethod: 'Cash', amountReceived: '' });
              notify('Block sale invoice recorded!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
          >
            <div className="font-bold text-sm text-navy-900">Record Block Sale (Net: {formatPKR(saleNet)})</div>
            <div className="grid grid-cols-2 gap-2.5">
              <select value={bsForm.blockType} onChange={(e) => setBsForm({ ...bsForm, blockType: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option>6-inch Solid</option><option>8-inch Solid</option><option>Hollow Block</option><option>Paver / Tuff Tile</option>
              </select>
              <input type="number" required placeholder="Quantity *" value={bsForm.quantity} onChange={(e) => setBsForm({ ...bsForm, quantity: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" required placeholder="Rate per Block (Rs.) *" value={bsForm.ratePerBlock} onChange={(e) => setBsForm({ ...bsForm, ratePerBlock: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input type="number" placeholder="Delivery Charges (Rs.)" value={bsForm.deliveryCharges} onChange={(e) => setBsForm({ ...bsForm, deliveryCharges: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <select value={bsForm.customerType} onChange={(e) => setBsForm({ ...bsForm, customerType: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold">
                <option value="Walk-in">Walk-in Customer</option>
                <option value="Regular">Regular Customer</option>
              </select>
              {bsForm.customerType === 'Regular' ? (
                <select required value={bsForm.customerId} onChange={(e) => setBsForm({ ...bsForm, customerId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                  <option value="">Select Customer *</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              ) : (
                <input placeholder="Walk-in Name" value={bsForm.customerName} onChange={(e) => setBsForm({ ...bsForm, customerName: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              )}
              <select value={bsForm.paymentMethod} onChange={(e) => setBsForm({ ...bsForm, paymentMethod: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option value="Cash">Cash</option><option value="Credit">Credit</option><option value="Bank">Bank</option>
              </select>
              <input type="number" required placeholder="Amount Received (Rs.) *" value={bsForm.amountReceived} onChange={(e) => setBsForm({ ...bsForm, amountReceived: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold" />
            </div>
            <button type="submit" className="px-4 py-2 bg-gold-500 text-navy-950 text-xs font-bold rounded-xl">Save Block Sale</button>
          </form>
        </div>

        {/* Block Sales Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Recent Block Sales ({blocks.sales.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2">Invoice</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2">Block</th><th className="px-3 py-2 text-right">Net Total</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Due</th></tr>
              </thead>
              <tbody className="divide-y">
                {blocks.sales.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2 font-bold text-navy-900">{s.invoice_no}</td>
                    <td className="px-3 py-2">{formatDateDisplay(s.date)}</td>
                    <td className="px-3 py-2">{s.customer_name} ({s.customer_type})</td>
                    <td className="px-3 py-2">{s.quantity} x {s.block_type}</td>
                    <td className="px-3 py-2 text-right font-bold">{formatPKR(s.net_total)}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{formatPKR(s.amount_received)}</td>
                    <td className="px-3 py-2 text-right text-red-600 font-bold">{formatPKR(s.remaining_due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Suppliers or Vehicle Owners (both follow NO OPENING BALANCE, Advance/Due/Settled)
  const isSupplier = mode === 'suppliers';
  const list = isSupplier ? suppliers : owners;
  const partyType = isSupplier ? 'Supplier' : 'VehicleOwner';

  return (
    <div className="space-y-6">
      <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
        {isSupplier ? <Building2 className="w-6 h-6 text-gold-500" /> : <KeyRound className="w-6 h-6 text-gold-500" />}
        {isSupplier ? 'Suppliers & Payables' : 'Third-Party Vehicle Owners'}
      </h1>
      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (isSupplier) {
              await erpFetch('/api/parties', { method: 'POST', body: { entityType: 'supplier', ...supForm }, entityType: 'supplier' });
              setSupForm({ name: '', phone: '', category: 'Diesel', address: '' });
            } else {
              await erpFetch('/api/parties', { method: 'POST', body: { entityType: 'vehicle_owner', ...ownForm }, entityType: 'vehicle_owner' });
              setOwnForm({ name: '', phone: '', cnic: '', address: '' });
            }
            notify(`${isSupplier ? 'Supplier' : 'Vehicle Owner'} added (No Opening Balance)!`);
            load();
          }}
          className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
        >
          <div className="font-bold text-sm text-navy-900">Register {isSupplier ? 'Supplier' : 'Vehicle Owner'}</div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              placeholder="Full Name *"
              value={isSupplier ? supForm.name : ownForm.name}
              onChange={(e) => (isSupplier ? setSupForm({ ...supForm, name: e.target.value }) : setOwnForm({ ...ownForm, name: e.target.value }))}
              className="px-3 py-2 text-xs border rounded-xl"
            />
            <input
              placeholder="Phone"
              value={isSupplier ? supForm.phone : ownForm.phone}
              onChange={(e) => (isSupplier ? setSupForm({ ...supForm, phone: e.target.value }) : setOwnForm({ ...ownForm, phone: e.target.value }))}
              className="px-3 py-2 text-xs border rounded-xl"
            />
            {isSupplier ? (
              <select value={supForm.category} onChange={(e) => setSupForm({ ...supForm, category: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option>Diesel</option><option>Material</option><option>Spare Parts</option><option>General</option>
              </select>
            ) : (
              <input placeholder="CNIC" value={ownForm.cnic} onChange={(e) => setOwnForm({ ...ownForm, cnic: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            )}
            <input
              placeholder="Address"
              value={isSupplier ? supForm.address : ownForm.address}
              onChange={(e) => (isSupplier ? setSupForm({ ...supForm, address: e.target.value }) : setOwnForm({ ...ownForm, address: e.target.value }))}
              className="px-3 py-2 text-xs border rounded-xl"
            />
          </div>
          <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save</button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const target = list.find((x) => x.id === payoutForm.partyId);
            if (!target) return;
            await erpFetch('/api/payments', {
              method: 'POST',
              body: {
                ...payoutForm,
                partyType,
                partyId: target.id,
                partyName: target.name,
                partyPhone: target.phone,
              },
              entityType: 'party_payout',
            });
            setPayoutForm({ partyId: '', amount: '', date: todayISO(), paymentMethod: 'Cash', remarks: '' });
            notify(`Payment to ${target.name} posted to ledger!`);
            load();
          }}
          className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3"
        >
          <div className="font-bold text-sm text-navy-900 flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-emerald-600" /> Record Payment to {isSupplier ? 'Supplier' : 'Vehicle Owner'}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <select required value={payoutForm.partyId} onChange={(e) => setPayoutForm({ ...payoutForm, partyId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
              <option value="">Select {isSupplier ? 'Supplier' : 'Owner'} *</option>
              {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <input type="number" required placeholder="Amount (Rs.) *" value={payoutForm.amount} onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            <input type="date" value={payoutForm.date} onChange={(e) => setPayoutForm({ ...payoutForm, date: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            <input placeholder="Remarks" value={payoutForm.remarks} onChange={(e) => setPayoutForm({ ...payoutForm, remarks: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          </div>
          <button type="submit" className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl">Record Payout</button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
              <tr>
                <th className="px-3 py-2.5">Name</th>
                <th className="px-3 py-2.5">{isSupplier ? 'Category' : 'Vehicles'}</th>
                <th className="px-3 py-2.5 text-right">{isSupplier ? 'Total Purchases' : 'Total Hire'}</th>
                <th className="px-3 py-2.5 text-right">Total Paid</th>
                <th className="px-3 py-2.5 text-right">Due (Payable)</th>
                <th className="px-3 py-2.5 text-right">Advance</th>
                <th className="px-3 py-2.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2.5 font-bold text-navy-900">{item.name}<div className="text-[10px] text-slate-400">{item.phone}</div></td>
                  <td className="px-3 py-2.5">{isSupplier ? item.category : (item.vehicles || []).join(', ') || '—'}</td>
                  <td className="px-3 py-2.5 text-right">{formatPKR(isSupplier ? item.totalPurchases : item.totalHire)}</td>
                  <td className="px-3 py-2.5 text-right text-emerald-700">{formatPKR(item.totalPaid)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-red-600">{formatPKR(item.dueAmount)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-amber-700">{formatPKR(item.advanceAmount)}</td>
                  <td className="px-3 py-2.5 text-center"><span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-[10px]">{item.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
