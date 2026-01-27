"use client";

import { useEffect, useState } from "react";
import { DataTable } from "@/presentation/components/DataTable";
import type {
  ClientRow,
  ClientStatusOption,
  CurrencyOption,
  PaymentsTypeOption,
} from "@/application/usecases/clients";

type TableRow = {
  id: number;
  clientName: string;
  contractValue: number;
  currencyName: string;
  statusName: string;
  paymentType: string;
  clientCode: string;
  active: string;
  tracking: string;
  contactPerson: string;
  contactMobile: string;
  contactEmail: string;
};

const columns = [
  { key: "id", label: "ID", type: "number" as const },
  { key: "clientName", label: "Client Name", type: "text" as const },
  { key: "contractValue", label: "Contract Value", type: "number" as const },
  { key: "currencyName", label: "CurrencyName", type: "text" as const },
  { key: "statusName", label: "StatusName", type: "text" as const },
  { key: "paymentType", label: "PaymentType", type: "text" as const },
  { key: "clientCode", label: "Client Code", type: "text" as const },
  { key: "active", label: "Active", type: "check" as const },
  { key: "tracking", label: "Tracking", type: "check" as const },
  { key: "contactPerson", label: "Contact", type: "text" as const },
  { key: "contactMobile", label: "Contact Mo...", type: "text" as const },
  { key: "contactEmail", label: "Contact Email", type: "text" as const },
  { key: "actions", label: "Save / Discard", type: "action" as const, exportable: false },
] as const;

