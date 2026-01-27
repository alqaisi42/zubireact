"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/presentation/components/DataTable";
import { SearchableSelect } from "@/presentation/components/SearchableSelect";
import type {
  RatingRow,
  AttorneyOption,
  ClientOption,
  MatterOption,
} from "@/application/usecases/ratings";

type TableRow = {
  userId: number;
  matterId: number;
  hourlyRating: number;
  userName: string;
};

const columns = [
  { key: "hourlyRating", label: "HourlyRating", type: "number" as const },
  { key: "userName", label: "UserName", type: "text" as const },
  { key: "actions", label: "Save / Discard", type: "action" as const, exportable: false },
] as const;

export default function RatingPage() {
  const [rows, setRows] = useState<TableRow[]>([]);
  const [ratings, setRatings] = useState<RatingRow[]>([]);
  const [attorneys, setAttorneys] = useState<AttorneyOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [matters, setMatters] = useState<MatterOption[]>([]);
  const [selectedAttorney, setSelectedAttorney] = useState<string>("");
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [selectedMatter, setSelectedMatter] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [editingRating, setEditingRating] = useState<RatingRow | null>(null);
  const [editForm, setEditForm] = useState({
    hourlyRating: "",
  });

  async function loadOptions() {
    try {
      const [attorneysRes, clientsRes] = await Promise.all([
        fetch("/api/ratings?type=attorneys"),
        fetch("/api/ratings?type=clients"),
      ]);

      const attorneysData = await attorneysRes.json();
      const clientsData = await clientsRes.json();

      if (attorneysRes.ok) setAttorneys(attorneysData.attorneys);
      if (clientsRes.ok) setClients(clientsData.clients);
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

  async function loadRatings() {
    if (!selectedMatter) {
      setRows([]);
      setRatings([]);
      setInfo(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setInfo(null);

      const url = selectedAttorney
        ? `/api/ratings?matterId=${selectedMatter}&userId=${selectedAttorney}`
        : `/api/ratings?matterId=${selectedMatter}`;

      const res = await fetch(url);
      const data = await res.json();

      if (!res.ok) {
        // Treat non-success as \"no data\" from the user's point of view
        setRows([]);
        setRatings([]);
        setInfo("No data available for the selected filters.");
        return;
      }

      const list = data.ratings as RatingRow[];
      setRatings(list);

      const mapped: TableRow[] = list.map((r) => ({
        userId: r.userId,
        matterId: r.matterId,
        hourlyRating: r.hourlyRating,
        userName: r.userName,
      }));

      setRows(mapped);

      if (!list.length) {
        setInfo("No data available for the selected filters.");
      } else {
        setInfo(null);
      }
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadMatters(selectedClient || undefined);
  }, [selectedClient]);

  function handleGetData() {
    if (!selectedMatter) {
      setError("Please select a Matter");
      return;
    }
    setError(null);
    setInfo(null);
    loadRatings();
  }

  function handleRefresh() {
    loadRatings();
  }

  function openEditDialog(userId: number, matterId: number) {
    const rating = ratings.find(
      (r) => r.userId === userId && r.matterId === matterId,
    );
    if (!rating) return;

    setEditingRating(rating);
    setEditForm({
      hourlyRating: String(rating.hourlyRating),
    });
  }

  const hasEditChanges =
    editingRating &&
    Number(editForm.hourlyRating) !== editingRating.hourlyRating;

  async function handleUpdateRating(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRating || !hasEditChanges) return;

    try {
      setError(null);
      const res = await fetch(
        `/api/ratings/${editingRating.userId}/${editingRating.matterId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            hourlyRating: Number(editForm.hourlyRating),
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update rating");
      }

      setEditingRating(null);
      await loadRatings();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    }
  }

  async function handleDeleteRating(userId: number, matterId: number) {
    if (!window.confirm("Delete this rating?")) return;

    try {
      setError(null);
      const res = await fetch(`/api/ratings/${userId}/${matterId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to delete rating");
      }
      await loadRatings();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="text-base font-semibold text-zinc-900">Rating</h1>
      </header>

      <div className="px-4 py-3 space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-700">Attorney</label>
            <SearchableSelect
              options={[
                { value: "", label: "Filter by user" },
                ...attorneys.map((a) => ({ value: String(a.code), label: a.name })),
              ]}
              value={selectedAttorney}
              onChange={setSelectedAttorney}
              placeholder="Filter by user"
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
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
            onClick={handleGetData}
          >
            Get Data
          </button>
          <button
            type="button"
            className="rounded bg-red-800 px-4 py-2 text-sm font-medium text-white hover:bg-red-900 flex items-center gap-2"
            onClick={handleRefresh}
          >
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            Refresh
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-700">
            {error}
          </p>
        )}
        {!error && info && (
          <p className="text-sm text-zinc-500">
            {info}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-zinc-600">Loading ratings...</p>
        ) : (
          <DataTable
            columns={columns as any}
            rows={rows}
            renderCell={({ row, column }) => {
              if (column.key === ("actions" as any)) {
                return (
                  <div className="flex gap-2">
                    <button
                      className="rounded border border-zinc-300 px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-50"
                      onClick={() => openEditDialog(row.userId, row.matterId)}
                    >
                      Edit
                    </button>
                    <button
                      className="rounded bg-red-800 px-2 py-1 text-xs text-white hover:bg-red-900"
                      onClick={() => handleDeleteRating(row.userId, row.matterId)}
                    >
                      Delete
                    </button>
                  </div>
                );
              }
              return undefined;
            }}
          />
        )}
      </div>

      {editingRating && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-md rounded-md bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Edit Rating
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setEditingRating(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleUpdateRating} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">
                  Hourly Rating<span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                  value={editForm.hourlyRating}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, hourlyRating: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="rounded border border-red-800 px-4 py-2 text-sm text-red-800 hover:bg-red-50"
                  onClick={() => setEditingRating(null)}
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={!hasEditChanges}
                  className="rounded bg-red-800 px-4 py-2 text-sm font-medium text-white hover:bg-red-900 disabled:opacity-70"
                >
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
