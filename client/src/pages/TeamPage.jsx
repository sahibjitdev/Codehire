import { useEffect, useState } from "react";
import { UserPlus, Trash2 } from "lucide-react";
import {
  DEPARTMENT_LIST,
  ROLES,
  ROLE_LABELS,
  ROLE_BADGE_COLORS,
  hasPermission,
  PERMISSIONS,
} from "@codehire/shared";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { DepartmentBadge } from "../components/ui/Primitives.jsx";

export default function TeamPage() {
  const { user, teamVersion, pushToast } = useAppStore();
  const [members, setMembers] = useState([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState(ROLES.HIRING_MGR);
  const [departmentType, setDepartmentType] = useState("engineering");

  const canInvite = hasPermission(user?.role, PERMISSIONS.INVITE_USERS);

  useEffect(() => {
    api.get("/org/team").then((res) => setMembers(res.data.members || []));
  }, [teamVersion]);

  const handleInvite = async (e) => {
    e.preventDefault();
    try {
      await api.post("/org/team/invite", {
        name,
        email,
        password,
        role,
        departmentType,
      });
      setName("");
      setEmail("");
      setPassword("");
      pushToast({ type: "success", title: "Team Member Added" });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Invite failed" });
    }
  };

  const updateMember = async (id, patch) => {
    try {
      await api.patch(`/org/team/${id}`, patch);
      pushToast({ type: "success", title: "Role / Department Updated" });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Update failed" });
    }
  };

  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${member.name} (${member.email}) from the organization?`)) return;
    try {
      await api.delete(`/org/team/${member.id}`);
      pushToast({ type: "info", title: "Team Member Removed" });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Remove failed" });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">Team & 6-Tier RBAC Governance</h1>
        <p className="text-xs text-slate-400 mt-1">
          Provision real colleague accounts across roles and departments — role changes sync across sessions in real time.
        </p>
      </div>

      {canInvite && (
        <form onSubmit={handleInvite} className="glass-card rounded-3xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-400" />
            Create Team Member Account
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2 text-xs text-white"
            >
              {[ROLES.ORG_ADMIN, ROLES.DEPT_HEAD, ROLES.HIRING_MGR, ROLES.EVALUATOR].map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <select
              value={departmentType}
              onChange={(e) => setDepartmentType(e.target.value)}
              className="rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2 text-xs text-white"
            >
              {DEPARTMENT_LIST.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-bold text-white cursor-pointer"
          >
            Provision Account →
          </button>
        </form>
      )}

      <div className="glass-card rounded-3xl p-6 space-y-3">
        <h2 className="text-sm font-bold text-white">Organization Directory ({members.length})</h2>
        {members.map((m) => (
          <div
            key={m.id}
            className="p-4 rounded-2xl bg-white/4 border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">{m.name}</span>
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: `${ROLE_BADGE_COLORS[m.role] || "#6366F1"}22`,
                    color: ROLE_BADGE_COLORS[m.role] || "#6366F1",
                  }}
                >
                  {ROLE_LABELS[m.role] || m.role}
                </span>
                <DepartmentBadge departmentType={m.departmentType} />
              </div>
              <div className="text-xs text-slate-400 mt-0.5">{m.email}</div>
            </div>

            {canInvite && (
              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => updateMember(m.id, { role: e.target.value })}
                  className="rounded-lg bg-[#181C2A] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                >
                  {[ROLES.ORG_ADMIN, ROLES.DEPT_HEAD, ROLES.HIRING_MGR, ROLES.EVALUATOR].map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                <select
                  value={m.departmentType}
                  onChange={(e) => updateMember(m.id, { departmentType: e.target.value })}
                  className="rounded-lg bg-[#181C2A] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                >
                  {DEPARTMENT_LIST.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.shortName}
                    </option>
                  ))}
                </select>
                {m.id !== user?.id && (
                  <button
                    type="button"
                    onClick={() => removeMember(m)}
                    title="Remove Member"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/8 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
