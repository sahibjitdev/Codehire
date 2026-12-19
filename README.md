# ⚡ CodeHire — Enterprise Real-Time AI Hiring Intelligence Platform

> **"Judge the work, not the resume. Send a link. Get proof. Hire the best."**

CodeHire is a production full-stack **MERN + Socket.IO** monorepo (`packages/shared`, `server`, `client`) implementing real-time hiring workflows across all **15 organizational departments**, Zero-Registration Candidate Challenges (`/c/:code`), Dual-AI Consensus (`Google Gemini + Anthropic Claude`), 7-axis Skill DNA & Predictive Team Fit, Shadow Assessment AI Team Simulations, Bias Shield & EEOC 4/5ths Fairness Reports, Challenge Forge, and Code Time Machine keystroke replay.

---

## 🚀 Running the Platform

```bash
# 1. Install workspace dependencies
npm install

# 2. Configure API keys in server/.env (MongoDB, JWT_SECRET, GEMINI_API_KEY, ANTHROPIC_API_KEY)

# 3. Start Real-Time Backend API + WebSockets (port 5000) & Frontend (port 5173)
npm run dev
```

- **Automated Verification Suite**:
  ```bash
  npm test
  ```

---

## 🔄 Real-Time Architecture (`Socket.IO`)

Every mutation streams live over authenticated organization rooms and candidate session rooms without page reloads:
- **Live Presence & Candidate Telemetry**: Track online teammates and candidates actively solving `/c/:code` links in real time (`presence:update`, `session:live`, `session:heartbeat`).
- **Live Evaluation Streaming**: Watch submissions transition through anonymization, server-side hidden test execution, parallel Gemini + Claude scoring, and 7-axis Skill DNA generation live on both the recruiter workspace and the candidate receipt screen (`evaluation:progress`, `evaluation:complete`, `portal:evaluation_complete`).
- **Instant Workspace Sync**: Creating/editing/pausing/deleting challenges, toggling invite links, moving pipeline stages, recording human overrides, inviting/removing RBAC team members, updating white-label branding, and SOC 2 audit logs broadcast immediately across all open sessions.
- **Outbound HTTPS Webhooks**: Dispatches live `POST` payloads (`X-CodeHire-Event`) to Slack, Microsoft Teams, Zapier, Greenhouse, Lever, and custom endpoints.
