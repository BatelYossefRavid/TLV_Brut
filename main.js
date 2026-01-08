// Mapbox Access Token
const accessToken = 'pk.eyJ1IjoiYmF0ZWx5IiwiYSI6ImNseGE4ZWd5MTIwYnoyanNhZDRhMnF0azYifQ.5GaDUCkVYXfvqhsC0X6a1Q';
mapboxgl.accessToken = accessToken;

// Map Initialization - DARK MODE
const map = new mapboxgl.Map({
    container: 'map',
    style: 'mapbox://styles/mapbox/dark-v11', // Dark style base
    center: [34.7818, 32.0853],
    zoom: 14,
    pitch: 0,
    bearing: 0,
    attributionControl: false // Cleaner look
});

// Remove labels on load (clean map)
let labelsVisible = false;
map.on('style.load', () => {
    toggleLabels(false); // Force off initially
});

// Toggle Labels Function
function toggleLabels(forceState = null) {
    if (forceState !== null) labelsVisible = !forceState; // Flip to match next

    labelsVisible = !labelsVisible;
    const value = labelsVisible ? 'visible' : 'none';

    map.style.stylesheet.layers.forEach(layer => {
        if (layer.type === 'symbol') {
            map.setLayoutProperty(layer.id, 'visibility', value);
        }
    });

    // Update Button Style
    const btn = document.getElementById('btn-labels');
    if (btn) {
        btn.style.borderColor = labelsVisible ? 'var(--accent)' : 'var(--border-color)';
        btn.style.color = labelsVisible ? 'var(--accent)' : 'var(--text-primary)';
    }
}
window.toggleLabels = toggleLabels;

// Zoom Functions
window.zoomIn = () => map.zoomIn();
window.zoomOut = () => map.zoomOut();

// 2D/3D Toggle Logic
// 2D/3D Toggle Logic
let is3D = false;
function toggle3D() {
    is3D = !is3D;

    // 1. Tilt Camera
    map.easeTo({
        pitch: is3D ? 60 : 0,
        zoom: is3D ? 16 : 14,
        duration: 1500
    });

    // 2. Ensure 3D Layer Exists (Classic Style Support)
    if (!map.getLayer('3d-buildings')) {
        if (map.getStyle().layers.find(l => l.id === '3d-buildings')) return; // Already there

        map.addLayer({
            'id': '3d-buildings',
            'source': 'composite',
            'source-layer': 'building',
            'filter': ['==', 'extrude', 'true'],
            'type': 'fill-extrusion',
            'minzoom': 14,
            'paint': {
                'fill-extrusion-color': '#2a2a2a',
                'fill-extrusion-height': [
                    'interpolate', ['linear'], ['zoom'],
                    14, 0,
                    14.05, ['get', 'height']
                ],
                'fill-extrusion-base': [
                    'interpolate', ['linear'], ['zoom'],
                    14, 0,
                    14.05, ['get', 'min_height']
                ],
                'fill-extrusion-opacity': 0.8
            }
        }, 'brutalist-points'); // Insert below our custom points
    }

    // 3. Toggle Visibility
    // Note: The easeTo pitch handles the visual switch, but we can also toggle opacity if needed.
    // Ideally, the layer is always there but only visible when pitched? 
    // Actually, let's keep it simple: Pitch is the main toggle. The layer is added once.
}
window.toggle3D = toggle3D;

// Lighting
window.setLight = (preset) => {
    map.setConfig('basemap', { lightPreset: preset });
    document.querySelectorAll('.light-btn').forEach(btn => btn.classList.remove('active'));
    // Simple active toggle
    const buttons = Array.from(document.querySelectorAll('.light-btn'));
    const activeBtn = buttons.find(btn => btn.getAttribute('onclick').includes(preset));
    if (activeBtn) activeBtn.classList.add('active');
};

// ===================================
// BRUTALIST BUILDINGS LOGIC (Real Data)
// ===================================

let buildingsData = []; // Store loaded data globally

