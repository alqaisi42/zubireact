"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/presentation/components/DataTable";
import { SearchableSelect } from "@/presentation/components/SearchableSelect";
import { useUser } from "@/contexts/UserContext";
import type {
  TimeSheetRow,
  ActivityOption,
  TimeSheetStatusOption,
  BillingStatusOption,
} from "@/application/usecases/timesheets";
import type {
  AttorneyOption,
  ClientOption,
  MatterOption,
} from "@/application/usecases/ratings";

type TableRow = {
  id: number;
  userName: string;
  clientName: string;
  matterName: string;
  date: string;
  cost: number;
  status: string;
  comments: string;
  billingStatus: string;
  attName: string;
  activityName: string;
  hours: number;
  active: string;
  timeDuration: number;
};

const columns = [
  { key: "userName", label: "User Name", type: "text" as const },
  { key: "clientName", label: "Client Name", type: "text" as const },
  { key: "matterName", label: "Matter Name", type: "text" as const },
  { key: "date", label: "Date", type: "text" as const },
  { key: "cost", label: "Cost", type: "number" as const },
  { key: "status", label: "Status", type: "text" as const },
  { key: "comments", label: "TimeSheet Comments", type: "text" as const },
  { key: "billingStatus", label: "Billing Status", type: "text" as const },
  { key: "attName", label: "Attorney Name", type: "text" as const },
  { key: "activityName", label: "Activity Name", type: "text" as const },
  { key: "hours", label: "Hours", type: "number" as const },
  { key: "active", label: "Active", type: "check" as const },
  { key: "timeDuration", label: "Time Duration", type: "number" as const },
  { key: "actions", label: "Actions", type: "action" as const, exportable: false },
] as const;

/** True when billing status is "Billed" (not "Not Billed" or "Unbilled"). */
function isBilledStatus(billingStatus: string): boolean {
  const s = String(billingStatus || "").toLowerCase();
  return s.includes("billed") && !s.includes("not") && !s.includes("un");
}

