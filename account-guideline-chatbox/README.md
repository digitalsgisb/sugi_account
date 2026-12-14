# SUGI Account Guideline Chatbox

Internal AI-powered accounting guideline assistant using Retrieval-Augmented Generation (RAG).

## Project Overview

The system allows accounting users to ask questions about uploaded accounting guidelines and retrieve relevant document evidence.

## Technology Stack

- n8n – Workflow orchestration
- Ollama – Local LLM inference
- PostgreSQL – Document storage
- PGVector – Semantic retrieval
- SQL – Exact-section retrieval
- Embeddings – Document and query vectorisation

## Architecture

1. User submits a question through the chat interface.
2. n8n processes the question.
3. Retrieval searches relevant guideline passages.
4. Retrieved evidence is combined.
5. Ollama generates an answer based on the evidence.
6. The chatbot returns the answer with document references.

## Project Structure

- n8n/workflows – Exported n8n workflows
- rag/sql – SQL retrieval queries
- rag/scripts – RAG processing scripts
- documentation – Architecture and technical guides

## Security

No credentials, API keys, database backups or confidential source documents should be committed.

## Status

Development and testing.
