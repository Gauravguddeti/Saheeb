"""
Phase 2: Build the Vector Store
================================
Chunks the Motor Vehicle Act data and creates a FAISS vector store
using local HuggingFace embeddings (all-MiniLM-L6-v2).
"""

import os
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import TextLoader
from langchain_community.vectorstores import FAISS
from langchain_huggingface import HuggingFaceEmbeddings

# ─── Paths ───────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "data", "raw")
VECTORSTORE_DIR = os.path.join(BASE_DIR, "data", "vectorstore")

# Files to ingest
DATA_FILES = [
    os.path.join(RAW_DIR, "motor_vehicle_act_full.md"),
    os.path.join(RAW_DIR, "mva_2019_amendment_penalties.md"),
]

# ─── Embedding Model ────────────────────────────────────────────────────────
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"


def load_documents():
    """Load all data files as LangChain Documents."""
    all_docs = []
    for filepath in DATA_FILES:
        if not os.path.exists(filepath):
            print(f"  ⚠ File not found: {filepath}")
            continue
        loader = TextLoader(filepath, encoding="utf-8")
        docs = loader.load()
        for doc in docs:
            doc.metadata["source"] = os.path.basename(filepath)
        all_docs.extend(docs)
        print(f"  ✓ Loaded {os.path.basename(filepath)} ({len(docs)} doc(s))")
    return all_docs


def chunk_documents(docs):
    """
    Split documents into chunks using RecursiveCharacterTextSplitter.

    Key decisions:
    - chunk_size=1000: Small enough for precise retrieval of individual sections
    - chunk_overlap=200: Ensures section boundaries aren't lost
    - Separators: Prioritize splitting on Markdown section headers so
      complete legal sections stay together
    """
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1000,
        chunk_overlap=200,
        separators=[
            "\n## Section ",   # Split on section boundaries first
            "\n## ",           # Then on any H2 header
            "\n### ",          # Then H3
            "\n# ",            # Then H1 (chapter boundaries)
            "\n---\n",         # Then horizontal rules
            "\n\n",            # Then paragraphs
            "\n",              # Then lines
            " ",               # Then words
        ],
        length_function=len,
    )
    chunks = splitter.split_documents(docs)
    return chunks


def build_vectorstore(chunks):
    """Create FAISS vector store from document chunks."""
    print(f"\n🧠 Loading embedding model: {EMBEDDING_MODEL}")
    print("   (This may take a moment on first run to download the model...)")

    embeddings = HuggingFaceEmbeddings(
        model_name=EMBEDDING_MODEL,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )

    print(f"\n📦 Building FAISS vector store with {len(chunks)} chunks...")

    vectorstore = FAISS.from_documents(
        documents=chunks,
        embedding=embeddings,
    )

    # Save locally
    os.makedirs(VECTORSTORE_DIR, exist_ok=True)
    vectorstore.save_local(VECTORSTORE_DIR)

    return vectorstore


def test_retrieval(vectorstore):
    """Quick test: retrieve top 3 for sample queries."""
    test_queries = [
        "What is the fine for driving without a licence?",
        "Penalty for drunk driving",
        "What happens if I don't wear a helmet?",
    ]

    print(f"\n🔍 Testing retrieval (top 3 results per query):")
    print("=" * 60)

    for query in test_queries:
        results = vectorstore.similarity_search(query, k=3)
        print(f"\n❓ Query: {query}")
        for i, doc in enumerate(results):
            preview = doc.page_content[:200].replace("\n", " ")
            print(f"   [{i+1}] {preview}...")
            print(f"       Source: {doc.metadata.get('source', 'unknown')}")

    print("\n" + "=" * 60)


if __name__ == "__main__":
    print("🚗 Phase 2: Building Vector Store")
    print("=" * 50)

    # Step 1: Load documents
    print("\n📂 Loading data files...")
    docs = load_documents()
    print(f"   Total documents loaded: {len(docs)}")

    # Step 2: Chunk documents
    print("\n✂️  Chunking documents...")
    chunks = chunk_documents(docs)
    print(f"   Total chunks created: {len(chunks)}")

    if chunks:
        print(f"\n📋 Sample chunk (chunk #0):")
        print(f"   Content: {chunks[0].page_content[:200]}...")
        print(f"   Metadata: {chunks[0].metadata}")

    # Step 3: Build vector store
    vectorstore = build_vectorstore(chunks)
    print(f"✅ Vector store saved to: {VECTORSTORE_DIR}")

    # Step 4: Quick retrieval test
    test_retrieval(vectorstore)

    print("\n✅ Vector store build complete!")
