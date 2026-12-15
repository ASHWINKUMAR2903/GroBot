import React, { useState } from 'react';
import {
  Wrench,
  ClipboardCheck,
  Cpu,
  AlertOctagon,
  CheckCircle2,
  Play,
  ShieldCheck,
  Clock,
  RefreshCw,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useGrobot } from '../context/GrobotContext';

const GPIO_PIN_MAP = [
  { hardware: 'IR Receiver 1 (Zone 1)', signal: 'Digital OUT', bcm: 'GPIO17', notes: 'Pin 11; 3.3 V-safe only (10 kΩ pull-up)' },
  { hardware: 'IR Receiver 2 (Zone 2)', signal: 'Digital OUT', bcm: 'GPIO27', notes: 'Pin 13; 3.3 V-safe only' },
  { hardware: 'Active Buzzer Driver', signal: 'Control', bcm: 'GPIO22', notes: 'Pin 15; NPN / MOSFET transistor interface' },
  { hardware: 'EM-18 RFID UART', signal: 'Reader TX -> Pi RX', bcm: 'GPIO15', notes: 'Pin 10; level shift 5 V TTL to 3.3 V (9600 baud)' },
  { hardware: 'Night-Vision Camera', signal: 'CSI Ribbon', bcm: 'CSI-0', notes: 'Pi 5 CSI connector; power off before reseating' },
];

