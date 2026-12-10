import type { NextConfig } from "next";

const config: NextConfig = {
  // next dev (16.3+) appends a managed "read the bundled docs" block to
  // CLAUDE.md whenever it runs under an AI agent. CLAUDE.md is hand-kept and
  // already says where the version-matched docs are, so the block stays off.
  agentRules: false,
  experimental: {
    // Under an agent, next dev also writes an untracked AGENTS.md holding an
    // "upgrade reminders" block, which leaves every task worktree dirty
    // (test-auditor refuses to run, git worktree remove refuses to remove),
    // and the reminders can stop next dev / next build mid-run. Dependency
    // bumps go through Dependabot, so the reminders stay off too.
    agentUpgrade: false,
  },
};

export default config;
