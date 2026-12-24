export interface UICommandEnvelope {
  type: string;
  session_id: string;
  turn_id: string;
  task_id: string;
  generation_id: number;
  ts: string;
  payload: Record<string, unknown>;
}

const ALLOWED_INTERNAL_PREFIXES = [
  "/",
  "/jobs",
  "/articles",
  "/exams",
  "/about",
  "/contact",
  "/privacy-policy",
  "/terms",
  "/login",
  "/register",
  "/dashboard",
  "/admin",
];

export function isSafeInternalRoute(route: string): boolean {
  if (!route.startsWith("/") || route.startsWith("//")) return false;
  const pathOnly = route.split("?")[0].split("#")[0];
  return ALLOWED_INTERNAL_PREFIXES.some(
    (prefix) => pathOnly === prefix || (prefix !== "/" && pathOnly.startsWith(`${prefix}/`))
  );
}

export function isSafeExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export interface PendingConfirmationCard {
  confirmation_id: string;
  action_type: string;
  summary_text: string;
  before_snapshot: Record<string, unknown> | null;
  after_payload: Record<string, unknown>;
  expires_at: string;
}

export interface CommandHandlers {
  navigate: (route: string) => void;
  showToast: (level: string, message: string) => void;
  setExternalLink: (link: { url: string; label: string } | null) => void;
  setPendingConfirmation?: (card: PendingConfirmationCard | null) => void;
  setStatusMessage: (msg: string) => void;
  getGenerationId: () => number;
  setGenerationId: (gen: number) => void;
}

export function dispatchUICommand(cmd: UICommandEnvelope, handlers: CommandHandlers): void {
  const activeGen = handlers.getGenerationId();

  if (cmd.type === "task.cancelled") {
    const nextGen =
      typeof cmd.payload.superseded_by_generation_id === "number"
        ? cmd.payload.superseded_by_generation_id
        : cmd.generation_id;
    if (nextGen >= activeGen) {
      handlers.setGenerationId(nextGen);
    }
    handlers.setStatusMessage("Cancelled previous turn.");
    return;
  }

  // Fencing rule: ignore stale commands from superseded turns.
  if (cmd.generation_id < activeGen) {
    return;
  }
  handlers.setGenerationId(cmd.generation_id);

  switch (cmd.type) {
    case "ui.navigate": {
      const route = String(cmd.payload.route ?? "");
      if (isSafeInternalRoute(route)) {
        handlers.navigate(route);
      }
      break;
    }
    case "ui.open_job": {
      const slug = String(cmd.payload.slug ?? "");
      if (/^[a-z0-9-]+$/.test(slug)) {
        const suffix = cmd.payload.section === "apply" ? "#apply" : "";
        handlers.navigate(`/jobs/${slug}${suffix}`);
      }
      break;
    }
    case "ui.open_external_url": {
      const url = String(cmd.payload.url ?? "");
      const label = String(cmd.payload.label ?? "Open Official Application Page");
      if (isSafeExternalUrl(url)) {
        handlers.setExternalLink({ url, label });
        handlers.showToast("info", `Ready: ${label}`);
      }
      break;
    }
    case "ui.toast": {
      handlers.showToast(
        String(cmd.payload.level ?? "info"),
        String(cmd.payload.message ?? "")
      );
      break;
    }
    case "ui.compare_jobs": {
      const jobs = Array.isArray(cmd.payload.jobs) ? cmd.payload.jobs : [];
      handlers.showToast("info", `Comparing ${jobs.length} jobs.`);
      break;
    }
    case "ui.request_confirmation": {
      const confirmationId = String(cmd.payload.confirmation_id ?? "");
      if (confirmationId && handlers.setPendingConfirmation) {
        handlers.setPendingConfirmation({
          confirmation_id: confirmationId,
          action_type: String(cmd.payload.action_type ?? "mutation"),
          summary_text: String(cmd.payload.summary_text ?? "Confirm administrative action."),
          before_snapshot:
            (cmd.payload.before_snapshot as Record<string, unknown> | null) ?? null,
          after_payload: (cmd.payload.after_payload as Record<string, unknown>) ?? {},
          expires_at: String(cmd.payload.expires_at ?? ""),
        });
        handlers.setStatusMessage("Confirmation required before committing.");
      }
      break;
    }
    default:
      break;
  }
}
