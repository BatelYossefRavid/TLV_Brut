// Data Loader for Brutalist Buildings
// Fetches the JSON file and maps it to our app structure

const EMERGENCY_DATA = [
    { "שם המבנה": "שגרירות צרפת (דמו)", "כתובת": "הירקון 112", "רשימת ה 120": "1", "image": "embassy", "description": "נתוני חירום - הטעינה נכשלה" },
    { "שם המבנה": "מגדל שלום (דמו)", "כתובת": "אחד העם 9", "רשימת ה 120": "0", "image": "shalom", "description": "נתוני חירום - הטעינה נכשלה" }
];

async function loadBuildingsRaw() {
    try {
        console.log("Attempting to fetch buildings.json...");
        const response = await fetch('buildings.json');

        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        const rawData = await response.json();
        console.log("JSON Parsed Successfully. Items:", rawData.length);
        return parseBuildings(rawData);

    } catch (error) {
        console.error("Critical Error Loading Data:", error);

        // VISIBLE ERROR FEEDBACK FOR USER
        const statusEl = document.getElementById('connection-status');
        if (statusEl) {
            statusEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="color:orange"></i> שגיאת טעינה (ראה קונסול)`;
            statusEl.title = error.message;
        }

        // Fallback
        console.warn("Using Emergency Fallback Data");
        return parseBuildings(EMERGENCY_DATA);
    }
}

const IMAGE_FILE_MAP = {
    "1-103": "1-103.jpg",
    "1-104": "1-104.tif",
    "1-105": "1-105.jpg",
    "1-106": "1-106.jpg",
    "1-107": "1-107.jpg",
    "1-108": "1-108.jpg",
    "1-109": "1-109.jpg",
    "1-110": "1-110.jpg",
    "1-111": "1-111.jpg",
    "1-112": "1-112.jpg",
    "1-115": "1-115.jpg",
    "1-116": "1-116.jpg",
    "1-117": "1-117.jpg",
    "1-118": "1-118.png",
    "1-119": "1-119.jpg",
    "1-120": "1-120.jpg",
    "1-121": "1-121.jpg",
    "1-122": "1-122.jpg",
    "1-123": "1-123.png",
    "1-124": "1-124.png",
    "1-201": "1-201.png",
    "1-202": "1-202.jpg",
    "1-203": "1-203.jpg",
    "1-204": "1-204.jpg",
    "1-205": "1-205.jpg",
    "1-207": "1-207.jpg",
    "1-208": "1-208.jpg",
    "1-209": "1-209.png",
    "1-301": "1-301.emf",
    "1-303": "1-303.jpg",
    "1-304": "1-304.png",
    "1-305": "1-305.emf",
    "1-306": "1-306.jpg",
    "1-307": "1-307.png",
    "1-308": "1-308.emf",
    "1-310": "1-310.jpg",
    "1-311": "1-311.jpg"
};

function parseBuildings(data) {
    return data.map((item, index) => {
        // Normalizing the "120 List" value
        const list120Val = String(item["רשימת ה 120"] || "").trim();
        const is120 = ["1", "2", "3", "מופת"].some(v => list120Val.includes(v));

        // Exact Image Match
        const imgKey = String(item["צילום"] || "").trim();
        const imgFile = IMAGE_FILE_MAP[imgKey];
        const finalImage = imgFile ? `images/${imgFile}` : "";

        return {
            id: index + 1,
            name: item["שם המבנה"] || "ללא שם",
            address: item["כתובת"] || "",

            // New Requested Fields
            usage: item["שימוש"] || "",
            usage_type: item["סוג השימוש"] || "",
            plan_promotion: item["שלב 2 קידום תוכנית"] || "",
            typology: item["טיפולוגיה אדריכלית"] || "",
            preservation_type: item["סוג שימור"] || "",
            quarter: item["רובע"] || "",
            texture: item["מרקם לשימור תוכנית המתאר"] || "",
            architect: item["אדריכלים"] || "",
            year: item["שנה"] || "",

            is_120: is120,
            description: item["הערות לאתר"] || item["הערות מח שימור"] || "",
            image: finalImage,
            coordinates: null,
            original_data: item
        };
    });
}
