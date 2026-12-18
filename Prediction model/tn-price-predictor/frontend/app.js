/* ==========================================================================
   THALAIVAR LAND & HOUSE PRICE PREDICTOR — FRONTEND LOGIC
   ========================================================================== */

const HISTORY_KEY = "thalaivar_tn_prediction_history_v1";
let currentLang = "en";
let locationsMap = {};
let districtStatsMap = {};
let geojsonLayer = null;
let selectedDistrict = "Chennai";
let chartInstance = null;

// English & Tamil (தமிழ்) UI Dictionary
const I18N = {
  en: {
    badge: "TAMIL NADU • 38 DISTRICTS",
    title: "THALAIVAR PRICE PREDICTOR",
    tagline: '"Style-a Predict Pannu, Mass-a Invest Pannu"',
    subtitle: "Instant Land, House & Apartment Valuation Across All 38 Districts of Tamil Nadu",
    mapTitle: "1. PICK LOCATION ON TAMIL NADU MAP",
    mapHint: "Hover over a district to see avg ₹/sq ft. Click to select it!",
    formTitle: "2. ENTER PROPERTY DETAILS",
    lblDistrict: "District",
    lblArea: "Area / Locality",
    lblPropType: "Property Type",
    lblLandArea: "Land / UDS Area (sq ft)",
    lblBuiltUp: "Built-up Area (sq ft)",
    lblBedrooms: "Bedrooms",
    lblBathrooms: "Bathrooms",
    lblAge: "Age (Years)",
    lblRoad: "Road (ft)",
    lblBus: "Bus Stand Distance (km)",
    btnPredict: "PREDICT PRICE",
    resKicker: "SUPERSTAR VALUATION REPORT",
    resPrefix: "ESTIMATED PRICE:",
    resRangeLbl: "Expected Range (±10%)",
    resSqftLbl: "Price per Sq Ft",
    resLocLbl: "Selected Location",
    chartTitle: "DISTRICT PRICE COMPARISON (AVG ₹ / SQ FT)",
    histTitle: "RECENT PREDICTIONS",
    btnClear: "Clear",
    retrainTitle: "RETRAIN MODEL (CSV)",
    retrainHint: "Upload your own Tamil Nadu property CSV to retrain the ML model in one click.",
    btnRetrain: "Retrain Model",
    footerNote:
      "Note: Bundled dataset (2,014 rows) is synthetic sample data for demonstration. Upload your own CSV anytime to retrain!",
  },
  ta: {
    badge: "தமிழ்நாடு • 38 மாவட்டங்கள்",
    title: "தலைவர் விலை கணிப்பான்",
    tagline: '"ஸ்டைலா கணிங்க, மாஸா முதலீடு பண்ணுங்க!"',
    subtitle: "தமிழ்நாட்டின் 38 மாவட்டங்களிலும் நிலம், வீடு & அடுக்குமாடி மதிப்பீடு",
    mapTitle: "1. தமிழ்நாடு வரைபடத்தில் இடத்தைத் தேர்ந்தெடுக்கவும்",
    mapHint: "மாவட்டத்தின் மீது சுட்டியை நகர்த்தினால் சராசரி சதுர அடி விலை தெரியும். கிளிக் செய்து தேர்வு செய்யவும்!",
    formTitle: "2. சொத்து விவரங்களை உள்ளிடவும்",
    lblDistrict: "மாவட்டம்",
    lblArea: "பகுதி / ஊர்",
    lblPropType: "சொத்து வகை",
    lblLandArea: "நிலப் பரப்பளவு (சதுர அடி)",
    lblBuiltUp: "கட்டிடப் பரப்பளவு (சதுர அடி)",
    lblBedrooms: "படுக்கையறைகள்",
    lblBathrooms: "குளியலறைகள்",
    lblAge: "கட்டிட வயது (ஆண்டுகள்)",
    lblRoad: "சாலை அகலம் (அடி)",
    lblBus: "பேருந்து நிலைய தூரம் (கி.மீ)",
    btnPredict: "விலையை கணி",
    resKicker: "சூப்பர்ஸ்டார் மதிப்பீட்டு அறிக்கை",
    resPrefix: "மதிப்பிடப்பட்ட விலை:",
    resRangeLbl: "விலை வரம்பு (±10%)",
    resSqftLbl: "சதுர அடி விலை",
    resLocLbl: "தேர்ந்தெடுத்த இடம்",
    chartTitle: "மாவட்ட வாரியான சராசரி விலை (₹ / சதுர அடி)",
    histTitle: "சமீபத்திய கணிப்புகள்",
    btnClear: "அழி",
    retrainTitle: "மாடலை மீண்டும் பயிற்றுவி (CSV)",
    retrainHint: "உங்கள் சொந்த CSV கோப்பை பதிவேற்றி ஒரே கிளிக்கில் மாடலைப் பயிற்றுவிக்கவும்.",
    btnRetrain: "மீண்டும் பயிற்றுவி",
    footerNote:
      "குறிப்பு: இந்தத் தரவு மாதிரிப் பயன்பாட்டிற்கானது. உங்கள் சொந்த CSV கோப்பை எப்போது வேண்டுமானாலும் பதிவேற்றலாம்!",
  },
};

