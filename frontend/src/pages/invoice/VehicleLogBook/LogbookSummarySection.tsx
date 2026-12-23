// LogbookSummarySection.tsx
// Path: frontend/src/pages/vehicles/LogbookSummarySection.tsx

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  ChevronDown,
  ChevronUp,
  Trash2,
  Car,
  AlertTriangle,
  Loader2,
  Printer,
  FileSpreadsheet,
  FileOutput,
  FileText,
} from "lucide-react";
import api from "../../../api/axios";
import Button from "../../../components/ui/Button";
import { SplitButton } from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import Modal from "../../../components/ui/Modal";
import { useToast } from "../../../components/ui/Toast";
import {
  openPrintSingle,
  openPrintAll,
  buildRekapFromPayloads,
  openPrintRekap,
  type PrintPayload,
} from "./printLogbook";
import {
  exportZf0002Excel,
  exportZf0002Text,
  buildZf0002Preview,
  type ZfPayload,
  type ZfMode,
} from "./ExportZF0002";
import {
  copySkfToClipboard,
  exportSkfExcel,
  type SkfPayload,
} from "./Exportskf";
import styles from "./LogbookSummarySection.module.css";
import { forwardRef, useImperativeHandle } from "react";
import type { Vehicle } from "./index.tsx";

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────
interface VehicleWithCost {
  vehicle_id: number;
  plate_number: string;
  description: string;
  header_id: number;
  total_cost: number;
  total_km: number | null;
  detail_count: number;
  is_balanced: boolean;
  current_end_km: number | null;
  last_km: number | null;
  last_km_month: number | null;
  last_km_year: number | null;
}

interface VehicleNoCost {
  vehicle_id: number;
  plate_number: string;
  description: string;
  cost_center: string;
  last_km: number | null;
  last_km_month: number | null;
  last_km_year: number | null;
}

interface SummaryData {
  with_cost: VehicleWithCost[];
  no_cost: VehicleNoCost[];
  period_label: string;
  bus_area_label: string;
  total_cost_all: number;
  total_km_all: number;
}

interface PendingZfExport {
  type: "excel" | "text";
  mode: ZfMode;
  payloads: ZfPayload[];
}

interface Props {
  busAreaSapId: string;
  busAreaLabel: string;
  companyCode: string;
  month: number;
  year: number;
  canDelete: boolean;
  selectedVehicleId: number | null;
  onVehicleSelect: (vehicle: Vehicle) => void;
  onDeleted: () => void;
}

