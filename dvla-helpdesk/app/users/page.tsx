"use client";

import { useState, useEffect, useCallback } from "react";
import { UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

interface UserRow {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  station_name: string | null;
  status: string;
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("IT Technician");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/users", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: firstName,
        last_name: lastName,
        email,
        password,
        role,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to create user");
      return;
    }
    setFirstName("");
    setLastName("");
    setEmail("");
    setPassword("");
    load();
  };

  const toggleStatus = async (u: UserRow) => {
    await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: u.id,
        status: u.status === "Active" ? "Inactive" : "Active",
      }),
    });
    load();
  };

  return (
    <AppShell title="User & Role Management" subtitle="Manage IT technicians and station officer accounts">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#004D2C]" /> Create Account
          </h2>
          {error && <div className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">{error}</div>}
          <input
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First Name"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <input
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Last Name"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (e.g., officer@dvla.gov.gh)"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <input
            required
            type="password"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Temporary Password (6+ chars)"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option>Administrator</option>
            <option>IT Supervisor</option>
            <option>IT Technician</option>
            <option>Station Officer</option>
            <option>Viewer</option>
          </select>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#004D2C] hover:bg-[#006B3F] text-white text-xs font-semibold cursor-pointer"
          >
            Add User
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {u.first_name} {u.last_name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 font-medium">{u.role}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.status === "Active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleStatus(u)}
                        className="text-xs font-semibold text-[#004D2C] hover:underline cursor-pointer"
                      >
                        {u.status === "Active" ? "Deactivate" : "Activate"}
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
