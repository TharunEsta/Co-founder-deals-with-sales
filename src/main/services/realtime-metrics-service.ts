import http from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocket, WebSocketServer } from "ws";
import type { RealtimeMetrics, RealtimeWorkspacePayload } from "../../shared/models.js";
import { getWorkspaceSnapshot } from "./workspace-service.js";

const STREAM_PATH = "/ws/metrics";
const METRICS_PATH = "/metrics/realtime";

export class RealtimeMetricsService {
  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private websocketUrl = "";
  private metricsUrl = "";
  private flushQueued = false;
  private flushing = false;

  async start() {
    if (this.server) {
      return;
    }

    this.server = http.createServer((req, res) => {
      applyCorsHeaders(req, res);

      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.url === METRICS_PATH) {
        const payload = this.buildPayload();
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(payload.metrics));
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Not found" }));
    });

    this.wss = new WebSocketServer({ server: this.server, path: STREAM_PATH });
    this.wss.on("connection", (socket: WebSocket) => {
      socket.send(JSON.stringify(this.buildPayload()));
    });

    await new Promise<void>((resolve, reject) => {
      this.server?.once("error", reject);
      this.server?.listen(0, "127.0.0.1", () => resolve());
    });

    const address = this.server.address() as AddressInfo;
    this.websocketUrl = `ws://127.0.0.1:${address.port}${STREAM_PATH}`;
    this.metricsUrl = `http://127.0.0.1:${address.port}${METRICS_PATH}`;
  }

  getConnectionInfo() {
    return {
      metricsUrl: this.metricsUrl,
      websocketUrl: this.websocketUrl,
    };
  }

  publish() {
    this.flushQueued = true;
    if (!this.flushing) {
      void this.flush();
    }
  }

  async stop() {
    await new Promise<void>((resolve) => {
      this.wss?.close(() => resolve());
      if (!this.wss) {
        resolve();
      }
    });
    await new Promise<void>((resolve) => {
      this.server?.close(() => resolve());
      if (!this.server) {
        resolve();
      }
    });
    this.wss = null;
    this.server = null;
    this.websocketUrl = "";
    this.metricsUrl = "";
  }

  private async flush() {
    this.flushing = true;
    while (this.flushQueued) {
      this.flushQueued = false;
      const payload = this.buildPayload();
      const serialized = JSON.stringify(payload);
      this.wss?.clients.forEach((client: WebSocket) => {
        if (client.readyState === client.OPEN) {
          client.send(serialized);
        }
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    this.flushing = false;
  }

  private buildPayload(): RealtimeWorkspacePayload {
    const snapshot = getWorkspaceSnapshot();
    return {
      snapshot,
      metrics: buildRealtimeMetrics(snapshot),
      updatedAt: new Date().toISOString(),
    };
  }
}

function applyCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse) {
  const origin = req.headers.origin;

  if (origin && origin !== "null") {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else {
    // Packaged Electron windows commonly send `Origin: null`.
    res.setHeader("Access-Control-Allow-Origin", "*");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  const requestedHeaders = req.headers["access-control-request-headers"];
  res.setHeader(
    "Access-Control-Allow-Headers",
    typeof requestedHeaders === "string" && requestedHeaders.length > 0
      ? requestedHeaders
      : "Content-Type"
  );
}

function buildRealtimeMetrics(snapshot: RealtimeWorkspacePayload["snapshot"]): RealtimeMetrics {
  const totalLeads = snapshot.summary.totalLeads;
  const contacted = snapshot.summary.contacted;
  const meetings = snapshot.salesPerformance.meetingsBooked;
  const proposals = snapshot.salesPerformance.proposalsSent;
  const revenue = snapshot.salesPerformance.totalRevenue;
  const conversionRate = totalLeads > 0 ? Math.round((snapshot.salesPerformance.dealsWon / totalLeads) * 100) : 0;

  return {
    totalLeads,
    contacted,
    meetings,
    proposals,
    revenue,
    conversionRate,
    timeline: buildTimeline(snapshot),
    pipeline: buildPipeline(snapshot),
    conversions: [
      { label: "Lead to Meeting", value: snapshot.conversions.leadToMeeting },
      { label: "Meeting to Proposal", value: snapshot.conversions.meetingToProposal },
      { label: "Proposal to Close", value: snapshot.conversions.proposalToClose },
    ],
  };
}

function buildTimeline(snapshot: RealtimeWorkspacePayload["snapshot"]) {
  const days = 7;
  const today = new Date();
  const points = new Map<string, number>();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const key = date.toISOString().slice(0, 10);
    points.set(key, 0);
  }

  for (const lead of snapshot.leads) {
    const createdKey = lead.createdAt.slice(0, 10);
    if (points.has(createdKey)) {
      points.set(createdKey, (points.get(createdKey) ?? 0) + 1);
    }

    for (const outreach of lead.outreachHistory) {
      const sentKey = outreach.sentAt?.slice(0, 10);
      if (sentKey && points.has(sentKey) && outreach.status === "sent") {
        points.set(sentKey, (points.get(sentKey) ?? 0) + 1);
      }
    }

    const meetingKey = lead.meetingScheduledAt.slice(0, 10);
    if (meetingKey && points.has(meetingKey)) {
      points.set(meetingKey, (points.get(meetingKey) ?? 0) + 1);
    }
  }

  return [...points.entries()].map(([date, value]) => ({ date, value }));
}

function buildPipeline(snapshot: RealtimeWorkspacePayload["snapshot"]) {
  const stages = [
    { stage: "New", count: snapshot.leads.filter((lead) => lead.dealStage === "new").length },
    { stage: "Contacted", count: snapshot.leads.filter((lead) => lead.dealStage === "contacted").length },
    { stage: "Replied", count: snapshot.leads.filter((lead) => lead.dealStage === "replied").length },
    { stage: "Meeting", count: snapshot.leads.filter((lead) => lead.dealStage === "meeting_scheduled").length },
    { stage: "Proposal", count: snapshot.leads.filter((lead) => lead.dealStage === "proposal_sent").length },
    { stage: "Negotiation", count: snapshot.leads.filter((lead) => lead.dealStage === "negotiation").length },
    { stage: "Won", count: snapshot.leads.filter((lead) => lead.dealStage === "won").length },
  ];

  return stages.filter((stage) => stage.count > 0 || stage.stage !== "Won");
}
