"use client";

import React, { useEffect, useState } from "react";
import { UserPlus, Shield } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

interface UserRow {
  id: number;
  name: string;
  email: string;
  role: string;
  station_name: string | null;
  is_active: number;
  created_at: string;
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Production Officer");
  const [stationName, setStationName] = useState("Headquarters");
  const [msg, setMsg] = useState("");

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
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, role, station_name: stationName }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Failed to create user");
      return;
    }
    setName("");
    setEmail("");
    setPassword("");
    setMsg("User account created.");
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

  return (
    <AppShell title="Users & Roles" subtitle="Manage License Card Production staff access">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
            <option>Administrator</option>
            <option>Production Supervisor</option>
            <option>Production Officer</option>
            <option>Dispatch Officer</option>
            <option>Viewer</option>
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

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#004D2C]" />
            Registered Accounts ({users.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-bold text-slate-900">{u.name}</td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-[#004D2C]">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.station_name || "—"}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleActive(u)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          u.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {u.is_active ? "Active" : "Disabled"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