export default function TimeSheetPage() {
  const router = useRouter();
  const { user, isAttorney, canAccessAllTabs } = useUser();
  /** When false (lawyer/attorney), timesheet must show only current user's entries. */
  const restrictToCurrentUser = !canAccessAllTabs;
  const [rows, setRows] = useState<TableRow[]>([]);
  const [timesheets, setTimesheets] = useState<TimeSheetRow[]>([]);
  const [attorneys, setAttorneys] = useState<AttorneyOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [matters, setMatters] = useState<MatterOption[]>([]);
  const [activities, setActivities] = useState<ActivityOption[]>([]);
  const [timeSheetStatuses, setTimeSheetStatuses] = useState<TimeSheetStatusOption[]>([]);
  const [billingStatuses, setBillingStatuses] = useState<BillingStatusOption[]>([]);

  const [selectedAttorney, setSelectedAttorney] = useState<string>("");
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [selectedMatter, setSelectedMatter] = useState<string>("");
  const [selectedTimeSheetStatus, setSelectedTimeSheetStatus] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [fullPeriod, setFullPeriod] = useState<boolean>(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedForApproval, setSelectedForApproval] = useState<Set<number>>(new Set());
  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(
    new Set(columns.map((c) => c.key))
  );
  const [dateSortOrder, setDateSortOrder] = useState<"asc" | "desc">("desc");
  const [approvalPage, setApprovalPage] = useState(1);
  const approvalPageSize = 15;
  const [approvalSearch, setApprovalSearch] = useState<string>("");
  const [approvalDateFrom, setApprovalDateFrom] = useState<string>("");
  const [approvalDateTo, setApprovalDateTo] = useState<string>("");
  const [approvalFullPeriod, setApprovalFullPeriod] = useState<boolean>(false);

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const timeA = a.date ? new Date(a.date).getTime() : 0;
      const timeB = b.date ? new Date(b.date).getTime() : 0;
      if (dateSortOrder === "desc") return timeB - timeA;
      return timeA - timeB;
    });
    return copy;
  }, [rows, dateSortOrder]);

  async function loadOptions() {
    try {
      const [attorneysRes, clientsRes, activitiesRes, statusesRes, billingRes] =
        await Promise.all([
          fetch("/api/ratings?type=attorneys"),
          fetch("/api/ratings?type=clients"),
          fetch("/api/timesheets?type=activities"),
          fetch("/api/timesheets?type=timeSheetStatuses"),
          fetch("/api/timesheets?type=billingStatuses"),
        ]);

      const attorneysData = await attorneysRes.json();
      const clientsData = await clientsRes.json();
      const activitiesData = await activitiesRes.json();
      const statusesData = await statusesRes.json();
      const billingData = await billingRes.json();

      let loadedAttorneys = attorneysData.attorneys || [];
      
      // For lawyers (non-admin): filter attorney list to only current user and auto-select
      if (restrictToCurrentUser && user) {
        loadedAttorneys = loadedAttorneys.filter((a: AttorneyOption) => a.code === user.id);
        if (loadedAttorneys.length > 0) {
          setSelectedAttorney(String(user.id));
        }
      }
      
      setAttorneys(loadedAttorneys);
      if (clientsRes.ok) setClients(clientsData.clients);
      if (activitiesRes.ok) setActivities(activitiesData.activities);
      if (statusesRes.ok) setTimeSheetStatuses(statusesData.timeSheetStatuses || []);
      if (billingRes.ok) setBillingStatuses(billingData.billingStatuses || []);
    } catch (err) {
      console.error("Failed to load options", err);
    }
  }

  async function loadMatters(clientId?: string) {
    try {
      const url = clientId
        ? `/api/ratings?type=matters&clientId=${clientId}`
        : "/api/ratings?type=matters";
      const res = await fetch(url);
      const data = await res.json();

      if (res.ok) {
        setMatters(data.matters);
        if (!clientId) {
          setSelectedMatter("");
        }
      }
    } catch (err) {
      console.error("Failed to load matters", err);
    }
  }

  async function loadTimeSheets() {
    try {
      // Lawyers (non-admin) must only see their own timesheets; never fetch without user
      if (restrictToCurrentUser && !user) {
        setRows([]);
        setTimesheets([]);
        return;
      }

      setLoading(true);
      setError(null);

      const baseParams = new URLSearchParams();
      if (restrictToCurrentUser && user) {
        baseParams.append("userId", String(user.id));
      } else if (selectedAttorney) {
        baseParams.append("userId", selectedAttorney);
      }
      if (selectedClient) baseParams.append("clientId", selectedClient);
      if (selectedMatter) baseParams.append("matterId", selectedMatter);
      if (selectedTimeSheetStatus) baseParams.append("timeSheetStatusId", selectedTimeSheetStatus);
      if (!fullPeriod) {
        if (dateFrom) baseParams.append("dateFrom", dateFrom);
        if (dateTo) baseParams.append("dateTo", dateTo);
      }
      baseParams.append("fullPeriod", fullPeriod ? "true" : "false");

      const fetchPageSize = fullPeriod ? 500 : 50;
      let list: TimeSheetRow[] = [];
      let page = 1;
      let total = 0;

      do {
        const params = new URLSearchParams(baseParams);
        params.append("page", String(page));
        params.append("pageSize", String(fetchPageSize));

        const res = await fetch(`/api/timesheets?${params.toString()}`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data?.error || "Failed to load timesheets");
        }

        const chunk = data.timesheets as TimeSheetRow[];
        total = Number(data.total) ?? 0;
        list = list.concat(chunk);

        const hasMore = fullPeriod && chunk.length === fetchPageSize && list.length < total;
        if (!hasMore) break;
        page += 1;
      } while (true);

      setTimesheets(list);

      const mapped: TableRow[] = list.map((t) => ({
        id: t.id,
        userName: t.userName ?? "",
        clientName: t.clientName ?? "",
        matterName: t.matterName ?? "",
        date: t.date,
        cost: t.cost,
        status: t.timeSheetStatus ?? "",
        comments: t.comments ?? "",
        billingStatus: t.billingStatus ?? "",
        attName: t.attName ?? "",
        activityName: t.activityName ?? "",
        hours: t.hours,
        active: t.active ? "✓" : "",
        timeDuration: t.timeDuration,
      }));

      setRows(mapped);
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, [user?.id, restrictToCurrentUser]);

  useEffect(() => {
    // For lawyers, only load after user is available so we always filter by current user
    if (restrictToCurrentUser && !user) return;
    if (!user) return;
    loadTimeSheets();
  }, [user, restrictToCurrentUser, selectedAttorney, selectedClient, selectedMatter, selectedTimeSheetStatus, dateFrom, dateTo, fullPeriod]);

  useEffect(() => {
    loadMatters(selectedClient || undefined);
  }, [selectedClient]);

  function openEditDialog(id?: number) {
    if (id) {
      router.push(`/main/timesheet/${id}`);
    } else {
      router.push("/main/timesheet/new");
    }
  }

  async function handleClearFilters() {
    // Lawyers always keep attorney filter on themselves
    if (!restrictToCurrentUser) setSelectedAttorney("");
    setSelectedClient("");
    setSelectedMatter("");
    setSelectedTimeSheetStatus("");
    setDateFrom("");
    setDateTo("");
    setFullPeriod(false);
    setTimeout(async () => {
      await loadTimeSheets();
    }, 100);
  }

  async function handleDeleteTimeSheet(id: number) {
    const timesheet = timesheets.find((t) => t.id === id);
    if (timesheet && isBilledStatus(timesheet.billingStatus ?? "")) {
      setError("Billed timesheets cannot be deleted.");
      return;
    }
    if (!window.confirm("Delete this timesheet?")) return;

    // For attorneys: verify they can only delete their own timesheets
    if (isAttorney && user) {
      if (timesheet && timesheet.userId !== user.id) {
        setError("You can only delete your own timesheets");
        return;
      }
    }

    try {
      setError(null);
      const res = await fetch(`/api/timesheets/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to delete timesheet");
      }
      await loadTimeSheets();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    }
  }

  async function handleApproveEntries() {
    setIsApproveOpen(true);
    setSelectedForApproval(new Set());
    setApprovalPage(1);
  }

  async function loadApprovalData() {
    try {
      // Only use Matter and Attorney filters for approval query
      const params = new URLSearchParams();
      if (selectedAttorney) params.append("userId", selectedAttorney);
      if (selectedMatter) params.append("matterId", selectedMatter);
      // Note: Client filter is NOT used for approval query
      
      // Add date filters
      if (!approvalFullPeriod) {
        if (approvalDateFrom) params.append("dateFrom", approvalDateFrom);
        if (approvalDateTo) params.append("dateTo", approvalDateTo);
      }
      params.append("fullPeriod", approvalFullPeriod ? "true" : "false");

      const res = await fetch(`/api/timesheets?type=forApproval&${params.toString()}`);
      const data = await res.json();

      if (res.ok) {
        const list = data.timesheets as TimeSheetRow[];
        setTimesheets(list);
        setApprovalPage(1); // Reset to first page when loading new data
      }
    } catch (err) {
      console.error("Failed to load approval data", err);
    }
  }

  async function handleApproveSelected() {
    if (selectedForApproval.size === 0) {
      setError("Please select at least one entry to approve");
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const res = await fetch("/api/timesheets", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ids: Array.from(selectedForApproval),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to approve entries");
      }

      setIsApproveOpen(false);
      setSelectedForApproval(new Set());
      await loadTimeSheets();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="text-base font-semibold text-zinc-900">TimeSheet</h1>
        <div className="flex gap-2">
          <button
            className={`rounded border border-zinc-300 px-3 py-1.5 text-sm ${
              selectedMatter
                ? "bg-white text-zinc-700 hover:bg-zinc-50"
                : "bg-zinc-100 text-zinc-400 cursor-not-allowed"
            }`}
            onClick={handleApproveEntries}
            disabled={!selectedMatter}
          >
            Approve Entries
          </button>
          <button
            type="button"
            className="rounded bg-red-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-900"
            onClick={loadTimeSheets}
          >
            Get Data
          </button>
          <button
            className="rounded bg-red-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-900"
            onClick={() => openEditDialog()}
          >
            Edit / Add New Time Sheet
          </button>
        </div>
      </header>

      <div className="px-4 py-3 space-y-4">
        <div className="grid grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Attorney</label>
            <SearchableSelect
              options={[
                { value: "", label: "Filter by user" },
                ...attorneys.map((a) => ({ value: String(a.code), label: a.name })),
              ]}
              value={restrictToCurrentUser && user ? String(user.id) : selectedAttorney}
              onChange={setSelectedAttorney}
              placeholder="Filter by user"
              disabled={restrictToCurrentUser}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Clients</label>
            <SearchableSelect
              options={[
                { value: "", label: "Filter by Client" },
                ...clients.map((c) => ({ value: String(c.code), label: c.name })),
              ]}
              value={selectedClient}
              onChange={(value) => {
                setSelectedClient(value);
                setSelectedMatter("");
              }}
              placeholder="Filter by Client"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Matter</label>
            <SearchableSelect
              options={[
                { value: "", label: "Filter by option" },
                ...matters.map((m) => ({ value: String(m.code), label: m.name })),
              ]}
              value={selectedMatter}
              onChange={setSelectedMatter}
              placeholder="Filter by option"
              disabled={!selectedClient}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Time Sheet Status</label>
            <SearchableSelect
              options={[
                { value: "", label: "Filter by Status" },
                ...timeSheetStatuses.map((s) => ({
                  value: String(s.value),
                  label: s.label,
                })),
              ]}
              value={selectedTimeSheetStatus}
              onChange={setSelectedTimeSheetStatus}
              placeholder="Filter by Status"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Date From</label>
            <input
              type="date"
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
              value={dateFrom.includes("T") ? dateFrom.slice(0, 10) : dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              disabled={fullPeriod}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Date To</label>
            <input
              type="date"
              className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
              value={dateTo.includes("T") ? dateTo.slice(0, 10) : dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              disabled={fullPeriod}
            />
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 h-9">
              <input
                type="checkbox"
                checked={fullPeriod}
                onChange={(e) => setFullPeriod(e.target.checked)}
                className="rounded border-zinc-300"
              />
              <span>Full Period</span>
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            className="rounded border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            onClick={handleClearFilters}
          >
            Clear Filters
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-zinc-600">Loading timesheets...</p>
        ) : (
          <DataTable
            columns={columns as any}
            rows={sortedRows}
            visibleColumns={visibleColumns}
            onVisibleColumnsChange={setVisibleColumns}
            renderHeader={({ column }) => {
              if (column.key !== "date") return column.label;
              return (
                <span className="inline-flex items-center gap-1">
                  {column.label}
                  <span className="inline-flex flex-col leading-none">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDateSortOrder("asc");
                      }}
                      title="Sort ascending (oldest first)"
                      className={`p-0.5 rounded hover:bg-zinc-200 ${dateSortOrder === "asc" ? "bg-zinc-200 text-zinc-900" : "text-zinc-400"}`}
                      aria-label="Sort date ascending"
                    >
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M5 12l5-5 5 5H5z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDateSortOrder("desc");
                      }}
                      title="Sort descending (newest first)"
                      className={`p-0.5 rounded hover:bg-zinc-200 -mt-px ${dateSortOrder === "desc" ? "bg-zinc-200 text-zinc-900" : "text-zinc-400"}`}
                      aria-label="Sort date descending"
                    >
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M15 8l-5 5-5-5h10z" />
                      </svg>
                    </button>
                  </span>
                </span>
              );
            }}
            renderCell={({ row, column }) => {
              if (column.key === ("actions" as any)) {
                const timesheet = timesheets.find((t) => t.id === row.id);
                const canEdit = !isAttorney || (isAttorney && user && timesheet && timesheet.userId === user.id);
                const billed = timesheet ? isBilledStatus(timesheet.billingStatus ?? "") : false;
                
                if (!canEdit) {
                  return null;
                }
                
                if (billed) {
                  return (
                    <span className="text-xs text-zinc-500" title="Billed timesheets cannot be edited or deleted">
                      —
                    </span>
                  );
                }
                
                return (
                  <div className="flex gap-2">
                    <button
                      className="rounded border border-zinc-300 px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-50"
                      onClick={() => router.push(`/main/timesheet/${row.id}`)}
                    >
                      Edit
                    </button>
                    <button
                      className="rounded bg-red-800 px-2 py-1 text-xs text-white hover:bg-red-900"
                      onClick={() => handleDeleteTimeSheet(row.id)}
                    >
                      Delete
                    </button>
                  </div>
                );
              }
              if (column.key === "status") {
                const status = String(row.status || "").toLowerCase();
                let bgColor = "bg-zinc-50 text-zinc-700 border-zinc-200";
                if (status.includes("opened")) {
                  bgColor = "bg-blue-50 text-blue-700 border-blue-200";
                } else if (status.includes("waiting") || status.includes("approval")) {
                  bgColor = "bg-yellow-50 text-yellow-700 border-yellow-200";
                } else if (status.includes("closed")) {
                  bgColor = "bg-green-50 text-green-700 border-green-200";
                } else if (status.includes("rejected") || status.includes("cancelled")) {
                  bgColor = "bg-red-50 text-red-700 border-red-200";
                }
                return (
                  <span className={`inline-flex items-center justify-center rounded-md border px-3 py-1.5 text-xs font-semibold leading-none ${bgColor}`}>
                    {row.status || ""}
                  </span>
                );
              }
              if (column.key === "billingStatus") {
                const billingStatus = String(row.billingStatus || "").toLowerCase();
                let bgColor = "bg-zinc-50 text-zinc-700 border-zinc-200";
                if (billingStatus.includes("not billed") || billingStatus.includes("unbilled")) {
                  bgColor = "bg-orange-50 text-orange-700 border-orange-200";
                } else if (billingStatus.includes("billed")) {
                  bgColor = "bg-green-50 text-green-700 border-green-200";
                } else if (billingStatus.includes("paid")) {
                  bgColor = "bg-blue-50 text-blue-700 border-blue-200";
                } else if (billingStatus.includes("pending")) {
                  bgColor = "bg-yellow-50 text-yellow-700 border-yellow-200";
                }
                return (
                  <span className={`inline-flex items-center justify-center rounded-md border px-3 py-1.5 text-xs font-semibold leading-none ${bgColor}`}>
                    {row.billingStatus || ""}
                  </span>
                );
              }
              return undefined;
            }}
          />
        )}
      </div>


      {isApproveOpen && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-6xl rounded-md bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Approve Time sheet by matter
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => {
                  setIsApproveOpen(false);
                  setSelectedForApproval(new Set());
                }}
              >
                ×
              </button>
            </div>

            <div className="mb-4 flex items-center gap-2">
              <button
                type="button"
                className="rounded bg-red-800 px-4 py-2 text-sm font-medium text-white hover:bg-red-900"
                onClick={loadApprovalData}
              >
                Load Entries
              </button>
              <button
                type="button"
                className="rounded border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                onClick={() => {
                  // First filter to "Waiting for Approval" only, then apply search filter
                  const waitingOnly = timesheets.filter((ts) => {
                    const status = String(ts.timeSheetStatus || "").toLowerCase();
                    return status.includes("waiting") && status.includes("approval");
                  });

                  const filteredForSelect = approvalSearch.trim()
                    ? waitingOnly.filter((ts) => {
                        const searchLower = approvalSearch.toLowerCase();
                        return (
                          String(ts.userName || "").toLowerCase().includes(searchLower) ||
                          String(ts.date || "").toLowerCase().includes(searchLower) ||
                          String(ts.timeDuration || "").toLowerCase().includes(searchLower) ||
                          String(ts.cost || "").toLowerCase().includes(searchLower) ||
                          String(ts.comments || "").toLowerCase().includes(searchLower) ||
                          String(ts.timeSheetStatus || "").toLowerCase().includes(searchLower) ||
                          String(ts.billingStatus || "").toLowerCase().includes(searchLower)
                        );
                      })
                    : waitingOnly;

                  if (
                    filteredForSelect.length > 0 &&
                    filteredForSelect.every((t) => selectedForApproval.has(t.id))
                  ) {
                    // Unselect all filtered
                    const newSet = new Set(selectedForApproval);
                    filteredForSelect.forEach((t) => newSet.delete(t.id));
                    setSelectedForApproval(newSet);
                  } else {
                    // Select all filtered
                    const newSet = new Set(selectedForApproval);
                    filteredForSelect.forEach((t) => newSet.add(t.id));
                    setSelectedForApproval(newSet);
                  }
                }}
                disabled={timesheets.length === 0}
              >
                {(() => {
                  const waitingOnly = timesheets.filter((ts) => {
                    const status = String(ts.timeSheetStatus || "").toLowerCase();
                    return status.includes("waiting") && status.includes("approval");
                  });

                  const filteredForSelect = approvalSearch.trim()
                    ? waitingOnly.filter((ts) => {
                        const searchLower = approvalSearch.toLowerCase();
                        return (
                          String(ts.userName || "").toLowerCase().includes(searchLower) ||
                          String(ts.date || "").toLowerCase().includes(searchLower) ||
                          String(ts.timeDuration || "").toLowerCase().includes(searchLower) ||
                          String(ts.cost || "").toLowerCase().includes(searchLower) ||
                          String(ts.comments || "").toLowerCase().includes(searchLower) ||
                          String(ts.timeSheetStatus || "").toLowerCase().includes(searchLower) ||
                          String(ts.billingStatus || "").toLowerCase().includes(searchLower)
                        );
                      })
                    : waitingOnly;
                  return filteredForSelect.length > 0 &&
                    filteredForSelect.every((t) => selectedForApproval.has(t.id))
                    ? "Unselect All"
                    : "Select All";
                })()}
              </button>
            </div>

            {/* Search Box */}
            <div className="mb-4">
              <div className="relative w-64">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
                  />
                </svg>
                <input
                  type="text"
                  placeholder="Search..."
                  value={approvalSearch}
                  onChange={(e) => {
                    setApprovalSearch(e.target.value);
                    setApprovalPage(1); // Reset to first page when searching
                  }}
                  className="w-full rounded border border-zinc-300 bg-white px-7 py-1.5 text-sm text-zinc-900 shadow-sm focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                />
              </div>
            </div>

            {/* Date Filters */}
            <div className="mb-4 grid grid-cols-3 gap-4 items-end">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">Date From</label>
                <input
                  type="date"
                  className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                  value={approvalDateFrom.includes("T") ? approvalDateFrom.slice(0, 10) : approvalDateFrom}
                  onChange={(e) => setApprovalDateFrom(e.target.value)}
                  disabled={approvalFullPeriod}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">Date To</label>
                <input
                  type="date"
                  className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                  value={approvalDateTo.includes("T") ? approvalDateTo.slice(0, 10) : approvalDateTo}
                  onChange={(e) => setApprovalDateTo(e.target.value)}
                  disabled={approvalFullPeriod}
                />
              </div>

              <div className="space-y-1">
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 h-9">
                  <input
                    type="checkbox"
                    checked={approvalFullPeriod}
                    onChange={(e) => setApprovalFullPeriod(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  <span>Full Period</span>
                </label>
              </div>
            </div>

            <div className="overflow-auto">
              {(() => {
                // First, filter to show ONLY "Waiting for Approval" status
                const waitingForApprovalOnly = timesheets.filter((ts) => {
                  const status = String(ts.timeSheetStatus || "").toLowerCase();
                  return status.includes("waiting") && status.includes("approval");
                });

                // Then, filter based on search
                const filteredTimesheets = waitingForApprovalOnly.filter((ts) => {
                  if (!approvalSearch.trim()) return true;
                  const searchLower = approvalSearch.toLowerCase();
                  return (
                    String(ts.userName || "").toLowerCase().includes(searchLower) ||
                    String(ts.date || "").toLowerCase().includes(searchLower) ||
                    String(ts.timeDuration || "").toLowerCase().includes(searchLower) ||
                    String(ts.cost || "").toLowerCase().includes(searchLower) ||
                    String(ts.comments || "").toLowerCase().includes(searchLower) ||
                    String(ts.timeSheetStatus || "").toLowerCase().includes(searchLower) ||
                    String(ts.billingStatus || "").toLowerCase().includes(searchLower)
                  );
                });

                const totalPages = Math.max(1, Math.ceil(filteredTimesheets.length / approvalPageSize));
                const currentPage = Math.min(approvalPage, totalPages);
                const startIndex = (currentPage - 1) * approvalPageSize;
                const endIndex = startIndex + approvalPageSize;
                const pageTimesheets = filteredTimesheets.slice(startIndex, endIndex);
                const allPageSelected = pageTimesheets.length > 0 && pageTimesheets.every((t) => selectedForApproval.has(t.id));

                return (
                  <>
                    <table className="min-w-full border-collapse text-xs">
                      <thead className="bg-zinc-50">
                        <tr>
                          <th className="border-b border-zinc-200 px-2 py-2 text-left">
                            <input
                              type="checkbox"
                              checked={allPageSelected}
                              onChange={(e) => {
                                const newSet = new Set(selectedForApproval);
                                if (e.target.checked) {
                                  pageTimesheets.forEach((t) => newSet.add(t.id));
                                } else {
                                  pageTimesheets.forEach((t) => newSet.delete(t.id));
                                }
                                setSelectedForApproval(newSet);
                              }}
                            />
                          </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      Attorney
                    </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      Date
                    </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      Duration
                    </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      Cost
                    </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      Comments
                    </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      Status
                    </th>
                    <th className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-500">
                      BillingStatus
                    </th>
                  </tr>
                        </thead>
                        <tbody>
                          {pageTimesheets.map((ts, index) => (
                            <tr
                              key={ts.id}
                              className={`border-b border-zinc-200 ${
                                index % 2 === 0 ? "bg-white" : "bg-zinc-50"
                              } hover:bg-zinc-100`}
                            >
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={selectedForApproval.has(ts.id)}
                          onChange={(e) => {
                            const newSet = new Set(selectedForApproval);
                            if (e.target.checked) {
                              newSet.add(ts.id);
                            } else {
                              newSet.delete(ts.id);
                            }
                            setSelectedForApproval(newSet);
                          }}
                        />
                      </td>
                      <td className="px-2 py-2 text-zinc-700">{ts.userName}</td>
                      <td className="px-2 py-2 text-zinc-700">{ts.date}</td>
                      <td className="px-2 py-2 text-zinc-700">{ts.timeDuration}</td>
                      <td className="px-2 py-2 text-zinc-700">{ts.cost}</td>
                      <td className="px-2 py-2 text-zinc-700">{ts.comments}</td>
                      <td className="px-2 py-2">
                        {(() => {
                          const status = String(ts.timeSheetStatus || "").toLowerCase();
                          let bgColor = "bg-zinc-50 text-zinc-700 border-zinc-200";
                          if (status.includes("opened")) {
                            bgColor = "bg-blue-50 text-blue-700 border-blue-200";
                          } else if (status.includes("waiting") || status.includes("approval")) {
                            bgColor = "bg-yellow-50 text-yellow-700 border-yellow-200";
                          } else if (status.includes("closed")) {
                            bgColor = "bg-green-50 text-green-700 border-green-200";
                          } else if (status.includes("rejected") || status.includes("cancelled")) {
                            bgColor = "bg-red-50 text-red-700 border-red-200";
                          }
                          return (
                            <span className={`inline-flex items-center justify-center rounded-md border px-3 py-1.5 text-xs font-semibold leading-none ${bgColor}`}>
                              {ts.timeSheetStatus || ""}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-2 py-2">
                        {(() => {
                          const billingStatus = String(ts.billingStatus || "").toLowerCase();
                          let bgColor = "bg-zinc-50 text-zinc-700 border-zinc-200";
                          if (billingStatus.includes("not billed") || billingStatus.includes("unbilled")) {
                            bgColor = "bg-orange-50 text-orange-700 border-orange-200";
                          } else if (billingStatus.includes("billed")) {
                            bgColor = "bg-green-50 text-green-700 border-green-200";
                          } else if (billingStatus.includes("paid")) {
                            bgColor = "bg-blue-50 text-blue-700 border-blue-200";
                          } else if (billingStatus.includes("pending")) {
                            bgColor = "bg-yellow-50 text-yellow-700 border-yellow-200";
                          }
                          return (
                            <span className={`inline-flex items-center justify-center rounded-md border px-3 py-1.5 text-xs font-semibold leading-none ${bgColor}`}>
                              {ts.billingStatus || ""}
                            </span>
                          );
                        })()}
                      </td>
                            </tr>
                          ))}
                          {pageTimesheets.length === 0 && (
                            <tr>
                              <td
                                className="px-2 py-6 text-center text-xs text-zinc-500"
                                colSpan={8}
                              >
                                No data found.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                      <div className="mt-3 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs text-zinc-600">
                        <div>
                          Showing{" "}
                          {pageTimesheets.length === 0
                            ? 0
                            : startIndex + 1}{" "}
                          -{" "}
                          {Math.min(endIndex, filteredTimesheets.length)} of{" "}
                          {filteredTimesheets.length} rows
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40"
                            disabled={currentPage === 1}
                            onClick={() => setApprovalPage((p) => Math.max(1, p - 1))}
                          >
                            Previous
                          </button>
                          <span>
                            Page {currentPage} of {totalPages}
                          </span>
                          <button
                            type="button"
                            className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40"
                            disabled={currentPage === totalPages}
                            onClick={() =>
                              setApprovalPage((p) => Math.min(totalPages, p + 1))
                            }
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="rounded border border-red-800 px-4 py-2 text-sm text-red-800 hover:bg-red-50"
                onClick={() => {
                  setIsApproveOpen(false);
                  setSelectedForApproval(new Set());
                  setApprovalSearch("");
                  setApprovalDateFrom("");
                  setApprovalDateTo("");
                  setApprovalFullPeriod(false);
                  setApprovalPage(1);
                }}
              >
                Close
              </button>
              <button
                type="button"
                disabled={isSubmitting || selectedForApproval.size === 0}
                className="rounded bg-red-800 px-4 py-2 text-sm font-medium text-white hover:bg-red-900 disabled:opacity-70"
                onClick={handleApproveSelected}
              >
                {isSubmitting ? "Approving..." : "Approve Selected rows"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
