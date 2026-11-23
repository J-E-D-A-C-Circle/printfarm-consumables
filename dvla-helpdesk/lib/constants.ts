export const TICKET_CATEGORIES = [
  "Card Printer",
  "Hardware / PC",
  "Network & Internet",
  "Biometric / Camera",
  "Software / Portal",
  "Account & Access",
  "Other",
] as const;

export const TICKET_PRIORITIES = ["Critical", "High", "Medium", "Low"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = [
  "Open",
  "In Progress",
  "Pending User",
  "Resolved",
  "Closed",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const SLA_HOURS: Record<TicketPriority, number> = {
  Critical: 4,
  High: 8,
  Medium: 24,
  Low: 72,
};

export interface IssuePreset {
  id: string;
  label: string;
  shortDesc: string;
  category: (typeof TICKET_CATEGORIES)[number];
  priority: TicketPriority;
  suggestedTitle: string;
}

export const DVLA_ISSUE_PRESETS: IssuePreset[] = [
  {
    id: "card-printer",
    label: "Card Printer Fault",
    shortDesc: "MCC660 jam, ribbon error, or print quality",
    category: "Card Printer",
    priority: "High",
    suggestedTitle: "Card printer fault / ribbon jam",
  },
  {
    id: "network",
    label: "Network / VPN Down",
    shortDesc: "No internet, slow link, or VPN disconnect",
    category: "Network & Internet",
    priority: "Critical",
    suggestedTitle: "Station network / VPN connectivity issue",
  },
  {
    id: "biometric",
    label: "Biometric / Camera",
    shortDesc: "Fingerprint scanner, signature pad, or webcam",
    category: "Biometric / Camera",
    priority: "High",
    suggestedTitle: "Biometric scanner / camera not responding",
  },
  {
    id: "hardware",
    label: "PC / Monitor / UPS",
    shortDesc: "Workstation won't boot, blue screen, or mouse/KB",
    category: "Hardware / PC",
    priority: "Medium",
    suggestedTitle: "Workstation / hardware malfunction",
  },
  {
    id: "access",
    label: "Password / Account",
    shortDesc: "Locked account, password reset, or new access",
    category: "Account & Access",
    priority: "Medium",
    suggestedTitle: "Password reset / portal account access",
  },
  {
    id: "software",
    label: "Software / Portal",
    shortDesc: "Licensing app crash, browser error, or slow app",
    category: "Software / Portal",
    priority: "Medium",
    suggestedTitle: "Software / licensing application error",
  },
];

export const CANNED_REPLIES: Array<{ label: string; text: string }> = [
  {
    label: "Technician Dispatched",
    text: "An IT technician has been assigned and is heading to your station/desk to inspect the issue.",
  },
  {
    label: "Restart Printer / PC",
    text: "Please power off the device for 30 seconds, check the cable connections, and turn it back on. Let us know if the error clears.",
  },
  {
    label: "Need More Info",
    text: "Could you please share the exact error message or attach a photo of the screen so we can diagnose faster?",
  },
  {
    label: "VPN / Network Restored",
    text: "Network connectivity has been restored on our end. Please refresh your workstation and confirm you can reconnect.",
  },
  {
    label: "Password Reset Done",
    text: "Your password has been reset. Please sign in with the temporary credentials shared with you and update your password immediately.",
  },
  {
    label: "Resolved — Confirm",
    text: "This issue has been resolved and tested. Please confirm on your end and rate your support experience.",
  },
];

export function computeSlaDueAt(priority: TicketPriority, from = new Date()): string {
  const hours = SLA_HOURS[priority] ?? 24;
  const due = new Date(from.getTime() + hours * 60 * 60 * 1000);
  return due.toISOString().slice(0, 19).replace("T", " ");
}

export const DVLA_STATIONS = [
  { code: "HQ-37", name: "Headquarters (Cantonments / 37)", region: "Greater Accra" },
  { code: "GAR-WJA", name: "Weija Office", region: "Greater Accra" },
  { code: "GAR-TMA", name: "Tema Office", region: "Greater Accra" },
  { code: "GAR-AAR", name: "Accra Prestige (Airport)", region: "Greater Accra" },
  { code: "ASH-KUM", name: "Kumasi Regional Office", region: "Ashanti" },
  { code: "WES-TKD", name: "Takoradi Regional Office", region: "Western" },
  { code: "NOR-TAM", name: "Tamale Regional Office", region: "Northern" },
  { code: "CEN-CPC", name: "Cape Coast Regional Office", region: "Central" },
  { code: "EAS-KFD", name: "Koforidua Regional Office", region: "Eastern" },
  { code: "VOL-HO", name: "Ho Regional Office", region: "Volta" },
  { code: "BON-SUN", name: "Sunyani Regional Office", region: "Bono" },
  { code: "UER-BOL", name: "Bolgatanga Regional Office", region: "Upper East" },
  { code: "UWR-WA", name: "Wa Regional Office", region: "Upper West" },
  { code: "ASH-OBU", name: "Obuasi Office", region: "Ashanti" },
  { code: "WES-TRK", name: "Tarkwa Office", region: "Western" },
];
