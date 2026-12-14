# Account Guideline Chatbox - RAG Architecture

## 1. Overview

The Account Guideline Chatbox uses Retrieval-Augmented Generation (RAG)
to answer accounting questions using internal guideline documents.

## 2. Technology Components

| Component | Technology |
|---|---|
| Workflow orchestration | n8n |
| AI Agent | n8n LangChain |
| Language model | Ollama |
| Embedding model | Ollama |
| Vector database | PostgreSQL |
| Vector extension | PGVector |
| Exact section retrieval | PostgreSQL SQL |
| Conversation memory | Simple Memory |

## 3. Retrieval Architecture

The system uses two retrieval approaches:

### 3.1 Semantic Retrieval

- Converts the user's question into an embedding.
- Searches document vectors in PostgreSQL using PGVector.
- Retrieves relevant document passages.

### 3.2 Exact Section Retrieval

- Identifies section references in the question.
- Searches document text for the matching section number.
- Returns the source filename, content and page metadata.

## 4. Evidence Combination

The Combine Document Evidence node consolidates
the retrieved SQL and semantic search results.

Duplicate passages are removed and the evidence
is prepared for the AI Agent.

## 5. Answer Generation

The AI Agent uses the retrieved evidence and
Ollama language model to generate responses.

The chatbot should distinguish verified evidence
from information that cannot be found in the documents.

## 6. Data Storage

PostgreSQL stores document chunks and associated
metadata. PGVector supports semantic retrieval.

## 7. Security

- Keep credentials outside Git.
- Do not commit confidential source PDFs.
- Do not commit database backups.
- Use private credential management in n8n.
