"use client";
import { useEffect, useState } from "react";
import { MCP_TOOLS } from "@/lib/data";
import { getMcpTools, getMcpConnections, getMcpActivity, connectMcp, disconnectMcp, runMcpTool, ensureDemoSession, ApiError } from "@/lib/api";

const PROVIDERS = [
  { id: "ChatGPT", name: "ChatGPT", desc: "Ask ChatGPT about your ROAM trips, itineraries and budgets." },
  { id: "Claude", name: "Claude", desc: "Let Claude read and summarise your plans, with your approval." },
  { id: "Gemini", name: "Gemini", desc: "Use Gemini to brainstorm places and day plans from ROAM data." },
];

type McpTool = { name: string; kind: string; description: string };
type McpConn = { provider: string; scope: string; connected: boolean };
type Activity = { id?: string; tool: string; status: string; detail?: string; createdAt?: string };

const SEED_LOG: Activity[] = [
  { tool: "list_trips", status: "ok", detail: "ChatGPT called list_trips (read only) — allowed", createdAt: "2026-12-08 22:10" },
  { tool: "get_itinerary", status: "ok", detail: "ChatGPT called get_itinerary for Rome — allowed", createdAt: "2026-12-08 21:42" },
];

function fmtTime(s?: string) {
  if (!s) return "";
  const dt = new Date(s);
  if (isNaN(dt.getTime())) return s;
  return dt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function Integrations() {
  const [tools, setTools] = useState<McpTool[]>(MCP_TOOLS.map((t) => ({ name: t, kind: "read", description: "" })));
  const [connections, setConnections] = useState<Record<string, McpConn>>({ ChatGPT: { provider: "ChatGPT", scope: "read-only", connected: true } });
  const [mode, setMode] = useState<Record<string, string>>({ ChatGPT: "Read only", Claude: "Read only", Gemini: "Read only" });
  const [activity, setActivity] = useState<Activity[]>(SEED_LOG);
  const [live, setLive] = useState(false);
  const [notice, setNotice] = useState("");
  const [tool, setTool] = useState(MCP_TOOLS[0]);
  const [args, setArgs] = useState("{}");
  const [toolOut, setToolOut] = useState("");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  const scopeLabel = (scope: string) => scope === "read-write" ? "Read + write with approval" : "Read only";
  const scopeValue = (label: string) => label === "Read + write with approval" ? "read-write" : "read-only";

  async function loadActivity() {
    try { setActivity(await getMcpActivity()); } catch { /* keep current log */ }
  }

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) return;
        const [liveTools, liveConns, liveActivity] = await Promise.all([getMcpTools(), getMcpConnections(), getMcpActivity()]);
        if (liveTools?.length) { setTools(liveTools); setTool(liveTools[0].name); }
        const map: Record<string, McpConn> = {};
        const modes: Record<string, string> = {};
        for (const c of liveConns || []) {
          map[c.provider] = c;
          modes[c.provider] = scopeLabel(c.scope);
        }
        setConnections(map);
        setMode((cur) => ({ ...cur, ...modes }));
        if (liveActivity?.length) setActivity(liveActivity);
        setLive(true);
      } catch { /* API down — keep seed tools/connections/log */ }
    })();
  }, []);

  async function onConnect(p: (typeof PROVIDERS)[number]) {
    const connected = !!connections[p.id]?.connected;
    if (!live) { setNotice("The API is unreachable — connect/disconnect needs the live server. Start the API and try again."); return; }
    setBusy((cur) => ({ ...cur, [p.id]: true }));
    try {
      if (connected) {
        await disconnectMcp(p.id);
        setConnections((cur) => { const next = { ...cur }; delete next[p.id]; return next; });
        setNotice(`${p.name} disconnected.`);
      } else {
        const saved = await connectMcp({ provider: p.id, scope: scopeValue(mode[p.id] || "Read only") });
        const conn = (saved as any)?.connection || { provider: p.id, scope: scopeValue(mode[p.id] || "Read only"), connected: true };
        setConnections((cur) => ({ ...cur, [p.id]: conn }));
        setNotice(`${p.name} connected (${scopeLabel(conn.scope)}).`);
      }
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't update ${p.name}: ${e.message}` : `Couldn't update ${p.name}.`);
    } finally {
      setBusy((cur) => ({ ...cur, [p.id]: false }));
    }
  }

  async function onModeChange(provider: string, label: string) {
    setMode((cur) => ({ ...cur, [provider]: label }));
    if (live && connections[provider]?.connected) {
      try {
        const saved = await connectMcp({ provider, scope: scopeValue(label) });
        const conn = (saved as any)?.connection || { provider, scope: scopeValue(label), connected: true };
        setConnections((cur) => ({ ...cur, [provider]: conn }));
      } catch (e) {
        setNotice(e instanceof ApiError ? `Couldn't change access for ${provider}: ${e.message}` : `Couldn't change access for ${provider}.`);
      }
    }
  }

  async function runTool() {
    let parsed: any = {};
    try { parsed = args.trim() ? JSON.parse(args) : {}; }
    catch { setToolOut(JSON.stringify({ error: "Args must be valid JSON, e.g. {\"tripId\": \"rome\"}" }, null, 2)); return; }
    setRunning(true);
    setToolOut("");
    if (!live) {
      setToolOut(JSON.stringify({ tool, result: "API offline — showing sample response only. Start the API to run the tool for real.", sample: tool === "list_trips" ? [{ id: "rome", title: "Rome with Sara" }] : tool === "get_budget" ? { total: 800, estimated: 740, spent: 312 } : { ok: true } }, null, 2));
      setRunning(false);
      return;
    }
    try {
      const out = await runMcpTool(tool, parsed);
      setToolOut(JSON.stringify(out, null, 2));
      await loadActivity();
    } catch (e) {
      setToolOut(JSON.stringify({ error: e instanceof ApiError ? e.message : "Tool run failed" }, null, 2));
    } finally {
      setRunning(false);
    }
  }

  const readTools = tools.filter((t) => t.kind === "read");
  const writeTools = tools.filter((t) => t.kind !== "read");

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold">MCP Integrations</h1><p className="text-roam-muted mt-1">Connect ROAM to ChatGPT, Claude and Gemini through MCP — they can read your plans, and only change things with your approval.{live ? "" : " (Showing saved data — start the API for live connections and activity.)"}</p></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="card p-5"><p className="text-sm"><strong>Server URL:</strong> <code className="bg-slate-100 px-2 py-0.5 rounded">https://mcp.roam.app/v1</code></p><p className="text-sm text-roam-muted mt-2">Paste this URL into your AI assistant&apos;s MCP settings, then connect below. Booking, payments, messaging and buddy connections are <strong>never</strong> exposed via MCP — those always need you, in ROAM.</p></div>
      <div className="grid md:grid-cols-3 gap-4">
        {PROVIDERS.map((p) => {
          const connected = !!connections[p.id]?.connected;
          return (
            <div key={p.id} className="card p-5">
              <h3 className="font-semibold text-lg">{p.name}</h3><p className="text-sm text-roam-muted mt-1">{p.desc}</p>
              <p className="text-sm mt-3">Status: <strong>{connected ? "Connected" : "Not connected"}</strong></p>
              <label className="label mt-3">Access</label>
              <select className="input" value={mode[p.id] || "Read only"} onChange={(e) => onModeChange(p.id, e.target.value)}><option>Read only</option><option>Read + write with approval</option></select>
              <p className="text-xs text-roam-muted mt-1">Write access always asks you first — AI never changes a trip on its own.</p>
              <button className={connected ? "btn-ghost w-full mt-4" : "btn-primary w-full mt-4"} disabled={!!busy[p.id]} onClick={() => onConnect(p)}>{connected ? "Disconnect" : "Connect"}</button>
            </div>
          );
        })}
      </div>
      <div className="card p-6">
        <h2 className="font-semibold">{tools.length} MCP tools</h2>
        <p className="text-xs text-roam-muted mt-1">Read tools run straight away. Write tools never execute directly — they return a proposal that needs your approval in ROAM first.</p>
        <h3 className="text-sm font-semibold mt-4">Read</h3>
        <div className="flex flex-wrap gap-2 mt-2">{readTools.map((t) => <code key={t.name} title={t.description} className="pill !py-1.5 !px-3 !font-mono">{t.name}</code>)}</div>
        <h3 className="text-sm font-semibold mt-4">Write — approval required</h3>
        <div className="flex flex-wrap gap-2 mt-2">{writeTools.map((t) => <code key={t.name} title={t.description} className="pill !py-1.5 !px-3 !font-mono !bg-amber-50 !text-amber-800">{t.name}</code>)}</div>
      </div>
      <div className="card p-6">
        <h2 className="font-semibold">Try a tool</h2>
        <div className="flex gap-2 mt-3 flex-wrap items-end">
          <div><label className="label">Tool</label><select className="input !w-auto" value={tool} onChange={(e) => setTool(e.target.value)}>{tools.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}</select></div>
          <div className="flex-1 min-w-[220px]"><label className="label">Args (JSON) — e.g. {`{"tripId": "rome"}`} or {`{"destination": "Rome"}`}</label><input className="input font-mono" value={args} onChange={(e) => setArgs(e.target.value)} placeholder='{}' /></div>
          <button className="btn-primary" disabled={running} onClick={runTool}>{running ? "Running…" : "Run tool"}</button>
        </div>
        {toolOut && <pre className="bg-slate-900 text-green-200 text-xs rounded-2xl p-4 mt-4 overflow-auto">{toolOut}</pre>}
      </div>
      <div className="card p-6"><h2 className="font-semibold">Activity log</h2>{activity.map((l, i) => <p key={l.id || i} className="text-sm py-1.5 border-b border-slate-50 last:border-0">{l.createdAt ? `${fmtTime(l.createdAt)} — ` : ""}{l.tool} — {l.status}{l.detail ? ` — ${l.detail}` : ""}</p>)}{!activity.length && <p className="text-sm text-roam-muted mt-2">No MCP activity yet.</p>}</div>
    </div>
  );
}