export interface LogbookSummarySectionRef {
  refresh: () => void;
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function formatRupiah(val: number | null): string {
  if (val === null || val === undefined) return "—";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(val);
}

function formatKm(val: number | null): string {
  if (val === null || val === undefined) return "—";
  return new Intl.NumberFormat("id-ID").format(val);
}

function formatPeriode(month: number | null, year: number | null): string {
  if (!month || !year) return "—";
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString("id-ID", { month: "short", year: "numeric" });
}

function todayInputValue(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// ─────────────────────────────────────────────
const LogbookSummarySection = forwardRef<LogbookSummarySectionRef, Props>(
  (
    {
      busAreaSapId,
      busAreaLabel,
      companyCode,
      month,
      year,
      canDelete,
      selectedVehicleId,
      onVehicleSelect,
      onDeleted,
    },
    ref,
  ) => {
    const { addToast } = useToast();

    const [open, setOpen] = useState(true);
    const [data, setData] = useState<SummaryData | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [printingId, setPrintingId] = useState<number | null>(null);
    const [printingAll, setPrintingAll] = useState(false);
    const [exportingZf, setExportingZf] = useState(false);
    const [pendingZfExport, setPendingZfExport] =
      useState<PendingZfExport | null>(null);
    const [mergeZfDuplicates, setMergeZfDuplicates] = useState(true);
    const [exportingSkf, setExportingSkf] = useState(false);
    const [postingDate, setPostingDate] = useState<string>("");

    // ── Fetch summary ──────────────────────────
    const fetchSummary = useCallback(async () => {
      if (!busAreaSapId || !month || !year) return;
      setLoading(true);
      setError(null);
      try {
        const { data: res } = await api.get("/vehicles/logbook/summary", {
          params: {
            bus_area_sap_id: busAreaSapId,
            company_code: companyCode,
            month,
            year,
          },
        });
        setData(res);
      } catch (e: any) {
        setError(e?.response?.data?.message ?? "Gagal memuat ringkasan.");
      } finally {
        setLoading(false);
      }
    }, [busAreaSapId, companyCode, month, year]);

    useImperativeHandle(ref, () => ({ refresh: fetchSummary }));

    useEffect(() => {
      fetchSummary();
    }, [fetchSummary]);

    useEffect(() => {
      setOpen(selectedVehicleId === null);
    }, [selectedVehicleId]);

    const hasVehicles = (data?.with_cost.length ?? 0) > 0;
    const allBalanced =
      hasVehicles && data!.with_cost.every((v) => v.is_balanced);
    const selectedVehicle =
      data?.with_cost.find((v) => v.vehicle_id === selectedVehicleId) ?? null;
    const zfPreview = useMemo(
      () =>
        pendingZfExport
          ? buildZf0002Preview(
              pendingZfExport.payloads,
              pendingZfExport.mode,
              mergeZfDuplicates,
            )
          : null,
      [pendingZfExport, mergeZfDuplicates],
    );

    // ── Handle klik row → pilih kendaraan ──────
    const handleRowClick = useCallback(
      (v: VehicleWithCost) => {
        setOpen(false);
        onVehicleSelect({
          id: v.vehicle_id,
          plate_number: v.plate_number,
          description: v.description,
          // cost_center, company_code, business_area_code tidak ada di summary,
          // tapi tidak dipakai di logbook page — isi kosong
          cost_center: "",
          company_code: companyCode,
          business_area_code: busAreaSapId,
        });
      },
      [onVehicleSelect, companyCode, busAreaSapId],
    );

    // ── Delete all ─────────────────────────────
    const handleDelete = useCallback(async () => {
      setDeleting(true);
      try {
        const { data: res } = await api.delete("/vehicles/logbook/bulk", {
          params: {
            bus_area_sap_id: busAreaSapId,
            company_code: companyCode,
            month,
            year,
          },
        });
        addToast({
          variant: "success",
          title: `${res.deleted} header biaya dihapus untuk ${busAreaLabel} periode ${month}/${year}.`,
        });
        setConfirmDelete(false);
        setData(null);
        fetchSummary();
        onDeleted();
      } catch (e: any) {
        addToast({
          variant: "danger",
          title:
            "Gagal hapus: " + (e?.response?.data?.message ?? "Unknown error"),
        });
      } finally {
        setDeleting(false);
      }
    }, [
      busAreaSapId,
      companyCode,
      month,
      year,
      busAreaLabel,
      addToast,
      onDeleted,
      fetchSummary,
    ]);

    // ── Print single ───────────────────────────
    const handlePrintOne = useCallback(
      async (vehicleId: number, e: React.MouseEvent) => {
        e.stopPropagation(); // jangan trigger row click
        setPrintingId(vehicleId);
        try {
          const { data: payload } = await api.get<PrintPayload>(
            "/vehicles/logbook/print",
            { params: { vehicle_id: vehicleId, month, year } },
          );
          openPrintSingle(payload);
        } catch (e: any) {
          addToast({
            variant: "danger",
            title:
              "Gagal memuat data print: " +
              (e?.response?.data?.message ?? "Unknown error"),
          });
        } finally {
          setPrintingId(null);
        }
      },
      [month, year, addToast],
    );

    // ── Print all ──────────────────────────────
    const handlePrintAll = useCallback(async () => {
      setPrintingAll(true);
      try {
        const { data: res } = await api.get<{ vehicles: PrintPayload[] }>(
          "/vehicles/logbook/print-all",
          {
            params: {
              bus_area_sap_id: busAreaSapId,
              company_code: companyCode,
              month,
              year,
            },
          },
        );
        if (res.vehicles.length === 0) {
          addToast({
            variant: "warning",
            title: "Tidak ada kendaraan balance untuk dicetak.",
          });
          return;
        }
        openPrintAll(res.vehicles);
      } catch (e: any) {
        addToast({
          variant: "danger",
          title:
            "Gagal memuat data print: " +
            (e?.response?.data?.message ?? "Unknown error"),
        });
      } finally {
        setPrintingAll(false);
      }
    }, [busAreaSapId, companyCode, month, year, addToast]);

    // ── Print Rekap ────────────────────────────
    const handlePrintRekap = useCallback(async () => {
      setPrintingAll(true);
      try {
        const { data: res } = await api.get<{ vehicles: PrintPayload[] }>(
          "/vehicles/logbook/print-all",
          {
            params: {
              bus_area_sap_id: busAreaSapId,
              company_code: companyCode,
              month,
              year,
            },
          },
        );
        if (res.vehicles.length === 0) {
          addToast({
            variant: "warning",
            title: "Tidak ada kendaraan balance untuk dicetak.",
          });
          return;
        }
        const rekap = buildRekapFromPayloads(
          res.vehicles,
          busAreaLabel,
          month,
          year,
        );
        openPrintRekap(rekap);
      } catch (e: any) {
        addToast({
          variant: "danger",
          title:
            "Gagal memuat data rekap: " +
            (e?.response?.data?.message ?? "Unknown error"),
        });
      } finally {
        setPrintingAll(false);
      }
    }, [busAreaSapId, companyCode, month, year, busAreaLabel, addToast]);

    // ── Export ZF0002_AGRI ─────────────────────
    const handleExportZf0002 = useCallback(
      async (type: "excel" | "text", mode: ZfMode = "all") => {
        if (!postingDate) {
          addToast({
            variant: "warning",
            title: "Pilih posting date terlebih dahulu.",
          });
          return;
        }
        setExportingZf(true);
        try {
          const { data: res } = await api.get<{
            vehicles: ZfPayload[];
            all_balanced: boolean;
            vehicle_count: number;
          }>("/vehicles/logbook/export-zf0002", {
            params: {
              bus_area_sap_id: busAreaSapId,
              company_code: companyCode,
              month,
              year,
            },
          });

          if (!res.all_balanced) {
            addToast({
              variant: "warning",
              title:
                "Semua kendaraan harus Balance sebelum export ZF0002_AGRI.",
            });
            return;
          }
          if (res.vehicles.length === 0) {
            addToast({
              variant: "warning",
              title: "Tidak ada data untuk diexport.",
            });
            return;
          }

          setMergeZfDuplicates(true);
          setPendingZfExport({ type, mode, payloads: res.vehicles });
        } catch (e: any) {
          addToast({
            variant: "danger",
            title:
              "Gagal export: " +
              (e?.response?.data?.message ?? "Unknown error"),
          });
        } finally {
          setExportingZf(false);
        }
      },
      [busAreaSapId, companyCode, month, year, postingDate, addToast],
    );

    const handleConfirmZfExport = useCallback(async () => {
      if (!pendingZfExport || !zfPreview?.all_valid) return;

      setExportingZf(true);
      try {
        const exportParams = {
          payloads: pendingZfExport.payloads,
          companyCode,
          businessArea: busAreaSapId,
          month,
          year,
          postingDate: new Date(postingDate + "T00:00:00"),
          mode: pendingZfExport.mode,
          mergeDuplicates: mergeZfDuplicates,
        };

        if (pendingZfExport.type === "excel") {
          await exportZf0002Excel(exportParams);
        } else {
          exportZf0002Text(exportParams);
        }

        const modeLabel =
          pendingZfExport.mode === "customer"
            ? "Customer"
            : pendingZfExport.mode === "cc"
              ? "CC"
              : "ALL";
        addToast({
          variant: "success",
          title: `File ZF0002_AGRI (${modeLabel}, ${mergeZfDuplicates ? "digabung" : "tanpa penggabungan"}) berhasil dibuat.`,
        });
        setPendingZfExport(null);
      } catch (e: any) {
        addToast({
          variant: "danger",
          title: e?.message ?? "Validasi export gagal.",
        });
      } finally {
        setExportingZf(false);
      }
    }, [
      pendingZfExport,
      zfPreview,
      companyCode,
      busAreaSapId,
      month,
      year,
      postingDate,
      mergeZfDuplicates,
      addToast,
    ]);

    // ── Export SKF ─────────────────────────────
    const handleCopySkf = useCallback(async () => {
      if (!postingDate) {
        addToast({
          variant: "warning",
          title: "Pilih posting date terlebih dahulu.",
        });
        return;
      }
      setExportingSkf(true);
      try {
        const { data: res } = await api.get<{
          vehicles: SkfPayload[];
          vehicle_count: number;
        }>("/vehicles/logbook/export-skf", {
          params: {
            bus_area_sap_id: busAreaSapId,
            company_code: companyCode,
            month,
            year,
          },
        });
        if (res.vehicles.length === 0) {
          addToast({
            variant: "warning",
            title: "Tidak ada baris biaya ke cost center untuk diexport.",
          });
          return;
        }
        const count = await copySkfToClipboard({
          payloads: res.vehicles,
          postingDate: new Date(postingDate + "T00:00:00"),
        });
        addToast({
          variant: "success",
          title: `${count} baris SKF berhasil dicopy ke clipboard.`,
        });
      } catch (e: any) {
        addToast({
          variant: "danger",
          title:
            "Gagal copy: " + (e?.response?.data?.message ?? "Unknown error"),
        });
      } finally {
        setExportingSkf(false);
      }
    }, [busAreaSapId, companyCode, month, year, postingDate, addToast]);

    const handleExportSkfExcel = useCallback(async () => {
      if (!postingDate) {
        addToast({
          variant: "warning",
          title: "Pilih posting date terlebih dahulu.",
        });
        return;
      }
      setExportingSkf(true);
      try {
        const { data: res } = await api.get<{
          vehicles: SkfPayload[];
          vehicle_count: number;
        }>("/vehicles/logbook/export-skf", {
          params: {
            bus_area_sap_id: busAreaSapId,
            company_code: companyCode,
            month,
            year,
          },
        });
        if (res.vehicles.length === 0) {
          addToast({
            variant: "warning",
            title: "Tidak ada baris biaya ke cost center untuk diexport.",
          });
          return;
        }
        await exportSkfExcel({
          payloads: res.vehicles,
          postingDate: new Date(postingDate + "T00:00:00"),
          month,
          year,
        });
        addToast({
          variant: "success",
          title: `File SKF berhasil dibuat (${res.vehicles.length} kendaraan).`,
        });
      } catch (e: any) {
        addToast({
          variant: "danger",
          title:
            "Gagal export: " + (e?.response?.data?.message ?? "Unknown error"),
        });
      } finally {
        setExportingSkf(false);
      }
    }, [busAreaSapId, companyCode, month, year, postingDate, addToast]);

    // ─────────────────────────────────────────────
    return (
      <div className={styles.section}>
        {/* ── Header / Toolbar ── */}
        <div className={styles.headerBar}>
          <button
            className={styles.toggleBtn}
            onClick={() => setOpen((v) => !v)}
            type="button"
          >
            <span className={styles.toggleLeft}>
              {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              <span className={styles.toggleLabel}>Ringkasan & Ekspor SAP</span>
              {loading && <Loader2 size={14} className={styles.spinning} />}
              {!loading && data !== null && (
                <>
                  <Badge variant="success" size="sm">
                    {data.with_cost.length} kendaraan
                  </Badge>
                  {data.no_cost.length > 0 && (
                    <Badge variant="warning" size="sm">
                      {data.no_cost.length} tanpa biaya
                    </Badge>
                  )}
                  {hasVehicles && (
                    <Badge
                      variant={allBalanced ? "success" : "warning"}
                      size="sm"
                    >
                      {allBalanced ? "Semua Balance" : "Belum Balance"}
                    </Badge>
                  )}
                </>
              )}
            </span>
          </button>

          <div className={styles.toolbar}>
            <div className={styles.postingDateWrap}>
              <label className={styles.postingDateLabel}>
                Posting Date{" "}
                <span style={{ color: "var(--color-danger)" }}>*</span>
              </label>
              <input
                type="date"
                className={styles.postingDateInput}
                value={postingDate}
                onChange={(e) => setPostingDate(e.target.value)}
                placeholder="Wajib diisi"
              />
              {!postingDate && (
                <span
                  style={{ fontSize: "0.7rem", color: "var(--color-warning)" }}
                >
                  Isi tanggal untuk mengaktifkan export
                </span>
              )}
            </div>

            <SplitButton
              label={"ZF0002 Excel ALL"}
              icon={<FileSpreadsheet size={13} />}
              variant="outline"
              size="sm"
              onClick={() => handleExportZf0002("excel", "all")}
              options={[
                {
                  label: "Excel — Hanya Customer",
                  icon: <FileSpreadsheet size={13} />,
                  onClick: () => handleExportZf0002("excel", "customer"),
                  loading: exportingZf,
                  disabled:
                    !allBalanced || exportingZf || !hasVehicles || !postingDate,
                },
                {
                  label: "Excel — Hanya CC",
                  icon: <FileSpreadsheet size={13} />,
                  onClick: () => handleExportZf0002("excel", "cc"),
                  loading: exportingZf,
                  disabled:
                    !allBalanced || exportingZf || !hasVehicles || !postingDate,
                },
              ]}
              loading={exportingZf}
              disabled={
                !allBalanced || exportingZf || !hasVehicles || !postingDate
              }
            />
            <SplitButton
              label={"ZF0002 Text ALL"}
              icon={<FileOutput size={13} />}
              variant="outline"
              size="sm"
              onClick={() => handleExportZf0002("text", "all")}
              options={[
                {
                  label: "Text — Hanya Customer",
                  icon: <FileOutput size={13} />,
                  onClick: () => handleExportZf0002("text", "customer"),
                  loading: exportingZf,
                  disabled:
                    !allBalanced || exportingZf || !hasVehicles || !postingDate,
                },
                {
                  label: "Text — Hanya CC",
                  icon: <FileOutput size={13} />,

                  onClick: () => handleExportZf0002("text", "cc"),
                  loading: exportingZf,
                  disabled:
                    !allBalanced || exportingZf || !hasVehicles || !postingDate,
                },
              ]}
              loading={exportingZf}
              disabled={
                !allBalanced || exportingZf || !hasVehicles || !postingDate
              }
            />

            <SplitButton
              label="Copy SKF"
              variant="outline"
              size="sm"
              onClick={handleCopySkf}
              options={[
                {
                  label: "Export SKF to Excel",
                  icon: <FileSpreadsheet size={13} />,
                  onClick: handleExportSkfExcel,
                  loading: exportingSkf,
                  disabled:
                    !allBalanced || exportingZf || !hasVehicles || !postingDate,
                },
              ]}
              loading={exportingSkf}
              disabled={!allBalanced || exportingZf || !hasVehicles}
            />

            <SplitButton
              label="Print Semua"
              variant="outline"
              size="sm"
              onClick={handlePrintAll}
              options={[
                {
                  label: "Print Rekap Kendaraan",
                  icon: <FileText size={13} />,
                  onClick: handlePrintRekap,
                },
              ]}
              loading={printingAll}
              disabled={!allBalanced || printingAll || !hasVehicles}
            />

            {canDelete && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                disabled={!hasVehicles}
                title="Hapus seluruh data biaya periode ini"
              >
                <Trash2 size={13} /> Hapus Semua
              </Button>
            )}
          </div>
        </div>

        {/* ── Confirm delete ── */}
        {confirmDelete && (
          <div className={styles.confirmBox}>
            <span className={styles.confirmText}>
              ⚠️ Yakin? Tindakan ini <strong>tidak bisa dibatalkan</strong>.
              Semua header biaya dan baris logbook untuk {busAreaLabel} {month}/
              {year} akan dihapus permanen.
            </span>
            <div className={styles.confirmActions}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleDelete}
                loading={deleting}
              >
                Ya, Hapus Sekarang
              </Button>
            </div>
          </div>
        )}

        {!open && selectedVehicle && (
          <div className={styles.selectedSummary}>
            <div className={styles.selectedVehicleIdentity}>
              <Car size={16} className={styles.selectedVehicleIcon} />
              <div>
                <span className={styles.plate}>
                  {selectedVehicle.plate_number}
                </span>
                <span className={styles.vDesc}>
                  {selectedVehicle.description}
                </span>
              </div>
            </div>
            <div className={styles.selectedMetric}>
              <span className={styles.selectedMetricLabel}>Biaya SAP</span>
              <strong>{formatRupiah(selectedVehicle.total_cost)}</strong>
            </div>
            <div className={styles.selectedMetric}>
              <span className={styles.selectedMetricLabel}>Total KM</span>
              <strong>
                {selectedVehicle.total_km
                  ? `${formatKm(selectedVehicle.total_km)} km`
                  : "—"}
              </strong>
            </div>
            <div className={styles.selectedMetric}>
              <span className={styles.selectedMetricLabel}>
                Last KM (Sebelumnya)
              </span>
              <div className={styles.selectedLastKm}>
                <strong>
                  {selectedVehicle.last_km !== null
                    ? formatKm(selectedVehicle.last_km)
                    : "—"}
                </strong>
                {selectedVehicle.last_km !== null && (
                  <Badge variant="info" size="sm">
                    {formatPeriode(
                      selectedVehicle.last_km_month,
                      selectedVehicle.last_km_year,
                    )}
                  </Badge>
                )}
              </div>
            </div>
            <Badge
              variant={selectedVehicle.is_balanced ? "success" : "warning"}
              size="sm"
            >
              {selectedVehicle.is_balanced ? "Balance" : "Belum Balance"}
            </Badge>
          </div>
        )}

        {/* ── Collapsible Body ── */}
        {open && (
          <div className={styles.body}>
            {loading && (
              <div className={styles.loadingBox}>
                <Loader2 size={18} className={styles.spinning} />
                <span>Memuat ringkasan...</span>
              </div>
            )}

            {!loading && error && (
              <div className={styles.errorBox}>
                <AlertTriangle size={16} />
                <span>{error}</span>
                <Button variant="ghost" size="sm" onClick={fetchSummary}>
                  Coba lagi
                </Button>
              </div>
            )}

            {!loading && !error && data && (
              <>
                {/* ── Kendaraan DENGAN biaya ── */}
                <div className={styles.subSection}>
                  <div className={styles.subHeader}>
                    <span className={styles.subTitle}>
                      Kendaraan dengan Biaya
                    </span>
                    <Badge variant="success" size="sm">
                      {data.with_cost.length} kendaraan
                    </Badge>
                    {data.with_cost.length > 0 && (
                      <Badge variant="info" size="sm">
                        Total: {formatRupiah(data.total_cost_all)}
                      </Badge>
                    )}
                    <span className={styles.rowHint}>
                      ↓ Klik baris untuk buka logbook
                    </span>
                  </div>

                  {data.with_cost.length === 0 ? (
                    <p className={styles.emptyNote}>
                      Belum ada kendaraan dengan data biaya di periode ini.
                    </p>
                  ) : (
                    <div className={styles.tableWrap}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>No</th>
                            <th>Plat / Keterangan</th>
                            <th className={styles.thRight}>Total Biaya SAP</th>
                            <th className={styles.thRight}>Total KM</th>
                            <th className={styles.thRight}>KM Akhir Periode</th>
                            <th className={styles.thRight}>
                              Last KM (Sebelumnya)
                            </th>
                            <th className={styles.thRight}>Baris</th>
                            <th>Status</th>
                            <th className={styles.thRight}>Print</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.with_cost.map((v, i) => {
                            const isSelected =
                              selectedVehicleId === v.vehicle_id;
                            return (
                              <tr
                                key={v.vehicle_id}
                                className={`${styles.tr} ${styles.trClickable} ${isSelected ? styles.trSelected : ""}`}
                                onClick={() => handleRowClick(v)}
                                title="Klik untuk buka logbook kendaraan ini"
                              >
                                <td className={styles.tdNo}>{i + 1}</td>
                                <td>
                                  <span className={styles.plate}>
                                    {v.plate_number}
                                  </span>
                                  <span className={styles.vDesc}>
                                    {v.description}
                                  </span>
                                </td>
                                <td className={styles.tdRight}>
                                  {formatRupiah(v.total_cost)}
                                </td>
                                <td className={styles.tdRight}>
                                  {v.total_km
                                    ? `${formatKm(v.total_km)} km`
                                    : "—"}
                                </td>
                                <td className={styles.tdRight}>
                                  {v.current_end_km !== null ? (
                                    <span className={styles.currentEndKm}>
                                      {formatKm(v.current_end_km)}
                                    </span>
                                  ) : (
                                    <span className={styles.muted}>—</span>
                                  )}
                                </td>
                                <td className={styles.tdRight}>
                                  {v.last_km !== null ? (
                                    <span className={styles.lastKmCell}>
                                      <span className={styles.lastKmValue}>
                                        {formatKm(v.last_km)}
                                      </span>
                                      <Badge variant="info" size="sm">
                                        {formatPeriode(
                                          v.last_km_month,
                                          v.last_km_year,
                                        )}
                                      </Badge>
                                    </span>
                                  ) : (
                                    <span className={styles.muted}>—</span>
                                  )}
                                </td>
                                <td className={styles.tdRight}>
                                  {v.detail_count}
                                </td>
                                <td>
                                  {v.is_balanced ? (
                                    <Badge variant="success" size="sm">
                                      Balance
                                    </Badge>
                                  ) : (
                                    <Badge variant="warning" size="sm">
                                      Belum
                                    </Badge>
                                  )}
                                </td>
                                <td className={styles.tdRight}>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      handlePrintOne(
                                        v.vehicle_id,
                                        {} as React.MouseEvent,
                                      ).catch((error) => {
                                        console.error("Print error:", error);
                                      });
                                    }}
                                    loading={printingId === v.vehicle_id}
                                    disabled={
                                      !v.is_balanced || printingId !== null
                                    }
                                    title={
                                      v.is_balanced
                                        ? "Print laporan kendaraan ini"
                                        : "Kalkulasi belum balance"
                                    }
                                  >
                                    <Printer size={13} />
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className={styles.tfootRow}>
                            <td colSpan={2} className={styles.tfootLabel}>
                              Total ({data.with_cost.length} kendaraan)
                            </td>
                            <td
                              className={`${styles.tdRight} ${styles.tfootVal}`}
                            >
                              {formatRupiah(data.total_cost_all)}
                            </td>
                            <td
                              className={`${styles.tdRight} ${styles.tfootVal}`}
                            >
                              {formatKm(data.total_km_all)} km
                            </td>
                            <td colSpan={5} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>

                {/* ── Kendaraan TANPA biaya ── */}
                <div className={styles.subSection}>
                  <div className={styles.subHeader}>
                    <span className={styles.subTitle}>
                      Kendaraan Tanpa Biaya
                    </span>
                    <Badge
                      variant={data.no_cost.length > 0 ? "warning" : "success"}
                      size="sm"
                    >
                      {data.no_cost.length} kendaraan
                    </Badge>
                  </div>

                  {data.no_cost.length === 0 ? (
                    <p className={styles.emptyNote}>
                      Semua kendaraan sudah memiliki data biaya. ✓
                    </p>
                  ) : (
                    <div className={styles.noCostGrid}>
                      {data.no_cost.map((v) => (
                        <div key={v.vehicle_id} className={styles.noCostCard}>
                          <Car size={14} className={styles.noCostIcon} />
                          <div>
                            <span className={styles.plate}>
                              {v.plate_number}
                            </span>
                            <span className={styles.vDesc}>
                              {v.description}
                            </span>
                            {v.last_km !== null && (
                              <span className={styles.noCostLastKm}>
                                Last KM: <strong>{formatKm(v.last_km)}</strong>{" "}
                                <Badge variant="info" size="sm">
                                  {formatPeriode(
                                    v.last_km_month,
                                    v.last_km_year,
                                  )}
                                </Badge>
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        <Modal
          isOpen={pendingZfExport !== null}
          onClose={() => !exportingZf && setPendingZfExport(null)}
          size="xl"
        >
          <Modal.Header
            title="Preview & Validasi Export ZF0002"
            subtitle="Periksa hasil sebelum file dibuat."
            onClose={() => !exportingZf && setPendingZfExport(null)}
          />
          <Modal.Body>
            <label className={styles.mergeChoice}>
              <input
                type="checkbox"
                checked={mergeZfDuplicates}
                onChange={(event) =>
                  setMergeZfDuplicates(event.target.checked)
                }
                disabled={exportingZf}
              />
              <span>
                <strong>Gabungkan data yang sama</strong>
                <small>
                  Default aktif. Penggabungan dilakukan per kendaraan, jenis
                  pemakai, kode CC/customer, dan keterangan.
                </small>
              </span>
            </label>

            {zfPreview && (
              <div className={styles.previewContent}>
                <div className={styles.previewSummary}>
                  <Badge
                    variant={zfPreview.all_valid ? "success" : "warning"}
                    size="sm"
                  >
                    {zfPreview.all_valid
                      ? "Validasi sesuai"
                      : "Validasi tidak sesuai"}
                  </Badge>
                  <span>{zfPreview.vehicles.length} kendaraan</span>
                  <span>
                    {zfPreview.vehicles.reduce(
                      (sum, vehicle) => sum + vehicle.original_count,
                      0,
                    )}{" "}
                    baris asli → {" "}
                    {zfPreview.vehicles.reduce(
                      (sum, vehicle) => sum + vehicle.result_count,
                      0,
                    )}{" "}
                    baris export
                  </span>
                </div>

                {zfPreview.vehicles.map((vehicle) => (
                  <section
                    key={vehicle.plate_number}
                    className={styles.previewVehicle}
                  >
                    <div className={styles.previewVehicleHeader}>
                      <strong>{vehicle.plate_number}</strong>
                      <span>
                        Baris: {vehicle.original_count} → {vehicle.result_count}
                      </span>
                      <span>
                        KM: {formatKm(vehicle.original_km)} → {" "}
                        {formatKm(vehicle.result_km)}
                      </span>
                      <span>
                        Rupiah: {formatRupiah(vehicle.original_cost)} → {" "}
                        {formatRupiah(vehicle.result_cost)}
                      </span>
                      <Badge
                        variant={vehicle.is_valid ? "success" : "warning"}
                        size="sm"
                      >
                        {vehicle.is_valid ? "Sesuai" : "Tidak sesuai"}
                      </Badge>
                    </div>
                    <div className={styles.previewTableWrap}>
                      <table className={styles.previewTable}>
                        <thead>
                          <tr>
                            <th>Jenis</th>
                            <th>Kode</th>
                            <th>Keterangan</th>
                            <th className={styles.thRight}>Asal</th>
                            <th className={styles.thRight}>KM</th>
                            <th className={styles.thRight}>Rupiah</th>
                          </tr>
                        </thead>
                        <tbody>
                          {vehicle.groups.map((group, index) => (
                            <tr
                              key={`${group.type}-${group.account}-${group.description}-${index}`}
                            >
                              <td>
                                {group.type === "customer"
                                  ? "Customer"
                                  : "Cost Center"}
                              </td>
                              <td>{group.account}</td>
                              <td>{group.description}</td>
                              <td className={styles.tdRight}>
                                {group.source_count} baris
                              </td>
                              <td className={styles.tdRight}>
                                {formatKm(group.km)}
                              </td>
                              <td className={styles.tdRight}>
                                {formatRupiah(group.cost_amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}
              </div>
            )}
          </Modal.Body>
          <Modal.Footer align="between">
            <span className={styles.previewFooterStatus}>
              {!zfPreview?.all_valid &&
                "Export diblokir karena total KM atau Rupiah tidak sesuai."}
            </span>
            <div className={styles.previewActions}>
              <Button
                variant="ghost"
                onClick={() => setPendingZfExport(null)}
                disabled={exportingZf}
              >
                Batal
              </Button>
              <Button
                onClick={handleConfirmZfExport}
                loading={exportingZf}
                disabled={!zfPreview?.all_valid}
              >
                Export {pendingZfExport?.type === "excel" ? "Excel" : "TXT"}
              </Button>
            </div>
          </Modal.Footer>
        </Modal>
      </div>
    );
  },
);

LogbookSummarySection.displayName = "LogbookSummarySection";
export default LogbookSummarySection;
