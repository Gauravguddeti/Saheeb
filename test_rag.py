"""
Phase 2: Terminal-Based RAG Test Script
========================================
Ask questions in the terminal and see the street-smart responses.
Type 'quit' or 'exit' to stop.
"""

import sys
import os

# Suppress TensorFlow warnings
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"

import warnings
warnings.filterwarnings("ignore")

from rag_chain import get_chain, ask


def main():
    print("=" * 60)
    print("🚗 Street-Smart Citizen Rights RAG — Terminal Test")
    print("=" * 60)
    print("Loading RAG pipeline... (this takes ~10-15 seconds)\n")

    try:
        chain, retriever = get_chain()
    except Exception as e:
        print(f"❌ Failed to load RAG chain: {e}")
        sys.exit(1)

    print("✅ Ready! Ask any question about Indian traffic laws.")
    print("   Type 'quit' or 'exit' to stop.\n")
    print("-" * 60)

    while True:
        try:
            question = input("\n🧑 You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\n👋 Bye!")
            break

        if not question:
            continue
        if question.lower() in ("quit", "exit", "q"):
            print("👋 Bye!")
            break

        print("\n🤖 Street-Smart Advisor:\n")
        try:
            response = ask(chain, question)
            print(response)
        except Exception as e:
            print(f"❌ Error: {e}")

        print("\n" + "-" * 60)


if __name__ == "__main__":
    main()