export default function TechnicianPortal() {
  const {
    tickets,
    toggleTicketDiagnostic,
    updateTicketStatus,
    cloudState,
    workflowConfig,
    syncCloudData,
  } = useGrobot();
  const [activeTab, setActiveTab] = useState('tickets');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [noteInput, setNoteInput] = useState('');

  const activeTickets = tickets.filter((t) => t.status !== 'Resolved & Verified');
  const resolvedTickets = tickets.filter((t) => t.status === 'Resolved & Verified');

  const displayedTickets = tickets.filter((t) => {
    if (statusFilter === 'Active') return t.status !== 'Resolved & Verified';
    if (statusFilter === 'Resolved') return t.status === 'Resolved & Verified';
    return true;
  });

  const selectedTicket =
    tickets.find((t) => t.ticket_id === selectedTicketId) || displayedTickets[0] || tickets[0];

  const requireAllChecks = workflowConfig?.maintenance?.requireAllChecks !== false;
  const allDiagsPassed = selectedTicket
    ? !requireAllChecks || selectedTicket.diagnostics.every((d) => d.passed)
    : false;

  const navItems = [
    { id: 'tickets', label: 'Fault Ticket Queue', icon: Wrench, badge: activeTickets.length },
    { id: 'health', label: 'Live Device Health', icon: Cpu, badge: cloudState.deviceHealth?.length || 0 },
    { id: 'diagnostics', label: 'GPIO & Hardware Spec', icon: ClipboardCheck },
  ];

  const topbarRight = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span className="badge badge-danger">{activeTickets.length} Open</span>
      <span className="badge badge-success">{resolvedTickets.length} Verified</span>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        disabled={cloudState.loading}
        onClick={() => syncCloudData({ shopId: null, days: cloudState.days || 'all', forceRefresh: true })}
      >
        <RefreshCw size={13} />
        {cloudState.loading ? 'Syncing...' : 'Sync Faults'}
      </button>
    </div>
  );

  return (
    <AppShell
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      title="Technician Maintenance & Fault Portal"
      subtitle="Cloud fault tickets & equipment health diagnostics"
      topbarRight={topbarRight}
    >
      {activeTab === 'tickets' && (
        <>
          <div className="grid-4">
            <div className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Active Fault Tickets</span>
                <div className="kpi-icon danger">
                  <AlertOctagon size={18} />
                </div>
              </div>
              <div className="kpi-value">{activeTickets.length}</div>
              <div className="kpi-foot">Active maintenance queue</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Observations Paused</span>
                <div className="kpi-icon warning">
                  <Clock size={18} />
                </div>
              </div>
              <div className="kpi-value">
                {activeTickets.filter((t) => t.blocks_observations).length}
              </div>
              <div className="kpi-foot">Sensors awaiting verification</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Devices Needing Attention</span>
                <div className="kpi-icon info">
                  <Cpu size={18} />
                </div>
              </div>
              <div className="kpi-value">{cloudState.deviceHealth?.length || 0}</div>
              <div className="kpi-foot">Flagged by health telemetry</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Resolved &amp; Verified</span>
                <div className="kpi-icon">
                  <CheckCircle2 size={18} />
                </div>
              </div>
              <div className="kpi-value">{resolvedTickets.length}</div>
              <div className="kpi-foot">Valid pest logging restored</div>
            </div>
          </div>

          <div className="grid-split">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Cloud Fault Tickets ({displayedTickets.length})</div>
                  <div className="card-desc">Select a ticket to inspect telemetry &amp; verify repair</div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {['All', 'Active', 'Resolved'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`btn btn-sm ${statusFilter === f ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setStatusFilter(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {displayedTickets.length === 0 ? (
                <p style={{ fontSize: '13.5px', color: 'var(--text-muted)' }}>
                  No fault tickets in this filter.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {displayedTickets.map((t) => {
                    const isSelected = selectedTicket?.ticket_id === t.ticket_id;
                    return (
                      <button
                        key={t.ticket_id}
                        type="button"
                        onClick={() => {
                          setSelectedTicketId(t.ticket_id);
                          setNoteInput('');
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '14px 16px',
                          borderRadius: '12px',
                          border: isSelected
                            ? '2px solid var(--grobot-forest)'
                            : '1px solid var(--border-light)',
                          background: isSelected ? 'var(--grobot-mint-soft)' : '#ffffff',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <span className="mono" style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--grobot-forest)' }}>
                            {t.shop_id} · {t.device_id} · {t.ticket_id}
                          </span>
                          <span
                            className={`badge ${
                              t.severity === 'Critical' || t.severity === 'High'
                                ? 'badge-danger'
                                : 'badge-warning'
                            }`}
                          >
                            {t.severity}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary)' }}>
                          {t.title}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
                          <span>{t.shop_name}</span>
                          <span
                            className={`badge ${
                              t.status === 'Resolved & Verified' ? 'badge-success' : 'badge-warning'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedTicket && (
              <div className="card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      {selectedTicket.shop_id} · {selectedTicket.device_id}
                    </div>
                    <div className="card-desc mono">{selectedTicket.ticket_id}</div>
                  </div>
                  <span
                    className={`badge ${
                      selectedTicket.status === 'Resolved & Verified' ? 'badge-success' : 'badge-danger'
                    }`}
                  >
                    {selectedTicket.status}
                  </span>
                </div>

                <div
                  style={{
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-light)',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    fontSize: '13px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <div><strong>Component:</strong> {selectedTicket.component}</div>
                  <div><strong>Fault Code:</strong> <span className="mono">{selectedTicket.fault_code || 'FAULT'}</span></div>
                  <div><strong>Last Seen:</strong> {selectedTicket.reported_at}</div>
                  <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>
                    {selectedTicket.description}
                  </p>
                </div>

                <div style={{ marginTop: '16px' }}>
                  <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ClipboardCheck size={16} color="var(--grobot-forest)" />
                    Verification Checklist
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedTicket.diagnostics.map((d) => (
                      <label
                        key={d.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light)',
                          background: d.passed ? 'var(--success-bg)' : '#ffffff',
                          cursor: 'pointer',
                          fontSize: '13px',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={d.passed}
                          onChange={() => toggleTicketDiagnostic(selectedTicket.ticket_id, d.id)}
                        />
                        <span style={{ fontWeight: d.passed ? 600 : 400 }}>{d.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ marginTop: '14px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '5px' }}>
                    Technician Note
                  </label>
                  <input
                    className="text-input"
                    style={{ width: '100%' }}
                    placeholder={selectedTicket.notes}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '16px', flexWrap: 'wrap' }}>
                  {selectedTicket.status === 'Open' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => updateTicketStatus(selectedTicket.ticket_id, 'Investigating', noteInput)}
                    >
                      <Play size={14} />
                      Start Investigation
                    </button>
                  )}
                  {selectedTicket.status !== 'Repairing' && selectedTicket.status !== 'Resolved & Verified' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => updateTicketStatus(selectedTicket.ticket_id, 'Repairing', noteInput)}
                    >
                      <Wrench size={14} />
                      Mark Repairing
                    </button>
                  )}
                  {selectedTicket.status !== 'Resolved & Verified' && (
                    <button
                      type="button"
                      className="btn btn-success"
                      disabled={!allDiagsPassed}
                      style={{ opacity: allDiagsPassed ? 1 : 0.55, cursor: allDiagsPassed ? 'pointer' : 'not-allowed' }}
                      onClick={() =>
                        updateTicketStatus(
                          selectedTicket.ticket_id,
                          'Resolved & Verified',
                          noteInput || 'Verified by technician; valid observations resumed.'
                        )
                      }
                    >
                      <ShieldCheck size={15} />
                      Verify &amp; Resolve Fault
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'health' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Live Cloud Device Health</div>
              <div className="card-desc">Devices flagged with attention or fault conditions</div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Shop ID</th>
                  <th>Device ID</th>
                  <th>Type</th>
                  <th>Condition</th>
                  <th>Status</th>
                  <th>Last Seen</th>
                </tr>
              </thead>
              <tbody>
                {(cloudState.deviceHealth || []).map((h, i) => (
                  <tr key={`${h.shop_id}-${h.device_id}-${i}`}>
                    <td className="mono" style={{ fontWeight: 700 }}>{h.shop_id}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>{h.device_id}</td>
                    <td>{h.device_type}</td>
                    <td><span className="badge badge-danger">{h.reported_condition}</span></td>
                    <td><span className="badge badge-warning">{h.status}</span></td>
                    <td className="mono" style={{ fontSize: '12px' }}>
                      {h.last_seen ? new Date(h.last_seen).toLocaleString('en-IN') : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'diagnostics' && (
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Raspberry Pi 5 GPIO Pin Mapping &amp; Wiring Safeguards</div>
              <div className="card-desc">Field technician reference for GROBOT hardware assemblies</div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Hardware Module</th>
                  <th>Signal / Power</th>
                  <th>Pi 5 BCM Pin</th>
                  <th>Physical Pin &amp; Safeguard Notes</th>
                </tr>
              </thead>
              <tbody>
                {GPIO_PIN_MAP.map((row) => (
                  <tr key={row.hardware}>
                    <td style={{ fontWeight: 700 }}>{row.hardware}</td>
                    <td>{row.signal}</td>
                    <td className="mono" style={{ fontWeight: 700, color: 'var(--grobot-forest)' }}>{row.bcm}</td>
                    <td>{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppShell>
  );
}
