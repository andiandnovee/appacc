import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, BellRing, RefreshCw, Send, ShieldCheck, Server } from "lucide-react";
import { Navigate } from "react-router-dom";
import api from "../../../api/axios";
import Badge from "../../../components/ui/Badge";
import Button from "../../../components/ui/Button";
import Card from "../../../components/ui/Card";
import Input from "../../../components/ui/Input";
import Select from "../../../components/ui/Select";
import Tabs from "../../../components/ui/Tabs";
import { useToast } from "../../../components/ui/Toast";
import { useAuth } from "../../../hooks/useAuth";
import styles from "./AuditActivity.module.css";

interface AuditEvent {
  id: string;
  event_code: string;
  business_domain: string;
  action: string;
  severity: "info" | "notice" | "warning" | "critical";
  outcome: "success" | "failed" | "denied" | "partial";
  subject_label: string | null;
  description: string;
  actor_name: string | null;
  ip_address: string | null;
  occurred_at: string;
  metadata: Record<string, unknown> | null;
  changes_before: Record<string, unknown> | null;
  changes_after: Record<string, unknown> | null;
}

interface AuditRule {
  id: number;
  event_code: string;
  business_domain: string;
  label: string;
  notify_in_app: boolean;
  notify_push: boolean;
  is_active: boolean;
  recipient_targets: string[] | null;
}

interface NotificationLogItem {
  id: number;
  channel: string;
  status: string;
  http_status: number | null;
  error_message: string | null;
  user_name: string | null;
  event_code: string | null;
  description: string | null;
  sent_at: string | null;
  created_at: string;
}

interface AuditStatus {
  fcm: {
    enabled: boolean;
    configured: boolean;
    project_id: string | null;
    web_link_base: string | null;
  };
  queue: {
    connection: string;
    pending_jobs: number | null;
  };
  devices: {
    total: number;
    active: number;
    web_active: number;
  };
  rules: {
    total: number;
    active: number;
    push_active: number;
  };
  roles: string[];
  users: { id: number; name: string }[];
  recent_logs: NotificationLogItem[];
}

const severityVariant: Record<AuditEvent["severity"], "info" | "primary" | "warning" | "danger"> = {
  info: "info",
  notice: "primary",
  warning: "warning",
  critical: "danger",
};

const outcomeVariant: Record<AuditEvent["outcome"], "success" | "danger" | "warning"> = {
  success: "success",
  failed: "danger",
  denied: "warning",
  partial: "warning",
};

