import * as XLSX from "xlsx-js-style";

export interface ParsedHardwareRow {
  rowNumber: number;
  purchase_id: string | null;
  station_name: string;
  station_type: "Head Office" | "Regional Office" | "District Station" | "Ultra Station";
  department: string | null;
  category: string;
  item_name: string;
  specification: string | null;
  serial_number: string | null;
  machine_name: string | null;
  quantity_purchased: number;
  quantity_distributed: number;
  quantity_remaining: number;
  unit: string;
  supplier_name: string | null;
  purchase_date: string | null;
  received_by: string | null;
  assigned_to: string | null;
  status: "Active" | "In Store" | "Reserved" | "Faulty" | "Replaced" | "Reassigned";
  comments: string | null;
}

export interface ParseWorkbookResult {
  format: "station_blocks" | "flat_table";
  sheetName: string;
  stationsDetected: string[];
  rows: ParsedHardwareRow[];
  skippedRows: number;
}

const PLACEHOLDER_VALUES = new Set([
  "",
  "n/a",
  "na",
  "null",
  "none",
  "nil",
  "-",
  "--",
  "*",
  "**",
  "***",
  "#name?",
  "#ref!",
  "#value!",
  "tbd",
  "unknown",
]);

const STATION_ALIASES: Record<string, string> = {
  "adenta": "Adenta",
  "bole": "Bole",
  "head office": "Head Office",
  "hq": "Head Office",
  "dormaa": "Dormaa",
  "takoradi office": "Takoradi Office",
  "takoradi": "Takoradi Office",
  "bechem office": "Bechem Office",
  "bechem": "Bechem Office",
  "akwatia office": "Akwatia Office",
  "akwatia": "Akwatia Office",
  "tamale office": "Tamale Office",
  "tamale": "Tamale Office",
  "agona office": "Agona",
  "agona": "Agona",
  "tert drive": "Tert Drive",
  "kumasi": "Kumasi",
  "tema": "Tema",
  "weija": "Weija",
  "asamankese": "Asamankese",
  "abuakwa-ultra": "Abuakwa - Ultra",
  "abuakwa - ultra": "Abuakwa - Ultra",
  "north dai": "North Dai - Ultra",
  "north dayi": "North Dai - Ultra",
  "ultra- ejisu": "Ejisu - Ultra",
  "ultra - ejisu": "Ejisu - Ultra",
  "ejisu - ultra": "Ejisu - Ultra",
  "kasoa": "Kasoa",
  "ultra - jasikan": "Jasikan - Ultra",
  "jasikan - ultra": "Jasikan - Ultra",
  "denu": "Denu",
  "ultra - enchi (westher-north)": "Enchi (Western North) - Ultra",
  "ultra - enchi (western-north)": "Enchi (Western North) - Ultra",
  "enchi (western north) - ultra": "Enchi (Western North) - Ultra",
  "techiman": "Techiman",
  "ultra - anyaa (ablekuma)": "Anyaa (Ablekuma) - Ultra",
  "anyaa (ablekuma) - ultra": "Anyaa (Ablekuma) - Ultra",
  "ultra - adum": "Adum - Ultra",
  "adum - ultra": "Adum - Ultra",
  "ultra - nsawam": "Nsawam - Ultra",
  "nsawam - ultra": "Nsawam - Ultra",
  "ultra - korkor--vic (bodjwase)": "Korkor-Vic (Bodjwase) - Ultra",
  "korkor-vic (bodjwase) - ultra": "Korkor-Vic (Bodjwase) - Ultra",
  "ultra - teshie": "Teshie - Ultra",
  "teshie - ultra": "Teshie - Ultra",
  "ultra - asanko (asankragua)": "Asanko (Asankragua) - Ultra",
  "asanko (asankragua) - ultra": "Asanko (Asankragua) - Ultra",
  "ultra - ashaiman": "Ashaiman - Ultra",
  "ashaiman - ultra": "Ashaiman - Ultra",
  "offinso station": "Offinso Station",
  "offinso": "Offinso Station",
  "hohoe station": "Hohoe Station",
  "hohoe": "Hohoe Station",
  "ho station": "Ho Station",
  "ho": "Ho Station",
  "wa station": "Wa Station",
  "wa": "Wa Station",
  "konongo - ultra": "Konongo - Ultra",
  "amrahia - ultra": "Amrahia - Ultra",
  "dome - ultra": "Dome - Ultra",
  "atebubu - ultra": "Atebubu - Ultra",
  "asuogyaman - ultra": "Asuogyaman - Ultra",
  "nkoranza - ultra": "Nkoranza - Ultra",
  "kyebi - ultra": "Kyebi - Ultra",
  "twifo praso- ultra": "Twifo Praso - Ultra",
  "twifo praso - ultra": "Twifo Praso - Ultra",
  "kwabenya- ultra": "Kwabenya - Ultra",
  "kwabenya - ultra": "Kwabenya - Ultra",
  "tema port": "Tema Port",
  "krono kumasi - ultra": "Krono Kumasi - Ultra",
  "tema ultra": "Tema - Ultra",
  "tema - ultra": "Tema - Ultra",
  "dunkwa dvla": "Dunkwa DVLA",
  "kwashieman dvla ultra": "Kwashieman - Ultra",
  "kwashieman - ultra": "Kwashieman - Ultra",
  "accra office": "Accra Office",
  "sefwi wiaso": "Sefwi Wiaso",
  "akatse": "Akatse",
  "kete": "Kete",
  "ada": "Ada",
  "mampong": "Mampong",
  "tarkwa": "Tarkwa",
  "central store": "Central Store",
};

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\bDvla\b/g, "DVLA");
}

