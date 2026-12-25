import { useState } from "react";
import { Link, useNavigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Zap } from "lucide-react";
import { DEPARTMENT_IDS, DEPARTMENT_LIST, ROLES, ROLE_LABELS } from "@codehire/shared";
import { DepartmentIcon } from "../components/ui/DepartmentIcon.jsx";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";

export default function AuthPage() {
  const location = useLocation();
  const { token: resetToken } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setSessionFromAuth } = useAppStore();

  const isSignup = location.pathname === "/signup";
  const isForgot = location.pathname === "/forgot-password";
  const isReset = location.pathname.startsWith("/reset-password/");

  const preselectedDept = searchParams.get("dept");
  const initialDept = DEPARTMENT_IDS.includes(preselectedDept) ? preselectedDept : "engineering";

  const [name, setName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [departmentType, setDepartmentType] = useState(initialDept);
  const [role, setRole] = useState(ROLES.ORG_ADMIN);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      if (isForgot) {
        const res = await api.post("/auth/forgot-password", { email });
        setNotice(res.data.message);
        return;
      }
      if (isReset) {
        const res = await api.post("/auth/reset-password", {
          token: resetToken,
          newPassword: password,
        });
        setNotice(res.data.message);
        setTimeout(() => navigate("/login"), 1600);
        return;
      }

      const endpoint = isSignup ? "/auth/signup" : "/auth/login";
      const payload = isSignup
        ? { name, organizationName, email, password, departmentType, role }
        : { email, password };
      const res = await api.post(endpoint, payload);
      await setSessionFromAuth(res.data);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#131620] flex flex-col justify-center items-center p-6">
      <Link to="/" className="flex items-center gap-2.5 mb-6">
        <div className="w-9 h-9 rounded-xl bg-indigo-500 flex items-center justify-center">
          <Zap className="w-5 h-5 text-white fill-white" />
        </div>
        <span className="text-xl font-extrabold text-white">CodeHire</span>
      </Link>

      <div className="w-full max-w-2xl glass-card rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">
              {isForgot
                ? "Reset Workspace Password"
                : isReset
                  ? "Choose a New Password"
                  : isSignup
                    ? "Create Organization Workspace"
                    : "Sign In to CodeHire"}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {isForgot
                ? "Enter your work email to receive a 1-hour password reset link."
                : isReset
                  ? "Enter a new password (minimum 8 characters)."
                  : isSignup
                    ? "Provisions your organization across all 15 departments with real-time Dual-AI evaluation."
                    : "Sign in with your organization work email and password."}
            </p>
          </div>
          <Link
            to={isSignup ? "/login" : isForgot || isReset ? "/login" : "/signup"}
            className="text-xs font-semibold text-indigo-400 hover:text-indigo-300"
          >
            {isSignup || isForgot || isReset ? "Back to Sign in →" : "Create workspace →"}
          </Link>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Organization Name</label>
                <input
                  required
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Your Company Inc."
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>
          )}

          <div className={`grid grid-cols-1 ${!isForgot && !isReset ? "sm:grid-cols-2" : ""} gap-4`}>
            {!isReset && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
            )}

            {!isForgot && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-300">
                    {isReset ? "New Password" : "Password"}{" "}
                    {(isSignup || isReset) && <span className="text-slate-500">(min 8 chars)</span>}
                  </label>
                  {!isSignup && !isReset && (
                    <Link
                      to="/forgot-password"
                      className="text-[11px] text-indigo-400 hover:text-indigo-300"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
            )}
          </div>

          {isSignup && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Account Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl bg-[#191D2B] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400"
                >
                  {[ROLES.ORG_ADMIN, ROLES.DEPT_HEAD, ROLES.HIRING_MGR, ROLES.EVALUATOR].map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Primary Department (Configures Challenge Studios & AI Rubrics)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {DEPARTMENT_LIST.map((dept) => {
                    const selected = departmentType === dept.id;
                    return (
                      <button
                        type="button"
                        key={dept.id}
                        onClick={() => setDepartmentType(dept.id)}
                        className={`flex items-center gap-2 p-2.5 rounded-xl border text-left text-xs font-medium transition cursor-pointer ${
                          selected
                            ? "text-white"
                            : "bg-white/3 border-white/8 text-slate-300 hover:bg-white/6"
                        }`}
                        style={
                          selected
                            ? { backgroundColor: `${dept.color}25`, borderColor: dept.color }
                            : undefined
                        }
                      >
                        <DepartmentIcon
                          iconName={dept.icon}
                          className="w-4 h-4 shrink-0"
                          style={{ color: dept.color }}
                        />
                        <span className="truncate">{dept.shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-bold text-white shadow-lg shadow-indigo-500/20 transition cursor-pointer"
          >
            {loading
              ? "Processing..."
              : isForgot
                ? "Send Reset Link →"
                : isReset
                  ? "Update Password →"
                  : isSignup
                    ? "Create Organization & Launch →"
                    : "Sign In →"}
          </button>
        </form>
      </div>
    </div>
  );
}
