import { useEffect, useState } from "react";
import { Palette, Shield, Trash2, Fingerprint, UserCheck } from "lucide-react";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";

const DNA_FIELDS = [
  { key: "problemDecomposition", label: "Problem Decomposition" },
  { key: "communicationClarity", label: "Communication Clarity" },
  { key: "edgeCaseAwareness", label: "Edge-Case Awareness" },
  { key: "timePressurePerformance", label: "Time-Pressure Performance" },
  { key: "learningVelocity", label: "Learning Velocity" },
  { key: "creativityScore", label: "Creativity Score" },
  { key: "technicalDepth", label: "Technical Depth" },
];

export default function SettingsPage() {
  const {
    user,
    organization,
    branding: storeBranding,
    departments,
    activeDepartment,
    auditVersion,
    refreshOrg,
    hydrateSession,
    pushToast,
  } = useAppStore();

  const targetDept = activeDepartment === "all" ? "engineering" : activeDepartment;

  const [profileName, setProfileName] = useState(user?.name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [orgName, setOrgName] = useState(organization?.name || "");
  const [orgDomain, setOrgDomain] = useState(organization?.domain || "");

  const [branding, setBranding] = useState({
    companyDisplayName: "",
    primaryColor: "#6366F1",
    secondaryColor: "#EC4899",
    customDomain: "",
    welcomeMessage: "",
    thankYouMessage: "",
  });
  const [threshold, setThreshold] = useState(15);
  const [strictAnonymity, setStrictAnonymity] = useState(true);
  const [teamDna, setTeamDna] = useState({
    problemDecomposition: 80,
    communicationClarity: 82,
    edgeCaseAwareness: 78,
    timePressurePerformance: 76,
    learningVelocity: 84,
    creativityScore: 77,
    technicalDepth: 83,
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [gdprHash, setGdprHash] = useState("");

  useEffect(() => {
    if (user?.name) setProfileName(user.name);
  }, [user]);

  useEffect(() => {
    if (storeBranding) {
      setBranding({
        companyDisplayName: storeBranding.companyDisplayName || "",
        primaryColor: storeBranding.primaryColor || "#6366F1",
        secondaryColor: storeBranding.secondaryColor || "#EC4899",
        customDomain: storeBranding.customDomain || "",
        welcomeMessage: storeBranding.welcomeMessage || "",
        thankYouMessage: storeBranding.thankYouMessage || "",
      });
    }
    if (organization) {
      setOrgName(organization.name || "");
      setOrgDomain(organization.domain || "");
      if (organization.settings) {
        setThreshold(organization.settings.disagreementThreshold ?? 15);
        setStrictAnonymity(organization.settings.strictAnonymity !== false);
      }
    }
    const foundDept = departments.find((d) => d.id === targetDept);
    if (foundDept?.teamBenchmarkDna) {
      setTeamDna((prev) => ({ ...prev, ...foundDept.teamBenchmarkDna }));
    }
  }, [storeBranding, organization, departments, targetDept]);

  useEffect(() => {
    api.get("/org/audit-logs").then((res) => setAuditLogs(res.data.logs || []));
  }, [auditVersion]);

  const saveAccountProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put("/auth/profile", { name: profileName });
      if (currentPassword && newPassword) {
        await api.put("/auth/password", { currentPassword, newPassword });
        setCurrentPassword("");
        setNewPassword("");
      }
      await hydrateSession();
      pushToast({ type: "success", title: "Account Updated" });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Account update failed" });
    }
  };

  const saveBranding = async (e) => {
    e.preventDefault();
    try {
      await api.put("/org/branding", branding);
      await refreshOrg();
      pushToast({
        type: "success",
        title: "White-Label Branding Broadcast Live",
        message: "All /c/:code candidate portals updated in real time.",
      });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Save failed" });
    }
  };

  const saveGovernance = async (e) => {
    e.preventDefault();
    try {
      await api.put("/org/settings", {
        name: orgName,
        domain: orgDomain,
        settings: {
          disagreementThreshold: Number(threshold),
          strictAnonymity,
        },
      });
      await refreshOrg();
      pushToast({ type: "success", title: "Organization & Dual-AI Policy Saved" });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Update failed" });
    }
  };

  const saveTeamBenchmark = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/org/departments/${targetDept}/benchmark`, {
        teamBenchmarkDna: teamDna,
      });
      await refreshOrg();
      pushToast({
        type: "success",
        title: "Team DNA Baseline Calibrated",
        message: `Updated Predictive Team Fit baseline for ${targetDept}.`,
      });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Calibration failed" });
    }
  };

  const executeGdprErasure = async (e) => {
    e.preventDefault();
    if (!gdprHash.trim()) return;
    try {
      const res = await api.delete(`/org/gdpr/${gdprHash.trim()}`);
      pushToast({
        type: "success",
        title: "GDPR Erasure Executed",
        message: `Erased ${res.data.deletedSubmissions} submission(s) and Skill DNA records.`,
      });
      setGdprHash("");
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "GDPR erasure failed" });
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-extrabold text-white">
          Account, White-Label Branding & Governance
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Changes to branding, Dual-AI thresholds, and audit trails propagate across your workspace in real time.
        </p>
      </div>

      {/* Account Profile & Password */}
      <form onSubmit={saveAccountProfile} className="glass-card rounded-3xl p-6 space-y-4">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-indigo-400" />
          My Account & Security
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Your Name</label>
            <input
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Current Password (optional)</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter to change password"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-xs font-bold text-white cursor-pointer"
        >
          Save Account Changes
        </button>
      </form>

      {/* White-Label Branding Studio */}
      <form onSubmit={saveBranding} className="glass-card rounded-3xl p-6 space-y-4">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Palette className="w-4 h-4 text-pink-400" />
          White-Label Candidate Portal Branding
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Company Display Name</label>
            <input
              value={branding.companyDisplayName}
              onChange={(e) => setBranding({ ...branding, companyDisplayName: e.target.value })}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Custom Portal Domain</label>
            <input
              value={branding.customDomain}
              onChange={(e) => setBranding({ ...branding, customDomain: e.target.value })}
              placeholder="challenges.yourcompany.com"
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex items-center gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Brand Color</label>
              <input
                type="color"
                value={branding.primaryColor}
                onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                className="h-9 w-16 rounded bg-transparent cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Accent Color</label>
              <input
                type="color"
                value={branding.secondaryColor}
                onChange={(e) => setBranding({ ...branding, secondaryColor: e.target.value })}
                className="h-9 w-16 rounded bg-transparent cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Candidate Welcome Copy</label>
            <textarea
              rows={2}
              value={branding.welcomeMessage}
              onChange={(e) => setBranding({ ...branding, welcomeMessage: e.target.value })}
              className="w-full rounded-xl bg-white/5 border border-white/10 p-2.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Post-Submission Thank-You Copy</label>
            <textarea
              rows={2}
              value={branding.thankYouMessage}
              onChange={(e) => setBranding({ ...branding, thankYouMessage: e.target.value })}
              className="w-full rounded-xl bg-white/5 border border-white/10 p-2.5 text-xs text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer"
          style={{ backgroundColor: branding.primaryColor }}
        >
          Save & Broadcast Branding
        </button>
      </form>

      {/* Organization Governance & GDPR */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={saveGovernance} className="glass-card rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-400" />
            Organization & Dual-AI Governance
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Organization Name</label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Primary Domain</label>
              <input
                value={orgDomain}
                onChange={(e) => setOrgDomain(e.target.value)}
                placeholder="company.com"
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Mandatory Human Review Delta Threshold ({threshold} pts)
            </label>
            <input
              type="range"
              min={5}
              max={30}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={strictAnonymity}
              onChange={(e) => setStrictAnonymity(e.target.checked)}
            />
            Enforce strict Candidate Anonymity Engine across all 15 departments
          </label>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-bold text-white cursor-pointer"
          >
            Update Governance Policy
          </button>
        </form>

        <form onSubmit={executeGdprErasure} className="glass-card rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-400" />
            GDPR / CCPA Right-to-Erasure
          </h2>
          <p className="text-xs text-slate-400">
            Permanently purge all sessions, submissions, and Skill DNA associated with an anonymous candidate hash.
          </p>
          <input
            required
            value={gdprHash}
            onChange={(e) => setGdprHash(e.target.value)}
            placeholder="Enter 16-char Anonymous Candidate Hash"
            className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs font-mono text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200 cursor-pointer"
          >
            Execute GDPR Purge
          </button>
        </form>
      </div>

      {/* Predictive Team Fit DNA Baseline Calibration */}
      <form onSubmit={saveTeamBenchmark} className="glass-card rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Fingerprint className="w-4 h-4 text-emerald-400" />
            Predictive Team Fit — {targetDept.replace("_", " ").toUpperCase()} DNA Baseline
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Calibrate your team's 7-axis cognitive baseline to compute candidate Predictive Team Fit compatibility.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DNA_FIELDS.map((f) => (
            <div key={f.key} className="p-3 rounded-2xl bg-white/4 border border-white/8">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{f.label}</span>
                <strong className="font-mono text-emerald-300">{teamDna[f.key]}</strong>
              </div>
              <input
                type="range"
                min={30}
                max={99}
                value={teamDna[f.key]}
                onChange={(e) => setTeamDna({ ...teamDna, [f.key]: Number(e.target.value) })}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          ))}
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
        >
          Save Team DNA Baseline
        </button>
      </form>

      {/* Live SOC2 Audit Trail */}
      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-sm font-bold text-white mb-3">Live SOC 2 Action Audit Stream</h2>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {auditLogs.map((log) => (
            <div
              key={log._id}
              className="p-2.5 rounded-xl bg-white/3 border border-white/6 flex items-center justify-between text-xs"
            >
              <div>
                <span className="font-mono font-bold text-indigo-300">{log.action}</span>
                <span className="text-slate-300 ml-2">
                  by {log.actorName} ({log.actorRole})
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
