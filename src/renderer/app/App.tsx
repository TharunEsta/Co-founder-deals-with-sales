import { startTransition, useEffect, useRef, useState } from "react";
import type {
  RealtimeConnectionInfo,
  RealtimeMetrics,
  RealtimeWorkspacePayload,
  WorkspaceSnapshot,
} from "../../shared/models";
import { DashboardView } from "../components/dashboard/dashboard-view";
import { ServiceIntelligenceView } from "../components/dashboard/service-intelligence-view";
import { Sidebar } from "../components/layout/sidebar";
import { Topbar } from "../components/layout/topbar";
import type { AppView } from "./types";

export function App() {
  const [currentView, setCurrentView] = useState<AppView>("dashboard");
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [realtimeMetrics, setRealtimeMetrics] = useState<RealtimeMetrics | null>(null);
  const [toast, setToast] = useState<string>("");
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const hadRealtimeConnectionRef = useRef(false);
  const closedByAppRef = useRef(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) {
      return;
    }

    initializedRef.current = true;
    void initializeRealtime();
    return () => {
      closedByAppRef.current = true;
      socketRef.current?.close();
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
      }
    };
  }, []);

  async function refreshWorkspace(preferredLeadId?: string) {
    const nextSnapshot = await window.vanta.getWorkspaceSnapshot();
    applySnapshot(nextSnapshot, preferredLeadId);
  }

  async function initializeRealtime() {
    const [initialSnapshot, connection] = await Promise.all([
      window.vanta.getWorkspaceSnapshot(),
      window.vanta.getRealtimeConnection(),
    ]);
    applySnapshot(initialSnapshot);
    await fetchInitialMetrics(connection);
    connectRealtimeSocket(connection);
  }

  async function fetchInitialMetrics(connection: RealtimeConnectionInfo) {
    try {
      const response = await fetch(connection.metricsUrl);
      if (!response.ok) {
        throw new Error(`Metrics request failed with status ${response.status}.`);
      }
      const payload = (await response.json()) as RealtimeMetrics;
      startTransition(() => {
        setRealtimeMetrics(payload);
      });
    } catch {
      // Keep the first load quiet; only show reconnect toasts after we had a live socket once.
    }
  }

  function connectRealtimeSocket(connection: RealtimeConnectionInfo) {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    if (socketRef.current) {
      closedByAppRef.current = true;
      socketRef.current.onclose = null;
      socketRef.current.close();
    }

    closedByAppRef.current = false;
    const socket = new WebSocket(connection.websocketUrl);
    socketRef.current = socket;

    socket.onmessage = (event) => {
      const payload = JSON.parse(event.data) as RealtimeWorkspacePayload;
      hadRealtimeConnectionRef.current = true;
      startTransition(() => {
        setRealtimeMetrics(payload.metrics);
      });
      applySnapshot(payload.snapshot);
    };

    socket.onclose = () => {
      if (closedByAppRef.current) {
        return;
      }
      if (hadRealtimeConnectionRef.current) {
        notify("Live metrics feed is reconnecting.");
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        void window.vanta.getRealtimeConnection().then((nextConnection) => {
          connectRealtimeSocket(nextConnection);
        });
      }, 1500);
    };
  }

  function applySnapshot(nextSnapshot: WorkspaceSnapshot, preferredLeadId?: string) {
    startTransition(() => {
      setSnapshot(nextSnapshot);
    });
  }

  function notify(message: string) {
    setToast(message);
    window.clearTimeout((notify as typeof notify & { timer?: number }).timer);
    (notify as typeof notify & { timer?: number }).timer = window.setTimeout(() => {
      setToast("");
    }, 2600);
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-slate-300">
        Initializing Vanta workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg bg-grid bg-[size:36px_36px] text-white">
      <div className="flex min-h-screen bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.08),transparent_28%),radial-gradient(circle_at_bottom_right,rgba(249,115,22,0.06),transparent_22%)]">
        <Sidebar currentView={currentView} onViewChange={setCurrentView} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar founder={snapshot.founderProfile} />
          <main className="flex-1 overflow-y-auto px-8 py-8">
            {toast ? (
              <div className="sticky top-4 z-40 mb-4 flex justify-end">
                <div className="rounded-2xl border border-primary/25 bg-[#091727] px-4 py-3 text-sm text-primary shadow-lg">
                  {toast}
                </div>
              </div>
            ) : null}
            {renderView(
              currentView,
              snapshot,
              realtimeMetrics,
              notify
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function renderView(
  view: AppView,
  snapshot: WorkspaceSnapshot,
  realtimeMetrics: RealtimeMetrics | null,
  notify: (message: string) => void
) {
  switch (view) {
    case "dashboard":
      return <DashboardView snapshot={snapshot} realtimeMetrics={realtimeMetrics} onToast={notify} />;
    case "intelligence":
      return <ServiceIntelligenceView snapshot={snapshot} onToast={notify} />;
    default:
      return null;
  }
}