export default function ClientsPage() {
  const [rows, setRows] = useState<TableRow[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [clientStatuses, setClientStatuses] = useState<ClientStatusOption[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([]);
  const [paymentsTypes, setPaymentsTypes] = useState<PaymentsTypeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    clientName: "",
    clientCode: "",
    clientStatusId: "",
    clientContactPerson: "",
    clientContactPersonMobile: "",
    clientContactPersonEmail: "",
    clientAddress: "",
    clientTelephone: "",
    clientFax: "",
    paymentsTypeId: "",
    currencyId: "",
    contractValue: "",
  });
  const [editingClient, setEditingClient] = useState<ClientRow | null>(null);
  const [editForm, setEditForm] = useState({
    clientName: "",
    clientCode: "",
    clientStatusId: "",
    clientContactPerson: "",
    clientContactPersonMobile: "",
    clientContactPersonEmail: "",
    clientAddress: "",
    clientTelephone: "",
    clientFax: "",
    paymentsTypeId: "",
    currencyId: "",
    contractValue: "",
  });

  async function loadClients() {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/clients");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load clients");
      }

      const list = data.clients as ClientRow[];
      setClients(list);

      const mapped: TableRow[] = list.map((c) => ({
        id: c.id,
        clientName: c.clientName,
        contractValue: c.contractValue,
        currencyName: c.currencyName ?? "",
        statusName: c.statusName ?? "",
        paymentType: c.paymentType ?? "",
        clientCode: c.clientCode ?? "",
        active: c.clientActive ? "✓" : "",
        tracking: c.clientTracking ? "✓" : "",
        contactPerson: c.clientContactPerson ?? "",
        contactMobile: c.clientContactPersonMobile ?? "",
        contactEmail: c.clientContactPersonEmail ?? "",
      }));

      setRows(mapped);
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setLoading(false);
    }
  }

  async function loadOptions() {
    try {
      const [statusesRes, currenciesRes, paymentsRes] = await Promise.all([
        fetch("/api/clients?type=statuses"),
        fetch("/api/clients?type=currencies"),
        fetch("/api/clients?type=paymentsTypes"),
      ]);

      const statusesData = await statusesRes.json();
      const currenciesData = await currenciesRes.json();
      const paymentsData = await paymentsRes.json();

      if (statusesRes.ok) setClientStatuses(statusesData.statuses);
      if (currenciesRes.ok) setCurrencies(currenciesData.currencies);
      if (paymentsRes.ok) setPaymentsTypes(paymentsData.paymentsTypes);
    } catch (err) {
      console.error("Failed to load options", err);
    }
  }

  useEffect(() => {
    loadClients();
    loadOptions();
  }, []);

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clientName: form.clientName.trim(),
          clientCode: form.clientCode.trim() || null,
          clientStatusId: form.clientStatusId ? Number(form.clientStatusId) : null,
          clientContactPerson: form.clientContactPerson.trim() || null,
          clientContactPersonMobile: form.clientContactPersonMobile.trim() || null,
          clientContactPersonEmail: form.clientContactPersonEmail.trim() || null,
          clientAddress: form.clientAddress.trim() || null,
          clientTelephone: form.clientTelephone.trim() || null,
          clientFax: form.clientFax.trim() || null,
          paymentsTypeId: form.paymentsTypeId ? Number(form.paymentsTypeId) : null,
          currencyId: form.currencyId ? Number(form.currencyId) : null,
          contractValue: Number(form.contractValue) || 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to create client");
      }

      setIsAddOpen(false);
      setForm({
        clientName: "",
        clientCode: "",
        clientStatusId: "",
        clientContactPerson: "",
        clientContactPersonMobile: "",
        clientContactPersonEmail: "",
        clientAddress: "",
        clientTelephone: "",
        clientFax: "",
        paymentsTypeId: "",
        currencyId: "",
        contractValue: "",
      });
      await loadClients();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  function openEditDialog(id: number) {
    const client = clients.find((c) => c.id === id);
    if (!client) return;

    setEditingClient(client);
    setEditForm({
      clientName: client.clientName,
      clientCode: client.clientCode ?? "",
      clientStatusId: String(client.clientStatusId ?? ""),
      clientContactPerson: client.clientContactPerson ?? "",
      clientContactPersonMobile: client.clientContactPersonMobile ?? "",
      clientContactPersonEmail: client.clientContactPersonEmail ?? "",
      clientAddress: client.clientAddress ?? "",
      clientTelephone: client.clientTelephone ?? "",
      clientFax: client.clientFax ?? "",
      paymentsTypeId: String(client.paymentsTypeId ?? ""),
      currencyId: String(client.currencyId ?? ""),
      contractValue: String(client.contractValue),
    });
  }

  const hasEditChanges =
    editingClient &&
    (editForm.clientName !== editingClient.clientName ||
      editForm.clientCode !== (editingClient.clientCode ?? "") ||
      Number(editForm.clientStatusId) !== editingClient.clientStatusId ||
      editForm.clientContactPerson !== (editingClient.clientContactPerson ?? "") ||
      editForm.clientContactPersonMobile !== (editingClient.clientContactPersonMobile ?? "") ||
      editForm.clientContactPersonEmail !== (editingClient.clientContactPersonEmail ?? "") ||
      editForm.clientAddress !== (editingClient.clientAddress ?? "") ||
      editForm.clientTelephone !== (editingClient.clientTelephone ?? "") ||
      editForm.clientFax !== (editingClient.clientFax ?? "") ||
      Number(editForm.paymentsTypeId) !== editingClient.paymentsTypeId ||
      Number(editForm.currencyId) !== editingClient.currencyId ||
      Number(editForm.contractValue) !== editingClient.contractValue);

  async function handleUpdateClient(e: React.FormEvent) {
    e.preventDefault();
    if (!editingClient || !hasEditChanges) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/clients/${editingClient.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clientName: editForm.clientName.trim(),
          clientCode: editForm.clientCode.trim() || null,
          clientStatusId: editForm.clientStatusId ? Number(editForm.clientStatusId) : null,
          clientContactPerson: editForm.clientContactPerson.trim() || null,
          clientContactPersonMobile: editForm.clientContactPersonMobile.trim() || null,
          clientContactPersonEmail: editForm.clientContactPersonEmail.trim() || null,
          clientAddress: editForm.clientAddress.trim() || null,
          clientTelephone: editForm.clientTelephone.trim() || null,
          clientFax: editForm.clientFax.trim() || null,
          paymentsTypeId: editForm.paymentsTypeId ? Number(editForm.paymentsTypeId) : null,
          currencyId: editForm.currencyId ? Number(editForm.currencyId) : null,
          contractValue: Number(editForm.contractValue) || 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to update client");
      }

      setEditingClient(null);
      await loadClients();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteClient(id: number) {
    if (!window.confirm("Delete this client?")) return;

    try {
      setError(null);
      const res = await fetch(`/api/clients/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to delete client");
      }
      await loadClients();
    } catch (err: any) {
      setError(err?.message || "Unexpected error");
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <h1 className="text-base font-semibold text-zinc-900">Clients</h1>
        <button
          className="rounded bg-red-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-900"
          onClick={() => setIsAddOpen(true)}
        >
          Add New Client
        </button>
      </header>

      <div className="px-4 py-3">
        {error && (
          <p className="mb-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {loading ? (
          <p className="text-sm text-zinc-600">Loading clients...</p>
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
                      onClick={() => handleDeleteClient(row.id)}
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
          <div className="w-full max-w-3xl rounded-md bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Create new Client
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setIsAddOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="space-y-6">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-zinc-900 border-b pb-2">
                  Top-level Client Details
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Name<span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientName}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, clientName: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Code<span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientCode}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, clientCode: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Status<span className="text-red-600">*</span>
                    </label>
                    <select
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientStatusId}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, clientStatusId: e.target.value }))
                      }
                      required
                    >
                      <option value="">Select status...</option>
                      {clientStatuses.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-zinc-900 border-b pb-2">
                  Client Contact Info
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Contact Person Mobile
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientContactPersonMobile}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          clientContactPersonMobile: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Contact Person Email
                    </label>
                    <input
                      type="email"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientContactPersonEmail}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          clientContactPersonEmail: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Contact Person
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientContactPerson}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          clientContactPerson: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Address
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientAddress}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, clientAddress: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Telephone
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientTelephone}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, clientTelephone: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Fax
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.clientFax}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, clientFax: e.target.value }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-zinc-900 border-b pb-2">
                  Pricing Details
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Payments Type
                    </label>
                    <select
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.paymentsTypeId}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, paymentsTypeId: e.target.value }))
                      }
                    >
                      <option value="">Select payment type...</option>
                      {paymentsTypes.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Currency
                    </label>
                    <select
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.currencyId}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, currencyId: e.target.value }))
                      }
                    >
                      <option value="">Select currency...</option>
                      {currencies.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Rate<span className="text-red-600">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={form.contractValue}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, contractValue: e.target.value }))
                      }
                      required
                    />
                  </div>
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

      {editingClient && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-3xl rounded-md bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-red-900">
                Edit Client
              </h2>
              <button
                className="text-xl text-red-900"
                onClick={() => setEditingClient(null)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleUpdateClient} className="space-y-6">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-zinc-900 border-b pb-2">
                  Top-level Client Details
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Name<span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientName}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, clientName: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Code<span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientCode}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, clientCode: e.target.value }))
                      }
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Status<span className="text-red-600">*</span>
                    </label>
                    <select
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientStatusId}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, clientStatusId: e.target.value }))
                      }
                      required
                    >
                      <option value="">Select status...</option>
                      {clientStatuses.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-zinc-900 border-b pb-2">
                  Client Contact Info
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Contact Person Mobile
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientContactPersonMobile}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          clientContactPersonMobile: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Contact Person Email
                    </label>
                    <input
                      type="email"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientContactPersonEmail}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          clientContactPersonEmail: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Contact Person
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientContactPerson}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          clientContactPerson: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Address
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientAddress}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, clientAddress: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Telephone
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientTelephone}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, clientTelephone: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Client Fax
                    </label>
                    <input
                      type="text"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.clientFax}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, clientFax: e.target.value }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-zinc-900 border-b pb-2">
                  Pricing Details
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Payments Type
                    </label>
                    <select
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.paymentsTypeId}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, paymentsTypeId: e.target.value }))
                      }
                    >
                      <option value="">Select payment type...</option>
                      {paymentsTypes.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Currency
                    </label>
                    <select
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.currencyId}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, currencyId: e.target.value }))
                      }
                    >
                      <option value="">Select currency...</option>
                      {currencies.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">
                      Rate<span className="text-red-600">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      className="w-full rounded border border-zinc-300 px-3 py-2 text-sm focus:border-red-800 focus:outline-none focus:ring-1 focus:ring-red-800"
                      value={editForm.contractValue}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, contractValue: e.target.value }))
                      }
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  className="rounded border border-red-800 px-4 py-2 text-sm text-red-800 hover:bg-red-50"
                  onClick={() => setEditingClient(null)}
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
