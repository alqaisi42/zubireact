"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/presentation/components/DataTable";
import type { UserRow } from "@/application/usecases/users";

type TableRow = {
  id: number;
  name: string;
  username: string;
  rate: number;
  active: string;
  isSuperAdmin: string;
  userLevel: string;
  email: string;
};

const columns = [
  { key: "id", label: "ID", type: "number" as const },
  { key: "name", label: "Name", type: "text" as const },
  { key: "username", label: "UserName", type: "text" as const },
  { key: "rate", label: "Rate", type: "number" as const },
  { key: "active", label: "Active", type: "check" as const },
  { key: "isSuperAdmin", label: "IsSuperAdmin", type: "check" as const },
  { key: "userLevel", label: "User Level", type: "text" as const },
  { key: "email", label: "Email", type: "text" as const },
  { key: "actions", label: "Save / Discard", type: "action" as const, exportable: false },
] as const;

export default function LawyersPage() {
  const [rows, setRows] = useState<TableRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    displayName: "",
    username: "",
    email: "",
    costPerTimeUnit: "",
    isSuperAdmin: false,
  });
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({
    displayName: "",
    username: "",
    email: "",
    costPerTimeUnit: "",
    isSuperAdmin: false,
    isActive: true,
  });

  async function loadUsers() {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/users");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load users");
      }

      const list = data.users as UserRow[];
      setUsers(list);

      const mapped: TableRow[] = list.map((u) => ({
        id: u.id,
        name: u.displayName,
        username: u.username,
        rate: u.costPerTimeUnit,
        active: u.isActive ? "✓" : "",
        isSuperAdmin: u.isSuperAdmin ? "✓" : "",
        userLevel: u.userLevelName ?? "",
        email: u.email,
      }));

      setRows(mapped);
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          displayName: form.displayName,
          username: form.username,
          costPerTimeUnit: Number(form.costPerTimeUnit || 0),
          email: form.email,
          isSuperAdmin: form.isSuperAdmin,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to create user");
      }

      setIsAddOpen(false);
      setForm({
        displayName: "",
        username: "",
        email: "",
        costPerTimeUnit: "",
        isSuperAdmin: false,
      });
      await loadUsers();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteUser(id: number) {
    if (!window.confirm("Delete this user?")) return;

    try {
      setError(null);
      const res = await fetch(`/api/users/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to delete user");
      }
      await loadUsers();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    }
  }

  function openEditDialog(rowId: number) {
    const user = users.find((u) => u.id === rowId);
    if (!user) return;

    setEditingUser(user);
    setEditForm({
      displayName: user.displayName,
      username: user.username,
      email: user.email,
      costPerTimeUnit: String(user.costPerTimeUnit ?? ""),
      isSuperAdmin: user.isSuperAdmin,
      isActive: user.isActive,
    });
  }

  const hasEditChanges =
    !!editingUser &&
    (editForm.displayName !== editingUser.displayName ||
      editForm.username !== editingUser.username ||
      editForm.email !== editingUser.email ||
      Number(editForm.costPerTimeUnit || 0) !==
        Number(editingUser.costPerTimeUnit ?? 0) ||
      editForm.isSuperAdmin !== editingUser.isSuperAdmin ||
      editForm.isActive !== editingUser.isActive);

  async function handleUpdateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser || !hasEditChanges) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/users/${editingUser.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          displayName: editForm.displayName,
          username: editForm.username,
          costPerTimeUnit: Number(editForm.costPerTimeUnit || 0),
          email: editForm.email,
          isSuperAdmin: editForm.isSuperAdmin,
          isActive: editForm.isActive,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update user");
      }

      setEditingUser(null);
      await loadUsers();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }
  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="text-base font-semibold text-zinc-900">Lawyers</h1>
        <button
          className="rounded bg-red-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-900"
          onClick={() => setIsAddOpen(true)}
        >
          Add new user
        </button>
      </header>

      <div className="px-4 py-3">
        {error && (
          <p className="mb-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {loading ? (
          <p className="text-sm text-zinc-600">Loading users...</p>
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
                      onClick={() => handleDeleteUser(row.id)}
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
                Create new user
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setIsAddOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Name
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.displayName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, displayName: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Username
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.username}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, username: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Email
                  </label>
                  <input
                    type="email"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.email}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, email: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Cost per time unit
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={form.costPerTimeUnit}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        costPerTimeUnit: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 text-sm text-zinc-700">
                  <span>Is Super Admin</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, isSuperAdmin: !f.isSuperAdmin }))
                    }
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                      form.isSuperAdmin ? "bg-red-800" : "bg-zinc-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        form.isSuperAdmin ? "translate-x-4" : "translate-x-1"
                      }`}
                    />
                  </button>
                </label>

                <div className="flex gap-2">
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
              </div>
            </form>
          </div>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-2xl rounded-md bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Edit user
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setEditingUser(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Name
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.displayName}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        displayName: e.target.value,
                      }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Username
                  </label>
                  <input
                    type="text"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.username}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        username: e.target.value,
                      }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Email
                  </label>
                  <input
                    type="email"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.email}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        email: e.target.value,
                      }))
                    }
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Cost per time unit
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                    value={editForm.costPerTimeUnit}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        costPerTimeUnit: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex gap-6">
                  <label className="flex items-center gap-2 text-sm text-zinc-700">
                    <span>Is Super Admin</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((f) => ({
                          ...f,
                          isSuperAdmin: !f.isSuperAdmin,
                        }))
                      }
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                        editForm.isSuperAdmin ? "bg-red-800" : "bg-zinc-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                          editForm.isSuperAdmin
                            ? "translate-x-4"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </label>

                  <label className="flex items-center gap-2 text-sm text-zinc-700">
                    <span>Active</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((f) => ({
                          ...f,
                          isActive: !f.isActive,
                        }))
                      }
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                        editForm.isActive ? "bg-red-800" : "bg-zinc-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                          editForm.isActive
                            ? "translate-x-4"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </label>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    className="rounded border border-red-800 px-4 py-2 text-sm text-red-800 hover:bg-red-50"
                    onClick={() => setEditingUser(null)}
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
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

