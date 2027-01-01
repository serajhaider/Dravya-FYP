import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';

export function AdminOverviewPage() {
  const [data, setData] = useState(null);
  useEffect(() => {
    apiRequest('/admin/overview').then(setData);
  }, []);

  if (!data) return <div className="text-[#64748B]">Loading admin overview...</div>;
  const m = data.metrics;
  const dm = data.dofe_monitoring;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Administrator Overview</h1>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          ['Registered Users', m.registered_users],
          ['Verification Cases', m.verification_cases],
          ['Uploaded Documents', m.uploaded_documents],
          ['Cases in Review', m.cases_requiring_review],
          ['Curated Sources', m.curated_reference_sources],
          ['Open Feedback', m.feedback_open],
        ].map(([label, val]) => (
          <div key={label} className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
            <div className="text-xs text-[#64748B]">{label}</div>
            <div className="text-2xl font-bold text-[#10263A] mt-1">{val}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-4 shadow-sm">
        <h2 className="text-lg font-bold text-[#10263A]">Read-Only DOFE Collection Status</h2>
        {!dm.db_available ? (
          <div className="text-sm text-[#B76A18]">{dm.notice}</div>
        ) : (
          <div className="grid sm:grid-cols-4 gap-4 text-sm">
            <div className="p-3 rounded-xl bg-[#F7F9FB]">
              <div className="text-xs text-[#64748B]">Pending Lots</div>
              <div className="text-xl font-bold">{dm.queue_counts?.pending || 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FB]">
              <div className="text-xs text-[#64748B]">Completed Lots</div>
              <div className="text-xl font-bold text-[#23836B]">{dm.queue_counts?.completed || 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FB]">
              <div className="text-xs text-[#64748B]">Failed Lots</div>
              <div className="text-xl font-bold text-[#C44848]">{dm.queue_counts?.failed || 0}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F7F9FB]">
              <div className="text-xs text-[#64748B]">Snapshots Stored</div>
              <div className="text-xl font-bold text-[#087F83]">{dm.totals?.dofe_reference_snapshot || 0}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminDofeMonitoringPage() {
  const [dm, setDm] = useState(null);
  useEffect(() => {
    apiRequest('/admin/dofe-monitoring').then(setDm);
  }, []);

  if (!dm) return <div className="text-[#64748B]">Loading DOFE monitoring...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#10263A]">DOFE Collection Monitoring (Read-Only)</h1>
        <p className="text-xs text-[#64748B] mt-1">
          Displays existing PostgreSQL queue and log tables managed by n8n. Website never alters n8n queue states.
        </p>
      </div>

      {!dm.db_available ? (
        <div className="p-4 rounded-xl bg-[#FFF7ED] text-[#B76A18] text-sm">{dm.notice}</div>
      ) : (
        <>
          <section className="rounded-2xl bg-white border p-5">
            <h2 className="font-bold">Interview coverage</h2>
            <p className="text-sm text-slate-600">A role groups a lot, job, employer and country. Each distinct listing ID at the latest timestamp counts as a target. Tied targets may be excluded from the worker queue. A new observation requires a fresh check. A match does not imply an upcoming interview or open applications.</p>
            {dm.coverage ? <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {Object.entries(dm.coverage).map(([key,value]) => <div key={key}>
                <dt className="capitalize text-xs text-slate-500">{({ roles: 'Distinct role identities', targets: 'Latest targets including ties', checked: 'Targets with a current check',
                  matched: 'Current identity and schedule matches', unchecked: 'Unchecked targets including ties',
                  conflicts: 'Current identity conflicts', check_events: 'All historical check events',
                  attempts: 'All recorded attempts', failed_attempts: 'Recorded failed attempts',
                  ambiguous_attempts: 'Recorded ambiguous attempts', tied_targets: 'Targets sharing a latest timestamp' })[key] || key.replaceAll('_',' ')}</dt>
                <dd className="font-semibold">{value == null ? 'Not recorded' : String(value).replace('T',' ') + (key.endsWith('_percent') ? '%' : '')}</dd>
              </div>)}
            </dl> : <p>Coverage data unavailable</p>}
          </section>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            {Object.entries(dm.totals || {}).map(([tbl, cnt]) => (
              <div key={tbl} className="bg-white rounded-2xl border border-[#E1E8ED] p-4 shadow-sm">
                <div className="text-xs text-[#64748B]">{tbl}</div>
                <div className="text-xl font-bold text-[#10263A] mt-1">{cnt}</div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-[#E1E8ED] p-6 space-y-3 shadow-sm">
            <h2 className="font-bold text-[#10263A]">Recent Collection Logs</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E1E8ED] text-[#64748B]">
                    <th className="py-2">Lot No</th>
                    <th className="py-2">Outcome</th>
                    <th className="py-2">Message</th>
                    <th className="py-2">Collected At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8ED]">
                  {dm.recent_logs?.map((l) => (
                    <tr key={l.log_id}>
                      <td className="py-2 font-semibold">{l.lot_no || '—'}</td>
                      <td className="py-2">{l.outcome}</td>
                      <td className="py-2">{l.message}</td>
                      <td className="py-2">{l.collected_at ? new Date(l.collected_at).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminSourcesPage() {
  const [sources, setSources] = useState([]);
  const [form, setForm] = useState({ source_name: '', official_url: '', admin_notes: '' });

  const load = () => apiRequest('/admin/sources').then(setSources);
  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    await apiRequest('/admin/sources', { method: 'POST', body: JSON.stringify(form) });
    setForm({ source_name: '', official_url: '', admin_notes: '' });
    load();
  };

  const toggleActive = async (src) => {
    await apiRequest(`/admin/sources/${src.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !src.is_active }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Reference Source Metadata</h1>
      <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 grid sm:grid-cols-3 gap-3 shadow-sm">
        <input
          required
          placeholder="Source Name"
          value={form.source_name}
          onChange={(e) => setForm({ ...form, source_name: e.target.value })}
          className="px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <input
          required
          placeholder="Official URL"
          value={form.official_url}
          onChange={(e) => setForm({ ...form, official_url: e.target.value })}
          className="px-3 py-2 rounded-xl border border-[#E1E8ED] text-sm"
        />
        <button type="submit" className="px-4 py-2 rounded-xl bg-[#087F83] text-white text-sm font-semibold">
          Add Source Metadata
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED] shadow-sm">
        {sources.map((s) => (
          <div key={s.id} className="p-4 flex items-center justify-between gap-4 text-sm">
            <div>
              <div className="font-bold text-[#10263A]">{s.source_name}</div>
              <div className="text-xs text-[#087F83]">{s.official_url}</div>
            </div>
            <button
              type="button"
              onClick={() => toggleActive(s)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                s.is_active ? 'bg-[#EAF7F4] text-[#23836B]' : 'bg-slate-100 text-[#64748B]'
              }`}
            >
              {s.is_active ? 'Active' : 'Inactive'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const load = () => apiRequest('/admin/users').then(setUsers);
  useEffect(() => {
    load();
  }, []);

  const toggle = async (id) => {
    await apiRequest(`/admin/users/${id}/toggle-active`, { method: 'PATCH' });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Users</h1>
      <div className="bg-white rounded-2xl border border-[#E1E8ED] divide-y divide-[#E1E8ED] shadow-sm">
        {users.map((u) => (
          <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <div className="font-bold text-[#10263A]">
                {u.full_name} <span className="text-xs font-normal text-[#64748B]">({u.role})</span>
              </div>
              <div className="text-xs text-[#64748B]">{u.email}</div>
            </div>
            <button
              type="button"
              onClick={() => toggle(u.id)}
              className="px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs font-semibold"
            >
              {u.is_active ? 'Active (Deactivate)' : 'Inactive (Activate)'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminFeedbackPage() {
  const [items, setItems] = useState([]);
  const [reply, setReply] = useState({});
  const load = () => apiRequest('/admin/feedback').then(setItems);
  useEffect(() => {
    load();
  }, []);

  const handleUpdate = async (fb, statusVal) => {
    await apiRequest(`/admin/feedback/${fb.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: statusVal, admin_response: reply[fb.id] ?? fb.admin_response }),
    });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Feedback Management</h1>
      <div className="space-y-4">
        {items.map((fb) => (
          <div key={fb.id} className="bg-white rounded-2xl border border-[#E1E8ED] p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[#10263A]">{fb.subject}</div>
                <div className="text-xs text-[#64748B]">
                  {fb.name} ({fb.email}) • {fb.category}
                </div>
              </div>
              <StatusBadge status={fb.status} />
            </div>
            <p className="text-sm text-[#182532]">{fb.message}</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <input
                placeholder="Admin response..."
                value={reply[fb.id] ?? fb.admin_response ?? ''}
                onChange={(e) => setReply({ ...reply, [fb.id]: e.target.value })}
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[#E1E8ED] text-xs"
              />
              <button
                type="button"
                onClick={() => handleUpdate(fb, 'resolved')}
                className="px-3 py-1.5 rounded-lg bg-[#087F83] text-white text-xs font-semibold"
              >
                Mark Resolved
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  useEffect(() => {
    apiRequest('/admin/audit-logs').then(setLogs);
  }, []);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#10263A]">Audit Logs</h1>
      <div className="bg-white rounded-2xl border border-[#E1E8ED] overflow-x-auto shadow-sm">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#E1E8ED] text-[#64748B] bg-[#F7F9FB]">
              <th className="p-3">Time</th>
              <th className="p-3">Action</th>
              <th className="p-3">Target</th>
              <th className="p-3">Actor ID</th>
              <th className="p-3">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E1E8ED]">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="p-3">{new Date(l.created_at).toLocaleString()}</td>
                <td className="p-3 font-semibold">{l.action}</td>
                <td className="p-3">{l.target_type} #{l.target_id}</td>
                <td className="p-3">{l.actor_user_id || '—'}</td>
                <td className="p-3">{l.ip_address || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
