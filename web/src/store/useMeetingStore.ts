import { create } from "zustand";
import { apiUrl, wsUrl } from "../config";
import type {
  ConflictStatus,
  IdeaStatus,
  MeetingState,
  MeetingSummary,
  SystemStatus,
} from "../types";

export type ActiveTab = "overview" | "influence" | "conflicts" | "topics" | "history";

interface PartialTranscript {
  speaker_name: string;
  text: string;
}

interface MeetingStore {
  meeting: MeetingState | null;
  meetings: MeetingSummary[];
  system: SystemStatus | null;
  connected: boolean;
  loading: boolean;
  error: string | null;
  activeTab: ActiveTab;
  selectedSpeakerId: string | null;
  selectedTopicId: string | null;
  partialTranscript: PartialTranscript | null;
  isPlayingDemo: boolean;
  composerOpen: boolean;

  setActiveTab: (tab: ActiveTab) => void;
  setMeeting: (meeting: MeetingState) => void;
  setSelectedSpeakerId: (id: string | null) => void;
  setSelectedTopicId: (id: string | null) => void;
  setComposerOpen: (open: boolean) => void;
  connectSocket: () => void;
  fetchMeetings: () => Promise<void>;
  loadDemo: () => Promise<void>;
  playDemo: (intervalS?: number) => Promise<void>;
  stopDemo: () => Promise<void>;
  createMeeting: (title: string, description: string) => Promise<void>;
  activateMeeting: (id: string) => Promise<void>;
  deleteMeeting: (id: string) => Promise<void>;
  addTurn: (payload: {
    speaker_name: string;
    speaker_role?: string;
    text: string;
    topic_hint?: string;
    duration_s?: number;
    source?: string;
  }) => Promise<void>;
  importTranscript: (file: File, title?: string) => Promise<void>;
  uploadAudio: (file: File, title?: string) => Promise<void>;
  renameSpeaker: (speakerId: string, name: string, role?: string) => Promise<void>;
  mergeSpeakers: (sourceId: string, targetId: string) => Promise<void>;
  refreshSummary: () => Promise<void>;
  resolveConflict: (
    conflictId: string,
    status: ConflictStatus,
    note?: string
  ) => Promise<void>;
  updateIdeaStatus: (
    ideaId: string,
    status: IdeaStatus,
    note?: string
  ) => Promise<void>;
}

let socketRef: WebSocket | null = null;
let reconnectTimer: number | null = null;