export function normalizeStationName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Central Store";
  const key = cleaned.toLowerCase();
  if (STATION_ALIASES[key]) return STATION_ALIASES[key];

  // Normalize "ULTRA - NAME" or "NAME-ULTRA" into "Name - Ultra"
  const ultraPrefix = cleaned.match(/^ultra\s*[-–:]\s*(.+)$/i);
  if (ultraPrefix) {
    return `${toTitleCase(ultraPrefix[1].trim())} - Ultra`;
  }
  const ultraSuffix = cleaned.match(/^(.+?)\s*[-–]?\s*ultra$/i);
  if (ultraSuffix) {
    return `${toTitleCase(ultraSuffix[1].trim())} - Ultra`;
  }

  return toTitleCase(cleaned);
}

export function inferStationType(
  stationName: string
): "Head Office" | "Regional Office" | "District Station" | "Ultra Station" {
  const lower = stationName.toLowerCase();
  if (lower.includes("head office")) return "Head Office";
  if (lower.includes("ultra")) return "Ultra Station";
  if (
    lower.includes("office") ||
    lower.includes("tema port") ||
    lower.includes("regional")
  ) {
    return "Regional Office";
  }
  return "District Station";
}

function cleanText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/\s+/g, " ").trim();
  if (!s) return null;
  if (PLACEHOLDER_VALUES.has(s.toLowerCase())) return null;
  return s;
}

export function cleanSerialNumber(val: unknown): string | null {
  const s = cleanText(val);
  if (!s) return null;
  // Reject obvious partial/placeholder serials like "8CC", "YXO", pure punctuation
  if (s.length < 4) return null;
  if (/^[\W_]+$/.test(s)) return null;
  return s;
}

