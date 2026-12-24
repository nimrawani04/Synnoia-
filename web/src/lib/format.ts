export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function edgeKindLabel(kind: string): string {
  switch (kind) {
    case "builds_on":
      return "Built on";
    case "adopts":
      return "Adopted";
    case "supports":
      return "Supported";
    case "challenges":
      return "Challenged";
    case "redirects_topic":
      return "Shifted topic";
    default:
      return kind;
  }
}

export function edgeKindColor(kind: string): string {
  switch (kind) {
    case "adopts":
      return "#10B981"; // emerald
    case "builds_on":
      return "#3B82F6"; // blue
    case "supports":
      return "#06B6D4"; // cyan
    case "challenges":
      return "#F43F5E"; // rose
    case "redirects_topic":
      return "#F59E0B"; // amber
    default:
      return "#94A3B8";
  }
}

export function ideaStatusStyle(status: string): string {
  switch (status) {
    case "adopted":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "compromise":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "building":
      return "bg-blue-500/15 text-blue-300 border-blue-500/30";
    case "superseded":
      return "bg-violet-500/15 text-violet-300 border-violet-500/30";
    case "rejected":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    default:
      return "bg-slate-500/15 text-slate-300 border-slate-500/30";
  }
}
