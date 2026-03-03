# Implementation Plan: Street-Smart Citizen Rights RAG

## Overview
This document outlines the step-by-step technical implementation of the highly localized, fast-response Retrieval-Augmented Generation (RAG) web app designed to advise citizens of their rights and penalties based on the Indian Motor Vehicle Act.

## Phase 1: Data Acquisition & Scraping
**Goal:** Gather and clean raw legal text, focusing on the Indian Motor Vehicle Act penalties.
**Steps:**
1. Initialize a Python virtual environment and install lightweight scraping tools (e.g., `crawl4ai` or `beautifulsoup4`, `requests`).
2. Target reliable public URLs containing traffic rule penalty tables (e.g., state traffic police websites or India Code).
3. If documents are in PDF format, use `PyPDF2` to extract text.
4. Clean the text, ensuring sections and fine amounts are highly structured (Markdown format works best).
5. Save the structured text to `data/raw/vehicle_act.md`.
6. **Checkpoint:** Print a sub-section of the data and wait for user approval.

## Phase 2: LangChain & RAG Pipeline Setup
**Goal:** Build the retrieval system and integrate the Groq LLM with the street-smart persona.
**Steps:**
1. Install `langchain`, `langchain-groq`, `sentence-transformers`, and `chromadb` (or `faiss-cpu`).
2. Request the Groq API key via an environment variable (`.env` file).
3. **Embeddings:** Load the raw data and chunk it using `RecursiveCharacterTextSplitter` (e.g., chunk size 1000, overlap 200). Use the local `sentence-transformers/all-MiniLM-L6-v2` model to embed chunks instead of hitting a paid API.
4. **Vector Store:** Store embeddings in a local ChromaDB persistence directory (`data/vectorstore`).
5. **Chain Setup:** Configure a LangChain conversational RetrievalQA chain.
6. **Prompt Engineering:** Inject the system prompt rules (Blunt street-smart persona, 3 bullet points max, precise section & fine, strict "I don't know" fallback).
7. Create `test_rag.py` to allow CLI testing of the model's responses.
8. **Checkpoint:** Run `test_rag.py`, ask test questions, and wait for user approval.

## Phase 3: Web App UI & Chat Interface
**Goal:** Wrap the RAG pipeline in a chat-like webpage for mobile/desktop access.
**Steps:**
1. Install `streamlit`.
2. Create `app.py`.
3. Build a chat interface layout using `st.chat_message` and `st.chat_input`.
4. Maintain session state (`st.session_state.messages`) so it feels like a persistent conversation.
5. Connect user chat inputs to the LangChain QA chain established in Phase 2.
6. **Checkpoint:** Provide the user with the command `streamlit run app.py` and wait for user approval.

## Phase 4: Evaluation
**Goal:** Programmatically verify that answers are faithful to the source and accurately retrieve the correct sections.
**Steps:**
1. Create a set of 3 test questions and their expected answers (e.g., "Fine for no helmet?", "What if I forgot my license?").
2. Write a minimal script (`evaluate.py`) that uses the Groq model as a judge to evaluate answers for hallucination and context accuracy (or use `ragas` if preferred).
3. Execute the 3 queries against the pipeline and score them.
4. **Checkpoint:** Present the evaluation metrics strictly and verify if adjustments to the prompt or chunking are required.