export function cleanMachineName(val: unknown): string | null {
  const s = cleanText(val);
  if (!s) return null;
  // Reject pure small numbers (e.g. "7", "8", "9"), "###NO NAME", or stray punctuation
  if (/^\d{1,3}$/.test(s)) return null;
  if (/^#+.*no\s*name/i.test(s)) return null;
  if (/^[\W_]+$/.test(s)) return null;

  // Normalize common DVLA typos & casing
  let cleaned = s
    .replace(/^wks_ws(\d+)/i, "WKS-WS$1")
    .replace(/^(prt-\d+)_\s+(dvla)$/i, "$1_$2");
  if (/^(wks-ws|laptop-|prt-|ups-|fcs-)\d+/i.test(cleaned)) {
    cleaned = cleaned.toUpperCase();
  }
  return cleaned;
}

export function parseFlexibleDate(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;

  // Excel numeric serial date (e.g. 45764 -> 2025-04-17)
  if (typeof val === "number" && Number.isFinite(val)) {
    if (val < 36526 || val > 73050) return null; // Restrict to 2000–2099
    const epoch = Date.UTC(1899, 11, 30);
    const d = new Date(epoch + Math.round(val) * 86400000);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 10);
  }

  const raw = String(val).trim();
  if (!raw || raw.length < 6) return null;

  // Numeric string representing Excel serial
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    return parseFlexibleDate(Number(raw));
  }

  // ISO YYYY-MM-DD or typo YYYY-DD-MM (e.g. 2025-28-04)
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    let month = Number(iso[2]);
    let day = Number(iso[3]);
    if (year < 2000 || year > 2099) return null;
    if (month > 12 && day <= 12) {
      [month, day] = [day, month];
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // DD/MM/YY or DD/MM/YYYY or DD-MM-YYYY
  const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmy) {
    let day = Number(dmy[1]);
    let month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (year < 2000 || year > 2099) return null;
    if (month > 12 && day <= 12) {
      [month, day] = [day, month];
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // Text dates like "7th jan,2026" or "15 Feb 2025"
  const cleanedText = raw
    .replace(/(\d+)(st|nd|rd|th)\b/gi, "$1")
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const parsed = new Date(cleanedText);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    if (y >= 2000 && y <= 2099) {
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }

  return null;
}

export function inferCategory(
  itemName: string,
  specification: string | null,
  machineName?: string | null
): string {
  const mn = (machineName || "").trim().toLowerCase();
  if (/^laptop[\s_-]?\d+/i.test(mn)) return "Laptop";
  if (/^prt[\s_-]?\d+/i.test(mn)) return "Printer";
  if (/^ups[\s_-]?\d+/i.test(mn)) return "UPS & Power";
  if (/^fcs[\s_-]?\d+/i.test(mn)) return "Scanner";
  if (/^(dlog|sig|signotec)/i.test(mn)) return "Biometric & Capture";
  if (/^trip\d+/i.test(mn)) return "Camera & Tripod";

  const hay = `${itemName} ${specification || ""}`.toLowerCase();

  if (/\b(laptops?|elitebook|probook|thinkpad|thinkbook|yoga|pavill?ion|convertible|macbook|notebook|latitude)\b/.test(hay)) {
    return "Laptop";
  }
  if (/\b(aio|all[-\s]?in[-\s]?one|desktop|workstation|system unit|monitor|hp proone|optiplex|pc)\b/.test(hay)) {
    return "Desktop / AIO";
  }
  if (/\b(printer|laserjet|inkjet|epson|zebra|evolis|fargo|card printer|toner)\b/.test(hay)) {
    return "Printer";
  }
  if (/\b(scanner|scanjet|doc\s?scanner|barcode)\b/.test(hay)) {
    return "Scanner";
  }
  if (/\b(dermalog|futronic|signotec|signature|biometric|fingerprint|iris|pad|capture)\b/.test(hay)) {
    return "Biometric & Capture";
  }
  if (/\b(camera|webcam|tripod|canon|nikon|logitech|backdrop)\b/.test(hay)) {
    return "Camera & Tripod";
  }
  if (/\b(ups|inverter|power|stabilizer|apc|surge|battery|extension)\b/.test(hay)) {
    return "UPS & Power";
  }
  if (/\b(router|switch|modem|starlink|mikrotik|cisco|ubiquiti|access point|wifi|wi-fi|patch panel|rack|network|lan|tp[\s_-]?link|turbonet|broadband|antenna)\b/.test(hay)) {
    return "Networking";
  }
  if (/\b(cable|hdmi|vga|usb|hub|mouse|keyboard|adapter|dongle|flash|drive|ssd|hdd|ram|headset|speaker)\b/.test(hay)) {
    return "Cables & Accessories";
  }
  return "Desktop / AIO";
}

export function inferDepartment(
  specification: string | null,
  comments: string | null,
  receivedBy: string | null
): string | null {
  const hay = `${specification || ""} ${comments || ""} ${receivedBy || ""}`.toLowerCase();
  if (!hay.trim()) return null;

  if (/\b(it\s*dept|it\s*&|information\s*tech|systems|helpdesk|network\s*unit)\b/.test(hay)) {
    return "IT & Systems";
  }
  if (/\b(human\s*resource|director\s*hr|\bhr\b|hr\s*office)\b/.test(hay)) {
    return "Human Resources";
  }
  if (/\b(finance|accounts|accounting|audit\s*&\s*accounts)\b/.test(hay)) {
    return "Finance & Accounts";
  }
  if (/\b(internal\s*audit|\baudit\b)\b/.test(hay)) {
    return "Internal Audit";
  }
  if (/\b(procurement|stores)\b/.test(hay)) {
    return "Procurement & Stores";
  }
  if (/\b(public\s*relations|\bpr\b\s*-|\bpr\s+office)\b/.test(hay)) {
    return "Public Relations";
  }
  if (/\b(legal)\b/.test(hay)) {
    return "Legal";
  }
  if (/\b(administration|\badmin\b)\b/.test(hay)) {
    return "Administration";
  }
  if (/\b(compliance|enforcement)\b/.test(hay)) {
    return "Compliance & Enforcement";
  }
  if (/\b(driver\s*licen|licensing|\bdl\b)\b/.test(hay)) {
    return "Driver Licensing";
  }
  if (/\b(vehicle\s*inspection|registration|\bvir\b)\b/.test(hay)) {
    return "Vehicle Inspection & Registration";
  }
  if (/\b(card\s*production|print\s*farm)\b/.test(hay)) {
    return "Card Production";
  }
  if (/\b(operations|\bpme\b|\brbdi\b)\b/.test(hay)) {
    return "Operations";
  }
  return null;
}

function parsePositiveInt(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  const s = String(val ?? "").replace(/[^\d.-]/g, "").trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : fallback;
}

function isHeaderRow(row: unknown[]): boolean {
  const joined = row
    .slice(0, 8)
    .map((v) => String(v ?? "").trim().toLowerCase())
    .join("|");
  return (
    (joined.includes("item name") || joined.includes("item description")) &&
    (joined.includes("serial") || joined.includes("purchase id") || joined.includes("machine"))
  );
}

function isLikelyMachineName(val: string): boolean {
  return /^(wks|laptop|pc|srv|prn)[-_]/i.test(val.trim());
}

export function parseHardwareWorkbook(buffer: ArrayBuffer | Uint8Array): ParseWorkbookResult {
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName =
    wb.SheetNames.find((n) => /inward|purchase|hardware|inventory|distribution/i.test(n)) ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
  const merges = ws["!merges"] || [];

  // Build expanded grid and track vertical merge spans per cell
  const grid: unknown[][] = rawRows.map((r) => [...r]);
  const verticalMergeSpan = new Map<string, number>(); // "r:c" -> rowSpan

  for (const m of merges) {
    const val = grid[m.s.r]?.[m.s.c];
    const rowSpan = m.e.r - m.s.r + 1;
    for (let r = m.s.r; r <= m.e.r; r++) {
      if (!grid[r]) grid[r] = [];
      for (let c = m.s.c; c <= m.e.c; c++) {
        if (r !== m.s.r || c !== m.s.c) {
          grid[r][c] = val;
        }
        if (rowSpan > 1) {
          verticalMergeSpan.set(`${r}:${c}`, rowSpan);
        }
      }
    }
  }

  // Detect whether this is a multi-station block sheet (like Inward Purchases Log)
  let headerCount = 0;
  let bannerCount = 0;
  for (let i = 0; i < grid.length; i++) {
    const r = grid[i] || [];
    if (isHeaderRow(r)) {
      headerCount++;
      continue;
    }
    const nonEmpty = r
      .map((v, idx) => ({ idx, v: String(v ?? "").trim() }))
      .filter((x) => x.v !== "");
    if (
      nonEmpty.length === 1 &&
      nonEmpty[0].idx >= 2 &&
      nonEmpty[0].idx <= 6 &&
      !isLikelyMachineName(nonEmpty[0].v) &&
      !PLACEHOLDER_VALUES.has(nonEmpty[0].v.toLowerCase())
    ) {
      bannerCount++;
    }
  }

  const isStationBlockSheet = bannerCount >= 2 || headerCount >= 2;

  if (isStationBlockSheet) {
    return parseStationBlockGrid(grid, verticalMergeSpan, sheetName);
  }

  return parseFlatSheet(ws, sheetName);
}

function parseStationBlockGrid(
  grid: unknown[][],
  verticalMergeSpan: Map<string, number>,
  sheetName: string
): ParseWorkbookResult {
  let currentStation = "Central Store";
  let colMap = {
    purchase_id: 0,
    item_name: 1,
    specification: 2,
    serial_number: 3,
    machine_name: 4,
    qty_purchased: 5,
    qty_distributed: 6,
    qty_remaining: 7,
    supplier_name: 8,
    purchase_date: 9,
    received_by: 10,
    comments: 11,
    category: -1,
    department: -1,
    assigned_to: -1,
    status: -1,
  };

  const rows: ParsedHardwareRow[] = [];
  const stationsSet = new Set<string>();
  let skippedRows = 0;

  for (let i = 0; i < grid.length; i++) {
    const r = grid[i] || [];
    const nonEmpty = r
      .map((v, idx) => ({ idx, v: String(v ?? "").trim() }))
      .filter((x) => x.v !== "");

    if (nonEmpty.length === 0) continue;

    // Header row inside a station block
    if (isHeaderRow(r)) {
      const findCol = (preds: ((h: string) => boolean)[], fallback: number) => {
        for (let c = 0; c < r.length; c++) {
          const h = String(r[c] ?? "").trim().toLowerCase();
          if (preds.some((p) => p(h))) return c;
        }
        return fallback;
      };
      const itemCol = findCol([(h) => h === "item name" || h.startsWith("item name")], 1);
      // Note: some blocks in the Excel have "Item Name" repeated in col 2 instead of "Item Description/Specification"
      let specCol = findCol(
        [(h) => h.includes("description") || h.includes("specification") || h.includes("spec")],
        itemCol + 1
      );
      if (specCol === itemCol) specCol = itemCol + 1;

      colMap = {
        purchase_id: findCol([(h) => h.includes("purchase id") || h === "item id"], 0),
        item_name: itemCol,
        specification: specCol,
        serial_number: findCol([(h) => h.includes("serial")], 3),
        machine_name: findCol([(h) => h.includes("machine") || h.includes("hostname")], 4),
        qty_purchased: findCol([(h) => h.includes("purchased") || h === "qty"], 5),
        qty_distributed: findCol([(h) => h.includes("distributed")], 6),
        qty_remaining: findCol([(h) => h.includes("remaining")], 7),
        supplier_name: findCol([(h) => h.includes("supplier") || h.includes("vendor")], 8),
        purchase_date: findCol([(h) => h.includes("date")], 9),
        received_by: findCol([(h) => h.includes("received")], 10),
        comments: findCol([(h) => h.includes("comment") || h.includes("remark") || h.includes("note")], 11),
        category: findCol([(h) => h.includes("category")], -1),
        department: findCol([(h) => h.includes("department") || h === "dept"], -1),
        assigned_to: findCol([(h) => h.includes("assigned") || h.includes("custodian")], -1),
        status: findCol([(h) => h === "status"], -1),
      };
      continue;
    }

    // Station banner row (single cell in cols 2..6, not a machine name)
    if (
      nonEmpty.length === 1 &&
      nonEmpty[0].idx >= 2 &&
      nonEmpty[0].idx <= 6 &&
      !isLikelyMachineName(nonEmpty[0].v) &&
      !PLACEHOLDER_VALUES.has(nonEmpty[0].v.toLowerCase())
    ) {
      currentStation = normalizeStationName(nonEmpty[0].v);
      stationsSet.add(currentStation);
      continue;
    }

    const itemName = cleanText(r[colMap.item_name]);
    const serialNumber = cleanSerialNumber(r[colMap.serial_number]);
    const machineName = cleanMachineName(r[colMap.machine_name]);
    const specification = cleanText(r[colMap.specification]);

    // Skip rows with no item name and no serial/machine
    if (!itemName && !serialNumber && !machineName) {
      skippedRows++;
      continue;
    }

    const finalItemName = itemName || specification || "Hardware Unit";
    const purchaseId = cleanText(r[colMap.purchase_id]);
    const supplierName = cleanText(r[colMap.supplier_name]);
    const purchaseDate = parseFlexibleDate(r[colMap.purchase_date]);
    const receivedBy = cleanText(r[colMap.received_by]);
    const comments = cleanText(r[colMap.comments]);
    const explicitCategory = colMap.category >= 0 ? cleanText(r[colMap.category]) : null;
    const explicitDept = colMap.department >= 0 ? cleanText(r[colMap.department]) : null;
    const assignedTo = colMap.assigned_to >= 0 ? cleanText(r[colMap.assigned_to]) : null;

    // Smart quantity handling for merged serialized rows
    const qtyPurchasedMerged = (verticalMergeSpan.get(`${i}:${colMap.qty_purchased}`) || 1) > 1;
    let qtyPurchased = parsePositiveInt(r[colMap.qty_purchased], 1);
    let qtyDistributed = parsePositiveInt(r[colMap.qty_distributed], 0);
    let qtyRemaining = parsePositiveInt(r[colMap.qty_remaining], 0);

    const isIndividualSerialized = Boolean(serialNumber || machineName);
    if (isIndividualSerialized && (qtyPurchasedMerged || qtyPurchased > 1)) {
      qtyPurchased = 1;
      qtyDistributed = currentStation === "Central Store" ? 0 : 1;
      qtyRemaining = currentStation === "Central Store" ? 1 : 0;
    } else {
      if (qtyPurchased <= 0) qtyPurchased = 1;
      if (qtyDistributed === 0 && qtyRemaining === 0) {
        qtyDistributed = currentStation === "Central Store" ? 0 : qtyPurchased;
        qtyRemaining = currentStation === "Central Store" ? qtyPurchased : 0;
      } else if (qtyRemaining === 0 && qtyPurchased >= qtyDistributed) {
        qtyRemaining = qtyPurchased - qtyDistributed;
      }
    }

    const stationType = inferStationType(currentStation);
    stationsSet.add(currentStation);

    let status: ParsedHardwareRow["status"] =
      currentStation === "Central Store" ? "In Store" : "Active";
    if (comments && /\b(faulty|broken|damaged|spoilt|not working)\b/i.test(comments)) {
      status = "Faulty";
    } else if (comments && /\b(replaced)\b/i.test(comments)) {
      status = "Replaced";
    }

    rows.push({
      rowNumber: i + 1,
      purchase_id: purchaseId,
      station_name: currentStation,
      station_type: stationType,
      department: explicitDept || inferDepartment(specification, comments, receivedBy),
      category: explicitCategory || inferCategory(finalItemName, specification, machineName),
      item_name: finalItemName,
      specification,
      serial_number: serialNumber,
      machine_name: machineName,
      quantity_purchased: qtyPurchased,
      quantity_distributed: qtyDistributed,
      quantity_remaining: qtyRemaining,
      unit: "pcs",
      supplier_name: supplierName,
      purchase_date: purchaseDate,
      received_by: receivedBy,
      assigned_to: assignedTo,
      status,
      comments,
    });
  }

  return {
    format: "station_blocks",
    sheetName,
    stationsDetected: Array.from(stationsSet),
    rows,
    skippedRows,
  };
}

function pickFlatField(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const match = keys.find((k) =>
      k.toLowerCase().replace(/[^a-z0-9]/g, "").includes(cand)
    );
    if (match && row[match] !== undefined && row[match] !== null && String(row[match]).trim() !== "") {
      return row[match];
    }
  }
  return "";
}

