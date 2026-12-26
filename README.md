# NEXORA

### Think Beyond Code. Build Beyond Limits.

**NEXORA** is an AI-powered developer workspace designed to bring intelligent coding assistance, project understanding, and developer productivity into one unified experience.

It combines a modern web-based developer environment with a dedicated Visual Studio Code extension, creating a connected AI workspace that helps developers write, understand, debug, improve, and manage code.

> One workspace. Two experiences. Limitless possibilities.

---

## ✨ Vision

NEXORA aims to make software development smarter and more productive by connecting AI assistance directly with the developer's coding environment.

Instead of switching between multiple tools, developers can work with AI in a unified environment that understands their code, project structure, and development workflow.

## 🚀 Core Features

### 🤖 AI Assistant
- Intelligent AI-powered conversations.
- Context-aware coding assistance.
- Technical explanations and programming guidance.
- Conversation history and management.
- Streaming AI responses.

### 💻 AI Code Studio
- Generate code from natural-language instructions.
- Explain complex code.
- Detect and troubleshoot errors.
- Refactor and optimize existing code.
- Generate documentation and unit tests.

### 🧠 Project Intelligence
- Understand project structure and architecture.
- Explore files and code relationships.
- Analyze selected code and project context.
- Get AI-powered project insights.

### ⚡ AI Developer Agent
- Multi-step development assistance.
- Task planning and execution proposals.
- Review generated changes before applying them.
- Developer-controlled actions and permissions.

### 🔗 VS Code Integration
- AI assistant inside Visual Studio Code.
- Explain selected code.
- Fix and optimize code.
- Generate unit tests.
- Review current files.
- Share editor context with the web workspace.

### 🌐 Connected Developer Workspace
- Continue conversations between web and VS Code.
- Share relevant project context.
- Manage development tasks from one connected experience.

---

## 🎨 Design Philosophy

NEXORA is designed around a modern developer IDE experience.

- Premium dark graphite interface.
- Electric blue and violet accent colors.
- Clean typography and refined spacing.
- Modern editor-inspired workspace.
- Responsive web application.
- Light and dark theme support.
- Smooth, purposeful micro-interactions.

The goal is to combine the familiarity of a professional IDE with the intelligence of an AI-powered workspace.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Web Frontend | React, TypeScript, Vite |
| UI & Styling | Tailwind CSS, shadcn/ui |
| Animations | Motion |
| Code Editor | Monaco Editor |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Supabase Auth |
| VS Code Extension | TypeScript, VS Code Extension API |
| AI Integration | Provider-based AI architecture |
| Communication | REST API, Server-Sent Events |
| Testing | Vitest, Jest, Supertest |

*The final stack and versions may evolve as development progresses.*

---

## 🏗️ Architecture

NEXORA follows a shared-platform architecture with two primary client applications.

```text
                 NEXORA WORKSPACE
                        |
          +-------------+-------------+
          |                           |
      WEB APP                    VS CODE EXTENSION
          |                           |
          +-------------+-------------+
                        |
                  SHARED API
                        |
          +-------------+-------------+
          |             |             |
       AI CORE       AUTH          PROJECTS
          |             |             |
          +-------------+-------------+
                        |
                   DATABASE
                   PostgreSQL
```

### Monorepo Structure

```text
nexora/
│
├── apps/
│   ├── web/                 # React web application
│   ├── api/                 # Backend API
│   └── vscode-extension/    # VS Code extension
│
├── packages/
│   ├── ui/                  # Shared UI components
│   ├── shared/              # Shared types and utilities
│   ├── ai-core/             # AI provider integrations
│   ├── api-client/          # API communication
│   └── config/              # Shared configurations
│
├── database/
│   ├── schema/
│   └── migrations/
│
├── docs/
│   ├── architecture/
│   ├── api/
│   └── development/
│
├── .env.example
├── package.json
└── README.md
```

---

## 🔐 Security Principles

Security is a core engineering consideration.

- Keep AI provider API keys on the server.
- Use secure authentication and authorization.
- Validate incoming API requests.
- Apply workspace-level permission checks.
- Protect VS Code Webviews with Content Security Policy.
- Store extension secrets using VS Code SecretStorage.
- Require user approval before applying significant code changes.
- Never execute generated code automatically without permission.

---

## ⚙️ Getting Started

### Prerequisites

- Node.js and npm
- JavaScript/TypeScript development environment
- PostgreSQL
- Visual Studio Code
- Git

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/nexora.git
cd nexora
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file based on `.env.example`.

```env
DATABASE_URL=your_postgresql_connection
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
AI_API_KEY=your_server_side_ai_api_key
```

Never commit real credentials or API keys.

### 4. Start development

Use the scripts defined in the relevant workspace packages.

```bash
npm run dev
```

*Setup commands will be finalized alongside the actual monorepo configuration.*

---

## 🗺️ Development Roadmap

- [ ] Establish monorepo architecture.
- [ ] Build premium React developer workspace.
- [ ] Develop authentication and user management.
- [ ] Integrate AI provider architecture.
- [ ] Implement streaming AI conversations.
- [ ] Build AI Code Studio.
- [ ] Integrate Monaco Editor.
- [ ] Develop project intelligence.
- [ ] Build VS Code extension.
- [ ] Implement Context Bridge.
- [ ] Add automated testing and security checks.
- [ ] Deploy web application and backend.
- [ ] Publish the VS Code extension.

---

## 🎯 Project Goals

NEXORA is being developed to explore the intersection of:

- Artificial Intelligence
- Software Engineering
- Developer Productivity
- Full-Stack Development
- IDE Architecture
- VS Code Extension Development
- Intelligent Developer Tools

This project is an opportunity to build a scalable, real-world software product while exploring modern engineering practices.

---

## 👨‍💻 Created By

**Rehan Parsani**

Software Developer | Frontend & Full-Stack Engineer

Building and sharing work in public.

- GitHub: https://github.com/parsanirehan761
- LinkedIn: https://www.linkedin.com/in/rehan-parsani-206166453/

---

## 📄 License

Choose and add an appropriate open-source license before distributing this project. Until a license is added, all rights remain reserved by the copyright holder.

---

<p align="center">

**NEXORA**

*Think Beyond Code. Build Beyond Limits.*

</p>
