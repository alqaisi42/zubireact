"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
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
  { key: "id", label: "ID", type: "number" as const },
  { key: "userName", label: "UserName", type: "text" as const },
  { key: "date", label: "Date", type: "text" as const },
  { key: "matterName", label: "Matter Name", type: "text" as const },
  { key: "clientName", label: "Client Name", type: "text" as const },
  { key: "billingStatus", label: "Billing Status", type: "text" as const },
  { key: "cost", label: "Cost", type: "number" as const },
] as const;

export default function TimeSheetDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const { user, isAttorney, canAccessAllTabs } = useUser();
  const restrictToCurrentUser = !canAccessAllTabs;
  const id = params.id === "new" ? null : Number(params.id);

  /** True when billing status is "Billed" (not "Not Billed" or "Unbilled"). */
  function isBilledStatus(billingStatus: string): boolean {
    const s = String(billingStatus || "").toLowerCase();
    return s.includes("billed") && !s.includes("not") && !s.includes("un");
  }

  const [timesheets, setTimesheets] = useState<TimeSheetRow[]>([]);
  const [attorneys, setAttorneys] = useState<AttorneyOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [matters, setMatters] = useState<MatterOption[]>([]);
  const [activities, setActivities] = useState<ActivityOption[]>([]);
  const [timeSheetStatuses, setTimeSheetStatuses] = useState<TimeSheetStatusOption[]>([]);
  const [billingStatuses, setBillingStatuses] = useState<BillingStatusOption[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    attorneyId: "",
    clientId: "",
    matterId: "",
    activityId: "",
    timeDuration: "",
    hours: "",
    cost: "",
    timeSheetStatusId: "",
    comments: "",
    active: true,
    attName: "",
    billingStatusId: "",
  });

  const [clientName, setClientName] = useState<string>("");
  const [isDateReadOnly, setIsDateReadOnly] = useState(false);
  const [selectedTimeSheetId, setSelectedTimeSheetId] = useState<number | null>(null);
  const [selectedTimeSheetActivityId, setSelectedTimeSheetActivityId] = useState<number | null>(null);
  const [originalTimeSheetStatusId, setOriginalTimeSheetStatusId] = useState<number | null>(null);

  useEffect(() => {
    loadOptions();
    if (id) {
      loadTimeSheet(id);
    } else {
      loadTimeSheets();
      // Set default status to "Opened" for new timesheet
      setDefaultOpenedStatus();
      // For lawyers: auto-set their user ID for new timesheets
      if (restrictToCurrentUser && user && !form.attorneyId) {
        setForm((f) => ({ ...f, attorneyId: String(user.id) }));
      }
    }
  }, [id]);

  useEffect(() => {
    // Set default status when statuses are loaded and it's a new timesheet
    if (!id && timeSheetStatuses.length > 0 && !form.timeSheetStatusId) {
      setDefaultOpenedStatus();
    }
  }, [timeSheetStatuses, id]);

  useEffect(() => {
    // For lawyers: auto-set their user ID when user is loaded (for new timesheets) and load their timesheets
    if (restrictToCurrentUser && user && !id) {
      if (!form.attorneyId) {
        setForm((f) => ({ ...f, attorneyId: String(user.id) }));
      }
      loadTimeSheets();
    }
  }, [restrictToCurrentUser, user?.id, id]);

  useEffect(() => {
    if (form.clientId) {
      loadMatters(Number(form.clientId));
      const client = clients.find((c) => String(c.code) === form.clientId);
      if (client) {
        setClientName(client.name);
      }
    } else {
      setClientName("");
      setMatters([]);
    }
  }, [form.clientId, clients]);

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

      const [attorneysData, clientsData, activitiesData, statusesData, billingData] =
        await Promise.all([
          attorneysRes.json(),
          clientsRes.json(),
          activitiesRes.json(),
          statusesRes.json(),
          billingRes.json(),
        ]);

      let loadedAttorneys = attorneysData.attorneys || [];
      
      // For lawyers: filter to show only themselves and auto-select
      if (restrictToCurrentUser && user) {
        loadedAttorneys = loadedAttorneys.filter((a: AttorneyOption) => a.code === user.id);
        if (loadedAttorneys.length > 0 && !form.attorneyId) {
          setForm((f) => ({ ...f, attorneyId: String(user.id) }));
        }
      }
      
      setAttorneys(loadedAttorneys);
      if (clientsRes.ok) setClients(clientsData.clients || []);
      if (activitiesRes.ok) setActivities(activitiesData.activities || []);
      if (statusesRes.ok) setTimeSheetStatuses(statusesData.timeSheetStatuses || []);
      if (billingRes.ok) setBillingStatuses(billingData.billingStatuses || []);
    } catch (err) {
      console.error("Failed to load options", err);
    }
  }

  async function loadTimeSheet(timesheetId: number) {
    try {
      setLoading(true);
      const res = await fetch(`/api/timesheets/${timesheetId}`);
      const data = await res.json();

      if (res.ok && data.timesheet) {
        const ts = data.timesheet as TimeSheetRow;
        
        // For lawyers: block editing someone else's timesheet
        if (restrictToCurrentUser && user && ts.userId !== user.id) {
          setError("You can only edit your own timesheets");
          router.push("/main/timesheet");
          return;
        }
        // Billed timesheets cannot be edited
        if (isBilledStatus(ts.billingStatus ?? "")) {
          setError("This timesheet is billed and cannot be edited.");
          router.push("/main/timesheet");
          return;
        }
        
        // Use date only (YYYY-MM-DD)
        const dateValue = ts.date 
          ? ts.date.slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        
        // For lawyers: always show their own ID when editing
        const attorneyId = restrictToCurrentUser && user ? String(user.id) : String(ts.userId ?? "");
        
        setForm({
          date: dateValue,
          attorneyId: attorneyId,
          clientId: String(ts.clientId ?? ""),
          matterId: String(ts.matterId ?? ""),
          activityId: String(ts.activityId ?? ""),
          timeDuration: String(ts.timeDuration),
          hours: String(ts.hours),
          cost: String(ts.cost),
          timeSheetStatusId: String(ts.timeSheetStatusId ?? ""),
          comments: ts.comments ?? "",
          active: ts.active,
          attName: ts.attName ?? "",
          billingStatusId: String(ts.billingStatusId ?? ""),
        });
        setClientName(ts.clientName ?? "");
        setIsDateReadOnly(true);
        setSelectedTimeSheetId(timesheetId); // Store ID for update
        setSelectedTimeSheetActivityId(ts.activityId ?? null); // Store activityId from loaded timesheet
        setOriginalTimeSheetStatusId(ts.timeSheetStatusId ?? null); // Store original status for attorneys
        if (ts.clientId) {
          await loadMatters(ts.clientId);
        }
        // Don't override cost from timesheet data - use the cost from the timesheet itself
        // Only load cost if it's missing or zero
        if (!ts.cost || ts.cost === 0) {
          await handleGetUserCost(String(ts.userId ?? ""), String(ts.matterId ?? ""));
        }
        await loadTimeSheets({
          userId: String(ts.userId ?? ""),
          clientId: String(ts.clientId ?? ""),
          matterId: String(ts.matterId ?? ""),
        });
      }
    } catch (err) {
      console.error("Failed to load timesheet", err);
      setError("Failed to load timesheet");
    } finally {
      setLoading(false);
    }
  }

  async function loadMatters(clientId?: number) {
    try {
      const params = new URLSearchParams();
      if (clientId) params.append("clientId", String(clientId));
      const res = await fetch(`/api/ratings?type=matters&${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setMatters(data.matters || []);
      }
    } catch (err) {
      console.error("Failed to load matters", err);
    }
  }

  async function loadTimeSheets(overrides?: { userId?: string; clientId?: string; matterId?: string }) {
    try {
      // Lawyers: only load timesheets for current user
      if (restrictToCurrentUser && !user) {
        setTimesheets([]);
        return;
      }
      setLoading(true);
      const params = new URLSearchParams();
      const userId = overrides?.userId ?? form.attorneyId;
      const clientId = overrides?.clientId ?? form.clientId;
      const matterId = overrides?.matterId ?? form.matterId;
      if (restrictToCurrentUser && user) {
        params.append("userId", String(user.id));
      } else if (userId) {
        params.append("userId", userId);
      }
      if (clientId) params.append("clientId", clientId);
      if (matterId) params.append("matterId", matterId);

      const res = await fetch(`/api/timesheets?${params.toString()}`);
      const data = await res.json();

      if (res.ok) {
        const list = (data.timesheets || []) as TimeSheetRow[];
        setTimesheets(list);
      }
    } catch (err) {
      console.error("Failed to load timesheets", err);
      setError("Failed to load timesheets");
    } finally {
      setLoading(false);
    }
  }

  function setDefaultOpenedStatus() {
    // Find "Opened" status ID to display to user
    const openedStatus = timeSheetStatuses.find(
      (s) => s.label.toLowerCase() === "opened"
    );
    if (openedStatus) {
      setForm((f) => ({ ...f, timeSheetStatusId: String(openedStatus.value) }));
    }
  }

  async function handleGetUserCost(userId: string, matterId?: string) {
    if (!userId) return;
    try {
      // If matterId is provided, get rating from MatterRatings, otherwise get from Users
      if (matterId && matterId !== "") {
        // Get rating from MatterRatings API
        const res = await fetch(`/api/ratings?matterId=${matterId}&userId=${userId}`);
        const data = await res.json();
        if (res.ok && data.ratings && data.ratings.length > 0) {
          const rating = data.ratings[0];
          if (rating.hourlyRating) {
            setForm((f) => ({ ...f, cost: String(rating.hourlyRating) }));
            return;
          }
        }
      }
      // Fallback to user cost if no matter rating found
      const res = await fetch(`/api/timesheets?type=userCost&userId=${userId}`);
      const data = await res.json();
      if (res.ok && data.cost) {
        setForm((f) => ({ ...f, cost: String(data.cost) }));
      }
    } catch (err) {
      console.error("Failed to load user cost", err);
    }
  }

  async function handleSaveTimeSheet(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      // Determine if we're updating or creating a new timesheet
      // Priority: id from URL (if editing existing timesheet) > selectedTimeSheetId (if selected from table) > null (new timesheet)
      const timesheetIdToUpdate = id || selectedTimeSheetId;
      const isUpdate = !!timesheetIdToUpdate;
      const url = isUpdate ? `/api/timesheets/${timesheetIdToUpdate}` : "/api/timesheets";
      const method = isUpdate ? "PUT" : "POST";
      
      console.log(`[handleSaveTimeSheet] isUpdate=${isUpdate}, timesheetIdToUpdate=${timesheetIdToUpdate}, id=${id}, selectedTimeSheetId=${selectedTimeSheetId}, method=${method}`);
      
      if (isUpdate && !timesheetIdToUpdate) {
        throw new Error("Invalid timesheet ID for update");
      }

      // For update: get activityId from selected timesheet in table or from form
      // Activity ID comes from the timesheet table, not from form dropdown
      // Default to activityId = 1 if not found
      let activityIdToSend: number = 1; // Default value
      
      if (timesheetIdToUpdate) {
        // When updating, get activityId from:
        // 1. Selected timesheet from table (selectedTimeSheetActivityId)
        // 2. Timesheet in filtered table matching the ID
        // 3. Form value as fallback
        // 4. Default to 1
        
        if (selectedTimeSheetActivityId) {
          // Use activityId from selected timesheet in table
          activityIdToSend = selectedTimeSheetActivityId;
        } else {
          // Try to find timesheet in filtered table matching the ID
          const matchingTimesheet = timesheets.find((ts) => ts.id === timesheetIdToUpdate);
          if (matchingTimesheet && matchingTimesheet.activityId) {
            activityIdToSend = matchingTimesheet.activityId;
          } else if (form.activityId) {
            // Fallback to form value
            activityIdToSend = Number(form.activityId);
          }
          // Otherwise use default value of 1
        }
      } else {
        // For new timesheet, get activityId from timesheet in the filtered table
        // Filter timesheets based on Attorney, Client, Matter to get matching activityId
        let matchingTimesheet: TimeSheetRow | undefined;
        
        if (form.attorneyId && form.clientId && form.matterId) {
          // Try to find timesheet matching all three filters
          matchingTimesheet = timesheets.find(
            (ts) =>
              ts.userId === Number(form.attorneyId) &&
              ts.clientId === Number(form.clientId) &&
              ts.matterId === Number(form.matterId)
          );
        } else if (form.attorneyId && form.matterId) {
          // Try to find timesheet matching Attorney and Matter
          matchingTimesheet = timesheets.find(
            (ts) =>
              ts.userId === Number(form.attorneyId) &&
              ts.matterId === Number(form.matterId)
          );
        } else if (form.attorneyId && form.clientId) {
          // Try to find timesheet matching Attorney and Client
          matchingTimesheet = timesheets.find(
            (ts) =>
              ts.userId === Number(form.attorneyId) &&
              ts.clientId === Number(form.clientId)
          );
        } else if (form.attorneyId) {
          // Try to find timesheet matching Attorney
          matchingTimesheet = timesheets.find(
            (ts) => ts.userId === Number(form.attorneyId)
          );
        } else if (form.clientId && form.matterId) {
          // Try to find timesheet matching Client and Matter
          matchingTimesheet = timesheets.find(
            (ts) =>
              ts.clientId === Number(form.clientId) &&
              ts.matterId === Number(form.matterId)
          );
        } else if (form.clientId) {
          // Try to find timesheet matching Client
          matchingTimesheet = timesheets.find(
            (ts) => ts.clientId === Number(form.clientId)
          );
        } else if (form.matterId) {
          // Try to find timesheet matching Matter
          matchingTimesheet = timesheets.find(
            (ts) => ts.matterId === Number(form.matterId)
          );
        }
        
        // If no matching timesheet found, use first one in table
        if (!matchingTimesheet && timesheets.length > 0) {
          matchingTimesheet = timesheets[0];
        }
        
        if (matchingTimesheet && matchingTimesheet.activityId) {
          activityIdToSend = matchingTimesheet.activityId;
        } else if (form.activityId) {
          // Fallback to form value if available
          activityIdToSend = Number(form.activityId);
        }
        // Otherwise use default value of 1
      }

      // For attorneys: preserve original status when updating, cannot change status
      let statusIdToSend = form.timeSheetStatusId ? Number(form.timeSheetStatusId) : null;
      
      if (isAttorney && timesheetIdToUpdate && originalTimeSheetStatusId !== null) {
        // For attorneys updating: keep original status, ignore form value
        statusIdToSend = originalTimeSheetStatusId;
      } else if (!timesheetIdToUpdate) {
        // For new timesheet, send "Waiting for Approval" instead of "Opened"
        const waitingStatus = timeSheetStatuses.find(
          (s) => 
            s.label.toLowerCase().includes("waiting") || 
            s.label.toLowerCase().includes("approval") ||
            s.value === 2 // Fallback to ID 2 if name doesn't match
        );
        if (waitingStatus) {
          statusIdToSend = waitingStatus.value;
        } else if (timeSheetStatuses.length > 0) {
          // Fallback: use ID 2 if available
          const statusWithId2 = timeSheetStatuses.find((s) => s.value === 2);
          if (statusWithId2) {
            statusIdToSend = 2;
          }
        }
      }

      // Use date only: send as "YYYY-MM-DD 00:00:00" for SQL Server
      const formattedDate = form.date && form.date.length >= 10
        ? form.date.slice(0, 10) + " 00:00:00"
        : form.date;

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          date: formattedDate,
          clientId: form.clientId ? Number(form.clientId) : null,
          matterId: form.matterId ? Number(form.matterId) : null,
          activityId: activityIdToSend, // Use activityId from original timesheet for update
          timeDuration: Number(form.timeDuration) || 0,
          hours: Number(form.hours) || 0,
          cost: Number(form.cost) || 0,
          timeSheetStatusId: statusIdToSend,
          comments: form.comments || null,
          userId: Number(form.attorneyId),
          active: form.active,
          attName: form.attName || null,
          billingStatusId: form.billingStatusId ? Number(form.billingStatusId) : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to save timesheet");
      }

      // Update MatterRating if attorney, matter, and cost are provided
      // Check if all required fields are present and cost is a valid number
      const hasAttorney = form.attorneyId && form.attorneyId !== "";
      const hasMatter = form.matterId && form.matterId !== "";
      const hasCost = form.cost && form.cost !== "" && form.cost !== "0";
      
      if (hasAttorney && hasMatter && hasCost) {
        try {
          const costValue = Number(form.cost);
          if (!Number.isNaN(costValue) && costValue > 0) {
            console.log(`[MatterRating] Updating rating for userId=${form.attorneyId}, matterId=${form.matterId}, hourlyRating=${costValue}`);
            const ratingRes = await fetch(
              `/api/ratings/${form.attorneyId}/${form.matterId}`,
              {
                method: "PUT",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  hourlyRating: costValue,
                }),
              }
            );
            const ratingData = await ratingRes.json();
            if (!ratingRes.ok) {
              console.error("Failed to update MatterRating:", ratingData?.error || "Unknown error");
              setError(`Timesheet saved, but failed to update rating: ${ratingData?.error || "Unknown error"}`);
            } else {
              console.log("[MatterRating] Successfully updated rating");
              // After updating MatterRating, reload the cost from the updated rating
              // This ensures the form field shows the updated value
              await handleGetUserCost(form.attorneyId, form.matterId);
            }
          } else {
            console.warn(`[MatterRating] Invalid cost value: ${form.cost} (parsed as ${costValue})`);
          }
        } catch (ratingErr: any) {
          console.error("Error updating MatterRating:", ratingErr);
          setError(`Timesheet saved, but failed to update rating: ${ratingErr?.message || "Unknown error"}`);
        }
      } else {
        console.log(`[MatterRating] Skipping update - attorneyId=${form.attorneyId}, matterId=${form.matterId}, cost=${form.cost}`);
      }

      // Reset selected timesheet after save only if we're not editing an existing timesheet from URL
      // If id exists in URL, keep it for future updates
      if (!id) {
        setSelectedTimeSheetId(null);
        setSelectedTimeSheetActivityId(null);
      }
      // Reload timesheets to show updated data
      await loadTimeSheets();
      // If we're editing an existing timesheet, reload it to show updated data
      if (id) {
        await loadTimeSheet(id);
      }
      // Scroll to top
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleClearFilters() {
    setForm({
      date: new Date().toISOString().slice(0, 10),
      attorneyId: restrictToCurrentUser && user ? String(user.id) : "",
      clientId: "",
      matterId: "",
      activityId: "",
      timeDuration: "",
      hours: "",
      cost: "",
      timeSheetStatusId: "",
      comments: "",
      active: true,
      attName: "",
      billingStatusId: "",
    });
    setClientName("");
    setMatters([]);
    loadTimeSheets({
      userId: restrictToCurrentUser && user ? String(user.id) : "",
      clientId: "",
      matterId: "",
    });
  }

  const rows: TableRow[] = timesheets.map((ts) => ({
    id: ts.id,
    userName: ts.userName ?? "",
    clientName: ts.clientName ?? "",
    matterName: ts.matterName ?? "",
    date: ts.date,
    cost: ts.cost,
    status: ts.timeSheetStatus ?? "",
    comments: ts.comments ?? "",
    billingStatus: ts.billingStatus ?? "",
    attName: ts.attName ?? "",
    activityName: ts.activityName ?? "",
    hours: ts.hours,
    active: ts.active ? "✓" : "",
    timeDuration: ts.timeDuration,
  }));

  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="text-base font-semibold text-zinc-900">Time Sheet Details Page</h1>
      </header>

      <div className="px-4 py-3 space-y-6">
        <form onSubmit={handleSaveTimeSheet} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                Time Sheet Date
              </label>
              <input
                type="date"
                className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800 bg-zinc-50"
                value={form.date.slice(0, 10)}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value || f.date }))}
                readOnly={isDateReadOnly}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                Attorney
              </label>
              <SearchableSelect
                options={[
                  { value: "", label: "Select option" },
                  ...attorneys.map((a) => ({ value: String(a.code), label: a.name })),
                ]}
                value={restrictToCurrentUser && user ? String(user.id) : form.attorneyId}
                onChange={(value) => {
                  setForm((f) => ({ ...f, attorneyId: value }));
                  handleGetUserCost(value, form.matterId);
                  loadTimeSheets({ userId: value });
                }}
                placeholder="Select option"
                disabled={restrictToCurrentUser}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Client name</label>
              <SearchableSelect
                options={[
                  { value: "", label: "Select option" },
                  ...clients.map((c) => ({ value: String(c.code), label: c.name })),
                ]}
                value={form.clientId}
                onChange={(value) => {
                  setForm((f) => ({ ...f, clientId: value, matterId: "" }));
                  const client = clients.find((c) => String(c.code) === value);
                  if (client) {
                    setClientName(client.name);
                  } else {
                    setClientName("");
                  }
                  loadMatters(value ? Number(value) : undefined);
                  loadTimeSheets({ clientId: value });
                }}
                placeholder="Select option"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Matter</label>
              <SearchableSelect
                options={[
                  { value: "", label: "Select option" },
                  ...matters.map((m) => ({ value: String(m.code), label: m.name })),
                ]}
                value={form.matterId}
                onChange={(value) => {
                  setForm((f) => ({ ...f, matterId: value }));
                  // Reload cost when matter changes to get MatterRating if available
                  if (form.attorneyId) {
                    handleGetUserCost(form.attorneyId, value);
                  }
                  loadTimeSheets({ matterId: value });
                }}
                placeholder="Select option"
                disabled={!form.clientId}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Duration</label>
              <input
                type="number"
                step="0.25"
                className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                value={form.timeDuration}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((f) => ({
                    ...f,
                    timeDuration: val,
                    hours: val,
                  }));
                }}
                placeholder="add duration amount here!"
              />
            </div>

            {canAccessAllTabs && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">
                Cost per hour
              </label>
              <input
                type="number"
                step="0.01"
                className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                value={form.cost}
                onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
              />
            </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Descriptions</label>
              <textarea
                className="w-full rounded border-2 border-red-600 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                rows={4}
                value={form.comments}
                onChange={(e) => setForm((f) => ({ ...f, comments: e.target.value }))}
                placeholder="Enter comments..."
              />
            </div>

            <div className="space-y-1">
              <div className="rounded-lg border-2 border-zinc-200 bg-gradient-to-br from-zinc-50 to-zinc-100 p-4 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                    className="h-5 w-5 text-zinc-600"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Duration Conversion Guide
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-center justify-between rounded-md bg-white/60 px-3 py-2 border border-zinc-200">
                    <span className="text-xs font-medium text-zinc-700">15 min</span>
                    <span className="text-xs font-bold text-zinc-700">= 0.25</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-white/60 px-3 py-2 border border-zinc-200">
                    <span className="text-xs font-medium text-zinc-700">30 min</span>
                    <span className="text-xs font-bold text-zinc-700">= 0.50</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-white/60 px-3 py-2 border border-zinc-200">
                    <span className="text-xs font-medium text-zinc-700">45 min</span>
                    <span className="text-xs font-bold text-zinc-700">= 0.75</span>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-white/60 px-3 py-2 border border-zinc-200">
                    <span className="text-xs font-medium text-zinc-700">60 min</span>
                    <span className="text-xs font-bold text-zinc-700">= 1.0</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {canAccessAllTabs && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">
              Time Sheet Status
            </label>
            <SearchableSelect
              options={[
                { value: "", label: "Select option" },
                ...timeSheetStatuses.map((s) => ({
                  value: String(s.value),
                  label: s.label,
                })),
              ]}
              value={form.timeSheetStatusId}
              onChange={(value) =>
                setForm((f) => ({ ...f, timeSheetStatusId: value }))
              }
              placeholder="Select option"
              disabled={isAttorney}
            />
          </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
              onClick={handleClearFilters}
            >
              Clear Filters
            </button>
            {canAccessAllTabs && (
              <button
                type="button"
                className="rounded border border-zinc-300 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
                onClick={() => router.push("/main/timesheet")}
              >
                Back to Home
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded bg-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-400 disabled:opacity-70"
            >
              {isSubmitting ? "Saving..." : "Submit"}
            </button>
          </div>
        </form>

        {error && (
          <p className="text-sm text-red-700">{error}</p>
        )}

        {canAccessAllTabs && (
        <div className="border-t border-zinc-200 pt-4">
          <h2 className="text-base font-semibold text-zinc-900 mb-3">Time Sheets</h2>
          {loading ? (
            <p className="text-sm text-zinc-600">Loading timesheets...</p>
          ) : (
            <DataTable
              columns={columns as any}
              rows={rows}
              pageSize={20}
              onRowClick={async (row) => {
                if (isBilledStatus(String(row.billingStatus ?? ""))) {
                  setError("This timesheet is billed and cannot be edited.");
                  return;
                }
                try {
                  setLoading(true);
                  setError(null);
                  const res = await fetch(`/api/timesheets/${row.id}`);
                  const data = await res.json();
                  if (res.ok && data.timesheet) {
                    const ts = data.timesheet as TimeSheetRow;
                    if (isBilledStatus(ts.billingStatus ?? "")) {
                      setError("This timesheet is billed and cannot be edited.");
                      setLoading(false);
                      return;
                    }
                    const dateValue = ts.date 
                      ? ts.date.slice(0, 10)
                      : new Date().toISOString().slice(0, 10);
                    
                    setForm({
                      date: dateValue,
                      attorneyId: String(ts.userId ?? ""),
                      clientId: String(ts.clientId ?? ""),
                      matterId: String(ts.matterId ?? ""),
                      activityId: String(ts.activityId ?? ""),
                      timeDuration: String(ts.timeDuration),
                      hours: String(ts.hours),
                      cost: String(ts.cost),
                      timeSheetStatusId: String(ts.timeSheetStatusId ?? ""),
                      comments: ts.comments ?? "",
                      active: ts.active,
                      attName: ts.attName ?? "",
                      billingStatusId: String(ts.billingStatusId ?? ""),
                    });
                    setClientName(ts.clientName ?? "");
                    setIsDateReadOnly(false); // Allow editing date when selecting from table
                    setSelectedTimeSheetId(row.id); // Store selected ID for update
                    setSelectedTimeSheetActivityId(ts.activityId ?? null); // Store activityId from selected timesheet
                    if (ts.clientId) {
                      await loadMatters(ts.clientId);
                    }
                    // Don't override cost from timesheet data - use the cost from the timesheet itself
                    // Only load cost if it's missing or zero
                    if (!ts.cost || ts.cost === 0) {
                      await handleGetUserCost(String(ts.userId ?? ""), String(ts.matterId ?? ""));
                    }
                    // Scroll to top to show the form
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                } catch (err) {
                  console.error("Failed to load timesheet", err);
                  setError("Failed to load timesheet data");
                } finally {
                  setLoading(false);
                }
              }}
            />
          )}
        </div>
        )}
      </div>
    </section>
  );
}
