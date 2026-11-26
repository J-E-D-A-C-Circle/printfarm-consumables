export const SERVICE_TYPES = [
  "Regular",
  "Premium",
  "Prestige",
  "Ultra Center",
  "Mobile Service",
  "Replacement",
  "International",
  "Other",
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

const STATION_ALIAS_MAP: Record<string, string> = {
  "accra": "Narhman-Accra",
  "accra(37)": "Narhman-Accra",
  "accra (37)": "Narhman-Accra",
  "accra 37": "Narhman-Accra",
  "narhman": "Narhman-Accra",
  "narhman-accra": "Narhman-Accra",
  "narhman accra": "Narhman-Accra",
  "37": "Narhman-Accra",
  "accra mobile ervices": "Mobile Service",
  "mobile service manifest": "Mobile Service",
  "adentan": "Adenta",
  "adenta": "Adenta",
  "ashiaman": "Ashaiman",
  "ashaiman": "Ashaiman",
  "asuogyman": "Asuogyaman",
  "cape cast": "Cape Coast",
  "cape coast": "Cape Coast",
  "cape coast mobile service": "Cape Coast",
  "dunkwa": "Dunkwa-On-Offin",
  "dunkwa-on-offin": "Dunkwa-On-Offin",
  "dunkwa on offin": "Dunkwa-On-Offin",
  "headquaters": "Headquarters",
  "headquatters": "Headquarters",
  "dvla headquaters": "Headquarters",
  "dvla headquatters": "Headquarters",
  "dvla headquarters": "Headquarters",
  "dvla premium center": "Headquarters",
  "head office": "Headquarters",
  "headquarters": "Headquarters",
  "hq": "Headquarters",
  "hoehoe": "Hohoe",
  "hohoe": "Hohoe",
  "kasoe": "Kasoa",
  "kasoa": "Kasoa",
  "kintapo": "Kintampo",
  "kintampo": "Kintampo",
  "kumasi": "Kumasi",
  "norht dayi": "North Dayi",
  "north dayi": "North Dayi",
  "sefwi": "Sefwi Wiawso",
  "sefwi wawso": "Sefwi Wiawso",
  "sewhi wiawso": "Sefwi Wiawso",
  "sefwi wiawso": "Sefwi Wiawso",
  "tacos jp": "JP Tacos",
  "jp tacos": "JP Tacos",
  "buem-jasikan": "Buem - Jasikan",
  "buem - jasikan": "Buem - Jasikan",
  "jasikan": "Buem - Jasikan",
  "mampong": "Mampong Ashanti",
  "mampong ashanti": "Mampong Ashanti",
  "agona": "Agona Ashanti",
  "agona *": "Agona Ashanti",
  "agona ashanti": "Agona Ashanti",
  "akim": "Akim Oda",
  "midcity": "Mid City",
  "mid-city": "Mid City",
  "mid- city": "Mid City",
  "mid city": "Mid City",
  "ctr rcc": "RCC",
  "dvla premium center rcc": "RCC",
  "dvla premuim center rcc": "RCC",
  "premium center rcc (tema)": "RCC",
  "rcc premium center": "RCC",
  "danso": "Dansoman",
  "dansoman ultra centre": "Dansoman",
  "abuakwa ultra": "Abuakwa",
  "abuakwa ultra centre": "Abuakwa",
  "dvla premium center spintex": "Spintex",
  "spintex premium center": "Spintex",
  "dvla premium center(akwatia)": "Akwatia",
  "bekwai mobile service": "Bekwai",
  "offinso mobile": "Offinso",
  "takoradi m. service": "Takoradi",
  "tema mobile service": "Tema",
  "weija mobile service": "Weija",
  "wineba": "Winneba",
  "bolga": "Bolgatanga",
  "bolgatanga": "Bolgatanga",
  "koforidua": "Koforidua",
  "takoradi": "Takoradi",
  "tamale": "Tamale",
  "sunyani": "Sunyani",
  "tema": "Tema",
  "spintex": "Spintex",
  "weija": "Weija",
  "obuasi": "Obuasi",
  "tarkwa": "Tarkwa",
  "ho": "Ho",
  "wa": "Wa",
  "mobile service": "Mobile Service",
  "nkawkaw": "Nkawkaw",
  "akim oda": "Akim Oda",
  "winneba": "Winneba",
  "techiman": "Techiman",
  "bekwai": "Bekwai",
  "goaso": "Goaso",
  "offinso": "Offinso",
  "wenchi": "Wenchi",
  "axim": "Axim",
  "effiduase": "Effiduase",
  "kumawu": "Kumawu",
  "akatsi": "Akatsi",
  "denu": "Denu",
  "bole": "Bole",
  "dormaa": "Dormaa",
  "bechem": "Bechem",
  "akwatia": "Akwatia",
  "bonwire": "Bonwire",
  "adum": "Adum",
  "asamankese": "Asamankese",
  "abuakwa": "Abuakwa",
  "dansoman": "Dansoman",
  "anyaa": "Anyaa",
  "nsawam": "Nsawam",
  "rcc": "RCC",
  "tert drive": "Tert Drive",
  "navrongo": "Navrongo",
  "nalerigu": "Nalerigu",
  "nkoranza": "Nkoranza",
  "atebubu": "Atebubu",
  "kyebi": "Kyebi",
  "tumu": "Tumu",
  "salaga": "Salaga",
  "twifo praso": "Twifo Praso",
  "jomoro": "Jomoro",
  "asuogyaman": "Asuogyaman",
  "yendi": "Yendi",
  "bantama": "Bantama",
  "teshie": "Teshie",
  "dome": "Dome",
};

export const CANONICAL_STATIONS = Array.from(new Set(Object.values(STATION_ALIAS_MAP))).sort();

const OFFICER_ALIAS_MAP: Record<string, string> = {
  "alfred owusu": "Alfred Owusu",
  "bright gyabaah": "Bright Gyabaah",
  "bright gyabach": "Bright Gyabaah",
  "brightgyabaah": "Bright Gyabaah",
  "george adjei tetteh": "George Adjei Tetteh",
  "isaac adjetey sowah": "Isaac Adjetey Sowah",
  "isaac adjetey sower": "Isaac Adjetey Sowah",
  "issac adjetey sowah": "Isaac Adjetey Sowah",
  "nana k. gyampong": "Nana Kwame Gyapong",
  "nana kwame": "Nana Kwame Gyapong",
  "nana kwame gyapong": "Nana Kwame Gyapong",
  "nana. k.gyapong": "Nana Kwame Gyapong",
  "nana k. gyapong": "Nana Kwame Gyapong",
  "thomas manu gyan": "Thomas Manu Gyan",
  "thomas menu gyan": "Thomas Manu Gyan",
  "thomas manu": "Thomas Manu Owusu",
  "thomas manu owusu": "Thomas Manu Owusu",
  "thomas owusu": "Thomas Manu Owusu",
  "thomas owusu manu": "Thomas Manu Owusu",
};

export const CANONICAL_OFFICERS = Array.from(new Set(Object.values(OFFICER_ALIAS_MAP))).sort();

export function normalizeOfficerName(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Unassigned";
  const key = cleaned.toLowerCase();
  if (key === "unassigned" || key === "none" || key === "null" || key === "-") return "Unassigned";
  if (OFFICER_ALIAS_MAP[key]) return OFFICER_ALIAS_MAP[key];
  // Title case fallback
  return cleaned
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function normalizeStationName(raw: unknown): string {
  const cleaned = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  const key = cleaned.toLowerCase();
  if (STATION_ALIAS_MAP[key]) return STATION_ALIAS_MAP[key];
  // Check without parenthetical suffix like "Accra (37)" or trailing punctuation
  const stripped = key.replace(/\s*\([^)]*\)\s*/g, "").trim();
  if (STATION_ALIAS_MAP[stripped]) return STATION_ALIAS_MAP[stripped];
  // Title case fallback
  return cleaned
    .split(" ")
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export function normalizeServiceType(raw: unknown): string {
  const cleaned = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Regular";
  const lower = cleaned.toLowerCase();
  if (lower.includes("prem") || lower.includes("prrem")) return "Premium";
  if (lower.includes("prest")) return "Prestige";
  if (lower.includes("reg") || lower.includes("ragular")) return "Regular";
  if (lower.includes("ultra")) return "Ultra Center";
  if (lower.includes("mobile")) return "Mobile Service";
  if (lower.includes("replace")) return "Replacement";
  if (lower.includes("inter")) return "International";
  return cleaned;
}

export function parseCardCount(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const str = String(raw ?? "").trim();
  if (!str) return 0;
  const lower = str.toLowerCase();
  if (lower === "null" || lower === "nul" || lower === "nil" || lower === "none" || lower === "no data" || lower === "nc" || lower === "-" || lower === "n/a") {
    return 0;
  }
  // Handle expressions like "633+1"
  if (/^\d+\s*\+\s*\d+$/.test(str)) {
    const parts = str.split("+").map((p) => parseInt(p.trim(), 10));
    return parts.reduce((acc, n) => acc + (Number.isFinite(n) ? n : 0), 0);
  }
  // Handle "1236/1237" or "1,236"
  const match = str.replace(/,/g, "").match(/\d+/);
  if (!match) return 0;
  const parsed = parseInt(match[0], 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function excelSerialToIsoDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 30000 && raw < 70000) {
    // Excel serial date (days since 1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const str = String(raw).trim();
  if (!str) return null;
  // Already ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmy = str.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (dmy) {
    let day = parseInt(dmy[1], 10);
    let month = parseInt(dmy[2], 10);
    let year = parseInt(dmy[3], 10);
    if (year < 100) year += 2000;
    if (month > 12 && day <= 12) {
      [day, month] = [month, day];
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2015 && year <= 2035) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  // Try native Date parse for strings like "13 March 2025"
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 2015 && parsed.getFullYear() <= 2035) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export function extractLatestDateFromRange(rangeStr: string | null | undefined): string | null {
  if (!rangeStr) return null;
  const matches = rangeStr.match(/\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}/g);
  if (!matches || matches.length === 0) return null;
  const last = matches[matches.length - 1];
  return excelSerialToIsoDate(last);
}
