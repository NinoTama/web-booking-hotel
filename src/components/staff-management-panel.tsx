"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { UserPlus, Users } from "lucide-react";
import { apiRequest, formatDate } from "@/lib/api-client";

type StaffRole = "PETUGAS" | "MANAGER";

interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  createdAt: string;
}

export function StaffManagementPanel() {
  const [accounts, setAccounts] = useState<StaffAccount[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("PETUGAS");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAccounts = useCallback(async () => {
    try {
      const result = await apiRequest<{ users: StaffAccount[] }>("/api/admin/users");
      setAccounts(result.users);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Daftar akun belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAccounts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAccounts]);

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role }),
      });
      setName("");
      setEmail("");
      setPassword("");
      setRole("PETUGAS");
      setNotice("Akun berhasil dibuat dan dapat digunakan untuk masuk.");
      await loadAccounts();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Akun belum dapat dibuat.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount(account: StaffAccount) {
    if (!window.confirm(`Hapus akun ${account.name} (${account.email})?`)) return;
    setDeletingId(account.id);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(account.id)}`, {
        method: "DELETE",
      });
      setNotice(`Akun ${account.email} berhasil dihapus.`);
      await loadAccounts();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Akun belum dapat dihapus.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <section className="dashboard-panel staff-management-panel">
      <div className="dashboard-panel-heading">
        <h2><Users size={17} /> Kelola Petugas</h2>
        <span>Akun operasional yang dapat masuk ke portal</span>
      </div>
      <form className="staff-account-form" onSubmit={(event) => void createAccount(event)}>
        <label className="form-field">
          <span>Nama Lengkap</span>
          <input autoComplete="name" maxLength={100} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className="form-field">
          <span>Email</span>
          <input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
        </label>
        <label className="form-field">
          <span>Password</span>
          <input autoComplete="new-password" maxLength={128} minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          <small>Minimal 8 karakter.</small>
        </label>
        <label className="form-field">
          <span>Role</span>
          <select onChange={(event) => setRole(event.target.value as StaffRole)} value={role}>
            <option value="PETUGAS">PETUGAS</option>
            <option value="MANAGER">MANAGER</option>
          </select>
        </label>
        <button className="button" disabled={saving} type="submit">
          <UserPlus size={15} /> {saving ? "Membuat akun..." : "Tambah Akun"}
        </button>
      </form>
      {error ? <p className="error-inline" role="alert">{error}</p> : null}
      {notice ? <p className="form-success" role="status">{notice}</p> : null}
      {loading ? <p className="empty-copy">Memuat daftar akun...</p> : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Nama</th><th>Email</th><th>Role</th><th>Tanggal dibuat</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td><strong>{account.name}</strong></td>
                  <td>{account.email}</td>
                  <td><span className="status-pill">{account.role}</span></td>
                  <td>{formatDate(account.createdAt)}</td>
                  <td>
                    <button
                      className="cancel-link staff-delete-button"
                      disabled={deletingId === account.id}
                      onClick={() => void deleteAccount(account)}
                      type="button"
                    >
                      {deletingId === account.id ? "Menghapus..." : "Hapus akun"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!accounts.length ? <p className="empty-copy">Belum ada akun Petugas atau Manager.</p> : null}
        </div>
      )}
    </section>
  );
}