async function loadBrutalistBuildings() {
    // 1. Load Data
    const statusEl = document.getElementById('connection-status');
    if (statusEl) statusEl.innerHTML = '<i class="fa-solid fa-sync fa-spin"></i> טוען נתונים...';

    buildingsData = await loadBuildingsRaw();
    console.log(`Loaded ${buildingsData.length} buildings.`);

    // 2. Geocode missing coordinates (with caching)
    let geocodedCount = 0;
    for (const b of buildingsData) {
        // Check Cache
        const cacheKey = `geo_v1_${b.address}`;
        const cached = localStorage.getItem(cacheKey);

        if (cached) {
            b.coordinates = JSON.parse(cached);
        } else if (b.address && b.address.length > 2) {
            // Fetch from Mapbox (Native Fetch)
            try {
                // Throttle slightly
                await new Promise(r => setTimeout(r, 200));
                const query = encodeURIComponent(b.address + ", Tel Aviv");
                const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${query}.json?access_token=${mapboxgl.accessToken}&bbox=34.73,32.02,34.86,32.15&limit=1`;

                const res = await fetch(url);
                const data = await res.json();

                if (data.features && data.features.length > 0) {
                    b.coordinates = data.features[0].center;
                    localStorage.setItem(cacheKey, JSON.stringify(b.coordinates));
                    geocodedCount++;
                    if (statusEl) statusEl.innerHTML = `<i class="fa-solid fa-map-pin"></i> מאתר כתובות (${geocodedCount})...`;
                } else {
                    console.warn("No coords for:", b.address);
                }
            } catch (err) {
                console.error("Geocode error:", err);
            }
        }
    }

    if (statusEl) statusEl.innerHTML = '<i class="fa-solid fa-check"></i> מחובר';

    // 3. Convert to GeoJSON (Only valid coords)
    const validFeatures = buildingsData
        .filter(b => b.coordinates)
        .map(b => ({
            type: 'Feature',
            properties: b,
            geometry: {
                type: 'Point',
                coordinates: b.coordinates
            }
        }));

    const geojson = {
        type: 'FeatureCollection',
        features: validFeatures
    };

    if (map.getSource('brutalist-source')) {
        map.getSource('brutalist-source').setData(geojson);
    } else {
        map.addSource('brutalist-source', {
            type: 'geojson',
            data: geojson
        });

        // Layer 1: All Buildings (Base) - Blue Glow
        map.addLayer({
            id: 'brutalist-points',
            type: 'circle',
            source: 'brutalist-source',
            paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3, 15, 8],
                'circle-color': '#00f3ff', // Electric Blue
                'circle-stroke-width': 1,
                'circle-stroke-color': '#000',
                'circle-opacity': 0.8
            }
        });

        // Layer 2: "120 List" Highlight - Gold Star/Ring
        map.addLayer({
            id: 'brutalist-120-highlight',
            type: 'circle',
            source: 'brutalist-source',
            filter: ['==', 'is_120', true],
            paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 6, 15, 14],
                'circle-color': 'transparent',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffd700', // Gold
                'circle-opacity': 1
            }
        });

        // Interactions
        setupBuildingInteractions();
    }

    // Update Totals
    updateBuildingStats();
}


function setupBuildingInteractions() {
    // Setup Popups
    map.on('click', 'brutalist-points', (e) => {
        const coordinates = e.features[0].geometry.coordinates.slice();
        const props = e.features[0].properties;

        // Initial Popup Content (Loading State)
        const popup = new mapboxgl.Popup({ className: 'dark-popup', maxWidth: '320px' })
            .setLngLat(coordinates)
            .setHTML(generatePopupHTML(props, null)) // No parcel data yet
            .addTo(map);

        // Async Fetch Parcel Data
        fetchParcelData(coordinates[0], coordinates[1]).then(parcelData => {
            if (parcelData && popup.isOpen()) {
                popup.setHTML(generatePopupHTML(props, parcelData));
            }
        });

        // Trigger Radar Effect
        highlightBuilding(coordinates);
    });

    // Cursor pointer
    map.on('mouseenter', 'brutalist-points', () => map.getCanvas().style.cursor = 'pointer');
    map.on('mouseleave', 'brutalist-points', () => map.getCanvas().style.cursor = '');
}

// Global Marker for Radar
let radarMarker = null;

function highlightBuilding(coords) {
    if (radarMarker) radarMarker.remove();

    const el = document.createElement('div');
    el.className = 'radar-marker';

    radarMarker = new mapboxgl.Marker(el)
        .setLngLat(coords)
        .addTo(map);
}

// ----------------------------------------------------
// 3. Dynamic Popup & Data Fetching Logic
// ----------------------------------------------------

async function fetchParcelData(lng, lat) {
    try {
        const url = `https://gisn.tel-aviv.gov.il/ArcGIS/rest/services/IView2/MapServer/524/query?geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&f=json`;
        const res = await fetch(url);
        const data = await res.json();

        if (data.features && data.features.length > 0) {
            return data.features[0].attributes;
        }
    } catch (e) {
        console.warn("Parcel fetch failed", e);
    }
    return null;
}

function generatePopupHTML(props, parcelData) {
    // Basic Building Data Rows
    const row = (label, val) => val ? `<tr style="border-bottom:1px solid rgba(255,255,255,0.1);"><td style="padding:4px; color:#aaa;">${label}</td><td style="padding:4px; font-weight:500;">${val}</td></tr>` : '';

    // Parcel Data (Gush/Helka)
    let parcelRows = '';
    let linksHtml = '';

    if (parcelData) {
        const gush = parcelData.ms_gush || '-';
        const helka = parcelData.ms_chelka || '-';
        const area = parcelData.ms_shetach_rashum ? parseInt(parcelData.ms_shetach_rashum) + ' מ"ר' : '-';

        parcelRows = `
            ${row('גוש', gush)}
            ${row('חלקה', helka)}
            ${row('שטח חלקה', area)}
        `;

        // Links
        const archiveUrl = `https://archive.tel-aviv.gov.il/Pages/Results.aspx?gush=${gush}&helka=${helka}`;
        const rightsUrl = `https://www5.tel-aviv.gov.il/TlvForms/Infrastructures/tlvInfoRights/Search.aspx?Gush=${gush}&Helka=${helka}`;

        linksHtml = `
            <div style="display:flex; gap:8px; margin-top:10px;">
                <a href="${archiveUrl}" target="_blank" style="flex:1; background:rgba(0, 243, 255, 0.1); border:1px solid #00f3ff; color:#00f3ff; text-align:center; padding:6px; border-radius:4px; text-decoration:none; font-size:12px; transition:0.2s;" onmouseover="this.style.background='rgba(0, 243, 255, 0.3)'" onmouseout="this.style.background='rgba(0, 243, 255, 0.1)'">
                    <i class="fa-solid fa-box-archive"></i> ארכיון
                </a>
                <a href="${rightsUrl}" target="_blank" style="flex:1; background:rgba(255, 215, 0, 0.1); border:1px solid #ffd700; color:#ffd700; text-align:center; padding:6px; border-radius:4px; text-decoration:none; font-size:12px; transition:0.2s;" onmouseover="this.style.background='rgba(255, 215, 0, 0.3)'" onmouseout="this.style.background='rgba(255, 215, 0, 0.1)'">
                    <i class="fa-solid fa-file-contract"></i> זכויות
                </a>
            </div>
        `;
    } else {
        parcelRows = `<tr><td colspan="2" style="padding:8px; text-align:center; color:#666; font-size:11px;"><i class="fa-solid fa-spinner fa-spin"></i> טוען נתוני עירייה...</td></tr>`;
    }

    return `
        <div style="font-family: 'Heebo'; text-align: right; min-width: 260px; direction:rtl;">
            ${props.image ? `<div style="width:100%; height:140px; background: #222; margin-bottom:10px; background-image: url('${props.image}'); background-size: cover; background-position: center; border-radius: 8px;"></div>` : ''}
            
            <h3 style="color: #00f3ff; margin: 0 0 4px 0; font-size: 16px;">${props.name}</h3>
            <p style="margin:0 0 10px 0; font-weight:500; font-size:12px; color:#ccc;"><i class="fa-solid fa-location-dot"></i> ${props.address}</p>
            
            ${props.is_120 ? '<div style="margin-bottom:12px; background: linear-gradient(90deg, rgba(255,215,0,0.2) 0%, transparent 100%); color: #ffd700; padding: 4px 8px; border-right: 3px solid #ffd700; font-size:12px;">⭐ <b>רשימת ה-120</b></div>' : ''}

            <!-- Technical Data Table -->
            <div style="background: rgba(255,255,255,0.03); border-radius: 6px; padding: 6px; margin-bottom:10px;">
                <table style="width:100%; border-collapse: collapse; font-size: 12px; color: #ddd;">
                    ${parcelRows}
                    ${row('אדריכל', props.architect)}
                    ${row('שנה', props.year)}
                    ${row('שימוש', props.usage)}
                    ${row('סוג שימוש', props.usage_type)}
                    ${row('סוג שימור', props.preservation_type)}
                </table>
            </div>

            ${linksHtml}

            ${props.description ? `<div style="margin-top:10px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.1); font-size:12px; line-height:1.4; color:#999;">${props.description.substring(0, 150)}${props.description.length > 150 ? '...' : ''}</div>` : ''}
        </div>
    `;
}

function updateBuildingStats() {
    // Basic counting (since we have the raw array)
    const total = buildingsData.length;
    const count120 = buildingsData.filter(b => b.is_120).length;

    // Filter logic connection
    const visibleCount = map.getLayoutProperty('brutalist-points', 'visibility') === 'none' ? 0 : total;

    document.getElementById('count-visible').innerText = visibleCount;
    document.getElementById('count-120').innerText = count120;
}

// Toggles Logic for Buildings
function setupBuildingToggles() {
    // Toggle 120 Highlight
    document.getElementById('toggle-120').addEventListener('change', (e) => {
        const val = e.target.checked ? 'visible' : 'none';
        if (map.getLayer('brutalist-120-highlight'))
            map.setLayoutProperty('brutalist-120-highlight', 'visibility', val);
    });

    // Toggle All Points
    document.getElementById('toggle-all-buildings').addEventListener('change', (e) => {
        const val = e.target.checked ? 'visible' : 'none';
        if (map.getLayer('brutalist-points'))
            map.setLayoutProperty('brutalist-points', 'visibility', val);

        // Also toggle highlight if all is off
        if (map.getLayer('brutalist-120-highlight')) {
            // Logic: if all off, highlight off. If all on, respect 120 toggle.
            // Simplification: Just toggle main points for now.
        }
    });
}

function setupSearch() {
    const input = document.getElementById('search-input');
    const resultsDiv = document.getElementById('search-results');

    input.addEventListener('input', (e) => {
        const val = e.target.value.toLowerCase().trim();

        if (val.length < 2) {
            resultsDiv.classList.remove('active');
            resultsDiv.innerHTML = '';
            return;
        }

        const matches = buildingsData.filter(b =>
            (b.name && b.name.toLowerCase().includes(val)) ||
            (b.address && b.address.toLowerCase().includes(val))
        ).slice(0, 8); // Limit to 8 results

        if (matches.length > 0) {
            resultsDiv.innerHTML = matches.map(b => `
                <div class="search-item" onclick="flyToBuilding(${b.id})">
                    <span class="search-item-name">${b.name}</span>
                    <span class="search-item-address">${b.address}</span>
                </div>
            `).join('');
            resultsDiv.classList.add('active');
        } else {
            resultsDiv.classList.remove('active');
        }
    });

    // Close on click outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-container')) {
            resultsDiv.classList.remove('active');
        }
    });
}