// Format INR into Lakhs or Crores
function formatINR(amount) {
  if (amount >= 10_000_000) {
    return `₹ ${(amount / 10_000_000).toFixed(2)} Cr`;
  }
  if (amount >= 100_000) {
    return `₹ ${(amount / 100_000).toFixed(2)} Lakhs`;
  }
  return `₹ ${amount.toLocaleString("en-IN")}`;
}

// Apply language translations
function applyLanguage(lang) {
  currentLang = lang;
  const dict = I18N[lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
}

// Populate district & area dropdowns
function populateDistricts() {
  const distSelect = document.getElementById("districtSelect");
  distSelect.innerHTML = "";
  Object.keys(locationsMap).forEach((d) => {
    const opt = document.createElement("option");
    opt.value = d;
    opt.textContent = d;
    distSelect.appendChild(opt);
  });
  if (locationsMap[selectedDistrict]) {
    distSelect.value = selectedDistrict;
  }
  populateAreas(distSelect.value);
}

function populateAreas(district) {
  const areaSelect = document.getElementById("areaSelect");
  areaSelect.innerHTML = "";
  const areas = locationsMap[district] || ["Town Center"];
  areas.forEach((a) => {
    const opt = document.createElement("option");
    opt.value = a;
    opt.textContent = a;
    areaSelect.appendChild(opt);
  });
}

function selectDistrict(district) {
  if (!locationsMap[district]) return;
  selectedDistrict = district;
  document.getElementById("districtSelect").value = district;
  document.getElementById("mapSelectedBadge").textContent = district;
  populateAreas(district);

  if (geojsonLayer) {
    geojsonLayer.setStyle((feature) => styleFeature(feature));
  }
}

// Map styling based on selection and avg price
function styleFeature(feature) {
  const name = feature.properties.dtname || feature.properties.dist;
  const isSelected = name === selectedDistrict;
  return {
    fillColor: isSelected ? "#ffd700" : "#e50914",
    weight: isSelected ? 2.5 : 1,
    opacity: 1,
    color: isSelected ? "#ffffff" : "#ffd700",
    fillOpacity: isSelected ? 0.65 : 0.28,
  };
}

// Initialize Leaflet Map with 38 Tamil Nadu Districts
async function initMap() {
  const map = L.map("tnMap", {
    center: [10.85, 78.65],
    zoom: 7,
    minZoom: 6,
    maxZoom: 11,
  });

  L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
    attribution: "&copy; OpenStreetMap &copy; CARTO",
  }).addTo(map);

  const res = await fetch("/api/geojson");
  const geojson = await res.json();

  geojsonLayer = L.geoJSON(geojson, {
    style: styleFeature,
    onEachFeature: (feature, layer) => {
      const name = feature.properties.dtname || feature.properties.dist;
      const stat = districtStatsMap[name];
      const avgText = stat
        ? `Avg: ₹${stat.avg_price_per_sqft.toLocaleString("en-IN")}/sq ft`
        : "Click to select";

      layer.bindTooltip(`<strong>${name}</strong><br/>${avgText}`, {
        sticky: true,
      });

      layer.on({
        mouseover: (e) => {
          const target = e.target;
          target.setStyle({ weight: 2.5, fillOpacity: 0.72, color: "#ffd700" });
        },
        mouseout: (e) => {
          geojsonLayer.resetStyle(e.target);
        },
        click: () => {
          selectDistrict(name);
        },
      });
    },
  }).addTo(map);

  map.fitBounds(geojsonLayer.getBounds());
}

