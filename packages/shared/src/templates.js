/**
 * Built-in Starter Challenge Templates across Departments
 * Used by Challenge Builder, Challenge Forge presets, and Seed Initialization.
 */

export const STARTER_TEMPLATES = [
  {
    key: "eng-rate-limiter",
    department: "engineering",
    title: "Distributed Sliding-Window Rate Limiter & Architecture",
    difficulty: "senior",
    challengeType: "code_challenge",
    timeLimitMinutes: 45,
    description: "Implement a high-throughput sliding-window rate limiter and sketch multi-region Redis failover.",
    sections: [
      {
        order: 1,
        type: "code",
        title: "Sliding Window Rate Limiter Implementation",
        instructions:
          "Write a function `allowRequest(timestamps, windowMs, maxRequests, now)` that returns `{ allowed: boolean, remaining: number }` after pruning expired timestamps outside `(now - windowMs, now]`. Handle edge cases like empty history, burst traffic at identical timestamps, and `maxRequests <= 0`.",
        config: {
          language: "javascript",
          starterCode: `function allowRequest(timestamps, windowMs, maxRequests, now) {\n  // Implement sliding window check\n  if (maxRequests <= 0) return { allowed: false, remaining: 0 };\n  const cutoff = now - windowMs;\n  const active = (timestamps || []).filter((t) => t > cutoff && t <= now);\n  if (active.length >= maxRequests) {\n    return { allowed: false, remaining: 0 };\n  }\n  return { allowed: true, remaining: maxRequests - active.length - 1 };\n}\n`,
        },
        testCases: [
          { input: "[[100, 200, 300], 500, 3, 450]", expectedOutput: '{"allowed":false,"remaining":0}', isHidden: false },
          { input: "[[100, 200], 500, 3, 750]", expectedOutput: '{"allowed":true,"remaining":2}', isHidden: false },
          { input: "[[], 1000, 0, 500]", expectedOutput: '{"allowed":false,"remaining":0}', isHidden: true },
          { input: "[[500, 500], 100, 3, 500]", expectedOutput: '{"allowed":true,"remaining":0}', isHidden: true },
        ],
      },
      {
        order: 2,
        type: "whiteboard",
        title: "Multi-Region Redis Failover Diagram",
        instructions:
          "Design how API gateways across 2 regions enforce global rate limits if the primary Redis cluster degrades. Include edge nodes, local token-bucket fallback, and async sync.",
        config: {
          referenceNodes: ["API Gateway", "Edge Cache / Local Bucket", "Primary Redis", "Async Replicator"],
        },
        testCases: [],
      },
    ],
  },
  {
    key: "design-checkout-ux",
    department: "design",
    title: "Zero-Friction SaaS Checkout Redesign & Accessibility Audit",
    difficulty: "mid",
    challengeType: "wireframe_challenge",
    timeLimitMinutes: 40,
    description: "Wireframe an accessible enterprise upgrade checkout flow and document WCAG 2.2 remediations.",
    sections: [
      {
        order: 1,
        type: "whiteboard",
        title: "Checkout Flow Wireframe & Error States",
        instructions:
          "Create a clean 2-column checkout wireframe showing plan summary, seat slider, billing toggle, inline validation state, and keyboard focus order.",
        config: {
          mode: "design_diff",
          referenceNodes: ["Header / Step Progress", "Plan & Seat Selector", "Payment Form (Accessible Labels)", "Order Summary & Trust Badges", "Inline Error Banner"],
        },
        testCases: [],
      },
      {
        order: 2,
        type: "text",
        title: "WCAG 2.2 AA Accessibility Rationale",
        instructions:
          "List the top 4 accessibility traps in SaaS billing forms (contrast, focus traps, error announcement, touch targets) and specify how your wireframe eliminates them.",
        config: { minWords: 80 },
        testCases: [],
      },
    ],
  },
  {
    key: "ds-churn-cohort",
    department: "data_science",
    title: "SaaS Churn Cohort Analysis & Experiment Design",
    difficulty: "senior",
    challengeType: "data_cleaning",
    timeLimitMinutes: 50,
    description: "Explore retention cohort data in Python/SQL and design a statistically powered save experiment.",
    sections: [
      {
        order: 1,
        type: "data_sandbox",
        title: "Cohort Retention & Anomaly Analysis",
        instructions:
          "Analyze the pre-loaded `customer_cohorts` dataset using Python or SQL. Identify which acquisition channel has the highest 60-day churn despite high signup volume, and compute net retention.",
        config: {
          datasetName: "customer_cohorts",
          columns: ["account_id", "channel", "plan_mrr", "days_active", "tickets_opened", "churned"],
          rows: [
            ["A-101", "paid_social", 299, 24, 6, true],
            ["A-102", "organic_search", 499, 180, 1, false],
            ["A-103", "paid_social", 299, 19, 5, true],
            ["A-104", "partner_referral", 899, 240, 0, false],
            ["A-105", "paid_social", 99, 14, 4, true],
            ["A-106", "organic_search", 299, 155, 2, false],
          ],
          starterQuery: "SELECT channel, COUNT(*) AS total, SUM(CASE WHEN churned THEN 1 ELSE 0 END) AS churned_count, AVG(plan_mrr) AS avg_mrr FROM customer_cohorts GROUP BY channel;",
        },
        testCases: [],
      },
    ],
  },
  {
    key: "pm-war-room",
    department: "product",
    title: "Q4 Launch Scope Crisis — Product War Room",
    difficulty: "senior",
    challengeType: "product_war_room",
    timeLimitMinutes: 35,
    description: "Navigate conflicting CEO, Engineering, and Design trade-offs in a live sprint simulation, then write a Go/No-Go memo.",
    sections: [
      {
        order: 1,
        type: "simulation",
        title: "Stakeholder War Room Simulation",
        instructions:
          "You are 12 days from launching Enterprise SSO. Engineering discovered a 2-week migration risk, Design flags incomplete WCAG error flows, and the CEO promised a Fortune 500 prospect launch on Friday. Negotiate a crisp, defensible phased launch plan with your AI teammates.",
        config: {
          scenarioTitle: "Enterprise SSO Friday Launch Crunch",
          maxTurns: 6,
          personas: [
            { name: "Claire Sterling", role: "CEO", avatar: "CS", stance: "Committed Friday release to a $400k prospect." },
            { name: "Devon Brooks", role: "Engineering Manager", avatar: "DB", stance: "SAML token rotation needs 8 more engineering days or risks auth outage." },
            { name: "Sora Takahashi", role: "Lead Designer", avatar: "ST", stance: "Admin fallback UI has unresolved lockout edge cases." },
          ],
        },
        testCases: [],
      },
      {
        order: 2,
        type: "spreadsheet",
        title: "RICE Scope Prioritization Matrix",
        instructions: "Score the 4 launch components using Reach, Impact, Confidence, and Effort to justify Phase 1 vs Phase 2.",
        config: {
          columns: ["Feature Item", "Reach", "Impact", "Confidence", "Effort", "RICE Score"],
          initialGrid: [
            ["SAML Core Login", "500", "3", "0.9", "3", "=B1*C1*D1/E1"],
            ["Automated SCIM Provisioning", "150", "2", "0.7", "6", "=B2*C2*D2/E2"],
            ["Admin Break-Glass Recovery", "500", "3", "0.95", "1.5", "=B3*C3*D3/E3"],
            ["Custom IdP Branding UI", "80", "1", "0.8", "4", "=B4*C4*D4/E4"],
          ],
        },
        testCases: [],
      },
    ],
  },
  {
    key: "mkt-campaign-sim",
    department: "marketing",
    title: "B2B AI Launch — Multi-Channel Campaign Simulator",
    difficulty: "mid",
    challengeType: "campaign_strategy",
    timeLimitMinutes: 35,
    description: "Allocate a $50,000 launch budget across channels, craft conversion ad copy, and optimize simulated CAC & pipeline ROAS.",
    sections: [
      {
        order: 1,
        type: "campaign_simulator",
        title: "$50k Launch Budget & Copy Simulator",
        instructions:
          "Allocate $50,000 across LinkedIn Ads, High-Intent Search, Creator Sponsorships, and Product-Led Webinars. Write your primary headline & CTA so simulated blended CAC stays below $320 and pipeline ROAS exceeds 3.5x.",
        config: {
          totalBudget: 50000,
          targetCac: 320,
          targetRoas: 3.5,
          icp: "VP of Engineering & Head of Talent at 100–1,000 person tech companies",
        },
        testCases: [],
      },
    ],
  },
  {
    key: "sales-prospect-gym",
    department: "sales",
    title: "Enterprise Pricing Pushback — AI Prospect Gym",
    difficulty: "senior",
    challengeType: "objection_handling",
    timeLimitMinutes: 30,
    description: "Defend value, uncover MEDDIC pain, and protect deal margin against a skeptical VP of IT and Procurement lead.",
    sections: [
      {
        order: 1,
        type: "simulation",
        title: "Live Objection & Margin Negotiation",
        instructions:
          "Prospect Victor Alvarez (VP of IT) wants to stay on their legacy tool unless you slash annual pricing by 40%. Uncover the hidden cost of their current mis-hires, reframe ROI, and close multi-year terms without exceeding a 15% discount.",
        config: {
          scenarioTitle: "$120k Enterprise Renewal & Competitive Displacement",
          maxTurns: 6,
          personas: [
            { name: "Victor Alvarez", role: "VP of IT", avatar: "VA", stance: "Claims incumbent tool is 'good enough' and migration is risky." },
            { name: "Rachel Kim", role: "Procurement Lead", avatar: "RK", stance: "Pushing for 40% discount and monthly opt-out clause." },
          ],
        },
        testCases: [],
      },
    ],
  },
  {
    key: "fin-saas-runway",
    department: "finance",
    title: "SaaS 4-Quarter Cash Runway & EBITDA Model",
    difficulty: "senior",
    challengeType: "financial_modeling",
    timeLimitMinutes: 45,
    description: "Build formula-driven quarterly ARR, gross margin, and net burn projections in the Financial Sandbox.",
    sections: [
      {
        order: 1,
        type: "spreadsheet",
        title: "Quarterly SaaS Operating Model",
        instructions:
          "Complete the 4-quarter projection using spreadsheet formulas (`=SUM`, cell operators) so Gross Profit, Total OpEx, and Ending Cash dynamically update from revenue and cost assumptions.",
        config: {
          columns: ["Line Item ($k)", "Q1", "Q2", "Q3", "Q4", "FY Total"],
          initialGrid: [
            ["Revenue", "1200", "1450", "1760", "2150", "=SUM(B1:E1)"],
            ["COGS (20%)", "=B1*0.2", "=C1*0.2", "=D1*0.2", "=E1*0.2", "=SUM(B2:E2)"],
            ["Gross Profit", "=B1-B2", "=C1-C2", "=D1-D2", "=E1-E2", "=SUM(B3:E3)"],
            ["R&D + GTM OpEx", "1350", "1420", "1500", "1600", "=SUM(B4:E4)"],
            ["EBITDA / Net Cash Flow", "=B3-B4", "=C3-C4", "=D3-D4", "=E3-E4", "=SUM(B5:E5)"],
          ],
        },
        testCases: [],
      },
      {
        order: 2,
        type: "text",
        title: "CFO Executive Variance & Breakeven Memo",
        instructions:
          "Identify which quarter reaches EBITDA breakeven, evaluate gross-margin sensitivity if AI inference costs push COGS from 20% to 28%, and recommend two capital-efficiency levers.",
        config: { minWords: 90 },
        testCases: [],
      },
    ],
  },
];