function flyToBuilding(id) {
    const b = buildingsData.find(item => item.id === id);
    if (b && b.coordinates) {
        // Radar Effect
        highlightBuilding(b.coordinates);

        map.flyTo({
            center: b.coordinates,
            zoom: 17,
            pitch: 45,
            speed: 1.2
        });

        // Trigger Click for Popup
        // We need to wait for fly end or just construct popup manually. 
        // Manual consturction is nicer.

        // Slightly duplicated logic but ensures popup opens even if layer not clicked
        setTimeout(() => {
            // Create a mock feature object to reuse the logic?? No, just direct popup
            // Copy-pasting the popup HTML generation for consistency or reusing it would be better.
            // For now, let's keep it simple and just show name/address
            // Or better: Simulate a click on the map at that point? Harder.
            // Let's just create a basic popup here for the search result.

            new mapboxgl.Popup({ className: 'dark-popup' })
                .setLngLat(b.coordinates)
                .setHTML(`
                <div style="font-family: 'Heebo'; text-align: right; min-width: 200px;">
                     ${b.image ? `<div style="width:100%; height:100px; background: #333; margin-bottom:5px; background-image: url('${b.image}'); background-size: cover; background-position: center;"></div>` : ''}
                    <h3 style="color: #00f3ff; margin:0;">${b.name}</h3>
                    <p style="margin:0; color:#aaa;">${b.address}</p>
                </div>
            `)
                .addTo(map);

        }, 1200);
    }
}

