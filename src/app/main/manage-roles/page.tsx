"use client";

import { useEffect, useState } from "react";
import { SearchableSelect } from "@/presentation/components/SearchableSelect";
import type { AttorneyOption } from "@/application/usecases/ratings";

export default function ManageRolesPage() {
  const [attorneys, setAttorneys] = useState<AttorneyOption[]>([]);
  const [userLevels, setUserLevels] = useState<{ value: number; label: string }[]>([]);
  const [selectedUserForRole, setSelectedUserForRole] = useState<string>("");
  const [selectedUserLevel, setSelectedUserLevel] = useState<string>("");
  const [selectedIsAdmin, setSelectedIsAdmin] = useState<string>("");
  const [savingRole, setSavingRole] = useState(false);
  const [roleSuccess, setRoleSuccess] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOptions();
  }, []);

  async function loadOptions() {
    try {
      setLoading(true);
      const [attorneysRes, userLevelsRes] = await Promise.all([
        fetch("/api/ratings?type=attorneys"),
        fetch("/api/users?type=userLevels"),
      ]);

      const attorneysData = await attorneysRes.json();
      const userLevelsData = await userLevelsRes.json();

      if (attorneysRes.ok) setAttorneys(attorneysData.attorneys || []);
      if (userLevelsRes.ok) setUserLevels(userLevelsData.userLevels || []);
    } catch (err) {
      console.error("Failed to load options", err);
      setRoleError("Failed to load options. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUserSelected(userId: string) {
    if (!userId) {
      setSelectedUserLevel("");
      setSelectedIsAdmin("");
      return;
    }

    try {
      // Fetch user data to populate current values
      const res = await fetch("/api/users");
      const data = await res.json();
      
      if (res.ok && data.users) {
        const user = data.users.find((u: any) => String(u.id) === userId);
        if (user) {
          setSelectedUserLevel(user.userLevelId ? String(user.userLevelId) : "");
          setSelectedIsAdmin(user.isSuperAdmin ? "yes" : "no");
        }
      }
    } catch (err) {
      console.error("Failed to load user data", err);
      setRoleError("Failed to load user data");
    }
  }

  async function handleSaveRole() {
    if (!selectedUserForRole) {
      setRoleError("Please select an attorney");
      return;
    }

    if (!selectedUserLevel) {
      setRoleError("Please select a user level");
      return;
    }

    if (!selectedIsAdmin) {
      setRoleError("Please select admin status");
      return;
    }

    try {
      setSavingRole(true);
      setRoleError(null);
      setRoleSuccess(null);

      const res = await fetch("/api/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "updateRole",
          id: Number(selectedUserForRole),
          userLevelId: Number(selectedUserLevel),
          isSuperAdmin: selectedIsAdmin === "yes",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to update user role");
      }

      setRoleSuccess("User role updated successfully!");
      setTimeout(() => {
        setRoleSuccess(null);
      }, 3000);
    } catch (err: any) {
      setRoleError(err?.message || "Failed to update user role");
    } finally {
      setSavingRole(false);
    }
  }

  function handleClear() {
    setSelectedUserForRole("");
    setSelectedUserLevel("");
    setSelectedIsAdmin("");
    setRoleSuccess(null);
    setRoleError(null);
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-sm text-zinc-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-900">Manage User Roles</h1>
      </div>

      {/* Main Content */}
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="border-b border-zinc-200 px-6 py-4">
          <h2 className="text-base font-semibold text-zinc-900">User Role Management</h2>
          <p className="text-sm text-zinc-600 mt-1">
            Select an attorney and update their user level and admin status
          </p>
        </div>

        <div className="p-6 space-y-6">
          {/* Success/Error Messages */}
          {roleSuccess && (
            <div className="rounded bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
              {roleSuccess}
            </div>
          )}
          {roleError && (
            <div className="rounded bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {roleError}
            </div>
          )}

          {/* Form Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Attorney Selection */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-zinc-700">
                Select Attorney <span className="text-red-600">*</span>
              </label>
              <SearchableSelect
                options={[
                  { value: "", label: "Select attorney" },
                  ...attorneys.map((a) => ({ value: String(a.code), label: a.name })),
                ]}
                value={selectedUserForRole}
                onChange={(value) => {
                  setSelectedUserForRole(value);
                  handleUserSelected(value);
                }}
                placeholder="Select attorney"
              />
            </div>

            {/* User Level Selection */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-zinc-700">
                User Level <span className="text-red-600">*</span>
              </label>
              <SearchableSelect
                options={[
                  { value: "", label: "Select user level" },
                  ...userLevels.map((level) => ({ value: String(level.value), label: level.label })),
                ]}
                value={selectedUserLevel}
                onChange={setSelectedUserLevel}
                placeholder="Select user level"
                disabled={!selectedUserForRole}
              />
              <p className="text-xs text-zinc-500 mt-1">
                Choose between Attorney or Officer
              </p>
            </div>

            {/* Is Admin Selection */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-zinc-700">
                Is Admin <span className="text-red-600">*</span>
              </label>
              <SearchableSelect
                options={[
                  { value: "", label: "Select admin status" },
                  { value: "yes", label: "Admin" },
                  { value: "no", label: "Not Admin" },
                ]}
                value={selectedIsAdmin}
                onChange={setSelectedIsAdmin}
                placeholder="Select admin status"
                disabled={!selectedUserForRole}
              />
              <p className="text-xs text-zinc-500 mt-1">
                Grant or revoke admin privileges
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-zinc-200">
            <button
              type="button"
              onClick={handleClear}
              className="rounded border border-zinc-300 bg-white px-6 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleSaveRole}
              disabled={savingRole || !selectedUserForRole || !selectedUserLevel || !selectedIsAdmin}
              className="rounded bg-red-900 px-6 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {savingRole ? "Saving..." : "Save Role"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
