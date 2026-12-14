# Account Guideline Chatbox - Workflow Inventory

Export: Acc Chatbox copy.json
Total nodes: 11

## Node Inventory

| Node | Type | Version | Credential reference |
|---|---|---:|---|
| When chat message received | @n8n/n8n-nodes-langchain.chatTrigger | 1.4 | httpBasicAuth |
| AI Agent | @n8n/n8n-nodes-langchain.agent | 3.1 |  |
| Ollama Chat Model | @n8n/n8n-nodes-langchain.lmChatOllama | 1 | ollamaApi |
| Simple Memory | @n8n/n8n-nodes-langchain.memoryBufferWindow | 1.4 |  |
| Postgres PGVector Store | @n8n/n8n-nodes-langchain.vectorStorePGVector | 1.3 | postgres |
| Embeddings Ollama | @n8n/n8n-nodes-langchain.embeddingsOllama | 1 | ollamaApi |
| Execute a SQL query in Postgres | n8n-nodes-base.postgresTool | 2.7 | postgres |
| Postgres PGVector Store1 | @n8n/n8n-nodes-langchain.vectorStorePGVector | 1.3 | postgres |
| Embeddings Ollama1 | @n8n/n8n-nodes-langchain.embeddingsOllama | 1 | ollamaApi |
| Combine Document Evidence | n8n-nodes-base.code | 2 |  |
| Execute a SQL query | n8n-nodes-base.postgres | 2.7 | postgres |

## Main Components

- Chat Trigger: Receives user questions.
- AI Agent: Coordinates answer generation and tools.
- Ollama Chat Model: Local language model.
- Simple Memory: Conversation memory.
- PostgreSQL PGVector Store: Vector retrieval.
- Ollama Embeddings: Text embedding generation.
- PostgreSQL SQL nodes: Structured and exact-section retrieval.
- Combine Document Evidence: Combines retrieved passages.
