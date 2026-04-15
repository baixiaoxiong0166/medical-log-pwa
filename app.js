const STORAGE_KEY = "medical_log_entries_v1";

const form = document.getElementById("logForm");
const typeEl = document.getElementById("type");
const datetimeEl = document.getElementById("datetime");
const titleEl = document.getElementById("title");
const temperatureEl = document.getElementById("temperature");
const bloodPressureEl = document.getElementById("bloodPressure");
const heartRateEl = document.getElementById("heartRate");
const medicineEl = document.getElementById("medicine");
const dosageEl = document.getElementById("dosage");
const notesEl = document.getElementById("notes");

const filterTypeEl = document.getElementById("filterType");
const searchTextEl = document.getElementById("searchText");
const clearBtn = document.getElementById("clearBtn");
const exportBtn = document.getElementById("exportBtn");
const importInput = document.getElementById("importInput");
const logList = document.getElementById("logList");
const emptyState = document.getElementById("emptyState");
const itemTemplate = document.getElementById("itemTemplate");
const installBtn = document.getElementById("installBtn");

const typeMap = {
  symptom: "症状",
  medication: "用药",
  vitals: "体征",
  note: "备注"
};

let installPrompt = null;
let entries = loadEntries();

init();

function init() {
  datetimeEl.value = toDatetimeLocal(new Date());
  render();

  form.addEventListener("submit", onSubmit);
  clearBtn.addEventListener("click", () => form.reset());
  filterTypeEl.addEventListener("change", render);
  searchTextEl.addEventListener("input", render);
  exportBtn.addEventListener("click", onExport);
  importInput.addEventListener("change", onImport);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      // Keep app functional even if registration fails.
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    installBtn.hidden = false;
  });

  installBtn.addEventListener("click", async () => {
    if (!installPrompt) {
      return;
    }
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    installBtn.hidden = true;
  });
}

function onSubmit(event) {
  event.preventDefault();

  const entry = {
    id: crypto.randomUUID(),
    type: typeEl.value,
    datetime: datetimeEl.value,
    title: titleEl.value.trim(),
    temperature: cleanString(temperatureEl.value),
    bloodPressure: cleanString(bloodPressureEl.value),
    heartRate: cleanString(heartRateEl.value),
    medicine: cleanString(medicineEl.value),
    dosage: cleanString(dosageEl.value),
    notes: cleanString(notesEl.value),
    createdAt: new Date().toISOString()
  };

  entries.unshift(entry);
  persist();

  form.reset();
  datetimeEl.value = toDatetimeLocal(new Date());
  render();
}

function onExport() {
  const blob = new Blob([JSON.stringify(entries, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `medical-log-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function onImport(event) {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!Array.isArray(parsed)) {
        throw new Error("invalid format");
      }

      const normalized = parsed
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          id: item.id || crypto.randomUUID(),
          type: item.type || "note",
          datetime: item.datetime || toDatetimeLocal(new Date()),
          title: item.title || "未命名记录",
          temperature: cleanString(item.temperature),
          bloodPressure: cleanString(item.bloodPressure),
          heartRate: cleanString(item.heartRate),
          medicine: cleanString(item.medicine),
          dosage: cleanString(item.dosage),
          notes: cleanString(item.notes),
          createdAt: item.createdAt || new Date().toISOString()
        }));

      entries = normalized.concat(entries);
      persist();
      render();
      importInput.value = "";
    } catch {
      alert("导入失败：请确认是有效的 JSON 记录文件。");
    }
  };

  reader.readAsText(file, "utf-8");
}

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function render() {
  logList.innerHTML = "";

  const filterType = filterTypeEl.value;
  const keyword = searchTextEl.value.trim().toLowerCase();

  const filtered = entries.filter((entry) => {
    const typePass = filterType === "all" || entry.type === filterType;
    const text = `${entry.title || ""}\n${entry.notes || ""}`.toLowerCase();
    const keywordPass = !keyword || text.includes(keyword);
    return typePass && keywordPass;
  });

  emptyState.hidden = filtered.length > 0;

  filtered
    .sort((a, b) => new Date(b.datetime).getTime() - new Date(a.datetime).getTime())
    .forEach((entry) => {
      const node = itemTemplate.content.cloneNode(true);
      const root = node.querySelector(".log-item");
      const pill = node.querySelector(".pill");
      const time = node.querySelector("time");
      const title = node.querySelector("h3");
      const metrics = node.querySelector(".metrics");
      const notes = node.querySelector(".item-notes");
      const delBtn = node.querySelector("button");

      pill.textContent = typeMap[entry.type] || "其他";
      time.textContent = formatDate(entry.datetime);
      title.textContent = entry.title || "未命名记录";

      const metricsText = [
        entry.temperature ? `体温 ${entry.temperature}°C` : "",
        entry.bloodPressure ? `血压 ${entry.bloodPressure}` : "",
        entry.heartRate ? `心率 ${entry.heartRate} bpm` : "",
        entry.medicine ? `药物 ${entry.medicine}` : "",
        entry.dosage ? `剂量 ${entry.dosage}` : ""
      ]
        .filter(Boolean)
        .join(" | ");

      metrics.textContent = metricsText || "无额外指标";
      notes.textContent = entry.notes || "无备注";

      delBtn.addEventListener("click", () => {
        entries = entries.filter((item) => item.id !== entry.id);
        persist();
        render();
      });

      root.dataset.id = entry.id;
      logList.appendChild(node);
    });
}

function toDatetimeLocal(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function formatDate(value) {
  if (!value) {
    return "未知时间";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function cleanString(value) {
  return String(value || "").trim();
}
