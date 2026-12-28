// Server-only trial_task settlement for this site (project prj_94814080-688 via
// SHIPSITE_PROJECT_ID; never another project's rows).
//
// Where the evidence comes from:
// - The tool composes entirely on-device, so the server's only reliable evidence
//   of a finished job is the completion report it itself receives:
//   task_complete or task_error with a stable attempt_id, arriving at
//   /api/_site/events. Browsers can never write a trial_task row directly — the
//   events endpoint rejects that name — and the row is written here, from the
//   server's own receipt, once per logical job.
// - access free/paid is read from the entitlement actually in effect for the
//   signed-in account (any active tier or pack row in shipsite_entitlements);
//   it is never inferred from the page, the lane, the price or the plan copy.
// - cost_micros is the server's actual spend including retries: the job runs in
//   the visitor's browser, so it is 0.
// - allowance (free limit per 30 days) has no server-enforced value on this
//   free-first tool, so it stays null, and hit therefore stays 0: a page claim
//   is not measurement. covered_from stays null too — continuous complete
//   measurement under this policy starts with the first settled job, so there
//   is no earlier window this row can honestly claim to cover.
// Unknowns are null; nothing is invented.
export async function settleTrialTask(env, { projectId, jobId, userSub, ok, path, sid, occurredAt }) {
  try {
    if (!env || !env.DB || !projectId || !jobId) return false;
    const seed = JSON.stringify(["trial_task", projectId, jobId]);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    const id = "evs_" + hex.slice(0, 16);
    // access from the entitlement actually reserved for this account, packs
    // included: any active entitlement row (tier or pack) means paid access.
    let access = "free";
    if (userSub) {
      const ent = await env.DB
        .prepare(`SELECT tier_id FROM shipsite_entitlements WHERE project_id=? AND user_sub=? AND status='active' LIMIT 1`)
        .bind(projectId, userSub)
        .first()
        .catch(() => null);
      if (ent && ent.tier_id) access = "paid";
    }
    const eventProps = {
      access,
      outcome: ok ? "ok" : "error",
      cost_micros: 0,
      allowance: null,
      hit: 0,
      covered_from: null,
      job_id: jobId,
    };
    // The version id is server truth only: from the validated deployment var,
    // never a browser claim; omitted when the var is absent.
    if (typeof env.SHIPSITE_EVENT_VERSION === "string" && /^ver_[a-zA-Z0-9_.-]{1,124}$/.test(env.SHIPSITE_EVENT_VERSION))
      eventProps.site_version_id = env.SHIPSITE_EVENT_VERSION;
    const props = JSON.stringify(eventProps);
    await env.DB
      .prepare("INSERT OR IGNORE INTO shipsite_events(id,name,path,props,sid,occurred_at) VALUES(?,?,?,?,?,?)")
      .bind(id, "trial_task", path || "/", props, sid || null, occurredAt || new Date().toISOString())
      .run();
    return true;
  } catch {
    // Settlement must never break the visitor's request; a failed write is
    // retried by the next report of the same job (the id is deterministic).
    return false;
  }
}
