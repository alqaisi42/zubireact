"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/presentation/components/DataTable";
import type { MatterRow, ClientOption } from "@/application/usecases/matters";

type TableRow = {
  id: number;
  matterTitle: string;
  code: string;
  clientName: string;
  paymentType: string;
};

const columns = [
  { key: "id", label: "ID", type: "number" as const },
  { key: "matterTitle", label: "Matter title", type: "text" as const },
  { key: "code", label: "Code", type: "text" as const },
  { key: "clientName", label: "ClientName", type: "text" as const },
  { key: "paymentType", label: "PaymentType", type: "text" as const },
  { key: "actions", label: "Save / Discard", type: "action" as const, exportable: false },
] as const;

export default function MattersPage() {
  const [rows, setRows] = useState<TableRow[]>([]);
  const [matters, setMatters] = useState<MatterRow[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    code: "",
    clientId: "",
  });
  const [editingMatter, setEditingMatter] = useState<MatterRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    code: "",
    clientId: "",
  });

  async function loadMatters() {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/matters");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load matters");
      }

      const list = data.matters as MatterRow[];
      setMatters(list);

      const mapped: TableRow[] = list.map((m) => ({
        id: m.id,
        matterTitle: m.name,
        code: m.code,
        clientName: m.clientName ?? "",
        paymentType: m.paymentType ?? "",
      }));

      setRows(mapped);
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  async function loadClients() {
    try {
      const res = await fetch("/api/clients");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load clients");
      }

      setClients(data.clients as ClientOption[]);
    } catch (err: any) {
      console.error("Failed to load clients", err);
    }
  }

  useEffect(() => {
    loadMatters();
    loadClients();
  }, []);

  async function handleCreateMatter(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/matters", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: form.name.trim(),
          code: form.code.trim(),
          clientId: Number(form.clientId),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to create matter");
      }

      setIsAddOpen(false);
      setForm({
        name: "",
        code: "",
        clientId: "",
      });
      await loadMatters();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  function openEditDialog(id: number) {
    const matter = matters.find((m) => m.id === id);
    if (!matter) return;

    setEditingMatter(matter);
    setEditForm({
      name: matter.name,
      code: matter.code,
      clientId: String(matter.clientId ?? ""),
    });
  }

  const hasEditChanges =
    editingMatter &&
    (editForm.name !== editingMatter.name ||
      editForm.code !== editingMatter.code ||
      Number(editForm.clientId) !== editingMatter.clientId);

  async function handleUpdateMatter(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMatter || !hasEditChanges) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/matters/${editingMatter.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: editForm.name.trim(),
          code: editForm.code.trim(),
          clientId: Number(editForm.clientId),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update matter");
      }

      setEditingMatter(null);
      await loadMatters();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteMatter(id: number) {
    if (!window.confirm("Delete this matter?")) return;

    try {
      setError(null);
      const res = await fetch(`/api/matters/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to delete matter");
      }
      await loadMatters();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="text-base font-semibold text-zinc-900">Matters</h1>
        <button
          className="rounded bg-red-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-900"
          onClick={() => setIsAddOpen(true)}
        >
          Add new Matter
        </button>
      </header>

      <div className="px-4 py-3">
        {error && (
          <p className="mb-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {loading ? (
          <p className="text-sm text-zinc-600">Loading matters...</p>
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
                      onClick={() => openEditDialog(row.id)}
                    >
                      Edit
                    </button>
                    <button
                      className="rounded bg-red-800 px-2 py-1 text-xs text-white hover:bg-red-900"
                      onClick={() => handleDeleteMatter(row.id)}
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

      {isAddOpen && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-2xl rounded-md bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Create new Matter
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setIsAddOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateMatter} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Matter Name<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.name}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, name: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Matter Code<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.code}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, code: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Matter Client<span className="text-red-600">*</span>
                  </label>
                  <select
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.clientId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, clientId: e.target.value }))
                    }
                    required
                  >
                    <option value="">Select client...</option>
                    {clients.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="rounded border border-red-800 px-4 py-2 text-sm text-red-800 hover:bg-red-50"
                  onClick={() => setIsAddOpen(false)}
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded bg-red-800 px-4 py-2 text-sm font-medium text-white hover:bg-red-900 disabled:opacity-70"
                >
                  {isSubmitting ? "Saving..." : "Confirm"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingMatter && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-2xl rounded-md bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Edit Matter
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setEditingMatter(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleUpdateMatter} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Matter Name<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, name: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Matter Code<span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.code}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, code: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Matter Client<span className="text-red-600">*</span>
                  </label>
                  <select
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.clientId}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, clientId: e.target.value }))
                    }
                    required
                  >
                    <option value="">Select client...</option>
                    {clients.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="rounded border border-red-800 px-4 py-2 text-sm text-red-800 hover:bg-red-50"
                  onClick={() => setEditingMatter(null)}
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !hasEditChanges}
                  className="rounded bg-red-800 px-4 py-2 text-sm font-medium text-white hover:bg-red-900 disabled:opacity-70"
                >
                  {isSubmitting ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
