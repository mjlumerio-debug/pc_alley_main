"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import {
  UserPlus,
  Search,
  MoreVertical,
  Building2,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { apiUrl } from "@/lib/api";
import { useNotifications } from "@/context/NotificationContext";
import { showSuccess, showError } from "@/context/ModalContext";

// ─── Constants ────────────────────────────────────────────────────────────────
const PAGE_SIZE = 10;

// ─── Helpers ──────────────────────────────────────────────────────────────────
const blankForm = (currentUser, branches, availableRoles) => ({
  full_name: "",
  username: "",
  password: "",
  role: availableRoles[0]?.value || "employee",
  branch_id:
    currentUser?.role === "branch_admin"
      ? String(currentUser.branch_id)
      : branches[0]
      ? String(branches[0].id)
      : "",
});

// ─── SortIcon ─────────────────────────────────────────────────────────────────
function SortIcon({ field, sortField, sortDir }) {
  if (sortField !== field)
    return <ChevronsUpDown size={10} className="inline ml-1 text-main/20" />;
  return sortDir === "asc" ? (
    <ChevronUp size={10} className="inline ml-1 text-brand-neonblue" />
  ) : (
    <ChevronDown size={10} className="inline ml-1 text-brand-neonblue" />
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function StaffPage() {
  const { addNotification } = useNotifications();

  // ── Auth / data ───────────────────────────────────────────────────────────
  const [currentUser, setCurrentUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Search / filter / sort / page ─────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all"); // 'all' | 'employee' | 'branch_admin'
  const [sortField, setSortField] = useState("id");
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);

  // ── Modals ────────────────────────────────────────────────────────────────
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null); // null = create mode
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // ── Form state ────────────────────────────────────────────────────────────
  const [formData, setFormData] = useState({
    full_name: "",
    username: "",
    password: "",
    role: "employee",
    branch_id: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [usernameError, setUsernameError] = useState("");
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const usernameDebounceRef = useRef(null);

  // ── Row action dropdown ───────────────────────────────────────────────────
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRef = useRef(null);

  // ── Derived ───────────────────────────────────────────────────────────────
  const isSuperAdmin = currentUser?.role === "super_admin";
  const pageTitle = isSuperAdmin ? "PERSONNEL REGISTRY" : "STAFF REGISTRY";
  const createLabel = isSuperAdmin ? "Register Personnel" : "Register Staff";
  const isEditMode = !!editingStaff;

  const availableRoles = isSuperAdmin
    ? [
        { value: "employee", label: "Staff" },
        { value: "branch_admin", label: "Manager" },
      ]
    : [{ value: "employee", label: "Staff" }];

  // ── Effects ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const storedUser = JSON.parse(sessionStorage.getItem("user"));
    setCurrentUser(storedUser);
    if (storedUser?.role === "employee") {
      window.location.href = "/dashboard";
      return;
    }
    fetchData();
  }, []);

  useEffect(() => {
    if (currentUser?.role === "super_admin") fetchData();
  }, [selectedBranch]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!openMenuId) return;
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target))
        setOpenMenuId(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openMenuId]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [searchQuery, selectedBranch, roleFilter, sortField, sortDir]);

  // ── Data fetching ─────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    const token = sessionStorage.getItem("token");
    const usersUrl = selectedBranch
      ? `/api/auth/users?branch_id=${selectedBranch}`
      : "/api/auth/users";
    setLoading(true);
    try {
      const [uRes, bRes] = await Promise.all([
        fetch(apiUrl(usersUrl), { headers: { Authorization: `Bearer ${token}` } }),
        fetch(apiUrl("/api/branches"), { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const uData = await uRes.json();
      const bData = await bRes.json();
      if (uRes.ok) setUsers(Array.isArray(uData) ? uData : uData.data || []);
      if (bRes.ok) setBranches(bData);
    } catch (err) {
      console.error("Staff registry fetch failed:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedBranch]);

  // ── Computed list (filter → sort → paginate) ──────────────────────────────
  const baseUsers = isSuperAdmin
    ? users.filter((u) => u.role !== "super_admin")
    : users.filter((u) => u.role === "employee");

  const filteredUsers = baseUsers.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.username?.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q) ||
      u.Branch?.name?.toLowerCase().includes(q) ||
      u.role?.toLowerCase().includes(q) ||
      `stf-${String(u.id).padStart(4, "0")}`.includes(q);

    const matchesRole =
      roleFilter === "all" || u.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    let av, bv;
    switch (sortField) {
      case "id":        av = a.id;                       bv = b.id;                       break;
      case "full_name": av = (a.full_name || "").toLowerCase(); bv = (b.full_name || "").toLowerCase(); break;
      case "username":  av = (a.username || "").toLowerCase();  bv = (b.username || "").toLowerCase();  break;
      case "role":      av = a.role;                     bv = b.role;                     break;
      case "branch":    av = (a.Branch?.name || "").toLowerCase(); bv = (b.Branch?.name || "").toLowerCase(); break;
      default:          av = a.id; bv = b.id;
    }
    if (av < bv) return sortDir === "asc" ? -1 : 1;
    if (av > bv) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  const totalPages = Math.max(1, Math.ceil(sortedUsers.length / PAGE_SIZE));
  const pagedUsers = sortedUsers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // ── Sort toggling ─────────────────────────────────────────────────────────
  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  // ── Username availability check ───────────────────────────────────────────
  const checkUsernameAvailability = (value) => {
    if (usernameDebounceRef.current) clearTimeout(usernameDebounceRef.current);
    const trimmed = value.trim().toLowerCase();
    // In edit mode, skip check if unchanged
    if (isEditMode && trimmed === editingStaff.username.toLowerCase()) {
      setUsernameError("");
      setUsernameChecking(false);
      return;
    }
    if (!trimmed) {
      setUsernameError("");
      setUsernameChecking(false);
      return;
    }
    setUsernameChecking(true);
    setUsernameError("");
    usernameDebounceRef.current = setTimeout(async () => {
      try {
        const token = sessionStorage.getItem("token");
        const res = await fetch(
          apiUrl(`/api/auth/users?search=${encodeURIComponent(trimmed)}`),
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json();
        const rows = Array.isArray(data) ? data : data.data || [];
        const taken = rows.some(
          (u) =>
            u.username.toLowerCase() === trimmed &&
            (!isEditMode || u.id !== editingStaff.id)
        );
        setUsernameError(taken ? `Username "${trimmed}" is already taken.` : "");
      } catch {
        // silently ignore
      } finally {
        setUsernameChecking(false);
      }
    }, 500);
  };

  // ── Form reset / open helpers ─────────────────────────────────────────────
  const resetForm = () => {
    setFormData(blankForm(currentUser, branches, availableRoles));
    setShowPassword(false);
    setUsernameError("");
    setUsernameChecking(false);
    if (usernameDebounceRef.current) clearTimeout(usernameDebounceRef.current);
  };

  const openCreateModal = () => {
    setEditingStaff(null);
    resetForm();
    setIsFormModalOpen(true);
  };

  const openEditModal = (staff) => {
    setOpenMenuId(null);
    setEditingStaff(staff);
    setFormData({
      full_name: staff.full_name || "",
      username: staff.username || "",
      password: "",
      role: staff.role || "employee",
      branch_id: String(staff.branch_id || ""),
    });
    setShowPassword(false);
    setUsernameError("");
    setUsernameChecking(false);
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    setIsFormModalOpen(false);
    setEditingStaff(null);
    resetForm();
  };

  // ── Create ────────────────────────────────────────────────────────────────
  const handleCreate = async (e) => {
    e.preventDefault();
    if (!branches.length) {
      showError("No branches available. Create a branch first.");
      return;
    }
    const payload = {
      ...formData,
      full_name: formData.full_name.trim(),
      role: isSuperAdmin ? formData.role : "employee",
      username: formData.username.trim().toLowerCase(),
      branch_id:
        currentUser?.role === "branch_admin"
          ? Number(currentUser.branch_id)
          : Number(formData.branch_id),
    };

    if (!payload.full_name) return showError("Please enter the staff member's full name.");
    if (!payload.username)  return showError("Please enter a username for the staff account.");
    if (!payload.password || payload.password.length < 6)
      return showError("Password must be at least 6 characters.");
    if (!payload.branch_id || Number.isNaN(payload.branch_id))
      return showError("Please assign a branch for the staff account.");

    setFormSubmitting(true);
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch(apiUrl("/api/auth/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok) {
        closeFormModal();
        addNotification({
          type: "success",
          title: payload.role === "branch_admin" ? "Manager Registered" : "Staff Registered",
          message: `${payload.full_name} was created for ${
            branches.find((b) => b.id === payload.branch_id)?.name || "the selected branch"
          }.`,
        });
        showSuccess(`${payload.role === "branch_admin" ? "Manager" : "Staff"} account created`);
        fetchData();
      } else if (res.status === 409) {
        setUsernameError(data.message || "Username is already taken.");
      } else if (data.errors && Array.isArray(data.errors)) {
        const msgs = data.errors.map((entry) => Object.values(entry)[0]).join("\n");
        showError(msgs);
      } else {
        showError(data.message || "Failed to register staff account.");
      }
    } catch {
      showError("Network connection error");
    } finally {
      setFormSubmitting(false);
    }
  };

  // ── Update ────────────────────────────────────────────────────────────────
  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingStaff) return;

    const payload = {
      full_name: formData.full_name.trim(),
      username: formData.username.trim().toLowerCase(),
      role: isSuperAdmin ? formData.role : editingStaff.role,
      branch_id:
        currentUser?.role === "branch_admin"
          ? Number(currentUser.branch_id)
          : Number(formData.branch_id),
    };
    if (formData.password) payload.password = formData.password;

    if (!payload.full_name) return showError("Full name is required.");
    if (!payload.username)  return showError("Username is required.");
    if (formData.password && formData.password.length < 6)
      return showError("Password must be at least 6 characters.");

    setFormSubmitting(true);
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch(apiUrl(`/api/auth/users/${editingStaff.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok) {
        // Optimistic in-place update
        setUsers((prev) =>
          prev.map((u) =>
            u.id === editingStaff.id ? { ...u, ...data.user } : u
          )
        );
        closeFormModal();
        addNotification({
          type: "success",
          title: "Staff Updated",
          message: `${payload.full_name}'s account was updated successfully.`,
        });
        showSuccess("Staff account updated");
      } else if (res.status === 409) {
        setUsernameError(data.message || "Username is already taken.");
      } else if (data.errors && Array.isArray(data.errors)) {
        showError(data.errors.map((entry) => Object.values(entry)[0]).join(", "));
      } else {
        showError(data.message || "Failed to update staff account.");
      }
    } catch {
      showError("Network connection error");
    } finally {
      setFormSubmitting(false);
    }
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const openDeleteModal = (staff) => {
    setOpenMenuId(null);
    setDeleteTarget(staff);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    const token = sessionStorage.getItem("token");
    try {
      const res = await fetch(apiUrl(`/api/auth/users/${deleteTarget.id}`), {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
        setIsDeleteModalOpen(false);
        setDeleteTarget(null);
        addNotification({
          type: "success",
          title: "Account Terminated",
          message: `${deleteTarget.full_name || deleteTarget.username}'s account was removed.`,
        });
        showSuccess("Account terminated successfully");
      } else {
        const data = await res.json();
        showError(data.message || "Failed to terminate account");
      }
    } catch {
      showError("Network connection error");
    } finally {
      setDeletingId(null);
    }
  };

  // ── Shared form submit handler ────────────────────────────────────────────
  const handleFormSubmit = (e) => {
    if (isEditMode) return handleUpdate(e);
    return handleCreate(e);
  };

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="flex bg-brand-bgbase min-h-screen text-main font-dmsans transition-colors duration-300">
      <Sidebar />

      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        <TopBar title={pageTitle} />

        <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-10 custom-scrollbar relative z-10 bg-brand-bgbase text-main">
          {/* ── Stats cards ── */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 mb-8">
            <div className="bg-brand-surface border border-border rounded-2xl p-6 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[3px] text-main/40 mb-2">
                {isSuperAdmin ? "Visible Personnel" : "Visible Staff"}
              </p>
              <p className="text-3xl font-rajdhani font-black text-main">
                {baseUsers.length}
              </p>
            </div>
            <div className="bg-brand-surface border border-border rounded-2xl p-6 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[3px] text-main/40 mb-2">
                Authority
              </p>
              <p className="text-lg font-black text-main">
                {currentUser?.role === "branch_admin" ? "Branch Manager" : "Super Admin"}
              </p>
            </div>
            <div className="bg-brand-surface border border-border rounded-2xl p-6 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-[3px] text-main/40 mb-2">
                Scope
              </p>
              <p className="text-lg font-black text-main">
                {currentUser?.role === "branch_admin"
                  ? currentUser?.branch_name || "Assigned Branch"
                  : "All Branches"}
              </p>
            </div>
          </div>

          {/* ── Table card ── */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-brand-surface border border-border rounded-2xl p-6 lg:p-8 shadow-sm"
          >
            {/* ── Toolbar ── */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-6 mb-6">
              <div className="relative group w-full md:max-w-md">
                <Search
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-muted group-focus-within:text-brand-neonblue transition-colors"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isSuperAdmin
                      ? "Search personnel name, username, role, or branch..."
                      : "Search staff name, username, or branch..."
                  }
                  className="w-full bg-brand-bgbase border border-border rounded-xl py-2.5 pl-11 pr-4 text-xs text-main focus:outline-none focus:border-brand-neonblue/30 transition-all font-bold"
                />
              </div>

              <div className="flex items-center gap-3 w-full md:w-auto">
                {isSuperAdmin && (
                  <select
                    value={selectedBranch}
                    onChange={(e) => setSelectedBranch(e.target.value)}
                    className="bg-brand-bgbase border border-border rounded-xl py-2.5 px-4 text-xs text-main focus:outline-none focus:border-brand-neonblue/30 transition-all font-bold"
                  >
                    <option value="" className="bg-brand-surface">All Branches</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id} className="bg-brand-surface">
                        {branch.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={openCreateModal}
                  className="btn-premium h-11 w-full md:w-auto px-8 rounded-full whitespace-nowrap"
                >
                  <UserPlus size={18} /> {createLabel}
                </button>
              </div>
            </div>

            {/* ── Role filter tabs ── */}
            {isSuperAdmin && (
              <div className="flex items-center gap-1 mb-6">
                {[
                  { value: "all", label: "All" },
                  { value: "employee", label: "Staff" },
                  { value: "branch_admin", label: "Manager" },
                ].map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setRoleFilter(tab.value)}
                    className={`px-4 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-[2px] transition-all border ${
                      roleFilter === tab.value
                        ? "bg-brand-neonblue/10 border-brand-neonblue/30 text-brand-neonblue"
                        : "border-border text-muted hover:text-main hover:border-border/60"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <span className="ml-3 text-[10px] text-muted font-bold">
                  {filteredUsers.length} result{filteredUsers.length !== 1 ? "s" : ""}
                </span>
              </div>
            )}

            {/* ── Table ── */}
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] font-black uppercase tracking-widest text-main/40 border-b border-border">
                    {[
                      { field: "id", label: isSuperAdmin ? "Personnel ID" : "Staff ID", cls: "pb-4 pr-4" },
                      { field: "full_name", label: "Full Name", cls: "pb-4 px-4" },
                      { field: "username", label: "Username", cls: "pb-4 px-4" },
                      { field: "role", label: "Role", cls: "pb-4 px-4" },
                      { field: "branch", label: "Branch", cls: "pb-4 px-4" },
                    ].map(({ field, label, cls }) => (
                      <th
                        key={field}
                        className={`${cls} cursor-pointer select-none hover:text-main/60 transition-colors`}
                        onClick={() => toggleSort(field)}
                      >
                        {label}
                        <SortIcon field={field} sortField={sortField} sortDir={sortDir} />
                      </th>
                    ))}
                    <th className="pb-4 pl-4 text-right">Ops</th>
                  </tr>
                </thead>
                <tbody className="text-sm">
                  {loading ? (
                    <tr>
                      <td
                        colSpan="6"
                        className="py-24 text-center text-[10px] font-black uppercase tracking-[4px] text-main/20 animate-pulse"
                      >
                        Syncing Staff Registry...
                      </td>
                    </tr>
                  ) : pagedUsers.length === 0 ? (
                    <tr>
                      <td
                        colSpan="6"
                        className="py-24 text-center text-[10px] font-bold uppercase tracking-[4px] text-muted"
                      >
                        {searchQuery || roleFilter !== "all"
                          ? "No results match your search or filter"
                          : "No Staff Accounts Found"}
                      </td>
                    </tr>
                  ) : (
                    pagedUsers.map((staff) => (
                      <tr
                        key={staff.id}
                        className="border-b border-border hover:bg-brand-muted/5 transition-colors"
                      >
                        {/* Staff ID */}
                        <td className="py-4 pr-4 font-mono text-[10px] text-muted/40 uppercase">
                          STF-{staff.id.toString().padStart(4, "0")}
                        </td>

                        {/* Full Name */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-brand-surface border border-border flex items-center justify-center text-[10px] font-bold text-muted uppercase">
                              {(staff.full_name || staff.username).substring(0, 2)}
                            </div>
                            <div>
                              <p className="text-[13px] font-bold text-main">
                                {staff.full_name || "No full name"}
                              </p>
                              <p className="text-[10px] text-main/30 font-black uppercase tracking-widest">
                                {staff.role === "branch_admin" ? "Branch Manager" : "Branch Staff"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Username */}
                        <td className="py-4 px-4 font-mono text-[11px] text-muted">
                          {staff.username}
                        </td>

                        {/* Role badge */}
                        <td className="py-4 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-widest border ${
                              staff.role === "branch_admin"
                                ? "bg-brand-neonblue/10 border-brand-neonblue/20 text-brand-neonblue"
                                : "bg-orange-400/10 border-orange-400/20 text-orange-400"
                            }`}
                          >
                            {staff.role === "branch_admin" ? "Manager" : "Staff"}
                          </span>
                        </td>

                        {/* Branch */}
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-2 text-[11px] font-bold text-main">
                            <Building2 size={14} className="text-muted" />
                            {staff.Branch?.name || "Unassigned"}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-4 pl-4 text-right relative">
                          <div className="relative inline-block" ref={openMenuId === staff.id ? menuRef : null}>
                            <button
                              onClick={() =>
                                setOpenMenuId((prev) =>
                                  prev === staff.id ? null : staff.id
                                )
                              }
                              className="p-2.5 bg-brand-surface border border-border rounded-xl text-muted hover:text-main transition-all shadow-sm"
                            >
                              <MoreVertical size={14} />
                            </button>

                            <AnimatePresence>
                              {openMenuId === staff.id && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                                  transition={{ duration: 0.1 }}
                                  className="absolute right-0 top-full mt-1 z-50 bg-brand-surface border border-border rounded-xl shadow-xl overflow-hidden min-w-[120px]"
                                >
                                  <button
                                    onClick={() => openEditModal(staff)}
                                    className="flex items-center gap-2 w-full px-4 py-3 text-[11px] font-bold text-main hover:bg-brand-muted/10 transition-colors"
                                  >
                                    <Pencil size={12} className="text-brand-neonblue" />
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => openDeleteModal(staff)}
                                    className="flex items-center gap-2 w-full px-4 py-3 text-[11px] font-bold text-brand-crimson hover:bg-brand-crimson/5 transition-colors"
                                  >
                                    <Trash2 size={12} />
                                    Delete
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* ── Pagination ── */}
            {!loading && sortedUsers.length > PAGE_SIZE && (
              <div className="flex items-center justify-between mt-6 pt-6 border-t border-border">
                <p className="text-[10px] font-bold text-muted uppercase tracking-widest">
                  Showing {(page - 1) * PAGE_SIZE + 1}–
                  {Math.min(page * PAGE_SIZE, sortedUsers.length)} of {sortedUsers.length}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="p-2 rounded-lg border border-border text-muted hover:text-main hover:bg-brand-muted/5 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                    .reduce((acc, p, idx, arr) => {
                      if (idx > 0 && p - arr[idx - 1] > 1) acc.push("...");
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((p, idx) =>
                      p === "..." ? (
                        <span key={`ellipsis-${idx}`} className="px-2 text-[10px] text-muted">…</span>
                      ) : (
                        <button
                          key={p}
                          onClick={() => setPage(p)}
                          className={`w-8 h-8 rounded-lg text-[10px] font-black transition-all ${
                            page === p
                              ? "bg-brand-neonblue/10 border border-brand-neonblue/30 text-brand-neonblue"
                              : "border border-border text-muted hover:text-main hover:bg-brand-muted/5"
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}
                  <button
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="p-2 rounded-lg border border-border text-muted hover:text-main hover:bg-brand-muted/5 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </main>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* CREATE / EDIT MODAL                                                */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {isFormModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeFormModal}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="w-full max-w-lg bg-brand-surface border border-border rounded-[32px] p-6 md:p-10 relative z-10 shadow-2xl overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-brand-crimson/10 blur-[80px] pointer-events-none" />

              {/* Header */}
              <div className="mb-10 flex items-start justify-between">
                <div>
                  <h3 className="text-xl font-rajdhani font-black tracking-[4px] uppercase text-main mb-2">
                    {isEditMode
                      ? "Edit Staff Account"
                      : isSuperAdmin
                      ? "Personnel Registration"
                      : "Staff Registration"}
                  </h3>
                  <p className="text-[10px] text-muted font-bold uppercase tracking-widest">
                    {isEditMode
                      ? `Editing: STF-${String(editingStaff.id).padStart(4, "0")}`
                      : isSuperAdmin
                      ? "Create a new manager or staff account"
                      : "Create a new staff account for branch operations"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="p-2 rounded-xl border border-border text-muted hover:text-main hover:bg-brand-muted/5 transition-all"
                >
                  <X size={14} />
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-6">
                {/* Full Name */}
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-[3px] text-muted ml-2">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    className="w-full bg-brand-bgbase border border-border rounded-2xl py-4 px-6 text-sm text-main focus:outline-none focus:border-brand-neonblue transition-all"
                    placeholder="Staff full name"
                  />
                </div>

                {/* Username */}
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-[3px] text-muted ml-2">
                    Username
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={formData.username}
                      onChange={(e) => {
                        setFormData({ ...formData, username: e.target.value });
                        checkUsernameAvailability(e.target.value);
                      }}
                      className={`w-full bg-brand-bgbase border rounded-2xl py-4 px-6 text-sm text-main focus:outline-none transition-all ${
                        usernameError
                          ? "border-red-500 focus:border-red-500"
                          : "border-border focus:border-brand-neonblue"
                      }`}
                      placeholder="staff_branch@pcalley.com"
                    />
                    {usernameChecking && (
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] text-muted animate-pulse">
                        Checking...
                      </span>
                    )}
                  </div>
                  {usernameError && (
                    <p className="text-[10px] font-bold text-red-400 ml-2 mt-1">
                      ⚠ {usernameError}
                    </p>
                  )}
                </div>

                {/* Password */}
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-[3px] text-muted ml-2">
                    Password
                    {isEditMode && (
                      <span className="ml-2 text-main/30 normal-case tracking-normal font-bold">
                        (leave blank to keep current)
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required={!isEditMode}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full bg-brand-bgbase border border-border rounded-2xl py-4 pl-6 pr-14 text-sm text-main focus:outline-none focus:border-brand-crimson transition-all"
                      placeholder={isEditMode ? "Leave blank to keep current" : "At least 6 characters"}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted hover:text-main transition-colors p-1"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* Role */}
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-[3px] text-muted ml-2">
                    Role
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    disabled={!isSuperAdmin}
                    className="w-full bg-brand-bgbase border border-border rounded-2xl py-4 px-6 text-sm text-main focus:outline-none focus:border-brand-neonblue transition-all appearance-none disabled:opacity-70"
                  >
                    {availableRoles.map((r) => (
                      <option key={r.value} value={r.value} className="bg-brand-surface">
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Branch */}
                <div className="space-y-2">
                  <label className="text-[9px] font-black uppercase tracking-[3px] text-muted ml-2">
                    Branch
                  </label>
                  <select
                    value={
                      currentUser?.role === "branch_admin"
                        ? currentUser.branch_id
                        : formData.branch_id
                    }
                    onChange={(e) => setFormData({ ...formData, branch_id: e.target.value })}
                    disabled={currentUser?.role === "branch_admin"}
                    className="w-full bg-brand-bgbase border border-border rounded-2xl py-4 px-6 text-sm text-main focus:outline-none focus:border-brand-neonblue transition-all appearance-none"
                    required
                  >
                    {currentUser?.role !== "branch_admin" && (
                      <option value="" disabled className="bg-brand-surface">
                        Select Branch
                      </option>
                    )}
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id} className="bg-brand-surface">
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Actions */}
                <div className="pt-6 flex gap-4">
                  <button
                    type="button"
                    onClick={closeFormModal}
                    className="flex-1 py-4 rounded-full border border-border text-[10px] font-black uppercase tracking-[3px] text-muted hover:text-main hover:bg-brand-muted/5 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!!usernameError || usernameChecking || formSubmitting}
                    className="flex-[2] py-4 bg-brand-crimson hover:bg-red-700 rounded-full text-[10px] font-black uppercase tracking-[3px] text-main shadow-lg shadow-brand-crimson/20 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100"
                  >
                    {formSubmitting
                      ? isEditMode
                        ? "Saving..."
                        : "Registering..."
                      : isEditMode
                      ? "Save Changes"
                      : createLabel}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* DELETE CONFIRMATION MODAL                                          */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {isDeleteModalOpen && deleteTarget && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!deletingId) {
                  setIsDeleteModalOpen(false);
                  setDeleteTarget(null);
                }
              }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="w-full max-w-md bg-brand-surface border border-border rounded-[32px] p-8 md:p-10 relative z-10 shadow-2xl overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-brand-crimson/10 blur-[80px] pointer-events-none" />

              {/* Icon */}
              <div className="w-12 h-12 rounded-2xl bg-brand-crimson/10 border border-brand-crimson/20 flex items-center justify-center mb-6">
                <Trash2 size={20} className="text-brand-crimson" />
              </div>

              <h3 className="text-lg font-rajdhani font-black tracking-[3px] uppercase text-main mb-2">
                Terminate Account
              </h3>
              <p className="text-[11px] text-muted font-bold mb-1">
                You are about to permanently delete:
              </p>
              <p className="text-sm font-black text-main mb-1">
                {deleteTarget.full_name || deleteTarget.username}
              </p>
              <p className="font-mono text-[10px] text-muted/50 uppercase mb-6">
                STF-{String(deleteTarget.id).padStart(4, "0")} ·{" "}
                {deleteTarget.Branch?.name || "Unassigned"}
              </p>
              <p className="text-[10px] text-main/40 font-bold uppercase tracking-widest mb-8">
                This action cannot be undone.
              </p>

              <div className="flex gap-4">
                <button
                  type="button"
                  disabled={!!deletingId}
                  onClick={() => {
                    setIsDeleteModalOpen(false);
                    setDeleteTarget(null);
                  }}
                  className="flex-1 py-4 rounded-full border border-border text-[10px] font-black uppercase tracking-[3px] text-muted hover:text-main hover:bg-brand-muted/5 transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!!deletingId}
                  onClick={confirmDelete}
                  className="flex-[2] py-4 bg-brand-crimson hover:bg-red-700 rounded-full text-[10px] font-black uppercase tracking-[3px] text-main shadow-lg shadow-brand-crimson/20 transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {deletingId ? "Terminating..." : "Terminate Account"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
