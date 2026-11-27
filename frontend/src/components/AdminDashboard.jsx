import React, { useEffect, useState } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Link2,
  Search,
  RefreshCw,
  Shield,
  Check,
  Loader2,
  AlertCircle,
  ArrowLeft,
  Save,
  Video,
} from 'lucide-react';
import {
  fetchAdminStats,
  fetchAdminUsers,
  updateUserDailyLimit,
  updateUserAccountStatus,
} from '../services/api.js';

export default function AdminDashboard({ currentUserId, onBackToWorkspace }) {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [limitDrafts, setLimitDrafts] = useState({});
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState(null);
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [statsRes, usersRes] = await Promise.all([fetchAdminStats(), fetchAdminUsers()]);
      setStats(statsRes.stats || null);
      const list = usersRes.users || [];
      setUsers(list);
      const drafts = {};
      list.forEach((u) => {
        drafts[u.id] = String(u.daily_limit);
      });
      setLimitDrafts(drafts);
    } catch (err) {
      setError(err.message || 'Failed to load admin data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveLimit = async (userId) => {
    const parsed = Number.parseInt(limitDrafts[userId], 10);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000) {
      setError('Daily limit must be a whole number between 0 and 1000.');
      return;
    }

    setSavingUserId(userId);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateUserDailyLimit(userId, parsed);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, daily_limit: res.user.daily_limit } : u))
      );
      setFeedback(`Updated daily URL limit for ${res.user.email} to ${res.user.daily_limit}/day.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingUserId(null);
    }
  };

  const handleToggleStatus = async (user) => {
    setTogglingUserId(user.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await updateUserAccountStatus(user.id, !user.is_active);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, is_active: res.user.is_active } : u))
      );
      setStats((prev) =>
        prev
          ? {
              ...prev,
              active_users: prev.active_users + (res.user.is_active ? 1 : -1),
              disabled_users: prev.disabled_users + (res.user.is_active ? -1 : 1),
            }
          : prev
      );
      setFeedback(
        `${res.user.email} has been ${res.user.is_active ? 'enabled' : 'disabled'}.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingUserId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
  });

  return (
    <div className="animate-fade-up space-y-6 pb-10">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-claude-terracotta/25 bg-claude-terracotta/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-claude-terracotta">
            <Shield className="h-3.5 w-3.5" />
            Admin Control Center
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-claude-ink dark:text-claude-cream sm:text-3xl">
            User Accounts &amp; Daily URL Limits
          </h2>
          <p className="mt-1 text-xs text-claude-subtext dark:text-claude-darkMuted sm:text-sm">
            Control daily video link quotas, enable or disable user accounts, and monitor 7-day
            video retention.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-claude-border bg-white px-3.5 py-2 text-xs font-medium text-claude-ink shadow-sm transition hover:bg-claude-sand disabled:opacity-50 dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-1.5 rounded-xl bg-claude-terracotta px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-claude-terracottaHover"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Workspace
          </button>
        </div>
      </div>

      {/* Feedback / Error Alerts */}
      {error && (
        <div className="animate-scale-in flex items-center gap-2.5 rounded-2xl border border-red-500/25 bg-red-500/[0.08] px-4 py-3 text-xs text-red-700 dark:text-red-300 sm:text-sm">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="animate-scale-in flex items-center gap-2.5 rounded-2xl border border-claude-olive/30 bg-claude-olive/10 px-4 py-3 text-xs text-claude-ink dark:text-claude-cream sm:text-sm">
          <Check className="h-4 w-4 shrink-0 text-claude-olive" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Stat Summary Cards */}
      {stats && (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-2xl border border-claude-border bg-white p-4 shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface">
            <div className="flex items-center justify-between text-claude-muted dark:text-claude-darkMuted">
              <span className="text-xs font-medium">Total Users</span>
              <Users className="h-4 w-4 text-claude-blue" />
            </div>
            <p className="mt-2 text-2xl font-bold text-claude-ink dark:text-claude-cream">
              {stats.total_users}
            </p>
          </div>

          <div className="rounded-2xl border border-claude-border bg-white p-4 shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface">
            <div className="flex items-center justify-between text-claude-muted dark:text-claude-darkMuted">
              <span className="text-xs font-medium">Active Accounts</span>
              <UserCheck className="h-4 w-4 text-claude-olive" />
            </div>
            <p className="mt-2 text-2xl font-bold text-claude-olive">{stats.active_users}</p>
          </div>

          <div className="rounded-2xl border border-claude-border bg-white p-4 shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface">
            <div className="flex items-center justify-between text-claude-muted dark:text-claude-darkMuted">
              <span className="text-xs font-medium">Disabled</span>
              <UserX className="h-4 w-4 text-red-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-red-500">{stats.disabled_users}</p>
          </div>

          <div className="rounded-2xl border border-claude-border bg-white p-4 shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface">
            <div className="flex items-center justify-between text-claude-muted dark:text-claude-darkMuted">
              <span className="text-xs font-medium">Links Today / Active</span>
              <Link2 className="h-4 w-4 text-claude-terracotta" />
            </div>
            <p className="mt-2 text-2xl font-bold text-claude-ink dark:text-claude-cream">
              {stats.links_today}{' '}
              <span className="text-xs font-normal text-claude-muted dark:text-claude-darkMuted">
                / {stats.active_videos} videos
              </span>
            </p>
          </div>
        </div>
      )}

      {/* User Directory Card */}
      <div className="overflow-hidden rounded-3xl border border-claude-border bg-white shadow-sm dark:border-claude-darkBorder dark:bg-claude-surface">
        {/* Search Toolbar */}
        <div className="flex flex-col justify-between gap-3 border-b border-claude-border bg-claude-sand/60 px-5 py-4 dark:border-claude-darkBorder dark:bg-claude-elevated/50 sm:flex-row sm:items-center">
          <h3 className="text-sm font-semibold text-claude-ink dark:text-claude-cream">
            Registered Accounts ({filteredUsers.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-claude-muted dark:text-claude-darkMuted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or Gmail..."
              className="w-full rounded-xl border border-claude-border bg-white py-2 pl-9 pr-3 text-xs text-claude-ink placeholder-claude-muted outline-none focus:border-claude-terracotta dark:border-claude-darkBorder dark:bg-claude-obsidian/70 dark:text-claude-cream"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-claude-muted dark:text-claude-darkMuted">
            <Loader2 className="h-5 w-5 animate-spin text-claude-terracotta" />
            Loading accounts...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-12 text-center text-sm text-claude-muted dark:text-claude-darkMuted">
            No matching accounts found.
          </div>
        ) : (
          <div className="divide-y divide-claude-border dark:divide-claude-darkBorder">
            {filteredUsers.map((u) => {
              const isSelf = u.id === currentUserId;
              const isAdminRow = u.role === 'admin';
              const isSaving = savingUserId === u.id;
              const isToggling = togglingUserId === u.id;

              return (
                <div
                  key={u.id}
                  className="flex flex-col justify-between gap-4 px-5 py-4 transition hover:bg-claude-cream/60 dark:hover:bg-claude-elevated/40 lg:flex-row lg:items-center"
                >
                  {/* User Identity & Usage */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-claude-ink dark:text-claude-cream">
                        {u.name}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          isAdminRow
                            ? 'bg-claude-terracotta/15 text-claude-terracotta'
                            : 'bg-claude-blue/15 text-claude-blue'
                        }`}
                      >
                        {u.role}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          u.is_active
                            ? 'bg-claude-olive/15 text-claude-olive'
                            : 'bg-red-500/15 text-red-600 dark:text-red-400'
                        }`}
                      >
                        {u.is_active ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>

                    <p className="truncate text-xs text-claude-subtext dark:text-claude-darkMuted">
                      {u.email}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-claude-muted dark:text-claude-darkMuted">
                      <span className="inline-flex items-center gap-1">
                        <Link2 className="h-3 w-3 text-claude-terracotta" />
                        Today: <strong>{u.used_today}</strong> /{' '}
                        {isAdminRow ? 'Unlimited' : `${u.daily_limit}`}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Video className="h-3 w-3 text-claude-blue" />
                        Saved videos: <strong>{u.video_count}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Admin Controls: Daily Limit + Enable/Disable */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!isAdminRow && (
                      <div className="flex items-center gap-1.5 rounded-xl border border-claude-border bg-claude-cream/80 p-1.5 dark:border-claude-darkBorder dark:bg-claude-obsidian/60">
                        <label
                          htmlFor={`limit-${u.id}`}
                          className="pl-1.5 text-[11px] font-medium text-claude-subtext dark:text-claude-darkMuted"
                        >
                          Links/day:
                        </label>
                        <input
                          id={`limit-${u.id}`}
                          type="number"
                          min={0}
                          max={1000}
                          value={limitDrafts[u.id] ?? String(u.daily_limit)}
                          onChange={(e) =>
                            setLimitDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          className="w-16 rounded-lg border border-claude-border bg-white px-2 py-1 text-center text-xs font-semibold text-claude-ink outline-none focus:border-claude-terracotta dark:border-claude-darkBorder dark:bg-claude-surface dark:text-claude-cream"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveLimit(u.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-claude-terracotta px-2.5 py-1 text-xs font-medium text-white transition hover:bg-claude-terracottaHover disabled:opacity-50"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          Save
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isSelf || isToggling}
                      onClick={() => handleToggleStatus(u)}
                      title={
                        isSelf
                          ? 'Cannot disable your own admin account'
                          : u.is_active
                          ? 'Disable user account'
                          : 'Enable user account'
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        u.is_active
                          ? 'border-red-500/30 bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400'
                          : 'border-claude-olive/35 bg-claude-olive/15 text-claude-olive hover:bg-claude-olive/25'
                      }`}
                    >
                      {isToggling ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : u.is_active ? (
                        <UserX className="h-3.5 w-3.5" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5" />
                      )}
                      {u.is_active ? 'Disable Account' : 'Enable Account'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

