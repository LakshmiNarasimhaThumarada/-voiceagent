export function formatDate(isoDate: string | null): string {
  if (!isoDate) return "Not specified";
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function daysUntil(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00Z`).getTime();
  if (Number.isNaN(target)) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.ceil((target - todayUtc) / (1000 * 60 * 60 * 24));
}

export function formatDeadlineLabel(isoDate: string | null): {
  text: string;
  urgent: boolean;
} {
  const days = daysUntil(isoDate);
  if (days === null) return { text: "Open until filled", urgent: false };
  if (days < 0) return { text: "Closed", urgent: false };
  if (days === 0) return { text: "Closes today", urgent: true };
  if (days === 1) return { text: "Closes tomorrow", urgent: true };
  if (days <= 7) return { text: `Closes in ${days} days`, urgent: true };
  return { text: `Last date: ${formatDate(isoDate)}`, urgent: false };
}

export function formatExperience(minYears: number, maxYears: number | null): string {
  if (minYears === 0 && (maxYears === null || maxYears <= 1)) {
    return maxYears === 1 ? "Freshers (0–1 yr)" : "Freshers";
  }
  if (maxYears === null) return `${minYears}+ years`;
  return `${minYears}–${maxYears} years`;
}

export function formatEmploymentType(type: string): string {
  switch (type) {
    case "full_time":
      return "Full Time";
    case "part_time":
      return "Part Time";
    case "contract":
      return "Contract";
    case "internship":
      return "Internship";
    case "apprenticeship":
      return "Apprenticeship";
    default:
      return type;
  }
}

export function formatWorkMode(mode: string): string {
  switch (mode) {
    case "remote":
      return "Remote";
    case "hybrid":
      return "Hybrid";
    case "onsite":
      return "On-site";
    default:
      return mode;
  }
}
