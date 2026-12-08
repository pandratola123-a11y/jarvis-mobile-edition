// ===== 1. API KEY & SMART MODELS =====

let API_KEY = localStorage.getItem("jarvis_key");

if (!API_KEY || !API_KEY.trim()) {
  API_KEY = prompt("Welcome to JARVIS! Enter your Gemini API KEY:");

  if (API_KEY && API_KEY.trim()) {
    API_KEY = API_KEY.trim();
    localStorage.setItem("jarvis_key", API_KEY);
    alert("JARVIS API Key saved successfully!");
  } else {
    API_KEY = "";
    alert("Gemini API Key is required to use JARVIS!");
  }
}


const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash-latest",
  "gemini-3.0-pro"
];


// ===== 2. IMPROVED MEMORY SYSTEM =====

let MEMORY = [];

try {
  const savedMemory = localStorage.getItem("jarvis_memory");
  MEMORY = savedMemory ? JSON.parse(savedMemory) : [];

  if (!Array.isArray(MEMORY)) {
    MEMORY = [];
  }
} catch (error) {
  console.error("Memory loading error:", error);
  MEMORY = [];
}

const chatDiv = document.getElementById("chat");
const promptInput = document.getElementById("prompt");

// Save Memory
function saveMemory() {
  try {
    localStorage.setItem("jarvis_memory", JSON.stringify(MEMORY));
  } catch (error) {
    console.error("Memory saving error:", error);
    alert("JARVIS Memory could not be saved!");
  }
}

// Render Old Chats
function renderMemory() {
  if (!chatDiv) return;

  chatDiv.innerHTML = "";

  MEMORY.forEach(m => {
    const div = document.createElement("div");
    div.className = "msg " + m.role;

    div.innerText =
      `${m.role === "user" ? "YOU" : "J.A.R.V.I.S"}: ${m.text}`;

    chatDiv.appendChild(div);
  });

  chatDiv.scrollTop = chatDiv.scrollHeight;
}

// Add New Message
function add(text, role) {
  if (!chatDiv) return;

  const div = document.createElement("div");
  div.className = "msg " + role;
  div.innerText = text;

  chatDiv.appendChild(div);
  chatDiv.scrollTop = chatDiv.scrollHeight;
}

// Fetch Internet Data with Timeout
async function fetchToolJson(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal
    });

    if (!res.ok) {
      throw new Error("HTTP " + res.status);
    }

    return await res.json();

  } finally {
    clearTimeout(id);
  }
}

// Load Previous Chats
renderMemory();

 // ===== 3. TOOLS (REAL DATA) - UPDATED GPS =====
let FAV_SONG = localStorage.getItem("jarvis_fav_song") || "";
let USER_CITY = localStorage.getItem("jarvis_city") || "Rayagada";