export default function AuditActivityPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const roles = Array.isArray(user?.roles) ? user.roles.map((role: string) => role.toLowerCase()) : [];
  const canView = roles.includes("super-admin");

  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [rules, setRules] = useState<AuditRule[]>([]);
  const [status, setStatus] = useState<AuditStatus | null>(null);
  const [recipientDrafts, setRecipientDrafts] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [testingPush, setTestingPush] = useState(false);

  const [search, setSearch] = useState("");
  const [domain, setDomain] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [ruleDomain, setRuleDomain] = useState("");
  const [ruleSearch, setRuleSearch] = useState("");

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const [eventResponse, ruleResponse, statusResponse] = await Promise.all([
        api.get("/admin/audit/events", {
          params: {
            per_page: 50,
            search: search.trim() || undefined,
            business_domain: domain || undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
          },
        }),
        api.get("/admin/audit/catalog"),
        api.get("/admin/audit/status"),
      ]);
      setEvents(eventResponse.data.data ?? []);
      setRules(ruleResponse.data.data ?? []);
      setStatus(statusResponse.data.data ?? null);
      setRecipientDrafts({});
    } catch (error) {
      addToast({ variant: "danger", title: "Gagal memuat Audit Activity." });
      console.error("Gagal memuat Audit Activity.", error);
    } finally {
      setLoading(false);
    }
  }, [addToast, dateFrom, dateTo, domain, search]);

  useEffect(() => {
    if (canView) void loadAudit();
  }, [canView, loadAudit]);

  const domains = useMemo(
    () => [...new Set(rules.map((rule) => rule.business_domain))],
    [rules],
  );

  const availableRoles = status?.roles ?? [];
  const availableUsers = status?.users ?? [];

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    return rules.filter((rule) => {
      if (ruleDomain && rule.business_domain !== ruleDomain) return false;
      if (!q) return true;
      return (
        rule.label.toLowerCase().includes(q)
        || rule.event_code.toLowerCase().includes(q)
        || rule.business_domain.toLowerCase().includes(q)
      );
    });
  }, [ruleDomain, ruleSearch, rules]);

  const updateRule = async (rule: AuditRule, changes: Partial<AuditRule>) => {
    const updated = { ...rule, ...changes };
    setRules((current) => current.map((item) => (item.id === rule.id ? updated : item)));

    try {
      const response = await api.put(`/admin/audit/rules/${rule.id}`, {
        notify_in_app: updated.notify_in_app,
        notify_push: updated.notify_push,
        is_active: updated.is_active,
        recipient_targets: updated.recipient_targets ?? [],
      });
      setRules((current) => current.map((item) => (item.id === rule.id ? response.data.data : item)));
      setRecipientDrafts((current) => {
        const next = { ...current };
        delete next[rule.id];
        return next;
      });
      addToast({ variant: "success", title: "Rule notifikasi tersimpan." });
    } catch (error: any) {
      setRules((current) => current.map((item) => (item.id === rule.id ? rule : item)));
      addToast({
        variant: "danger",
        title: error?.response?.data?.message ?? "Gagal menyimpan rule notifikasi.",
      });
      console.error("Gagal menyimpan rule notifikasi.", error);
    }
  };

  const toggleTarget = (rule: AuditRule, target: string) => {
    const current = rule.recipient_targets ?? [];
    const next = current.includes(target)
      ? current.filter((item) => item !== target)
      : [...current, target];
    void updateRule(rule, { recipient_targets: next });
  };

  const addUserTarget = (rule: AuditRule, userId: string) => {
    if (!userId) return;
    const target = `user:${userId}`;
    const current = rule.recipient_targets ?? [];
    if (current.includes(target)) return;
    void updateRule(rule, { recipient_targets: [...current, target] });
  };

  const sendTestPush = async () => {
    setTestingPush(true);
    try {
      const response = await api.post("/admin/audit/test-push");
      addToast({
        variant: response.data?.data?.failed > 0 ? "warning" : "success",
        title: response.data?.message ?? "Tes push selesai.",
      });
      const statusResponse = await api.get("/admin/audit/status");
      setStatus(statusResponse.data.data ?? null);
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message ?? "Gagal mengirim tes push.",
      });
    } finally {
      setTestingPush(false);
    }
  };

  if (!canView) return <Navigate to="/" replace />;

  const activePushCount = rules.filter((rule) => rule.is_active && rule.notify_push).length;

  const eventsTab = (
    <div className={styles.tabStack}>
      <Card variant="outlined" padding="md">
        <div className={styles.filters}>
          <Input label="Cari event" value={search} onChange={(event) => setSearch(event.target.value)} />
          <Select
            label="Domain"
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            options={[{ value: "", label: "Semua domain" }, ...domains.map((value) => ({ value, label: value }))]}
          />
          <Input label="Dari tanggal" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
          <Input label="Sampai tanggal" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        </div>
      </Card>

      <section className={styles.events} aria-busy={loading}>
        {events.length === 0 && !loading ? (
          <Card variant="outlined" padding="lg" className={styles.empty}>Belum ada event sesuai filter.</Card>
        ) : events.map((event) => (
          <Card variant="outlined" padding="md" className={styles.event} key={event.id}>
            <div className={styles.eventHeading}>
              <div>
                <strong>{event.description}</strong>
                <small>{event.event_code} · {event.business_domain} · {event.action}</small>
              </div>
              <time dateTime={event.occurred_at}>{new Date(event.occurred_at).toLocaleString("id-ID")}</time>
            </div>
            <div className={styles.badges}>
              <Badge size="sm" variant={severityVariant[event.severity]}>{event.severity}</Badge>
              <Badge size="sm" variant={outcomeVariant[event.outcome]}>{event.outcome}</Badge>
              <span>{event.actor_name ?? "Sistem"}</span>
              {event.subject_label && <span>· {event.subject_label}</span>}
              {event.ip_address && <span>· {event.ip_address}</span>}
            </div>
            {(event.metadata || event.changes_before || event.changes_after) && (
              <details className={styles.eventDetails}>
                <summary>Detail aktivitas</summary>
                <pre>{JSON.stringify({
                  metadata: event.metadata,
                  changes_before: event.changes_before,
                  changes_after: event.changes_after,
                }, null, 2)}</pre>
              </details>
            )}
          </Card>
        ))}
      </section>
    </div>
  );

  const rulesTab = (
    <div className={styles.tabStack}>
      <Card variant="outlined" padding="md">
        <div className={styles.ruleToolbar}>
          <div className={styles.ruleFilters}>
            <Input
              label="Cari rule"
              placeholder="Contoh: receipt, login, import"
              value={ruleSearch}
              onChange={(event) => setRuleSearch(event.target.value)}
            />
            <Select
              label="Domain"
              value={ruleDomain}
              onChange={(event) => setRuleDomain(event.target.value)}
              options={[{ value: "", label: "Semua domain" }, ...domains.map((value) => ({ value, label: value }))]}
            />
          </div>
          <p className={styles.ruleHint}>
            Pilih <strong>role</strong> atau <strong>pelaku (actor)</strong> langsung lewat tombol di bawah, atau tambahkan user spesifik sebelum mengaktifkan <strong>In-app / Push</strong> dan <strong>Aktif</strong>.
          </p>
        </div>
      </Card>

      <section className={styles.ruleSection}>
        {filteredRules.length === 0 ? (
          <Card variant="outlined" padding="lg" className={styles.empty}>Tidak ada rule sesuai filter.</Card>
        ) : filteredRules.map((rule) => {
          const targets = rule.recipient_targets ?? [];
          const quickTargets = ["actor", ...availableRoles.map((role) => `role:${role}`)];

          return (
            <Card variant="outlined" padding="md" className={styles.rule} key={rule.id}>
              <div className={styles.ruleTop}>
                <div className={styles.ruleTitle}>
                  <strong>{rule.label}</strong>
                  <small>{rule.event_code} · {rule.business_domain}</small>
                </div>
                <div className={styles.ruleControls}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={rule.notify_in_app}
                      onChange={(event) => void updateRule(rule, { notify_in_app: event.target.checked })}
                    />
                    In-app
                  </label>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={rule.notify_push}
                      onChange={(event) => void updateRule(rule, { notify_push: event.target.checked })}
                    />
                    Push
                  </label>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={rule.is_active}
                      onChange={(event) => void updateRule(rule, { is_active: event.target.checked })}
                    />
                    Aktif
                  </label>
                </div>
              </div>

              <div className={styles.rolePicker}>
                <span className={styles.pickerLabel}>Penerima role / pelaku:</span>
                <div className={styles.chipRow}>
                  {quickTargets.map((target) => {
                    const selected = targets.includes(target);
                    const displayLabel = target === "actor" ? "actor (pelaku)" : target.replace("role:", "Role: ");
                    return (
                      <button
                        key={target}
                        type="button"
                        aria-pressed={selected}
                        className={`${styles.chip} ${selected ? styles.chipActive : ""}`}
                        onClick={() => toggleTarget(rule, target)}
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.targetRow}>
                <Select
                  label="Tambah user"
                  value=""
                  onChange={(event) => addUserTarget(rule, event.target.value)}
                  options={[
                    { value: "", label: "Pilih user..." },
                    ...availableUsers.map((item) => ({ value: String(item.id), label: `${item.name} (#${item.id})` })),
                  ]}
                />
                <label className={styles.manualTarget}>
                  <span>Target manual (dipisah koma)</span>
                  <input
                    type="text"
                    aria-label={`Penerima ${rule.event_code}`}
                    placeholder="actor, role:accounting, user:12"
                    value={recipientDrafts[rule.id] ?? targets.join(", ")}
                    onChange={(event) => {
                      setRecipientDrafts((current) => ({ ...current, [rule.id]: event.target.value }));
                    }}
                    onBlur={(event) => {
                      const nextTargets = [...new Set(event.target.value.split(",").map((target) => target.trim()).filter(Boolean))];
                      if (nextTargets.join(",") === targets.join(",")) return;
                      void updateRule(rule, { recipient_targets: nextTargets });
                    }}
                  />
                </label>
              </div>
            </Card>
          );
        })}
      </section>
    </div>
  );

  const statusTab = (
    <div className={styles.tabStack}>
      <div className={styles.statusGrid}>
        <Card variant="outlined" padding="md" className={styles.statusCard}>
          <span className={styles.statusLabel}>FCM Backend</span>
          <div className={styles.statusValue}>
            <Badge variant={status?.fcm.configured ? "success" : "danger"}>
              {status?.fcm.configured ? "Siap" : "Belum siap"}
            </Badge>
          </div>
          <small>
            Enabled: {status?.fcm.enabled ? "true" : "false"} · Project: {status?.fcm.project_id ?? "-"}
          </small>
        </Card>

        <Card variant="outlined" padding="md" className={styles.statusCard}>
          <span className={styles.statusLabel}>Queue Driver</span>
          <div className={styles.statusValue}>
            <strong>{status?.queue.connection ?? "-"}</strong>
          </div>
          <small>
            {status?.queue.connection === "database"
              ? `Pending jobs: ${status.queue.pending_jobs ?? 0} (butuh queue:work)`
              : "Job notifikasi berjalan langsung (sync)"}
          </small>
        </Card>

        <Card variant="outlined" padding="md" className={styles.statusCard}>
          <span className={styles.statusLabel}>Device Terdaftar</span>
          <div className={styles.statusValue}>
            <strong>{status?.devices.active ?? 0}</strong> / {status?.devices.total ?? 0} aktif
          </div>
          <small>Web aktif: {status?.devices.web_active ?? 0}</small>
        </Card>

        <Card variant="outlined" padding="md" className={styles.statusCard}>
          <span className={styles.statusLabel}>Rule Push Aktif</span>
          <div className={styles.statusValue}>
            <strong>{status?.rules.push_active ?? activePushCount}</strong> / {status?.rules.total ?? rules.length}
          </div>
          <small>Total rule aktif: {status?.rules.active ?? 0}</small>
        </Card>
      </div>

      <Card variant="outlined" padding="md" className={styles.testCard}>
        <div>
          <h3><BellRing size={16} /> Tes Kirim Push Notification</h3>
          <p>Kirim notifikasi tes langsung ke perangkat aktif milik akun super-admin yang sedang login (tanpa lewat queue).</p>
        </div>
        <Button onClick={() => void sendTestPush()} disabled={testingPush || !status?.fcm.configured}>
          <Send size={15} /> {testingPush ? "Mengirim..." : "Kirim Tes Push"}
        </Button>
      </Card>

      <Card variant="outlined" padding="md" className={styles.logsCard}>
        <h3>Log Pengiriman FCM Terbaru</h3>
        {!status?.recent_logs.length ? (
          <p className={styles.empty}>Belum ada log pengiriman FCM.</p>
        ) : (
          <div className={styles.logTableWrap}>
            <table className={styles.logTable}>
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Status</th>
                  <th>HTTP</th>
                  <th>User</th>
                  <th>Event</th>
                  <th>Pesan</th>
                </tr>
              </thead>
              <tbody>
                {status.recent_logs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.created_at).toLocaleString("id-ID")}</td>
                    <td>
                      <Badge size="sm" variant={log.status === "sent" ? "success" : "danger"}>
                        {log.status}
                      </Badge>
                    </td>
                    <td>{log.http_status ?? "-"}</td>
                    <td>{log.user_name ?? "-"}</td>
                    <td><code>{log.event_code ?? "-"}</code></td>
                    <td>{log.error_message ?? log.description ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1><Activity size={22} /> Audit Activity</h1>
          <p>Riwayat aktivitas backend, pengaturan role penerima notifikasi, dan status push FCM.</p>
        </div>
        <Button variant="secondary" onClick={() => void loadAudit()} disabled={loading}>
          <RefreshCw size={16} /> Muat ulang
        </Button>
      </header>

      <Tabs
        defaultTab="events"
        tabs={[
          { key: "events", label: "Riwayat Event", icon: <Activity size={14} />, count: events.length, content: eventsTab },
          { key: "rules", label: "Rule Notifikasi", icon: <ShieldCheck size={14} />, count: rules.length, content: rulesTab },
          { key: "status", label: "Status FCM & Log", icon: <Server size={14} />, count: status?.recent_logs.length ?? 0, content: statusTab },
        ]}
      />
    </div>
  );
}