// Ensure map loads buildings
map.on('load', () => {
    loadBrutalistBuildings();
    setupBuildingToggles();
    setupSearch();
});


// ============================================
// GIS Configuration - Simplified
// ============================================
const gisLayerConfig = [
    // Admin Limits (Thin, precise lines)
    { id: 'blocks', layerId: 525, type: 'line', color: '#ffffff', width: 0.5, opacity: 0.3, label: 'גושים' },
    { id: 'parcels', layerId: 524, type: 'line', color: '#00f3ff', width: 1, label: 'חלקות' }, // Electric Cyan
    { id: 'subquarters', layerId: 847, type: 'line', color: '#ff00ff', width: 2, label: 'תת-רובעים' },
    { id: 'whitecity', layerId: 671, type: 'fill', color: '#ffffff', opacity: 0.1, label: 'עיר לבנה' },

    // Land Use (Glowing Fills)
    { id: 'landuse-main', layerId: 514, type: 'fill', color: '#0044ff', opacity: 0.2, label: 'יעודי קרקע ראשיים' },

    // Plans (Critical Data - Red/Orange)
    { id: 'cityplans', layerId: 528, type: 'line', color: '#ff5500', width: 2, label: 'תב"ע' },
    { id: 'preservation', layerId: 682, type: 'fill', color: '#00ff44', opacity: 0.4, label: 'שימור' }
];