// Render District Comparison Chart (Top 15 Districts by Avg Price/Sq Ft)
function renderChart(stats) {
  const ctx = document.getElementById("districtChart").getContext("2d");
  const topStats = stats.slice(0, 15);

  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: topStats.map((s) => s.district),
      datasets: [
        {
          label: "Avg ₹ / sq ft",
          data: topStats.map((s) => s.avg_price_per_sqft),
          backgroundColor: topStats.map((s, idx) =>
            idx < 3 ? "rgba(229, 9, 20, 0.85)" : "rgba(255, 215, 0, 0.78)"
          ),
          borderColor: "#ffd700",
          borderWidth: 1,
          borderRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          ticks: { color: "#d4d4d8", font: { size: 11 } },
          grid: { color: "rgba(255,255,255,0.06)" },
        },
        y: {
          ticks: {
            color: "#ffd700",
            callback: (val) => "₹" + val.toLocaleString("en-IN"),
          },
          grid: { color: "rgba(255,255,255,0.08)" },
        },
      },
    },
  });
}

// Toggle building fields when "Land" is selected
function handlePropertyTypeChange() {
  const propType = document.getElementById("propertyType").value;
  const buildingRow = document.getElementById("buildingRow");
  const builtUpInput = document.getElementById("builtUpArea");

  if (propType === "Land") {
    buildingRow.classList.add("hidden");
    builtUpInput.value = 0;
  } else {
    buildingRow.classList.remove("hidden");
    if (Number(builtUpInput.value) <= 0) builtUpInput.value = 1000;
  }
}

// LocalStorage History Helpers
function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveToHistory(entry) {
  const items = loadHistory();
  items.unshift(entry);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 12)));
  renderHistory();
}

function renderHistory() {
  const list = document.getElementById("historyList");
  const items = loadHistory();
  list.innerHTML = "";

  if (items.length === 0) {
    const empty = document.createElement("li");
    empty.className = "card-hint";
    empty.textContent =
      currentLang === "ta" ? "இதுவரை கணிப்புகள் இல்லை." : "No predictions yet.";
    list.appendChild(empty);
    return;
  }

  items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "history-item";
    li.innerHTML = `
      <div>
        <strong>${item.district}</strong> • ${item.area}<br/>
        <small>${item.property_type} (${item.land_area_sqft} sq ft)</small>
      </div>
      <span class="history-price">${formatINR(item.estimate)}</span>
    `;
    list.appendChild(li);
  });
}

// Show friendly error banner
function showError(msg) {
  const errBox = document.getElementById("formError");
  errBox.textContent = msg;
  errBox.classList.remove("hidden");
}

function clearError() {
  document.getElementById("formError").classList.add("hidden");
}

