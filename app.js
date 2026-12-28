const STORAGE_KEY = "finanzas_web_turq_v1";
const CATEGORIES = [
  "Comida",
  "Transporte",
  "Servicios",
  "Ocio",
  "Salud",
  "Educación",
  "Vivienda",
  "Ahorro",
  "Otros"
];

const TURQ_PALETTE = [
  "#00bfa5",
  "#00e5ff",
  "#1de9b6",
  "#0097a7",
  "#26c6da",
  "#64ffda",
  "#00695c",
  "#4dd0e1",
  "#ff7043"
];

const MONTHLY_HEADERS = ["ID", "Fecha", "Titulo", "Tipo", "Categoria", "Metodo_Pago", "Monto", "Descripcion"];
const BUDGET_HEADERS = ["Mes", "Categoria", "Monto_Asignado"];

let evolutionChart = null;
let categoryLineChart = null;
let dailyExpensesChart = null;
let categoryDoughnutChart = null;
let editModalInstance = null;

let state = loadState();
let currentMonth = "";

function defaultMonth() {
  return new Date().toISOString().slice(0, 7);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        months: Array.isArray(parsed.months) && parsed.months.length ? parsed.months : [defaultMonth()],
        transactions: parsed.transactions && typeof parsed.transactions === "object" ? parsed.transactions : {},
        budgets: parsed.budgets && typeof parsed.budgets === "object" ? parsed.budgets : {}
      };
    }
  } catch (_) {}
  const m = defaultMonth();
  return { months: [m], transactions: { [m]: [] }, budgets: {} };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function previousMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