async function toggleGISLayer(configId) {
    const config = gisLayerConfig.find(c => c.id === configId);
    if (!config) return;

    const sourceId = `source-${config.id}`;
    const layerId = `layer-${config.id}`;

    if (!map.getSource(sourceId)) {
        const url = `https://gisn.tel-aviv.gov.il/ArcGIS/rest/services/IView2/MapServer/${config.layerId}/query?where=1%3D1&outFields=*&f=geojson&resultRecordCount=2000`;

        try {
            const response = await fetch(url);
            const data = await response.json();

            map.addSource(sourceId, { type: 'geojson', data: data });

            const paint = {};
            if (config.type === 'line') {
                paint['line-color'] = config.color;
                paint['line-width'] = config.width || 1;
                paint['line-opacity'] = config.opacity || 0.8;
            } else if (config.type === 'fill') {
                paint['fill-color'] = config.color;
                paint['fill-opacity'] = config.opacity || 0.3;
                paint['fill-outline-color'] = config.color;
            }

            map.addLayer({
                'id': layerId,
                'type': config.type,
                'source': sourceId,
                'layout': { 'visibility': 'visible' },
                'paint': paint
            });

        } catch (err) {
            console.error(`Failed to load ${config.label}`, err);
            const checkbox = document.getElementById(`toggle-${config.id}`);
            if (checkbox) checkbox.checked = false;
        }
    } else {
        const visibility = map.getLayoutProperty(layerId, 'visibility');
        map.setLayoutProperty(layerId, 'visibility', visibility === 'visible' ? 'none' : 'visible');
    }
}

