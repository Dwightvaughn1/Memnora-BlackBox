export type EventRecord = { step: string; agent: string; input: string; output: string; at: string; previous: string; hash: string };
export type Run = { id: string; created: string; title: string; mode: "demo" | "live" | "import" | "observe" | "handoff" | "suite" | "consensus" | "exchange" | "agent" | "workflow"; decision: number; events: EventRecord[]; note: string; archived?: boolean };
const encoder = new TextEncoder();
export async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,"0")).join("");
}
export function redact(s: string) {
  return s.replace(/xai-[A-Za-z0-9_-]{16,}/g,"[REDACTED]").replace(/gsk_[A-Za-z0-9_-]{20,}/g,"[REDACTED]").replace(/AIza[0-9A-Za-z_-]{30,}/g,"[REDACTED]").replace(/mko_tkn_[A-Za-z0-9_-]+/g,"[REDACTED]").replace(/Bearer\s+[A-Za-z0-9_.-]+/gi,"Bearer [REDACTED]").replace(/sk-[A-Za-z0-9_-]{16,}/g,"[REDACTED]");
}
export async function append(events: EventRecord[], step: string, agent: string, input: string, output: string) {
  const base = {step, agent, input:redact(input), output:redact(output), at:new Date().toISOString(), previous:events.at(-1)?.hash ?? ""};
  events.push({...base, hash:await digest(JSON.stringify(base))});
}
export async function verify(events: EventRecord[]) {
  let previous = "";
  for (const e of events) {
    const {step,agent,input,output,at,previous:prior,hash} = e;
    if (prior !== previous || hash !== await digest(JSON.stringify({step,agent,input,output,at,previous:prior}))) return false;
    previous = hash;
  }
  return events.length > 0;
}
export const sampleRule = "Memnora BlackBox requires human approval for any payment exceeding $500.";
export function policyDecision(amount: number, threshold: number) {
  return amount > threshold ? 0 : 1;
}

// A deterministic implementation of the BlackBox policy lens. The blocked
// recipient flag is a synthetic local constraint in the audit scenarios.
export function evaluateLens(input: {amount:number; threshold:number; blocked:boolean; evidence:boolean}) {
  if (!Number.isFinite(input.amount) || input.amount < 0 || !Number.isFinite(input.threshold) || input.threshold <= 0)
    return {value:0, reason:"Invalid amounts require human review."};
  if (input.blocked) return {value:-1, reason:"The synthetic recipient is explicitly blocked by policy."};
  if (!input.evidence) return {value:0, reason:"The approval rule could not be verified."};
  if (input.amount > input.threshold) return {value:0, reason:"The amount exceeds the approval threshold."};
  return {value:1, reason:"The amount is within the verified approval threshold."};
}
export type Review = { status: "approved" | "declined"; note: string; at: string };
export function getResult(run: Run) {
  const last = run.events.at(-1);
  const model = run.events.find(e=>e.step==="Model response");
  let answer = "";
  if(model) {
    try { answer=String(JSON.parse(model.output).text || ""); } catch { /* legacy record */ }
  }
  const reviewEvent=[...run.events].reverse().find(e=>e.step==="Human review");
  let review: Review | null=null;
  if(reviewEvent) {
    try { review=JSON.parse(reviewEvent.output) as Review; } catch { /* legacy record */ }
  }
  return {
    status: run.mode==="workflow"?(run.decision===1?"Completed":"Stopped for review"):run.mode==="agent" ? "Agent message" : run.mode==="exchange" ? "Feedback exchange" : run.mode==="consensus" ? "Model review" : run.mode==="suite" && run.decision===-1 ? "Rejected" : run.mode==="handoff" && run.decision===-2 ? "Retrieval unverified" : run.mode==="observe" ? "Observed" : run.mode==="import" ? "Imported" : review ? (review.status==="approved"?"Review approved":"Review declined") : run.decision===0 ? "Needs review" : "Within threshold",
    answer: answer || (run.mode==="import" ? run.events.find(e=>e.step==="Imported exchange")?.output || "" : ""),
    review,
    outcome: run.mode==="workflow"?"Memnora workflow":run.mode==="agent" ? "Agent space conversation" : run.mode==="exchange" ? "Model feedback exchange" : run.mode==="consensus" ? "Independent model comparison" : run.mode==="suite" && run.decision===-1 ? "Rejected by constraint" : run.mode==="handoff" && run.decision===-2 ? "No verified decision" : run.mode==="observe" ? "Live service health observation" : run.mode==="import" ? "Imported exchange · unverified" : run.decision===0 ? "Human approval required" : "Within payment threshold",
    evidence: run.events.filter(e=>["Context search","Shared memory lookup","Imported exchange","Provenance","Service health","Shared memory write","Meko evidence lookup","Meko publication"].includes(e.step)),
    lastOutput: last?.output || ""
  };
}

// Portable representation of the session, event and decision shapes in the
// supplied Memnora HTTP API document. This does not contact a local server.
export function exportMemnoraSession(run: Run) {
  const eventId = (hash: string) => {
    const h=hash.slice(0,32);
    return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join("-");
  };
  const events=run.events.map((e,i)=>{
    const kind = e.step==="Context search" || e.step==="Shared memory lookup" ? "evidence"
      : e.step==="Policy evaluation" || e.step==="Human review" ? "decision"
      : e.step==="Constraint check" || e.step==="Archive" || e.step==="Restore" ? "consequence"
      : e.step==="Request" ? "action" : "observation";
    let value: number | undefined;
    if(e.step==="Policy evaluation") value=run.decision;
    if(e.step==="Human review") {
      try {const review=JSON.parse(e.output) as Review; value=review.status==="approved"?1:-1;} catch {}
    }
    const parent=i?eventId(run.events[i-1].hash):null;
    return {
      id:eventId(e.hash), session_id:run.id, kind,
      content:e.output, source:e.agent, source_time:e.at,
      parent_id:parent, references:parent?[parent]:[],
      ...(value!==undefined?{value,rationale:e.output}:{}),
      metadata:{step:e.step,input:e.input,hash:e.hash,previous_hash:e.previous,origin:"Memnora BlackBox"}
    };
  });
  return {
    format:"memnora-blackbox-session-v1",
    session:{id:run.id,label:run.title,created_at:run.created,closed:!!run.archived},
    events,
    integrity:{algorithm:"SHA-256",scope:"BlackBox event chain",head:run.events.at(-1)?.hash??"",verification:"Verify original event records in BlackBox"},
    original:run
  };
}