// Handle Predict Form Submit
async function handlePredict(e) {
  e.preventDefault();
  clearError();

  const propType = document.getElementById("propertyType").value;
  const landArea = Number(document.getElementById("landArea").value);
  const builtUp = propType === "Land" ? 0 : Number(document.getElementById("builtUpArea").value);

  if (!landArea || landArea < 200) {
    showError("Please enter a valid Land / UDS area (at least 200 sq ft).");
    return;
  }
  if (propType !== "Land" && (!builtUp || builtUp <= 0)) {
    showError("Please enter a Built-up area greater than 0 sq ft for a House or Apartment.");
    return;
  }

  const payload = {
    district: document.getElementById("districtSelect").value,
    area: document.getElementById("areaSelect").value,
    property_type: propType,
    land_area_sqft: landArea,
    built_up_sqft: builtUp,
    bedrooms: propType === "Land" ? 0 : Number(document.getElementById("bedrooms").value),
    bathrooms: propType === "Land" ? 0 : Number(document.getElementById("bathrooms").value),
    age_years: propType === "Land" ? 0 : Number(document.getElementById("ageYears").value),
    road_width_ft: Number(document.getElementById("roadWidth").value),
    near_bus_stand_km: Number(document.getElementById("busDist").value),
    near_school_km: 1.5,
    near_hospital_km: 2.0,
  };

  const btn = document.getElementById("predictBtn");
  btn.classList.add("flipping");
  btn.disabled = true;

  try {
    const res = await fetch("/api/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Prediction failed. Please check your inputs.");
    }

    // Update Movie Title Card Result
    const resultCard = document.getElementById("resultSection");
    document.getElementById("resEstimate").textContent = formatINR(data.estimate);
    document.getElementById("resRange").textContent = `${formatINR(data.low)} – ${formatINR(data.high)}`;
    document.getElementById("resSqft").textContent = `₹ ${data.price_per_sqft.toLocaleString("en-IN")} / sq ft`;
    document.getElementById("resLocation").textContent = `${payload.area}, ${payload.district}`;

    resultCard.classList.remove("hidden", "spark-animate");
    void resultCard.offsetWidth; // Trigger CSS animation replay
    resultCard.classList.add("spark-animate");

    saveToHistory({
      district: payload.district,
      area: payload.area,
      property_type: payload.property_type,
      land_area_sqft: payload.land_area_sqft,
      estimate: data.estimate,
    });
  } catch (err) {
    showError(err.message);
  } finally {
    setTimeout(() => btn.classList.remove("flipping"), 550);
    btn.disabled = false;
  }
}

// Handle One-Click CSV Retrain
async function handleRetrain() {
  const fileInput = document.getElementById("csvUpload");
  const statusEl = document.getElementById("retrainStatus");
  if (!fileInput.files || fileInput.files.length === 0) {
    statusEl.style.color = "#ff7a82";
    statusEl.textContent = "Please choose a .csv file first.";
    return;
  }

  const formData = new FormData();
  formData.append("file", fileInput.files[0]);

  statusEl.style.color = "#ffd700";
  statusEl.textContent = "Retraining model... please wait.";

  try {
    const res = await fetch("/api/retrain", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Retraining failed.");

    const m = data.metrics;
    statusEl.style.color = "#86efac";
    statusEl.textContent = `Done! ${m.rows_used} rows | MAE: ₹${m.mae_lakhs}L | R²: ${(m.r2_score * 100).toFixed(1)}%`;

    // Refresh locations & stats
    await loadInitialData();
  } catch (err) {
    statusEl.style.color = "#ff7a82";
    statusEl.textContent = err.message;
  }
}

// Load locations & district stats from FastAPI
async function loadInitialData() {
  const [locRes, statsRes] = await Promise.all([
    fetch("/api/locations"),
    fetch("/api/district-stats"),
  ]);
  const locData = await locRes.json();
  const statsData = await statsRes.json();

  locationsMap = locData.locations;
  districtStatsMap = {};
  statsData.stats.forEach((s) => {
    districtStatsMap[s.district] = s;
  });

  populateDistricts();
  renderChart(statsData.stats);
}

// Boot Application
document.addEventListener("DOMContentLoaded", async () => {
  await loadInitialData();
  await initMap();
  renderHistory();

  document.getElementById("districtSelect").addEventListener("change", (e) => {
    selectDistrict(e.target.value);
  });
  document.getElementById("propertyType").addEventListener("change", handlePropertyTypeChange);
  document.getElementById("predictForm").addEventListener("submit", handlePredict);
  document.getElementById("clearHistoryBtn").addEventListener("click", () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });
  document.getElementById("retrainBtn").addEventListener("click", handleRetrain);
  document.getElementById("langToggle").addEventListener("click", () => {
    applyLanguage(currentLang === "en" ? "ta" : "en");
    renderHistory();
  });
});