function formatMoney(v) {
  return `S/ ${Number(v || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function showAlert(msg, type = "info") {
  const host = document.getElementById("alertHost");
  host.innerHTML = `
    <div class="alert alert-${type} alert-dismissible fade show py-2 px-3 mb-0 border-0 shadow-sm" role="alert">
      ${msg}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
    </div>
  `;
}

function ensureMonth(ym) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return false;
  if (!state.months.includes(ym)) {
    state.months.push(ym);
    state.months.sort().reverse();
  }
  if (!Array.isArray(state.transactions[ym])) {
    state.transactions[ym] = [];
  }
  return true;
}

function summarize(txList) {
  let ingresos = 0;
  let egresos = 0;
  const byCat = {};
  for (const t of txList) {
    const monto = Number(t.monto || 0);
    if (t.tipo === "Ingreso") ingresos += monto;
    if (t.tipo === "Egreso") {
      egresos += monto;
      byCat[t.categoria] = (byCat[t.categoria] || 0) + monto;
    }
  }
  return {
    ingresos: Number(ingresos.toFixed(2)),
    egresos: Number(egresos.toFixed(2)),
    ahorro: Number((ingresos - egresos).toFixed(2)),
    byCat
  };
}

function renderMonthSelect() {
  const sel = document.getElementById("monthSelect");
  sel.innerHTML = state.months.map((m) => `<option value="${m}">${m}</option>`).join("");
  sel.value = currentMonth;
}

function setDefaultDate(ym) {
  const today = new Date().toISOString().slice(0, 10);
  const input = document.getElementById("txFecha");
  input.value = today.startsWith(ym) ? today : `${ym}-01`;
}

function renderDashboard() {
  const prev = previousMonth(currentMonth);
  const curTx = state.transactions[currentMonth] || [];
  const prevTx = state.transactions[prev] || [];
  const hasPrev = prevTx.length > 0;

  const cur = summarize(curTx);
  const pre = summarize(prevTx);

  document.getElementById("kpiIngresos").textContent = formatMoney(cur.ingresos);
  document.getElementById("kpiIngresosPrev").textContent = hasPrev
    ? `Vs. ${prev}: ${formatMoney(pre.ingresos)}`
    : `Sin registros en ${prev}`;

  document.getElementById("kpiEgresos").textContent = formatMoney(cur.egresos);
  const egrComp = document.getElementById("kpiEgresosComp");
  if (!hasPrev) {
    egrComp.textContent = `Sin registros en ${prev}`;
    egrComp.className = "small text-muted mt-1";
  } else {
    const diff = Number((cur.egresos - pre.egresos).toFixed(2));
    const pct = pre.egresos > 0 ? ((diff / pre.egresos) * 100).toFixed(1) : "100.0";
    const sign = diff > 0 ? "+" : "";
    const tag = diff > 0 ? "Gastaste más" : diff < 0 ? "Gastaste menos" : "Igual gasto";
    egrComp.textContent = `${tag}: ${sign}${formatMoney(diff)} (${sign}${pct}%)`;
    egrComp.className = `small fw-semibold mt-1 ${diff > 0 ? "text-coral" : "text-turquoise"}`;
  }

  const ahoEl = document.getElementById("kpiAhorro");
  ahoEl.textContent = formatMoney(cur.ahorro);
  ahoEl.className = `fs-2 fw-bold mt-2 ${cur.ahorro >= 0 ? "text-turquoise" : "text-coral"}`;

  const ahoComp = document.getElementById("kpiAhorroComp");
  if (!hasPrev) {
    ahoComp.textContent = `Sin registros en ${prev}`;
    ahoComp.className = "small text-muted mt-1";
  } else {
    const diff = Number((cur.ahorro - pre.ahorro).toFixed(2));
    const sign = diff > 0 ? "+" : "";
    const tag = diff > 0 ? "Ahorraste más" : diff < 0 ? "Ahorraste menos" : "Mismo balance";
    ahoComp.textContent = `${tag}: ${sign}${formatMoney(diff)} vs ${prev}`;
    ahoComp.className = `small fw-semibold mt-1 ${diff >= 0 ? "text-turquoise" : "text-coral"}`;
  }

  renderBudgets(cur.byCat);
  renderTransactions(curTx);
  renderCharts(curTx, cur.byCat, pre.byCat, prev);
}

function renderBudgets(byCat) {
  const monthBudgets = state.budgets[currentMonth] || {};
  const cats = Array.from(new Set([...CATEGORIES, ...Object.keys(byCat), ...Object.keys(monthBudgets)])).sort();
  const grid = document.getElementById("budgetsGrid");

  grid.innerHTML = cats.map((cat) => {
    const assigned = Number(monthBudgets[cat] || 0);
    const spent = Number(byCat[cat] || 0);
    const pct = assigned > 0 ? Number(((spent / assigned) * 100).toFixed(1)) : 0;
    let barColor = "bg-info";
    let statusText = "Sin tope";
    if (assigned > 0) {
      if (pct >= 100) {
        barColor = "bg-danger";
        statusText = `${pct}% • Excedido`;
      } else if (pct >= 75) {
        barColor = "bg-warning";
        statusText = `${pct}% • Precaución`;
      } else {
        barColor = "bg-success";
        statusText = `${pct}% • En control`;
      }
    }
    const width = assigned > 0 ? Math.min(pct, 100) : 0;

    return `
      <div class="col-12 col-sm-6">
        <div class="budget-card">
          <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
            <span class="fw-semibold">${cat}</span>
            <div class="input-group input-group-sm w-auto">
              <span class="input-group-text">S/</span>
              <input type="number" class="form-control budget-input" data-cat="${cat}" step="0.01" min="0"
                value="${assigned > 0 ? assigned : ""}" placeholder="0.00" />
            </div>
          </div>
          <div class="progress mb-1" style="height: 8px;">
            <div class="progress-bar progress-bar-striped progress-bar-animated ${barColor}" style="width: ${width}%;"></div>
          </div>
          <div class="d-flex justify-content-between small text-muted">
            <span>Gastado: <strong>${formatMoney(spent)}</strong></span>
            <span>${statusText}</span>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function renderTransactions(txList) {
  const tbody = document.getElementById("txTableBody");
  document.getElementById("txCount").textContent = `${txList.length} registro${txList.length === 1 ? "" : "s"}`;

  if (!txList.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Sin movimientos en ${currentMonth}.</td></tr>`;
    return;
  }

  const sorted = [...txList].sort((a, b) => String(b.fecha + b.id).localeCompare(String(a.fecha + a.id)));
  tbody.innerHTML = sorted.map((t) => {
    const title = t.titulo || t.categoria || "Movimiento";
    return `
      <tr>
        <td>${t.id}</td>
        <td>${t.fecha}</td>
        <td>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <span class="fw-semibold">${escapeHtml(title)}</span>
            <button type="button" class="title-edit-btn" onclick="openEditTitle(${t.id})">
              <i class="fa-solid fa-pen"></i> Título
            </button>
          </div>
        </td>
        <td><span class="badge ${t.tipo === "Ingreso" ? "text-bg-success" : "text-bg-danger"}">${t.tipo}</span></td>
        <td>${escapeHtml(t.categoria)}</td>
        <td>${escapeHtml(t.metodo_pago)}</td>
        <td>${escapeHtml(t.descripcion || "-")}</td>
        <td class="text-end fw-semibold">${formatMoney(t.monto)}</td>
        <td class="text-center">
          <button class="btn btn-outline-danger btn-sm" onclick="deleteTx(${t.id})" title="Eliminar">
            <i class="fa-solid fa-trash"></i>
          </button>
        </td>
      </tr>
    `;
  }).join("");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function animConfig(duration = 950) {
  return {
    duration,
    easing: "easeOutQuart"
  };
}

function renderCharts(curTx, curCat, prevCat, prevMonth) {
  const sortedTx = [...curTx].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);

  // 1. Evolución acumulada (estilo línea con área turquesa como la referencia)
  document.getElementById("evolutionSubtitle").textContent = currentMonth;
  let running = 0;
  const evoLabels = sortedTx.length ? sortedTx.map((t) => t.fecha.slice(5)) : ["Inicio"];
  const evoData = sortedTx.length
    ? sortedTx.map((t) => {
        running += t.tipo === "Ingreso" ? Number(t.monto) : -Number(t.monto);
        return Number(running.toFixed(2));
      })
    : [0];

  const evoCtx = document.getElementById("evolutionLineChart").getContext("2d");
  const evoGrad = evoCtx.createLinearGradient(0, 0, 0, 290);
  evoGrad.addColorStop(0, "rgba(0, 229, 255, 0.42)");
  evoGrad.addColorStop(1, "rgba(0, 191, 165, 0.02)");

  if (evolutionChart) evolutionChart.destroy();
  evolutionChart = new Chart(evoCtx, {
    type: "line",
    data: {
      labels: evoLabels,
      datasets: [{
        label: "Balance acumulado (S/)",
        data: evoData,
        borderColor: "#00bfa5",
        backgroundColor: evoGrad,
        borderWidth: 3,
        fill: true,
        tension: 0.35,
        pointRadius: 4,
        pointHoverRadius: 7,
        pointBackgroundColor: "#00e5ff",
        pointBorderColor: "#00695c",
        pointBorderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animConfig(1000),
      plugins: { legend: { display: false } },
      scales: { y: { grid: { color: "rgba(0, 191, 165, 0.12)" } } }
    }
  });

  // 2. Gráfico lineal comparativo por categoría
  const cats = Array.from(new Set([...CATEGORIES, ...Object.keys(curCat), ...Object.keys(prevCat)])).sort();
  document.getElementById("compareSubtitle").textContent = `${currentMonth} vs ${prevMonth}`;
  const catCtx = document.getElementById("categoryLineChart").getContext("2d");
  if (categoryLineChart) categoryLineChart.destroy();
  categoryLineChart = new Chart(catCtx, {
    type: "line",
    data: {
      labels: cats,
      datasets: [
        {
          label: currentMonth,
          data: cats.map((c) => Number((curCat[c] || 0).toFixed(2))),
          borderColor: "#00897b",
          backgroundColor: "rgba(0, 191, 165, 0.18)",
          borderWidth: 3,
          tension: 0.32,
          fill: true,
          pointRadius: 4
        },
        {
          label: prevMonth,
          data: cats.map((c) => Number((prevCat[c] || 0).toFixed(2))),
          borderColor: "#26c6da",
          backgroundColor: "transparent",
          borderWidth: 2.5,
          borderDash: [6, 5],
          tension: 0.32,
          pointRadius: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animConfig(950),
      scales: { y: { beginAtZero: true, grid: { color: "rgba(0, 151, 167, 0.1)" } } }
    }
  });

  // 3. Ritmo diario de egresos (línea animada)
  const dailyMap = {};
  for (const t of sortedTx) {
    if (t.tipo === "Egreso") {
      const day = t.fecha.slice(5);
      dailyMap[day] = (dailyMap[day] || 0) + Number(t.monto);
    }
  }
  const days = Object.keys(dailyMap).sort();
  document.getElementById("dailySubtitle").textContent = `${days.length} días con gasto`;
  const dailyCtx = document.getElementById("dailyExpensesChart").getContext("2d");
  if (dailyExpensesChart) dailyExpensesChart.destroy();
  dailyExpensesChart = new Chart(dailyCtx, {
    type: "line",
    data: {
      labels: days.length ? days : ["Sin gastos"],
      datasets: [{
        label: "Egresos diarios (S/)",
        data: days.length ? days.map((d) => Number(dailyMap[d].toFixed(2))) : [0],
        borderColor: "#00acc1",
        backgroundColor: "rgba(0, 229, 255, 0.16)",
        borderWidth: 3,
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: "#00bfa5"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: animConfig(900),
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, grid: { color: "rgba(0, 172, 193, 0.1)" } } }
    }
  });

  // 4. Dona de categorías en paleta turquesa viva
  const activeCats = cats.filter((c) => (curCat[c] || 0) > 0);
  const doughnutCtx = document.getElementById("categoryDoughnutChart").getContext("2d");
  if (categoryDoughnutChart) categoryDoughnutChart.destroy();
  categoryDoughnutChart = new Chart(doughnutCtx, {
    type: "doughnut",
    data: {
      labels: activeCats.length ? activeCats : ["Sin egresos"],
      datasets: [{
        data: activeCats.length ? activeCats.map((c) => Number(curCat[c].toFixed(2))) : [1],
        backgroundColor: activeCats.length
          ? activeCats.map((_, i) => TURQ_PALETTE[i % TURQ_PALETTE.length])
          : ["#b2ebf2"],
        borderWidth: 2,
        borderColor: "#ffffff"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      animation: { duration: 950, animateRotate: true }
    }
  });
}

function exportExcel() {
  const wb = XLSX.utils.book_new();

  const budgetRows = [BUDGET_HEADERS];
  Object.keys(state.budgets).sort().forEach((ym) => {
    const cats = state.budgets[ym] || {};
    Object.keys(cats).sort().forEach((cat) => {
      const amt = Number(cats[cat] || 0);
      if (amt > 0) budgetRows.push([ym, cat, amt]);
    });
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(budgetRows), "Presupuestos");

  [...state.months].sort().forEach((ym) => {
    const rows = [MONTHLY_HEADERS];
    (state.transactions[ym] || []).forEach((t) => {
      rows.push([
        t.id,
        t.fecha,
        t.titulo || t.categoria || "",
        t.tipo,
        t.categoria,
        t.metodo_pago,
        Number(t.monto),
        t.descripcion || ""
      ]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), ym);
  });

  XLSX.writeFile(wb, "finanzas.xlsx");
  showAlert("Registro <strong>finanzas.xlsx</strong> exportado.", "success");
}

function importExcel(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = new Uint8Array(e.target.result);
      const wb = XLSX.read(data, { type: "array" });
      const nextState = { months: [], transactions: {}, budgets: {} };

      for (const name of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 });
        if (name === "Presupuestos") {
          for (let i = 1; i < rows.length; i++) {
            const [ym, cat, amt] = rows[i];
            if (ym && cat) {
              nextState.budgets[ym] = nextState.budgets[ym] || {};
              nextState.budgets[ym][cat] = Number(amt || 0);
            }
          }
        } else if (/^\d{4}-(0[1-9]|1[0-2])$/.test(name)) {
          nextState.months.push(name);
          nextState.transactions[name] = [];
          const hasTitleCol = Array.isArray(rows[0]) && rows[0].includes("Titulo");
          for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            const id = r[0];
            const fecha = r[1];
            const titulo = hasTitleCol ? r[2] : "";
            const tipo = hasTitleCol ? r[3] : r[2];
            const categoria = hasTitleCol ? r[4] : r[3];
            const metodo_pago = hasTitleCol ? r[5] : r[4];
            const monto = hasTitleCol ? r[6] : r[5];
            const descripcion = hasTitleCol ? r[7] : r[6];
            if (fecha && tipo && Number(monto) > 0) {
              nextState.transactions[name].push({
                id: Number(id) || i,
                fecha: String(fecha),
                titulo: String(titulo || categoria || "Movimiento"),
                tipo: String(tipo),
                categoria: String(categoria || "Otros"),
                metodo_pago: String(metodo_pago || "Efectivo"),
                monto: Number(monto),
                descripcion: String(descripcion || "")
              });
            }
          }
        }
      }

      if (!nextState.months.length) {
        const m = defaultMonth();
        nextState.months = [m];
        nextState.transactions[m] = [];
      }
      nextState.months.sort().reverse();
      state = nextState;
      saveState();

      currentMonth = state.months[0];
      renderMonthSelect();
      setDefaultDate(currentMonth);
      renderDashboard();
      showAlert("Archivo <strong>finanzas.xlsx</strong> importado.", "success");
    } catch (_) {
      showAlert("No se pudo leer el Excel seleccionado.", "danger");
    }
  };
  reader.readAsArrayBuffer(file);
}

window.openEditTitle = function (id) {
  const tx = (state.transactions[currentMonth] || []).find((t) => t.id === id);
  if (!tx) return;
  document.getElementById("editTxId").value = String(id);
  document.getElementById("editTxTitle").value = tx.titulo || tx.categoria || "";
  document.getElementById("editTxNote").value = tx.descripcion || "";
  if (!editModalInstance) {
    editModalInstance = new bootstrap.Modal(document.getElementById("editTitleModal"));
  }
  editModalInstance.show();
};

window.deleteTx = function (id) {
  state.transactions[currentMonth] = (state.transactions[currentMonth] || []).filter((t) => t.id !== id);
  saveState();
  renderDashboard();
  showAlert(`Movimiento #${id} eliminado.`, "success");
};

function init() {
  document.getElementById("txCategoria").innerHTML =
    CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join("");

  currentMonth = state.months[0] || defaultMonth();
  ensureMonth(currentMonth);
  renderMonthSelect();
  setDefaultDate(currentMonth);
  renderDashboard();

  document.getElementById("monthSelect").addEventListener("change", (e) => {
    currentMonth = e.target.value;
    setDefaultDate(currentMonth);
    renderDashboard();
  });

  document.getElementById("createMonthBtn").addEventListener("click", () => {
    const val = document.getElementById("newMonthInput").value.trim();
    if (!ensureMonth(val)) {
      showAlert("Selecciona un mes válido (YYYY-MM).", "warning");
      return;
    }
    saveState();
    currentMonth = val;
    renderMonthSelect();
    setDefaultDate(currentMonth);
    renderDashboard();
    showAlert(`Mes <strong>${val}</strong> habilitado.`, "success");
  });

  document.getElementById("txForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const fecha = document.getElementById("txFecha").value;
    const monto = Number(document.getElementById("txMonto").value);
    const titulo = document.getElementById("txTitulo").value.trim();
    if (!fecha || !(monto > 0) || !titulo) return;

    const ym = fecha.slice(0, 7);
    ensureMonth(ym);
    const list = state.transactions[ym];
    const nextId = list.reduce((max, t) => Math.max(max, Number(t.id || 0)), 0) + 1;

    list.push({
      id: nextId,
      fecha,
      titulo,
      tipo: document.getElementById("txTipo").value,
      categoria: document.getElementById("txCategoria").value,
      metodo_pago: document.getElementById("txMetodo").value,
      monto: Number(monto.toFixed(2)),
      descripcion: document.getElementById("txDescripcion").value.trim()
    });

    saveState();
    document.getElementById("txTitulo").value = "";
    document.getElementById("txMonto").value = "";
    document.getElementById("txDescripcion").value = "";
    currentMonth = ym;
    renderMonthSelect();
    renderDashboard();
    showAlert("Movimiento registrado.", "success");
  });

  document.getElementById("editTitleForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = Number(document.getElementById("editTxId").value);
    const newTitle = document.getElementById("editTxTitle").value.trim();
    const newNote = document.getElementById("editTxNote").value.trim();
    const list = state.transactions[currentMonth] || [];
    const target = list.find((t) => t.id === id);
    if (target && newTitle) {
      target.titulo = newTitle;
      target.descripcion = newNote;
      saveState();
      renderDashboard();
      if (editModalInstance) editModalInstance.hide();
      showAlert("Título actualizado.", "success");
    }
  });

  document.getElementById("saveBudgetsBtn").addEventListener("click", () => {
    const map = {};
    document.querySelectorAll(".budget-input").forEach((inp) => {
      const val = Number(inp.value || 0);
      if (val > 0) map[inp.dataset.cat] = Number(val.toFixed(2));
    });
    state.budgets[currentMonth] = map;
    saveState();
    renderDashboard();
    showAlert(`Presupuestos de <strong>${currentMonth}</strong> guardados.`, "success");
  });

  document.getElementById("exportExcelBtn").addEventListener("click", exportExcel);
  document.getElementById("importExcelInput").addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) {
      importExcel(e.target.files[0]);
      e.target.value = "";
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  try {
    Promise.resolve(init()).catch((err) => {
      showAlert(`Error al iniciar la vista: ${err.message}`, "danger");
    });
  } catch (err) {
    showAlert(`Error al iniciar la vista: ${err.message}`, "danger");
  }
});