function setupGISToggles() {
    gisLayerConfig.forEach(config => {
        const toggleId = `toggle-${config.id}`;
        const checkbox = document.getElementById(toggleId);
        if (checkbox) {
            const newCheckbox = checkbox.cloneNode(true);
            checkbox.parentNode.replaceChild(newCheckbox, checkbox);

            newCheckbox.addEventListener('change', () => {
                toggleGISLayer(config.id);
            });
        }
    });
}
map.on('load', setupGISToggles);


// ============================================
// DASHBOARD LOGIC (Reactive)
// ============================================

let dashboardCharts = {};

function toggleDashboard() {
    const el = document.getElementById('dashboard-panel');
    const isActive = el.classList.contains('active');

    if (isActive) {
        el.classList.remove('active');
    } else {
        el.classList.add('active');
        renderDashboard();
    }
}
window.toggleDashboard = toggleDashboard;

function renderDashboard() {
    // 1. Filter Data for "120 List" only (as requested)
    const data = buildingsData.filter(b => b.is_120);

    // 2. Calculate Stats
    document.getElementById('dash-total').innerText = buildingsData.length;
    document.getElementById('dash-120').innerText = data.length;

    // Avg Year
    const years = data.map(b => parseInt(b.year)).filter(y => y > 1900 && y < 2025);
    const avgYear = years.reduce((a, b) => a + b, 0) / years.length;
    document.getElementById('dash-avg-year').innerText = Math.round(avgYear) || '-';

    // 3. Prepare Chart Data

    // Usage Distribution (Top 5 + Others)
    const usageCounts = {};
    data.forEach(b => {
        let u = b.usage || 'לא ידוע';
        usageCounts[u] = (usageCounts[u] || 0) + 1;
    });

    // Year Distribution (Decades)
    const yearCounts = {};
    years.forEach(y => {
        const decade = Math.floor(y / 10) * 10;
        yearCounts[decade] = (yearCounts[decade] || 0) + 1;
    });

    // Preservation Type
    const presCounts = {};
    data.forEach(b => {
        const p = b.preservation_type || 'אחר';
        presCounts[p] = (presCounts[p] || 0) + 1;
    });

    // 4. Render Charts
    initChart('chart-years', 'bar', 'שנות בנייה', Object.keys(yearCounts).sort(), Object.values(yearCounts), '#00f3ff');
    initChart('chart-usage', 'doughnut', 'שימוש', Object.keys(usageCounts), Object.values(usageCounts), ['#00f3ff', '#ffd700', '#ff00ff', '#ffffff', '#00ff44']);
    initChart('chart-preservation', 'pie', 'סוג שימור', Object.keys(presCounts), Object.values(presCounts), ['#00ff44', '#00f3ff', '#ff5500']);
}