export const useMeetingStore = create<MeetingStore>((set, get) => ({
  meeting: null,
  meetings: [],
  system: null,
  connected: false,
  loading: true,
  error: null,
  activeTab: "overview",
  selectedSpeakerId: null,
  selectedTopicId: null,
  partialTranscript: null,
  isPlayingDemo: false,
  composerOpen: false,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setMeeting: (meeting) => {
    set({ meeting, selectedSpeakerId: null, selectedTopicId: null, error: null });
    get().fetchMeetings();
  },
  setSelectedSpeakerId: (id) =>
    set((s) => ({ selectedSpeakerId: s.selectedSpeakerId === id ? null : id })),
  setSelectedTopicId: (id) =>
    set((s) => ({ selectedTopicId: s.selectedTopicId === id ? null : id })),
  setComposerOpen: (open) => set({ composerOpen: open }),

  connectSocket: () => {
    if (socketRef && socketRef.readyState <= WebSocket.OPEN) return;

    // Fetch requested shared meeting (?meeting=<id>) or active meeting
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get("meeting");
    const initPromise = sharedId
      ? fetch(apiUrl(`/api/meetings/${sharedId}/activate`), { method: "POST" })
          .then((r) => (r.ok ? r.json() : fetch(apiUrl("/api/meeting")).then((r2) => r2.json())))
      : fetch(apiUrl("/api/meeting")).then((r) => r.json());

    initPromise
      .then((data) => {
        if (data.meeting) {
          set({
            meeting: data.meeting,
            system: data.system || null,
            loading: false,
            isPlayingDemo: Boolean(data.system?.playback_running),
          });
        }
      })
      .catch(() => set({ loading: false, error: "Could not reach backend server." }));

    get().fetchMeetings();

    const ws = new WebSocket(wsUrl("/ws/meeting"));
    socketRef = ws;

    ws.onopen = () => {
      set({ connected: true, error: null });
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "meeting.snapshot") {
          set({
            meeting: msg.payload as MeetingState,
            system: msg.system || get().system,
            loading: false,
            partialTranscript: null,
            isPlayingDemo:
              msg.payload?.status === "completed"
                ? false
                : msg.system?.playback_running ?? get().isPlayingDemo,
          });
        } else if (msg.type === "transcript.partial") {
          set({ partialTranscript: msg.payload as PartialTranscript });
        }
      } catch {
        // ignore malformed frame
      }
    };

    ws.onclose = () => {
      set({ connected: false });
      socketRef = null;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => get().connectSocket(), 2000);
    };

    ws.onerror = () => {
      ws.close();
    };
  },

  fetchMeetings: async () => {
    try {
      const r = await fetch("/api/meetings");
      const data = await r.json();
      set({ meetings: data.meetings || [] });
    } catch {
      // ignore
    }
  },

  loadDemo: async () => {
    set({ loading: true, selectedSpeakerId: null, selectedTopicId: null, isPlayingDemo: false });
    try {
      const r = await fetch("/api/demo/load", { method: "POST" });
      const data = await r.json();
      set({ meeting: data.meeting, loading: false });
      await get().fetchMeetings();
    } catch {
      set({ loading: false, error: "Failed to load demo meeting." });
    }
  },

  playDemo: async (intervalS = 1.2) => {
    set({ selectedSpeakerId: null, selectedTopicId: null, isPlayingDemo: true, activeTab: "overview" });
    try {
      const r = await fetch(`/api/demo/play?interval_s=${intervalS}`, { method: "POST" });
      const data = await r.json();
      set({ meeting: data.meeting });
      await get().fetchMeetings();
    } catch {
      set({ isPlayingDemo: false, error: "Failed to start live demo replay." });
    }
  },

  stopDemo: async () => {
    await fetch("/api/demo/stop", { method: "POST" });
    set({ isPlayingDemo: false, partialTranscript: null });
  },

  createMeeting: async (title, description) => {
    const r = await fetch("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description }),
    });
    const data = await r.json();
    set({
      meeting: data.meeting,
      selectedSpeakerId: null,
      selectedTopicId: null,
      isPlayingDemo: false,
      activeTab: "overview",
      composerOpen: false,
    });
    await get().fetchMeetings();
  },

  activateMeeting: async (id) => {
    const r = await fetch(`/api/meetings/${id}/activate`, { method: "POST" });
    if (!r.ok) return;
    const data = await r.json();
    set({
      meeting: data.meeting,
      selectedSpeakerId: null,
      selectedTopicId: null,
      isPlayingDemo: false,
      activeTab: "overview",
    });
  },

  deleteMeeting: async (id) => {
    await fetch(`/api/meetings/${id}`, { method: "DELETE" });
    await get().fetchMeetings();
  },

  addTurn: async (payload) => {
    const r = await fetch("/api/turns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!r.ok) return;
    const data = await r.json();
    set({ meeting: data.meeting });
    await get().fetchMeetings();
  },

  importTranscript: async (file, title) => {
    const form = new FormData();
    form.append("file", file);
    if (title) form.append("title", title);
    const r = await fetch("/api/import", { method: "POST", body: form });
    if (!r.ok) {
      set({ error: "Could not import transcript file. Use TXT ('Speaker: text'), CSV, or JSON." });
      return;
    }
    const data = await r.json();
    set({
      meeting: data.meeting,
      selectedSpeakerId: null,
      selectedTopicId: null,
      activeTab: "overview",
      error: null,
    });
    await get().fetchMeetings();
  },

  uploadAudio: async (file, title) => {
    set({ loading: true, error: null });
    const form = new FormData();
    form.append("file", file);
    if (title) form.append("title", title);
    try {
      const r = await fetch(apiUrl("/api/audio/upload"), { method: "POST", body: form });
      const data = await r.json();
      if (!r.ok) {
        set({ loading: false, error: data.detail || "Audio diarization/transcription failed." });
        return;
      }
      set({
        meeting: data.meeting,
        loading: false,
        selectedSpeakerId: null,
        selectedTopicId: null,
        activeTab: "overview",
      });
      await get().fetchMeetings();
    } catch {
      set({ loading: false, error: "Could not upload audio file." });
    }
  },

  renameSpeaker: async (speakerId, name, role) => {
    const r = await fetch(apiUrl(`/api/speakers/${speakerId}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, role }),
    });
    if (!r.ok) return;
    const data = await r.json();
    set({ meeting: data.meeting });
  },

  mergeSpeakers: async (sourceId, targetId) => {
    const r = await fetch(apiUrl("/api/speakers/merge"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source_id: sourceId, target_id: targetId }),
    });
    if (!r.ok) return;
    const data = await r.json();
    set({ meeting: data.meeting, selectedSpeakerId: null });
  },

  refreshSummary: async () => {
    const r = await fetch(apiUrl("/api/summary/refresh"), { method: "POST" });
    if (!r.ok) return;
    const data = await r.json();
    set({ meeting: data.meeting });
  },

  resolveConflict: async (conflictId, status, note) => {
    const r = await fetch(`/api/conflicts/${conflictId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, resolution_note: note || "" }),
    });
    if (!r.ok) return;
    const data = await r.json();
    set({ meeting: data.meeting });
  },

  updateIdeaStatus: async (ideaId, status, note) => {
    const r = await fetch(`/api/ideas/${ideaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, outcome_note: note || "" }),
    });
    if (!r.ok) return;
    const data = await r.json();
    set({ meeting: data.meeting });
  },
}));
