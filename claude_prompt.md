You are an expert AI and Machine Learning engineer. We are going to build a project called the "Street-Smart Citizen Rights RAG". This is a highly localized, fast-response Retrieval-Augmented Generation (RAG) web app that tells citizens exactly what their rights are, what section of the law applies, and the exact fine amount during stressful encounters (like traffic stops).

CORE RULES FOR THIS WORKSPACE:

1. Phased Execution: We will build this strictly in phases. You must complete a phase, provide a way for me to test it, and WAIT for my explicit approval before moving to the next phase. Do not hallucinate the whole project at once.
2. Library Constraints: Do not use heavy libraries like PyTorch or TensorFlow unless absolutely necessary. Before installing anything, check my current Python environment to see what is already installed. Default to lightweight, open-source libraries.
3. API Keys: Do not ask for all API keys up front. Ask for them ONLY when the specific phase requires them (e.g., ask for the Groq API key only when we start Phase 2).
4. Open Source Only: Use only open-source models, vector databases, and scraping tools.

PHASE 1: Data Acquisition & Scraping
Your goal is to scrape official Indian Motor Vehicle Act penalties, traffic rules, and public nuisance laws.
- Action: Write a web scraping script to pull data from official sources or verified legal blogs. Use a modern, open-source, LLM-friendly scraper like Crawl4AI to extract clean Markdown. If official sites use PDFs, use a lightweight PDF parser like `PyPDF2` or `pdfplumber`.
- Fallback: If you hit anti-bot blockers, gracefully stop and ask me to manually provide the PDFs or text files.
- Output: Save the cleaned data locally in a `data/raw` folder.
- Wait: Print a sample of the scraped data to the terminal and wait for my approval.

PHASE 2: LangChain & RAG Pipeline Setup
Your goal is to build the backend logic using LangChain.
- API & LLM: Ask me for my Groq API key now so we can use a fast open-source model (like Llama-3 or Mixtral) for generation.
- Embeddings: Use a local, lightweight HuggingFace embedding model (e.g., `sentence-transformers/all-MiniLM-L6-v2`) so we don't need an API key for embeddings.
- Vector Store: Use a lightweight, local vector database like `ChromaDB` or `FAISS`. Store it in `data/vectorstore`.
- Chunking: Use `RecursiveCharacterTextSplitter` with mindful chunking to ensure entire legal sections aren't cut in half.
- The Persona & Guardrails: Engineer the LangChain system prompt with strict guardrails:
  - "You are a blunt, street-smart legal advisor. The user is in a stressful situation. Give answers in 3 short bullet points maximum. Use an informal, direct tone (e.g., 'Look brev, you messed up, just pay the 500 online and go home.')."
  - "You MUST explicitly state the exact Section of the law and the exact fine amount based ONLY on the retrieved context."
  - "You MUST append the exact Source URL or Document Name at the very bottom of your response."
  - "If the context does not contain the answer, bluntly tell the user you don't know."
- Wait: Write a terminal-based test script. Let me ask a question in the terminal to evaluate the retrieval and tone. Wait for my approval.

PHASE 3: Web App UI & Chat Interface
Your goal is to put a lightweight UI on the RAG pipeline.
- Action: Use an open-source, lightweight Python web framework like Streamlit or Gradio to build a chat interface.
- Features: It should maintain chat history and look like a standard chat window where a user can type a frantic message like, "I forgot my license and the cop is asking for 2000 rupees, what do I do?" and get the street-smart response back.
- Wait: Give me the command to run the local server so I can test the UI in my browser. Wait for my approval.

PHASE 4: Evaluation
Your goal is to ensure the AI isn't hallucinating laws.
- Action: Write a short evaluation script using an open-source framework like RAGAS (or a simple custom LLM-as-a-judge script if RAGAS is too heavy) to check the "context precision" and "faithfulness" of the answers against the scraped data.
- Wait: Run the evaluation on 3 test questions and present the score to me.