function initChart(canvasId, type, label, labels, data, colors) {
    const ctx = document.getElementById(canvasId).getContext('2d');

    // Destroy existing
    if (dashboardCharts[canvasId]) {
        dashboardCharts[canvasId].destroy();
    }

    // Modern Config (Minimalist)
    dashboardCharts[canvasId] = new Chart(ctx, {
        type: type,
        data: {
            labels: labels,
            datasets: [{
                label: label,
                data: data,
                backgroundColor: Array.isArray(colors) ? colors.map(c => hexToRgba(c, 0.7)) : hexToRgba(colors, 0.7),
                borderColor: colors,
                borderWidth: 0,
                borderRadius: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: type !== 'bar', // Hide legend for bars
                    position: 'right',
                    labels: { color: '#666', boxWidth: 10, font: { family: 'Inter', size: 10 } }
                }
            },
            scales: type === 'bar' ? {
                y: {
                    beginAtZero: true,
                    grid: { color: '#222', drawBorder: false }, // Subtle grid
                    ticks: { color: '#666', font: { size: 10 } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#666', font: { size: 10 } }
                }
            } : {
                // No scales for pie/doughnut
                x: { display: false },
                y: { display: false }
            },
            onClick: (e, items) => {
                if (items.length > 0) {
                    const idx = items[0].index;
                    const val = labels[idx];
                    console.log(`Filter Map by ${label}: ${val}`);
                    filterMapByDashboard(label, val);
                    // toggleDashboard(); // Don't close, keep context
                }
            }
        }
    });
}

function hexToRgba(hex, alpha) {
    if (Array.isArray(hex)) return hex[0]; // Fallback
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function filterMapByDashboard(category, value) {
    // Reactive Filter Logic
    let filter;

    // Always keep 120 filter as base if we are drilling down into 120 list
    const baseFilter = ['==', 'is_120', true];

    if (category === 'שנות בנייה') {
        const startYear = parseInt(value);
        filter = ['all',
            baseFilter,
            ['>=', ['to-number', ['get', 'year']], startYear],
            ['<', ['to-number', ['get', 'year']], startYear + 10]
        ];
    } else if (category === 'שימוש') {
        filter = ['all', baseFilter, ['==', ['get', 'usage'], value]];
    } else if (category === 'סוג שימור') {
        filter = ['all', baseFilter, ['==', ['get', 'preservation_type'], value]];
    }

    if (filter) {
        // Apply filter to points and highlight layer
        map.setFilter('brutalist-points', filter);
        map.setFilter('brutalist-120-highlight', filter);

        // Notify User
        new mapboxgl.Popup({ className: 'dark-popup', closeButton: false })
            .setLngLat(map.getCenter())
            .setHTML(`<div style="padding:10px; color:#00f3ff; text-align:center;">סינון פעיל: ${value} <br> <button onclick="resetMapFilter()" style="margin-top:5px; background:#333; color:#fff; border:none; padding:4px 8px; cursor:pointer; border-radius:4px;">נקה סינון</button></div>`)
            .addTo(map);
    }
}

function resetMapFilter() {
    map.setFilter('brutalist-points', null);
    map.setFilter('brutalist-120-highlight', ['==', 'is_120', true]);
    map._popups.forEach(p => p.remove());
}

// ============================================
// CLUSTERING LOGIC (DBSCAN - Proximity Based)
// ============================================

let isClusteringActive = false;
let currentDist = 100; // meters

function toggleClustering() {
    isClusteringActive = !isClusteringActive;

    const btn = document.getElementById('btn-cluster');
    const controls = document.getElementById('cluster-controls');

    if (isClusteringActive) {
        btn.classList.add('active');
        btn.style.color = 'var(--accent)';
        btn.style.borderColor = 'var(--accent)';
        controls.classList.add('active');

        // Run Initial Clustering
        runClustering(currentDist);
    } else {
        btn.classList.remove('active');
        btn.style.color = '';
        btn.style.borderColor = '';
        controls.classList.remove('active');

        // Reset Map Colors
        map.setPaintProperty('brutalist-points', 'circle-color', '#00f3ff');
        map.setPaintProperty('brutalist-120-highlight', 'circle-stroke-color', '#ffd700');
    }
}
window.toggleClustering = toggleClustering;

function updateK(val) {
    currentDist = parseInt(val);
    document.getElementById('k-value').innerText = currentDist;
    if (isClusteringActive) {
        runClustering(currentDist);
    }
}
window.updateK = updateK;

function runClustering(distMeters) {
    // 1. Prepare Data
    const points = buildingsData.filter(b => b.coordinates).map(b => ({
        id: b.id,
        coords: b.coordinates
    }));

    if (points.length === 0) return;

    // 2. DBSCAN Algorithm
    // MinPoints = 3 (Clusters must have at least 3 buildings to form)
    const assignments = dbscan(points, distMeters, 3);

    // 3. Update Map
    visualizeClusters(assignments);
}

// Haversine Distance Helper
function getDistance(coord1, coord2) {
    const R = 6371e3; // Earth radius in meters
    const phi1 = coord1[1] * Math.PI / 180;
    const phi2 = coord2[1] * Math.PI / 180;
    const dPhi = (coord2[1] - coord1[1]) * Math.PI / 180;
    const dLambda = (coord2[0] - coord1[0]) * Math.PI / 180;

    const a = Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
        Math.cos(phi1) * Math.cos(phi2) *
        Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

function dbscan(points, epsilon, minPts) {
    // Cluster ID: -1 (Noise), 0+ (Cluster)
    let clusterIdx = 0;
    const visited = new Set();
    const assignments = {}; // PointID -> ClusterID

    for (let i = 0; i < points.length; i++) {
        const point = points[i];
        if (visited.has(point.id)) continue;

        visited.add(point.id);

        // Find Neighbors
        const neighbors = regionQuery(points, point, epsilon);

        if (neighbors.length < minPts) {
            assignments[point.id] = -1; // Noise
        } else {
            // New Cluster
            clusterIdx++;
            expandCluster(points, point, neighbors, clusterIdx, epsilon, minPts, visited, assignments);
        }
    }

    // Store max cluster ID for coloring logic
    assignments.maxClusterId = clusterIdx;
    return assignments;
}

function regionQuery(points, centerPoint, epsilon) {
    const neighbors = [];
    for (const p of points) {
        if (getDistance(centerPoint.coords, p.coords) <= epsilon) {
            neighbors.push(p);
        }
    }
    return neighbors;
}

function expandCluster(points, centerPoint, neighbors, clusterIdx, epsilon, minPts, visited, assignments) {
    assignments[centerPoint.id] = clusterIdx;

    for (let i = 0; i < neighbors.length; i++) {
        const neighbor = neighbors[i];

        if (!visited.has(neighbor.id)) {
            visited.add(neighbor.id);
            const newNeighbors = regionQuery(points, neighbor, epsilon);

            if (newNeighbors.length >= minPts) {
                for (let n of newNeighbors) {
                    if (!neighbors.includes(n)) neighbors.push(n);
                }
            }
        }

        if (assignments[neighbor.id] === undefined || assignments[neighbor.id] === -1) {
            assignments[neighbor.id] = clusterIdx;
        }
    }
}

function visualizeClusters(assignments) {
    const maxId = assignments.maxClusterId || 0;

    // Generate Colors for clusters
    const colors = [];
    for (let i = 1; i <= maxId; i++) {
        // High saturation, varying hue
        colors.push(`hsl(${Math.floor(i * (360 / maxId))}, 100%, 50%)`);
    }

    const geojson = map.getSource('brutalist-source')._data;

    geojson.features.forEach(f => {
        const cId = assignments[f.properties.id];
        f.properties.cluster_id = cId !== undefined ? cId : -1;
    });

    map.getSource('brutalist-source').setData(geojson);

    // Update Layer Paint
    const colorExpression = ['match', ['get', 'cluster_id']];

    // Noise (-1) -> Grey/Black
    colorExpression.push(-1);
    colorExpression.push('#444444');

    for (let i = 1; i <= maxId; i++) {
        colorExpression.push(i);
        colorExpression.push(colors[i - 1]);
    }
    colorExpression.push('#ccc');

    map.setPaintProperty('brutalist-points', 'circle-color', colorExpression);
    map.setPaintProperty('brutalist-120-highlight', 'circle-stroke-color', colorExpression);
}

