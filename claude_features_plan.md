# Phase 5: Innovative Features Architecture & Implementation Plan
**For Claude / Developer Reference**

This document outlines the architecture and implementation steps for two innovative flagship features for the Street-Smart Citizen Rights RAG application: **Panic Button (Live Encounter Mode)** and **Challan OCR Audit**.

---

## 🚨 Feature 1: "Panic Button" Live Encounter Mode

**Objective:** A discreet, real-time guardian mode. When pulled over, the user hits a massive red SOS button. The app continuously listens to the conversation (STT), analyzes it against the Motor Vehicles Act using RAG, and provides haptic feedback (vibration) and large flashing text alerts if the cop lies or violates rights.

### Frontend Implementation (React / Vite)
1. **UI Components:**
   - Add a prominent, floating "SOS / Panic Mode" button.
   - When active, the UI switches to a dark, high-contrast "Live Mode" screen.
2. **Web Speech API (STT):**
   - Initialize `window.SpeechRecognition` with `continuous = true` and `interimResults = true`.
   - Set language to `en-IN` (capable of understanding Hinglish).
   - Buffer the transcript locally. Every ~5-8 seconds, flush the new transcript buffer to the backend.
3. **Alert Mechanisms:**
   - **Haptics:** Use `navigator.vibrate([300, 100, 300])` when a critical alert is received from the backend.
   - **Visuals:** Flash the background (e.g., dark red) and display massive, easily readable text (e.g., "COP IS LYING: HELMET FINE IS ₹1000, NOT ₹5000").
   - **Audio:** STRICTLY STT (Speech-to-Text) ONLY. **No TTS (Text-to-Speech)** to keep the app discreet and avoid provoking the officer.

### Backend Implementation (FastAPI)
1. **New Endpoint:** `POST /api/analyze-encounter`
2. **Input:** `{ "transcript_chunk": "sir 5000 fine lagega helmet ka..." }`
3. **RAG Integration:**
   - Pass the transcript chunk through the existing Hybrid Retriever (FAISS + BM25).
   - Use a specialized, ultra-fast LLM prompt (e.g., using `llama-3.3-70b-versatile` or `llama-3.1-8b-instant` for speed):
     *Prompt:* *"You are analyzing a live audio transcript of a traffic stop in India. Extract any fines demanded or sections mentioned. Check against the provided MVA context. If the cop is demanding a bribe, inflating a fine, or seizing documents illegally, reply ONLY with a short, punchy alert (under 15 words) starting with '🚨 ALERT:'. If everything is legal, reply 'SAFE'."*
4. **Output:** Return the alert text or null.

---

## 📸 Feature 2: Challan OCR Audit

**Objective:** Users upload a photo of a physical ticket (challan) or a screenshot of an e-challan SMS. The system extracts the text, audits the fine against the RAG database, and alerts the user if they are being overcharged.

### Frontend Implementation (React / Vite)
1. **UI Components:**
   - A new "Audit Challan" tab/button.
   - A file input `accept="image/*"` that allows capturing from the camera or uploading from the gallery.
   - Loading state with a "Scanning document..." spinner.
2. **Result Display:**
   - Show a "Verdict Card" comparing: **Charged Fine** vs. **Legal Maximum Fine**.
   - Show a giant graphic: ✅ "VALID" or ❌ "FRAUD / OVERCHARGED".
   - Include a button: "How to contest this in Lok Adalat/Court".

### Backend Implementation (FastAPI)
1. **New Endpoint:** `POST /api/audit-challan` (Accepts `multipart/form-data` image upload).
2. **OCR Pipeline:**
   - Convert the uploaded image to Base64.
   - Use the Groq Vision API (Model: `llama-3.2-90b-vision-preview` or `llama-3.2-11b-vision-preview`) to perform OCR and structured extraction in one go.
   - *Vision Prompt:* *"Extract the following from this traffic ticket: 1. Section numbers applied, 2. Fine amount demanded, 3. Offence description. Return as JSON."*
3. **RAG Audit Pipeline:**
   - Take the extracted Section/Offence and run it through the Hybrid Retriever.
   - Pass the retrieved context + the extracted JSON to the LLM agent.
   - *Audit Prompt:* *"Compare the extracted charged fine against the legal fine in the context. Is the user being overcharged? Calculate the difference. Write a 2-line verdict."*
4. **Output:** Return structured JSON containing `extracted_data`, `legal_data`, `is_valid` boolean, and `advice_text`.

---

## 📝 Developer Notes for Claude
- Both features should utilize the existing `get_chain()` singleton structure in `backend/server.py` to maintain memory efficiency.
- Keep the Groq API key usage localized to the backend.
- Ensure the frontend gracefully degrades if the user hasn't granted microphone or camera permissions.
- Focus on mobile-first CSS for these features, as users will be using them on the road.
