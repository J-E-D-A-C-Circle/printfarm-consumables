"use client";

import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { gooeyToast } from "@/components/ui/gooey-toast";
import {
  SlidersHorizontal,
  Megaphone,
  Layers,
  Building,
  Truck,
  Users,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  Save,
  Loader2,
  UserPlus,
  UserCheck,
  UserX,
  Download,
  KeyRound,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";

interface CategoryRow {
  id: number;
  name: string;
  record_count: number;
  total_units: number;
}

interface SupplierRow {
  id: number;
  name: string;
  contact: string;
  notes: string;
}

interface UserRow {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
  last_login_at: string | null;
}

type CmsTab = "branding" | "categories" | "departments" | "suppliers" | "users";

export default function CmsPage() {
  const [activeTab, setActiveTab] = useState<CmsTab>("branding");
  const [loading, setLoading] = useState(true);

  // Branding & Announcements
  const [settings, setSettings] = useState<Record<string, string>>({
    app_title: "DVLA HARDWARE",
    app_subtitle: "IT ASSET INVENTORY",
    org_name: "Driver and Vehicle Licensing Authority — Ghana",
    announcement_enabled: "false",
    announcement_text: "",
    announcement_type: "info",
    low_stock_threshold: "5",
    default_store_name: "Central Store",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Categories
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [newCategory, setNewCategory] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  // Departments
  const [departments, setDepartments] = useState<CategoryRow[]>([]);
  const [newDepartment, setNewDepartment] = useState("");
  const [addingDepartment, setAddingDepartment] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<number | null>(null);
  const [editDeptName, setEditDeptName] = useState("");

  // Suppliers
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierContact, setNewSupplierContact] = useState("");
  const [newSupplierNotes, setNewSupplierNotes] = useState("");
  const [addingSupplier, setAddingSupplier] = useState(false);

  // Users
  const [users, setUsers] = useState<UserRow[]>([]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Store Officer");
  const [password, setPassword] = useState("Admin@1234");
  const [addingUser, setAddingUser] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cmsRes, catRes, deptRes, usrRes] = await Promise.all([
        fetch("/api/cms", { cache: "no-store" }),
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/departments", { cache: "no-store" }),
        fetch("/api/users", { cache: "no-store" }),
      ]);
      if (cmsRes.ok) {
        const d = await cmsRes.json();
        if (d.settings) setSettings((prev) => ({ ...prev, ...d.settings }));
        if (d.suppliers) setSuppliers(d.suppliers);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        setCategories(d.data || []);
      }
      if (deptRes.ok) {
        const d = await deptRes.json();
        setDepartments(d.data || []);
      }
      if (usrRes.ok) {
        const d = await usrRes.json();
        setUsers(d.data || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings.");
      gooeyToast.success("CMS Settings Saved", {
        description: "System configuration and announcement banner updated.",
      });
    } catch (err) {
      gooeyToast.error("Save Failed", {
        description: err instanceof Error ? err.message : "Could not save CMS settings.",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    setAddingCategory(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCategory.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add category.");
      gooeyToast.success("Category Added", { description: `"${newCategory.trim()}" is now available.` });
      setNewCategory("");
      await loadAll();
    } catch (err) {
      gooeyToast.error("Error", { description: err instanceof Error ? err.message : "Failed to add category." });
    } finally {
      setAddingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryRow) => {
    try {
      const res = await fetch("/api/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cat.id, name: cat.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Cannot delete category.");
      gooeyToast.success("Category Removed", { description: `"${cat.name}" deleted.` });
      await loadAll();
    } catch (err) {
      gooeyToast.error("Cannot Delete", { description: err instanceof Error ? err.message : "Delete failed." });
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplierName.trim()) return;
    setAddingSupplier(true);
    try {
      const res = await fetch("/api/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newSupplierName.trim(),
          contact: newSupplierContact.trim(),
          notes: newSupplierNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save supplier.");
      gooeyToast.success("Supplier Added", { description: `"${newSupplierName.trim()}" saved.` });
      setNewSupplierName("");
      setNewSupplierContact("");
      setNewSupplierNotes("");
      await loadAll();
    } catch (err) {
      gooeyToast.error("Error", { description: err instanceof Error ? err.message : "Failed to add supplier." });
    } finally {
      setAddingSupplier(false);
    }
  };

  const handleDeleteSupplier = async (id: number) => {
    const res = await fetch(`/api/cms?supplierId=${id}`, { method: "DELETE" });
    if (res.ok) {
      gooeyToast.success("Supplier Removed");
      await loadAll();
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingUser(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          role,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create user.");
      gooeyToast.success("Staff Account Created", { description: `${firstName} ${lastName} (${role}) added.` });
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      await loadAll();
    } catch (err) {
      gooeyToast.error("Create User Failed", {
        description: err instanceof Error ? err.message : "Could not create user.",
      });
    } finally {
      setAddingUser(false);
    }
  };

  const handleToggleUserStatus = async (u: UserRow) => {
    const nextStatus = u.status === "Active" ? "Inactive" : "Active";
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, status: nextStatus }),
    });
    if (res.ok) {
      gooeyToast.success("User Updated", { description: `${u.first_name} marked ${nextStatus}.` });
      await loadAll();
    } else {
      const d = await res.json();
      gooeyToast.error("Update Failed", { description: d.error || "Administrator role required." });
    }
  };

  const handleDeleteUser = async (u: UserRow) => {
    const res = await fetch(`/api/users?id=${u.id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) {
      gooeyToast.success("User Deleted", { description: `${u.email} removed.` });
      await loadAll();
    } else {
      gooeyToast.error("Delete Failed", { description: data.error || "Could not delete user." });
    }
  };

  const handleChangeUserRole = async (u: UserRow, nextRole: string) => {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, role: nextRole }),
    });
    if (res.ok) {
      gooeyToast.success("Role Updated", { description: `${u.first_name} is now ${nextRole}.` });
      await loadAll();
    } else {
      const d = await res.json();
      gooeyToast.error("Update Failed", { description: d.error || "Could not update role." });
    }
  };

  const handleResetUserPassword = async (u: UserRow) => {
    const nextPassword = window.prompt(
      `Enter a new password (min 8 chars) for ${u.first_name} ${u.last_name}:`
    );
    if (!nextPassword) return;
    if (nextPassword.length < 8) {
      gooeyToast.error("Password Too Short", { description: "Minimum 8 characters required." });
      return;
    }
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, password: nextPassword }),
    });
    if (res.ok) {
      gooeyToast.success("Password Reset", { description: `Password updated for ${u.email}.` });
    } else {
      const d = await res.json();
      gooeyToast.error("Reset Failed", { description: d.error || "Could not reset password." });
    }
  };

  const handleExportBackup = async () => {
    setExportingBackup(true);
    try {
      const res = await fetch("/api/backup", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Backup failed.");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `DVLA_Hardware_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      gooeyToast.success("System Backup Downloaded", {
        description: `Backed up ${data.counts?.hardware_items ?? 0} hardware items & ${data.counts?.stations ?? 0} stations.`,
      });
    } catch (err) {
      gooeyToast.error("Backup Failed", {
        description: err instanceof Error ? err.message : "Could not export backup.",
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDepartment.trim()) return;
    setAddingDepartment(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newDepartment.trim() }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not add department.");
      gooeyToast.success("Department Added", { description: `${newDepartment.trim()} is now available.` });
      setNewDepartment("");
      await loadAll();
    } catch (err) {
      gooeyToast.error("Add Failed", { description: err instanceof Error ? err.message : "Error" });
    } finally {
      setAddingDepartment(false);
    }
  };

  const handleRenameDepartment = async (id: number) => {
    if (!editDeptName.trim()) return;
    const res = await fetch("/api/departments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, name: editDeptName.trim() }),
    });
    const d = await res.json();
    if (res.ok) {
      gooeyToast.success("Department Renamed", { description: `Updated to ${editDeptName.trim()}.` });
      setEditingDeptId(null);
      await loadAll();
    } else {
      gooeyToast.error("Rename Failed", { description: d.error || "Could not rename." });
    }
  };

  const handleDeleteDepartment = async (dept: CategoryRow) => {
    const res = await fetch(`/api/departments?id=${dept.id}`, { method: "DELETE" });
    if (res.ok) {
      gooeyToast.success("Department Removed", { description: `${dept.name} deactivated.` });
      await loadAll();
    } else {
      gooeyToast.error("Remove Failed");
    }
  };

  const tabs: Array<{ id: CmsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "branding", label: "Branding & Notices", icon: Megaphone },
    { id: "categories", label: `Categories (${categories.length})`, icon: Layers },
    { id: "departments", label: `Departments (${departments.length})`, icon: Building },
    { id: "suppliers", label: `Suppliers (${suppliers.length})`, icon: Truck },
    { id: "users", label: `Users & Roles (${users.length})`, icon: Users },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <p className="text-sm text-slate-500">
          Manage portal branding, system-wide announcement banners, hardware categories, suppliers, and staff access control.
        </p>

        {/* Tab Bar */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2 transition-all ${
                  active
                    ? "bg-dvla-green text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300"
                }`}
              >
                <t.icon className={`h-3.5 w-3.5 ${active ? "text-dvla-gold" : "text-slate-400"}`} />
                {t.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="text-center py-14 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-dvla-green mb-2" />
            Loading CMS configuration...
          </div>
        ) : (
          <>
            {/* TAB 1: BRANDING & ANNOUNCEMENTS */}
            {activeTab === "branding" && (
              <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="border-slate-200/80 bg-white shadow-none">
                  <CardHeader>
                    <CardTitle className="text-base">Portal Branding & Defaults</CardTitle>
                    <CardDescription className="text-xs">
                      Configure organization identity and store defaults.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Application Title</Label>
                      <Input
                        value={settings.app_title || ""}
                        onChange={(e) => setSettings((s) => ({ ...s, app_title: e.target.value }))}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Application Subtitle</Label>
                      <Input
                        value={settings.app_subtitle || ""}
                        onChange={(e) => setSettings((s) => ({ ...s, app_subtitle: e.target.value }))}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Organization Name</Label>
                      <Input
                        value={settings.org_name || ""}
                        onChange={(e) => setSettings((s) => ({ ...s, org_name: e.target.value }))}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-slate-700">Default Store Location</Label>
                        <Input
                          value={settings.default_store_name || "Central Store"}
                          onChange={(e) => setSettings((s) => ({ ...s, default_store_name: e.target.value }))}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-slate-700">Low Stock Alert Threshold</Label>
                        <Input
                          type="number"
                          min={0}
                          value={settings.low_stock_threshold || "5"}
                          onChange={(e) => setSettings((s) => ({ ...s, low_stock_threshold: e.target.value }))}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-slate-200/80 bg-white shadow-none">
                  <CardHeader>
                    <CardTitle className="text-base">System-Wide Announcement Banner</CardTitle>
                    <CardDescription className="text-xs">
                      Publish an active notice across all pages for IT & station officers.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                      <div>
                        <div className="text-xs font-medium text-slate-800">Enable Banner Notice</div>
                        <div className="text-[11px] text-slate-500">Display announcement at top of workspace</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.announcement_enabled === "true"}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            announcement_enabled: e.target.checked ? "true" : "false",
                          }))
                        }
                        className="h-4 w-4 accent-dvla-green"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Banner Severity</Label>
                      <select
                        value={settings.announcement_type || "info"}
                        onChange={(e) => setSettings((s) => ({ ...s, announcement_type: e.target.value }))}
                        className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800"
                      >
                        <option value="info">Info (Blue)</option>
                        <option value="warning">Warning (Amber)</option>
                        <option value="success">Success (Emerald)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-slate-700">Announcement Message</Label>
                      <textarea
                        rows={3}
                        value={settings.announcement_text || ""}
                        onChange={(e) => setSettings((s) => ({ ...s, announcement_text: e.target.value }))}
                        placeholder="e.g. Q4 Hardware Audit starts Monday. Ensure all station serial numbers are updated."
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button
                        type="submit"
                        disabled={savingSettings}
                        className="flex-1 bg-dvla-green hover:bg-dvla-green-light text-white text-xs h-9 gap-2"
                      >
                        {savingSettings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                        Save CMS Configuration
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={exportingBackup}
                        onClick={handleExportBackup}
                        className="h-9 text-xs border-slate-200 gap-1.5"
                      >
                        {exportingBackup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-dvla-green" />}
                        Export Backup
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </form>
            )}

            {/* TAB 2: HARDWARE CATEGORIES */}
            {activeTab === "categories" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="border-slate-200/80 bg-white shadow-none h-fit">
                  <CardHeader>
                    <CardTitle className="text-base">Add Hardware Category</CardTitle>
                    <CardDescription className="text-xs">
                      Create new categories for stock-in and filtering.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddCategory} className="space-y-3">
                      <Input
                        value={newCategory}
                        onChange={(e) => setNewCategory(e.target.value)}
                        placeholder="e.g. Servers, Tablets, Projectors"
                        className="h-9 text-xs"
                        required
                      />
                      <Button
                        type="submit"
                        disabled={addingCategory}
                        className="w-full bg-dvla-green hover:bg-dvla-green-light text-white text-xs h-9 gap-1.5"
                      >
                        {addingCategory ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                        Add Category
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="border-slate-200/80 bg-white shadow-none lg:col-span-2 overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/70">
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Category Name</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Records</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Total Units</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {categories.map((c) => (
                        <TableRow key={c.id} className="border-b border-slate-100 text-xs">
                          <TableCell className="px-4 py-3 font-medium text-slate-800">{c.name}</TableCell>
                          <TableCell className="px-4 py-3 text-center text-slate-600">{c.record_count}</TableCell>
                          <TableCell className="px-4 py-3 text-center font-semibold text-slate-800">{c.total_units}</TableCell>
                          <TableCell className="px-4 py-3 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteCategory(c)}
                              disabled={c.record_count > 0}
                              className="h-7 px-2 text-xs border-slate-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                              title={c.record_count > 0 ? "In use by hardware records" : "Delete category"}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              </div>
            )}

            {/* TAB 2B: DEPARTMENTS */}
            {activeTab === "departments" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="border-slate-200/80 bg-white shadow-none h-fit">
                  <CardHeader>
                    <CardTitle className="text-base">Add Department</CardTitle>
                    <CardDescription className="text-xs">
                      Add DVLA departments/units for hardware assignment and filtering.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddDepartment} className="space-y-3">
                      <Input
                        required
                        value={newDepartment}
                        onChange={(e) => setNewDepartment(e.target.value)}
                        placeholder="e.g. Driver Licensing, IT & Systems"
                        className="h-9 text-xs"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={addingDepartment}
                        className="w-full bg-dvla-green hover:bg-dvla-green-light text-white text-xs h-9 gap-1.5"
                      >
                        {addingDepartment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                        Add Department
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="border-slate-200/80 bg-white shadow-none lg:col-span-2 overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/70">
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Department Name</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Records</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-center">Total Units</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {departments.map((d) => {
                        const isEditing = editingDeptId === d.id;
                        return (
                          <TableRow key={d.id} className="border-b border-slate-100 text-xs">
                            <TableCell className="px-4 py-3 font-medium text-slate-800">
                              {isEditing ? (
                                <Input
                                  value={editDeptName}
                                  onChange={(e) => setEditDeptName(e.target.value)}
                                  className="h-8 text-xs"
                                  autoFocus
                                />
                              ) : (
                                d.name
                              )}
                            </TableCell>
                            <TableCell className="px-4 py-3 text-center text-slate-600">{d.record_count}</TableCell>
                            <TableCell className="px-4 py-3 text-center font-semibold text-slate-800">{d.total_units}</TableCell>
                            <TableCell className="px-4 py-3 text-right whitespace-nowrap">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleRenameDepartment(d.id)}
                                    className="h-7 px-2 text-xs border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setEditingDeptId(null)}
                                    className="h-7 px-2 text-xs border-slate-200"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setEditingDeptId(d.id);
                                      setEditDeptName(d.name);
                                    }}
                                    className="h-7 px-2 text-xs border-slate-200 text-slate-600 hover:text-dvla-green"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleDeleteDepartment(d)}
                                    className="h-7 px-2 text-xs border-slate-200 text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </Card>
              </div>
            )}

            {/* TAB 3: SUPPLIERS DIRECTORY */}
            {activeTab === "suppliers" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="border-slate-200/80 bg-white shadow-none h-fit">
                  <CardHeader>
                    <CardTitle className="text-base">Add Supplier / Source</CardTitle>
                    <CardDescription className="text-xs">
                      Approved vendors appear as suggestions during stock-in.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddSupplier} className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-700">Supplier Name *</Label>
                        <Input
                          value={newSupplierName}
                          onChange={(e) => setNewSupplierName(e.target.value)}
                          placeholder="e.g. Global Service LTD"
                          className="h-9 text-xs"
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-700">Contact Phone / Email</Label>
                        <Input
                          value={newSupplierContact}
                          onChange={(e) => setNewSupplierContact(e.target.value)}
                          placeholder="Optional contact info"
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-slate-700">Notes</Label>
                        <Input
                          value={newSupplierNotes}
                          onChange={(e) => setNewSupplierNotes(e.target.value)}
                          placeholder="e.g. Primary HP AIO vendor"
                          className="h-9 text-xs"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={addingSupplier}
                        className="w-full bg-dvla-green hover:bg-dvla-green-light text-white text-xs h-9 gap-1.5"
                      >
                        {addingSupplier ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                        Save Supplier
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="border-slate-200/80 bg-white shadow-none lg:col-span-2 overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50/70">
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Supplier Name</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Contact</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Notes</TableHead>
                        <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {suppliers.map((s) => (
                        <TableRow key={s.id} className="border-b border-slate-100 text-xs">
                          <TableCell className="px-4 py-3 font-medium text-slate-800">{s.name}</TableCell>
                          <TableCell className="px-4 py-3 text-slate-600">{s.contact || "—"}</TableCell>
                          <TableCell className="px-4 py-3 text-slate-500">{s.notes || "—"}</TableCell>
                          <TableCell className="px-4 py-3 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteSupplier(s.id)}
                              className="h-7 px-2 text-xs border-slate-200 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              </div>
            )}

            {/* TAB 4: USERS & ACCESS CONTROL */}
            {activeTab === "users" && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="border-slate-200/80 bg-white shadow-none h-fit">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <UserPlus className="h-4 w-4 text-dvla-green" />
                      Add Staff Account
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Create role-based access accounts (Admin required).
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddUser} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="First Name *"
                          className="h-9 text-xs"
                          required
                        />
                        <Input
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Last Name *"
                          className="h-9 text-xs"
                          required
                        />
                      </div>
                      <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="staff@dvla.gov.gh *"
                        className="h-9 text-xs"
                        required
                      />
                      <Input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone (optional)"
                        className="h-9 text-xs"
                      />
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="w-full h-9 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-800"
                      >
                        <option value="Administrator">Administrator</option>
                        <option value="Supervisor">Supervisor</option>
                        <option value="Store Officer">Store Officer</option>
                        <option value="Station Officer">Station Officer</option>
                        <option value="Viewer">Viewer</option>
                      </select>
                      <Input
                        type="text"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Initial Password"
                        className="h-9 text-xs font-mono"
                        required
                      />
                      <Button
                        type="submit"
                        disabled={addingUser}
                        className="w-full bg-dvla-green hover:bg-dvla-green-light text-white text-xs h-9 gap-1.5"
                      >
                        {addingUser ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                        Create Account
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="border-slate-200/80 bg-white shadow-none lg:col-span-2 overflow-hidden">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-slate-50/70">
                          <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Staff Member</TableHead>
                          <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Role</TableHead>
                          <TableHead className="text-xs font-medium text-slate-600 px-4 py-3">Status</TableHead>
                          <TableHead className="text-xs font-medium text-slate-600 px-4 py-3 text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {users.map((u) => (
                          <TableRow key={u.id} className="border-b border-slate-100 text-xs">
                            <TableCell className="px-4 py-3">
                              <div className="font-medium text-slate-800">
                                {u.first_name} {u.last_name}
                              </div>
                              <div className="text-[11px] text-slate-500">{u.email}</div>
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <select
                                value={u.role}
                                onChange={(e) => handleChangeUserRole(u, e.target.value)}
                                className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] text-slate-700"
                              >
                                <option value="Administrator">Administrator</option>
                                <option value="Supervisor">Supervisor</option>
                                <option value="Store Officer">Store Officer</option>
                                <option value="Station Officer">Station Officer</option>
                                <option value="Viewer">Viewer</option>
                              </select>
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <Badge
                                variant="outline"
                                className={`text-[10px] ${
                                  u.status === "Active"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-red-50 text-red-700 border-red-200"
                                }`}
                              >
                                {u.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleResetUserPassword(u)}
                                  className="h-7 px-2 text-xs border-slate-200 text-slate-600 hover:text-dvla-green"
                                  title="Reset Password"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleToggleUserStatus(u)}
                                  className="h-7 px-2 text-xs border-slate-200"
                                  title={u.status === "Active" ? "Deactivate" : "Activate"}
                                >
                                  {u.status === "Active" ? (
                                    <UserX className="h-3.5 w-3.5 text-amber-600" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                  )}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDeleteUser(u)}
                                  className="h-7 px-2 text-xs border-slate-200 text-red-600 hover:bg-red-50"
                                  title="Delete user"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