function parseFlatSheet(ws: XLSX.WorkSheet, sheetName: string): ParseWorkbookResult {
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
  const rows: ParsedHardwareRow[] = [];
  const stationsSet = new Set<string>();
  let skippedRows = 0;

  raw.forEach((r, idx) => {
    const itemName = cleanText(
      pickFlatField(r, ["itemname", "item", "product", "hardware", "model", "name"])
    );
    const serialNumber = cleanSerialNumber(pickFlatField(r, ["serial", "sn"]));
    const machineName = cleanMachineName(pickFlatField(r, ["machine", "hostname", "assetname"]));

    if (!itemName && !serialNumber && !machineName) {
      skippedRows++;
      return;
    }

    const rawStation = cleanText(pickFlatField(r, ["station", "location", "office", "branch"]));
    const stationName = rawStation ? normalizeStationName(rawStation) : "Central Store";
    stationsSet.add(stationName);

    const specification = cleanText(pickFlatField(r, ["spec", "description"]));
    const explicitCategory = cleanText(pickFlatField(r, ["category", "type"]));
    const explicitDept = cleanText(pickFlatField(r, ["department", "dept", "unit"]));
    const supplierName =
      cleanText(pickFlatField(r, ["supplier", "vendor", "source"])) || "STORES(PROCUREMENT)";
    const purchaseDate = parseFlexibleDate(
      pickFlatField(r, ["purchasedate", "date", "receiveddate"])
    );
    const purchaseId = cleanText(pickFlatField(r, ["purchaseid", "batch", "po", "itemid"]));
    const receivedBy = cleanText(pickFlatField(r, ["receivedby", "receiver"]));
    const assignedTo = cleanText(pickFlatField(r, ["assignedto", "custodian", "user"]));
    const comments = cleanText(pickFlatField(r, ["comment", "remark", "note"]));
    const qty = Math.max(1, parsePositiveInt(pickFlatField(r, ["qty", "quantity"]), 1));

    const isCentral = stationName === "Central Store";
    rows.push({
      rowNumber: idx + 2,
      purchase_id: purchaseId,
      station_name: stationName,
      station_type: inferStationType(stationName),
      department: explicitDept || inferDepartment(specification, comments, receivedBy),
      category: explicitCategory || inferCategory(itemName || "Hardware Unit", specification, machineName),
      item_name: itemName || specification || "Hardware Unit",
      specification,
      serial_number: serialNumber,
      machine_name: machineName,
      quantity_purchased: qty,
      quantity_distributed: isCentral ? 0 : qty,
      quantity_remaining: isCentral ? qty : 0,
      unit: "pcs",
      supplier_name: supplierName,
      purchase_date: purchaseDate,
      received_by: receivedBy,
      assigned_to: assignedTo,
      status: isCentral ? "In Store" : "Active",
      comments,
    });
  });

  return {
    format: "flat_table",
    sheetName,
    stationsDetected: Array.from(stationsSet),
    rows,
    skippedRows,
  };
}
