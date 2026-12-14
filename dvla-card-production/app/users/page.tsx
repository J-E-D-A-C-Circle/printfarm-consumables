"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, Shield, Pencil, Check, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useCurrentUser } from "@/lib/useCurrentUser";

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  station_name: string | null;
  is_active: number;
  created_at: string;
}

const ROLES = [
  "Administrator",
  "Production Supervisor",
  "Production Officer",
  "Dispatch Officer",
  "Viewer",
];

export default function UsersPage() {
  const { loaded, canViewUsers, canManageUsers } = useCurrentUser();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Production Officer");
  const [stationName, setStationName] = useState("Headquarters");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState("Production Officer");
  const [editStation, setEditStation] = useState("Headquarters");
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState("");

  const load = async () => {
    const res = await fetch("/api/users");
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users || []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setError("");
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, role, station_name: stationName }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to create user");
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    setMsg("User account created.");
    load();
  };

  const saveEdit = async (id: number) => {
    setMsg("");
    setError("");
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        name: editName,
        email: editEmail,
        role: editRole,
        station_name: editStation,
        is_active: editActive,
        password: editPassword,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to update user");
      return;
    }
    setEditingId(null);
    setEditPassword("");
    setMsg(`Updated user "${editName}".`);
    load();
  };

  const toggleActive = async (u: UserRow) => {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, is_active: u.is_active ? 0 : 1 }),
    });
    load();
  };

  if (loaded && !canViewUsers) {
    return (
      <AppShell title="Users & Roles" subtitle="Manage License Card Production staff accounts">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md mx-auto mt-8">
          <h2 className="text-sm font-bold text-slate-900">Access Restricted</h2>
          <p className="text-xs text-slate-500 mt-1.5">
            You do not have permission to view or manage user accounts.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Users & Roles" subtitle="Create and edit License Card Production staff accounts">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {canManageUsers && (
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3 h-fit"
          >
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#004D2C]" />
            Add Staff Account
          </h2>
          {msg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-medium">
              {msg}
            </div>
          )}
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}
          <input
            required
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
          />
          <input
            required
            type="email"
            placeholder="Email (e.g. staff@dvla.gov.gh)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
          />
          <input
            required
            type="password"
            minLength={6}
            placeholder="Temporary Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            placeholder="Station"
            value={stationName}
            onChange={(e) => setStationName(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
          />
          <button
            type="submit"
            className="w-full py-2.5 bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold rounded-xl"
          >
            Create Account
          </button>
        </form>
        )}

        <div className={`${canManageUsers ? "lg:col-span-2" : "lg:col-span-3"} bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden`}>
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#004D2C]" />
            Registered Accounts ({users.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Name &amp; Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isEditing = editingId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Full Name"
                              className="w-full px-2 py-1 text-xs border border-[#004D2C] rounded-lg bg-white"
                            />
                            <input
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              placeholder="Email"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                            <input
                              type="password"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              placeholder="New password (leave blank to keep)"
                              className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                        ) : (
                          <div>
                            <div className="font-bold text-slate-900">{u.name}</div>
                            <div className="text-[11px] text-slate-500">{u.email}</div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <select
                            value={editRole}
                            onChange={(e) => setEditRole(e.target.value)}
                            className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#004D2C]">
                            {u.role}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {isEditing ? (
                          <input
                            value={editStation}
                            onChange={(e) => setEditStation(e.target.value)}
                            className="w-28 px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                          />
                        ) : (
                          u.station_name || "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={editActive}
                              onChange={(e) => setEditActive(e.target.checked)}
                            />
                            Active
                          </label>
                        ) : (
                          <button
                            type="button"
                            onClick={() => canManageUsers && toggleActive(u)}
                            disabled={!canManageUsers}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${canManageUsers ? "cursor-pointer" : "cursor-default"} ${
                              u.is_active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {u.is_active ? "Active" : "Disabled"}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEdit(u.id)}
                              className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              title="Save changes"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditPassword("");
                              }}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : canManageUsers ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(u.id);
                              setEditName(u.name);
                              setEditEmail(u.email);
                              setEditRole(u.role);
                              setEditStation(u.station_name || "Headquarters");
                              setEditActive(Boolean(u.is_active));
                              setEditPassword("");
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#004D2C] hover:bg-emerald-50"
                            title="Edit user"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