// NEW TOOL - REAL GPS + COMPASS + WEATHER (Latitude, Altitude, Heading)
const getLiveGPSWeather = () => {
  return new Promise(async (resolve) => {
    if (!navigator.geolocation) {
      resolve("GPS supported nahi hai is device me.");
      return;
    }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const alt = pos.coords.altitude ? `${pos.coords.altitude.toFixed(0)}m` : "N/A";
        const acc = pos.coords.accuracy.toFixed(0);
        let heading = pos.coords.heading ? `${pos.coords.heading.toFixed(0)}°` : "N/A (moving par milega)";

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia/Kolkata`;
        const data = await fetchToolJson(url);
        const c = data.current;
        const d = data.daily;

        let cond = "Clear";
        if(c.weather_code > 1 && c.weather_code < 4) cond = "Partly Cloudy";
        if(c.weather_code >= 45) cond = "Cloudy / Rainy";

        resolve(`REAL GPS LOCATION: Lat ${lat.toFixed(4)}, Lon ${lon.toFixed(4)}, Alt ${alt}, Accuracy ${acc}m, Compass Heading ${heading}. WEATHER: ${c.temperature_2m}°C, ${cond}, Wind ${c.wind_speed_10m}km/h, Max Today ${d.temperature_2m_max[0]}°C`);
      } catch (e) {
        resolve(`GPS mil gaya Lat ${pos.coords.latitude}, Lon ${pos.coords.longitude} par weather fail.`);
      }
    }, (err) => {
      resolve(`GPS Permission do Boss! Error: ${err.message}`);
    }, { enableHighAccuracy: true, timeout: 10000 });
  });
};

async function handleTools(text){
  const lower = text.toLowerCase();
  if(lower.includes("weather") || lower.includes("mausam")){
    return await getLiveGPSWeather();
  }
  if(lower.includes("song") || lower.includes("play")){
    if(FAV_SONG) window.open(FAV_SONG, '_blank');
    return FAV_SONG ? `Playing your fav song...` : `Kaunsa gaana bajau?`;
  }
  return null;
}


// ===== 3.5. SMART AGENT MODE ENGINE =====

const AGENT_TOOLS = {

  // REAL DATE & TIME
  time: async () => {
    try {
      const res = await fetchToolJson(
        "https://worldtimeapi.org/api/timezone/Asia/Kolkata",
        {},
        10000
      );

      const now = new Date(res.datetime);

      return `
CURRENT DATE & TIME:
${now.toLocaleString("en-IN", {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Asia/Kolkata"
})}
Timezone: Asia/Kolkata (IST)
      `.trim();

    } catch (error) {
      const now = new Date();

      return `Local device date and time (IST):
${now.toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata"
})}`;
    }
  },

  // LATEST GPS LOCATION
  location: async () => {
    return await getLocationDetails();
  },

  // LATEST WEATHER
  weather: async () => {
    return await getLiveGPSWeather();
  },

  // SYSTEM STATUS
  system: async () => {
    return `
SYSTEM INFORMATION:
Browser Online: ${navigator.onLine ? "Yes" : "No"}
GPS Status: ${gpsStatus}
GPS Available: ${latestGPS ? "Yes" : "No"}
App Visibility: ${document.visibilityState}
      `.trim();
  }
};


// ===== AGENT REQUEST DETECTION =====

function isAgentModeRequest(text = "") {

  const t = text.toLowerCase();

  const commands = [
    "morning briefing",
    "daily briefing",
    "full briefing",
    "briefing",
    "aaj ka",
    "today's update",
    "today update",
    "mera update",
    "weather report",
    "location report",
    "system report"
  ];

  return commands.some(command => t.includes(command));
}


// ===== RUN AGENT =====

async function runAgent(goal) {

  add(
    "J.A.R.V.I.S: Real-time information collect kar raha hoon Boss...",
    "ai"
  );

  const [timeData, locationData, weatherData, systemData] =
    await Promise.all([
      AGENT_TOOLS.time(),
      AGENT_TOOLS.location(),
      AGENT_TOOLS.weather(),
      AGENT_TOOLS.system()
    ]);

  const finalPrompt = `
USER REQUEST:
${goal}

LIVE INFORMATION:

1. DATE AND TIME:
${timeData}

2. CURRENT LOCATION:
${locationData}

3. CURRENT WEATHER:
${weatherData}

4. SYSTEM STATUS:
${systemData}

IMPORTANT INSTRUCTIONS:

- Answer in natural Hinglish using English letters.
- Use only the live information supplied above.
- Never invent GPS coordinates, weather or date.
- If GPS or weather is unavailable, clearly mention it.
- Explain location and weather in simple language.
- Include temperature, humidity, wind and rain forecast
  whenever available.
- Include today's date and current time.
- Do not show square brackets.
- Do not claim background GPS is working unless status confirms it.

FORMAT:

### Date & Time
### Current Location
### GPS Information
### Weather & Environment
### System Status

Give a helpful and natural response.
`;

  return await callGemini(finalPrompt);
}


// ===== 4. CORE BRAIN (IMPROVED GEMINI AI) =====

async function callGemini(
  text,
  imageBase64 = null,
  imageMimeType = "image/jpeg"
) {

  // Check API Key
  if (!API_KEY || !API_KEY.trim()) {
    throw new Error(
      "Gemini API Key missing! Please enter your API Key."
    );
  }

  // Prepare recent conversation history
  const recentMemory = MEMORY.slice(-20);

  const contents = recentMemory.map(m => ({
    role: m.role === "user" ? "user" : "model",
    parts: [{ text: String(m.text || "") }]
  }));

  // Prepare current message
  const currentParts = [
    { text: String(text || "") }
  ];

  // Add image if available
  if (imageBase64) {
    currentParts.push({
      inline_data: {
        mime_type: imageMimeType,
        data: imageBase64
      }
    });
  }

  contents.push({
    role: "user",
    parts: currentParts
  });

  // Try available Gemini models one by one
  const errors = [];

  for (const MODEL of MODELS) {

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      30000
    );

    try {

      console.log("JARVIS AI Model:", MODEL);

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(API_KEY)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: contents,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2048
            }
          }),
          signal: controller.signal
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error?.message || `HTTP Error ${res.status}`
        );
      }

      const candidate = data.candidates?.[0];

      if (!candidate) {
        throw new Error(
          data.promptFeedback?.blockReason ||
          "No response received from Gemini."
        );
      }

      const reply = candidate.content?.parts
        ?.filter(part => typeof part.text === "string")
        .map(part => part.text)
        .join("\n");

      if (!reply || !reply.trim()) {
        throw new Error(
          "Gemini returned an empty response."
        );
      }

      console.log("JARVIS AI Success:", MODEL);

      return reply.trim();

    } catch (error) {

      const message = error.name === "AbortError"
        ? "Request timed out"
        : error.message;

      console.error(`${MODEL} failed:`, message);

      errors.push(`${MODEL}: ${message}`);

    } finally {

      clearTimeout(timeout);

    }
  }

  throw new Error(
    "All Gemini models failed:\n" + errors.join("\n")
  );
}

 // ===== 5. MAIN EXECUTE FUNCTION (CORRECTED - TOOL FIRST) =====
async function execute() {
  const text = promptInput.value.trim();
  if (!text && !window.tempImage) return;

  const displayText = text || "What do you see? Describe this image.";
  
  MEMORY.push({ role: "user", text: displayText });
  renderMemory();
  add(`J.A.R.V.I.S: ${displayText}`, 'user');
  promptInput.value = "";
  document.getElementById("status").innerText = "BRAIN: PROCESSING...";

  try {
    let reply = null;

    // STEP 1: AGENT MODE CHECK - SABSE PEHLE
    if (isAgentModeRequest(displayText)) {
      document.getElementById("status").innerText = "BRAIN: AGENT MODE...";
      reply = await runAgent(displayText);
    } else {
      // STEP 2: NORMAL TOOLS CHECK
      const toolResult = await handleTools(displayText);
      if (toolResult) {
        reply = toolResult;
      } else {
        // STEP 3: TABHI GEMINI PE JAO
        reply = await callGemini(displayText, window.tempImage || null);
      }
    }

    MEMORY.push({ role: "model", text: reply });
    saveMemory();
    renderMemory();
    add(`J.A.R.V.I.S: ${reply}`, 'ai');
    speak(reply);
    document.getElementById("status").innerText = "BRAIN: ONLINE";
    document.getElementById("status").style.color = "#0f0";
  } catch (err) {
    document.getElementById("status").innerText = "ERROR";
    add(`J.A.R.V.I.S: ERROR: ${err.message}`, 'ai');
  }
  window.tempImage = null;
}

document.getElementById("send-btn").onclick = execute;
promptInput.addEventListener("keypress", e => { if(e.key === 'Enter') execute(); });
document.getElementById("clear-btn").onclick = () => {
  if(confirm("Clear Memory?")) {
    MEMORY = [];
    saveMemory();
    chatDiv.innerHTML = "SYSTEM: Memory Cleared";
    localStorage.removeItem("jarvis_memory");
  }
};


// ===== 6. ADVANCED VOICE & VISION SYSTEM =====

const micBtn = document.getElementById("mic-btn");
const imgBtn = document.getElementById("img-btn");
const imgInput = document.getElementById("img-input");

let recognition = null;
let isListening = false;

// ===== VOICE LANGUAGE SETTINGS =====

// Available: en-IN, hi-IN, te-IN, or-IN
let VOICE_LANGUAGE =
  localStorage.getItem("jarvis_voice_language") || "en-IN";

function setVoiceLanguage(language) {

  const supported = ["en-IN", "hi-IN", "te-IN", "or-IN"];

  if (!supported.includes(language)) {
    return "Language not supported.";
  }

  VOICE_LANGUAGE = language;

  localStorage.setItem("jarvis_voice_language", language);

  if (recognition) {
    recognition.lang = language;
  }

  return "Voice language changed to " + language;
}


// ===== SPEECH RECOGNITION =====

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

if (SpeechRecognition) {

  recognition = new SpeechRecognition();

  recognition.lang = VOICE_LANGUAGE;
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {

    isListening = true;

    if (micBtn) micBtn.classList.add("active");

    const status = document.getElementById("status");

    if (status) status.innerText = "JARVIS: LISTENING...";
  };

  recognition.onresult = (event) => {

    const transcript =
      event.results[event.resultIndex][0].transcript.trim();

    if (transcript) {
      promptInput.value = transcript;
      execute();
    }
  };

  recognition.onerror = (event) => {

    console.error("Voice Recognition Error:", event.error);

    const status = document.getElementById("status");

    if (status) {
      status.innerText =
        event.error === "not-allowed"
          ? "MICROPHONE PERMISSION DENIED"
          : "VOICE ERROR: " + event.error;
    }
  };

  recognition.onend = () => {

    isListening = false;

    if (micBtn) micBtn.classList.remove("active");
  };

} else {

  console.warn("Speech Recognition is not supported.");

  if (micBtn) micBtn.disabled = true;
}


// ===== MICROPHONE BUTTON =====

if (micBtn) {

  micBtn.onclick = () => {

    if (!recognition) {
      alert("Boss, speech recognition is not supported in this browser.");
      return;
    }

    if (isListening) {
      recognition.stop();
      return;
    }

    try {
      recognition.lang = VOICE_LANGUAGE;
      recognition.start();
    } catch (error) {
      console.error("Mic Start Error:", error);
    }
  };
}


// ===== IMAGE VISION SYSTEM =====

if (imgBtn && imgInput) {

  imgBtn.onclick = () => {
    imgInput.click();
  };

  imgInput.onchange = (event) => {

    const file = event.target.files[0];

    if (!file) return;

    // Image validation
    if (!file.type.startsWith("image/")) {
      alert("Boss, please select a valid image.");
      imgInput.value = "";
      return;
    }

    // 10 MB image limit
    if (file.size > 10 * 1024 * 1024) {
      alert("Boss, image size must be under 10 MB.");
      imgInput.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = (ev) => {

      const result = ev.target.result;

      window.tempImage = result.split(",")[1];

      window.tempImageMimeType = file.type;

      promptInput.value =
        "Describe this image in detail. Tell me what you can see.";

      execute();
    };

    reader.onerror = () => {
      alert("Boss, image could not be loaded.");
    };

    reader.readAsDataURL(file);
  };
}


// ===== AI VOICE RESPONSE SYSTEM =====

function speak(text, language = VOICE_LANGUAGE) {

  if (!("speechSynthesis" in window)) {
    console.warn("Speech synthesis not supported.");
    return;
  }

  // Stop previous speech
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.lang = language;
  utterance.rate = 0.9;
  utterance.pitch = 0.9;
  utterance.volume = 1;

  const voices = window.speechSynthesis.getVoices();

  const languageCode = language.split("-")[0];

  const selectedVoice = voices.find(
    voice => voice.lang.toLowerCase() === language.toLowerCase()
  ) || voices.find(
    voice => voice.lang.toLowerCase().startsWith(languageCode)
  );

  if (selectedVoice) {
    utterance.voice = selectedVoice;
  }

  utterance.onstart = () => {
    console.log("JARVIS Voice Started");
  };

  utterance.onerror = (event) => {
    console.error("JARVIS Voice Error:", event.error);
  };

  window.speechSynthesis.speak(utterance);
}

// Load available device voices
if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    console.log(
      "JARVIS Available Voices:",
      window.speechSynthesis.getVoices()
    );
  };
}

