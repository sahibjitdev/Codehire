import { create } from "zustand";
import { io } from "socket.io-client";
import api from "../api/client.js";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

export const useAppStore = create((set, get) => ({
  user: null,
  organization: null,
  branding: null,
  departments: [],
  activeDepartment: localStorage.getItem("codehire_v2_dept") || "engineering",
  notifications: [],
  unreadCount: 0,
  toasts: [],
  authLoading: true,
  socket: null,
  socketConnected: false,

  // Real-time presence & reactive version counters subscribed by pages
  presence: {
    onlineMembersCount: 1,
    liveCandidatesCount: 0,
    liveCandidates: [],
  },
  challengesVersion: 0,
  submissionsVersion: 0,
  teamVersion: 0,
  integrationsVersion: 0,
  auditVersion: 0,
  biasVersion: 0,
  lastLiveSessionEvent: null,

  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, type: "info", ...toast }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  connectSocket: (token) => {
    const existing = get().socket;
    if (existing) existing.disconnect();

    const sock = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    sock.on("connect", () => set({ socketConnected: true }));
    sock.on("disconnect", () => set({ socketConnected: false }));

    sock.on("presence:update", (presence) => {
      set({ presence });
    });

    sock.on("challenge:changed", () => {
      set((s) => ({ challengesVersion: s.challengesVersion + 1 }));
      get().refreshOrg();
    });

    sock.on("session:live", (payload) => {
      set((s) => ({
        lastLiveSessionEvent: { ...payload, ts: Date.now() },
        challengesVersion: s.challengesVersion + 1,
      }));
      if (payload.event === "started") {
        get().pushToast({
          type: "info",
          title: `🔴 Live Candidate Started: ${payload.candidateAlias}`,
          message: `Active now on "${payload.challengeTitle}"`,
        });
      }
    });

    sock.on("submission:new", (payload) => {
      set((s) => ({
        submissionsVersion: s.submissionsVersion + 1,
        challengesVersion: s.challengesVersion + 1,
      }));
      get().pushToast({
        type: "info",
        title: `New Blind Submission: ${payload.candidateAlias}`,
        message: `Completed "${payload.challengeTitle}" — evaluating in real time.`,
      });
      get().fetchNotifications();
      get().refreshOrg();
    });

    sock.on("evaluation:progress", () => {
      set((s) => ({ submissionsVersion: s.submissionsVersion + 1 }));
    });

    sock.on("evaluation:complete", (payload) => {
      set((s) => ({
        submissionsVersion: s.submissionsVersion + 1,
        challengesVersion: s.challengesVersion + 1,
      }));
      get().pushToast({
        type: payload.requiresHumanReview ? "warning" : "success",
        title: payload.requiresHumanReview
          ? `⚠️ Dual-AI Disagreement (${payload.candidateAlias})`
          : `✅ Consensus Ready: ${payload.candidateAlias} (${payload.consensusScore}/100)`,
        message: payload.notification?.message || "Real-time Dual-AI evaluation completed.",
      });
      get().fetchNotifications();
      get().refreshOrg();
    });

    sock.on("submission:changed", () => {
      set((s) => ({ submissionsVersion: s.submissionsVersion + 1 }));
      get().refreshOrg();
    });

    sock.on("team:changed", () => {
      set((s) => ({ teamVersion: s.teamVersion + 1 }));
    });

    sock.on("org:changed", () => {
      get().refreshOrg();
    });

    sock.on("branding:changed", (payload) => {
      if (payload?.branding) set({ branding: payload.branding });
    });

    sock.on("integration:changed", () => {
      set((s) => ({ integrationsVersion: s.integrationsVersion + 1 }));
    });

    sock.on("audit:new", () => {
      set((s) => ({ auditVersion: s.auditVersion + 1 }));
    });

    sock.on("bias:changed", () => {
      set((s) => ({ biasVersion: s.biasVersion + 1 }));
    });

    set({ socket: sock });
  },

  hydrateSession: async () => {
    const token = localStorage.getItem("codehire_v2_token");
    if (!token) {
      set({ authLoading: false, user: null });
      return;
    }
    try {
      const [meRes, orgRes, notifRes] = await Promise.all([
        api.get("/auth/me"),
        api.get("/org"),
        api.get("/analytics/notifications"),
      ]);
      const user = meRes.data.user;
      const savedDept = localStorage.getItem("codehire_v2_dept") || user.departmentType || "engineering";
      localStorage.setItem("codehire_v2_dept", savedDept);

      set({
        user,
        organization: orgRes.data.organization || meRes.data.organization,
        branding: orgRes.data.branding || meRes.data.branding,
        departments: orgRes.data.departments || [],
        activeDepartment: savedDept,
        notifications: notifRes.data.notifications || [],
        unreadCount: notifRes.data.unreadCount || 0,
        authLoading: false,
      });
      get().connectSocket(token);
    } catch {
      localStorage.removeItem("codehire_v2_token");
      set({ user: null, authLoading: false });
    }
  },

  setSessionFromAuth: async ({ token, user, organization, branding }) => {
    localStorage.setItem("codehire_v2_token", token);
    localStorage.setItem("codehire_v2_dept", user.departmentType || "engineering");
    set({
      user,
      organization,
      branding: branding || null,
      activeDepartment: user.departmentType || "engineering",
      authLoading: false,
    });
    get().connectSocket(token);
    await Promise.all([get().refreshOrg(), get().fetchNotifications()]);
  },

  refreshOrg: async () => {
    try {
      const res = await api.get("/org");
      set({
        organization: res.data.organization,
        branding: res.data.branding,
        departments: res.data.departments || [],
      });
    } catch {
      // ignore
    }
  },

  fetchNotifications: async () => {
    try {
      const res = await api.get("/analytics/notifications");
      set({
        notifications: res.data.notifications || [],
        unreadCount: res.data.unreadCount || 0,
      });
    } catch {
      // ignore
    }
  },

  markNotificationsRead: async () => {
    try {
      await api.patch("/analytics/notifications/read-all");
      set((s) => ({
        unreadCount: 0,
        notifications: s.notifications.map((n) => ({ ...n, isRead: true })),
      }));
    } catch {
      // ignore
    }
  },

  switchDepartment: async (deptId) => {
    localStorage.setItem("codehire_v2_dept", deptId);
    set({ activeDepartment: deptId });
    if (deptId !== "all") {
      try {
        const res = await api.patch("/auth/department", { departmentType: deptId });
        if (res.data.token) {
          localStorage.setItem("codehire_v2_token", res.data.token);
        }
        set({ user: res.data.user });
      } catch {
        // org_admin viewing 'all'
      }
    }
  },

  logout: () => {
    const sock = get().socket;
    if (sock) sock.disconnect();
    localStorage.removeItem("codehire_v2_token");
    localStorage.removeItem("codehire_v2_dept");
    set({
      user: null,
      organization: null,
      branding: null,
      departments: [],
      notifications: [],
      unreadCount: 0,
      socket: null,
      socketConnected: false,
    });
  },
}));
